import type { BacktestMetrics, BacktestVerdict, Candle, StrategyBacktest } from '@sbos/types';
import { indicators, isThin, isWild, trendOf, type Indicators } from './analysis';
import type { Params, Strategy } from './strategies';

export interface BacktestCosts {
  feePct: number;
  spreadPct: number;
  slippagePct: number;
}
interface SimTrade {
  openedAt: string;
  closedAt: string;
  pnl: number;
  gross: number;
  cost: number;
  tags: string[];
}

/** Indicators with the longer candles of the same market next to them. */
export const withHigher = (candles: Candle[], higher?: Record<number, Candle[]>): Indicators => ({ ...indicators(candles), ...(higher ? { up: Object.fromEntries(Object.entries(higher).map(([m, c]) => [m, indicators(c)])) } : {}) });

/** Indicators need history before the first trade is fair. */
export const WARMUP = 200;
const START = 10_000;
const MIN_TRADES = 30;

/**
 * Plays the rules candle by candle. You decide on a closed candle and get in at the next open (delay), at a worse price
 * (spread and slippage). If stop and target are both inside one candle, the stop counts. A stop slips twice as much.
 */
export function simulate(s: Strategy, x: Indicators, p: Params, costs: BacktestCosts, from: number, to: number, riskPct = 0.25): { trades: SimTrade[]; curve: { time: string; equity: number }[] } {
  const worse = (costs.spreadPct / 2 + costs.slippagePct) / 100;
  const trades: SimTrade[] = [];
  const curve: { time: string; equity: number }[] = [];
  let equity = START;
  let pos: { entry: number; raw: number; qty: number; stop: number; target: number; at: number; tags: string[] } | undefined;
  const close = (i: number, raw: number, slip: number) => {
    if (!pos) return;
    const exit = raw * (1 - slip);
    const fees = ((pos.entry + exit) * pos.qty * costs.feePct) / 100;
    const pnl = (exit - pos.entry) * pos.qty - fees;
    const gross = (raw - pos.raw) * pos.qty;
    equity += pnl;
    trades.push({ openedAt: x.c[pos.at].time, closedAt: x.c[i].time, pnl, gross, cost: gross - pnl, tags: pos.tags });
    pos = undefined;
  };
  for (let i = Math.max(from, WARMUP); i < to; i++) {
    const k = x.c[i];
    if (pos) {
      if (k.low <= pos.stop) close(i, Math.min(pos.stop, k.open), worse + costs.slippagePct / 100);
      else if (k.high >= pos.target) close(i, pos.target, worse);
      else if (s.leave(x, i) || i - pos.at >= s.maxBars || i === to - 1) close(i, k.close, worse);
    } else if (i + 1 < to && s.conditions(x, i, p).every((c) => c.met)) {
      const { stop, target } = s.levels(x, i, p);
      const raw = x.c[i + 1].open;
      const entry = raw * (1 + worse);
      if (stop < raw && target > entry) {
        const value = Math.min((equity * riskPct) / 100 / ((entry - stop) / entry + (2 * costs.feePct) / 100), equity * 0.2);
        pos = { entry, raw, qty: value / entry, stop, target, at: i + 1, tags: [trendOf(x, i), isWild(x, i) ? 'hoge volatiliteit' : 'normale volatiliteit', isThin(x, i) ? 'weinig handel' : 'normale handel'] };
      }
    }
    curve.push({ time: k.time, equity: equity + (pos && i >= pos.at ? (k.close - pos.entry) * pos.qty : 0) });
  }
  return { trades, curve };
}

