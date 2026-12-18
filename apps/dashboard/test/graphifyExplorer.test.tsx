import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GraphifyExplorer } from '../src/components/GraphifyExplorer';

const SHA = '5697b9c7971c9ccbe5a5ecf5892757a64eb35ff7';
const connected = {
  configured: true,
  demo: false,
  state: 'connected',
  detail: 'Verbonden met Graphify.',
  index: { repository: 'o/r', commitSha: SHA, indexedAt: '2026-12-17T08:15:16Z', nodes: 43, edges: 47 },
  lastSyncAt: '2026-12-17T09:00:00Z',
  remoteHead: '1111111111111111111111111111111111111111',
  stale: true,
  staleReasons: ['GitHub staat op 1111111, de index op 5697b9c.'],
};

function setup(overview: unknown) {
  const calls: { url: string; body?: { input?: { kind: string; query: string } } }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, body });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url.startsWith('/api/graphify/')) return json(overview);
      if (url === '/api/tools/graphify.lookup') {
        const { kind, query } = body.input;
        const data =
          kind === 'symbol'
            ? { kind, exact: true, symbol: { label: 'createDashboardModel()', path: 'dashboardModel.js', loc: 'L1' }, body: 'export function …', callers: [{ label: 'main.jsx', path: 'main.jsx', loc: 'L1 → L7', relation: 'calls' }], callees: [] }
            : { kind: 'file', path: query, symbols: [], neighbors: [{ path: 'dashboardModel.js', direction: 'out', relations: ['imports_from'] }] };
        return json({ status: 'ok', origin: 'graphify', data: { lookup: kind, query, data, commitSha: SHA, origin: 'graphify' } });
      }
      return json({});
    }),
  );
  render(<GraphifyExplorer />);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('GraphifyExplorer', () => {
  it('shows setup steps and no lookup form when Graphify is not configured', async () => {
    setup({ configured: false, demo: false, state: 'not_configured', detail: 'x', stale: false, staleReasons: [] });
    expect(await screen.findByText('Graphify is niet gekoppeld')).toBeTruthy();
    expect(screen.queryByLabelText('Zoekterm voor de codegraaf')).toBeNull();
    expect(screen.queryByText(/nodes/)).toBeNull();
  });

  it('shows repository, indexed commit, sync time, size and why it is stale', async () => {
    setup(connected);
    expect(await screen.findByText('o/r')).toBeTruthy();
    expect(screen.getByText(SHA.slice(0, 12))).toBeTruthy();
    expect(screen.getByText('43 nodes · 47 verbindingen')).toBeTruthy();
    expect(screen.getByText('Laatst gesynchroniseerd')).toBeTruthy();
    expect(screen.getByText('Verouderd.')).toBeTruthy();
    expect(screen.getByText(/GitHub staat op 1111111/)).toBeTruthy();
  });

  it('when Graphify is down: shows why, keeps the last known index, and says it may be outdated', async () => {
    setup({
      ...connected,
      state: 'error',
      detail: 'Graphify is niet bereikbaar op graphify.example. Staat de dienst aan en klopt GRAPHIFY_URL?',
      staleReasons: ['Graphify is nu niet bereikbaar; je ziet de laatst bekende index.'],
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('niet bereikbaar op graphify.example');
    expect(screen.getByText(SHA.slice(0, 12))).toBeTruthy();
    expect(screen.getByText(/laatst bekende index/)).toBeTruthy();
  });

  it('a failed lookup shows the error instead of an empty result', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
        if (url.startsWith('/api/graphify/')) return json({ ...connected, stale: false, staleReasons: [] });
        return json({ error: 'Graphify (graphify.example) reageerde niet binnen 15 seconden.' }, 502);
      }),
    );
    render(<GraphifyExplorer />);
    fireEvent.change(await screen.findByLabelText('Zoekterm voor de codegraaf'), { target: { value: 'App' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoeken' }));
    expect(await screen.findByText(/reageerde niet binnen 15 seconden/)).toBeTruthy();
  });

  it('refreshes on request', async () => {
    const calls = setup(connected);
    fireEvent.click(await screen.findByRole('button', { name: 'Index opnieuw ophalen bij Graphify' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/graphify/refresh')).toBe(true));
  });

  it('shows callers of a symbol and opens a file from the result', async () => {
    const calls = setup(connected);
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'symbol' } });
    fireEvent.change(screen.getByLabelText('Zoekterm voor de codegraaf'), { target: { value: 'createDashboardModel' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoeken' }));
    expect(await screen.findByText('Callers (1)')).toBeTruthy();
    expect(screen.getByText('commit 5697b9c')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Toon dependencies van dit bestand'));
    await waitFor(() => expect(calls.some((c) => c.body?.input?.kind === 'file')).toBe(true));
    expect(await screen.findByText('dashboardModel.js')).toBeTruthy();
  });
});
