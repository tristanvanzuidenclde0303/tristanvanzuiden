import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BILLING_ANTHROPIC, COST_DEFAULTS, COST_UNKNOWN, type Connector, type CostPlan, type UsageOverview } from '@sbos/types';
import { api } from '../src/api';
import { Costs } from '../src/company/Costs';
import { Wizard } from '../src/connectors/Wizard';
import { CostLayer } from '../src/costs/CostLayer';

const plan = (over: Partial<CostPlan> = {}): CostPlan => ({
  action: 'Weekrapport YouTube', agents: ['analytics'], agentNames: ['Analytics Agent'], connectors: ['Claude'], tokens: [1300, 16_000], images: 0, audioSec: 0, videoSec: 0, lines: [{ label: 'Rapport schrijven', low: 0.01, high: 0.06 }],
  low: 0.01, high: 0.06, taskLimit: 5, dayLeft: 20, weekLeft: 75, monthLeft: 200, eurPerUsd: 1, mode: 'budget', overLimit: false, warnings: [], ...over,
});
/** Answers with the costs first, and with a result once there is a yes. */
function server(cost: CostPlan, error = 'Dit kost ongeveer €0,01 tot €0,06. Geef eerst je akkoord.') {
  const seen: Record<string, string>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const h = init.headers as Record<string, string>;
    seen.push(h);
    if (h['x-cost-mode'] === 'free' && !h['x-cost-ok']) return Response.json({ error, cost: { ...cost, mode: 'free', high: 0.004, low: 0.001, overLimit: false, cheaper: undefined } }, { status: 428 });
    return h['x-cost-ok'] ? Response.json({ id: 'r1' }) : Response.json({ error, cost }, { status: 428 });
  }));
  return seen;
}
afterEach(() => (vi.restoreAllMocks(), vi.unstubAllGlobals()));

