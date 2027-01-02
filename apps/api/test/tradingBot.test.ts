import type { Candle } from '@sbos/types';
import { BOT_LIMIT_DEFAULTS, certaintyPhrases, type TradeSignal } from '@sbos/types';
import { MarketDataError, type MarketDataProvider } from '@sbos/providers';
import { createApp } from '../src/app';
import { indicators } from '../src/trading/analysis';
import { runBacktest, simulate } from '../src/trading/backtest';
import { executionGuard } from '../src/trading/riskEngine';
import { STRATEGIES, strategyById } from '../src/trading/strategies';
import { startServer } from './helpers';

const H4 = 4 * 3600_000;
const T0 = Date.parse('2026-12-21T12:00:00Z');
const candle = (time: number, open: number, close: number, volume = 100): Candle => ({ time: new Date(time).toISOString(), open, close, high: Math.max(open, close) * 1.002, low: Math.min(open, close) * 0.998, volume });

/** A rising market, a dip below the average, and a last candle that closes above it again: all six conditions of "Trend volgen". */
function rising(end: number): Candle[] {
  const n = 400;
  let p = 100;
  return Array.from({ length: n }, (_, i) => {
    const left = n - 1 - i;
    const step = left === 0 ? 0.03 : left <= 4 ? -0.009 : i % 3 === 0 ? -0.004 : 0.0045;
    const open = p;
    p *= 1 + step;
    return candle(end - (n - i) * H4, open, p, left === 0 ? 160 : 100);
  });
}

function world(opts: { mode?: 'live' | 'demo' } = {}) {
  let now = T0 + 5 * 60_000;
  const base = rising(T0);
  const state = { price: base.at(-1)!.close, offline: false, missing: '', bars: [] as Candle[], delayed: false, volume: 9e6, calls: 0, external: 0 };
  const market: MarketDataProvider = {
    id: 'fake',
    label: 'Testbron',
    configured: true,
    check: async () => ({ state: 'connected', id: 'fake', detail: 'test' }),
    quote: async (s) => market.snapshot!(s),
    snapshot: async (symbol) => {
      state.calls++;
      if (state.offline || state.missing === symbol) throw new MarketDataError('Kraken is niet bereikbaar.');
      const iso = new Date(now).toISOString();
      return { symbol, price: state.price, bid: state.price * 0.9999, ask: state.price * 1.0001, volume24h: state.volume, changePct: 1, currency: 'EUR', asOf: iso, source: 'Testbron', delayed: state.delayed, origin: 'external', fetchedAt: iso };
    },
    candles: async (_symbol, minutes) => (minutes === 240 ? base : minutes === 5 ? state.bars : []),
  };
  const app = createApp({ env: {}, dbPath: ':memory:', now: () => new Date(now), mode: opts.mode ?? 'live', market } as unknown as Parameters<typeof createApp>[0]);
  const bot = app.tradingBot;
  const pending = async () => (await app.docs.approvals.list()).filter((a) => a.status === 'pending');
  const approve = async () => {
    const [a] = await pending();
    return app.registry.approveAndRun(a.id);
  };
  const acc = () => bot.accounts()[0];
  /** Only XBTEUR, and "Trend volgen" switched on through the Approval Center. */
  const ready = async () => {
    await bot.updateAccount(acc().id, { instruments: ['XBTEUR'] });
    await bot.backtest('trend-volgen');
    await bot.setStrategy('trend-volgen', { accountId: acc().id, on: true });
    expect(acc().strategies).toEqual([]);
    expect((await approve()).status).toBe('ok');
  };
  return { app, bot, state, acc, pending, approve, ready, market, move: (min: number) => (now += min * 60_000), now: () => now, close: () => app.close() };
}
const trend = (list: TradeSignal[]) => list.find((s) => s.strategyId === 'trend-volgen')!;

