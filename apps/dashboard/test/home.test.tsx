import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { CommandCenter } from '../src/sections/CommandCenter';
import { buildAreas } from '../src/home/areas';

const at = '2026-12-17T09:00:00Z';
const entity = (id: string, kind: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind,
  title,
  content: '',
  tags: [],
  status: 'open',
  priority: 'none',
  relations: [],
  meta: {},
  source: { origin: 'user' },
  createdAt: at,
  updatedAt: at,
  ...extra,
});

const items = [
  entity('i1', 'inbox', 'Losse gedachte'),
  entity('i2', 'inbox', 'Al verwerkt', { status: 'done' }),
  entity('t1', 'task', 'Thumbnail maken', { tags: ['youtube'] }),
  entity('n1', 'note', 'Strategie', { tags: ['trading'] }),
  entity('g1', 'goal', '1000 abonnees'),
  entity('s1', 'source', 'Rapport.pdf'),
];

const providers = [
  { provider: 'model', state: 'not_configured', id: 'none', detail: 'Geen taalmodel ingesteld (MODEL_PROVIDER).', checkedAt: at },
  { provider: 'github', state: 'connected', id: 'rest', detail: 'Verbonden met eigenaar/repo.', checkedAt: at },
  { provider: 'graphify', state: 'error', id: 'mcp', detail: 'Graphify is niet bereikbaar.', checkedAt: at },
  { provider: 'video', state: 'not_configured', id: 'none', detail: 'Geen videoprovider ingesteld.', checkedAt: at },
];

interface Options {
  approvals?: unknown[];
  plan?: Promise<unknown>;
  entities?: unknown[] | 'fail';
}

function setup({ approvals = [], plan, entities = items }: Options = {}, props: { offline?: boolean; providerList?: unknown[] } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/command/plan') return json(await plan);
      if (url.startsWith('/api/entities')) return entities === 'fail' ? new Response(JSON.stringify({ error: 'kapot' }), { status: 500 }) : json(entities);
      if (url.startsWith('/api/approvals')) return json(approvals);
      if (url.startsWith('/api/brain/briefing')) return json({ date: '2026-12-17', focus: [items[2]], dueSoon: [], inboxCount: 1, stale: [], pendingApprovals: approvals.length, summary: '' });
      if (url.startsWith('/api/content/drafts')) return json([{ id: 'd1', status: 'draft' }, { id: 'd2', status: 'published' }]);
      if (url.startsWith('/api/video/projects')) return json([]);
      return json([]);
    }),
  );
  const navigate = vi.fn();
  const status = { data: { mode: 'live', providers: props.providerList ?? providers }, loading: false, reload: () => {}, stale: false };
  render(<CommandCenter health={undefined} mode="live" status={status as never} navigate={navigate} offline={props.offline} />);
  return { navigate };
}

afterEach(() => vi.unstubAllGlobals());

