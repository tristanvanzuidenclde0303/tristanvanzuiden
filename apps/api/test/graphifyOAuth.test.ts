import { request } from 'node:http';
import { GraphifyOAuth, MemoryTokenStore } from '@sbos/providers';
import { Runtime } from '../src/runtime';
import { createHttpServer } from '../src/server';

function get(port: number, path: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; location?: string }>((resolve, reject) => {
    const r = request({ host: '127.0.0.1', port, path, headers }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode ?? 0, location: res.headers.location }));
    });
    r.on('error', reject);
    r.end();
  });
}

describe('Graphify OAuth callback route', () => {
  it('accepts the cross-site redirect only on the callback path, and sends you back to the local dashboard', async () => {
    const oauth = new GraphifyOAuth({ mcpUrl: 'https://api.graphify.example/mcp', redirectUri: 'http://127.0.0.1:1/cb', store: new MemoryTokenStore(), fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch });
    const runtime = new Runtime({ env: { GRAPHIFY_REPOSITORY: 'o/r' }, dataDir: ':memory:', mode: 'live', graphifyOAuth: oauth });
    const server = createHttpServer(runtime, { apiToken: 'secret-token' });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as { port: number }).port;
    try {
      // A forged callback (no valid state) changes nothing and redirects with an error, even without the API token.
      const cb = await get(port, '/api/graphify/oauth/callback?code=x&state=forged', { 'sec-fetch-site': 'cross-site' });
      expect(cb.status).toBe(302);
      expect(cb.location).toBe('http://localhost:5173/#/settings?graphify=error');
      expect(oauth.status().connected).toBe(false);
      // Every other route still needs the token and refuses cross-site requests.
      expect((await get(port, '/api/graphify/oauth', { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
      expect((await get(port, '/api/graphify/oauth')).status).toBe(401);
      // The host check still applies to the callback (DNS rebinding).
      expect((await get(port, '/api/graphify/oauth/callback?state=x', { host: 'evil.example' })).status).toBe(421);
    } finally {
      server.close();
      runtime.close();
    }
  });
});
