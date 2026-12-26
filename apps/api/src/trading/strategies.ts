import type { SetupCondition } from '@sbos/types';
import { isWild, range, type Indicators } from './analysis';
import { fastConditions, fastLevels, ictConditions, ictLevels } from './ict';

export type Params = Record<string, number>;

/** Plain rules you can read. No hidden model, and each change gets a new version. */
export interface Strategy {
  id: string;
  name: string;
  goal: string;
  /** Candle length in minutes. */
  timeframe: number;
  /** Longer candles the rules also look at. */
  higher?: number[];
  /** Only for these markets; empty means all of your account. */
  markets?: string[];
  version: string;
  changedAt: string;
  params: Params;
  /** Other settings to try in a backtest, to see how sensitive the result is. */
  grid: Record<string, number[]>;
  maxBars: number;
  entry: string;
  exit: string;
  stop: string;
  target: string;
  exclusions: string[];
  conditions(x: Indicators, i: number, p: Params): SetupCondition[];
  levels(x: Indicators, i: number, p: Params): { stop: number; target: number };
  leave(x: Indicators, i: number): boolean;
}

const c = (label: string, met: boolean): SetupCondition => ({ label, met });
const byAtr = (x: Indicators, i: number, p: Params) => ({ stop: x.close[i] - p.stopAtr * x.atr[i], target: x.close[i] + p.targetAtr * x.atr[i] });
const COMMON = ['Geen trade bij extreem grote bewegingen', 'Alleen kopen (long): zonder hefboom kun je niet op een daling inzetten'];

export const ICT_MARKETS = ['NAS100USD', 'XAUUSD'];
/** ICT from big to small: direction on 4 hours and 1 hour, liquidity on 15 minutes, entry on 1 or 2 minutes. */
const fastIct = (timeframe: 1 | 2): Strategy => ({
  id: `ict-${timeframe}m`,
  name: `ICT met instap op ${timeframe} ${timeframe === 1 ? 'minuut' : 'minuten'}`,
  goal: 'Richting op 4 uur en 1 uur, liquiditeit op 15 minuten, en dan instappen op de kleine chart.',
  timeframe,
  higher: [15, 60, 240],
  markets: ICT_MARKETS,
  version: '1.0.0',
  changedAt: '2026-12-22',
  params: { rr: 2 },
  grid: { rr: [1.5, 2, 3] },
  maxBars: 120 / timeframe,
  entry: 'Instappen op de volgende candle als alle negen voorwaarden kloppen.',
  exit: 'Uitstappen op stop, doel of na 2 uur.',
  stop: 'Net onder de bodem waar de liquiditeit is gepakt',
  target: '2× het risico boven de instap',
  exclusions: [...COMMON, 'Niet in het weekend en niet buiten de kill zones', 'ICT heeft geen officiële vaste regels: dit is een meetbare versie ervan', 'SMT wordt hier niet gemeten; dat zit alleen in het TradingView-script'],
  conditions: (x, i, p) => (void p, [...fastConditions(x, i), c('De markt beweegt niet extreem', !isWild(x, i))]),
  levels: (x, i, p) => fastLevels(x, i, p.rr),
  leave: () => false,
});