export function metrics(runs: { trades: SimTrade[]; curve: { time: string; equity: number }[] }[], timeframe: number): BacktestMetrics {
  const trades = runs.flatMap((r) => r.trades).sort((a, b) => a.closedAt.localeCompare(b.closedAt));
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  const base = START * runs.length;
  // Several instruments share one pot: add their lines per moment.
  const at = new Map<string, number>();
  for (const r of runs) {
    let last = START;
    for (const c of r.curve) (at.set(c.time, (at.get(c.time) ?? 0) + c.equity - last), (last = c.equity));
  }
  let equity = base;
  let peak = base;
  let dd = 0;
  const steps: number[] = [];
  const months = new Map<string, { start: number; end: number }>();
  for (const [time, d] of [...at].sort(([a], [b]) => a.localeCompare(b))) {
    const m = months.get(time.slice(0, 7)) ?? { start: equity, end: equity };
    steps.push(d / equity);
    equity += d;
    m.end = equity;
    months.set(time.slice(0, 7), m);
    peak = Math.max(peak, equity);
    dd = Math.max(dd, (peak - equity) / peak);
  }
  const mean = steps.length ? sum(steps) / steps.length : 0;
  const dev = (v: number[], m: number) => Math.sqrt(sum(v.map((y) => (y - m) ** 2)) / (steps.length || 1));
  const year = Math.sqrt((365 * 1440) / timeframe);
  const sd = dev(steps, mean);
  const down = dev(steps.filter((y) => y < 0), 0);
  const perMonth = [...months].map(([month, m]) => ({ month, pct: (m.end / m.start - 1) * 100 })).sort((a, b) => b.pct - a.pct);
  let streak = 0;
  let longest = 0;
  for (const t of trades) longest = Math.max(longest, (streak = t.pnl > 0 ? 0 : streak + 1));
  const lost = -sum(losses.map((t) => t.pnl));
  const enough = trades.length >= 5;
  return {
    trades: trades.length,
    returnPct: (sum(trades.map((t) => t.pnl)) / base) * 100,
    grossReturnPct: (sum(trades.map((t) => t.gross)) / base) * 100,
    winRate: trades.length ? wins.length / trades.length : undefined,
    avgWin: wins.length ? sum(wins.map((t) => t.pnl)) / wins.length : undefined,
    avgLoss: losses.length ? -lost / losses.length : undefined,
    profitFactor: lost > 0 ? sum(wins.map((t) => t.pnl)) / lost : undefined,
    maxDrawdownPct: dd * 100,
    sharpe: enough && sd > 0 ? (mean / sd) * year : undefined,
    sortino: enough && down > 0 ? (mean / down) * year : undefined,
    longestLosingStreak: longest,
    bestMonth: perMonth[0],
    worstMonth: perMonth.at(-1),
    costs: sum(trades.map((t) => t.cost)),
  };
}

const combos = (s: Strategy): Params[] => Object.entries(s.grid).reduce<Params[]>((list, [k, values]) => list.flatMap((p) => values.map((v) => ({ ...p, [k]: v }))), [s.params]);
const show = (s: Strategy, p: Params) => Object.keys(s.grid).map((k) => `${{ stopAtr: 'stop', targetAtr: 'doel', lookback: 'terugkijken', liquidity: 'liquiditeit', rr: 'doel' }[k] ?? k} ${String(p[k]).replace('.', ',')}`).join(', ');

