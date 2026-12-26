import { z } from 'zod';
import {
  BOT_LIMIT_DEFAULTS,
  BOT_LIMIT_INFO,
  BOT_LIMIT_KEYS,
  BOT_MODES,
  BROKERS,
  PAST_RESULTS,
  STOP_SCOPES,
  TRADING_AGENTS,
  TRADING_DISCLAIMER,
  certaintyPhrases,
  instrumentName,
  looserLimits,
  timeframeLabel,
  BACKTEST_VERDICT_LABEL,
  type AccountState,
  type AgentResult,
  type BotAccount,
  type BotAction,
  type BotLimits,
  type IctView,
  type BotReport,
  type BotTrade,
  type Candle,
  type RiskEvent,
  type SignalDecision,
  type SignalStatus,
  type StopScope,
  type StrategyBacktest,
  type StrategyView,
  type TradeSignal,
  type TradingAgentId,
  type TradingAgentView,
  type TradingBotOverview,
  type TradingNotice,
  type TradingStop,
} from '@sbos/types';
import { MarketDataError, type MarketDataProvider, type MarketSnapshot, type SwitchableMarketData } from '@sbos/providers';
import { newId, type TradingChange } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { KILL_OFF_CONFIRM, TradingGuardError, type TradingGuard } from '../services/tradingGuard';
import { conditionOf, confidenceOf, correlation, factors, indicators, nl, spreadPct, type Indicators } from './analysis';
import { runBacktest, withHigher } from './backtest';
import { checkRisk, executionGuard } from './riskEngine';
import { closesAt, direction, fastSetup, killZone, lastBefore } from './ict';
import { ICT_MARKETS, STRATEGIES, strategyById, type Strategy } from './strategies';

const C = { settings: 'trading_bot', accounts: 'trading_bot_accounts', trades: 'trading_bot_trades', signals: 'trading_bot_signals', stops: 'trading_bot_stops', notices: 'trading_bot_notices', events: 'trading_bot_events', backtests: 'trading_bot_backtests', agents: 'trading_bot_agents' } as const;

export const TICK_MINUTES = 5;
const DEFAULT_ACCOUNT = 'oefenrekening';
const MIN = 60_000;

interface Settings {
  id: 'settings';
  publicPrices: boolean;
  monitor: boolean;
  night: boolean;
  /** Day of the last morning summary. */
  summaryDay?: string;
  lastRunAt?: string;
  lastOk?: string;
  lastError?: string;
  prices?: { instrument: string; price: number; changePct?: number; at: string }[];
}

const instrument = z.string().trim().transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^BTC/, 'XBT')).pipe(z.string().regex(/^[A-Z0-9]{5,12}$/, 'Geef een instrument zoals XBTEUR of ETHEUR.'));
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const accountInput = z
  .object({
    name: z.string().trim().min(1).max(60),
    broker: z.string().refine((b) => BROKERS.some((x) => x.id === b), 'Onbekende broker: kies er een uit de lijst.'),
    mode: z.enum(BOT_MODES),
    startingCapital: z.number().min(100).max(1e9),
    currency: z.enum(['EUR', 'USD', 'GBP']),
    feePct: z.number().min(0).max(5),
    slippagePct: z.number().min(0).max(5),
    instruments: z.array(instrument).min(1).max(8),
    hours: z.object({ start: time, end: time, weekdaysOnly: z.boolean() }).refine((h) => h.start !== h.end, 'Begin en einde mogen niet gelijk zijn.').nullable(),
    approvalRequired: z.boolean(),
  })
  .strict();
export const newAccountSchema = accountInput.partial().required({ name: true });
export const accountPatchSchema = accountInput
  .omit({ currency: true })
  .extend({ limits: z.object(Object.fromEntries(BOT_LIMIT_KEYS.map((k) => [k, z.number().min(BOT_LIMIT_INFO[k].min).max(BOT_LIMIT_INFO[k].max)])) as Record<keyof BotLimits, z.ZodNumber>).partial().strict() })
  .partial()
  .strict();
export const stopSchema = z.object({ scope: z.enum(STOP_SCOPES), target: z.string().trim().min(1).max(60), on: z.boolean(), reason: z.string().trim().max(300).optional(), confirm: z.string().max(20).optional() }).strict();
export const eventSchema = z.object({ title: z.string().trim().min(1).max(120), at: z.string().datetime({ offset: true }), hoursAround: z.number().min(1).max(72) }).strict();

interface Deps {
  store: BrainStore;
  market: SwitchableMarketData;
  guard: () => TradingGuard;
  now: () => Date;
  demo: boolean;
  /** The app-wide pause button. */
  paused: () => boolean;
  propose: (change: TradingChange, why: string) => Promise<string>;
  withdraw: (approvalId: string, note: string) => Promise<unknown>;
  /** A message on this Mac; absent in tests. */
  notify?: (text: string) => void;
}

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const nightHour = (d: Date) => d.getHours() >= 23 || d.getHours() < 7;

/**
 * The trading bot. Reads prices, finds setups with fixed rules, lets the Risk Engine decide, and practises with virtual
 * money. No language model takes part in a decision and there is no function that could send a real order.
 */
export class TradingBot {
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<{ ran: boolean; reason?: string }>;
  private readonly cache = new Map<string, Candle[]>();

  constructor(private readonly deps: Deps) {}

  // ---- storage ----

  private iso() {
    return this.deps.now().toISOString();
  }
  private get origin() {
    return this.deps.demo ? ('demo' as const) : ('external' as const);
  }
  settings(): Settings {
    return { publicPrices: false, monitor: false, night: true, ...this.deps.store.getDocument<Settings>(C.settings, 'settings'), id: 'settings' };
  }
  private set(patch: Partial<Settings>): Settings {
    return this.deps.store.putDocument(C.settings, { ...this.settings(), ...patch });
  }
  get publicPrices() {
    return this.settings().publicPrices;
  }
  private get live(): MarketDataProvider | undefined {
    return this.deps.market.live;
  }

  accounts(): BotAccount[] {
    const list = this.deps.store.listDocuments<BotAccount>(C.accounts, 50);
    if (list.length) return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return [this.deps.store.putDocument(C.accounts, this.fresh({ name: 'Oefenrekening' }, DEFAULT_ACCOUNT))];
  }
  private fresh(a: Partial<z.infer<typeof accountInput>> & { name: string }, id = newId('bac')): BotAccount {
    const now = this.iso();
    return {
      id,
      name: a.name,
      broker: a.broker ?? 'kraken',
      kind: 'paper',
      mode: a.mode ?? 'paper',
      startingCapital: a.startingCapital ?? 10_000,
      currency: a.currency ?? 'EUR',
      feePct: a.feePct ?? 0.4,
      slippagePct: a.slippagePct ?? 0.05,
      limits: { ...BOT_LIMIT_DEFAULTS },
      instruments: [...new Set(a.instruments ?? ['XBTEUR', 'ETHEUR'])],
      strategies: [],
      hours: a.hours ?? undefined,
      approvalRequired: a.approvalRequired ?? false,
      origin: this.deps.demo ? 'demo' : 'user',
      createdAt: now,
      updatedAt: now,
    };
  }
  private account(id: string): BotAccount {
    const a = this.accounts().find((x) => x.id === id);
    if (!a) throw new TradingGuardError('Deze oefenrekening bestaat niet.', 404);
    return a;
  }
  private save(a: BotAccount): BotAccount {
    return this.deps.store.putDocument(C.accounts, { ...a, updatedAt: this.iso() });
  }

  createAccount(input: unknown): BotAccount {
    const a = newAccountSchema.parse(input);
    const all = this.accounts();
    if (all.length >= 10) throw new TradingGuardError('Maximaal 10 oefenrekeningen.', 409);
    if (all.some((x) => x.name.toLowerCase() === a.name.toLowerCase())) throw new TradingGuardError('Er is al een rekening met deze naam.', 409);
    const made = this.deps.store.putDocument(C.accounts, this.fresh(a));
    this.deps.guard().log('policy', `Oefenrekening "${made.name}" gemaakt (virtueel geld, geen broker gekoppeld).`, ['jij']);
    return made;
  }

  /** Safer changes happen at once; anything that takes more risk becomes a request in the Approval Center. */
  async updateAccount(id: string, input: unknown): Promise<{ account: BotAccount; approvals: string[] }> {
    const a = this.account(id);
    const { limits, instruments, hours, ...rest } = accountPatchSchema.parse(input);
    // A later change would turn the budget into profit or loss.
    if (rest.startingCapital !== undefined && rest.startingCapital !== a.startingCapital && this.trades(id).length) throw new TradingGuardError('Op deze rekening is al geoefend. Maak een nieuwe oefenrekening voor een ander budget, dan blijven je cijfers kloppen.', 409);
    const looser = limits ? looserLimits(a.limits, limits) : [];
    const strict = Object.fromEntries(Object.entries(limits ?? {}).filter(([k]) => !looser.includes(k as keyof BotLimits)));
    const added = instruments?.some((i) => !a.instruments.includes(i));
    const saved = this.save({ ...a, ...rest, ...(hours !== undefined ? { hours: hours ?? undefined } : {}), limits: { ...a.limits, ...strict }, instruments: instruments && !added ? [...new Set(instruments)] : a.instruments });
    this.deps.guard().log('policy', `Oefenrekening "${saved.name}" aangepast.`, ['jij']);
    const approvals: string[] = [];
    if (looser.length) approvals.push(await this.deps.propose({ kind: 'limits', accountId: id, limits: Object.fromEntries(looser.map((k) => [k, limits![k]!])) }, 'Je wilt een limiet verruimen.'));
    if (added) approvals.push(await this.deps.propose({ kind: 'instruments', accountId: id, instruments: [...new Set(instruments!)] }, 'Je wilt een ander instrument volgen.'));
    return { account: saved, approvals };
  }

