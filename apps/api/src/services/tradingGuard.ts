import { z } from 'zod';
import { ALERT_KINDS, RISK_DEFAULTS, backtestPolicy, insideTradingHours, type BacktestResult, type TradingDailyReport, type WatchItem, type KillSwitch, type PaperAccount, type PriceAlert, type RiskAlert, type RiskCheck, type RiskPolicy, type Trade, type TradeDirection, type TradingLogEntry, type TradingLogKind } from '@sbos/types';
import { MarketDataError, type MarketDataProvider, type MarketQuote } from '@sbos/providers';
import { newId } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';

export const GUARD_COLLECTIONS = { policy: 'trading_policy', kill: 'trading_kill', alerts: 'trading_alerts', log: 'trading_log', watch: 'trading_watchlist' } as const;

export class TradingGuardError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** Typed to switch the kill switch off: a deliberate act, never a stray click. */
export const KILL_OFF_CONFIRM = 'HERVAT';

export const policySchema = z
  .object({
    maxPositionPct: z.number().min(0.1).max(100),
    maxPositionAmount: z.number().positive().max(1e12).nullable().optional(),
    maxRiskPct: z.number().min(0.01).max(100),
    dailyLossLimit: z.number().positive().max(1e12).nullable().optional(),
    maxOpenPositions: z.number().int().min(1).max(100),
    allowedInstruments: z.array(z.string().trim().min(1).max(30)).max(200),
    requireStop: z.boolean(),
    weeklyLossLimit: z.number().positive().max(1e12).nullable().optional(),
    maxTradesPerDay: z.number().int().min(1).max(1000).nullable().optional(),
    tradingHours: z
      .object({ start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), weekdaysOnly: z.boolean() })
      .refine((h) => h.start !== h.end, 'Begin en einde van je handelstijden mogen niet gelijk zijn.')
      .nullable()
      .optional(),
  })
  .strict();

export const alertSchema = z
  .object({ instrument: z.string().trim().min(1).max(30), kind: z.enum(ALERT_KINDS), price: z.number().positive().max(1e12), note: z.string().trim().max(500).optional() })
  .strict();

const nl = (n: number, d = 2) => n.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });

interface Deps {
  store: BrainStore;
  market: MarketDataProvider;
  now: () => Date;
  account: () => PaperAccount;
  trades: () => Trade[];
}

/**
 * The safety layer of Trading Lab: a risk policy enforced on every paper trade, a kill switch that stops
 * all trading actions, price alerts from an official read-only source, and a log of everything.
 * Nothing here can place a real order: there is no broker and no money.
 */
export class TradingGuard {
  constructor(private readonly deps: Deps) {}

  private nowIso() {
    return this.deps.now().toISOString();
  }

  // ---- log ----

  log(kind: TradingLogKind, text: string, sources?: string[], details?: Record<string, unknown>): TradingLogEntry {
    return this.deps.store.putDocument(GUARD_COLLECTIONS.log, { id: newId('tlg'), at: this.nowIso(), kind, text, ...(sources?.length ? { sources } : {}), ...(details ? { details } : {}) });
  }