describe('trading bot: the fourteen safety tests', () => {
  let w: ReturnType<typeof world>;
  beforeEach(() => {
    w = world();
    vi.stubGlobal('fetch', vi.fn(async () => (w.state.external++, new Response('{}', { status: 500 }))));
  });
  afterEach(() => {
    // Not one test may reach the internet, so not one can reach a broker.
    expect(w.state.external).toBe(0);
    vi.unstubAllGlobals();
    w.close();
  });

  it('1. read-only: finds the setup, opens nothing', async () => {
    await w.ready();
    await w.bot.updateAccount(w.acc().id, { mode: 'read_only' });
    await w.bot.tick();
    const s = trend(w.bot.signals());
    expect(s.conditions.every((c) => c.met)).toBe(true);
    expect(s.status).toBe('paper_possible');
    expect(w.bot.trades()).toEqual([]);
    expect(w.bot.overview([]).realOrders).toBe(false);
  });

  it('2. paper: opens one virtual trade within the limits, closes it on the stop with all costs', async () => {
    await w.ready();
    await w.bot.tick();
    const [t] = w.bot.trades();
    expect(t).toMatchObject({ status: 'open', instrument: 'XBTEUR', direction: 'long', origin: 'external' });
    const d = trend(w.bot.signals()).decisions[0];
    expect(d.verdict.riskPct).toBeLessThanOrEqual(BOT_LIMIT_DEFAULTS.maxRiskPct + 1e-9);
    expect(d.verdict.costs.fees).toBeGreaterThan(0);
    w.move(5);
    w.state.price = t.stop * 0.999;
    await w.bot.tick();
    const closed = w.bot.trades()[0];
    expect(closed).toMatchObject({ status: 'closed', exitReason: 'stop' });
    // Never better than the gross move: fees, spread and slippage are in it. The loss stays near the 0.25% risk.
    expect(closed.pnl!).toBeLessThan((t.stop - t.entry) * t.quantity);
    expect(-closed.pnl!).toBeLessThan(10_000 * 0.0032);
    expect(trend(w.bot.signals())).toMatchObject({ status: 'done', result: closed.pnl });
    const r = w.bot.report('day');
    expect(r).toMatchObject({ opened: 1, winners: 0, losers: 1 });
    expect(r.costs).toBeGreaterThan(0);
  });

  it('2b. after the Mac slept: the stop counts when stop and target were both hit, and prices from before the start do not', async () => {
    await w.ready();
    await w.bot.tick();
    const [t] = w.bot.trades();
    const start = w.now();
    const bar = (min: number, high: number, low: number): Candle => ({ time: new Date(start + min * 60_000).toISOString(), open: t.entry, high, low, close: t.entry, volume: 1 });
    w.state.bars = [bar(-5, t.entry, t.stop * 0.9)];
    w.move(60);
    await w.bot.tick();
    expect(w.bot.trades()[0].status).toBe('open');
    w.state.bars = [bar(-5, t.entry, t.stop * 0.9), bar(65, t.target * 1.01, t.stop * 0.99)];
    w.move(60);
    await w.bot.tick();
    expect(w.bot.trades()[0]).toMatchObject({ status: 'closed', exitReason: 'stop' });
  });

  it('3. several accounts: money, limits and stops stay apart', async () => {
    await w.ready();
    w.move(1);
    const b = w.bot.createAccount({ name: 'Tweede', startingCapital: 5000, instruments: ['XBTEUR'] });
    await w.bot.updateAccount(b.id, { limits: { maxTradesPerDay: 1 } });
    await w.bot.setStop({ scope: 'account', target: b.id, on: true, reason: 'test' });
    await w.bot.tick();
    expect(w.bot.trades().map((t) => t.accountId)).toEqual([w.acc().id]);
    expect(w.acc().limits.maxTradesPerDay).toBe(3);
    const o = w.bot.overview([]);
    expect(o.accounts.find((a) => a.id === b.id)!.state).toMatchObject({ equity: 5000, open: 0 });
    expect(o.accounts[0].stopped).toBeUndefined();
    expect(trend(w.bot.signals()).decisions.find((d) => d.accountId === b.id)!.reason).toMatch(/gestopt/);
  });

  it('4. price source offline: nothing opens, one message, and it says so', async () => {
    await w.ready();
    w.state.offline = true;
    expect((await w.bot.tick()).ran).toBe(false);
    w.move(5);
    await w.bot.tick();
    expect(w.bot.trades()).toEqual([]);
    expect(w.bot.notices().filter((n) => n.key === 'offline')).toHaveLength(1);
    expect(w.bot.overview([])).toMatchObject({ system: { level: 'attention' }, source: { state: 'error' } });
    w.state.offline = false;
    w.move(5);
    await w.bot.tick();
    expect(w.bot.notices().some((n) => n.key === 'online')).toBe(true);
  });

  it('5. missing or late data: no trade', async () => {
    await w.ready();
    w.state.missing = 'XBTEUR';
    await w.bot.tick();
    expect(w.bot.signals()).toEqual([]);
    w.state.missing = '';
    w.state.delayed = true;
    await w.bot.tick();
    expect(trend(w.bot.signals())).toMatchObject({ status: 'blocked' });
    expect(w.bot.trades()).toEqual([]);
  });

  it('5b. a signal seen hours too late is not traded', async () => {
    await w.ready();
    w.move(180);
    await w.bot.tick();
    expect(trend(w.bot.signals()).decisions[0].reason).toMatch(/te oud/);
    expect(w.bot.trades()).toEqual([]);
  });

  it('6. the Risk Manager has a veto and says why', async () => {
    await w.ready();
    w.state.volume = 1000;
    await w.bot.tick();
    const s = trend(w.bot.signals());
    expect(s.status).toBe('blocked');
    expect(s.agents.find((a) => a.agent_name === 'Risk Manager Agent')!.summary).toMatch(/^Trade geblokkeerd door Risk Manager\. Reden: Liquiditeit/);
    expect(w.bot.trades()).toEqual([]);
  });

  it('7. day limit reached: no new trades, watching goes on', async () => {
    await w.ready();
    const id = w.acc().id;
    w.app.store.putDocument('trading_bot_trades', { id: 'old', accountId: id, signalId: 'x', instrument: 'ETHEUR', strategyId: 'uitbraak', setup: 'Uitbraak', status: 'closed', pnl: -120, fees: 1, spreadCost: 0, slippageCost: 0, quantity: 1, entry: 1, lastPrice: 1, openedAt: new Date(w.now() - 3600_000).toISOString(), closedAt: new Date(w.now() - 60_000).toISOString() });
    await w.bot.tick();
    expect(w.bot.trades().filter((t) => t.status === 'open')).toEqual([]);
    expect(trend(w.bot.signals()).decisions[0].reason).toMatch(/Dagverlies/);
    expect(w.bot.notices().some((n) => /maximaal dagverlies bereikt/.test(n.text))).toBe(true);
  });

  it('8. kill switch: blocks at once, cancels what waits, keeps logging, and only HERVAT ends a stop', async () => {
    await w.ready();
    await w.bot.updateAccount(w.acc().id, { approvalRequired: true });
    await w.bot.tick();
    expect(trend(w.bot.signals()).status).toBe('approval');
    const [ask] = await w.pending();
    expect(ask.preview).toMatch(/Wat is het worst-case scenario\?/);
    const kill = w.app.tradingGuard.setKill({ on: true, reason: 'test' });
    await w.bot.onKill(kill.reason);
    expect(await w.pending()).toEqual([]);
    expect(trend(w.bot.signals()).status).toBe('blocked');
    expect((await w.app.registry.approveAndRun(ask.id).catch(() => ({ status: 'error' }))).status).toBe('error');
    await w.bot.tick();
    expect(w.bot.trades()).toEqual([]);
    expect(w.bot.overview([]).system.level).toBe('stopped');
    expect(w.app.tradingGuard.logs().some((l) => l.kind === 'kill_switch' && /test/.test(l.text))).toBe(true);
    await w.bot.setStop({ scope: 'instrument', target: 'xbt/eur', on: true });
    await expect(w.bot.setStop({ scope: 'instrument', target: 'XBTEUR', on: false })).rejects.toThrow(/HERVAT/);
    await w.bot.setStop({ scope: 'instrument', target: 'XBTEUR', on: false, confirm: 'HERVAT' });
    expect(w.bot.stops()).toEqual([]);
  });

  it('8b. the stop of an open virtual trade keeps working while the kill switch is on', async () => {
    await w.ready();
    await w.bot.tick();
    w.app.tradingGuard.setKill({ on: true });
    w.state.price = w.bot.trades()[0].stop * 0.99;
    w.move(5);
    await w.bot.tick();
    expect(w.bot.trades()[0].status).toBe('closed');
  });

  it('9. night: off means off, except for guarding an open virtual trade', async () => {
    await w.ready();
    await w.bot.due();
    expect(w.state.calls).toBeGreaterThan(0);
    const before = w.state.calls;
    w.bot.setMonitor({ on: true, night: false });
    const night = new Date(w.now());
    night.setHours(24, 30, 0, 0);
    w.move((night.getTime() - w.now()) / 60_000);
    await w.bot.due();
    expect(w.state.calls).toBe(before);
    w.bot.setMonitor({ on: true, night: true });
    await w.bot.due();
    expect(w.state.calls).toBeGreaterThan(before);
    expect(w.bot.overview([]).realOrders).toBe(false);
  });

  it('9b. one summary in the morning, not more', async () => {
    w.bot.setMonitor({ on: true, night: true });
    await w.bot.tick();
    expect(w.bot.notices().filter((n) => n.key === 'ochtend')).toHaveLength(0);
    const morning = new Date(w.now());
    morning.setHours(24 + 8, 0, 0, 0);
    w.move((morning.getTime() - w.now()) / 60_000);
    await w.bot.tick();
    w.move(5);
    await w.bot.tick();
    expect(w.bot.notices().filter((n) => n.key === 'ochtend').map((n) => n.text)).toEqual([expect.stringMatching(/^Vannacht: .*Geen echte orders\.$/)]);
  });

  it('10. two rounds at once are one round, in the fixed order of the team', async () => {
    await w.ready();
    await Promise.all([w.bot.tick(), w.bot.tick(), w.bot.tick()]);
    expect(w.bot.trades()).toHaveLength(1);
    const names = trend(w.bot.signals()).agents.map((a) => a.agent_name.replace(' Agent', ''));
    expect(names).toEqual(['Market Research', 'Technical Analysis', 'Fundamental/Macro', 'News', 'Strategy', 'Backtest', 'Risk Manager', 'Portfolio', 'Compliance', 'Paper Trading', 'Journal']);
  });

  it('11. a wrong analysis: broken prices never pass, and no text promises anything', async () => {
    await w.ready();
    const st = strategyById('trend-volgen')!;
    const real = st.levels;
    st.levels = () => ({ stop: 1e9, target: Number.NaN });
    try {
      await w.bot.tick();
    } finally {
      st.levels = real;
    }
    expect(w.bot.trades()).toEqual([]);
    expect(trend(w.bot.signals()).status).toBe('blocked');
    expect(certaintyPhrases(JSON.stringify([w.bot.signals().map((s) => s.explain), w.bot.strategies()]))).toEqual([]);
  });

  it('looks every minute only while a strategy with small candles practises', async () => {
    await w.bot.setSource(true);
    w.bot.setMonitor({ on: true, night: true });
    const ran = async (min: number) => {
      const before = w.state.calls;
      w.move(min);
      await w.bot.due();
      return w.state.calls > before;
    };
    expect(await ran(0)).toBe(true);
    expect(await ran(1)).toBe(false);
    expect(await ran(4)).toBe(true);
    w.app.store.putDocument('trading_bot_accounts', { ...w.acc(), strategies: ['ict-1m'] });
    expect(await ran(1)).toBe(true);
  });

  it('12. the same signal never opens twice, not even with an old approval', async () => {
    await w.ready();
    await w.bot.updateAccount(w.acc().id, { approvalRequired: true });
    await w.bot.tick();
    const id = trend(w.bot.signals()).id;
    expect((await w.approve()).status).toBe('ok');
    await expect(w.bot.apply({ kind: 'paper_trade', accountId: w.acc().id, signalId: id })).rejects.toThrow(/al afgehandeld/);
    w.move(5);
    await w.bot.tick();
    expect(w.bot.trades()).toHaveLength(1);
  });

  it('12b. an approval that comes too late is checked again and refused', async () => {
    await w.ready();
    await w.bot.updateAccount(w.acc().id, { approvalRequired: true });
    await w.bot.tick();
    w.state.price *= 1.05;
    const r = await w.approve();
    expect(r).toMatchObject({ status: 'error', error: expect.stringMatching(/verschoven/) });
    expect(w.bot.trades()).toEqual([]);
  });

  it('13. an unknown broker or connector is refused', async () => {
    expect(() => w.bot.createAccount({ name: 'X', broker: 'bestaat-niet' })).toThrow(/Onbekende broker/);
    expect(() => w.bot.createAccount({ name: 'X', password: 'geheim' })).toThrow();
    await expect(w.bot.updateAccount(w.acc().id, { mode: 'live' })).rejects.toThrow();
  });

  it('14. over budget: taking more risk needs approval, and the paid analysis still stops at its limit', async () => {
    const id = w.acc().id;
    const r = await w.bot.updateAccount(id, { limits: { maxRiskPct: 1, dailyLossPct: 0.5 } });
    expect(r.account.limits).toMatchObject({ maxRiskPct: 0.25, dailyLossPct: 0.5 });
    expect(r.approvals).toHaveLength(1);
    await w.approve();
    expect(w.acc().limits.maxRiskPct).toBe(1);
    await expect(w.bot.updateAccount(id, { limits: { maxLeverage: 2 } })).rejects.toThrow();
    // The bot itself never asks a model, so it can never cost anything.
    await w.bot.tick();
    expect(w.bot.agents().every((a) => (a.last?.cost ?? 0) === 0)).toBe(true);
  });

  it('a strategy cannot practise without a backtest and your yes', async () => {
    await expect(w.bot.setStrategy('trend-volgen', { accountId: w.acc().id, on: true })).rejects.toThrow(/backtest/);
    await w.bot.tick();
    expect(w.bot.trades()).toEqual([]);
  });
});