  removeAccount(id: string): { deleted: boolean } {
    this.account(id);
    if (this.accounts().length === 1) throw new TradingGuardError('Je laatste oefenrekening kun je niet verwijderen.', 409);
    if (this.trades(id).some((t) => t.status === 'open')) throw new TradingGuardError('Er lopen nog paper trades op deze rekening. Sluit ze eerst.', 409);
    this.trades(id).forEach((t) => this.deps.store.deleteDocument(C.trades, t.id));
    this.deps.store.deleteDocument(C.stops, `account:${id}`);
    return { deleted: this.deps.store.deleteDocument(C.accounts, id) };
  }

  trades(accountId?: string): BotTrade[] {
    return this.deps.store
      .listDocuments<BotTrade>(C.trades, 5000)
      .filter((t) => !accountId || t.accountId === accountId)
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  }
  signals(limit = 100): TradeSignal[] {
    return this.deps.store
      .listDocuments<TradeSignal>(C.signals, 2000)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  // ---- stops ----

  stops(): TradingStop[] {
    return this.deps.store.listDocuments<TradingStop>(C.stops, 200);
  }
  private stopFor(scope: StopScope, target: string) {
    return this.deps.store.getDocument<TradingStop>(C.stops, `${scope}:${target}`);
  }
  async setStop(input: unknown): Promise<TradingStop[]> {
    const s = stopSchema.parse(input);
    const target = s.scope === 'instrument' ? instrument.parse(s.target) : s.target;
    if (s.scope === 'account') this.account(target);
    if (s.scope === 'strategy' && !strategyById(target)) throw new TradingGuardError('Deze strategie bestaat niet.', 404);
    const name = s.scope === 'account' ? this.account(target).name : s.scope === 'strategy' ? strategyById(target)!.name : instrumentName(target);
    if (!s.on) {
      if (s.confirm !== KILL_OFF_CONFIRM) throw new TradingGuardError(`Typ ${KILL_OFF_CONFIRM} om "${name}" weer te laten oefenen.`);
      this.deps.store.deleteDocument(C.stops, `${s.scope}:${target}`);
      this.deps.guard().log('kill_switch', `Stop voor "${name}" uitgezet door jou (bevestigd).`, ['jij']);
      return this.stops();
    }
    this.deps.store.putDocument(C.stops, { id: `${s.scope}:${target}`, scope: s.scope, target, reason: s.reason || undefined, at: this.iso() } satisfies TradingStop);
    this.deps.guard().log('kill_switch', `Stop voor "${name}"${s.reason ? `: ${s.reason}` : ''}. Geen nieuwe paper trades.`, ['jij']);
    this.notice(`stop:${s.scope}:${target}`, 'warning', `Gestopt: ${name}. Geen nieuwe paper trades; volgen gaat door.`);
    await this.cancelWaiting((d, sig) => (s.scope === 'account' ? d.accountId === target : s.scope === 'strategy' ? sig.strategyId === target : sig.instrument === target));
    return this.stops();
  }
  /** Called when the big kill switch goes on: waiting virtual orders are cancelled at once. */
  async onKill(reason?: string): Promise<void> {
    this.notice('kill', 'error', `Kill switch staat AAN${reason ? `: ${reason}` : ''}. Er komen geen nieuwe trades.`, true);
    await this.cancelWaiting(() => true);
  }
  private async cancelWaiting(match: (d: SignalDecision, s: TradeSignal) => boolean): Promise<void> {
    for (const s of this.signals(2000).filter((x) => x.status === 'approval')) {
      const hit = s.decisions.filter((d) => d.action === 'approval' && d.approvalId && match(d, s));
      if (!hit.length) continue;
      const decisions = s.decisions.map((d) => (hit.includes(d) ? { ...d, action: 'blocked' as const, reason: 'Geannuleerd door een stop.' } : d));
      this.putSignal({ ...s, decisions, status: this.statusOf(decisions) });
      for (const d of hit) await this.deps.withdraw(d.approvalId!, 'Geannuleerd door de kill switch.').catch(() => undefined);
    }
  }
  private stopReasons(accountId: string, strategyId: string, inst: string): string[] {
    const out: string[] = [];
    if (this.deps.guard().kill().on) out.push('De kill switch staat aan.');
    if (this.deps.paused()) out.push('Alles staat op pauze.');
    if (this.stopFor('account', accountId)) out.push('Deze rekening is gestopt.');
    if (this.stopFor('strategy', strategyId)) out.push('Deze strategie is gestopt.');
    if (this.stopFor('instrument', inst)) out.push('Dit instrument is gestopt.');
    return out;
  }

  // ---- notices and risk moments ----

  notices(): TradingNotice[] {
    return this.deps.store.listDocuments<TradingNotice>(C.notices, 500).sort((a, b) => b.at.localeCompare(a.at));
  }
  readNotices(): { read: number } {
    const open = this.notices().filter((n) => !n.read);
    open.forEach((n) => this.deps.store.putDocument(C.notices, { ...n, read: true }));
    return { read: open.length };
  }
  /** The same message at most once every six hours, so you are never flooded. */
  private notice(key: string, level: TradingNotice['level'], text: string, always = false): void {
    const last = this.notices().find((n) => n.key === key);
    if (!always && last && this.deps.now().getTime() - Date.parse(last.at) < 6 * 60 * MIN) return;
    this.deps.store.putDocument(C.notices, { id: newId('tnt'), key, at: this.iso(), level, text, read: false } satisfies TradingNotice);
    this.notices().slice(100).forEach((n) => this.deps.store.deleteDocument(C.notices, n.id));
    this.deps.notify?.(text);
  }
  events(): RiskEvent[] {
    return this.deps.store.listDocuments<RiskEvent>(C.events, 200).sort((a, b) => a.at.localeCompare(b.at));
  }
  addEvent(input: unknown): RiskEvent {
    const e = eventSchema.parse(input);
    if (this.events().length >= 100) throw new TradingGuardError('Maximaal 100 risicomomenten. Verwijder eerst oude.', 409);
    return this.deps.store.putDocument(C.events, { id: newId('tev'), ...e, at: new Date(e.at).toISOString() });
  }
  removeEvent(id: string): { deleted: boolean } {
    return { deleted: this.deps.store.deleteDocument(C.events, id) };
  }
  private eventNow(): string | undefined {
    const now = this.deps.now().getTime();
    const e = this.events().find((x) => Math.abs(Date.parse(x.at) - now) <= x.hoursAround * 60 * MIN);
    return e && `"${e.title}" is dichtbij: rond dat moment opent de bot niets.`;
  }

  // ---- source and monitoring ----

  setSource(on: boolean): Settings {
    const s = this.set({ publicPrices: on, lastError: undefined, ...(on ? {} : { monitor: false }) });
    this.deps.guard().log('monitor', on ? 'Gratis openbare koersen van Kraken en Hyperliquid aangezet (alleen lezen, geen account of sleutel).' : 'Openbare koersen uitgezet. Monitoring staat ook uit.', ['jij']);
    return s;
  }
  setMonitor(input: { on: boolean; night?: boolean }): Settings {
    if (input.on && !this.live) throw new TradingGuardError('Zet eerst de gratis koersen aan. Zonder koersen valt er niets te volgen.', 409);
    const s = this.set({ monitor: input.on, ...(input.night === undefined ? {} : { night: input.night }) });
    this.deps.guard().log('monitor', input.on ? `Monitoring aangezet${s.night ? ', ook ’s nachts' : ', niet tussen 23:00 en 07:00'}. Echte orders blijven uit.` : 'Monitoring uitgezet.', ['jij']);
    return s;
  }
  start(): void {
    this.timer ??= setInterval(() => void this.due(), MIN);
    this.timer.unref?.();
  }
  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
  /** Runs when it is time. Open virtual positions are watched at night too, so their stop always works. */
  async due(): Promise<void> {
    const s = this.settings();
    const now = this.deps.now();
    if (!s.monitor || (s.lastRunAt && now.getTime() - Date.parse(s.lastRunAt) < this.every() * MIN - (this.every() === 1 ? 30_000 : 5000))) return;
    if (!s.night && nightHour(now) && !this.trades().some((t) => t.status === 'open')) return;
    await this.tick().catch((err: Error) => {
      this.set({ lastRunAt: this.iso(), lastError: err.message });
      this.notice('fout', 'error', `De bot kreeg een fout: ${err.message}`);
    });
  }

  /** Every minute while a strategy with small candles practises, otherwise every five. */
  private every(): number {
    return this.accounts().some((a) => a.strategies.some((id) => (strategyById(id)?.timeframe ?? 60) < 5)) ? 1 : TICK_MINUTES;
  }
  private async higher(st: Strategy, inst: string): Promise<Record<number, Candle[]> | undefined> {
    return st.higher && Object.fromEntries(await Promise.all(st.higher.map(async (m) => [m, await this.candles(inst, m)] as const)));
  }
  private async candles(inst: string, minutes: number): Promise<Candle[]> {
    const key = `${inst}:${minutes}`;
    const have = this.cache.get(key);
    const now = this.deps.now().getTime();
    // A new download only when a newer candle can be finished.
    if (have?.length && Date.parse(have.at(-1)!.time) + 2 * minutes * MIN > now) return have;
    const list = await this.live!.candles!(inst, minutes);
    this.cache.set(key, list);
    return list;
  }

  /** One round of the whole team. Never two at the same time: a second call waits for the first. */
  tick(): Promise<{ ran: boolean; reason?: string }> {
    return (this.running ??= this.round().finally(() => (this.running = undefined)));
  }

  private async round(): Promise<{ ran: boolean; reason?: string }> {
    const live = this.live;
    if (!live?.snapshot || !live.candles) return { ran: false, reason: 'Er zijn geen koersen. Zet eerst de gratis koersen aan.' };
    const accounts = this.accounts();
    const open = this.trades().filter((t) => t.status === 'open');
    const list = [...new Set([...open.map((t) => t.instrument), ...accounts.flatMap((a) => a.instruments)])].slice(0, 20);
    const snaps = new Map<string, MarketSnapshot>();
    const errors: string[] = [];
    for (const i of list) {
      try {
        snaps.set(i, await live.snapshot(i));
      } catch (err) {
        errors.push(`${instrumentName(i)}: ${err instanceof MarketDataError ? err.message : 'onbekende fout'}`);
      }
    }
    const was = this.settings();
    const offline = list.length > 0 && snaps.size === 0;
    if (offline) this.notice('offline', 'error', `De koersbron geeft geen koersen: ${errors[0]} De bot opent niets.`);
    else if (errors.length) this.notice('data', 'warning', `Koersen ontbreken. ${errors.join(' ')}`);
    if (!offline && was.lastError?.startsWith('Koersbron')) this.notice('online', 'info', 'De koersbron werkt weer.', true);
    this.agent('broker', offline ? 'geen_data' : 'uitgevoerd', offline ? 'De koersbron is niet bereikbaar.' : `${snaps.size} van ${list.length} koersen opgehaald bij ${live.label}.`, { evidence: errors, recommendation: offline ? 'Geen trades.' : 'Doorgaan.', next: offline ? 'Wachten tot de bron terug is.' : 'Geen.' });

    for (const t of open) {
      const s = snaps.get(t.instrument);
      if (s) await this.watch(t, s).catch((err: Error) => this.putTrade({ ...t, error: err.message }));
      else this.putTrade({ ...t, error: 'Geen koers: de stop kan nu niet gecontroleerd worden.' });
    }

    for (const [i, s] of snaps) {
      if (!accounts.some((a) => a.instruments.includes(i))) continue;
      for (const strategy of STRATEGIES.filter((x) => !x.markets || x.markets.includes(i))) {
        try {
          await this.look(strategy, i, s, snaps, accounts);
        } catch (err) {
          errors.push(`${strategy.name} op ${instrumentName(i)}: ${(err as Error).message}`);
          this.notice(`strategie:${strategy.id}:${i}`, 'warning', `${strategy.name} kon ${instrumentName(i)} niet bekijken: ${(err as Error).message}`);
        }
      }
    }
    if (snaps.size) await this.deps.guard().checkAlerts().then((r) => r.triggered.forEach((a) => this.notice(`alert:${a.id}`, 'info', `Prijsalert: ${instrumentName(a.instrument)} staat op ${nl(a.triggeredBy!.price)}.`)));

    for (const a of accounts) for (const hit of this.state(a).limitsHit) this.notice(`limiet:${a.id}:${hit}`, 'warning', `${a.name}: ${hit} bereikt. Geen nieuwe trades; volgen gaat door.`);
    this.summaryAgents(accounts, [...snaps.keys()]);
    this.morning();
    const now = this.iso();
    const prices = [...snaps].map(([i, s]) => ({ instrument: i, price: s.price, changePct: s.changePct, at: s.asOf }));
    this.set({ lastRunAt: now, ...(offline ? { lastError: `Koersbron: ${errors[0]}` } : { lastOk: now, lastError: errors[0], prices }) });
    return { ran: !offline, reason: errors[0] };
  }

  /** Once a day, after seven: what happened while you slept. Only if the bot was allowed to look at night. */
  private morning(): void {
    const now = this.deps.now();
    const s = this.settings();
    const day = now.toDateString();
    if (!s.monitor || !s.night || nightHour(now) || s.summaryDay === day) return;
    const first = !s.summaryDay;
    this.set({ summaryDay: day });
    if (first) return;
    const start = new Date(now);
    start.setDate(start.getDate() - 1);
    start.setHours(23, 0, 0, 0);
    const from = start.toISOString();
    const trades = this.trades();
    const closed = trades.filter((t) => t.closedAt && t.closedAt >= from);
    this.notice('ochtend', 'info', `Vannacht: ${this.signals(2000).filter((x) => x.createdAt >= from).length} signalen, ${trades.filter((t) => t.openedAt >= from).length} paper trades geopend, ${closed.length} gesloten, netto ${nl(sum(closed.map((t) => t.pnl ?? 0)))} virtueel. Geen echte orders.`, true);
  }

  // ---- virtual positions ----

  private putTrade(t: BotTrade): BotTrade {
    return this.deps.store.putDocument(C.trades, t);
  }

  /** Checks stop, target and time against everything that happened since the last look, also after a gap. */
  private async watch(t: BotTrade, s: MarketSnapshot): Promise<void> {
    const now = this.deps.now();
    const since = Date.parse(t.lastCheckedAt);
    const gap = (now.getTime() - since) / MIN;
    const small = (strategyById(t.strategyId)?.timeframe ?? 60) < 5;
    const minutes = small && gap < 11 * 60 ? 1 : gap < 55 * 60 ? 5 : gap < 700 * 60 ? 60 : 1440;
    // Only candles that began after the last look: earlier prices were before you were in.
    const bars = gap > minutes ? (await this.live!.candles!(t.instrument, minutes)).filter((c) => Date.parse(c.time) >= since) : [];
    let worst = t.worst;
    for (const c of bars) {
      worst = Math.min(worst, (c.low - t.entry) * t.quantity);
      if (c.low <= t.stop) return void this.closeTrade({ ...t, worst }, Math.min(t.stop, c.open), s, 'stop', c.time);
      if (c.high >= t.target) return void this.closeTrade({ ...t, worst }, t.target, s, 'doel', c.time);
    }
    worst = Math.min(worst, (s.bid - t.entry) * t.quantity);
    if (s.bid <= t.stop) return void this.closeTrade({ ...t, worst }, s.bid, s, 'stop');
    if (s.bid >= t.target) return void this.closeTrade({ ...t, worst }, t.target, s, 'doel');
    const strategy = strategyById(t.strategyId);
    if (strategy) {
      const c = await this.candles(t.instrument, strategy.timeframe);
      const last = c.at(-1);
      if (last && Date.parse(last.time) >= Date.parse(t.openedAt) && strategy.leave(indicators(c), c.length - 1)) return void this.closeTrade({ ...t, worst }, s.bid, s, 'tijd');
    }
    if (now.toISOString() >= t.expiresAt) return void this.closeTrade({ ...t, worst }, s.bid, s, 'tijd');
    // The part of the newest candle that is not finished yet is looked at again next time.
    const seen = bars.length ? Date.parse(bars.at(-1)!.time) + minutes * MIN : since;
    this.putTrade({ ...t, worst, lastPrice: s.price, lastCheckedAt: new Date(seen).toISOString(), error: undefined });
  }

  private closeTrade(t: BotTrade, raw: number, s: MarketSnapshot, why: NonNullable<BotTrade['exitReason']>, at?: string): BotTrade {
    const a = this.account(t.accountId);
    const slip = (a.slippagePct / 100) * (why === 'stop' ? 2 : 1);
    const exit = raw * (1 - slip);
    const fees = t.fees + (exit * t.quantity * a.feePct) / 100;
    const pnl = (exit - t.entry) * t.quantity - fees;
    const closed = this.putTrade({ ...t, status: 'closed', exit, closedAt: at && at > t.openedAt ? at : this.iso(), exitReason: why, fees, spreadCost: t.spreadCost + (raw * t.quantity * spreadPct(s)) / 200, slippageCost: t.slippageCost + raw * slip * t.quantity, pnl, worst: Math.min(t.worst, pnl), lastPrice: s.price, lastCheckedAt: this.iso(), error: undefined });
    const text = `Paper trade gesloten: ${instrumentName(t.instrument)} op ${why === 'tijd' ? 'de uitstapregel' : why === 'handmatig' ? 'jouw verzoek' : why}, netto ${nl(pnl)} ${a.currency} (virtueel).`;
    this.deps.guard().log('paper_trade', text, [s.source, 'PAPER TRADE'], { tradeId: t.id, accountId: t.accountId });
    this.notice(`dicht:${t.id}`, 'info', text);
    this.agent('paper', 'uitgevoerd', text, { recommendation: 'Bekijk later wat hiervan te leren is.', next: 'Geen.' });
    const sig = this.deps.store.getDocument<TradeSignal>(C.signals, t.signalId);
    if (sig) {
      const mine = this.trades().filter((x) => x.signalId === sig.id);
      this.putSignal({ ...sig, result: sum(mine.map((x) => x.pnl ?? 0)), status: mine.some((x) => x.status === 'open') ? 'running' : 'done' });
    }
    return closed;
  }

  async closeByHand(id: string): Promise<BotTrade> {
    const t = this.trades().find((x) => x.id === id);
    if (!t) throw new TradingGuardError('Deze paper trade bestaat niet.', 404);
    if (t.status === 'closed') throw new TradingGuardError('Deze paper trade is al gesloten.', 409);
    if (!this.live?.snapshot) throw new TradingGuardError('Er zijn geen koersen om mee te sluiten.', 409);
    const s = await this.live.snapshot(t.instrument).catch((err: Error) => Promise.reject(new TradingGuardError(err.message, 424)));
    return this.closeTrade(t, s.bid, s, 'handmatig');
  }

  private openTrade(a: BotAccount, sig: TradeSignal, d: SignalDecision, s: MarketSnapshot): BotTrade {
    // One id per account and signal: a second try can never open a second position.
    const id = `bpt_${a.id}_${sig.id}`;
    if (this.deps.store.getDocument(C.trades, id)) throw new TradingGuardError('Dubbele order tegengehouden: deze paper trade bestaat al.', 409);
    const now = this.deps.now();
    const strategy = strategyById(sig.strategyId)!;
    const entry = s.ask * (1 + a.slippagePct / 100);
    const quantity = d.verdict.value / entry;
    const fees = (entry * quantity * a.feePct) / 100;
    const t = this.putTrade({
      id,
      accountId: a.id,
      signalId: sig.id,
      instrument: sig.instrument,
      strategyId: sig.strategyId,
      strategyVersion: sig.strategyVersion,
      setup: sig.strategyName,
      reason: sig.explain.why,
      direction: 'long',
      quantity,
      entry,
      stop: sig.stop,
      target: sig.target,
      openedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + strategy.maxBars * strategy.timeframe * MIN).toISOString(),
      status: 'open',
      fees,
      spreadCost: (s.ask * quantity * spreadPct(s)) / 200,
      slippageCost: s.ask * quantity * (a.slippagePct / 100),
      worst: -fees,
      lastPrice: s.price,
      lastCheckedAt: now.toISOString(),
      marketCondition: sig.marketCondition,
      origin: this.origin,
    });
    const text = `Paper trade geopend: ${instrumentName(t.instrument)} op ${a.name}, ${nl(d.verdict.value)} ${a.currency} virtueel, risico ${nl(d.verdict.riskAmount)}. Geen echte order.`;
    this.deps.guard().log('paper_trade', text, [s.source, 'PAPER TRADE'], { tradeId: t.id, accountId: a.id, signalId: sig.id });
    this.notice(`open:${t.id}`, 'info', text);
    return t;
  }

