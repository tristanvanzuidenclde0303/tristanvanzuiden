import type { DataOrigin } from './origin';

/**
 * Trading Lab: analysis, education and paper trading only. There is no broker, no market-data feed,
 * no order and no money in this app. Every price comes from you.
 */
export const TRADING_RULES_SHORT = 'Alleen analyse, educatie en paper trading (oefenen met nepgeld). Geen orders, geen geld, geen broker, geen financieel advies.';

export const TRADE_DIRECTIONS = ['long', 'short'] as const;
export type TradeDirection = (typeof TRADE_DIRECTIONS)[number];

/** paper: an exercise with fake money. past: an earlier trade you log by hand to learn from (nothing is linked to a broker). */
export const TRADE_KINDS = ['paper', 'past'] as const;
export type TradeKind = (typeof TRADE_KINDS)[number];

export const HYPOTHESIS_OUTCOMES = ['open', 'confirmed', 'refuted', 'unclear'] as const;
export type HypothesisOutcome = (typeof HYPOTHESIS_OUTCOMES)[number];
export const HYPOTHESIS_OUTCOME_LABELS: Record<HypothesisOutcome, string> = { open: 'nog open', confirmed: 'bevestigd', refuted: 'weerlegd', unclear: 'onduidelijk' };

export interface Hypothesis {
  /** What you expect and why. */
  statement: string;
  assumptions: string[];
  /** When the idea is wrong (the reason to get out). */
  invalidation: string;
  outcome: HypothesisOutcome;
}

export interface JournalEntry {
  at: string;
  text: string;
}

export interface TradeReview {
  followedPlan: boolean | null;
  lesson: string;
}

export interface Trade {
  id: string;
  kind: TradeKind;
  instrument: string;
  direction: TradeDirection;
  strategy?: string;
  entryPrice: number;
  quantity: number;
  stopPrice?: number;
  targetPrice?: number;
  fees?: number;
  openedAt: string;
  status: 'open' | 'closed';
  exitPrice?: number;
  closedAt?: string;
  hypothesis: Hypothesis;
  journal: JournalEntry[];
  review?: TradeReview;
  /** Always 'user': prices and results are typed by you, never fetched. */
  origin: DataOrigin;
  createdAt: string;
  updatedAt: string;
}

export interface PaperAccount {
  startingCapital: number;
  currency: string;
  /** Warn above this risk per trade, as % of paper capital. */
  maxRiskPct: number;
  updatedAt: string;
}

export interface TradeMetrics {
  /** |entry − stop| × quantity; undefined without a stop. */
  risk?: number;
  riskPct?: number;
  reward?: number;
  /** reward / risk at the target. */
  rewardRisk?: number;
  pnl?: number;
  rMultiple?: number;
  /** What is missing to judge this trade. */
  missing: string[];
  warnings: string[];
}

export interface StrategyStats {
  strategy: string;
  trades: number;
  winRate: number;
  pnl: number;
}

export interface TradingEvaluation {
  kind: TradeKind | 'all';
  closed: number;
  open: number;
  wins: number;
  losses: number;
  winRate?: number;
  totalPnl: number;
  avgWin?: number;
  avgLoss?: number;
  /** Average result per trade. */
  expectancy?: number;
  avgR?: number;
  profitFactor?: number;
  maxDrawdown: number;
  equity?: number;
  byStrategy: StrategyStats[];
  planFollowed: { yes: number; no: number; unknown: number };
  hypotheses: Record<HypothesisOutcome, number>;
  uncertainties: string[];
  missing: string[];
}

export const ANALYSIS_KINDS = ['market', 'strategy', 'scenario', 'evaluation'] as const;
export type AnalysisKind = (typeof ANALYSIS_KINDS)[number];
export const ANALYSIS_KIND_LABELS: Record<AnalysisKind, string> = {
  market: 'Marktanalyse',
  strategy: 'Strategie',
  scenario: 'Scenario’s',
  evaluation: 'Evaluatie van eerdere trades',
};

export interface AnalysisScenario {
  name: string;
  description: string;
  /** What has to happen for this scenario. */
  conditions: string[];
  /** What would show it is (not) happening. */
  signals: string[];
}

