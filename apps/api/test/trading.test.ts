import type { ModelProvider } from '@sbos/providers';
import { startServer } from './helpers';

const fixedModel = (text: string): ModelProvider => ({
  id: 'stub',
  demo: false,
  check: async () => ({ state: 'connected', id: 'stub', detail: 'stub' }),
  generate: async () => ({ text, model: 'stub-model', demo: false }),
});

const paper = {
  kind: 'paper',
  instrument: 'aapl',
  direction: 'long',
  strategy: 'Breakout',
  entryPrice: 100,
  quantity: 10,
  stopPrice: 95,
  targetPrice: 115,
  hypothesis: { statement: 'Uitbraak boven 100 houdt stand', assumptions: ['Volume blijft hoog'], invalidation: 'Slot onder 95' },
};

describe('Trading Lab', () => {
  it('opens and closes a paper trade, with risk, reward and result from your own numbers', async () => {
    const s = await startServer();
    try {
      // This test is about something else than the strict default of 0.25% risk.
      await s.call('PATCH', '/api/trading/policy', { maxPositionPct: 20, maxRiskPct: 1, maxOpenPositions: 5, allowedInstruments: [], requireStop: true });
      const created = await s.call('POST', '/api/trading/trades', paper);
      expect(created.status).toBe(200);
      expect(created.json).toMatchObject({ instrument: 'AAPL', status: 'open', origin: 'demo', metrics: { risk: 50, reward: 150, rewardRisk: 3, riskPct: 0.5 } });
      expect(created.json.metrics.missing).toEqual([]);

      const closed = await s.call('POST', `/api/trading/trades/${created.json.id}/close`, { exitPrice: 110, fees: 2 });
      expect(closed.json).toMatchObject({ status: 'closed', exitPrice: 110, metrics: { pnl: 98 } });
      expect(closed.json.metrics.rMultiple).toBeCloseTo(1.96);
      expect((await s.call('POST', `/api/trading/trades/${created.json.id}/close`, { exitPrice: 111 })).status).toBe(409);

      const ev = (await s.call('GET', '/api/trading/evaluation?kind=paper')).json;
      expect(ev).toMatchObject({ closed: 1, wins: 1, totalPnl: 98, equity: 10_098 });
      expect(ev.uncertainties.join(' ')).toMatch(/toeval/);
      expect(ev.uncertainties.join(' ')).toMatch(/slippage/);
      expect(ev.uncertainties.join(' ')).toMatch(/verleden/);
    } finally {
      await s.close();
    }
  });

  it('shows what is missing and warns about risk above your limit', async () => {
    const s = await startServer();
    try {
      await s.call('PATCH', '/api/trading/account', { startingCapital: 1000, currency: 'EUR', maxRiskPct: 1 });
      // A lenient risk policy, so the per-trade warnings can be seen (the policy itself is tested in tradingGuard.test.ts).
      await s.call('PATCH', '/api/trading/policy', { maxPositionPct: 100, maxRiskPct: 100, maxOpenPositions: 10, allowedInstruments: [], requireStop: false });
      const t = (await s.call('POST', '/api/trading/trades', { kind: 'paper', instrument: 'BTC', direction: 'long', entryPrice: 100, quantity: 5 })).json;
      expect(t.metrics.risk).toBeUndefined();
      expect(t.metrics.missing.join(' ')).toMatch(/Geen stop/);
      expect(t.metrics.missing.join(' ')).toMatch(/Geen hypothese/);
      expect(t.metrics.missing.join(' ')).toMatch(/Geen invalidatie/);
      const risky = (await s.call('POST', '/api/trading/trades', { ...paper, stopPrice: 90 })).json;
      expect(risky.metrics.warnings.join(' ')).toMatch(/boven je eigen grens/);
      // A stop on the wrong side is now refused outright by the risk policy.
      const wrongSide = await s.call('POST', '/api/trading/trades', { ...paper, stopPrice: 105 });
      expect(wrongSide.status).toBe(422);
      expect(wrongSide.json.error).toMatch(/verkeerde kant/);
    } finally {
      await s.close();
    }
  });

  it('logs past trades, journal entries and reviews, and evaluates them', async () => {
    const s = await startServer();
    try {
      const past = (await s.call('POST', '/api/trading/trades', { ...paper, kind: 'past', exitPrice: 93, closedAt: '2026-12-01' })).json;
      expect(past).toMatchObject({ kind: 'past', status: 'closed', metrics: { pnl: -70 } });
      const upd = await s.call('PATCH', `/api/trading/trades/${past.id}`, { journal: 'Te vroeg ingestapt', review: { followedPlan: false, lesson: 'Wachten op slot' }, hypothesis: { outcome: 'refuted' } });
      expect(upd.json.journal).toHaveLength(1);
      expect(upd.json.hypothesis).toMatchObject({ outcome: 'refuted', statement: paper.hypothesis.statement });
      const ev = (await s.call('GET', '/api/trading/evaluation?kind=past')).json;
      expect(ev).toMatchObject({ closed: 1, losses: 1, planFollowed: { no: 1 }, hypotheses: { refuted: 1 } });
      expect(ev.missing.join(' ')).toMatch(/geen kosten/);
      // A paper trade cannot be created already closed.
      expect((await s.call('POST', '/api/trading/trades', { ...paper, exitPrice: 120 })).status).toBe(400);
      expect((await s.call('DELETE', `/api/trading/trades/${past.id}`)).status).toBe(200);
      expect((await s.call('GET', '/api/trading/trades')).json).toEqual([]);
    } finally {
      await s.close();
    }
  });

  it('every analysis has risks, assumptions, uncertainties and missing data, and flags certainty', async () => {
    const answer = JSON.stringify({ summary: 'De koers zal zeker stijgen naar 120.', scenarios: [{ name: 'Stijging', description: 'x' }], risks: [], assumptions: ['Rente blijft gelijk'], uncertainties: [], missingData: [], hypotheses: [] });
    const s = await startServer({}, { providers: { model: fixedModel(answer) } });
    try {
      const a = (await s.call('POST', '/api/trading/analyses', { kind: 'market', subject: 'AAPL' })).json;
      expect(a.origin).toBe('model');
      expect(a.risks[0]).toMatch(/noemde geen risico/);
      expect(a.uncertainties[0]).toMatch(/noemde geen onzekerheden/);
      expect(a.assumptions).toEqual(['Rente blijft gelijk']);
      expect(a.missingData.join(' ')).toMatch(/Je gaf geen gegevens/);
      expect(a.missingData.join(' ')).toMatch(/geen live marktdata/);
      expect(a.certaintyWarnings[0]).toMatch(/zal zeker stijgen/);
      expect((await s.call('GET', '/api/trading/analyses')).json).toHaveLength(1);
      expect((await s.call('DELETE', `/api/trading/analyses/${a.id}`)).status).toBe(200);
    } finally {
      await s.close();
    }
  });

  it('keeps an unstructured answer as text and still shows the four lists', async () => {
    const s = await startServer({}, { providers: { model: fixedModel('Gewoon een stuk tekst zonder JSON.') } });
    try {
      const a = (await s.call('POST', '/api/trading/analyses', { kind: 'strategy', subject: 'Breakout', userData: 'slot 101, volume 2x' })).json;
      expect(a).toMatchObject({ unstructured: true, summary: 'Gewoon een stuk tekst zonder JSON.' });
      expect(a.risks).toHaveLength(1);
      expect(a.missingData.join(' ')).not.toMatch(/Je gaf geen gegevens/);
      expect((await s.call('POST', '/api/trading/analyses', { kind: 'evaluation', subject: 'mijn trades' })).status).toBe(400);
    } finally {
      await s.close();
    }
  });

  it('demo analysis is labelled DEMO DATA', async () => {
    const s = await startServer();
    try {
      const a = (await s.call('POST', '/api/trading/analyses', { kind: 'scenario', subject: 'EUR/USD' })).json;
      expect(a.origin).toBe('demo');
      expect(a.summary).toMatch(/DEMO DATA/);
      expect(a.scenarios).toHaveLength(2);
    } finally {
      await s.close();
    }
  });

  it('has no way to place an order, link a broker or move money', async () => {
    const s = await startServer();
    try {
      for (const [method, path] of [
        ['POST', '/api/trading/orders'],
        ['POST', '/api/trading/broker'],
        ['POST', '/api/trading/transfer'],
        ['POST', '/api/trading/auto'],
      ] as const) {
        expect((await s.call(method, path, {})).status).toBe(404);
      }
      const tools = (await s.call('GET', '/api/tools')).json as { name: string }[];
      expect(tools.map((t) => t.name).filter((n) => /order|broker|trade|transfer|payment/i.test(n))).toEqual([]);

      for (const text of ['Koop 10 aandelen Apple', 'Plaats een order voor bitcoin', 'Koppel mijn DEGIRO broker', 'Stort 500 euro op mijn broker', 'Start een tradingbot', 'Automatisch handelen op EUR/USD']) {
        const plan = (await s.call('POST', '/api/command', { text })).json;
        expect(plan.reply, text).toMatch(/nooit: geen echte orders/);
      }
    } finally {
      await s.close();
    }
  });
});