export const STRATEGIES: Strategy[] = [
  fastIct(1),
  fastIct(2),
  {
    id: 'trend-volgen',
    name: 'Trend volgen',
    goal: 'Meegaan met een stijging die al bezig is, na een kleine dip.',
    timeframe: 240,
    version: '1.0.0',
    changedAt: '2026-12-22',
    params: { stopAtr: 2, targetAtr: 5 },
    grid: { stopAtr: [1.5, 2, 3], targetAtr: [4, 5, 6] },
    maxBars: 60,
    entry: 'Instappen op de volgende candle als alle zes voorwaarden kloppen.',
    exit: 'Uitstappen op stop, doel, als de koers onder het gemiddelde van 50 candles sluit, of na 60 candles.',
    stop: '2× de gemiddelde beweging onder de instap',
    target: '5× de gemiddelde beweging boven de instap',
    exclusions: COMMON,
    conditions: (x, i) => [
      c('De korte trend stijgt', x.ema20[i] > x.ema50[i]),
      c('De lange trend stijgt', x.close[i] > x.ema200[i] && x.ema50[i] > x.ema200[i]),
      c('De koers komt net terug boven zijn gemiddelde', i > 0 && x.close[i - 1] <= x.ema20[i - 1] && x.close[i] > x.ema20[i]),
      c('Er is momentum, maar niet te veel', x.rsi[i] >= 45 && x.rsi[i] <= 70),
      c('Het volume is minstens bijna normaal', x.c[i].volume >= 0.8 * x.volume20[i]),
      c('De markt beweegt niet extreem', !isWild(x, i)),
    ],
    levels: byAtr,
    leave: (x, i) => x.close[i] < x.ema50[i],
  },
  {
    id: 'uitbraak',
    name: 'Uitbraak met volume',
    goal: 'Meegaan als de koers door een belangrijk prijsniveau breekt en veel mensen handelen.',
    timeframe: 240,
    version: '1.0.0',
    changedAt: '2026-12-22',
    params: { stopAtr: 2, targetAtr: 5, lookback: 48 },
    grid: { stopAtr: [1.5, 2, 3], lookback: [30, 48, 72] },
    maxBars: 40,
    entry: 'Instappen op de volgende candle als alle zes voorwaarden kloppen.',
    exit: 'Uitstappen op stop, doel, als de koers onder het gemiddelde van 20 candles sluit, of na 40 candles.',
    stop: '2× de gemiddelde beweging onder de instap',
    target: '5× de gemiddelde beweging boven de instap',
    exclusions: COMMON,
    conditions: (x, i, p) => [
      c('De koers sluit boven de hoogste prijs van de afgelopen periode', x.close[i] > range(x, i, p.lookback).high),
      c('Het volume is duidelijk hoger dan normaal', x.c[i].volume >= 1.5 * x.volume20[i]),
      c('De korte trend stijgt', x.ema20[i] > x.ema50[i]),
      c('De koers is nog niet oververhit', x.rsi[i] < 75),
      c('De candle sluit in de bovenste helft', x.close[i] >= (x.c[i].high + x.c[i].low) / 2),
      c('De markt beweegt niet extreem', !isWild(x, i)),
    ],
    levels: byAtr,
    leave: (x, i) => x.close[i] < x.ema20[i],
  },
  {
    id: 'terugveren',
    name: 'Terugveren na een dip',
    goal: 'Meegaan als een koers te hard is gezakt en weer omhoog draait.',
    timeframe: 1440,
    version: '1.0.0',
    changedAt: '2026-12-22',
    params: { stopAtr: 1.5, targetAtr: 3 },
    grid: { stopAtr: [1, 1.5, 2], targetAtr: [2, 3, 4] },
    maxBars: 15,
    entry: 'Instappen op de volgende candle als alle zes voorwaarden kloppen.',
    exit: 'Uitstappen op stop, doel of na 15 dagen.',
    stop: '1,5× de gemiddelde beweging onder de instap',
    target: '3× de gemiddelde beweging boven de instap',
    exclusions: [...COMMON, 'Niet in een vrije val: de lange trend mag niet hard dalen'],
    conditions: (x, i) => [
      c('De koers was net te hard gezakt', i > 2 && Math.min(x.rsi[i - 1], x.rsi[i - 2], x.rsi[i - 3]) < 35),
      c('De koers staat onder zijn gemiddelde', x.close[i] < x.ema20[i]),
      c('Vandaag sloot hoger dan gisteren', i > 0 && x.close[i] > x.close[i - 1]),
      c('De candle sluit in de bovenste helft', x.close[i] >= (x.c[i].high + x.c[i].low) / 2),
      c('De lange trend daalt niet hard', x.ema200[i] > 0.9 * x.ema200[Math.max(0, i - 30)]),
      c('De markt beweegt niet extreem', !isWild(x, i)),
    ],
    levels: byAtr,
    leave: () => false,
  },
  {
    id: 'ict',
    name: 'ICT op uurcandles',
    goal: 'Instappen nadat stops onder een oude bodem zijn gepakt, de koers draait en daarna terugkomt in een gat.',
    timeframe: 60,
    version: '1.0.0',
    changedAt: '2026-12-22',
    params: { liquidity: 24, rr: 2 },
    grid: { liquidity: [12, 24, 48], rr: [1.5, 2, 3] },
    maxBars: 24,
    entry: 'Instappen op de volgende candle als alle zeven voorwaarden kloppen.',
    exit: 'Uitstappen op stop, doel of na 24 candles.',
    stop: 'Net onder de bodem waar de liquiditeit is gepakt',
    target: '2× het risico boven de instap',
    exclusions: [...COMMON, 'ICT heeft geen officiële vaste regels: dit is een meetbare versie ervan', 'SMT wordt hier niet gemeten; dat zit alleen in het TradingView-script'],
    conditions: (x, i, p) => [...ictConditions(x, i, p.liquidity), c('De markt beweegt niet extreem', !isWild(x, i))],
    levels: (x, i, p) => ictLevels(x, i, p.liquidity, p.rr),
    leave: () => false,
  },
];

export const strategyById = (id: string) => STRATEGIES.find((s) => s.id === id);
