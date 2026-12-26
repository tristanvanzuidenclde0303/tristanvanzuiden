import { McpGraphifyClient, MockGraphifyClient, parseEnvelope, toCallers, toFile, toFiles, toFind, toImpact, toIndexInfo, toSymbol, toTests } from '../src';
import { AMBIGUOUS, CALLERS, FILE_NEIGHBORS, FIND, GRAPH_STATS, IMPACT, NODE, RANK_FILES, TESTS_FOR } from './fixtures/graphify';

const env = (o: unknown) => parseEnvelope(JSON.stringify(o));
const SHA = '5697b9c7971c9ccbe5a5ecf5892757a64eb35ff7';

describe('Graphify answers (real shapes)', () => {
  it('reads the index state from graph_stats', () => {
    expect(toIndexInfo('o/r', env(GRAPH_STATS))).toEqual({ repository: 'o/r', commitSha: SHA, indexedAt: '2026-12-17T08:15:16.571870Z', nodes: 43, edges: 47, communities: 10 });
  });

  it('reads files, symbols, callers, dependencies and tests', () => {
    expect(toFiles(env(RANK_FILES))).toEqual({ kind: 'files', files: [{ path: 'main.jsx', score: 1.78, nodes: 6, symbols: ['App()', 'model'] }, { path: 'package.json', score: 1.6, nodes: 7, symbols: ['type'] }] });
    expect(toFind(env(FIND))).toMatchObject({ kind: 'find', total: 27, matches: [{ label: 'App()', path: 'main.jsx', loc: 'L9', signature: 'function App(){' }] });
    const symbol = toSymbol(env(NODE));
    expect(symbol).toMatchObject({ kind: 'symbol', exact: true, symbol: { label: 'createDashboardModel()', path: 'dashboardModel.js' }, callees: [] });
    expect(symbol.kind === 'symbol' && symbol.callers.map((c) => [c.path, c.loc])).toEqual([
      ['main.jsx', 'L1 → L7'],
      ['repositoryHealth.test.js', 'L1 → L2'],
    ]);
    expect(toCallers(env(CALLERS), 'x')).toMatchObject({ kind: 'callers', symbol: 'createDashboardModel()', total: 2 });
    expect(toFile(env(FILE_NEIGHBORS), 'main.jsx')).toMatchObject({ kind: 'file', path: 'main.jsx', neighbors: [{ path: 'dashboardModel.js', direction: 'out', relations: ['imports_from', 'calls'] }] });
    expect(toTests(env(TESTS_FOR), 'x')).toMatchObject({ kind: 'tests', tests: [], weak: [{ path: 'repositoryHealth.test.js' }] });
  });

  it('reads impact with tests and untested hotspots', () => {
    expect(toImpact(env(IMPACT), 'createDashboardModel')).toEqual({
      affected: [{ path: 'dashboardModel.js', symbol: 'createDashboardModel()', reason: 'het doel zelf' }],
      tests: ['repositoryHealth.test.js'],
      untested: ['dashboardModel.js'],
    });
  });
});

describe('McpGraphifyClient lookups', () => {
  const client = (answer: unknown, seen: unknown[] = []) =>
    new McpGraphifyClient({
      url: 'https://g',
      token: 'tok',
      repository: 'o/r',
      fetchImpl: (async (_u: string, init: RequestInit) => {
        const msg = JSON.parse(String(init.body));
        if (msg.method === 'tools/call') seen.push(msg.params);
        const body = msg.method === 'tools/call' ? { result: { content: [{ type: 'text', text: JSON.stringify(answer) }] } } : { result: {} };
        return new Response(JSON.stringify(body), { status: 200, headers: { 'mcp-session-id': 's' } });
      }) as unknown as typeof fetch,
    });

  it('calls the right tool for the repository and keeps commit and index time', async () => {
    const seen: unknown[] = [];
    const r = await client(CALLERS, seen).lookup('callers', 'createDashboardModel');
    expect(seen).toEqual([{ name: 'graphify_callers', arguments: { repository_id: 'o/r', symbol: 'createDashboardModel', limit: 50 } }]);
    expect(r).toMatchObject({ lookup: 'callers', origin: 'graphify', commitSha: SHA, indexedAt: '2026-12-17T08:15:16.571870Z' });
  });

  it('turns an ambiguous name into a readable error with the candidates', async () => {
    await expect(client(AMBIGUOUS).lookup('symbol', 'run')).rejects.toThrow(/a_run \(a\.ts\), b_run \(b\.ts\)/);
  });

  it('impact uses the real answer, not raw text', async () => {
    const r = await client(IMPACT).impact('createDashboardModel');
    expect(r).toMatchObject({ origin: 'graphify', tests: ['repositoryHealth.test.js'], untested: ['dashboardModel.js'] });
    expect(r.affected[0].reason).toBe('het doel zelf');
  });

  it('reports a tool error with its message', async () => {
    const c = new McpGraphifyClient({
      url: 'https://g',
      token: 'tok',
      repository: 'o/r',
      fetchImpl: (async (_u: string, init: RequestInit) => {
        const msg = JSON.parse(String(init.body));
        const body = msg.method === 'tools/call' ? { result: { isError: true, content: [{ type: 'text', text: 'repository not found' }] } } : { result: {} };
        return new Response(JSON.stringify(body), { status: 200 });
      }) as unknown as typeof fetch,
    });
    await expect(c.overview()).rejects.toThrow('Graphify: repository not found');
  });
});

