import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BOT_LIMIT_DEFAULTS, type TradingBotOverview } from '@sbos/types';
import { Office, RoadToReal, StartPanel, deskOf } from '../src/trading/office';

const now = Date.parse('2026-12-22T12:00:00Z');
const account = { id: 'a1', name: 'Nasdaq en goud', currency: 'USD', startingCapital: 5000, limits: BOT_LIMIT_DEFAULTS, instruments: ['QQQXUSD', 'PAXGUSD'], strategies: [] as string[], state: { equity: 5000 } };
const overview = (x: object = {}) => ({ system: { level: 'safe', text: '' }, source: { state: 'on' }, monitor: { on: true, night: true, intervalMin: 5, asleep: false }, accounts: [account], positions: [], approvals: 0, ...x }) as unknown as TradingBotOverview;
const last = (status: string, at = now) => ({ status, timestamp: new Date(at).toISOString() }) as never;

afterEach(() => vi.unstubAllGlobals());
function server() {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ method: init?.method ?? 'GET', url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    const body = url.endsWith('/strategies') ? [{ id: 'ict', activeOn: [], pendingOn: [] }, { id: 'uitbraak', activeOn: ['a1'], pendingOn: [] }] : url.endsWith('/agents') || url.endsWith('/trades') ? [] : {};
    return new Response(JSON.stringify(body), { status: 200 });
  }));
  return calls;
}

describe('trading office', () => {
  it('a figure only works when the bot really does', () => {
    expect(deskOf('market', overview(), last('uitgevoerd'), now).status).toBe('working');
    expect(deskOf('market', overview(), last('uitgevoerd', now - 3_600_000), now).status).toBe('idle');
    expect(deskOf('news', overview(), last('geen_data'), now).status).toBe('idle');
    expect(deskOf('market', overview({ monitor: { on: false } }), last('uitgevoerd'), now).status).toBe('idle');
    expect(deskOf('market', overview({ system: { level: 'stopped' } }), last('uitgevoerd'), now).status).toBe('paused');
    expect(deskOf('execution', overview(), last('bezwaar'), now).text).toBe('op slot');
    expect(deskOf('paper', overview(), last('uitgevoerd'), now).text).toBe('mag nog niet oefenen');
  });

  it('asks permission for every strategy that does not practise yet, and switches nothing on itself', async () => {
    const calls = server();
    render(<StartPanel o={overview()} reload={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Testen en aanvragen' }));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/active'))).toBe(true));
    expect(calls.map((c) => `${c.method} ${c.url.replace('/api/trading/bot', '')}`)).toEqual(['PATCH /accounts/a1', 'GET /strategies', 'POST /strategies/ict/backtest', 'POST /strategies/ict/active']);
  });

  it('saves the budget and turns the bot off', async () => {
    const calls = server();
    render(<StartPanel o={overview()} reload={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Oefenbudget/), { target: { value: '750' } });
    fireEvent.click(screen.getByRole('button', { name: 'Budget opslaan' }));
    await waitFor(() => expect(calls[0]?.body).toEqual({ startingCapital: 750 }));
    fireEvent.click(screen.getByRole('button', { name: 'Bot uitzetten' }));
    await waitFor(() => expect(calls[1]?.body).toMatchObject({ on: false }));
  });

  it('shows every desk and no way to switch real money on', async () => {
    server();
    render(<><Office o={overview()} /><RoadToReal version="" /></>);
    expect(await screen.findAllByRole('button')).toHaveLength(15);
    expect(screen.getByText('0 van 30 trades, 0 van 90 dagen.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Risk Manager/ }));
    expect(screen.getByRole('status').textContent).toMatch(/strenge bewaker/);
  });
});
