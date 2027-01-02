import type { DataOrigin } from './origin';
import type { TradeDirection } from './trading';

/**
 * The trading bot: watches the market, finds setups, checks risk and practises with virtual money.
 * There is no function anywhere that sends an order to a broker.
 */
export const TRADING_DISCLAIMER = 'Dit is technische analyse en geen persoonlijk financieel advies. Handelen brengt risico op verlies met zich mee.';
export const PAST_RESULTS = 'Resultaten uit het verleden voorspellen geen toekomstige resultaten.';
export const CONFIDENCE_LABEL = 'Model confidence, geen winstgarantie.';

export interface Candle {
  /** Start of the candle. */
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export const BOT_MODES = ['read_only', 'paper'] as const;
export type BotMode = (typeof BOT_MODES)[number];
export const BOT_MODE_LABEL: Record<BotMode, string> = { read_only: 'READ-ONLY', paper: 'PAPER TRADING' };

/** Every hard limit of a virtual account. Percentages are of the account value. */
export interface BotLimits {
  maxRiskPct: number;
  dailyLossPct: number;
  weeklyLossPct: number;
  monthlyLossPct: number;
  maxTradesPerDay: number;
  maxOpenPositions: number;
  maxLeverage: number;
  maxPositionPct: number;
  maxExposurePct: number;
  maxSectorPct: number;
  maxCorrelation: number;
  maxSpreadPct: number;
  maxSlippagePct: number;
  minVolume24h: number;
  maxDataAgeMin: number;
  maxLossStreak: number;
  minRewardRisk: number;
}

export const BOT_LIMIT_DEFAULTS: BotLimits = {
  maxRiskPct: 0.25,
  dailyLossPct: 1,
  weeklyLossPct: 3,
  monthlyLossPct: 6,
  maxTradesPerDay: 3,
  maxOpenPositions: 5,
  maxLeverage: 1,
  maxPositionPct: 20,
  maxExposurePct: 60,
  maxSectorPct: 40,
  maxCorrelation: 0.9,
  maxSpreadPct: 0.3,
  maxSlippagePct: 0.2,
  minVolume24h: 1_000_000,
  maxDataAgeMin: 10,
  maxLossStreak: 4,
  minRewardRisk: 1.2,
};

/** looser: which way a change takes more risk. Such a change needs your approval; the other way is done at once. */
export const BOT_LIMIT_INFO: Record<keyof BotLimits, { label: string; unit: string; looser: 'up' | 'down'; min: number; max: number; main?: boolean }> = {
  maxRiskPct: { label: 'Maximaal risico per trade', unit: '%', looser: 'up', min: 0.01, max: 2, main: true },
  dailyLossPct: { label: 'Maximaal dagverlies', unit: '%', looser: 'up', min: 0.1, max: 10, main: true },
  weeklyLossPct: { label: 'Maximaal weekverlies', unit: '%', looser: 'up', min: 0.1, max: 20, main: true },
  monthlyLossPct: { label: 'Maximaal maandverlies', unit: '%', looser: 'up', min: 0.1, max: 30, main: true },
  maxTradesPerDay: { label: 'Nieuwe trades per dag', unit: '', looser: 'up', min: 1, max: 20, main: true },
  maxOpenPositions: { label: 'Posities tegelijk', unit: '', looser: 'up', min: 1, max: 20, main: true },
  maxPositionPct: { label: 'Grootste positie', unit: '%', looser: 'up', min: 1, max: 100 },
  maxExposurePct: { label: 'Totaal in posities', unit: '%', looser: 'up', min: 1, max: 100 },
  maxSectorPct: { label: 'Totaal in één sector', unit: '%', looser: 'up', min: 1, max: 100 },
  maxLeverage: { label: 'Leverage (vast op 1x)', unit: 'x', looser: 'up', min: 1, max: 1 },
  maxCorrelation: { label: 'Hoogste samenhang met open positie', unit: '', looser: 'up', min: 0.1, max: 1 },
  maxSpreadPct: { label: 'Grootste spread', unit: '%', looser: 'up', min: 0.01, max: 2 },
  maxSlippagePct: { label: 'Grootste verwachte slippage', unit: '%', looser: 'up', min: 0.01, max: 2 },
  minVolume24h: { label: 'Kleinste handel per 24 uur', unit: '', looser: 'down', min: 0, max: 1e12 },
  maxDataAgeMin: { label: 'Koers hooguit zo oud', unit: 'min', looser: 'up', min: 1, max: 60 },
  maxLossStreak: { label: 'Verliezen op rij tot pauze (24 uur)', unit: '', looser: 'up', min: 1, max: 20 },
  minRewardRisk: { label: 'Kleinste opbrengst/risico na kosten', unit: '', looser: 'down', min: 0.5, max: 10 },
};
export const BOT_LIMIT_KEYS = Object.keys(BOT_LIMIT_INFO) as (keyof BotLimits)[];

/** The limits in a change that take more risk than now. */
export function looserLimits(now: BotLimits, next: Partial<BotLimits>): (keyof BotLimits)[] {
  return BOT_LIMIT_KEYS.filter((k) => next[k] !== undefined && (BOT_LIMIT_INFO[k].looser === 'up' ? next[k]! > now[k] : next[k]! < now[k]));
}

/** A virtual account. Each has its own money, limits, results and stop. */
export interface BotAccount {
  id: string;
  name: string;
  /** Which broker's market you practise for. No login: nothing is linked. */
  broker: string;
  kind: 'paper';
  mode: BotMode;
  startingCapital: number;
  currency: string;
  /** Assumed fee per side in %, and slippage in %. */
  feePct: number;
  slippagePct: number;
  limits: BotLimits;
  instruments: string[];
  strategies: string[];
  hours?: { start: string; end: string; weekdaysOnly: boolean };
  /** Ask you before each virtual trade. */
  approvalRequired: boolean;
  origin: DataOrigin;
  createdAt: string;
  updatedAt: string;
}

export const STOP_SCOPES = ['account', 'strategy', 'instrument'] as const;
export type StopScope = (typeof STOP_SCOPES)[number];
export interface TradingStop {
  id: string;
  scope: StopScope;
  target: string;
  reason?: string;
  at: string;
}

export interface CostEstimate {
  fees: number;
  spread: number;
  slippage: number;
  data: number;
  api: number;
  total: number;
}

export interface RiskItem {
  id: string;
  label: string;
  ok: boolean;
  text: string;
}

export interface RiskVerdict {
  ok: boolean;
  items: RiskItem[];
  blocks: string[];
  /** What would make it possible. */
  action: string;
  quantity: number;
  value: number;
  riskAmount: number;
  riskPct: number;
  rewardRisk: number;
  costs: CostEstimate;
}

export interface SetupCondition {
  label: string;
  met: boolean;
}

export type FactorVerdict = 'positief' | 'neutraal' | 'negatief' | 'onbekend';
export interface MarketFactor {
  name: string;
  text: string;
  verdict: FactorVerdict;
}

export interface AgentResult {
  agent_name: string;
  status: 'akkoord' | 'bezwaar' | 'wachten' | 'geen_data' | 'uitgevoerd';
  summary: string;
  evidence: string[];
  confidence: number | null;
  risks: string[];
  recommendation: string;
  required_next_step: string;
  cost: number;
  timestamp: string;
}

export const SIGNAL_STATUSES = ['research', 'confirm', 'paper_possible', 'approval', 'running', 'blocked', 'done'] as const;
export type SignalStatus = (typeof SIGNAL_STATUSES)[number];
export const SIGNAL_STATUS_LABEL: Record<SignalStatus, string> = {
  research: 'In onderzoek',
  confirm: 'Wacht op bevestiging',
  paper_possible: 'Paper trade mogelijk',
  approval: 'Wacht op goedkeuring',
  running: 'Paper trade loopt',
  blocked: 'Geblokkeerd',
  done: 'Afgerond',
};

export interface SignalDecision {
  accountId: string;
  accountName: string;
  action: 'paper' | 'approval' | 'signal_only' | 'blocked';
  reason: string;
  verdict: RiskVerdict;
  tradeId?: string;
  approvalId?: string;
}

export interface TradeSignal {
  id: string;
  instrument: string;
  strategyId: string;
  strategyName: string;
  strategyVersion: string;
  timeframe: number;
  direction: TradeDirection;
  candleTime: string;
  createdAt: string;
  updatedAt: string;
  status: SignalStatus;
  entry: number;
  stop: number;
  target: number;
  conditions: SetupCondition[];
  factors: MarketFactor[];
  marketCondition: string;
  /** 0–100: how much of the analysis points the same way. Never a chance of profit. */
  confidence: number;
  explain: { sees: string; why: string; wrong: string; botDoes: string; youDo: string };
  counter: string[];
  agents: AgentResult[];
  decisions: SignalDecision[];
  /** Net result of the virtual trade, when it is closed. */
  result?: number;
  origin: DataOrigin;
  source: string;
}

export interface BotTrade {
  id: string;
  accountId: string;
  signalId: string;
  instrument: string;
  strategyId: string;
  strategyVersion: string;
  setup: string;
  reason: string;
  direction: TradeDirection;
  quantity: number;
  entry: number;
  stop: number;
  target: number;
  openedAt: string;
  /** Closed at the latest at this moment. */
  expiresAt: string;
  status: 'open' | 'closed';
  exit?: number;
  closedAt?: string;
  exitReason?: 'stop' | 'doel' | 'tijd' | 'handmatig';
  /** Fees, spread and slippage in account currency; spread and slippage are already in the prices. */
  fees: number;
  spreadCost: number;
  slippageCost: number;
  /** Net, after all costs. */
  pnl?: number;
  /** Worst moment while it was open. */
  worst: number;
  lastPrice: number;
  lastCheckedAt: string;
  marketCondition: string;
  error?: string;
  origin: DataOrigin;
}

export interface BacktestMetrics {
  trades: number;
  returnPct: number;
  grossReturnPct: number;
  winRate?: number;
  avgWin?: number;
  avgLoss?: number;
  profitFactor?: number;
  maxDrawdownPct: number;
  sharpe?: number;
  sortino?: number;
  longestLosingStreak: number;
  bestMonth?: { month: string; pct: number };
  worstMonth?: { month: string; pct: number };
  costs: number;
}

export type BacktestVerdict = 'te_weinig_data' | 'mogelijk_overfit' | 'niet_overtuigend' | 'geschikt_om_te_oefenen';
export const BACKTEST_VERDICT_LABEL: Record<BacktestVerdict, string> = {
  te_weinig_data: 'Te weinig data',
  mogelijk_overfit: 'Mogelijk overfit',
  niet_overtuigend: 'Niet overtuigend',
  geschikt_om_te_oefenen: 'Geschikt om te oefenen',
};

export interface StrategyBacktest {
  id: string;
  strategyId: string;
  strategyVersion: string;
  timeframe: number;
  instruments: string[];
  from: string;
  to: string;
  candles: number;
  all: BacktestMetrics;
  train: BacktestMetrics;
  validation: BacktestMetrics;
  test: BacktestMetrics;
  walkForward: { from: string; to: string; params: string; metrics: BacktestMetrics }[];
  sensitivity: { params: string; returnPct: number; trades: number }[];
  byCondition: { condition: string; trades: number; pnl: number }[];
  verdict: BacktestVerdict;
  warnings: string[];
  assumptions: string[];
  origin: DataOrigin;
  source: string;
  createdAt: string;
}

export interface StrategyView {
  id: string;
  name: string;
  goal: string;
  timeframe: number;
  version: string;
  changedAt: string;
  agent: string;
  instruments: string;
  conditions: string[];
  entry: string;
  exit: string;
  stop: string;
  target: string;
  risk: string;
  exclusions: string[];
  /** Accounts (ids) where you approved it. */
  activeOn: string[];
  pendingOn: string[];
  stopped?: TradingStop;
  backtest?: StrategyBacktest;
  paper: { trades: number; open: number; pnl: number; winRate?: number };
}

/** Where each followed market is in the ICT model right now. */
export interface IctView {
  killZone?: string;
  markets: {
    instrument: string;
    price: number;
    at: string;
    /** Entry chart in minutes, and which way the longer charts point. */
    timeframe?: number;
    trends?: { timeframe: number; direction: 1 | -1 | 0 }[];
    steps: SetupCondition[];
    swept?: number;
    shift?: number;
    gap?: { low: number; high: number; kind: 'FVG' | 'iFVG' };
    /** Only once the price has turned: before that a stop or target means nothing. */
    plan?: { entry: number; stop: number; target: number };
    error?: string;
  }[];
}

/** A moment with extra risk (rate decision, inflation figures). You type them in; no news feed is linked. */
export interface RiskEvent {
  id: string;
  title: string;
  at: string;
  hoursAround: number;
}

export interface TradingNotice {
  id: string;
  key: string;
  at: string;
  level: 'info' | 'warning' | 'error';
  text: string;
  read: boolean;
}

export interface BotReport {
  period: 'day' | 'week' | 'month';
  from: string;
  opened: number;
  winners: number;
  losers: number;
  net: number;
  costs: number;
  maxDrawdown: number;
  best?: { strategy: string; pnl: number };
  worst?: { strategy: string; pnl: number };
  signals: number;
  blocked: number;
  learn: string[];
  perAccount: { id: string; name: string; currency: string; net: number; closed: number }[];
}

export interface AccountState {
  equity: number;
  cash: number;
  exposure: number;
  exposurePct: number;
  open: number;
  tradesToday: number;
  day: number;
  week: number;
  month: number;
  dayLossPct: number;
  weekLossPct: number;
  monthLossPct: number;
  drawdownPct: number;
  lossStreak: number;
  /** Limits that are reached now: no new trades. */
  limitsHit: string[];
}

export interface BrokerInfo {
  id: string;
  name: string;
  markets: string;
  connector: 'koersen_klaar' | 'mogelijk' | 'niet_gecontroleerd';
  paper: string;
  data: string;
  cost: string;
  rights: string;
  never: string;
  /** Official pages this was checked against, and when. */
  sources: string[];
  checkedAt?: string;
}

/** Facts from the official pages, read on the date shown. Nothing here is linked to an account. */
export const BROKERS: BrokerInfo[] = [
  {
    id: 'kraken',
    name: 'Kraken',
    markets: 'Crypto',
    connector: 'koersen_klaar',
    paper: 'Geen eigen oefenrekening gevonden; oefenen gebeurt hier, met virtueel geld.',
    data: 'Openbare koersen, zonder account of sleutel. Hooguit 720 afgesloten candles per tijdsframe.',
    cost: 'Koersen gratis. Handelskosten zijn hier een aanname die je zelf aanpast.',
    rights: 'Voor koersen: geen. Later alleen "Query Funds" en "Query orders and trades" (lezen).',
    never: '"Withdraw Funds" (geld opnemen) en, zolang echte orders uit staan, "Modify orders".',
    sources: ['https://docs.kraken.com/api/docs/rest-api/get-ohlc-data/', 'https://support.kraken.com/articles/360000919966-how-to-create-an-api-key'],
    checkedAt: '2026-12-22',
  },
  {
    id: 'alpaca',
    name: 'Alpaca',
    markets: 'Amerikaanse aandelen, ETF’s en crypto',
    connector: 'mogelijk',
    paper: 'Ja: gratis oefenrekening, wereldwijd aan te maken met een e-mailadres.',
    data: 'Gratis koersen van alleen de beurs IEX; volledige beursdata is betaald.',
    cost: 'Oefenrekening gratis. Volledige data $ 99 per maand (niet nodig om te beginnen).',
    rights: 'Alleen sleutels van de oefenrekening.',
    never: 'Sleutels van een echte rekening.',
    sources: ['https://docs.alpaca.markets/docs/paper-trading', 'https://docs.alpaca.markets/docs/about-market-data-api'],
    checkedAt: '2026-12-22',
  },
  {
    id: 'tradovate',
    name: 'Tradovate',
    markets: 'Futures, zoals micro-Nasdaq (MNQ) en micro-goud (MGC)',
    connector: 'mogelijk',
    paper: 'Er is een demo-omgeving, maar een API-sleutel krijg je pas met een echte rekening.',
    data: 'Geen koersen via de API zonder aparte CME-licentie. De koersen moeten dus van een andere bron komen.',
    cost: 'API Access $ 25 per maand en minstens $ 1.000 op een echte rekening.',
    rights: 'Je kiest de rechten zelf bij het maken van de sleutel. Orders van een bot moeten als automatisch gemeld worden.',
    never: 'Je wachtwoord in de chat of in GitHub. Prop-rekeningen mogen de API niet gebruiken.',
    sources: ['https://support.tradovate.com/s/article/Tradovate-API-Access', 'https://api.tradovate.com/'],
    checkedAt: '2026-12-22',
  },
  {
    id: 'other',
    name: 'Andere broker',
    markets: 'Hangt af van je broker',
    connector: 'niet_gecontroleerd',
    paper: 'Onbekend',
    data: 'Onbekend',
    cost: 'Onbekend: eerst de officiële documentatie lezen',
    rights: 'Alleen lezen',
    never: 'Je wachtwoord, geld opnemen of geld overboeken',
    sources: [],
  },
];

export const TRADING_AGENTS = [
  { id: 'orchestrator', name: 'Trading Orchestrator', group: 'Uitvoering en leren', role: 'Teamleider: bepaalt de volgorde en maakt één conclusie', connector: 'geen' },
  { id: 'market', name: 'Market Research Agent', group: 'Analyse', role: 'Volgt koersen, volume en marktconditie', connector: 'koersen' },
  { id: 'technical', name: 'Technical Analysis Agent', group: 'Analyse', role: 'Bekijkt trend, momentum, steun en weerstand', connector: 'koersen' },
  { id: 'macro', name: 'Fundamental/Macro Agent', group: 'Analyse', role: 'Let op belangrijke momenten zoals een rentebesluit', connector: 'jouw agenda met risicomomenten' },
  { id: 'news', name: 'News Agent', group: 'Analyse', role: 'Leest nieuws zodra er een nieuwsbron is', connector: 'nog geen nieuwsbron' },
  { id: 'strategy', name: 'Strategy Agent', group: 'Strategie', role: 'Controleert of een setup echt bij de regels past', connector: 'geen' },
  { id: 'backtest', name: 'Backtest Agent', group: 'Strategie', role: 'Test regels op oude koersen, met alle kosten', connector: 'koersen' },
  { id: 'paper', name: 'Paper Trading Agent', group: 'Strategie', role: 'Oefent met virtueel geld en houdt resultaten bij', connector: 'koersen' },
  { id: 'risk', name: 'Risk Manager Agent', group: 'Risico', role: 'Heeft vetorecht: bij "nee" gebeurt er niets', connector: 'geen' },
  { id: 'portfolio', name: 'Portfolio Agent', group: 'Risico', role: 'Kijkt over alle rekeningen heen naar dubbel risico', connector: 'geen' },
  { id: 'compliance', name: 'Compliance Agent', group: 'Risico', role: 'Bewaakt de regels: geen echte orders, geen beloftes', connector: 'geen' },
  { id: 'broker', name: 'Broker Agent', group: 'Uitvoering en leren', role: 'Controleert de verbinding met de koersbron', connector: 'koersen' },
  { id: 'execution', name: 'Execution Guard Agent', group: 'Uitvoering en leren', role: 'Slot op echte orders. Houdt alles tegen', connector: 'geen broker' },
  { id: 'journal', name: 'Journal Agent', group: 'Uitvoering en leren', role: 'Schrijft alles op in het logboek', connector: 'geen' },
  { id: 'performance', name: 'Performance Agent', group: 'Uitvoering en leren', role: 'Vergelijkt resultaten en trekt lessen', connector: 'geen' },
] as const;
export type TradingAgentId = (typeof TRADING_AGENTS)[number]['id'];
export const TRADING_AGENT_GROUPS = ['Analyse', 'Strategie', 'Risico', 'Uitvoering en leren'] as const;

export interface TradingAgentView {
  id: TradingAgentId;
  last?: AgentResult;
  runsToday: number;
}

export interface BotAction {
  text: string;
  why: string;
  tab?: 'signals' | 'strategies' | 'accounts' | 'risk';
  href?: string;
  do?: 'source' | 'monitor';
}

export interface TradingBotOverview {
  mode: BotMode;
  realOrders: false;
  system: { level: 'safe' | 'attention' | 'stopped'; label: string; text: string };
  source: { state: 'on' | 'off' | 'error' | 'demo'; label: string; canSwitch: boolean; lastOk?: string; error?: string };
  monitor: { on: boolean; night: boolean; lastRunAt?: string; intervalMin: number; asleep: boolean };
  prices: { instrument: string; name: string; price: number; changePct?: number; at: string }[];
  now: string[];
  signals: TradeSignal[];
  todo: BotAction[];
  accounts: (BotAccount & { state: AccountState; stopped?: TradingStop })[];
  positions: BotTrade[];
  stops: TradingStop[];
  notices: TradingNotice[];
  events: RiskEvent[];
  approvals: number;
}

const COINS: Record<string, string> = { XBT: 'Bitcoin', BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', XRP: 'XRP', ADA: 'Cardano', DOT: 'Polkadot', LTC: 'Litecoin', LINK: 'Chainlink', PAXG: 'Goud (PAXG)', QQQX: 'Nasdaq 100 (QQQx)', NAS100: 'Nasdaq 100', XAU: 'Goud' };
/** "XBTEUR" → "Bitcoin / EUR". */
export function instrumentName(symbol: string): string {
  const m = /^([A-Z0-9]{2,8})(EUR|USD|GBP)$/.exec(symbol.toUpperCase());
  return m ? `${COINS[m[1]] ?? m[1]} / ${m[2]}` : symbol;
}
export const timeframeLabel = (min: number): string => (min >= 1440 ? `${min / 1440} dag` : min >= 60 ? `${min / 60} uur` : `${min} min`);
