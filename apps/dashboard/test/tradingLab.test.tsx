import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { tradeMetrics, evaluateTrades, type Trade } from '@sbos/types';
import { TradingLab } from '../src/sections/TradingLab';

const at = '2026-12-17T09:00:00Z';
const trade = (extra: Partial<Trade> = {}): Trade => ({
  id: 'trd_1',
  kind: 'paper',
  instrument: 'AAPL',
  direction: 'long',
  strategy: 'Breakout',
  entryPrice: 100,
  quantity: 10,
  stopPrice: 95,
  targetPrice: 115,
  openedAt: at,
  status: 'open',
  hypothesis: { statement: 'Uitbraak houdt', assumptions: ['Volume hoog'], invalidation: 'Slot onder 95', outcome: 'open' },
  journal: [],
  origin: 'user',
  createdAt: at,
  updatedAt: at,
  ...extra,
});
const account = { startingCapital: 10_000, currency: 'EUR', maxRiskPct: 1, updatedAt: at, isDefault: false };

function setup(trades: Trade[], analyses: unknown[] = []) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ method, url, body });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/trading/account') return json(account);
      if (url === '/api/trading/trades' && method === 'GET') return json(trades.map((t) => ({ ...t, metrics: tradeMetrics(t, account) })));
      if (url === '/api/trading/trades' && method === 'POST') return json({ ...trade(), metrics: tradeMetrics(trade(), account) });
      if (url.startsWith('/api/trading/evaluation')) return json(evaluateTrades(trades, 'all', account));
      if (url === '/api/trading/analyses' && method === 'GET') return json(analyses);
      if (url.endsWith('/close')) return json({ ...trades[0], status: 'closed', exitPrice: 110, metrics: tradeMetrics({ ...trades[0], status: 'closed', exitPrice: 110 }) });
      return json({});
    }),
  );
  render(<TradingLab health={undefined} mode="live" status={{} as never} navigate={vi.fn()} />);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('Trading Lab', () => {
  it('always shows what it never does', async () => {
    setup([]);
    const rules = screen.getByRole('region', { name: 'Wat Trading Lab is en niet is' });
    expect(within(rules).getByText(/Plaatst nooit een echte order/)).toBeTruthy();
    expect(within(rules).getByText(/Verplaatst nooit geld/)).toBeTruthy();
    expect(within(rules).getByText(/nooit een zekerheid/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /koop|verkoop|order plaatsen|broker/i })).toBeNull();
    expect(await screen.findByText('Geen open paper trades.')).toBeTruthy();
  });

  it('shows risk and missing data before a paper trade is saved', async () => {
    const calls = setup([]);
    await screen.findByText('Geen open paper trades.');
    fireEvent.change(screen.getByLabelText('Instrument'), { target: { value: 'aapl' } });
    fireEvent.change(screen.getByLabelText('Instapkoers'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Aantal'), { target: { value: '10' } });
    expect(await screen.findByText('Vooraf berekend')).toBeTruthy();
    expect(screen.getByText(/Geen stop: het risico van deze trade is onbekend/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Stop/), { target: { value: '80' } });
    expect(await screen.findByText(/boven je eigen grens van 1%/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Paper trade openen' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/trading/trades')).toBe(true));
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ kind: 'paper', instrument: 'aapl', entryPrice: 100, quantity: 10, stopPrice: 80 });
  });

  it('closes a paper trade at a price you type', async () => {
    const calls = setup([trade()]);
    expect(await screen.findByText('Uitbraak houdt')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Slotkoers'), { target: { value: '110' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/trading/trades/trd_1/close')).toBe(true));
    expect(calls.find((c) => c.url.endsWith('/close'))!.body).toEqual({ exitPrice: 110 });
  });

  it('shows the four lists and a certainty warning on an analysis', async () => {
    setup([], [
      {
        id: 'tra_1',
        kind: 'market',
        subject: 'AAPL',
        summary: 'De koers zal zeker stijgen.',
        scenarios: [{ name: 'Basis', description: 'zijwaarts', conditions: [], signals: [] }],
        risks: ['Nieuws'],
        assumptions: ['Rente gelijk'],
        uncertainties: ['Markt onvoorspelbaar'],
        missingData: ['Geen live marktdata'],
        hypotheses: [],
        certaintyWarnings: ['zal zeker stijgen'],
        origin: 'model',
        model: 'claude',
        createdAt: at,
      },
    ]);
    const art = await screen.findByRole('article', { name: 'Marktanalyse: AAPL' });
    for (const h of ['Risico’s', 'Aannames', 'Onzekerheden', 'Ontbrekende gegevens']) expect(within(art).getByText(h)).toBeTruthy();
    expect(within(art).getByText(/schreef dit als zekerheid/)).toBeTruthy();
    expect(within(art).getByText('geen advies')).toBeTruthy();
  });
});