export interface TradingAnalysis {
  id: string;
  kind: AnalysisKind;
  subject: string;
  question?: string;
  /** Data you gave (prices, levels, notes). The model gets nothing else. */
  userData?: string;
  summary: string;
  scenarios: AnalysisScenario[];
  risks: string[];
  assumptions: string[];
  uncertainties: string[];
  missingData: string[];
  hypotheses: string[];
  /** Phrases that sounded like certainty; shown as a warning. */
  certaintyWarnings: string[];
  /** The answer did not follow the expected structure; it is kept as text. */
  unstructured?: boolean;
  origin: DataOrigin;
  model?: string;
  createdAt: string;
}

const CERTAINTY = [
  /\b(zal|gaat) (zeker|gegarandeerd|absoluut|ongetwijfeld)\b[^.!?\n]*/gi,
  /\b(gegarandeerd|zeker weten|100 ?% (zeker|kans)|kan niet (mis|fout)gaan|risicoloos|zonder risico|onvermijdelijk|staat vast dat)\b[^.!?\n]*/gi,
  /\b(will definitely|guaranteed|can't lose|cannot lose|risk-free|sure thing|100% certain)\b[^.!?\n]*/gi,
];

/** Sentences that present a forecast as certain. */
export function certaintyPhrases(text: string): string[] {
  const found = new Set<string>();
  for (const re of CERTAINTY) for (const m of text.matchAll(re)) found.add(m[0].trim().slice(0, 160));
  return [...found];
}

const nl = (n: number, digits: number) => n.toFixed(digits).replace('.', ',');
const num = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** Risk, reward and result of one trade. Pure arithmetic on the numbers you typed. */
export function tradeMetrics(t: Pick<Trade, 'direction' | 'entryPrice' | 'quantity' | 'stopPrice' | 'targetPrice' | 'exitPrice' | 'fees' | 'status' | 'hypothesis'>, account?: Pick<PaperAccount, 'startingCapital' | 'maxRiskPct'>): TradeMetrics {
  const sign = t.direction === 'long' ? 1 : -1;
  const missing: string[] = [];
  const warnings: string[] = [];
  let risk: number | undefined;
  if (num(t.stopPrice)) {
    const perUnit = (t.entryPrice - t.stopPrice) * sign;
    if (perUnit <= 0) warnings.push(`De stop ligt aan de verkeerde kant van de instap voor een ${t.direction === 'long' ? 'long' : 'short'}-positie.`);
    else risk = perUnit * t.quantity;
  } else missing.push('Geen stop: het risico van deze trade is onbekend en niet begrensd.');
  let reward: number | undefined;
  if (num(t.targetPrice)) {
    const perUnit = (t.targetPrice - t.entryPrice) * sign;
    if (perUnit <= 0) warnings.push('Het doel ligt aan de verkeerde kant van de instap.');
    else reward = perUnit * t.quantity;
  } else missing.push('Geen doel: de verhouding tussen opbrengst en risico is onbekend.');
  if (!t.hypothesis.statement.trim()) missing.push('Geen hypothese: waarom deze trade?');
  if (!t.hypothesis.invalidation.trim()) missing.push('Geen invalidatie: wanneer is het idee fout?');
  if (t.hypothesis.assumptions.length === 0) missing.push('Geen aannames opgeschreven.');
  const riskPct = risk !== undefined && account?.startingCapital ? (risk / account.startingCapital) * 100 : undefined;
  if (riskPct !== undefined && account && riskPct > account.maxRiskPct) warnings.push(`Risico ${nl(riskPct, 1)}% van je nepkapitaal, boven je eigen grens van ${account.maxRiskPct}%.`);
  const rewardRisk = risk && reward ? reward / risk : undefined;
  if (rewardRisk !== undefined && rewardRisk < 1) warnings.push(`Het mogelijke verlies is groter dan de mogelijke winst (verhouding ${nl(rewardRisk, 2)}).`);
  let pnl: number | undefined;
  if (t.status === 'closed' && num(t.exitPrice)) pnl = (t.exitPrice - t.entryPrice) * sign * t.quantity - (t.fees ?? 0);
  const rMultiple = pnl !== undefined && risk ? pnl / risk : undefined;
  return { risk, riskPct, reward, rewardRisk, pnl, rMultiple, missing, warnings };
}

/** Statistics over closed trades, with what they cannot tell you. */
export function evaluateTrades(trades: Trade[], kind: TradeKind | 'all', account?: PaperAccount): TradingEvaluation {
  const list = trades.filter((t) => kind === 'all' || t.kind === kind);
  const closed = list.filter((t) => t.status === 'closed').sort((a, b) => (a.closedAt ?? '').localeCompare(b.closedAt ?? ''));
  const results = closed.map((t) => ({ t, m: tradeMetrics(t) }));
  const pnls = results.map((r) => r.m.pnl ?? 0);
  const winsP = pnls.filter((p) => p > 0);
  const lossesP = pnls.filter((p) => p < 0);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const rs = results.map((r) => r.m.rMultiple).filter(num);
  let peak = 0;
  let running = 0;
  let maxDrawdown = 0;
  for (const p of pnls) {
    running += p;
    peak = Math.max(peak, running);
    maxDrawdown = Math.max(maxDrawdown, peak - running);
  }
  const strategies = new Map<string, number[]>();
  results.forEach((r) => strategies.set(r.t.strategy?.trim() || 'zonder strategie', [...(strategies.get(r.t.strategy?.trim() || 'zonder strategie') ?? []), r.m.pnl ?? 0]));
  const hypotheses = { open: 0, confirmed: 0, refuted: 0, unclear: 0 } as Record<HypothesisOutcome, number>;
  list.forEach((t) => hypotheses[t.hypothesis.outcome]++);
  const planFollowed = { yes: 0, no: 0, unknown: 0 };
  closed.forEach((t) => (t.review?.followedPlan === true ? planFollowed.yes++ : t.review?.followedPlan === false ? planFollowed.no++ : planFollowed.unknown++));

  const uncertainties: string[] = [];
  if (closed.length === 0) uncertainties.push('Er zijn nog geen gesloten trades: er valt nog niets te evalueren.');
  else if (closed.length < 30) uncertainties.push(`Met ${closed.length} gesloten ${closed.length === 1 ? 'trade' : 'trades'} zegt dit vooral iets over toeval. Pas na tientallen trades worden patronen betrouwbaarder.`);
  if (kind !== 'past' && list.some((t) => t.kind === 'paper')) uncertainties.push('Paper trading heeft geen slippage, geen echte orderuitvoering en geen emoties van echt geld. Echte resultaten kunnen slechter zijn.');
  uncertainties.push('Resultaten uit het verleden voorspellen geen toekomstige resultaten.');
  const missing: string[] = [];
  const noStop = closed.filter((t) => !num(t.stopPrice)).length;
  if (noStop) missing.push(`${noStop} gesloten ${noStop === 1 ? 'trade heeft' : 'trades hebben'} geen stop, dus geen R-waarde.`);
  if (planFollowed.unknown) missing.push(`Bij ${planFollowed.unknown} gesloten ${planFollowed.unknown === 1 ? 'trade' : 'trades'} staat niet of je je plan volgde.`);
  if (hypotheses.open && closed.length) missing.push(`${closed.filter((t) => t.hypothesis.outcome === 'open').length} gesloten trades hebben nog geen uitkomst voor de hypothese.`);
  const noFees = closed.filter((t) => t.fees === undefined).length;
  if (noFees) missing.push(`${noFees} gesloten ${noFees === 1 ? 'trade heeft' : 'trades hebben'} geen kosten ingevuld; het resultaat is dan te rooskleurig.`);

  return {
    kind,
    closed: closed.length,
    open: list.length - closed.length,
    wins: winsP.length,
    losses: lossesP.length,
    winRate: closed.length ? winsP.length / closed.length : undefined,
    totalPnl: sum(pnls),
    avgWin: winsP.length ? sum(winsP) / winsP.length : undefined,
    avgLoss: lossesP.length ? sum(lossesP) / lossesP.length : undefined,
    expectancy: closed.length ? sum(pnls) / closed.length : undefined,
    avgR: rs.length ? sum(rs) / rs.length : undefined,
    profitFactor: lossesP.length ? sum(winsP) / Math.abs(sum(lossesP)) : undefined,
    maxDrawdown,
    equity: kind === 'paper' && account ? account.startingCapital + sum(pnls) : undefined,
    byStrategy: [...strategies.entries()].map(([strategy, ps]) => ({ strategy, trades: ps.length, winRate: ps.filter((p) => p > 0).length / ps.length, pnl: sum(ps) })),
    planFollowed,
    hypotheses,
    uncertainties,
    missing,
  };
}

// ---- phase 4: risk policy, kill switch, alerts and the trading log (still paper only) ----

/** Hard limits for paper trades, enforced by the server. A trade that breaks one is refused and logged. */
export interface RiskPolicy {
  /** Most a position may be worth, as % of paper capital. */
  maxPositionPct: number;
  /** Most a position may be worth, in the account currency; undefined = no amount limit. */
  maxPositionAmount?: number;
  /** Most you may lose on one trade (entry to stop), as % of paper capital. */
  maxRiskPct: number;
  /** Stop opening new paper trades after this much realised loss today; undefined = no limit. */
  dailyLossLimit?: number;
  maxOpenPositions: number;
  /** Only these instruments; empty = all. */
  allowedInstruments: string[];
  /** Every paper trade needs a stop. */
  requireStop: boolean;
  /** Stop opening new paper trades after this much realised loss this week (since Monday); undefined = no limit. */
  weeklyLossLimit?: number;
  /** Most new paper trades per day; undefined = no limit. */
  maxTradesPerDay?: number;
  /** Only open paper trades in this window (local time, "HH:MM"); undefined = any time. */
  tradingHours?: { start: string; end: string; weekdaysOnly: boolean };
  updatedAt?: string;
}

/** Loss limits not set here follow your capital: 1% a day and 3% a week, until you save your own. */
export const RISK_DEFAULTS: RiskPolicy = { maxPositionPct: 20, maxRiskPct: 0.25, maxOpenPositions: 5, maxTradesPerDay: 3, allowedInstruments: [], requireStop: true };

export interface KillSwitch {
  on: boolean;
  at?: string;
  reason?: string;
}

/** What the risk policy says about a planned trade. */
export interface RiskCheck {
  ok: boolean;
  /** Broken limits: the trade is refused. */
  blocks: string[];
  /** Notes that do not block. */
  notes: string[];
  positionValue: number;
  positionPct?: number;
  riskAmount?: number;
  riskPct?: number;
  openPositions: number;
  lossToday: number;
}

export const ALERT_KINDS = ['price_above', 'price_below'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export interface PriceAlert {
  id: string;
  instrument: string;
  kind: AlertKind;
  price: number;
  note?: string;
  status: 'active' | 'triggered' | 'dismissed';
  /** The quote that triggered it, with its source and time. */
  triggeredBy?: { price: number; source: string; asOf: string };
  triggeredAt?: string;
  lastChecked?: { price: number; source: string; asOf: string; at: string };
  createdAt: string;
}

/** A risk alert computed from your own trades and limits (no market data needed). */
export interface RiskAlert {
  level: 'info' | 'warning' | 'error';
  text: string;
}

export const TRADING_LOG_KINDS = ['analysis', 'order_intent', 'blocked', 'kill_switch', 'policy', 'alert', 'quote', 'signal', 'paper_trade', 'backtest', 'monitor'] as const;
export type TradingLogKind = (typeof TRADING_LOG_KINDS)[number];

/** Everything that happens in Trading Lab, with its sources. Read-only for you; never deleted by the app. */
export interface TradingLogEntry {
  id: string;
  at: string;
  kind: TradingLogKind;
  text: string;
  /** Where numbers came from: "jij", a market-data source, the model. */
  sources?: string[];
  details?: Record<string, unknown>;
}


// ---- watchlist, backtest, daily report, live trading ----

/** An instrument you follow. Quotes come only from the official read-only market data source, when connected. */
export interface WatchItem {
  id: string;
  symbol: string;
  note?: string;
  createdAt: string;
}

/** True when a moment (local time) falls inside your trading hours. No hours set = always inside. */
export function insideTradingHours(at: Date, hours?: RiskPolicy['tradingHours']): boolean {
  if (!hours) return true;
  const day = at.getDay();
  if (hours.weekdaysOnly && (day === 0 || day === 6)) return false;
  const hm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return hours.start <= hours.end ? hm >= hours.start && hm < hours.end : hm >= hours.start || hm < hours.end;
}

export interface BacktestTrade {
  id: string;
  instrument: string;
  openedAt: string;
  pnl?: number;
  /** Why your current policy would have refused it; empty = allowed. */
  blocks: string[];
}

/**
 * "What if my current risk policy had applied back then?" Run over trades you recorded yourself, in order.
 * It uses no historical market data and predicts nothing: it only replays your own numbers.
 */
export interface BacktestResult {
  strategy?: string;
  from?: string;
  to?: string;
  trades: BacktestTrade[];
  actual: { count: number; pnl: number };
  underPolicy: { count: number; pnl: number; blocked: number };
  assumptions: string[];
  missing: string[];
}

export function backtestPolicy(trades: Trade[], policy: RiskPolicy, capital: number, opts: { strategy?: string; from?: string; to?: string } = {}): BacktestResult {
  const chosen = trades
    .filter((t) => t.status === 'closed' && t.exitPrice !== undefined)
    .filter((t) => !opts.strategy || (t.strategy ?? '').toLowerCase() === opts.strategy.toLowerCase())
    .filter((t) => (!opts.from || t.openedAt >= opts.from) && (!opts.to || t.openedAt <= `${opts.to}T23:59:59`))
    .sort((a, b) => a.openedAt.localeCompare(b.openedAt));
  const perDay = new Map<string, { loss: number; count: number }>();
  const perWeek = new Map<string, number>();
  const out: BacktestTrade[] = [];
  let actualPnl = 0;
  let keptPnl = 0;
  let kept = 0;
  const missing = new Set<string>();
  for (const t of chosen) {
    const pnl = t.exitPrice !== undefined && Number.isFinite(t.exitPrice) ? (t.exitPrice - t.entryPrice) * (t.direction === 'long' ? 1 : -1) * t.quantity - (t.fees ?? 0) : undefined;
    if (pnl === undefined) missing.add('Van sommige trades ontbreekt de slotkoers.');
    actualPnl += pnl ?? 0;
    const opened = new Date(t.openedAt);
    const dayKey = t.openedAt.slice(0, 10);
    const monday = new Date(opened);
    monday.setDate(opened.getDate() - ((opened.getDay() + 6) % 7));
    const weekKey = monday.toISOString().slice(0, 10);
    const day = perDay.get(dayKey) ?? { loss: 0, count: 0 };
    const weekLoss = perWeek.get(weekKey) ?? 0;
    const blocks: string[] = [];
    const value = t.entryPrice * t.quantity;
    if (policy.allowedInstruments.length && !policy.allowedInstruments.includes(t.instrument.toUpperCase())) blocks.push('instrument niet toegestaan');
    if (capital && (value / capital) * 100 > policy.maxPositionPct) blocks.push(`positie boven ${policy.maxPositionPct}%`);
    if (policy.maxPositionAmount !== undefined && value > policy.maxPositionAmount) blocks.push('positie boven je maximumbedrag');
    if (t.stopPrice === undefined) {
      if (policy.requireStop) blocks.push('geen stop');
    } else {
      const perUnit = (t.entryPrice - t.stopPrice) * (t.direction === 'long' ? 1 : -1);
      if (perUnit > 0 && capital && ((perUnit * t.quantity) / capital) * 100 > policy.maxRiskPct) blocks.push(`risico boven ${policy.maxRiskPct}%`);
    }
    if (policy.maxTradesPerDay !== undefined && day.count >= policy.maxTradesPerDay) blocks.push('max trades per dag bereikt');
    if (policy.dailyLossLimit !== undefined && day.loss >= policy.dailyLossLimit) blocks.push('dagverlieslimiet bereikt');
    if (policy.weeklyLossLimit !== undefined && weekLoss >= policy.weeklyLossLimit) blocks.push('weekverlieslimiet bereikt');
    if (!insideTradingHours(opened, policy.tradingHours)) blocks.push('buiten je handelstijden');
    if (!blocks.length) {
      kept++;
      keptPnl += pnl ?? 0;
      day.count++;
      if ((pnl ?? 0) < 0) {
        day.loss += -(pnl ?? 0);
        perWeek.set(weekKey, weekLoss - (pnl ?? 0));
      }
      perDay.set(dayKey, day);
    }
    out.push({ id: t.id, instrument: t.instrument, openedAt: t.openedAt, pnl, blocks });
  }
  if (!chosen.length) missing.add('Geen gesloten trades in deze selectie.');
  return {
    strategy: opts.strategy,
    from: opts.from,
    to: opts.to,
    trades: out,
    actual: { count: chosen.length, pnl: actualPnl },
    underPolicy: { count: kept, pnl: keptPnl, blocked: chosen.length - kept },
    assumptions: [
      'Alleen je eigen vastgelegde trades, in de volgorde waarin je ze opende.',
      'Een geweigerde trade telt niet mee voor dag- en weeklimieten.',
      'Kosten en slippage zoals jij ze invulde.',
    ],
    missing: [...missing, 'Geen historische marktdata: dit zegt niets over hoe een strategie in de toekomst presteert.'],
  };
}

/** One day of Trading Lab on paper. Never live: there is no broker. */
export interface TradingDailyReport {
  date: string;
  mode: 'paper';
  liveTrading: false;
  opened: number;
  closed: number;
  realisedPnl: number;
  openPositions: number;
  blocked: number;
  alertsTriggered: number;
  riskAlerts: RiskAlert[];
  killSwitch: boolean;
  market: { configured: boolean; label: string; lastQuoteAt?: string };
  assumptions: string[];
  uncertainties: string[];
  missing: string[];
}

/**
 * What would have to be true before a live connection could even be considered. None of this is built:
 * there is no broker adapter, and live trading stays off.
 */
/** One condition before a broker adapter may even be built: met, not met, and why. */
export interface LiveCondition {
  label: string;
  met: boolean;
  detail: string;
}

export const PAPER_MIN_TRADES = 30;
export const PAPER_MIN_DAYS = 90;

/**
 * The checklist before any broker adapter, from real state only. Live trading stays off even when every item is met:
 * switching it on is a separate, explicit step that this app does not offer.
 */
export function liveTradingChecklist(input: {
  marketState?: 'connected' | 'not_configured' | 'error' | 'demo';
  trades: Pick<Trade, 'kind' | 'status' | 'openedAt'>[];
  policy?: Pick<RiskPolicy, 'dailyLossLimit' | 'weeklyLossLimit' | 'maxPositionPct' | 'requireStop' | 'tradingHours'>;
  kill?: KillSwitch;
  now?: Date;
}): LiveCondition[] {
  const now = input.now ?? new Date();
  const paper = input.trades.filter((t) => t.kind === 'paper' && t.status === 'closed');
  const first = paper.map((t) => new Date(t.openedAt).getTime()).sort((a, b) => a - b)[0];
  const days = first ? Math.floor((now.getTime() - first) / 86_400_000) : 0;
  const p = input.policy;
  const limitsOk = !!p && p.dailyLossLimit !== undefined && p.weeklyLossLimit !== undefined && p.requireStop && !!p.tradingHours && p.maxPositionPct > 0;
  return [
    {
      label: 'Alleen-lezen werkt',
      met: input.marketState === 'connected',
      detail: input.marketState === 'connected' ? 'Marktdata komt binnen via een officiële bron.' : 'Er is nog geen werkende alleen-lezen koppeling voor marktdata.',
    },
    {
      label: 'Paper trading getest',
      met: paper.length >= PAPER_MIN_TRADES && days >= PAPER_MIN_DAYS,
      detail: `${paper.length} gesloten paper trades over ${days} dagen (nodig: ${PAPER_MIN_TRADES} trades over minstens ${PAPER_MIN_DAYS} dagen).`,
    },
    {
      label: 'Limieten actief',
      met: limitsOk,
      detail: limitsOk ? 'Dag- en weeklimiet, maximale positie, verplichte stop en handelstijden staan aan.' : 'Stel dag- en weeklimiet, verplichte stop en handelstijden in onder Risicobeleid.',
    },
    {
      label: 'Kill switch werkt',
      met: false,
      detail: input.kill?.at ? 'De kill switch werkt hier; met een broker is hij nog niet getest, want er is geen broker.' : 'Nog nooit gebruikt, en zonder broker niet te testen met echte orders.',
    },
    { label: 'Logging werkt', met: true, detail: 'Elke actie in Trading Lab komt in het logboek, met bron en tijd.' },
    { label: 'Elke echte order via het Approval Center', met: true, detail: 'Ingebouwd: een order kan alleen na jouw goedkeuring per order. Er is nu geen orderfunctie.' },
    { label: 'Live trading expliciet aangezet', met: false, detail: 'Staat uit. Deze app biedt geen knop om het aan te zetten.' },
  ];
}

export const LIVE_TRADING_CONDITIONS = [
  'Minstens drie maanden paper trading met een vastgelegd en gevolgd plan',
  'Een risicobeleid met dag- en weeklimiet, maximale positie, verplichte stop en handelstijden',
  'Een werkende kill switch en volledige logging van elke actie',
  'Een officiële broker-API met alleen-lezen en orderrechten apart, en sleutels buiten de code',
  'Per order jouw expliciete goedkeuring, nooit automatisch',
  'Een juridische en fiscale check door jezelf of een adviseur',
] as const;
