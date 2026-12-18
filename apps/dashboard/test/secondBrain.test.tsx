import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { SecondBrain } from '../src/sections/SecondBrain';

const at = '2026-12-17T09:00:00Z';
const base = { tags: [], status: 'active', priority: 'none', content: '', source: { origin: 'user' }, createdAt: at, updatedAt: at };
const project = { ...base, id: 'p1', kind: 'project', title: 'Website', relations: [], meta: {} };
const contact = { ...base, id: 'c1', kind: 'contact', title: 'Sam', meta: { email: 'sam@example.com', organization: 'Studio' }, relations: [{ targetId: 'p1', type: 'part_of' }] };
const task = { ...base, id: 't1', kind: 'task', title: 'Teksten schrijven', meta: {}, relations: [{ targetId: 'p1', type: 'part_of' }] };

function setup() {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url.startsWith('/api/entities/p1/files')) return json([{ id: 'f1', entityId: 'p1', name: 'brief.pdf', mime: 'application/pdf', size: 2048, sha256: 'x', createdAt: at }]);
      if (url.startsWith('/api/entities/p1/history')) return json([]);
      if (url === '/api/entities/p1' && method === 'GET')
        return json({ entity: project, related: [contact, task], incoming: [{ sourceId: 'c1', targetId: 'p1', type: 'part_of' }, { sourceId: 't1', targetId: 'p1', type: 'part_of' }] });
      if (url.startsWith('/api/entities/c1') && method === 'PATCH') return json({ ...contact, relations: [] });
      if (url.startsWith('/api/entities/c1/files')) return json([]);
      if (url.startsWith('/api/entities/c1/history')) return json([]);
      if (url === '/api/entities/c1') return json({ entity: contact, related: [project], incoming: [] });
      if (url.startsWith('/api/entities')) return json([project, contact, task]);
      if (url.startsWith('/api/brain/briefing')) return json({ summary: 'ok' });
      if (url.startsWith('/api/brain/graph')) return json({ nodes: [], edges: [] });
      return json([]);
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('links from the home page', () => {
  it('#/brain?tag=youtube opens Second Brain filtered on that tag', async () => {
    const calls = setup();
    window.location.hash = '#/brain?tag=youtube';
    render(<SecondBrain />);
    expect(within(await screen.findByRole('search')).getByLabelText('Tag')).toHaveValue('youtube');
    await waitFor(() => expect(calls.some((c) => c.url.startsWith('/api/entities') && c.url.includes('tag=youtube'))).toBe(true));
  });

  it('#/brain?kind=inbox selects the type, and the filter follows later links', async () => {
    setup();
    window.location.hash = '#/brain?kind=inbox';
    render(<SecondBrain />);
    const filters = await screen.findByRole('search');
    expect(within(filters).getByLabelText('Type')).toHaveValue('inbox');
    act(() => {
      window.location.hash = '#/brain?kind=source';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => expect(within(filters).getByLabelText('Type')).toHaveValue('source'));
  });
});

describe('Second Brain detail', () => {
  it('shows incoming relations in Dutch, unlinks from the other side, and lists files', async () => {
    const calls = setup();
    render(<SecondBrain />);
    fireEvent.click(await screen.findByRole('button', { name: /Website/ }));
    const list = (await screen.findByText('Bestanden')).closest('section')!;
    expect(await within(list).findByText('brief.pdf')).toBeInTheDocument();
    expect(within(list).getByText(/2\.0 kB/)).toBeInTheDocument();
    expect(screen.getAllByText('bevat')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Ontkoppelen van Sam' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ url: '/api/entities/c1', body: { relations: [] } }));
  });

  it('shows type-specific fields with labels and opens linked items', async () => {
    setup();
    render(<SecondBrain />);
    fireEvent.click(await screen.findByRole('button', { name: /Website/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Contact: Sam' }));
    expect(await screen.findByText('E-mail')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'sam@example.com' })).toHaveAttribute('href', 'mailto:sam@example.com');
    expect(screen.getByText('Organisatie')).toBeInTheDocument();
  });

  it('offers the fields of the chosen type when creating', async () => {
    setup();
    render(<SecondBrain />);
    fireEvent.change(await screen.findByLabelText('Type', { selector: 'form select' }), { target: { value: 'routine' } });
    expect(screen.getByLabelText('Hoe vaak')).toBeInTheDocument();
    expect(screen.getByLabelText('Tijd')).toHaveAttribute('type', 'time');
  });
});