describe('costs before an action', () => {
  it('shows every field, and only a click on yes sends the action with that amount', async () => {
    const seen = server(plan());
    render(<CostLayer />);
    const done = api.ytMakeWeekly();
    const box = await screen.findByRole('dialog', { name: 'Wat gaat dit kosten?' });
    for (const t of ['Weekrapport YouTube', 'Analytics Agent', 'Claude', '1.300 tot 16.000', 'Afbeeldingen', 'Audiolengte', 'Videolengte', 'Maximale kosten', 'Huidig taakbudget', 'Resterend dagbudget', 'Resterend maandbudget', '€0,01 tot €0,06']) expect(box).toHaveTextContent(t);
    expect(seen).toHaveLength(1);
    fireEvent.click(within(box).getByRole('button', { name: 'Akkoord, starten' }));
    await expect(done).resolves.toEqual({ id: 'r1' });
    expect(seen[1]).toMatchObject({ 'x-cost-ok': '0.06', 'x-cost-mode': 'budget' });
    expect(seen[1]).not.toHaveProperty('x-cost-once');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('does nothing when you cancel or press Escape', async () => {
    const seen = server(plan());
    render(<CostLayer />);
    const done = api.ytMakeWeekly();
    const refused = expect(done).rejects.toThrow('Niet gestart. Er is niets uitgegeven.');
    await screen.findByRole('dialog');
    fireEvent.keyDown(window, { key: 'Escape' });
    await refused;
    expect(seen).toHaveLength(1);
  });

  it('warns above the limit per task with the three choices, and shows the cheaper costs before starting', async () => {
    const seen = server(plan({ overLimit: true, high: 9, cheaper: { mode: 'free', low: 0.001, high: 0.004 } }));
    render(<CostLayer />);
    const done = api.ytMakeWeekly();
    expect(await screen.findByText(/de maximale schatting ligt boven de taaklimiet\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Akkoord, starten' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Eenmalig goedkeuren' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opdracht annuleren' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Goedkopere modus gebruiken/ }));
    expect(await screen.findByText('Gratis modus')).toBeInTheDocument();
    expect(screen.getAllByText(/< €0,01/).length).toBeGreaterThan(0); // never shown as free
    fireEvent.click(screen.getByRole('button', { name: 'Akkoord, starten' }));
    await done;
    expect(seen[2]).toMatchObject({ 'x-cost-ok': '0.004', 'x-cost-mode': 'free' });
  });

  it('cannot be approved when the price is unknown', async () => {
    server(plan({ unknown: COST_UNKNOWN }), COST_UNKNOWN);
    render(<CostLayer />);
    void api.ytMakeWeekly().catch(() => undefined);
    expect(await screen.findByText(COST_UNKNOWN)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Akkoord|Eenmalig/ })).toBeNull();
  });

  it('shows €0,00 for something free', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
    render(<CostLayer />);
    void api.testConnector('ffmpeg');
    expect(await screen.findByText('Verwachte kosten: €0,00')).toBeInTheDocument();
  });

  it('never starts paid work when no screen can ask you', async () => {
    const seen = server(plan());
    await expect(api.ytMakeWeekly()).rejects.toThrow(/Niet gestart/);
    expect(seen).toHaveLength(1);
  });
});

const zero = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
const usage = { today: zero, week: zero, month: zero, dailyLevel: 0, weeklyLevel: 0, monthlyLevel: 0, eurPerUsd: 0.5, searchesToday: 0, byAgent: [], byModel: [], priceNote: '', overBudget: false, settings: { ...(COST_DEFAULTS as object), dailyBudgetUsd: 3, maxCostPerJobUsd: 1, paused: false } } as unknown as UsageOverview;
const model = { id: 'model', name: 'Claude', role: 'Teksten', status: 'connected', detail: 'ok', paid: 'paid', cost: 'Per tekst', limits: '', agents: [], skills: [], missing: [], enabled: true, canSwitch: false, canTest: true, steps: [], version: 'x', priceModel: 'Per token', scopes: [], settings: [{ name: 'ANTHROPIC_API_KEY', filled: true }], fallback: 'Haiku', canTry: true, billing: { provider: 'Anthropic', url: 'https://platform.claude.com/settings/billing', note: BILLING_ANTHROPIC } } as Connector;

describe('Costs page', () => {
  it('shows limits in euros, sends only what you changed, explains who bills, and lists the log', async () => {
    vi.spyOn(api, 'usage').mockResolvedValue(usage);
    vi.spyOn(api, 'agents').mockResolvedValue([]);
    vi.spyOn(api, 'costRecords').mockResolvedValue([]);
    vi.spyOn(api, 'connectors').mockResolvedValue([model]);
    vi.spyOn(api, 'costLog').mockResolvedValue([{ id: 'a', at: '2026-12-22T10:00:00Z', action: 'Weekrapport', agents: [], connectors: ['Claude'], images: 0, audioSec: 0, videoSec: 0, lowUsd: 0.1, highUsd: 0.4, status: 'paused', reason: 'Dagbudget op', approval: 'Akkoord tot €0,20', fallbacks: ['Terugval: het goedkoopste model'], models: ['claude-haiku-5-5'], inputTokens: 1, outputTokens: 1, actualUsd: 0.2 }]);
    const save = vi.spyOn(api, 'updateCosts').mockResolvedValue(COST_DEFAULTS as never);
    render(<Costs {...({ mode: 'live', status: { data: undefined } } as unknown as Parameters<typeof Costs>[0])} />);
    const day = await screen.findByLabelText(/Per dag/);
    expect(day).toHaveValue('1,50');
    expect(await screen.findByText(BILLING_ANTHROPIC)).toBeInTheDocument();
    expect(await screen.findByText('Dagbudget op')).toBeInTheDocument();
    expect(screen.getByText('Terugval: het goedkoopste model')).toBeInTheDocument();
    fireEvent.change(day, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][0]).toEqual({ dailyBudgetUsd: 4, mode: 'budget', allowDeepModel: true });
  });
});

describe('connector steps', () => {
  it('walks through ten steps without ever asking for a key', async () => {
    vi.spyOn(api, 'connectorSecrets').mockResolvedValue({ ok: true, points: [{ label: '.env zit niet in Git', ok: true }] });
    const close = vi.fn();
    const { container } = render(<Wizard connector={model} onChanged={() => undefined} onClose={close} />);
    for (let i = 1; i <= 10; i++) {
      expect(screen.getByRole('heading')).toHaveTextContent(`Stap ${i} van 10`);
      expect(container.querySelector('input')).toBeNull();
      if (i === 6) expect(await screen.findByText('.env zit niet in Git')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: i === 10 ? 'Klaar' : 'Volgende' }));
    }
    expect(close).toHaveBeenCalled();
  });
});
