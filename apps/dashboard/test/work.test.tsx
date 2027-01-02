import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Projects } from '../src/sections/Projects';

const at = '2026-12-17T09:00:00Z';
const entity = (id: string, kind: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, kind, title, content: '', tags: [], status: 'open', priority: 'none', relations: [], meta: {}, source: { origin: 'user' }, createdAt: at, updatedAt: at, ...extra,
});
const project = entity('p1', 'project', 'Webshop', { status: 'active' });
const maken = entity('t1', 'task', 'Offerte maken', { priority: 'high', relations: [{ targetId: 'p1', type: 'part_of' }, { targetId: 't2', type: 'blocks' }] });
const sturen = entity('t2', 'task', 'Offerte sturen', { relations: [{ targetId: 'p1', type: 'part_of' }], meta: { dueDate: '2026-12-18' } });
const review = entity('t3', 'task', 'Weekreview', { meta: { dueDate: '2026-12-18', repeatEvery: 'week' } });
const tasks = [maken, sturen, review];

const proposal = {
  id: 'wp1', request: 'Controle van je planning', origin: 'rules', summary: '1 voorstel uit vaste controles op je eigen data.', createdAt: at, updatedAt: at,
  changes: [{ id: 'c1', op: 'update', status: 'pending', entityId: 't2', title: 'Offerte sturen', fields: { priority: 'high' }, reason: 'De deadline is binnen 2 dagen.' }],
};

function setup() {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  let stored: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, body });
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.startsWith('/api/entities?kind=task')) return json(tasks);
      if (url.startsWith('/api/entities?kind=project')) return json([project]);
      if (url.startsWith('/api/entities')) return json([]);
      if (url.startsWith('/api/work/day')) return json({ date: '2026-12-17', capacityMin: 360, plannedMin: 30, items: [{ task: maken, minutes: 30, reason: 'hoge prioriteit', blockedBy: [] }], blocked: [{ task: sturen, minutes: 30, reason: 'deadline', blockedBy: [{ id: 't1', title: 'Offerte maken' }] }], later: [] });
      if (url.startsWith('/api/work/week')) return json({ weekStart: '2026-12-14', days: Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${14 + i}`, plannedMin: 0, items: i === 4 ? [{ task: review, minutes: 30, reason: 'deadline', blockedBy: [] }, { task: { ...review, id: 't3@2026-12-25' }, minutes: 30, reason: 'komt terug (nog niet aangemaakt)', blockedBy: [], projected: true }] : [] })), unscheduled: [] });
      if (url === '/api/work/tasks/t1/complete') return json({ task: { ...maken, status: 'done' } });
      if (url === '/api/work/proposals/context') return json({ count: 4, sends: 'Titels, soort, status' });
      if (url === '/api/work/proposals' && method === 'POST') return (stored = [proposal]), json(proposal);
      if (url === '/api/work/proposals') return json(stored);
      if (url === '/api/work/proposals/wp1/changes/c1/accept') return json({ ...proposal, changes: [{ ...proposal.changes[0], status: 'accepted' }] });
      return json({});
    }),
  );
  render(<Projects />);
  return calls;
}

describe('Werk & projecten', () => {
  it('today: the plan with reasons, blocked tasks apart, and ticking off goes through the work API', async () => {
    const calls = setup();
    expect(await screen.findByRole('tab', { name: 'Vandaag', selected: true })).toBeInTheDocument();
    expect(await screen.findByText('hoge prioriteit · 30 min')).toBeInTheDocument();
    expect(screen.getByText('wacht op: Offerte maken')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Offerte maken afronden' })[0]);
    await waitFor(() => expect(calls.some((c) => c.url === '/api/work/tasks/t1/complete' && c.method === 'POST')).toBe(true));
  });

  it('tabs work with the arrow keys; the week shows coming occurrences as such', async () => {
    setup();
    const today = await screen.findByRole('tab', { name: 'Vandaag' });
    today.focus();
    fireEvent.keyDown(today, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Week' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Week' })).toHaveFocus();
    expect(await screen.findByText('komt terug')).toBeInTheDocument();
  });

  it('the task editor shows dependencies and saves repeat and planning in meta', async () => {
    const calls = setup();
    fireEvent.click(await screen.findByRole('tab', { name: 'Projecten' }));
    const card = await screen.findByRole('article', { name: 'Webshop' });
    fireEvent.click(within(card).getByRole('button', { name: 'Offerte sturen' }));
    const form = screen.getByRole('form', { name: 'Taak Offerte sturen bewerken' });
    expect(within(form).getByText('Offerte maken')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Herhalen'), { target: { value: 'week' } });
    fireEvent.change(within(form).getByLabelText('Gepland op'), { target: { value: '2026-12-18' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Opslaan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')).toBeTruthy());
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ url: '/api/entities/t2', body: { meta: { dueDate: '2026-12-18', scheduledFor: '2026-12-18', repeatEvery: 'week', repeatInterval: 1 } } });
  });

  it('proposals: says what goes to the model, and nothing changes until you accept a change', async () => {
    const calls = setup();
    fireEvent.click(await screen.findByRole('tab', { name: 'Voorstellen' }));
    expect(await screen.findByText(/Gaat naar het taalmodel: Titels, soort, status \(4 items\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/work/proposals' && c.method === 'POST')).toBe(true));
    expect(calls.some((c) => c.method === 'PATCH' || c.url.includes('/accept'))).toBe(false);

    const accept = await screen.findByRole('button', { name: 'Accepteren: wijzigen Offerte sturen' });
    expect(screen.getByText('prioriteit: hoog')).toBeInTheDocument();
    expect(screen.getByText('Waarom: De deadline is binnen 2 dagen.')).toBeInTheDocument();
    fireEvent.click(accept);
    expect(await screen.findByText('doorgevoerd')).toBeInTheDocument();
    expect(calls.some((c) => c.url === '/api/work/proposals/wp1/changes/c1/accept' && c.method === 'POST')).toBe(true);
  });
});