describe('home page', () => {
  const openArea = (label: string) => {
    fireEvent.click(within(screen.getByRole('list', { name: 'Hersengebieden' })).getByRole('button', { name: label }));
    return screen.getByRole('region', { name: label });
  };

  it('counts only your own open items per area, and links each area to its filtered list', async () => {
    setup();
    const trading = openArea('Trading');
    await waitFor(() => expect(trading.querySelector('.region-panel__next')).toHaveTextContent('1 open in Trading Lab'));
    expect(within(trading).getByRole('link', { name: 'Open Trading Lab' })).toHaveAttribute('href', '#/trading');
    const top = openArea('YouTube en Content');
    expect(top.querySelector('.region-panel__next')).toHaveTextContent('1 open in YouTube Studio');
    expect(within(top).getByRole('link', { name: /^Content Studio/ })).toHaveTextContent('1');
    expect(within(openArea('Werk en Projecten')).getByRole('link', { name: /^Werk/ })).toHaveTextContent('0');
    const files = openArea('Files, Knowledge en Memory');
    expect(within(files).getByRole('link', { name: /^Files/ })).toHaveAttribute('href', '#/brain?kind=source');
    expect(within(files).getByRole('link', { name: /^Files/ })).toHaveTextContent('1');
    expect(within(openArea('Automations en Goals')).getByRole('link', { name: /^Goals/ })).toHaveTextContent('1');
  });

  it('shows no numbers it does not have: unknown counts are a dash, not a zero', async () => {
    setup({ entities: 'fail' });
    // wait until the failed load is in, then look
    await waitFor(() => expect(screen.getByRole('heading', { name: /Klaar|Aandacht nodig/ })).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 50));
    expect(within(openArea('Werk en Projecten')).getByRole('link', { name: /^Werk/ })).toHaveTextContent('–');
  });

  it('a failing connection (Anthropic, GitHub, Graphify, video) asks for attention and points to Settings', async () => {
    const { navigate } = setup();
    const zone = screen.getByRole('region', { name: 'Wat vraagt vandaag aandacht?' });
    fireEvent.click(await within(zone).findByRole('button', { name: 'Graphify geeft een fout' }));
    expect(navigate).toHaveBeenCalledWith('settings');
    expect(await screen.findByRole('heading', { name: 'Aandacht nodig' })).toBeInTheDocument();
    // connections that are only not set up yet are no reason for alarm on the homepage
    expect(within(zone).queryByText(/Anthropic/)).toBeNull();
  });

  it('the brain is "Klaar" when nothing waits, and asks for attention when an approval is open', async () => {
    const ok = providers.map((p) => ({ ...p, state: p.state === 'error' ? 'connected' : p.state }));
    setup({}, { providerList: ok });
    expect(await screen.findByRole('heading', { name: 'Klaar' })).toBeInTheDocument();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    const { navigate } = setup({ approvals: [{ id: 'a1', summary: 'Pull request openen', risk: 'high', status: 'pending' }] }, { providerList: ok });
    expect(await screen.findByRole('heading', { name: 'Aandacht nodig' })).toBeInTheDocument();
    expect(screen.getByText('1 verzoek wacht op je goedkeuring.')).toBeInTheDocument();
    const team = screen.getByRole('region', { name: 'Je digitale team' });
    await waitFor(() => expect(within(team).getByRole('button', { name: /Goedkeuringen nodig/ })).toHaveTextContent('1'));
    fireEvent.click(within(screen.getByRole('region', { name: 'Wat vraagt vandaag aandacht?' })).getByRole('button', { name: '1 verzoek wacht op je goedkeuring' }));
    expect(navigate).toHaveBeenCalledWith('approvals');
  });

  it('shows "Bezig" while a command is being planned', async () => {
    let finish: (v: unknown) => void = () => {};
    setup({ plan: new Promise((r) => (finish = r)) }, { providerList: [] });
    fireEvent.change(screen.getByLabelText('Opdracht voor je digitale team'), { target: { value: 'Wat moet ik vandaag doen?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Plan maken' }));
    expect(await screen.findByRole('heading', { name: 'Bezig' })).toBeInTheDocument();
    expect(screen.getByText('Plan maken…')).toBeInTheDocument();
    finish({ id: 'r1', text: 'x', status: 'blocked', blocked: 'Niet beschikbaar.', steps: [], assumptions: [], approval: { required: false, reason: '' }, intent: { key: 'k', label: 'Iets', explanation: '' }, skill: { name: 's', version: '1', description: '' }, expected: '', source: 'command_bar', createdAt: at, updatedAt: at });
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Bezig' })).toBeNull());
  });

  it('is "Offline" when the API cannot be reached', async () => {
    setup({}, { offline: true });
    expect(await screen.findByRole('heading', { name: 'Offline' })).toBeInTheDocument();
  });

  it('the command bar suggests examples; "Nieuwe opdracht" empties it and puts the cursor back', async () => {
    setup();
    const field = screen.getByLabelText('Opdracht voor je digitale team');
    expect(field).toHaveAttribute('placeholder', 'Wat wil je dat je digitale team doet?');
    const examples = document.getElementById(field.getAttribute('list')!)!;
    expect([...examples.querySelectorAll('option')].map((o) => o.value)).toContain('Maak mijn planning voor vandaag');
    fireEvent.change(field, { target: { value: 'Maak mijn planning voor vandaag' } });
    fireEvent.click(screen.getByRole('button', { name: 'Nieuwe opdracht' }));
    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
  });
});

describe('buildAreas', () => {
  it('has the eleven areas in order and leaves counts undefined until data is there', () => {
    const areas = buildAreas({});
    expect(areas.map((a) => a.label)).toEqual(['Inbox', 'Vandaag', 'Volgende acties', 'Werk', 'Projecten', 'Content', 'Video', 'YouTube', 'Social Media', 'Trading', 'Bestanden']);
    expect(areas.every((a) => a.count === undefined)).toBe(true);
  });
});
