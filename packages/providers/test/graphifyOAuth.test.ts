import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { FileTokenStore, GraphifyOAuth, McpGraphifyClient, MemoryTokenStore, createProviders } from '../src';

const MCP = 'https://api.graphify.example/mcp';
const REDIRECT = 'http://127.0.0.1:8787/api/graphify/oauth/callback';

/** A fake Graphify that follows the metadata the real server publishes. Records every request. */
function fakeGraphify(opts: { tokenStatus?: number; expiresIn?: number } = {}) {
  const calls: { url: string; method: string; body?: string; auth?: string }[] = [];
  let issued = 0;
  const fetchImpl = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : undefined;
    const auth = (init?.headers as Record<string, string> | undefined)?.authorization;
    calls.push({ url, method: init?.method ?? 'GET', body, auth });
    const json = (b: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...headers } });
    if (url === MCP && !auth) return json({ error: 'unauthorized' }, 401, { 'www-authenticate': 'Bearer resource_metadata="https://api.graphify.example/.well-known/oauth-protected-resource/mcp"' });
    if (url.endsWith('/.well-known/oauth-protected-resource/mcp')) return json({ resource: MCP, authorization_servers: ['https://api.graphify.example'], scopes_supported: ['graphify:query'] });
    if (url.endsWith('/.well-known/oauth-authorization-server'))
      return json({
        issuer: 'https://api.graphify.example',
        authorization_endpoint: 'https://api.graphify.example/oauth/authorize',
        token_endpoint: 'https://api.graphify.example/oauth/token',
        registration_endpoint: 'https://api.graphify.example/oauth/register',
        revocation_endpoint: 'https://api.graphify.example/oauth/revoke',
      });
    if (url.endsWith('/oauth/register')) return json({ client_id: 'client-123' }, 201);
    if (url.endsWith('/oauth/token')) {
      if (opts.tokenStatus) return json({ error: 'invalid_grant' }, opts.tokenStatus);
      issued++;
      return json({ access_token: `access-${issued}`, refresh_token: `refresh-${issued}`, expires_in: opts.expiresIn ?? 3600, scope: 'graphify:query offline_access' });
    }
    if (url.endsWith('/oauth/revoke')) return new Response(null, { status: 200 });
    if (url === MCP && auth) {
      if (auth === 'Bearer access-1' && opts.expiresIn === -1) return json({}, 401);
      const msg = JSON.parse(body ?? '{}');
      if (msg.method === 'initialize') return json({ jsonrpc: '2.0', id: msg.id, result: {} }, 200, { 'mcp-session-id': 's1' });
      if (!msg.id) return new Response(null, { status: 202 });
      return json({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: JSON.stringify({ commitSha: 'abc1234def', nodeCount: 43 }) }] } });
    }
    return json({ error: 'not found' }, 404);
  }) as typeof fetch;
  return { fetchImpl, calls };
}

async function signIn(o: GraphifyOAuth) {
  const { authorizeUrl } = await o.start('http://localhost:5173');
  const u = new URL(authorizeUrl);
  await o.finish(new URLSearchParams({ code: 'the-code', state: u.searchParams.get('state')!, iss: 'https://api.graphify.example' }));
  return u;
}

