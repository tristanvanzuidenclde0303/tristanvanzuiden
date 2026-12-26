import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { BOT_LIMIT_DEFAULTS, tradeMetrics, evaluateTrades, type Trade } from '@sbos/types';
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

const guardData = (killOn: boolean) => ({
  policy: { maxPositionPct: 20, maxRiskPct: 1, maxOpenPositions: 5, allowedInstruments: [], requireStop: true },
  kill: killOn ? { on: true, at, reason: 'test' } : { on: false },
  market: { configured: false, id: 'none', label: 'Geen marktdata', check: { state: 'not_configured', id: 'none', detail: 'Geen marktdata verbonden.' } },
  riskAlerts: killOn ? [{ level: 'error', text: 'De kill switch staat aan: alle trading-acties zijn gestopt.' }] : [],
  lossToday: 0,
});

const account0 = { id: 'oefenrekening', name: 'Oefenrekening', broker: 'kraken', kind: 'paper', mode: 'paper', startingCapital: 10_000, currency: 'EUR', feePct: 0.4, slippagePct: 0.05, limits: BOT_LIMIT_DEFAULTS, instruments: ['XBTEUR'], strategies: [], approvalRequired: false, origin: 'user', createdAt: at, updatedAt: at, state: { equity: 10_000, cash: 10_000, exposure: 0, exposurePct: 0, open: 0, tradesToday: 0, day: 0, week: 0, month: 0, dayLossPct: 0, weekLossPct: 0, monthLossPct: 0, drawdownPct: 0, lossStreak: 0, limitsHit: [] } };
const overview = {
  mode: 'paper',
  realOrders: false,
  system: { level: 'safe', label: 'SAFE', text: 'Er gebeurt niets met echt geld.' },
  source: { state: 'off', label: 'Geen koersen', canSwitch: true },
  monitor: { on: false, night: true, intervalMin: 5, asleep: false },
  prices: [],
  now: [],
  signals: [],
  todo: [{ text: 'Gratis koersen aanzetten', why: 'Openbare koersen van Kraken.', do: 'source' }],
  accounts: [account0],
  positions: [],
  stops: [],
  notices: [],
  events: [],
  approvals: 0,
};

function setup(trades: Trade[], analyses: unknown[] = [], killOn = false, view = 'practice') {
  if (view) localStorage.setItem('sbos:trading-tab', view);
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ method, url, body });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/trading/account') return json(account);
      if (url === '/api/trading/guard') return json(guardData(killOn));
      if (url === '/api/trading/kill') return json(method === 'GET' ? guardData(killOn).kill : { on: !!body?.on, at });
      if (url === '/api/trading/bot') return json(overview);
      if (url === '/api/trading/bot/agents') return json([]);
      if (url.startsWith('/api/trading/log') || url === '/api/trading/alerts' || url === '/api/trading/watchlist') return json([]);
      if (url === '/api/trading/report')
        return json({ date: '2026-12-17', mode: 'paper', liveTrading: false, opened: 0, closed: 0, realisedPnl: 0, openPositions: 0, blocked: 0, alertsTriggered: 0, riskAlerts: [], killSwitch: killOn, market: { configured: false, label: 'Geen marktdata' }, assumptions: ['nepgeld'], uncertainties: [], missing: ['Geen marktdata verbonden: open posities zijn niet gewaardeerd.'] });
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

