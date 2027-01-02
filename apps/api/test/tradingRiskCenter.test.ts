import { NoMarketData, type MarketDataProvider } from '@sbos/providers';
import { LIVE_TRADING_CONDITIONS, backtestPolicy, liveTradingChecklist, insideTradingHours, RISK_DEFAULTS, type Trade } from '@sbos/types';
import { startServer } from './helpers';

const paper = { kind: 'paper', instrument: 'AAPL', direction: 'long', entryPrice: 100, quantity: 10, stopPrice: 95, hypothesis: { statement: 'x' } };
const base = { maxPositionPct: 50, maxRiskPct: 5, maxOpenPositions: 10, allowedInstruments: [], requireStop: true };

const fixedMarket = (price: number): MarketDataProvider => ({
  id: 'fixed',
  label: 'Testbron',
  configured: true,
  check: async () => ({ state: 'connected', id: 'fixed', detail: 'test' }),
  quote: async (symbol) => ({ symbol: symbol.toUpperCase(), price, asOf: '2026-12-16', source: 'Testbron', delayed: true, origin: 'external', fetchedAt: '2026-12-17T09:00:00.000Z' }),
});

describe('Risk Center: new limits', () => {
  it('blocks after the weekly loss limit and the max trades per day', async () => {
    const s = await startServer();
    try {
      await s.call('PATCH', '/api/trading/policy', { ...base, maxTradesPerDay: 2, weeklyLossLimit: 30 });
      const first = (await s.call('POST', '/api/trading/trades', paper)).json;
      await s.call('POST', `/api/trading/trades/${first.id}/close`, { exitPrice: 96 }); // loss 40 > 30
      const blocked = await s.call('POST', '/api/trading/trades', paper);
      expect(blocked.status).toBe(422);
      expect(blocked.json.error).toMatch(/weekverlieslimiet/);

      await s.call('PATCH', '/api/trading/policy', { ...base, maxTradesPerDay: 1 });
      const again = await s.call('POST', '/api/trading/trades', paper);
      expect(again.json.error).toMatch(/al 1 paper trade geopend; je maximum is 1 per dag/);
      const g = (await s.call('GET', '/api/trading/guard')).json;
      expect(g).toMatchObject({ tradesToday: 1, lossThisWeek: 40, liveTrading: false });
    } finally {
      await s.close();
    }
  });

  it('blocks outside your trading hours and rejects a window that starts and ends at the same time', async () => {
    const s = await startServer();
    try {
      expect((await s.call('PATCH', '/api/trading/policy', { ...base, tradingHours: { start: '10:00', end: '10:00', weekdaysOnly: false } })).status).toBe(400);
      await s.call('PATCH', '/api/trading/policy', { ...base, tradingHours: { start: '00:00', end: '00:01', weekdaysOnly: false } });
      const res = await s.call('POST', '/api/trading/trades', paper);
      expect(res.status).toBe(422);
      expect(res.json.error).toMatch(/Buiten je handelstijden \(00:00–00:01\)/);
      // Clearing the window allows trading again.
      await s.call('PATCH', '/api/trading/policy', { ...base, tradingHours: null });
      expect((await s.call('POST', '/api/trading/trades', paper)).status).toBe(200);
    } finally {
      await s.close();
    }
  });

  it('knows weekdays-only and overnight windows', () => {
    const thu10 = new Date(2026, 11, 17, 10, 0);
    const sat10 = new Date(2026, 11, 19, 10, 0);
    expect(insideTradingHours(thu10, { start: '09:00', end: '17:30', weekdaysOnly: true })).toBe(true);
    expect(insideTradingHours(sat10, { start: '09:00', end: '17:30', weekdaysOnly: true })).toBe(false);
    expect(insideTradingHours(new Date(2026, 11, 17, 23, 30), { start: '22:00', end: '02:00', weekdaysOnly: false })).toBe(true);
    expect(insideTradingHours(new Date(2026, 11, 17, 12, 0), { start: '22:00', end: '02:00', weekdaysOnly: false })).toBe(false);
    expect(insideTradingHours(thu10, undefined)).toBe(true);
  });
});

