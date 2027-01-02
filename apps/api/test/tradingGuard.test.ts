import { AlphaVantageMarketData, KrakenMarketData, NoMarketData, createMarketData, type MarketDataProvider } from '@sbos/providers';
import { startServer } from './helpers';

const paper = { kind: 'paper', instrument: 'AAPL', direction: 'long', entryPrice: 100, quantity: 10, stopPrice: 95, hypothesis: { statement: 'x' } };

const fixedMarket = (price: number): MarketDataProvider => ({
  id: 'fixed',
  label: 'Testbron',
  configured: true,
  check: async () => ({ state: 'connected', id: 'fixed', detail: 'test' }),
  quote: async (symbol) => ({ symbol: symbol.toUpperCase(), price, asOf: '2026-12-16', source: 'Testbron (laatste handelsdag)', delayed: true, origin: 'external', fetchedAt: '2026-12-17T09:00:00.000Z' }),
});

describe('Trading Lab safety (phase 4)', () => {
  it('refuses paper trades that break the risk policy and logs the block', async () => {
    const s = await startServer();
    try {
      const g = (await s.call('GET', '/api/trading/guard')).json;
      expect(g.policy).toMatchObject({ maxPositionPct: 20, maxRiskPct: 0.25, maxOpenPositions: 5, requireStop: true });
      expect(g.kill.on).toBe(false);

      // 10 000 capital: a position of 3 000 is 30%, above 20%.
      const big = await s.call('POST', '/api/trading/trades', { ...paper, quantity: 30, stopPrice: 99 });
      expect(big.status).toBe(422);
      expect(big.json.error).toMatch(/30,0% van je kapitaal/);
      // No stop while the policy asks for one.
      const noStop = await s.call('POST', '/api/trading/trades', { ...paper, stopPrice: undefined });
      expect(noStop.status).toBe(422);
      expect(noStop.json.error).toMatch(/Geen stop/);

      await s.call('PATCH', '/api/trading/policy', { maxPositionPct: 50, maxPositionAmount: 2000, maxRiskPct: 1, dailyLossLimit: 40, maxOpenPositions: 1, allowedInstruments: ['aapl'], requireStop: true });
      expect((await s.call('POST', '/api/trading/trades', { ...paper, instrument: 'TSLA' })).status).toBe(422);
      expect((await s.call('POST', '/api/trading/trades', { ...paper, quantity: 21, stopPrice: 99 })).json.error).toMatch(/boven je maximum van 2\.000,00/);
      const ok = await s.call('POST', '/api/trading/trades', paper);
      expect(ok.status).toBe(200);
      const second = await s.call('POST', '/api/trading/trades', paper);
      expect(second.json.error).toMatch(/al 1 open paper positie/);
      // Close at a loss of 50: the daily loss limit of 40 is reached.
      await s.call('POST', `/api/trading/trades/${ok.json.id}/close`, { exitPrice: 95 });
      const afterLoss = await s.call('POST', '/api/trading/trades', paper);
      expect(afterLoss.json.error).toMatch(/dagverlieslimiet/);
      expect((await s.call('GET', '/api/trading/guard')).json.riskAlerts.map((a: { text: string }) => a.text).join(' ')).toMatch(/Dagverlieslimiet bereikt/);

      // Past trades are only a log: the policy does not apply to them.
      expect((await s.call('POST', '/api/trading/trades', { ...paper, instrument: 'TSLA', kind: 'past', exitPrice: 90, closedAt: '2026-12-01' })).status).toBe(200);

      const log = (await s.call('GET', '/api/trading/log')).json as { kind: string; text: string; sources?: string[] }[];
      expect(log.filter((e) => e.kind === 'blocked').length).toBeGreaterThanOrEqual(5);
      expect(log.some((e) => e.kind === 'order_intent' && /Geen echte order/.test(e.text))).toBe(true);
      expect(log.some((e) => e.kind === 'policy')).toBe(true);
      expect(log.find((e) => e.kind === 'blocked')?.sources).toContain('risicobeleid');

      // A dry run tells you the same before you try.
      const check = (await s.call('POST', '/api/trading/risk-check', { instrument: 'AAPL', direction: 'long', entryPrice: 100, quantity: 10, stopPrice: 98 })).json;
      expect(check.ok).toBe(false);
      expect(check.riskPct).toBeCloseTo(0.2);
    } finally {
      await s.close();
    }
  });

  it('the kill switch stops every trading action until you confirm', async () => {
    const s = await startServer();
    try {
      // This test is about something else than the strict default of 0.25% risk.
      await s.call('PATCH', '/api/trading/policy', { maxPositionPct: 20, maxRiskPct: 1, maxOpenPositions: 5, allowedInstruments: [], requireStop: true });
      const open = (await s.call('POST', '/api/trading/trades', paper)).json;
      expect((await s.call('POST', '/api/trading/kill', { on: true, reason: 'test' })).json).toMatchObject({ on: true, reason: 'test' });
      expect((await s.call('POST', '/api/trading/trades', paper)).status).toBe(423);
      expect((await s.call('POST', `/api/trading/trades/${open.id}/close`, { exitPrice: 101 })).status).toBe(423);
      expect((await s.call('POST', '/api/trading/analyses', { kind: 'market', subject: 'AAPL' })).status).toBe(423);
      // The journal stays open: writing notes is not trading.
      expect((await s.call('PATCH', `/api/trading/trades/${open.id}`, { journal: 'pauze' })).status).toBe(200);
      // Off only with the confirmation word.
      expect((await s.call('POST', '/api/trading/kill', { on: false })).status).toBe(400);
      expect((await s.call('POST', '/api/trading/kill', { on: false, confirm: 'ja' })).status).toBe(400);
      expect((await s.call('POST', '/api/trading/kill', { on: false, confirm: 'HERVAT' })).json.on).toBe(false);
      expect((await s.call('POST', '/api/trading/trades', paper)).status).toBe(200);
      const log = (await s.call('GET', '/api/trading/log')).json as { kind: string }[];
      expect(log.filter((e) => e.kind === 'kill_switch')).toHaveLength(2);
    } finally {
      await s.close();
    }
  });

  it('without market data: no quotes, no price alerts, and the screen says so', async () => {
    const s = await startServer({}, { mode: 'live', market: new NoMarketData() });
    try {
      const g = (await s.call('GET', '/api/trading/guard')).json;
      expect(g.market.configured).toBe(false);
      expect(g.market.check.detail).toMatch(/Geen marktdata verbonden/);
      expect((await s.call('GET', '/api/trading/quote?symbol=AAPL')).status).toBe(409);
      expect((await s.call('POST', '/api/trading/alerts', { instrument: 'AAPL', kind: 'price_above', price: 200 })).json.error).toMatch(/Geen marktdata verbonden/);
      const tools = (await s.call('GET', '/api/tool-registry')).json as { id: string; status: string; tools: string[] }[];
      const trading = (Array.isArray(tools) ? tools : (tools as unknown as { connectors: typeof tools }).connectors).find((c) => c.id === 'trading');
      expect(trading?.status).toBe('not_connected');
    } finally {
      await s.close();
    }
  });

  it('price alerts trigger from an official source, with source and time', async () => {
    const s = await startServer({}, { market: fixedMarket(210) });
    try {
      const q = (await s.call('GET', '/api/trading/quote?symbol=aapl')).json;
      expect(q).toMatchObject({ symbol: 'AAPL', price: 210, source: 'Testbron (laatste handelsdag)', asOf: '2026-12-16' });
      const above = (await s.call('POST', '/api/trading/alerts', { instrument: 'aapl', kind: 'price_above', price: 200 })).json;
      const below = (await s.call('POST', '/api/trading/alerts', { instrument: 'AAPL', kind: 'price_below', price: 150 })).json;
      const r = (await s.call('POST', '/api/trading/alerts/check')).json;
      expect(r.checked).toBe(1);
      expect(r.triggered.map((a: { id: string }) => a.id)).toEqual([above.id]);
      const list = (await s.call('GET', '/api/trading/alerts')).json as { id: string; status: string; triggeredBy?: { source: string } }[];
      expect(list.find((a) => a.id === above.id)).toMatchObject({ status: 'triggered', triggeredBy: { source: 'Testbron (laatste handelsdag)' } });
      expect(list.find((a) => a.id === below.id)?.status).toBe('active');
      expect((await s.call('POST', `/api/trading/alerts/${above.id}/dismiss`)).json.status).toBe('dismissed');
      expect((await s.call('DELETE', `/api/trading/alerts/${below.id}`)).json.deleted).toBe(true);
      const log = (await s.call('GET', '/api/trading/log')).json as { kind: string; sources?: string[] }[];
      expect(log.find((e) => e.kind === 'alert')?.sources).toEqual(['Testbron (laatste handelsdag)']);
    } finally {
      await s.close();
    }
  });
});

