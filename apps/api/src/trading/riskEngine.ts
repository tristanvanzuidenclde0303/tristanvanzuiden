import { insideTradingHours, type AccountState, type BotAccount, type BotTrade, type CostEstimate, type RiskItem, type RiskVerdict } from '@sbos/types';
import type { MarketSnapshot } from '@sbos/providers';
import { nl, spreadPct } from './analysis';

export interface RiskInput {
  now: Date;
  account: BotAccount;
  state: AccountState;
  open: BotTrade[];
  candidate: { instrument: string; entry: number; stop: number; target: number };
  market: MarketSnapshot;
  /** Minutes since the candle behind the signal closed, and how long that may be. */
  signalAgeMin: number;
  maxSignalAgeMin: number;
  /** How alike each open position moves; undefined = unknown. */
  correlations: { instrument: string; value: number | undefined }[];
  event?: string;
  brokerOk: boolean;
  /** Reasons to stop from outside: kill switch, pause, stopped account, strategy or instrument. */
  stops: string[];
}

/** One virtual round trip: in and out, at worse prices than the screen shows. */
export function estimateCosts(value: number, exitValue: number, feePct: number, spread: number, slippagePct: number): CostEstimate {
  const fees = ((value + exitValue) * feePct) / 100;
  const spreadCost = ((value + exitValue) * spread) / 200;
  const slippage = ((value + exitValue) * slippagePct) / 100;
  return { fees, spread: spreadCost, slippage, data: 0, api: 0, total: fees + spreadCost + slippage };
}

/**
 * The Risk Engine: fixed arithmetic, no language model, always the same answer for the same numbers.
 * It decides how big a position may be and has a veto. In doubt (missing number) the answer is no.
 */