/** The full test: train, validation and test apart, walk-forward, other settings, and an honest verdict. */
export function runBacktest(s: Strategy, data: { instrument: string; candles: Candle[]; higher?: Record<number, Candle[]> }[], costs: BacktestCosts, timeframe = s.timeframe): Omit<StrategyBacktest, 'id' | 'origin' | 'source' | 'createdAt'> {
  const xs = data.map((d) => withHigher(d.candles, d.higher));
  const n = Math.min(...xs.map((x) => x.c.length));
  if (!(n >= WARMUP + 100)) throw new Error(`Te weinig historie: ${Number.isFinite(n) ? n : 0} candles, minimaal ${WARMUP + 100} nodig.`);
  const usable = n - WARMUP;
  const at = (f: number) => WARMUP + Math.floor(usable * f);
  const run = (p: Params, from: number, to: number) => xs.map((x) => simulate(s, x, p, costs, from + x.c.length - n, to + x.c.length - n));
  const m = (p: Params, from: number, to: number) => metrics(run(p, from, to), timeframe);
  const full = run(s.params, at(0), n);
  const [all, train, validation, test] = [metrics(full, timeframe), m(s.params, at(0), at(0.5)), m(s.params, at(0.5), at(0.75)), m(s.params, at(0.75), n)];
  const grid = combos(s);
  const sensitivity = grid.map((p) => ({ p, r: m(p, at(0), at(0.5)) })).map(({ p, r }) => ({ params: show(s, p), returnPct: r.returnPct, trades: r.trades }));
  // Walk-forward: pick the best setting on the past, then judge it on the part after that, four times.
  const walkForward = [0.2, 0.4, 0.6, 0.8].map((f) => {
    const best = grid.map((p) => ({ p, r: m(p, at(0), at(f)).returnPct })).sort((a, b) => b.r - a.r)[0].p;
    const [from, to] = [at(f), f === 0.8 ? n : at(f + 0.2)];
    return { from: xs[0].c[from].time, to: xs[0].c[to - 1].time, params: show(s, best), metrics: m(best, from, to) };
  });
  const tags = new Map<string, { trades: number; pnl: number }>();
  for (const t of full.flatMap((r) => r.trades)) for (const tag of t.tags) tags.set(tag, { trades: (tags.get(tag)?.trades ?? 0) + 1, pnl: (tags.get(tag)?.pnl ?? 0) + t.pnl });

  const warnings: string[] = [];
  const positive = sensitivity.filter((x) => x.returnPct > 0).length / sensitivity.length;
  const forward = walkForward.reduce((a, w) => a + w.metrics.returnPct, 0);
  const few = all.trades < MIN_TRADES;
  if (few) warnings.push(`Maar ${all.trades} trades in deze periode; pas vanaf ${MIN_TRADES} zegt het iets.`);
  if (test.trades < 5) warnings.push(`In de testperiode zaten maar ${test.trades} trades.`);
  const overfit = train.returnPct > 0 && (test.returnPct <= 0 || forward <= 0);
  if (overfit) warnings.push('Goed in de oefenperiode, maar niet in de periode erna. Dat wijst op toeval of overfitting.');
  if (positive > 0 && positive < 0.5) warnings.push('Kleine wijzigingen in de instellingen geven een heel ander resultaat.');
  if (all.grossReturnPct > 0 && all.returnPct <= 0) warnings.push('Zonder kosten positief, na kosten niet.');
  const missing = ['stijgend', 'dalend', 'zijwaarts'].filter((c) => !tags.has(c));
  if (missing.length) warnings.push(`Niet getest in: ${missing.join(', ')}e markt.`);
  const verdict: BacktestVerdict = few ? 'te_weinig_data' : overfit ? 'mogelijk_overfit' : test.returnPct > 0 && forward > 0 && positive >= 0.5 ? 'geschikt_om_te_oefenen' : 'niet_overtuigend';
  return {
    strategyId: s.id,
    strategyVersion: s.version,
    timeframe,
    instruments: data.map((d) => d.instrument),
    from: xs[0].c[xs[0].c.length - n + WARMUP].time,
    to: xs[0].c.at(-1)!.time,
    candles: n,
    all,
    train,
    validation,
    test,
    walkForward,
    sensitivity,
    byCondition: [...tags].map(([condition, v]) => ({ condition, ...v })),
    verdict,
    warnings,
    assumptions: [
      `Kosten per kant ${String(costs.feePct).replace('.', ',')}%, spread ${costs.spreadPct.toFixed(3).replace('.', ',')}%, slippage ${String(costs.slippagePct).replace('.', ',')}% (dubbel bij een stop).`,
      'Instappen gebeurt pas op de volgende candle. Raken stop en doel in dezelfde candle, dan telt de stop.',
      'Risico per trade 0,25% van de rekening, positie hooguit 20%.',
    ],
  };
}
