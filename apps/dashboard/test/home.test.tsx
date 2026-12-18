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
  it('counts only your own open items per area, and links each area to its filtered list', async () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Gebieden' });
    const row = (name: string) => within(nav).getByRole('link', { name: new RegExp(`^${name}`) });
    await waitFor(() => expect(row('Inbox')).toHaveTextContent('1'));
    expect(row('Inbox')).toHaveAttribute('href', '#/brain?kind=inbox');
    expect(row('YouTube')).toHaveTextContent('1');
    expect(row('YouTube')).toHaveAttribute('href', '#/brain?tag=youtube');
    expect(row('Trading')).toHaveTextContent('1');
    expect(row('Werk')).toHaveTextContent('0');
    expect(row('Content')).toHaveTextContent('1');
    expect(row('Bestanden')).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: '1000 abonnees' })).toHaveAttribute('href', '#/brain/g1');
  });

  it('shows no numbers it does not have: unknown counts are a dash, not a zero', async () => {
    setup({ entities: 'fail' });
    const nav = screen.getByRole('navigation', { name: 'Gebieden' });
    expect(await within(nav).findByRole('alert')).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /^Inbox/ })).toHaveTextContent('–');
  });

  it('names Anthropic, GitHub, Graphify and video with their real state, and points to Settings', async () => {
    setup();
    const systems = screen.getByRole('heading', { name: 'Verbindingen' }).closest('section')!;
    expect(within(systems).getByText('Anthropic')).toBeInTheDocument();
    expect(within(systems).getAllByText('niet geconfigureerd')).toHaveLength(2);
    expect(within(systems).getByText('verbonden')).toBeInTheDocument();
    expect(within(systems).getByText('Graphify is niet bereikbaar.')).toBeInTheDocument();
    expect(within(systems).getByRole('button', { name: 'Instellen in Settings' })).toBeInTheDocument();
    // a failing connector needs attention
    expect(await screen.findByRole('heading', { name: 'Aandacht nodig' })).toBeInTheDocument();
  });

  it('the brain is "Klaar" when nothing waits, and asks for attention when an approval is open', async () => {
    const ok = providers.map((p) => ({ ...p, state: p.state === 'error' ? 'connected' : p.state }));
    setup({}, { providerList: ok });
    expect(await screen.findByRole('heading', { name: 'Klaar' })).toBeInTheDocument();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    setup({ approvals: [{ id: 'a1', summary: 'Pull request openen', risk: 'high', status: 'pending' }] }, { providerList: ok });
    expect(await screen.findByRole('heading', { name: 'Aandacht nodig' })).toBeInTheDocument();
    expect(screen.getByText('1 verzoek wacht op je goedkeuring.')).toBeInTheDocument();
    expect(screen.getByText('Pull request openen')).toBeInTheDocument();
  });

  it('shows "Bezig" while a command is being planned', async () => {
    let finish: (v: unknown) => void = () => {};
    setup({ plan: new Promise((r) => (finish = r)) }, { providerList: [] });
    fireEvent.change(screen.getByLabelText('Opdracht'), { target: { value: 'Wat moet ik vandaag doen?' } });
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

  it('an example fills the command bar; "Nieuwe opdracht" empties it and puts the cursor back', async () => {
    setup();
    const field = screen.getByLabelText('Opdracht');
    fireEvent.click(screen.getByRole('button', { name: 'Maak mijn planning voor vandaag' }));
    expect(field).toHaveValue('Maak mijn planning voor vandaag');
    expect(field).toHaveFocus();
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
