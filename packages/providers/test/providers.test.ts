import {
  createProviders,
  McpGraphifyClient,
  MockModelProvider,
  MockVideoProvider,
  parseGraphStats,
  parseRpcBody,
  ProviderNotConfiguredError,
} from '../src';

describe('provider config', () => {
  it('Demo Mode uses only labelled mocks', () => {
    const p = createProviders({ GITHUB_TOKEN: 't', GITHUB_REPOSITORY: 'o/r' }, 'demo');
    expect(p.model.demo && p.video.demo && p.graphify.demo && p.github.demo).toBe(true);
  });

  it('Live Mode never falls back to mocks', async () => {
    const p = createProviders({ MODEL_PROVIDER: 'mock' }, 'live');
    expect([p.model.demo, p.video.demo, p.graphify.demo, p.github.demo]).toEqual([false, false, false, false]);
    for (const provider of [p.model, p.video, p.graphify, p.github]) expect((await provider.check()).state).toBe('not_configured');
    await expect(p.model.generate({ prompt: 'x' })).rejects.toBeInstanceOf(ProviderNotConfiguredError);
    await expect(p.graphify.query('x')).rejects.toThrow(/Graphify is niet gekoppeld/);
    await expect(p.github.readFile('a.ts')).rejects.toThrow(/GitHub is niet geconfigureerd/);
    await expect(p.video.start({ jobId: 'j', kind: 'edit', spec: {}, workDir: '/tmp' })).rejects.toThrow(/videoprovider/);
  });

  it('uses live adapters only when fully configured', () => {
    expect(createProviders({ GRAPHIFY_MCP_URL: 'https://x' }, 'live').graphify.constructor.name).toBe('UnconfiguredGraphifyClient');
    const p = createProviders({ GRAPHIFY_MCP_URL: 'https://x', GRAPHIFY_MCP_TOKEN: 't', GRAPHIFY_REPOSITORY: 'o/r', GITHUB_TOKEN: 't', GITHUB_REPOSITORY: 'o/r' }, 'live');
    expect(p.graphify.constructor.name).toBe('McpGraphifyClient');
    expect(p.github.constructor.name).toBe('RestGitHubClient');
  });

  it('rejects unknown providers', () => {
    expect(() => createProviders({ MODEL_PROVIDER: 'nope' }, 'live')).toThrow(/MODEL_PROVIDER/);
    expect(() => createProviders({ VIDEO_PROVIDER: 'nope' }, 'live')).toThrow(/VIDEO_PROVIDER/);
  });

  it('status checks never contain secrets', async () => {
    const env = { GITHUB_TOKEN: 'ghp_secret123', GITHUB_REPOSITORY: 'o/r', ANTHROPIC_API_KEY: 'sk-ant-secret', MODEL_PROVIDER: 'none' };
    const p = createProviders(env, 'live');
    const checks = JSON.stringify(await Promise.all([p.model.check(), p.video.check(), p.graphify.check()]));
    expect(checks).not.toContain('secret');
  });
});

describe('graphify check', () => {
  const ok = (body: unknown, session = 's1') =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'mcp-session-id': session, 'content-type': 'application/json' } });

  it('reports repository, indexed commit and node count', async () => {
    const sha = '5697b9c7971c9ccbe5a5ecf5892757a64eb35ff7';
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      const msg = JSON.parse(String(init.body));
      if (msg.method === 'tools/call') return ok({ result: { content: [{ type: 'text', text: JSON.stringify({ commitSha: sha, nodes: 43, edges: 47 }) }] } });
      return ok({ result: {} });
    }) as unknown as typeof fetch;
    const check = await new McpGraphifyClient({ url: 'https://g', token: 'tok', repository: 'o/r', fetchImpl }).check();
    expect(check).toMatchObject({ state: 'connected', meta: { repository: 'o/r', commitSha: sha, nodes: 43, edges: 47 } });
  });

  it('turns HTTP failures into an error state instead of throwing', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 401 })) as unknown as typeof fetch;
    const check = await new McpGraphifyClient({ url: 'https://g', token: 'tok', repository: 'o/r', fetchImpl }).check();
    expect(check.state).toBe('error');
    expect(check.detail).toContain('401');
    expect(JSON.stringify(check)).not.toContain('tok');
  });

  it('turns network failures into an error state', async () => {
    const fetchImpl = vi.fn(async () => Promise.reject(new TypeError('fetch failed'))) as unknown as typeof fetch;
    expect((await new McpGraphifyClient({ url: 'https://g', token: 't', repository: 'o/r', fetchImpl }).check()).state).toBe('error');
  });

  it('parses graph_stats in several shapes', () => {
    expect(parseGraphStats('{"result":{"node_count":5,"commit_sha":"abc"}}')).toEqual({ commitSha: 'abc', nodes: 5, edges: undefined });
    expect(parseGraphStats('indexed at 5697b9c7971c9ccbe5a5ecf5892757a64eb35ff7').commitSha).toHaveLength(40);
  });
});

describe('MockModelProvider', () => {
  it('labels output as demo data', async () => {
    const out = await new MockModelProvider().generate({ prompt: 'Hallo' });
    expect(out).toMatchObject({ demo: true, model: 'mock' });
    expect(out.text).toContain('DEMO DATA');
  });
});