  logs(limit = 200): TradingLogEntry[] {
    return this.deps.store
      .listDocuments<TradingLogEntry>(GUARD_COLLECTIONS.log, 5000)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, limit);
  }

  // ---- risk policy ----

  policy(): RiskPolicy {
    const saved = this.deps.store.getDocument<RiskPolicy & { id: string }>(GUARD_COLLECTIONS.policy, 'policy');
    if (!saved) {
      const capital = this.deps.account().startingCapital;
      return { ...RISK_DEFAULTS, dailyLossLimit: capital * 0.01, weeklyLossLimit: capital * 0.03 };
    }
    const { id: _id, ...rest } = saved;
    return {
      ...RISK_DEFAULTS,
      ...rest,
      maxPositionAmount: rest.maxPositionAmount ?? undefined,
      dailyLossLimit: rest.dailyLossLimit ?? undefined,
      weeklyLossLimit: rest.weeklyLossLimit ?? undefined,
      maxTradesPerDay: rest.maxTradesPerDay ?? undefined,
      tradingHours: rest.tradingHours ?? undefined,
    };
  }

  setPolicy(input: unknown): RiskPolicy {
    const p = policySchema.parse(input);
    const allowed = [...new Set(p.allowedInstruments.map((s) => s.toUpperCase()))];
    this.deps.store.putDocument(GUARD_COLLECTIONS.policy, { id: 'policy', ...p, allowedInstruments: allowed, maxPositionAmount: p.maxPositionAmount ?? null, dailyLossLimit: p.dailyLossLimit ?? null, weeklyLossLimit: p.weeklyLossLimit ?? null, maxTradesPerDay: p.maxTradesPerDay ?? null, tradingHours: p.tradingHours ?? null, updatedAt: this.nowIso() });
    const next = this.policy();
    this.log('policy', 'Risicobeleid aangepast.', ['jij'], { ...next });
    return next;
  }

  // ---- kill switch ----

  kill(): KillSwitch {
    const saved = this.deps.store.getDocument<KillSwitch & { id: string }>(GUARD_COLLECTIONS.kill, 'kill');
    return saved ? { on: saved.on, at: saved.at, reason: saved.reason } : { on: false };
  }

  setKill(input: { on: boolean; reason?: string; confirm?: string }): KillSwitch {
    if (!input.on && this.kill().on && input.confirm !== KILL_OFF_CONFIRM) throw new TradingGuardError(`Typ ${KILL_OFF_CONFIRM} om de kill switch uit te zetten.`, 400);
    const next: KillSwitch = input.on ? { on: true, at: this.nowIso(), reason: input.reason?.trim() || undefined } : { on: false, at: this.nowIso() };
    this.deps.store.putDocument(GUARD_COLLECTIONS.kill, { id: 'kill', ...next });
    this.log('kill_switch', input.on ? `Kill switch AAN${next.reason ? `: ${next.reason}` : ''}. Alle trading-acties zijn gestopt.` : 'Kill switch uitgezet door jou (bevestigd).', ['jij']);
    return next;
  }

  /** Throws (and logs) when the kill switch is on. */
  assertActive(action: string): void {
    if (!this.kill().on) return;
    this.log('blocked', `Geblokkeerd door de kill switch: ${action}.`, ['kill switch']);
    throw new TradingGuardError(`De kill switch staat aan: ${action} kan niet. Zet hem in Trading Lab uit als je verder wilt.`, 423);
  }

  // ---- checks ----

  /** Realised paper loss since midnight (a positive number), from closed paper trades. */
  lossToday(): number {
    const day = new Date(this.deps.now());
    day.setHours(0, 0, 0, 0);
    return this.lossSince(day.toISOString());
  }

  /** Realised paper loss since Monday 00:00 (local time). */
  lossThisWeek(): number {
    const day = new Date(this.deps.now());
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
    return this.lossSince(day.toISOString());
  }

  /** Paper trades opened since midnight. */
  tradesToday(): number {
    const day = new Date(this.deps.now());
    day.setHours(0, 0, 0, 0);
    const since = day.toISOString();
    return this.deps.trades().filter((t) => t.kind === 'paper' && t.openedAt >= since).length;
  }

  private lossSince(since: string): number {
    let pnl = 0;
    for (const t of this.deps.trades()) {
      if (t.kind !== 'paper' || t.status !== 'closed' || !t.closedAt || t.closedAt < since || t.exitPrice === undefined) continue;
      pnl += (t.exitPrice - t.entryPrice) * (t.direction === 'long' ? 1 : -1) * t.quantity - (t.fees ?? 0);
    }
    return pnl < 0 ? -pnl : 0;
  }

  /** What the policy says about a planned paper trade. Pure arithmetic on your own numbers. */
  check(t: { instrument: string; direction: TradeDirection; entryPrice: number; quantity: number; stopPrice?: number }): RiskCheck {
    const p = this.policy();
    const capital = this.deps.account().startingCapital;
    const blocks: string[] = [];
    const notes: string[] = [];
    const instrument = t.instrument.toUpperCase();
    const positionValue = t.entryPrice * t.quantity;
    const positionPct = capital ? (positionValue / capital) * 100 : undefined;
    const open = this.deps.trades().filter((x) => x.kind === 'paper' && x.status === 'open').length;
    const lossToday = this.lossToday();
    if (p.allowedInstruments.length && !p.allowedInstruments.includes(instrument)) blocks.push(`${instrument} staat niet op je lijst met toegestane instrumenten (${p.allowedInstruments.join(', ')}).`);
    if (positionPct !== undefined && positionPct > p.maxPositionPct) blocks.push(`Positie ${nl(positionPct, 1)}% van je kapitaal, boven je maximum van ${p.maxPositionPct}%.`);
    if (p.maxPositionAmount !== undefined && positionValue > p.maxPositionAmount) blocks.push(`Positie ${nl(positionValue)}, boven je maximum van ${nl(p.maxPositionAmount)}.`);
    if (open >= p.maxOpenPositions) blocks.push(`Je hebt al ${open} open paper ${open === 1 ? 'positie' : 'posities'}; je maximum is ${p.maxOpenPositions}.`);
    if (p.dailyLossLimit !== undefined && lossToday >= p.dailyLossLimit) blocks.push(`Je dagverlieslimiet van ${nl(p.dailyLossLimit)} is bereikt (vandaag ${nl(lossToday)} verlies). Morgen kan het weer.`);
    if (p.weeklyLossLimit !== undefined) {
      const week = this.lossThisWeek();
      if (week >= p.weeklyLossLimit) blocks.push(`Je weekverlieslimiet van ${nl(p.weeklyLossLimit)} is bereikt (deze week ${nl(week)} verlies). Maandag kan het weer.`);
    }
    if (p.maxTradesPerDay !== undefined) {
      const today = this.tradesToday();
      if (today >= p.maxTradesPerDay) blocks.push(`Je hebt vandaag al ${today} paper ${today === 1 ? 'trade' : 'trades'} geopend; je maximum is ${p.maxTradesPerDay} per dag.`);
    }
    if (!insideTradingHours(this.deps.now(), p.tradingHours))
      blocks.push(`Buiten je handelstijden (${p.tradingHours!.start}–${p.tradingHours!.end}${p.tradingHours!.weekdaysOnly ? ', alleen werkdagen' : ''}).`);
    let riskAmount: number | undefined;
    let riskPct: number | undefined;
    if (t.stopPrice === undefined) {
      if (p.requireStop) blocks.push('Geen stop: je risicobeleid vraagt bij elke trade een stop.');
      else notes.push('Geen stop: het risico is niet begrensd.');
    } else {
      const perUnit = (t.entryPrice - t.stopPrice) * (t.direction === 'long' ? 1 : -1);
      if (perUnit <= 0) blocks.push('De stop ligt aan de verkeerde kant van de instap.');
      else {
        riskAmount = perUnit * t.quantity;
        riskPct = capital ? (riskAmount / capital) * 100 : undefined;
        if (riskPct !== undefined && riskPct > p.maxRiskPct) blocks.push(`Risico ${nl(riskPct, 2)}% van je kapitaal (${nl(riskAmount)}), boven je maximum van ${p.maxRiskPct}% per trade.`);
      }
    }
    if (p.dailyLossLimit !== undefined && riskAmount !== undefined && lossToday + riskAmount > p.dailyLossLimit && !blocks.length)
      notes.push(`Als de stop geraakt wordt, kom je boven je dagverlieslimiet (${nl(lossToday + riskAmount)} van ${nl(p.dailyLossLimit)}).`);
    return { ok: blocks.length === 0, blocks, notes, positionValue, positionPct, riskAmount, riskPct, openPositions: open, lossToday };
  }

  /** Refuses (and logs) a paper trade that breaks the policy; logs the order intent when it passes. */
  enforce(t: { instrument: string; direction: TradeDirection; entryPrice: number; quantity: number; stopPrice?: number }): RiskCheck {
    const c = this.check(t);
    const what = `${t.direction} ${t.quantity} × ${t.instrument.toUpperCase()} @ ${t.entryPrice}`;
    if (!c.ok) {
      this.log('blocked', `Paper trade geweigerd door je risicobeleid: ${what}. ${c.blocks.join(' ')}`, ['jij (prijzen)', 'risicobeleid'], { ...t, blocks: c.blocks });
      throw new TradingGuardError(`Je risicobeleid staat deze paper trade niet toe: ${c.blocks.join(' ')}`, 422);
    }
    this.log('order_intent', `Paper trade (nepgeld): ${what}. Geen echte order: er is geen broker.`, ['jij (prijzen)'], { ...t, riskPct: c.riskPct, positionPct: c.positionPct });
    return c;
  }

  // ---- market data (read-only) ----

  market() {
    return { configured: this.deps.market.configured, id: this.deps.market.id, label: this.deps.market.label };
  }

  marketCheck() {
    return this.deps.market.check();
  }

  async quote(symbol: string): Promise<MarketQuote> {
    const s = symbol.trim();
    if (!s || s.length > 30) throw new TradingGuardError('Geef een geldig symbool op.');
    try {
      const q = await this.deps.market.quote(s);
      this.log('quote', `Koers ${q.symbol}: ${q.price} (${q.source}, ${q.asOf}).`, [q.source]);
      return q;
    } catch (err) {
      if (err instanceof MarketDataError) throw new TradingGuardError(err.message, err.status);
      throw err;
    }
  }

  // ---- alerts ----

  alerts(): PriceAlert[] {
    return this.deps.store.listDocuments<PriceAlert>(GUARD_COLLECTIONS.alerts, 1000).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private alert(id: string): PriceAlert {
    const a = this.deps.store.getDocument<PriceAlert>(GUARD_COLLECTIONS.alerts, id);
    if (!a) throw new TradingGuardError('Deze alert bestaat niet.', 404);
    return a;
  }

  /** Price alerts need a real data source: without one there is nothing to compare with. */
  createAlert(input: unknown): PriceAlert {
    if (!this.deps.market.configured) throw new TradingGuardError('Geen marktdata verbonden: prijsalerts werken pas met een officiële bron (MARKET_DATA_PROVIDER in .env).', 409);
    const a = alertSchema.parse(input);
    return this.deps.store.putDocument(GUARD_COLLECTIONS.alerts, { id: newId('alr'), instrument: a.instrument.toUpperCase(), kind: a.kind, price: a.price, note: a.note || undefined, status: 'active', createdAt: this.nowIso() } satisfies PriceAlert);
  }

  dismissAlert(id: string): PriceAlert {
    return this.deps.store.putDocument(GUARD_COLLECTIONS.alerts, { ...this.alert(id), status: 'dismissed' as const });
  }

  deleteAlert(id: string): { deleted: boolean } {
    this.alert(id);
    return { deleted: this.deps.store.deleteDocument(GUARD_COLLECTIONS.alerts, id) };
  }

  /**
   * Fetches one quote per instrument with an active alert and marks the alerts that are hit.
   * Only runs when you ask (or while Trading Lab is open); never by itself in the background.
   */
  async checkAlerts(): Promise<{ checked: number; triggered: PriceAlert[]; errors: string[] }> {
    const active = this.alerts().filter((a) => a.status === 'active');
    if (!active.length) return { checked: 0, triggered: [], errors: [] };
    if (!this.deps.market.configured) return { checked: 0, triggered: [], errors: ['Geen marktdata verbonden.'] };
    const triggered: PriceAlert[] = [];
    const errors: string[] = [];
    const symbols = [...new Set(active.map((a) => a.instrument))].slice(0, 10);
    for (const symbol of symbols) {
      let q: MarketQuote;
      try {
        q = await this.deps.market.quote(symbol);
      } catch (err) {
        errors.push(`${symbol}: ${(err as Error).message}`);
        continue;
      }
      const seen = { price: q.price, source: q.source, asOf: q.asOf };
      for (const a of active.filter((x) => x.instrument === symbol)) {
        const hit = a.kind === 'price_above' ? q.price >= a.price : q.price <= a.price;
        const next: PriceAlert = { ...a, lastChecked: { ...seen, at: this.nowIso() }, ...(hit ? { status: 'triggered' as const, triggeredBy: seen, triggeredAt: this.nowIso() } : {}) };
        this.deps.store.putDocument(GUARD_COLLECTIONS.alerts, next);
        if (hit) {
          triggered.push(next);
          this.log('alert', `Alert: ${symbol} staat op ${q.price} (${a.kind === 'price_above' ? 'boven' : 'onder'} ${a.price}). Bron: ${q.source}, ${q.asOf}.`, [q.source]);
        }
      }
    }
    return { checked: symbols.length, triggered, errors };
  }

  /** Risk alerts from your own trades and limits; no market data needed. */
  riskAlerts(): RiskAlert[] {
    const p = this.policy();
    const out: RiskAlert[] = [];
    if (this.kill().on) out.push({ level: 'error', text: 'De kill switch staat aan: alle trading-acties zijn gestopt.' });
    const open = this.deps.trades().filter((t) => t.kind === 'paper' && t.status === 'open');
    if (open.length >= p.maxOpenPositions) out.push({ level: 'warning', text: `Maximum aantal open posities bereikt (${open.length} van ${p.maxOpenPositions}).` });
    const noStop = open.filter((t) => t.stopPrice === undefined).length;
    if (noStop) out.push({ level: 'warning', text: `${noStop} open paper ${noStop === 1 ? 'trade heeft' : 'trades hebben'} geen stop.` });
    if (p.dailyLossLimit !== undefined) {
      const loss = this.lossToday();
      if (loss >= p.dailyLossLimit) out.push({ level: 'error', text: `Dagverlieslimiet bereikt (${nl(loss)} van ${nl(p.dailyLossLimit)}): vandaag geen nieuwe paper trades.` });
      else if (loss >= p.dailyLossLimit * 0.8) out.push({ level: 'warning', text: `80% van je dagverlieslimiet is gebruikt (${nl(loss)} van ${nl(p.dailyLossLimit)}).` });
    }
    const hit = this.alerts().filter((a) => a.status === 'triggered').length;
    if (hit) out.push({ level: 'info', text: `${hit} prijsalert${hit === 1 ? '' : 's'} afgegaan.` });
    return out;
  }

  // ---- watchlist (read-only quotes) ----

  watchlist(): WatchItem[] {
    return this.deps.store.listDocuments<WatchItem>(GUARD_COLLECTIONS.watch, 200).sort((a, b) => a.symbol.localeCompare(b.symbol));
  }

  addWatch(input: { symbol: string; note?: string }): WatchItem {
    const symbol = input.symbol.trim().toUpperCase();
    if (!/^[A-Z0-9.:\-/^=]{1,30}$/.test(symbol)) throw new TradingGuardError('Geef een geldig symbool op (letters, cijfers, punt of streepje).');
    if (this.watchlist().some((w) => w.symbol === symbol)) throw new TradingGuardError(`${symbol} staat al op je watchlist.`, 409);
    if (this.watchlist().length >= 50) throw new TradingGuardError('Maximaal 50 instrumenten op je watchlist.', 409);
    return this.deps.store.putDocument(GUARD_COLLECTIONS.watch, { id: newId('wch'), symbol, note: input.note?.trim() || undefined, createdAt: this.nowIso() } satisfies WatchItem);
  }

  removeWatch(id: string): { deleted: boolean } {
    return { deleted: this.deps.store.deleteDocument(GUARD_COLLECTIONS.watch, id) };
  }

  /** Quotes for the watchlist, only when you ask and only from the official source. Missing data is said plainly. */
  async watchQuotes(): Promise<{ configured: boolean; source: string; items: { symbol: string; quote?: MarketQuote; error?: string }[] }> {
    const items = this.watchlist();
    if (!this.deps.market.configured) return { configured: false, source: this.deps.market.label, items: items.map((w) => ({ symbol: w.symbol, error: 'Geen marktdata verbonden.' })) };
    const out: { symbol: string; quote?: MarketQuote; error?: string }[] = [];
    for (const w of items.slice(0, 15)) {
      try {
        out.push({ symbol: w.symbol, quote: await this.deps.market.quote(w.symbol) });
      } catch (err) {
        out.push({ symbol: w.symbol, error: (err as Error).message });
      }
    }
    this.log('quote', `Watchlist ververst: ${out.filter((o) => o.quote).length} van ${out.length} koersen opgehaald.`, [this.deps.market.label]);
    return { configured: true, source: this.deps.market.label, items: out };
  }

  // ---- backtest and daily report ----

  backtest(opts: { strategy?: string; from?: string; to?: string; kind?: 'paper' | 'past' | 'all' }): BacktestResult {
    const kind = opts.kind ?? 'all';
    const trades = this.deps.trades().filter((t) => kind === 'all' || t.kind === kind);
    return backtestPolicy(trades, this.policy(), this.deps.account().startingCapital, opts);
  }

  dailyReport(): TradingDailyReport {
    const now = this.deps.now();
    const day = new Date(now);
    day.setHours(0, 0, 0, 0);
    const since = day.toISOString();
    const paper = this.deps.trades().filter((t) => t.kind === 'paper');
    const closedToday = paper.filter((t) => t.status === 'closed' && t.closedAt && t.closedAt >= since && t.exitPrice !== undefined);
    const realisedPnl = closedToday.reduce((sum, t) => sum + (t.exitPrice! - t.entryPrice) * (t.direction === 'long' ? 1 : -1) * t.quantity - (t.fees ?? 0), 0);
    const logs = this.logs(1000).filter((l) => l.at >= since);
    const lastQuote = this.logs(1000).find((l) => l.kind === 'quote');
    const missing: string[] = [];
    if (!this.deps.market.configured) missing.push('Geen marktdata verbonden: open posities zijn niet tegen de actuele koers gewaardeerd.');
    if (paper.some((t) => t.status === 'open' && t.stopPrice === undefined)) missing.push('Niet elke open paper trade heeft een stop.');
    return {
      date: since.slice(0, 10),
      mode: 'paper',
      liveTrading: false,
      opened: paper.filter((t) => t.openedAt >= since).length,
      closed: closedToday.length,
      realisedPnl,
      openPositions: paper.filter((t) => t.status === 'open').length,
      blocked: logs.filter((l) => l.kind === 'blocked').length,
      alertsTriggered: logs.filter((l) => l.kind === 'alert').length,
      riskAlerts: this.riskAlerts(),
      killSwitch: this.kill().on,
      market: { configured: this.deps.market.configured, label: this.deps.market.label, lastQuoteAt: lastQuote?.at },
      assumptions: ['Resultaten zijn paper trading met nepgeld en koersen die jij invulde.', 'Alleen gerealiseerde winst en verlies van vandaag; open posities tellen niet mee.'],
      uncertainties: ['Paper trading houdt geen rekening met echte uitvoering, slippage of emoties.', 'Eén dag zegt weinig: kijk naar je evaluatie over langere tijd.'],
      missing,
    };
  }
}