describe('watchlist and daily report', () => {
  it('follows instruments, fetches quotes only from the official source, and says when there is none', async () => {
    const s = await startServer({}, { market: fixedMarket(210) });
    try {
      await s.call('POST', '/api/trading/watchlist', { symbol: 'aapl', note: 'na cijfers' });
      expect((await s.call('POST', '/api/trading/watchlist', { symbol: 'AAPL' })).status).toBe(409);
      expect((await s.call('POST', '/api/trading/watchlist', { symbol: '<script>' })).status).toBe(400);
      const q = (await s.call('POST', '/api/trading/watchlist/quotes', {})).json;
      expect(q).toMatchObject({ configured: true, source: 'Testbron', items: [{ symbol: 'AAPL', quote: { price: 210, source: 'Testbron', asOf: '2026-12-16' } }] });
    } finally {
      await s.close();
    }
    const none = await startServer({}, { mode: 'live', market: new NoMarketData() });
    try {
      await none.call('POST', '/api/trading/watchlist', { symbol: 'BTC' });
      expect((await none.call('POST', '/api/trading/watchlist/quotes', {})).json).toMatchObject({ configured: false, items: [{ symbol: 'BTC', error: 'Geen marktdata verbonden.' }] });
      const report = (await none.call('GET', '/api/trading/report')).json;
      expect(report).toMatchObject({ mode: 'paper', liveTrading: false, opened: 0, closed: 0, realisedPnl: 0, market: { configured: false } });
      expect(report.missing.join(' ')).toMatch(/Geen marktdata verbonden/);
      expect(report.assumptions.join(' ')).toMatch(/nepgeld/);
    } finally {
      await none.close();
    }
  });

  it('reports today on paper: opened, closed, result and blocks', async () => {
    const s = await startServer();
    try {
      // This test is about something else than the strict default of 0.25% risk.
      await s.call('PATCH', '/api/trading/policy', { maxPositionPct: 20, maxRiskPct: 1, maxOpenPositions: 5, allowedInstruments: [], requireStop: true });
      const t = (await s.call('POST', '/api/trading/trades', paper)).json;
      await s.call('POST', `/api/trading/trades/${t.id}/close`, { exitPrice: 103 });
      await s.call('POST', '/api/trading/trades', { ...paper, stopPrice: undefined });
      const r = (await s.call('GET', '/api/trading/report')).json;
      expect(r).toMatchObject({ opened: 1, closed: 1, realisedPnl: 30, openPositions: 0, blocked: 1, killSwitch: false });
    } finally {
      await s.close();
    }
  });
});

