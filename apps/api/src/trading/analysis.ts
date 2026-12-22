import { type Candle, type FactorVerdict, type MarketFactor } from '@sbos/types';
import type { MarketSnapshot } from '@sbos/providers';

export const nl = (n: number, d = 2) => n.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });

export function ema(v: number[], n: number): number[] {
  const k = 2 / (n + 1);
  let e = v[0];
  return v.map((x, i) => (e = i ? x * k + e * (1 - k) : x));
}

const sma = (v: number[], n: number): number[] => {
  let sum = 0;
  return v.map((x, i) => ((sum += x - (i >= n ? v[i - n] : 0)), sum / Math.min(i + 1, n)));
};

/** Wilder's RSI. */
export function rsi(v: number[], n = 14): number[] {
  let up = 0;
  let down = 0;
  return v.map((x, i) => {
    if (!i) return 50;
    const d = x - v[i - 1];
    up = (up * (n - 1) + Math.max(0, d)) / n;
    down = (down * (n - 1) + Math.max(0, -d)) / n;
    return up + down === 0 ? 50 : (100 * up) / (up + down);
  });
}

export function atr(c: Candle[], n = 14): number[] {
  let a = 0;
  return c.map((x, i) => {
    const tr = i ? Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close)) : x.high - x.low;
    return (a = i ? (a * (n - 1) + tr) / n : tr);
  });
}

export interface Indicators {
  c: Candle[];
  close: number[];
  ema20: number[];
  ema50: number[];
  ema200: number[];
  rsi: number[];
  atr: number[];
  volume20: number[];
  atrPct100: number[];
  /** The same market on longer candles, per length in minutes. */
  up?: Record<number, Indicators>;
}

/** All indicators at once. Each value only uses its own candle and the ones before it. */
export function indicators(c: Candle[]): Indicators {
  const close = c.map((x) => x.close);
  const a = atr(c);
  return { c, close, ema20: ema(close, 20), ema50: ema(close, 50), ema200: ema(close, 200), rsi: rsi(close), atr: a, volume20: sma(c.map((x) => x.volume), 20), atrPct100: sma(a.map((x, i) => x / close[i]), 100) };
}

/** Highest high and lowest low of the n candles before i. */
export function range(x: Indicators, i: number, n: number): { high: number; low: number } {
  let high = -Infinity;
  let low = Infinity;
  for (let k = Math.max(0, i - n); k < i; k++) {
    high = Math.max(high, x.c[k].high);
    low = Math.min(low, x.c[k].low);
  }
  return { high, low };
}

export function trendOf(x: Indicators, i: number): 'stijgend' | 'dalend' | 'zijwaarts' {
  const gap = (x.ema50[i] - x.ema200[i]) / x.close[i];
  return Math.abs(gap) < 0.01 ? 'zijwaarts' : gap > 0 ? 'stijgend' : 'dalend';
}
export const isWild = (x: Indicators, i: number) => x.atr[i] / x.close[i] > 1.6 * x.atrPct100[i];
export const isThin = (x: Indicators, i: number) => x.c[i].volume < 0.5 * x.volume20[i];

export function conditionOf(x: Indicators, i: number): string {
  return [`${trendOf(x, i)}e markt`, isWild(x, i) ? 'hoge volatiliteit' : '', isThin(x, i) ? 'weinig handel' : ''].filter(Boolean).join(', ');
}

/** How alike two price lines move, from −1 to 1. Compared on the candles both have. */
export function correlation(a: Candle[], b: Candle[], n = 100): number | undefined {
  const other = new Map(b.map((x) => [x.time, x.close]));
  const both = a.filter((x) => other.has(x.time)).slice(-n - 1);
  if (both.length < 30) return undefined;
  const step = (v: number[]) => v.slice(1).map((y, i) => y / v[i] - 1);
  const p = step(both.map((x) => x.close));
  const q = step(both.map((x) => other.get(x.time)!));
  const mean = (v: number[]) => v.reduce((s, y) => s + y, 0) / v.length;
  const [mp, mq] = [mean(p), mean(q)];
  let pq = 0;
  let pp = 0;
  let qq = 0;
  p.forEach((y, i) => ((pq += (y - mp) * (q[i] - mq)), (pp += (y - mp) ** 2), (qq += (q[i] - mq) ** 2)));
  return pp && qq ? pq / Math.sqrt(pp * qq) : undefined;
}