afterEach(() => (vi.unstubAllGlobals(), localStorage.clear()));
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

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
    tab('Analyse');
    const art = await screen.findByRole('article', { name: 'Marktanalyse: AAPL' });
    for (const h of ['Risico’s', 'Aannames', 'Onzekerheden', 'Ontbrekende gegevens']) expect(within(art).getByText(h)).toBeTruthy();
    expect(within(art).getByText(/schreef dit als zekerheid/)).toBeTruthy();
    expect(within(art).getByText('geen advies')).toBeTruthy();
  });

  it('shows the kill switch, the risk policy and "geen marktdata verbonden"', async () => {
    const calls = setup([]);
    expect(await screen.findByRole('heading', { name: 'Kill switch staat uit' })).toBeTruthy();
    tab('Risk Center');
    expect(screen.getByText('Risicobeleid voor zelf oefenen')).toBeTruthy();
    tab('Markt');
    expect(screen.getAllByText(/geen marktdata verbonden/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Alert toevoegen' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'STOP ALLE TRADING' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/trading/kill' && c.method === 'POST' && (c.body as { on: boolean }).on === true)).toBe(true));
  });

  it('switching the kill switch off needs the word HERVAT', async () => {
    const calls = setup([], [], true);
    expect(await screen.findByRole('heading', { name: 'Kill switch staat AAN' })).toBeTruthy();
    const off = screen.getByRole('button', { name: 'Kill switch uitzetten' }) as HTMLButtonElement;
    expect(off.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Typ HERVAT/), { target: { value: 'HERVAT' } });
    expect(off.disabled).toBe(false);
    fireEvent.click(off);
    await waitFor(() => expect(calls.some((c) => c.url === '/api/trading/kill' && c.method === 'POST' && (c.body as { confirm?: string }).confirm === 'HERVAT')).toBe(true));
  });

  it('splits into tabs; the Risk Center has the new limits, a daily report and live trading off', async () => {
    const calls = setup([]);
    await screen.findByRole('heading', { name: 'Kill switch staat uit' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Overzicht', 'Signalen', 'Agents', 'Strategieën', 'Risk Center', 'Markt', 'Zelf oefenen', 'Analyse']);
    tab('Risk Center');
    expect(screen.getByLabelText(/Weekverlieslimiet/)).toBeTruthy();
    expect(screen.getByLabelText(/Maximaal aantal nieuwe trades per dag/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Alleen handelen binnen vaste tijden'));
    fireEvent.change(screen.getByLabelText('Van'), { target: { value: '09:00' } });
    fireEvent.change(screen.getByLabelText('Tot'), { target: { value: '17:30' } });
    fireEvent.change(screen.getByLabelText(/Weekverlieslimiet/), { target: { value: '200' } });
    fireEvent.click(within(screen.getByRole('region', { name: 'Risicobeleid voor zelf oefenen' })).getByRole('button', { name: 'Opslaan' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/trading/policy')).toBe(true));
    expect(calls.find((c) => c.url === '/api/trading/policy')!.body).toMatchObject({ weeklyLossLimit: 200, maxTradesPerDay: null, tradingHours: { start: '09:00', end: '17:30', weekdaysOnly: true } });
    expect(await screen.findByRole('heading', { name: 'Dagrapport zelf oefenen' })).toBeTruthy();
    expect(screen.getByText(/Geen marktdata verbonden: open posities/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Live trading' })).toBeTruthy();
    expect(screen.getByText(/die wordt niet automatisch gemaakt/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /live.*aan|verbind.*broker|order/i })).toBeNull();
  });

  it('the watchlist cannot fetch prices without a market data source', async () => {
    setup([]);
    await screen.findByRole('heading', { name: 'Kill switch staat uit' });
    tab('Markt');
    const btn = (await screen.findByRole('button', { name: 'Koersen ophalen' })) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText(/je ziet hier geen koersen tot je een officiële bron instelt/)).toBeTruthy();
  });

  it('opens on a calm overview: mode on top, at most five blocks, and no way to a real order', async () => {
    const calls = setup([], [], false, '');
    const mode = screen.getByRole('region', { name: 'Handelsmodus' });
    expect(within(mode).getByText('DISABLED')).toBeTruthy();
    expect(await within(mode).findByText('SAFE')).toBeTruthy();
    const panel = screen.getByRole('tabpanel');
    // What is folded away does not count: in sight are these four blocks and the office.
    const blocks = within(panel).getAllByRole('heading', { level: 2 }).filter((h) => !h.closest('details')).map((h) => h.textContent);
    expect(blocks).toEqual(['Jouw tradingbot', 'Wat gebeurt er nu?', 'Route naar echt geld', 'Mogelijke setups']);
    expect(within(panel).getByRole('region', { name: 'Het kantoor' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Gratis koersen aanzetten' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/trading/bot/source')?.body).toEqual({ on: true }));
    expect(screen.queryByRole('button', { name: /koop|verkoop|live|order/i })).toBeNull();
  });

  it('explains every agent simply when asked', async () => {
    setup([], [], false, 'agents');
    fireEvent.click(screen.getByRole('button', { name: 'Leg simpel uit' }));
    expect(screen.getByText(/De strenge bewaker/)).toBeTruthy();
    expect(screen.getByText('op slot')).toBeTruthy();
  });

  it('sends only the limits you changed', async () => {
    const calls = setup([], [], false, 'risk');
    const form = await screen.findByRole('form', { name: 'Instellingen Oefenrekening', hidden: true });
    fireEvent.change(within(form).getByLabelText('Maximaal dagverlies (%)'), { target: { value: '0.5' } });
    fireEvent.submit(form);
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ url: '/api/trading/bot/accounts/oefenrekening', body: { limits: { dailyLossPct: 0.5 }, mode: 'paper', hours: null } });
  });
});