describe('practice budget', () => {
  it('can change before the first trade, not after it', async () => {
    const w = world();
    const id = w.bot.accounts()[0].id;
    expect((await w.bot.updateAccount(id, { startingCapital: 2500 })).account.startingCapital).toBe(2500);
    w.app.store.putDocument('trading_bot_trades', { id: 'bt_x', accountId: id, status: 'closed', openedAt: '2026-12-21T12:00:00Z' } as never);
    if (!w.bot.trades(id).length) throw new Error('test stored the trade in the wrong place');
    await expect(w.bot.updateAccount(id, { startingCapital: 9000 })).rejects.toThrow(/al geoefend/);
  });
});

describe('the lock on real orders', () => {
  it('stays shut, even when everything else is in order', () => {
    const order = { signalId: 's', instrument: 'XBTEUR', quantity: 1 };
    expect(executionGuard(order, { approved: order, riskOk: true, killed: false, alreadySent: [] })).toMatchObject({ ok: false });
    expect(executionGuard(order, { approved: { ...order, quantity: 2 }, riskOk: true, killed: false, alreadySent: ['s'] }).reasons).toHaveLength(3);
  });

  it('there is no route for an order, a broker login or live trading', async () => {
    const s = await startServer();
    try {
      for (const p of ['/api/trading/order', '/api/trading/orders', '/api/trading/live', '/api/trading/bot/live', '/api/trading/bot/order', '/api/trading/broker']) expect((await s.call('POST', p, {})).status).toBe(404);
      expect((await s.call('GET', '/api/trading/bot')).json).toMatchObject({ realOrders: false, mode: 'paper', source: { state: 'demo' } });
      expect((await s.call('POST', '/api/trading/bot/tick', {})).json.ran).toBe(true);
      expect((await s.call('GET', '/api/trading/kill')).json.on).toBe(false);
      expect((await s.call('GET', '/api/trading/bot/agents')).json).toHaveLength(15);
    } finally {
      await s.close();
    }
  });
});

