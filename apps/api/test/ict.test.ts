import type { Candle } from '@sbos/types';
import { FreeMarketData, HyperliquidMarketData, KrakenMarketData } from '@sbos/providers';
import { indicators } from '../src/trading/analysis';
import { direction, fastConditions, fastLevels, fastSetup, ictConditions, ictLevels, ictSetup, killZone, lastBefore } from '../src/trading/ict';
import { withHigher } from '../src/trading/backtest';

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

const M = 60_000;
/** Zigzag that keeps making higher (or lower) tops and bottoms. */
const waves = (minutes: number, end: number, step: number): Candle[] =>
  Array.from({ length: 60 }, (_, i) => {
    const at = (n: number) => 100 + n * step + [0, 2, 4, 2, 0, -1][((n % 6) + 6) % 6];
    const [open, close] = [at(i - 1), at(i)];
    return { time: new Date(end - (60 - i) * minutes * M).toISOString(), open, close, high: Math.max(open, close) + 0.1, low: Math.min(open, close) - 0.1, volume: 100 };
  });
/** 15 minutes: flat with one clear low at 99, long enough ago. */
const quarter = (end: number): Candle[] =>
  Array.from({ length: 40 }, (_, i) => {
    const low = i === 25 ? 99 : 99.6 + Math.abs(i - 25) * 0.001;
    return { time: new Date(end - (40 - i) * 15 * M).toISOString(), open: 100, close: 100, high: 101, low, volume: 100 };
  });
/** One minute: a dip under 99 that takes three candles, then the turn, the gap and the first return. */
const small = (tail: Bar[]): Candle[] => {
  const flat: Bar[] = Array.from({ length: 60 }, (_, i) => (i % 2 ? [99.8, 100, 99.7, 99.9] : [99.9, 100, 99.7, 99.8]));
  const all = [...flat, ...tail];
  return all.map(([open, high, low, close], i) => ({ time: new Date(END - (all.length - i) * M).toISOString(), open, high, low, close, volume: 100 }));
};
const DIP: Bar[] = [[99.8, 99.8, 98.8, 98.9], [98.9, 98.95, 98.5, 98.7], [98.7, 99.3, 98.6, 99.2]];
const TURN: Bar[] = [[99.2, 99.5, 99.1, 99.4], [99.4, 101, 99.4, 100.9], [100.9, 101.2, 99.9, 101]];
const BACK: Bar = [101, 101, 99.7, 100];
const world = (tail: Bar[], step = 0.5) => withHigher(small(tail), { 15: quarter(END - 15 * M), 60: waves(60, END, step), 240: waves(240, END, step) });

describe('ICT from 4 hours down to 1 minute', () => {
  it('reads direction from closed structure', () => {
    for (const [step, d] of [[0.5, 1], [-0.5, -1]] as const) {
      const x = indicators(waves(60, END, step));
      expect(direction(x, x.c.length - 1)).toBe(d);
    }
  });

  it('needs the long charts, the sweep on 15 minutes and the entry on the small one together', () => {
    const x = world([...DIP, ...TURN, BACK]);
    const i = x.c.length - 1;
    expect(fastSetup(x, i)).toMatchObject({ swept: { low: 98.5, level: 99 }, retest: true });
    expect(fastConditions(x, i).filter((k) => !k.met)).toEqual([]);
    const { stop, target } = fastLevels(x, i, 2);
    expect(stop).toBeLessThan(98.5);
    expect(target - 100).toBeCloseTo(2 * (100 - stop));
    const against = fastConditions(world([...DIP, ...TURN, BACK], -0.5), i).filter((k) => !k.met);
    expect(against.map((k) => k.label.slice(0, 5))).toEqual(['4 uur', '1 uur']);
    expect(fastConditions({ ...x, up: undefined }, i).filter((k) => k.met)).toHaveLength(1);
  });

  it('only uses longer candles that were already closed', () => {
    const up = indicators(waves(60, END, 0.5));
    expect(lastBefore(up, 60, END)).toBe(59);
    expect(lastBefore(up, 60, END - 1)).toBe(58);
    const x = world([...DIP, ...TURN, BACK]);
    const later = world([...DIP, ...TURN, BACK]);
    later.up![60].c.push({ ...later.up![60].c.at(-1)!, time: new Date(END).toISOString(), close: 1, low: 1 });
    expect(fastConditions(later, x.c.length - 1)).toEqual(fastConditions(x, x.c.length - 1));
  });
});

describe('free prices for Nasdaq and gold', () => {
  const fake = (calls: { url: string; body?: { type: string; req?: { startTime: number } } }[], rows: number[]) =>
    (async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, body });
      if (body?.type === 'metaAndAssetCtxs') return new Response(JSON.stringify([{ universe: [{ name: 'xyz:OTHER' }, { name: 'xyz:XYZ100' }] }, [{ markPx: '1' }, { markPx: '200', prevDayPx: '100', dayNtlVlm: '5000000' }]]));
      if (body?.type === 'l2Book') return new Response(JSON.stringify({ time: END, levels: [[{ px: '199.9' }], [{ px: '200.1' }]] }));
      if (body) return new Response(JSON.stringify(rows.filter((t) => t >= body.req.startTime).map((t) => ({ t, o: '1', h: String(2 + (t / M) % 2), l: '0.5', c: '1.5', v: '3' }))));
      return new Response(JSON.stringify({ error: [], result: { X: { c: ['669', '1'] } } }));
    }) as unknown as typeof fetch;

  it('reads bid, ask and volume, and sends other markets to Kraken', async () => {
    const calls: { url: string }[] = [];
    const f = new FreeMarketData({ fetchImpl: fake(calls, []) });
    expect(await f.snapshot('NAS100USD')).toMatchObject({ price: 200, bid: 199.9, ask: 200.1, volume24h: 5e6, changePct: 100, currency: 'USD' });
    await f.snapshot('XBTEUR');
    expect(calls.at(-1)!.url).toContain('api.kraken.com');
  });

  it('makes two minutes from pairs, leaves out the running candle, and later asks only for what is new', async () => {
    const calls: { url: string; body?: { type: string; req?: { startTime: number } } }[] = [];
    const h = new HyperliquidMarketData({ fetchImpl: fake(calls, [-5, -4, -3, -2, -1, 0].map((n) => END + n * M)), now: () => new Date(END + 30_000) });
    const two = await h.candles('NAS100USD', 2);
    expect(two.map((c) => c.time)).toEqual([-4, -2].map((n) => new Date(END + n * M).toISOString()));
    expect(two[0]).toMatchObject({ high: 3, volume: 6 });
    await h.candles('NAS100USD', 1);
    expect(calls[1].body!.req!.startTime).toBe(END - M + 1);
  });
});