describe('demo graph', () => {
  it('labels every answer as demo', async () => {
    const g = new MockGraphifyClient();
    const r = await g.lookup('symbol', 'saveNote');
    expect(r.origin).toBe('demo');
    expect(r.note).toContain('DEMO DATA');
    expect(r.data).toMatchObject({ kind: 'symbol', callers: [{ label: 'route()' }, { label: 'notes.test.ts' }] });
    expect((await g.overview()).repository).toContain('DEMO DATA');
    expect((await g.lookup('symbol', 'router_route')).data).toMatchObject({ symbol: { label: 'route()' }, callees: [{ label: 'saveNote()' }] });
  });
});

describe('Graphify failure states', () => {
  const make = (fetchImpl: (url: string, init: RequestInit) => Promise<Response>, timeoutMs?: number) =>
    new McpGraphifyClient({ url: 'https://graphify.example/mcp', token: 'geheim-token-123', repository: 'o/r', fetchImpl: fetchImpl as unknown as typeof fetch, timeoutMs });
  const ok = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status: 200, headers });

  it('unreachable: says which host and what to check, never the token', async () => {
    const c = make(async () => Promise.reject(new TypeError('fetch failed')));
    const err = (await c.overview().catch((e: Error) => e)) as Error;
    expect(err.message).toBe('Graphify is niet bereikbaar op graphify.example. Staat de dienst aan en klopt GRAPHIFY_MCP_URL?');
    expect(err.message).not.toContain('geheim');
    const check = await c.check();
    expect(check).toMatchObject({ state: 'error', detail: expect.stringContaining('niet bereikbaar') });
  });

  it('timeout: gives up instead of hanging', async () => {
    const c = make(
      (_u, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })));
        }),
      20,
    );
    await expect(c.overview()).rejects.toThrow('reageerde niet binnen');
  });

  it('wrong token and wrong address get their own message', async () => {
    await expect(make(async () => new Response('', { status: 401 })).overview()).rejects.toThrow(/weigert de toegang \(401\).*GRAPHIFY_MCP_TOKEN/);
    await expect(make(async () => new Response('<html>', { status: 500 })).overview()).rejects.toThrow('serverfout (500)');
  });

  it('a web page instead of MCP is reported as an unreadable answer', async () => {
    await expect(make(async () => new Response('<!doctype html><title>Login</title>', { status: 200 })).overview()).rejects.toThrow('onleesbaar antwoord');
  });

  it('an expired session is renewed once', async () => {
    let initialized = 0;
    let calls = 0;
    const c = make(async (_u, init) => {
      const msg = JSON.parse(String(init.body));
      const headers = init.headers as Record<string, string>;
      if (msg.method === 'initialize') return ok({ result: {} }, { 'mcp-session-id': `s${++initialized}` });
      if (msg.method !== 'tools/call') return ok({});
      calls++;
      if (headers['mcp-session-id'] === 's1' && calls > 1) return new Response('', { status: 404 });
      return ok({ result: { content: [{ type: 'text', text: JSON.stringify({ result: { n_nodes: 3 } }) }] } });
    });
    await c.overview();
    const info = await c.overview();
    expect(info.nodes).toBe(3);
    expect(initialized).toBe(2);
  });
});
