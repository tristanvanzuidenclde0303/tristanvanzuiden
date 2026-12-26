import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CommandCenter } from '../src/sections/CommandCenter';

const at = '2026-12-17T09:00:00Z';
const project = { id: 'p1', kind: 'project', title: 'Website', content: '', tags: [], status: 'active', priority: 'none', relations: [], meta: {}, source: { origin: 'user' }, createdAt: at, updatedAt: at };
const plan = {
  id: 'run_1',
  text: 'Welke ideeën horen bij dit project?',
  status: 'planned',
  intent: { key: 'related_ideas', label: 'Ideeën die hierbij horen', explanation: 'Zoekt ideeën die gekoppeld zijn.' },
  skill: { name: 'idea-organizer', version: '1.1.0', description: 'Ordent ideeën.' },
  context: { id: 'p1', kind: 'project', title: 'Website', how: 'selected' },
  expected: 'Een lijst ideeën met reden.',
  assumptions: [],
  approval: { required: false, reason: 'Geen goedkeuring nodig: alleen lezen of een concept in je eigen opslag.' },
  steps: [{ id: 's1', label: 'Ideeën zoeken bij "Website"', tool: 'brain.related_ideas', input: {}, policy: 'auto', risk: 'low', external: false, requires: [], status: 'pending' }],
  source: 'command_bar',
  createdAt: at,
  updatedAt: at,
};
const done = {
  ...plan,
  status: 'completed',
  updatedAt: '2026-12-17T09:00:01Z',
  steps: [{ ...plan.steps[0], status: 'done', origin: 'memory' }],
  result: { summary: '1 idee hoort bij "Website".', origin: 'memory', links: [{ label: 'Open "Website"', section: 'brain', id: 'p1' }], data: { ideas: [{ id: 'i1', kind: 'idea', title: 'Donker thema', reasons: ['direct gekoppeld'] }] } },
};

function setup(blocked = false) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  let polls = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/command/plan') return json(blocked ? { ...plan, status: 'blocked', blocked: 'Het taalmodel is niet geconfigureerd.', steps: [{ ...plan.steps[0], requires: ['model'], external: true, sends: 'De tekst gaat naar het taalmodel.' }] } : plan);
      if (url === '/api/command/runs/run_1/start') return json({ ...plan, status: 'running', steps: [{ ...plan.steps[0], status: 'running' }] });
      if (url === '/api/command/runs/run_1') return json(++polls > 1 ? done : { ...plan, status: 'running' });
      if (url.startsWith('/api/command/runs')) return json([]);
      if (url.startsWith('/api/entities')) return json([project]);
      if (url.startsWith('/api/brain/graph')) return json({ nodes: [], edges: [], total: 0 });
      if (url.startsWith('/api/brain/briefing')) return json({ date: '2026-12-17', focus: [], dueSoon: [], inboxCount: 0, stale: [], pendingApprovals: 0, summary: '' });
      if (url.startsWith('/api/brain/next-action')) return json({ entity: null, reason: 'Niets.' });
      return json([]);
    }),
  );
  const navigate = vi.fn();
  render(<CommandCenter health={undefined} mode="live" status={{ data: { mode: 'live', providers: [] }, loading: false, reload: () => {}, stale: false } as never} navigate={navigate} />);
  return { calls, navigate };
}

afterEach(() => vi.unstubAllGlobals());

describe('Command Center', () => {
  it('shows the plan first: intent, skill, tools, expected result and approval', async () => {
    const { calls } = setup();
    await screen.findByRole('option', { name: 'Project: Website' });
    fireEvent.change(screen.getByLabelText('Over een item'), { target: { value: 'p1' } });
    fireEvent.change(screen.getByLabelText('Opdracht voor je digitale team'), { target: { value: 'Welke ideeën horen bij dit project?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Plan maken' }));
    expect(await screen.findByRole('heading', { name: 'Ideeën die hierbij horen' })).toBeInTheDocument();
    expect(calls.find((c) => c.url === '/api/command/plan')?.body).toEqual({ text: 'Welke ideeën horen bij dit project?', contextId: 'p1' });
    expect(screen.getByText('idea-organizer')).toBeInTheDocument();
    expect(screen.getByText('brain.related_ideas')).toBeInTheDocument();
    expect(screen.getByText('Een lijst ideeën met reden.')).toBeInTheDocument();
    expect(screen.getByText(/Geen goedkeuring nodig/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Uitvoeren' })).toHaveFocus();
    expect(calls.some((c) => c.url.endsWith('/start'))).toBe(false);
  });

  it('runs after "Uitvoeren", follows progress and shows the result with its source', async () => {
    const { navigate } = setup();
    fireEvent.change(await screen.findByLabelText('Opdracht voor je digitale team'), { target: { value: 'Welke ideeën horen bij Website?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Plan maken' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Uitvoeren' }));
    expect(await screen.findByText('1 idee hoort bij "Website".', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText('klaar', { selector: '.ui-chip' })).toBeInTheDocument();
    expect(screen.getByText('lokaal geheugen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Idee: Donker thema' }));
    expect(navigate).toHaveBeenCalledWith('brain', 'i1');
  });

  it('explains why a command cannot run, and offers no run button', async () => {
    setup(true);
    fireEvent.change(await screen.findByLabelText('Opdracht voor je digitale team'), { target: { value: 'Maak een plan voor sync' } });
    fireEvent.click(screen.getByRole('button', { name: 'Plan maken' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Het taalmodel is niet geconfigureerd.');
    expect(screen.queryByRole('button', { name: 'Uitvoeren' })).toBeNull();
    expect(screen.getByText(/Gaat naar buiten: De tekst gaat naar het taalmodel/)).toBeInTheDocument();
  });
});