describe('Graphify OAuth (official sign-in)', () => {
  it('discovers the endpoints, registers as a public client and asks only for read access with PKCE', async () => {
    const g = fakeGraphify();
    const o = new GraphifyOAuth({ mcpUrl: MCP, redirectUri: REDIRECT, store: new MemoryTokenStore(), fetchImpl: g.fetchImpl });
    const { authorizeUrl } = await o.start('http://localhost:5173');
    const u = new URL(authorizeUrl);
    expect(u.origin + u.pathname).toBe('https://api.graphify.example/oauth/authorize');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ response_type: 'code', client_id: 'client-123', redirect_uri: REDIRECT, scope: 'graphify:query offline_access', code_challenge_method: 'S256', resource: MCP });
    const reg = JSON.parse(g.calls.find((c) => c.url.endsWith('/oauth/register'))!.body!);
    expect(reg).toMatchObject({ redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none' });
  });

  it('swaps the code with the PKCE verifier, and refuses an unknown or reused state', async () => {
    const g = fakeGraphify();
    const o = new GraphifyOAuth({ mcpUrl: MCP, redirectUri: REDIRECT, store: new MemoryTokenStore(), fetchImpl: g.fetchImpl });
    const u = await signIn(o);
    const tokenBody = new URLSearchParams(g.calls.find((c) => c.url.endsWith('/oauth/token'))!.body!);
    const verifier = tokenBody.get('code_verifier')!;
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(u.searchParams.get('code_challenge'));
    expect(tokenBody.get('grant_type')).toBe('authorization_code');
    expect(o.status()).toMatchObject({ connected: true, canRefresh: true, scope: 'graphify:query offline_access' });
    // Replaying the same state, or a forged one, does nothing.
    await expect(o.finish(new URLSearchParams({ code: 'x', state: u.searchParams.get('state')! }))).rejects.toThrow(/verlopen of niet vanuit deze app/);
    await expect(o.finish(new URLSearchParams({ code: 'x', state: 'forged' }))).rejects.toThrow(/verlopen of niet vanuit deze app/);
  });

  it('refuses a callback from another issuer', async () => {
    const g = fakeGraphify();
    const o = new GraphifyOAuth({ mcpUrl: MCP, redirectUri: REDIRECT, store: new MemoryTokenStore(), fetchImpl: g.fetchImpl });
    const { authorizeUrl } = await o.start('http://localhost:5173');
    const state = new URL(authorizeUrl).searchParams.get('state')!;
    await expect(o.finish(new URLSearchParams({ code: 'c', state, iss: 'https://evil.example' }))).rejects.toThrow(/niet van Graphify/);
    expect(o.status().connected).toBe(false);
  });

  it('refreshes an expired token, and the MCP client uses the OAuth token for read-only queries', async () => {
    let now = 1_000_000;
    const g = fakeGraphify({ expiresIn: 100 });
    const o = new GraphifyOAuth({ mcpUrl: MCP, redirectUri: REDIRECT, store: new MemoryTokenStore(), fetchImpl: g.fetchImpl, now: () => now });
    await signIn(o);
    now += 200_000;
    expect(await o.accessToken()).toBe('access-2');
    const client = new McpGraphifyClient({ url: MCP, oauth: o, repository: 'o/r', fetchImpl: g.fetchImpl });
    expect((await client.check()).state).toBe('connected');
    const mcpCalls = g.calls.filter((c) => c.url === MCP && c.auth);
    expect(mcpCalls.every((c) => c.auth === 'Bearer access-2')).toBe(true);
    expect(mcpCalls.map((c) => JSON.parse(c.body!).method)).toEqual(['initialize', 'notifications/initialized', 'tools/call']);
  });

  it('shows "not signed in" instead of an error before you log in', async () => {
    const g = fakeGraphify();
    const o = new GraphifyOAuth({ mcpUrl: MCP, redirectUri: REDIRECT, store: new MemoryTokenStore(), fetchImpl: g.fetchImpl });
    const client = new McpGraphifyClient({ url: MCP, oauth: o, repository: 'o/r', fetchImpl: g.fetchImpl });
    expect(await client.check()).toMatchObject({ state: 'not_configured', detail: expect.stringMatching(/Inloggen met Graphify/) });
  });

  it('signing out revokes at Graphify and deletes the tokens; the file is only readable by you', async () => {
    const g = fakeGraphify();
    const path = join(mkdtempSync(join(tmpdir(), 'gfy-')), 'graphify-oauth.json');
    const o = new GraphifyOAuth({ mcpUrl: MCP, redirectUri: REDIRECT, store: new FileTokenStore(path), fetchImpl: g.fetchImpl });
    await signIn(o);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    await o.disconnect();
    expect(g.calls.filter((c) => c.url.endsWith('/oauth/revoke'))).toHaveLength(2);
    expect(o.status().connected).toBe(false);
  });

  it('needs only GRAPHIFY_REPOSITORY with the sign-in; defaults to the official MCP address', () => {
    const o = new GraphifyOAuth({ mcpUrl: MCP, redirectUri: REDIRECT, store: new MemoryTokenStore() });
    expect(createProviders({}, 'live', { graphifyOAuth: o }).graphify.constructor.name).toBe('UnconfiguredGraphifyClient');
    expect(createProviders({ GRAPHIFY_REPOSITORY: 'o/r' }, 'live', { graphifyOAuth: o }).graphify.constructor.name).toBe('McpGraphifyClient');
    expect(createProviders({ GRAPHIFY_REPOSITORY: 'o/r' }, 'live').graphify.constructor.name).toBe('UnconfiguredGraphifyClient');
    expect(createProviders({ GRAPHIFY_REPOSITORY: 'o/r', GRAPHIFY_MCP_TOKEN: 't' }, 'live').graphify.constructor.name).toBe('McpGraphifyClient');
  });
});
