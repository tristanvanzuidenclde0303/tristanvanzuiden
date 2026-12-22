import type { Candle } from '@sbos/types';
import { KrakenMarketData } from '@sbos/providers';
import { indicators } from '../src/trading/analysis';
import { ictConditions, ictLevels, ictSetup, killZone } from '../src/trading/ict';

const H = 3600_000;
/** Ends at 13:00 UTC in winter: 8 o'clock in New York, inside the morning kill zone. */
const END = Date.parse('2026-12-22T13:00:00Z');
type Bar = [open: number, high: number, low: number, close: number];
const make = (tail: Bar[]) => {
  const flat: Bar[] = Array.from({ length: 60 }, (_, i) => (i % 2 ? [100, 101, 99.5, 100.5] : [100.5, 101, 99.5, 100]));
  const all = [...flat, ...tail];
  return indicators(all.map(([open, high, low, close], i): Candle => ({ time: new Date(END - (all.length - i) * H).toISOString(), open, high, low, close, volume: 100 })));
};
const SWEEP: Bar = [99.8, 100, 97, 99.7];
const SHIFT: Bar[] = [[99.7, 100.2, 99.5, 100], [100, 104, 100, 103.8], [103.8, 105, 101.5, 104.5]];
const RETEST: Bar = [104.5, 104.6, 100.8, 101.8];

describe('ICT rules', () => {
  it('finds sweep, shift, gap and first return, with the stop under the swept low and the target at twice the risk', () => {
    const x = make([SWEEP, ...SHIFT, RETEST]);
    const i = x.c.length - 1;
    expect(ictSetup(x, i, 24)).toMatchObject({ swept: { low: 97, level: 99.5 }, shift: { level: 101 }, gap: { kind: 'FVG', low: 100.2, high: 101.5 }, retest: true, discount: true });
    expect(ictConditions(x, i, 24).every((c) => c.met)).toBe(true);
    const { stop, target } = ictLevels(x, i, 24, 2);
    expect(stop).toBeLessThan(97);
    expect(target - 101.8).toBeCloseTo(2 * (101.8 - stop));
  });

  it('sees nothing without a sweep, and drops the idea when the swept low breaks', () => {
    const none = make([[100, 100.4, 99.6, 99.8], ...SHIFT, RETEST]);
    expect(ictSetup(none, none.c.length - 1, 24).swept).toBeUndefined();
    const broken = make([SWEEP, ...SHIFT, [104, 104, 96, 96.5]]);
    expect(ictSetup(broken, broken.c.length - 1, 24).retest).toBe(false);
  });

  it('counts only the first return, and never a gap the price closed below', () => {
    const second = make([SWEEP, ...SHIFT, RETEST, [101.8, 103, 101, 102.5]]);
    expect(ictSetup(second, second.c.length - 1, 24).retest).toBe(false);
    const through = make([SWEEP, ...SHIFT, [104.5, 104.6, 99, 99.5]]);
    expect(ictSetup(through, through.c.length - 1, 24).retest).toBe(false);
  });

  it('turns a gap from the fall into a floor (iFVG)', () => {
    const x = make([[100.5, 100.6, 99.9, 100], [100, 100, 98.6, 98.7], [98.7, 98.9, 96.5, 99.6], [99.6, 102.5, 99.5, 102.4], [102.4, 102.6, 99.4, 100.2]]);
    expect(ictSetup(x, x.c.length - 1, 24)).toMatchObject({ gap: { kind: 'iFVG', low: 98.9, high: 99.9 }, retest: true });
  });

  it('never looks ahead: later candles do not change an earlier answer', () => {
    const x = make([SWEEP, ...SHIFT, RETEST, [101.8, 120, 90, 110]]);
    const y = make([SWEEP, ...SHIFT, RETEST]);
    expect(ictSetup(x, x.c.length - 2, 24)).toEqual(ictSetup(y, y.c.length - 1, 24));
  });

  it('follows New York time in summer and winter', () => {
    expect(killZone(Date.parse('2026-12-22T15:30:00Z'))).toBe('New York ochtend'); // 10:30
    expect(killZone(Date.parse('2026-07-22T15:30:00Z'))).toBeUndefined(); // 11:30
    expect(killZone(Date.parse('2026-07-22T14:30:00Z'))).toBe('New York ochtend');
  });

  it('asks Kraken for the Nasdaq token in its own class, and leaves the rest alone', async () => {
    const urls: string[] = [];
    const k = new KrakenMarketData({ fetchImpl: (async (u: string) => (urls.push(u), new Response(JSON.stringify({ error: [], result: { X: { c: ['669', '1'] } } })))) as unknown as typeof fetch });
    await k.snapshot('QQQXUSD');
    await k.snapshot('PAXGUSD');
    expect(urls[0]).toMatch(/pair=QQQxUSD&asset_class=tokenized_asset$/);
    expect(urls[1]).toMatch(/pair=PAXGUSD$/);
  });
});