  /** Money, results and reached limits of one account, only from its own virtual trades. */
  state(a: BotAccount): AccountState {
    const now = this.deps.now();
    const trades = this.trades(a.id);
    const open = trades.filter((t) => t.status === 'open');
    const closed = trades.filter((t) => t.status === 'closed').sort((x, y) => x.closedAt!.localeCompare(y.closedAt!));
    const value = sum(open.map((t) => t.lastPrice * t.quantity));
    const floating = sum(open.map((t) => (t.lastPrice - t.entry) * t.quantity - t.fees));
    const realised = sum(closed.map((t) => t.pnl ?? 0));
    const equity = a.startingCapital + realised + floating;
    const start = (kind: 'day' | 'week' | 'month') => {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      if (kind === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      if (kind === 'month') d.setDate(1);
      return d.toISOString();
    };
    // An open loss counts as a loss, an open gain does not count yet.
    const since = (iso: string) => sum(closed.filter((t) => t.closedAt! >= iso).map((t) => t.pnl ?? 0)) + Math.min(0, floating);
    const [day, week, month] = [since(start('day')), since(start('week')), since(start('month'))];
    const pct = (n: number) => (n < 0 ? (-n / a.startingCapital) * 100 : 0);
    let peak = a.startingCapital;
    let run = a.startingCapital;
    let dd = 0;
    for (const p of [...closed.map((t) => t.pnl ?? 0), floating]) ((run += p), (peak = Math.max(peak, run)), (dd = Math.max(dd, (peak - run) / peak)));
    let lossStreak = 0;
    const recent = closed.filter((t) => now.getTime() - Date.parse(t.closedAt!) < 24 * 60 * MIN);
    for (const t of recent.reverse()) {
      if ((t.pnl ?? 0) >= 0) break;
      lossStreak++;
    }
    const tradesToday = trades.filter((t) => t.openedAt >= start('day')).length;
    const l = a.limits;
    const limitsHit = [
      pct(day) >= l.dailyLossPct && 'maximaal dagverlies',
      pct(week) >= l.weeklyLossPct && 'maximaal weekverlies',
      pct(month) >= l.monthlyLossPct && 'maximaal maandverlies',
      lossStreak >= l.maxLossStreak && 'verliesreeks',
      tradesToday >= l.maxTradesPerDay && 'aantal trades per dag',
      open.length >= l.maxOpenPositions && 'aantal posities tegelijk',
    ].filter((x): x is string => !!x);
    return { equity, cash: a.startingCapital + realised - sum(open.map((t) => t.entry * t.quantity + t.fees)), exposure: value, exposurePct: equity > 0 ? (value / equity) * 100 : 0, open: open.length, tradesToday, day, week, month, dayLossPct: pct(day), weekLossPct: pct(week), monthLossPct: pct(month), drawdownPct: dd * 100, lossStreak, limitsHit };
  }

  // ---- the team at work ----

  private putSignal(s: TradeSignal): TradeSignal {
    return this.deps.store.putDocument(C.signals, { ...s, updatedAt: this.iso() });
  }
  private statusOf(list: SignalDecision[]): SignalStatus {
    if (list.some((d) => d.action === 'paper')) return 'running';
    if (list.some((d) => d.action === 'approval')) return 'approval';
    if (list.some((d) => d.action === 'signal_only')) return 'paper_possible';
    return 'blocked';
  }

  private result(name: string, status: AgentResult['status'], summary: string, o: { evidence?: string[]; confidence?: number; risks?: string[]; recommendation?: string; next?: string } = {}): AgentResult {
    return { agent_name: name, status, summary, evidence: o.evidence ?? [], confidence: o.confidence ?? null, risks: o.risks ?? [], recommendation: o.recommendation ?? 'Doorgaan.', required_next_step: o.next ?? 'Geen.', cost: 0, timestamp: this.iso() };
  }
  private agent(id: TradingAgentId, ...args: Parameters<TradingBot['result']> extends [string, ...infer R] ? R : never): AgentResult {
    return this.keep(id, this.result(TRADING_AGENTS.find((a) => a.id === id)!.name, ...args));
  }
  private keep(id: TradingAgentId, last: AgentResult): AgentResult {
    const day = this.iso().slice(0, 10);
    const had = this.deps.store.getDocument<{ id: string; day: string; runs: number }>(C.agents, id);
    this.deps.store.putDocument(C.agents, { id, last, day, runs: (had?.day === day ? had.runs : 0) + 1 });
    return last;
  }
  agents(): TradingAgentView[] {
    const day = this.iso().slice(0, 10);
    return TRADING_AGENTS.map((a) => {
      const d = this.deps.store.getDocument<{ id: string; last: AgentResult; day: string; runs: number }>(C.agents, a.id);
      return { id: a.id, last: d?.last, runsToday: d?.day === day ? d.runs : 0 };
    });
  }

  /** One strategy on one instrument, through the fixed order of the team. */
  private async look(st: Strategy, inst: string, s: MarketSnapshot, snaps: Map<string, MarketSnapshot>, accounts: BotAccount[]): Promise<void> {
    const candles = await this.candles(inst, st.timeframe);
    if (candles.length < 210) throw new Error('te weinig koershistorie');
    const x: Indicators = withHigher(candles, await this.higher(st, inst));
    const i = candles.length - 1;
    const conditions = st.conditions(x, i, st.params);
    const met = conditions.filter((c) => c.met).length;
    const id = `sig_${st.id}_${inst}_${candles[i].time.slice(0, 16).replace(/\D/g, '')}`;
    for (const old of this.signals(2000).filter((o) => o.strategyId === st.id && o.instrument === inst && o.id !== id && ['research', 'confirm', 'paper_possible', 'approval', 'blocked'].includes(o.status))) {
      for (const d of old.decisions) if (d.action === 'approval' && d.approvalId) await this.deps.withdraw(d.approvalId, 'De situatie is voorbij: er is een nieuwe candle.').catch(() => undefined);
      this.putSignal({ ...old, status: 'done' });
    }
    if (this.deps.store.getDocument(C.signals, id) || met < conditions.length - (st.timeframe < 15 ? 0 : 2)) return; // a nearly complete setup every minute would only be noise

    const complete = met === conditions.length;
    const others = [...snaps].filter(([k, v]) => k !== inst && v.changePct !== undefined).map(([, v]) => v.changePct!);
    const event = this.eventNow();
    const fs = factors(x, i, s, { sectorPct: others.length ? sum(others) / others.length : undefined, event, eventsKnown: this.events().length > 0 });
    const market = conditionOf(x, i);
    const conf = confidenceOf(fs, met / conditions.length);
    const { stop, target } = st.levels(x, i, st.params);
    const missing = conditions.filter((c) => !c.met).map((c) => c.label.toLowerCase());
    const counter = [...fs.filter((f) => f.verdict === 'negatief').map((f) => `${f.name}: ${f.text}`), 'De beweging kan vals zijn en de koers kan terugvallen.', 'Nieuws is niet meegewogen: er is geen nieuwsbron.'];
    const text = (names: string[]) => fs.filter((f) => names.includes(f.name)).map((f) => `${f.name}: ${f.text}`);

    const team: AgentResult[] = [
      this.agent('market', 'akkoord', `${instrumentName(inst)} staat op ${nl(s.price)} in een ${market}.`, { evidence: text(['Liquiditeit', 'Spread', 'Sectorsterkte']), risks: text(['Volatiliteit']), next: 'Technische analyse.' }),
      this.agent('technical', complete ? 'akkoord' : 'wachten', `De setup voldoet aan ${met} van de ${conditions.length} voorwaarden.`, { evidence: text(['Trend', 'Momentum', 'Volume', 'Steun en weerstand', 'Marktstructuur']), confidence: conf, risks: [`Ongeldig als de koers onder ${nl(stop)} komt.`], recommendation: complete ? 'Verder onderzoeken.' : 'Wachten op bevestiging.', next: missing.length ? `Nog niet bevestigd: ${missing.join('; ')}.` : 'Geen.' }),
      this.agent('macro', event ? 'bezwaar' : 'geen_data', event ?? 'Geen risicomoment in de buurt dat jij invulde. Andere cijfers zijn niet gekoppeld.', { risks: ['Een onverwacht bericht kan de koers snel bewegen.'], recommendation: event ? 'Geen trade.' : 'Doorgaan met extra voorzichtigheid.', next: event ? 'Wachten tot het moment voorbij is.' : 'Geen.' }),
      this.agent('news', 'geen_data', 'Er is geen nieuwsbron gekoppeld, dus nieuws telt niet mee.', { risks: ['Je mist mogelijk belangrijk nieuws.'], next: 'Kijk zelf naar het nieuws.' }),
    ];
    const bt = this.latestBacktest(st.id);
    team.push(
      this.agent('strategy', complete ? 'akkoord' : 'wachten', complete ? `Past bij alle regels van "${st.name}" versie ${st.version}.` : `Past nog niet bij alle regels van "${st.name}".`, { evidence: conditions.map((c) => `${c.met ? 'Ja' : 'Nee'}: ${c.label}`), next: complete ? 'Risicocontrole.' : 'Wachten.' }),
      this.agent('backtest', bt ? 'akkoord' : 'geen_data', bt ? `Laatste test: ${BACKTEST_VERDICT_LABEL[bt.verdict].toLowerCase()}, ${bt.all.trades} trades, ${nl(bt.all.returnPct)}% na kosten. ${PAST_RESULTS}` : 'Deze strategie is nog niet getest op oude koersen.', { risks: bt?.warnings ?? [], next: bt ? 'Geen.' : 'Eerst een backtest doen.' }),
    );

    const verdicts = await Promise.all(accounts.map(async (a) => ({ a, v: await this.risk(a, st, s, { entry: s.ask, stop, target }, candles[i].time) })));
    const first = verdicts.find(({ a }) => a.strategies.includes(st.id)) ?? verdicts.find(({ a }) => a.instruments.includes(inst))!;
    const allNo = verdicts.every(({ v }) => !v.ok);
    team.push(
      this.agent('risk', first.v.ok ? 'akkoord' : 'bezwaar', first.v.ok ? `Alle ${first.v.items.length} controles zijn goed. Risico ${nl(first.v.riskPct)}% van de rekening.` : `Trade geblokkeerd door Risk Manager. Reden: ${first.v.blocks[0]}`, { evidence: first.v.items.map((k) => `${k.ok ? 'Goed' : 'Nee'} · ${k.label}: ${k.text}`), risks: first.v.blocks, recommendation: first.v.ok ? 'Mag geoefend worden.' : 'Geen trade.', next: first.v.action }),
    );
    const same = this.trades().filter((t) => t.status === 'open' && t.instrument === inst).length;
    team.push(this.agent('portfolio', same ? 'bezwaar' : 'akkoord', same ? `Dit instrument loopt al op ${same} ${same === 1 ? 'rekening' : 'rekeningen'}.` : 'Geen dubbele positie op je rekeningen.', { next: 'Geen.' }));

    const explain = {
      sees: `${instrumentName(inst)} zit in een ${market}. Er kloppen ${met} van de ${conditions.length} voorwaarden van "${st.name}".`,
      why: st.goal,
      wrong: `De koers kan omdraaien. Onder ${nl(stop)} klopt het idee niet meer. ${counter[0]}`,
      botDoes: '',
      youDo: '',
    };
    const vague = certaintyPhrases(JSON.stringify([explain, team]));
    team.push(this.agent('compliance', vague.length ? 'bezwaar' : 'akkoord', vague.length ? 'De uitleg klinkt te zeker. Geen trade.' : 'Alleen virtueel geld, risico staat erbij, geen beloftes.', { evidence: vague, next: 'Geen.' }));

    let sig: TradeSignal = {
      id,
      instrument: inst,
      strategyId: st.id,
      strategyName: st.name,
      strategyVersion: st.version,
      timeframe: st.timeframe,
      direction: 'long',
      candleTime: candles[i].time,
      createdAt: this.iso(),
      updatedAt: this.iso(),
      status: complete ? 'blocked' : 'confirm',
      entry: s.ask,
      stop,
      target,
      conditions,
      factors: fs,
      marketCondition: market,
      confidence: conf,
      explain,
      counter,
      agents: team,
      decisions: [],
      origin: this.origin,
      source: s.source,
    };
    const decisions: SignalDecision[] = [];
    for (const { a, v } of verdicts.filter((o) => o.a.instruments.includes(inst))) {
      const base = { accountId: a.id, accountName: a.name, verdict: v };
      if (!complete) decisions.push({ ...base, action: 'blocked', reason: 'Nog niet alle voorwaarden kloppen.' });
      else if (!v.ok || vague.length) decisions.push({ ...base, action: 'blocked', reason: v.blocks[0] ?? 'De uitleg klinkt te zeker.' });
      else if (a.mode === 'read_only') decisions.push({ ...base, action: 'signal_only', reason: 'Deze rekening staat op alleen kijken.' });
      else if (!a.strategies.includes(st.id)) decisions.push({ ...base, action: 'signal_only', reason: 'Je hebt deze strategie nog niet aangezet.' });
      else if (a.approvalRequired) decisions.push({ ...base, action: 'approval', reason: 'Jij beslist eerst.', approvalId: undefined });
      else {
        const t = this.openTrade(a, sig, { ...base, action: 'paper', reason: '' }, s);
        decisions.push({ ...base, action: 'paper', reason: 'Virtueel geopend.', tradeId: t.id });
      }
    }
    sig = { ...sig, decisions, status: complete ? this.statusOf(decisions) : 'confirm' };
    const opened = decisions.filter((d) => d.tradeId).length;
    team.push(
      this.agent('paper', opened ? 'uitgevoerd' : 'wachten', opened ? `Virtueel geopend op ${opened} ${opened === 1 ? 'rekening' : 'rekeningen'}.` : 'Niets geopend.', { recommendation: 'Echt geld speelt geen rol.', next: opened ? 'Stop en doel bewaken.' : decisions[0]?.reason ?? 'Wachten.' }),
      this.agent('journal', 'uitgevoerd', 'Deze analyse staat in het logboek.'),
    );
    sig.explain.botDoes = opened ? 'De bot oefent hiermee met virtueel geld. Er wordt geen echt geld gebruikt.' : 'Alleen volgen. Er wordt geen echt geld gebruikt.';
    sig.explain.youDo = sig.status === 'approval' ? 'Beslis in het Approval Center of de bot dit mag oefenen.' : sig.status === 'paper_possible' ? 'Niets hoeft. Wil je dat de bot hiermee oefent, zet dan de strategie aan.' : 'Niets, de bot volgt dit verder.';
    this.putSignal(sig);
    this.deps.guard().log('signal', `${st.name} op ${instrumentName(inst)}: ${met} van ${conditions.length} voorwaarden, ${allNo ? 'geblokkeerd door de Risk Manager' : 'risico akkoord'}.`, [s.source, 'vaste regels, geen AI'], { signalId: id });
    for (const d of decisions.filter((k) => k.action === 'approval')) {
      d.approvalId = await this.deps.propose({ kind: 'paper_trade', accountId: d.accountId, signalId: id }, `${st.name} op ${instrumentName(inst)}: alle voorwaarden kloppen.`);
      this.putSignal(sig);
    }
    if (complete && !allNo && !opened) this.notice(`setup:${id}`, 'info', sig.status === 'approval' ? `Setup wacht op jou: ${st.name} op ${instrumentName(inst)}.` : `Interessante setup: ${st.name} op ${instrumentName(inst)}. Alleen een signaal.`);
  }

  private async risk(a: BotAccount, st: Strategy, s: MarketSnapshot, t: { entry: number; stop: number; target: number }, candleTime: string) {
    const inst = s.symbol;
    const open = this.trades(a.id).filter((x) => x.status === 'open');
    const correlations = await Promise.all(open.map(async (o) => ({ instrument: instrumentName(o.instrument), value: o.instrument === inst ? 1 : await Promise.all([this.candles(inst, st.timeframe), this.candles(o.instrument, st.timeframe)]).then(([p, q]) => correlation(p, q)).catch(() => undefined) })));
    const now = this.deps.now();
    return checkRisk({
      now,
      account: a,
      state: this.state(a),
      open,
      candidate: { instrument: inst, ...t },
      market: s,
      signalAgeMin: (now.getTime() - Date.parse(candleTime)) / MIN - st.timeframe,
      maxSignalAgeMin: Math.min(60, Math.max(1.5, st.timeframe / 4)),
      correlations,
      event: this.eventNow(),
      brokerOk: true,
      stops: this.stopReasons(a.id, st.id, inst),
    });
  }

  private summaryAgents(accounts: BotAccount[], seen: string[]): void {
    const closed = this.trades().filter((t) => t.status === 'closed');
    const open = this.trades().filter((t) => t.status === 'open').length;
    if (seen.length) this.agent('market', 'uitgevoerd', `Volgt ${seen.map(instrumentName).join(', ')}.`);
    if (!this.signals(1).length && seen.length) this.agent('technical', 'uitgevoerd', 'Bekeek alle strategieën. Nu is er geen setup die bijna compleet is.', { recommendation: 'Wachten.' });
    const hit = accounts.flatMap((a) => this.state(a).limitsHit.map((h) => `${a.name}: ${h}`));
    this.agent('risk', hit.length ? 'bezwaar' : 'akkoord', hit.length ? `Limiet bereikt. ${hit.join('. ')}.` : 'Alle rekeningen zitten binnen hun limieten.', { risks: hit, recommendation: hit.length ? 'Geen nieuwe trades.' : 'Doorgaan.' });
    this.agent('paper', 'uitgevoerd', open ? `Bewaakt ${open} virtuele ${open === 1 ? 'positie' : 'posities'}.` : 'Er lopen geen virtuele posities.');
    this.agent('portfolio', 'uitgevoerd', `${accounts.length} ${accounts.length === 1 ? 'rekening' : 'rekeningen'}, samen ${open} open ${open === 1 ? 'positie' : 'posities'}.`);
    this.agent('performance', closed.length ? 'uitgevoerd' : 'geen_data', closed.length ? `${closed.length} afgeronde paper trades, netto ${nl(sum(closed.map((t) => t.pnl ?? 0)))}. ${PAST_RESULTS}` : 'Nog geen afgeronde paper trades.');
    const lock = executionGuard({ signalId: '-', instrument: '-', quantity: 0 }, { riskOk: false, killed: this.deps.guard().kill().on, alreadySent: [] });
    this.agent('execution', 'bezwaar', lock.reasons[0], { recommendation: 'Geen echte orders.' });
    this.agent('compliance', 'akkoord', 'Echte orders staan uit. Alles is virtueel.');
    this.agent('orchestrator', 'uitgevoerd', `Ronde klaar: ${seen.length} instrumenten en ${STRATEGIES.length} strategieën bekeken.`, { next: `Volgende ronde over ${this.every()} min, als monitoring aanstaat.` });
  }

  // ---- strategies and backtests ----

  latestBacktest(strategyId: string): StrategyBacktest | undefined {
    return this.deps.store
      .listDocuments<StrategyBacktest>(C.backtests, 500)
      .filter((b) => b.strategyId === strategyId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  }

  strategies(pending: { input: unknown }[] = []): StrategyView[] {
    const asked = pending.map((p) => p.input as TradingChange);
    const accounts = this.accounts();
    const all = this.trades();
    return STRATEGIES.map((s) => {
      const mine = all.filter((t) => t.strategyId === s.id);
      const closed = mine.filter((t) => t.status === 'closed');
      return {
        id: s.id,
        name: s.name,
        goal: s.goal,
        timeframe: s.timeframe,
        version: s.version,
        changedAt: s.changedAt,
        agent: 'Strategy Agent',
        instruments: s.markets ? `Alleen ${s.markets.map(instrumentName).join(' en ')}` : 'Alles wat op je rekening is toegestaan',
        conditions: s.conditions(EMPTY, 0, s.params).map((c) => c.label),
        entry: s.entry,
        exit: s.exit,
        stop: s.stop,
        target: s.target,
        risk: 'De Risk Engine bepaalt de grootte: hooguit het risico per trade van je rekening.',
        exclusions: s.exclusions,
        activeOn: accounts.filter((a) => a.strategies.includes(s.id)).map((a) => a.id),
        pendingOn: asked.flatMap((c) => (c.kind === 'strategy' && c.strategyId === s.id ? [c.accountId] : [])),
        stopped: this.stopFor('strategy', s.id),
        backtest: this.latestBacktest(s.id),
        paper: { trades: closed.length, open: mine.length - closed.length, pnl: sum(closed.map((t) => t.pnl ?? 0)), winRate: closed.length ? closed.filter((t) => (t.pnl ?? 0) > 0).length / closed.length : undefined },
      };
    });
  }

  async backtest(strategyId: string, input: { accountId?: string; timeframe?: number } = {}): Promise<StrategyBacktest> {
    const s = strategyById(strategyId);
    if (!s) throw new TradingGuardError('Deze strategie bestaat niet.', 404);
    const live = this.live;
    if (!live?.candles || !live.snapshot) throw new TradingGuardError('Zet eerst de gratis koersen aan. Een backtest heeft oude koersen nodig.', 409);
    const a = input.accountId ? this.account(input.accountId) : this.accounts()[0];
    const timeframe = input.timeframe ?? s.timeframe;
    try {
      const data = [];
      const spreads: number[] = [];
      for (const i of s.markets ?? a.instruments) {
        data.push({ instrument: i, candles: await this.candles(i, timeframe), higher: await this.higher(s, i) });
        spreads.push(spreadPct(await live.snapshot(i)));
      }
      const r = runBacktest(s, data, { feePct: a.feePct, slippagePct: a.slippagePct, spreadPct: Math.max(...spreads) }, timeframe);
      const saved = this.deps.store.putDocument(C.backtests, { ...r, id: newId('bbt'), origin: this.origin, source: live.label, createdAt: this.iso() } satisfies StrategyBacktest);
      const text = `Backtest "${s.name}" (${timeframeLabel(timeframe)}): ${BACKTEST_VERDICT_LABEL[r.verdict].toLowerCase()}, ${r.all.trades} trades, ${nl(r.all.returnPct)}% na kosten. ${PAST_RESULTS}`;
      this.deps.guard().log('backtest', text, [live.label]);
      this.agent('backtest', 'uitgevoerd', text, { evidence: r.assumptions, risks: r.warnings, recommendation: r.verdict === 'geschikt_om_te_oefenen' ? 'Oefenen met virtueel geld kan.' : 'Wees voorzichtig: dit is geen bewijs dat het werkt.', next: 'Jij beslist of de strategie mag oefenen.' });
      return saved;
    } catch (err) {
      if (err instanceof TradingGuardError) throw err;
      throw new TradingGuardError((err as Error).message, err instanceof MarketDataError ? err.status : 422);
    }
  }

  /** The ICT checklist for Nasdaq and gold, from 4 hours down to the entry chart. Only looks: it stores nothing and opens nothing. */
  async ict(): Promise<IctView> {
    const small = STRATEGIES.filter((s) => s.markets && s.higher);
    const markets = await Promise.all(
      (this.live?.candles ? ICT_MARKETS : []).map(async (instrument): Promise<IctView['markets'][number]> => {
        try {
          const views = await Promise.all(
            small.map(async (st) => {
              const x = withHigher(await this.candles(instrument, st.timeframe), await this.higher(st, instrument));
              const i = x.c.length - 1;
              if (i < 200) throw new Error('Te weinig koershistorie.');
              const s = fastSetup(x, i);
              const at = closesAt(x, i);
              const trends = [...st.higher!].reverse().map((m) => ({ timeframe: m, direction: direction(x.up![m], lastBefore(x.up![m], m, at)) }));
              return { instrument, timeframe: st.timeframe, trends, price: x.close[i], at: x.c[i].time, steps: st.conditions(x, i, st.params), swept: s.swept?.level, shift: s.shift?.level, gap: s.gap && { low: s.gap.low, high: s.gap.high, kind: s.gap.kind }, plan: s.retest ? { entry: x.close[i], ...st.levels(x, i, st.params) } : undefined };
            }),
          );
          const met = (v: (typeof views)[number]) => v.steps.filter((k) => k.met).length;
          return views.sort((a, b) => met(b) - met(a))[0];
        } catch (err) {
          return { instrument, price: 0, at: this.iso(), steps: [], error: (err as Error).message };
        }
      }),
    );
    return { killZone: killZone(this.deps.now().getTime()), markets };
  }

  /** On needs a backtest and your approval; off is always allowed at once. */
  async setStrategy(strategyId: string, input: { accountId: string; on: boolean }): Promise<{ approvalId?: string }> {
    const s = strategyById(strategyId);
    if (!s) throw new TradingGuardError('Deze strategie bestaat niet.', 404);
    const a = this.account(input.accountId);
    if (!input.on) {
      this.save({ ...a, strategies: a.strategies.filter((x) => x !== strategyId) });
      this.deps.guard().log('policy', `Strategie "${s.name}" uitgezet op ${a.name}.`, ['jij']);
      return {};
    }
    if (a.strategies.includes(strategyId)) throw new TradingGuardError('Deze strategie staat al aan.', 409);
    if (this.latestBacktest(strategyId)?.strategyVersion !== s.version) throw new TradingGuardError('Doe eerst een backtest, zodat je weet waar je ja tegen zegt.', 409);
    return { approvalId: await this.deps.propose({ kind: 'strategy', accountId: a.id, strategyId, version: s.version }, `Je wilt "${s.name}" laten oefenen met virtueel geld.`) };
  }

  // ---- what the Approval Center shows and does ----

  describe(c: TradingChange): { action: string; target: string; preview: string } {
    const a = this.account(c.accountId);
    const money = (pct: number) => `${nl((this.state(a).equity * pct) / 100)} ${a.currency}`;
    const lines = (o: { what: string; why: string; inst: string; risk: string; cost: string; worst: string; limits: string }) =>
      [`Wat gaat er gebeuren? ${o.what}`, `Waarom? ${o.why}`, `Op welk account? ${a.name} (PAPER TRADE, virtueel geld)`, `Met welk instrument? ${o.inst}`, `Hoe groot is het risico? ${o.risk}`, `Wat kan het kosten? ${o.cost}`, `Wat is het worst-case scenario? ${o.worst}`, `Welke limieten gelden? ${o.limits}`, '', 'REAL ORDER DISABLED: er gaat geen order naar een broker.', TRADING_DISCLAIMER].join('\n');
    const l = a.limits;
    const limits = `Per trade ${nl(l.maxRiskPct)}%, per dag ${nl(l.dailyLossPct)}%, per week ${nl(l.weeklyLossPct)}%, per maand ${nl(l.monthlyLossPct)}%, ${l.maxTradesPerDay} trades per dag, ${l.maxOpenPositions} tegelijk, hefboom ${l.maxLeverage}x.`;
    const names = a.instruments.map(instrumentName).join(', ');
    const none = 'Geen echt geld. Koersen zijn gratis; virtuele handelskosten tellen mee in het resultaat.';
    if (c.kind === 'limits') {
      const list = Object.entries(c.limits).map(([k, v]) => { const i = BOT_LIMIT_INFO[k as keyof BotLimits]; return `${i.label}: van ${nl(l[k as keyof BotLimits])}${i.unit} naar ${nl(v)}${i.unit}`; }).join('; ');
      return { action: `Limiet verruimen op ${a.name}`, target: a.name, preview: lines({ what: list, why: 'Jij vroeg dit aan.', inst: names, risk: 'Groter dan nu: de bot mag meer virtueel geld verliezen.', cost: none, worst: `De nieuwe grens wordt helemaal gebruikt.`, limits }) };
    }
    if (c.kind === 'instruments') return { action: `Instrumenten wijzigen op ${a.name}`, target: a.name, preview: lines({ what: `De bot volgt voortaan: ${c.instruments.map(instrumentName).join(', ')}.`, why: 'Jij vroeg dit aan.', inst: c.instruments.map(instrumentName).join(', '), risk: 'Een ander instrument kan harder bewegen.', cost: none, worst: `Verlies tot je daglimiet van ${money(l.dailyLossPct)} virtueel.`, limits }) };
    if (c.kind === 'strategy') {
      const s = strategyById(c.strategyId);
      const b = this.latestBacktest(c.strategyId);
      return { action: `Strategie "${s?.name ?? c.strategyId}" laten oefenen`, target: a.name, preview: lines({ what: `De bot opent zelf paper trades volgens "${s?.name}" versie ${c.version}. Ook als je slaapt, zolang monitoring aanstaat.`, why: b ? `Backtest: ${BACKTEST_VERDICT_LABEL[b.verdict].toLowerCase()}, ${b.all.trades} trades, ${nl(b.all.returnPct)}% na kosten, grootste terugval ${nl(b.all.maxDrawdownPct)}%. ${PAST_RESULTS}` : 'Nog geen backtest.', inst: names, risk: `Ongeveer ${money(l.maxRiskPct)} virtueel per trade.`, cost: none, worst: `Verlies tot je daglimiet van ${money(l.dailyLossPct)} en maandlimiet van ${money(l.monthlyLossPct)} virtueel.`, limits }) };
    }
    const sig = this.deps.store.getDocument<TradeSignal>(C.signals, c.signalId);
    const v = sig?.decisions.find((d) => d.accountId === a.id)?.verdict;
    return { action: `Eén paper trade openen: ${sig ? instrumentName(sig.instrument) : 'onbekend signaal'}`, target: a.name, preview: lines({ what: v ? `Virtueel kopen voor ${nl(v.value)} ${a.currency}, stop ${nl(sig!.stop)}, doel ${nl(sig!.target)}.` : 'Dit signaal bestaat niet meer.', why: sig?.explain.sees ?? '-', inst: sig ? instrumentName(sig.instrument) : '-', risk: v ? `${nl(v.riskAmount)} ${a.currency} virtueel (${nl(v.riskPct)}%).` : '-', cost: v ? `Virtuele kosten ${nl(v.costs.total)}: handelskosten ${nl(v.costs.fees)}, spread ${nl(v.costs.spread)}, slippage ${nl(v.costs.slippage)}. Data en API: 0.` : '-', worst: 'Een plotselinge koerssprong kan verder gaan dan de stop. Dan is het virtuele verlies groter.', limits }) };
  }

  async apply(c: TradingChange): Promise<{ text: string }> {
    const a = this.account(c.accountId);
    if (this.deps.guard().kill().on) throw new TradingGuardError('De kill switch staat aan: dit is niet uitgevoerd.', 423);
    let text: string;
    if (c.kind === 'limits') {
      const { limits } = accountPatchSchema.parse({ limits: c.limits });
      this.save({ ...a, limits: { ...a.limits, ...limits } });
      text = `Limieten van ${a.name} verruimd.`;
    } else if (c.kind === 'instruments') {
      if (this.live?.snapshot) for (const i of c.instruments) await this.live.snapshot(i);
      this.save({ ...a, instruments: c.instruments });
      text = `${a.name} volgt nu ${c.instruments.map(instrumentName).join(', ')}.`;
    } else if (c.kind === 'strategy') {
      if (strategyById(c.strategyId)?.version !== c.version) throw new TradingGuardError('De strategie is intussen gewijzigd. Vraag het opnieuw aan.', 409);
      this.save({ ...a, strategies: [...new Set([...a.strategies, c.strategyId])] });
      text = `"${strategyById(c.strategyId)!.name}" mag oefenen op ${a.name}, met virtueel geld.`;
    } else {
      const sig = this.deps.store.getDocument<TradeSignal>(C.signals, c.signalId);
      const st = sig && strategyById(sig.strategyId);
      const had = sig?.decisions.find((d) => d.accountId === a.id);
      if (!sig || !st || had?.action !== 'approval') throw new TradingGuardError('Dit signaal is al afgehandeld of verlopen.', 409);
      if (!this.live?.snapshot) throw new TradingGuardError('Er zijn geen koersen.', 409);
      // Checked again with the price of this moment: a yes from an hour ago is no reason to skip the Risk Manager.
      const s = await this.live.snapshot(sig.instrument);
      const drift = Math.abs(s.ask / sig.entry - 1) * 100;
      const v = await this.risk(a, st, s, { entry: s.ask, stop: sig.stop, target: sig.target }, sig.candleTime);
      if (drift > 1 || !v.ok) {
        const reason = drift > 1 ? `De koers is ${nl(drift)}% verschoven sinds het signaal.` : `Trade geblokkeerd door Risk Manager. ${v.blocks[0]}`;
        const decisions = sig.decisions.map((d) => (d === had ? { ...d, action: 'blocked' as const, reason, verdict: v } : d));
        this.putSignal({ ...sig, decisions, status: this.statusOf(decisions) });
        throw new TradingGuardError(reason, 409);
      }
      const t = this.openTrade(a, sig, { ...had, verdict: v }, s);
      const decisions = sig.decisions.map((d) => (d === had ? { ...d, action: 'paper' as const, reason: 'Virtueel geopend na jouw goedkeuring.', verdict: v, tradeId: t.id } : d));
      this.putSignal({ ...sig, decisions, status: 'running' });
      text = `Paper trade geopend op ${a.name} (virtueel geld).`;
    }
    this.deps.guard().log('policy', `${text} Goedgekeurd door jou.`, ['Approval Center']);
    return { text };
  }

  // ---- overview and reports ----

  overview(pending: unknown[]): TradingBotOverview {
    const s = this.settings();
    const kill = this.deps.guard().kill();
    const accounts = this.accounts().map((a) => ({ ...a, state: this.state(a), stopped: this.stopFor('account', a.id) }));
    const open = this.trades().filter((t) => t.status === 'open');
    const now = this.deps.now();
    const asleep = s.monitor && !!s.lastRunAt && now.getTime() - Date.parse(s.lastRunAt) > 4 * TICK_MINUTES * MIN && (s.night || !nightHour(now));
    const waiting = pending.length;
    const on = !!this.live;
    const strategies = this.strategies();
    const hit = accounts.flatMap((a) => a.state.limitsHit);
    const error = on ? s.lastError : undefined;
    const system: TradingBotOverview['system'] = kill.on
      ? { level: 'stopped', label: 'GESTOPT', text: 'De kill switch staat aan. Er komen geen nieuwe trades.' }
      : this.deps.paused()
        ? { level: 'stopped', label: 'PAUZE', text: 'Alles staat op pauze. Er komen geen nieuwe trades.' }
        : error || asleep || hit.length || open.some((t) => t.error)
          ? { level: 'attention', label: 'LET OP', text: error ?? (asleep ? 'De bot heeft een tijd niet gekeken. Misschien sliep je Mac.' : hit.length ? `Een limiet is bereikt: ${hit[0]}.` : 'Een paper trade kan nu niet gecontroleerd worden.') }
          : { level: 'safe', label: 'SAFE', text: 'Er gebeurt niets met echt geld.' };
    const todo: BotAction[] = [];
    if (kill.on) todo.push({ text: 'Kill switch bekijken', why: 'Alles staat stil tot jij hem uitzet.' });
    if (!on) todo.push({ text: 'Gratis koersen aanzetten', why: 'Openbare koersen van Kraken en Hyperliquid. Geen account, geen kosten.', do: 'source' });
    if (waiting) todo.push({ text: `${waiting} ${waiting === 1 ? 'verzoek' : 'verzoeken'} beoordelen`, why: 'De bot wacht op jouw beslissing.', href: '#/approvals' });
    if (on && !strategies.some((x) => x.backtest)) todo.push({ text: 'Een strategie testen', why: 'Kijk eerst hoe de regels het deden op oude koersen. Gratis.', tab: 'strategies' });
    else if (on && !waiting && !accounts.some((a) => a.strategies.length)) todo.push({ text: 'Een strategie laten oefenen', why: 'Tot die tijd geeft de bot alleen signalen.', tab: 'strategies' });
    if (on && !s.monitor) todo.push({ text: 'Monitoring aanzetten', why: 'De bot kijkt dan vanzelf naar de markt.', do: 'monitor' });
    const busy: string[] = [];
    if (this.running) busy.push('Het team is nu bezig met een ronde.');
    if (s.monitor && on) {
      busy.push(`Market Research volgt ${[...new Set(accounts.flatMap((a) => a.instruments))].map(instrumentName).join(', ')}`);
      busy.push(open.length ? `Paper Trading bewaakt ${open.length} virtuele ${open.length === 1 ? 'positie' : 'posities'}` : 'Strategy zoekt naar een nieuwe setup');
      busy.push('Risk Manager bewaakt de limieten');
    }
    const live = this.signals(200).filter((x) => x.status !== 'done');
    const order: SignalStatus[] = ['approval', 'running', 'paper_possible', 'confirm', 'blocked', 'research'];
    return {
      mode: accounts.some((a) => a.mode === 'paper') ? 'paper' : 'read_only',
      realOrders: false,
      system,
      source: { state: this.deps.demo ? 'demo' : !on ? 'off' : s.lastError?.startsWith('Koersbron') ? 'error' : 'on', label: this.live?.label ?? 'Geen koersen', canSwitch: !this.deps.demo && (!on || s.publicPrices), lastOk: s.lastOk, error },
      monitor: { on: s.monitor, night: s.night, lastRunAt: s.lastRunAt, intervalMin: this.every(), asleep },
      prices: (s.prices ?? []).map((p) => ({ ...p, name: instrumentName(p.instrument) })),
      now: busy.slice(0, 3),
      signals: live.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).slice(0, 3),
      todo: todo.slice(0, 3),
      accounts,
      positions: open,
      stops: this.stops(),
      notices: this.notices().filter((n) => !n.read).slice(0, 3),
      events: this.events(),
      approvals: waiting,
    };
  }

  report(period: BotReport['period']): BotReport {
    const d = new Date(this.deps.now());
    d.setHours(0, 0, 0, 0);
    if (period !== 'day') d.setDate(d.getDate() - (period === 'week' ? 6 : 29));
    const from = d.toISOString();
    const all = this.trades();
    const closed = all.filter((t) => t.status === 'closed' && t.closedAt! >= from).sort((a, b) => a.closedAt!.localeCompare(b.closedAt!));
    const signals = this.signals(2000).filter((s) => s.createdAt >= from);
    const per = new Map<string, number>();
    closed.forEach((t) => per.set(t.setup, (per.get(t.setup) ?? 0) + (t.pnl ?? 0)));
    const ranked = [...per].map(([strategy, pnl]) => ({ strategy, pnl })).sort((a, b) => b.pnl - a.pnl);
    let run = 0;
    let peak = 0;
    let dd = 0;
    for (const t of closed) ((run += t.pnl ?? 0), (peak = Math.max(peak, run)), (dd = Math.max(dd, peak - run)));
    const learn: string[] = [];
    if (!closed.length) learn.push('Er zijn nog geen afgeronde paper trades in deze periode.');
    else if (closed.length < 30) learn.push(`Met ${closed.length} ${closed.length === 1 ? 'trade' : 'trades'} is het vooral toeval. Verander nog niets.`);
    const costs = sum(closed.map((t) => t.fees + t.spreadCost + t.slippageCost));
    if (closed.length && costs > Math.abs(run)) learn.push('De kosten zijn groter dan het resultaat: minder vaak handelen kan helpen.');
    const why = new Map<string, number>();
    signals.filter((s) => s.status === 'blocked' || s.decisions.some((x) => x.action === 'blocked' && x.verdict.blocks.length)).forEach((s) => s.decisions[0]?.verdict.blocks.forEach((b) => why.set(b.split(':')[0], (why.get(b.split(':')[0]) ?? 0) + 1)));
    const top = [...why].sort((a, b) => b[1] - a[1])[0];
    if (top) learn.push(`Vaakst geblokkeerd door: ${top[0].toLowerCase()} (${top[1]}×).`);
    learn.push(PAST_RESULTS);
    return {
      period,
      from,
      opened: all.filter((t) => t.openedAt >= from).length,
      winners: closed.filter((t) => (t.pnl ?? 0) > 0).length,
      losers: closed.filter((t) => (t.pnl ?? 0) <= 0).length,
      net: run,
      costs,
      maxDrawdown: dd,
      best: ranked[0],
      worst: ranked.length > 1 ? ranked.at(-1) : undefined,
      signals: signals.length,
      blocked: signals.filter((s) => s.decisions.length > 0 && s.decisions.every((x) => !x.verdict.ok)).length,
      learn,
      perAccount: this.accounts().map((a) => { const mine = closed.filter((t) => t.accountId === a.id); return { id: a.id, name: a.name, currency: a.currency, net: sum(mine.map((t) => t.pnl ?? 0)), closed: mine.length }; }),
    };
  }
}

/** Two flat candles, only to read the names of a strategy's conditions. */
const EMPTY = indicators([0, 1].map((i) => ({ time: new Date(i).toISOString(), open: 1, high: 1, low: 1, close: 1, volume: 1 })));