describe('backtest', () => {
  const costs = { feePct: 0.4, spreadPct: 0.02, slippagePct: 0.05 };
  it('never looks ahead: later candles do not change earlier trades', () => {
    const all = Array.from({ length: 700 }, (_, i) => candle(i * H4, 100 + 20 * Math.sin(i / 25), 100 + 20 * Math.sin((i + 1) / 25), 100 + (i % 7) * 20));
    for (const s of STRATEGIES) {
      const long = simulate(s, indicators(all), s.params, costs, 200, 700).trades.filter((t) => t.closedAt < all[480].time);
      const short = simulate(s, indicators(all.slice(0, 500)), s.params, costs, 200, 500).trades.filter((t) => t.closedAt < all[480].time);
      expect(short).toEqual(long);
    }
  });
  it('costs only make it worse, and little data is called little data', () => {
    const data = [{ instrument: 'XBTEUR', candles: rising(T0) }];
    const r = runBacktest(STRATEGIES[0], data, costs);
    expect(r.all.returnPct).toBeLessThanOrEqual(r.all.grossReturnPct);
    expect(r.verdict).toBe('te_weinig_data');
    expect(r.walkForward).toHaveLength(4);
    expect(() => runBacktest(STRATEGIES[0], [{ instrument: 'X', candles: data[0].candles.slice(0, 100) }], costs)).toThrow(/Te weinig historie/);
  });
});
