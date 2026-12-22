import type { SetupCondition } from '@sbos/types';
import type { Indicators } from './analysis';

/** ICT has no official rule book. These are measurable rules for the common long model, all on finished candles. */
export interface IctSetup {
  /** Low that was swept, and the level that was taken. */
  swept?: { at: number; low: number; level: number };
  /** Close above the last high before the sweep, with a strong candle. */
  shift?: { at: number; level: number };
  gap?: { at: number; low: number; high: number; kind: 'FVG' | 'iFVG' };
  retest: boolean;
  discount: boolean;
}

/** How long after a sweep the rest may follow, in candles. */
const WINDOW = 16;

function after(x: Indicators, i: number, s: number, level: number): IctSetup {
  const { c, close, atr } = x;
  const out: IctSetup = { swept: { at: s, low: c[s].low, level }, retest: false, discount: false };
  // The idea is dead once the price goes below the swept low again.
  for (let k = s + 1; k <= i; k++) if (c[k].low < c[s].low) return { retest: false, discount: false };
  const high = Math.max(...c.slice(Math.max(0, s - 4), s + 1).map((k) => k.high));
  let shift = -1;
  for (let k = s + 1; k <= i && shift < 0; k++) if (close[k] > high && close[k] - c[k].open > 0.8 * atr[k]) shift = k;
  if (shift < 0) return out;
  out.shift = { at: shift, level: high };

  const gaps: NonNullable<IctSetup['gap']>[] = [];
  for (let g = s + 1; g <= Math.min(shift + 1, i); g++) if (g >= 2 && c[g].low > c[g - 2].high) gaps.push({ at: g, low: c[g - 2].high, high: c[g].low, kind: 'FVG' });
  // A gap left while falling that the price then closes above, turns from ceiling into floor.
  for (let g = Math.max(2, s - 8); g <= shift; g++) {
    if (c[g].high >= c[g - 2].low) continue;
    const top = c[g - 2].low;
    for (let k = Math.max(g, s) + 1; k <= shift; k++) if (close[k] > top) { gaps.push({ at: k, low: c[g].high, high: top, kind: 'iFVG' }); break; }
  }
  const alive = gaps.filter((g) => close.slice(g.at + 1, i + 1).every((v) => v >= g.low)).sort((a, b) => b.at - a.at);
  const start = (g: { at: number }) => Math.max(g.at, shift) + 1;
  // First return only: a gap that was already visited does not count again.
  const fresh = alive.filter((g) => c.slice(start(g), i).every((k) => k.low > g.high));
  out.gap = fresh.find((g) => i >= start(g) && c[i].low <= g.high) ?? fresh[0];
  if (!out.gap) return out;
  out.retest = i >= start(out.gap) && c[i].low <= out.gap.high && close[i] >= out.gap.low;
  const top = Math.max(...c.slice(s, i + 1).map((k) => k.high));
  out.discount = c[i].low < (top + c[s].low) / 2;
  return out;
}

const steps = (s: IctSetup) => [s.swept, s.shift, s.gap, s.retest, s.discount].filter(Boolean).length;

/** The furthest setup of the last candles; the newest one wins a tie. */
export function ictSetup(x: Indicators, i: number, liquidity: number): IctSetup {
  let best: IctSetup = { retest: false, discount: false };
  for (let s = i; s >= Math.max(liquidity, i - WINDOW); s--) {
    let level = Infinity;
    for (let k = s - liquidity; k < s; k++) level = Math.min(level, x.c[k].low);
    if (!(x.c[s].low < level && x.close[s] > level)) continue;
    const found = after(x, i, s, level);
    if (steps(found) > steps(best)) best = found;
  }
  return best;
}

const ny = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
export const KILL_ZONES = [
  { name: 'Londen', from: 2, to: 5 },
  { name: 'New York ochtend', from: 7, to: 11 },
  { name: 'New York middag', from: 14, to: 15 },
];
/** Hours are New York time, so summer and winter time are handled. */
export function killZone(at: number): string | undefined {
  const h = Number(ny.format(at));
  return KILL_ZONES.find((z) => h >= z.from && h < z.to)?.name;
}
/** When candle i closes: that is when you can get in. A gap in the data counts as one hour. */
export const closesAt = (x: Indicators, i: number) => Date.parse(x.c[i].time) + (i ? Math.min(3_600_000, Date.parse(x.c[i].time) - Date.parse(x.c[i - 1].time)) : 0);

export function ictConditions(x: Indicators, i: number, liquidity: number): SetupCondition[] {
  const s = ictSetup(x, i, liquidity);
  return [
    { label: 'Liquiditeit gepakt: de koers dook onder een oude bodem en sloot er weer boven', met: !!s.swept },
    { label: 'Structuur gedraaid: een sterke candle sloot boven de laatste top (MSS)', met: !!s.shift },
    { label: 'Er bleef een gat in de koers achter (FVG of iFVG)', met: !!s.gap },
    { label: 'De koers komt voor het eerst terug in dat gat en houdt stand', met: s.retest },
    { label: 'De prijs kwam in de goedkope helft van de beweging (discount)', met: s.discount },
    { label: 'Het is een kill zone: Londen of New York', met: !!killZone(closesAt(x, i)) },
  ];
}

export function ictLevels(x: Indicators, i: number, liquidity: number, rr: number): { stop: number; target: number } {
  const s = ictSetup(x, i, liquidity);
  const stop = (s.swept?.low ?? Math.min(...x.c.slice(Math.max(0, i - 12), i + 1).map((k) => k.low))) - 0.1 * x.atr[i];
  return { stop, target: x.close[i] + rr * (x.close[i] - stop) };
}