describe('backtest on your own trades', () => {
  const at = (d: string) => `${d}T10:00:00.000Z`;
  const trade = (id: string, day: string, exit: number, extra: Partial<Trade> = {}): Trade => ({
    id,
    kind: 'past',
    instrument: 'AAPL',
    direction: 'long',
    strategy: 'Breakout',
    entryPrice: 100,
    quantity: 10,
    stopPrice: 95,
    openedAt: at(day),
    status: 'closed',
    exitPrice: exit,
    closedAt: at(day),
    hypothesis: { statement: 'x', assumptions: [], invalidation: '', outcome: 'open' },
    journal: [],
    origin: 'user',
    createdAt: at(day),
    updatedAt: at(day),
    ...extra,
  });

  it('replays your trades under your current policy, without predicting anything', () => {
    const trades = [trade('a', '2026-12-01', 90), trade('b', '2026-12-01', 110), trade('c', '2026-12-02', 120, { stopPrice: undefined }), trade('d', '2026-12-03', 105, { strategy: 'Anders' })];
    const r = backtestPolicy(trades, { ...RISK_DEFAULTS, maxRiskPct: 5, dailyLossLimit: 50 }, 10_000, { strategy: 'breakout' });
    expect(r.actual).toEqual({ count: 3, pnl: -100 + 100 + 200 });
    // a: loss 100 hits the daily limit, so b on the same day is refused; c has no stop.
    expect(r.trades.map((t) => [t.id, t.blocks])).toEqual([
      ['a', []],
      ['b', ['dagverlieslimiet bereikt']],
      ['c', ['geen stop']],
    ]);
    expect(r.underPolicy).toEqual({ count: 1, pnl: -100, blocked: 2 });
    expect(r.missing.join(' ')).toMatch(/Geen historische marktdata/);
  });

  it('is available through the API, and live trading has a list of conditions but no adapter', async () => {
    const s = await startServer();
    try {
      await s.call('POST', '/api/trading/trades', { ...paper, kind: 'past', exitPrice: 104, closedAt: '2026-12-10', openedAt: '2026-12-10' });
      const r = (await s.call('GET', '/api/trading/backtest?kind=past')).json;
      expect(r.actual.count).toBe(1);
      expect((await s.call('GET', '/api/trading/backtest?from=bad')).status).toBe(400);
      expect(LIVE_TRADING_CONDITIONS.length).toBeGreaterThanOrEqual(5);
      expect((await s.call('POST', '/api/trading/orders', { instrument: 'AAPL' })).status).toBe(404);
    } finally {
      await s.close();
    }
  });
});

describe('live trading checklist', () => {
  const policy = { dailyLossLimit: 50, weeklyLossLimit: 150, maxPositionPct: 10, requireStop: true, tradingHours: { start: '09:00', end: '17:30', weekdaysOnly: true } };
  const now = new Date('2026-12-21T12:00:00Z');
  const paper = (n: number, firstDaysAgo: number) =>
    Array.from({ length: n }, (_, i) => ({ kind: 'paper' as const, status: 'closed' as const, openedAt: new Date(now.getTime() - (firstDaysAgo - i * 0.1) * 86_400_000).toISOString() }));

  it('only marks what is really true, and live trading is never on', () => {
    const list = liveTradingChecklist({ marketState: 'not_configured', trades: [], policy: undefined, kill: { on: false }, now });
    const byLabel = Object.fromEntries(list.map((c) => [c.label, c.met]));
    expect(byLabel['Alleen-lezen werkt']).toBe(false);
    expect(byLabel['Paper trading getest']).toBe(false);
    expect(byLabel['Limieten actief']).toBe(false);
    expect(byLabel['Kill switch werkt']).toBe(false);
    expect(byLabel['Live trading expliciet aangezet']).toBe(false);
    expect(list).toHaveLength(7);
  });

  it('needs enough paper trades over enough time, and all limits', () => {
    const ok = liveTradingChecklist({ marketState: 'connected', trades: paper(30, 100), policy, kill: { on: false, at: '2026-12-01T00:00:00Z' }, now });
    const met = (label: string) => ok.find((c) => c.label === label)!.met;
    expect(met('Alleen-lezen werkt')).toBe(true);
    expect(met('Paper trading getest')).toBe(true);
    expect(met('Limieten actief')).toBe(true);
    // still off: no broker to test the kill switch against, and no switch for live trading
    expect(met('Kill switch werkt')).toBe(false);
    expect(met('Live trading expliciet aangezet')).toBe(false);

    const tooFew = liveTradingChecklist({ marketState: 'connected', trades: paper(10, 100), policy, now });
    expect(tooFew.find((c) => c.label === 'Paper trading getest')!.met).toBe(false);
    const tooShort = liveTradingChecklist({ marketState: 'connected', trades: paper(40, 20), policy, now });
    expect(tooShort.find((c) => c.label === 'Paper trading getest')!.met).toBe(false);
    const noWeekly = liveTradingChecklist({ marketState: 'connected', trades: [], policy: { ...policy, weeklyLossLimit: undefined }, now });
    expect(noWeekly.find((c) => c.label === 'Limieten actief')!.met).toBe(false);
  });
});