export function checkRisk(r: RiskInput): RiskVerdict {
  const { account, state, candidate: t, market } = r;
  const l = account.limits;
  const items: RiskItem[] = [];
  const add = (id: string, label: string, ok: boolean, text: string) => items.push({ id, label, ok, text });
  const spread = spreadPct(market);
  const perUnit = t.entry - t.stop;
  const eq = Math.max(0, state.equity);

  add('stops', 'Kill switch en stops', r.stops.length === 0, r.stops.length ? r.stops.join(' ') : 'Niets staat op stop.');
  add('prices', 'Prijzen kloppen', [t.entry, t.stop, t.target].every(Number.isFinite) && perUnit > 0 && t.stop > 0 && t.target > t.entry, perUnit > 0 && t.target > t.entry ? 'De stop ligt onder de instap en het doel erboven.' : 'De stop of het doel ligt aan de verkeerde kant.');
  add('broker', 'Koersbron bereikbaar', r.brokerOk, r.brokerOk ? 'De koersbron antwoordt.' : 'De koersbron is niet bereikbaar.');
  const age = (r.now.getTime() - Date.parse(market.asOf)) / 60_000;
  add('data', 'Koers is vers', !market.delayed && age <= l.maxDataAgeMin && r.signalAgeMin <= r.maxSignalAgeMin, market.delayed ? 'De bron geeft vertraagde koersen.' : !(age <= l.maxDataAgeMin) ? `De koers is ${nl(age, 0)} minuten oud.` : r.signalAgeMin > r.maxSignalAgeMin ? 'Het signaal is te oud: de bot zag het pas later.' : 'De koers en het signaal zijn vers.');
  add('currency', 'Valuta past', market.currency === undefined || market.currency === account.currency, market.currency && market.currency !== account.currency ? `Dit instrument is in ${market.currency}, de rekening in ${account.currency}.` : `Alles in ${account.currency}.`);
  add('allowed', 'Instrument toegestaan', account.instruments.includes(t.instrument), account.instruments.includes(t.instrument) ? 'Staat op de lijst van deze rekening.' : 'Staat niet op de lijst van deze rekening.');
  add('hours', 'Handelsuren', insideTradingHours(r.now, account.hours), account.hours ? `Toegestaan van ${account.hours.start} tot ${account.hours.end}.` : 'Geen vaste uren ingesteld.');
  add('day', 'Dagverlies', state.dayLossPct < l.dailyLossPct, `${nl(state.dayLossPct)}% van maximaal ${nl(l.dailyLossPct)}%.`);
  add('week', 'Weekverlies', state.weekLossPct < l.weeklyLossPct, `${nl(state.weekLossPct)}% van maximaal ${nl(l.weeklyLossPct)}%.`);
  add('month', 'Maandverlies', state.monthLossPct < l.monthlyLossPct, `${nl(state.monthLossPct)}% van maximaal ${nl(l.monthlyLossPct)}%.`);
  add('streak', 'Verliesreeks', state.lossStreak < l.maxLossStreak, `${state.lossStreak} verliezen op rij in de laatste 24 uur, pauze bij ${l.maxLossStreak}.`);
  add('count', 'Nieuwe trades vandaag', state.tradesToday < l.maxTradesPerDay, `${state.tradesToday} van maximaal ${l.maxTradesPerDay}.`);
  add('positions', 'Posities tegelijk', state.open < l.maxOpenPositions, `${state.open} van maximaal ${l.maxOpenPositions}.`);
  add('double', 'Geen dubbele positie', !r.open.some((o) => o.instrument === t.instrument), r.open.some((o) => o.instrument === t.instrument) ? 'Er loopt al een paper trade in dit instrument.' : 'Nog geen positie in dit instrument.');
  add('spread', 'Spread', spread <= l.maxSpreadPct, `${nl(spread, 3)}% van maximaal ${nl(l.maxSpreadPct)}%.`);
  add('slippage', 'Slippage', account.slippagePct <= l.maxSlippagePct, `Verwacht ${nl(account.slippagePct)}%, maximaal ${nl(l.maxSlippagePct)}%.`);
  add('liquidity', 'Liquiditeit', market.volume24h >= l.minVolume24h, `${nl(market.volume24h / 1e6, 1)} miljoen per 24 uur, minimaal ${nl(l.minVolume24h / 1e6, 1)} miljoen.`);
  add('news', 'Nieuwsrisico', !r.event, r.event ?? 'Geen risicomoment dat jij invulde. Er is geen nieuwsbron gekoppeld.');
  const tied = r.correlations.filter((c) => c.value === undefined || c.value > l.maxCorrelation);
  add('correlation', 'Samenhang met open posities', tied.length === 0, tied.length ? `Beweegt bijna gelijk met ${tied.map((c) => c.instrument).join(', ')} (of dat is niet te meten).` : 'Geen dubbel risico gevonden.');

  // Biggest size that keeps every limit. All of this market is one sector: crypto.
  const room = [
    perUnit > 0 ? ((eq * l.maxRiskPct) / 100 / perUnit) * t.entry : 0,
    (eq * l.maxPositionPct) / 100,
    (eq * l.maxExposurePct) / 100 - state.exposure,
    (eq * l.maxSectorPct) / 100 - state.exposure,
    eq * l.maxLeverage - state.exposure,
    state.cash / (1 + account.feePct / 100),
  ];
  let value = Math.max(0, Math.min(...room.filter(Number.isFinite)));
  const costsFor = (v: number) => estimateCosts(v, v * (t.target / t.entry), account.feePct, spread, account.slippagePct);
  // Costs are part of what you can lose, so they count in the risk per trade too.
  if (perUnit > 0 && value > 0) {
    const perEuro = perUnit / t.entry + estimateCosts(1, t.stop / t.entry, account.feePct, spread, account.slippagePct).total;
    value = Math.min(value, (eq * l.maxRiskPct) / 100 / perEuro);
  }
  add('exposure', 'Ruimte voor deze positie', value >= 10, value >= 10 ? `Positie van ${nl(value)} ${account.currency} past binnen alle limieten.` : 'Er is geen ruimte meer binnen je limieten.');
  const quantity = value / t.entry;
  const costs = costsFor(value);
  const loss = quantity * perUnit + estimateCosts(value, value * (t.stop / t.entry), account.feePct, spread, account.slippagePct).total;
  const gain = quantity * (t.target - t.entry) - costs.total;
  const rewardRisk = loss > 0 ? gain / loss : 0;
  add('reward', 'Opbrengst tegenover risico, na kosten', rewardRisk >= l.minRewardRisk, `${nl(rewardRisk)} tegen 1, minimaal ${nl(l.minRewardRisk)}.`);

  const bad = items.filter((i) => !i.ok);
  return {
    ok: bad.length === 0,
    items,
    blocks: bad.map((i) => `${i.label}: ${i.text}`),
    action: bad.length === 0 ? 'Geen.' : bad.some((i) => i.id === 'stops') ? 'Zet de stop zelf uit als je verder wilt.' : ['day', 'week', 'month', 'streak', 'count'].includes(bad[0].id) ? 'Niets: wachten tot de periode voorbij is. Monitoring loopt door.' : 'Niets: de bot wacht op een betere situatie.',
    quantity,
    value,
    riskAmount: loss,
    riskPct: eq ? (loss / eq) * 100 : 0,
    rewardRisk,
    costs,
  };
}

/**
 * The lock in front of a real order, for a later phase. There is no broker behind it: the first reason is always there,
 * so nothing passes. It exists so the lock is tested long before anyone may ever build the door.
 */
export function executionGuard(order: { signalId: string; instrument: string; quantity: number }, ctx: { approved?: { signalId: string; instrument: string; quantity: number }; riskOk: boolean; killed: boolean; alreadySent: string[] }): { ok: false; reasons: string[] } {
  const reasons = ['Echte orders staan uit: deze app heeft geen koppeling om ze te versturen.'];
  if (!ctx.approved) reasons.push('Er is geen goedkeuring in het Approval Center.');
  else if (ctx.approved.signalId !== order.signalId || ctx.approved.instrument !== order.instrument || ctx.approved.quantity !== order.quantity) reasons.push('De order wijkt af van wat is goedgekeurd.');
  if (!ctx.riskOk) reasons.push('De Risk Manager zegt nee.');
  if (ctx.killed) reasons.push('De kill switch staat aan.');
  if (ctx.alreadySent.includes(order.signalId)) reasons.push('Deze order is al eerder verstuurd.');
  return { ok: false, reasons };
}