describe('market data providers (read-only)', () => {
  const res = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

  it('picks a source only when you chose one', () => {
    expect(createMarketData({}, 'live').configured).toBe(false);
    expect(createMarketData({ MARKET_DATA_PROVIDER: 'alphavantage' }, 'live').configured).toBe(false); // no key
    expect(createMarketData({ MARKET_DATA_PROVIDER: 'alphavantage', MARKET_DATA_API_KEY: 'k' }, 'live').id).toBe('alphavantage');
    expect(createMarketData({ MARKET_DATA_PROVIDER: 'kraken' }, 'live').id).toBe('kraken');
    expect(createMarketData({}, 'demo').label).toBe('DEMO DATA');
    expect(() => createMarketData({ MARKET_DATA_PROVIDER: 'broker' }, 'live')).toThrow(/Unknown MARKET_DATA_PROVIDER/);
  });

  it('reads an Alpha Vantage quote with the trading day, and reports limits', async () => {
    const urls: string[] = [];
    const av = new AlphaVantageMarketData('k', {
      fetchImpl: (async (u: string) => (urls.push(u), res({ 'Global Quote': { '01. symbol': 'IBM', '05. price': '276.5800', '07. latest trading day': '2026-12-18' } }))) as unknown as typeof fetch,
    });
    expect(await av.quote('IBM')).toMatchObject({ symbol: 'IBM', price: 276.58, asOf: '2026-12-18', delayed: true, origin: 'external' });
    expect(urls[0]).toMatch(/function=GLOBAL_QUOTE&symbol=IBM/);
    const limited = new AlphaVantageMarketData('k', { fetchImpl: (async () => res({ Note: 'limit' })) as unknown as typeof fetch });
    await expect(limited.quote('IBM')).rejects.toThrow(/maximum aan aanvragen/);
  });

  it('reads a Kraken ticker price', async () => {
    const k = new KrakenMarketData({ fetchImpl: (async () => res({ error: [], result: { XXBTZEUR: { c: ['42118.8', '0.1'] } } })) as unknown as typeof fetch });
    expect(await k.quote('xbt-eur')).toMatchObject({ symbol: 'XBTEUR', price: 42118.8, currency: 'EUR', source: 'Kraken (laatste transactie)' });
    const bad = new KrakenMarketData({ fetchImpl: (async () => res({ error: ['EQuery:Unknown asset pair'] })) as unknown as typeof fetch });
    await expect(bad.quote('NOPE')).rejects.toThrow(/kent het paar/);
  });
});