export const spreadPct = (s: Pick<MarketSnapshot, 'bid' | 'ask'>) => (s.bid > 0 && s.ask >= s.bid ? ((s.ask - s.bid) / ((s.ask + s.bid) / 2)) * 100 : 100);

/** Several separate looks at the same market. No single one decides. */
export function factors(x: Indicators, i: number, s: MarketSnapshot, extra: { sectorPct?: number; event?: string; eventsKnown: boolean }): MarketFactor[] {
  const f = (name: string, text: string, verdict: FactorVerdict): MarketFactor => ({ name, text, verdict });
  const trend = trendOf(x, i);
  const { high, low } = range(x, i, 48);
  const before = range(x, Math.max(1, i - 24), 24);
  const recent = range(x, i, 24);
  const vol = x.c[i].volume / (x.volume20[i] || 1);
  const place = high > low ? (x.close[i] - low) / (high - low) : 0.5;
  const sp = spreadPct(s);
  const structure = recent.high > before.high && recent.low > before.low ? 'positief' : recent.high < before.high && recent.low < before.low ? 'negatief' : 'neutraal';
  return [
    f('Trend', `De koers beweegt ${trend}.`, trend === 'stijgend' ? 'positief' : trend === 'dalend' ? 'negatief' : 'neutraal'),
    f('Momentum', `RSI ${nl(x.rsi[i], 0)} van 100.`, x.rsi[i] > 70 || x.rsi[i] < 35 ? 'negatief' : x.rsi[i] >= 50 ? 'positief' : 'neutraal'),
    f('Volume', `${nl(vol, 1)}× het gemiddelde van de laatste 20 candles.`, vol >= 1.2 ? 'positief' : vol < 0.6 ? 'negatief' : 'neutraal'),
    f('Volatiliteit', `Gemiddelde beweging per candle ${nl((x.atr[i] / x.close[i]) * 100)}%.`, isWild(x, i) ? 'negatief' : 'neutraal'),
    f('Steun en weerstand', `Steun rond ${nl(low)}, weerstand rond ${nl(high)}.`, place > 0.97 ? 'positief' : place < 0.1 ? 'negatief' : 'neutraal'),
    f('Marktstructuur', structure === 'positief' ? 'Hogere toppen en hogere bodems.' : structure === 'negatief' ? 'Lagere toppen en lagere bodems.' : 'Geen duidelijk patroon van toppen en bodems.', structure),
    f('Liquiditeit', `Ongeveer ${nl(s.volume24h / 1e6, 1)} miljoen verhandeld in 24 uur.`, s.volume24h >= 5e6 ? 'positief' : s.volume24h >= 1e6 ? 'neutraal' : 'negatief'),
    f('Spread', `${nl(sp, 3)}% tussen koop- en verkoopprijs.`, sp <= 0.05 ? 'positief' : sp <= 0.3 ? 'neutraal' : 'negatief'),
    f('Sectorsterkte', extra.sectorPct === undefined ? 'Te weinig andere instrumenten om te vergelijken.' : `De gevolgde markt bewoog vandaag gemiddeld ${nl(extra.sectorPct)}%.`, extra.sectorPct === undefined ? 'onbekend' : extra.sectorPct > 0.5 ? 'positief' : extra.sectorPct < -0.5 ? 'negatief' : 'neutraal'),
    f('Belangrijke momenten', extra.event ?? (extra.eventsKnown ? 'Geen moment in de buurt dat jij invulde.' : 'Je hebt nog geen risicomomenten ingevuld.'), extra.event ? 'negatief' : extra.eventsKnown ? 'neutraal' : 'onbekend'),
    f('Nieuws', 'Er is geen nieuwsbron gekoppeld.', 'onbekend'),
    f('Bedrijfscijfers', 'Niet van toepassing op crypto.', 'onbekend'),
  ];
}

/** Share of the known factors that point the same way. Not a chance of profit. */
export function confidenceOf(list: MarketFactor[], conditionsMet: number): number {
  const known = list.filter((f) => f.verdict !== 'onbekend');
  const points = known.reduce((n, f) => n + (f.verdict === 'positief' ? 1 : f.verdict === 'neutraal' ? 0.5 : 0), 0) / (known.length || 1);
  // unknown factors pull the score down: missing news is not good news
  return Math.round(100 * (0.5 * conditionsMet + 0.5 * points) * (0.6 + 0.4 * (known.length / list.length)));
}
