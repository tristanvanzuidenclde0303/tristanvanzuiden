import { request } from 'node:http';
import { startServer } from './helpers';

/** Raw request so tests can set Host, Origin and Content-Type freely (fetch forbids some). */
function raw(port: number, opts: { method?: string; path: string; headers?: Record<string, string>; body?: string }) {
  return new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method: opts.method ?? 'GET', path: opts.path, headers: opts.headers }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
    });
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

describe('API security', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  beforeEach(async () => {
    ctx = await startServer();
  });
  afterEach(() => ctx.close());

  it('blocks DNS rebinding: unknown Host header', async () => {
    const res = await raw(ctx.port, { path: '/api/export', headers: { host: 'evil.example:8787' } });
    expect(res.status).toBe(421);
    expect(res.body).not.toContain('entities');
  });

  it('allows loopback hosts', async () => {
    for (const host of ['127.0.0.1:8787', 'localhost:5173', '[::1]:8787']) {
      expect((await raw(ctx.port, { path: '/api/health', headers: { host } })).status).toBe(200);
    }
  });

  it('blocks cross-site text/plain posts (the CSRF that worked before)', async () => {
    const res = await raw(ctx.port, {
      method: 'POST',
      path: '/api/command',
      headers: { host: '127.0.0.1', origin: 'https://evil.example', 'content-type': 'text/plain', 'content-length': '22' },
      body: '{"text":"audit-probe"}',
    });
    expect(res.status).toBe(403);
    expect((await ctx.call('GET', '/api/entities?q=audit-probe')).json).toHaveLength(0);
  });

  it('blocks cross-site approvals via Sec-Fetch-Site', async () => {
    const res = await raw(ctx.port, { method: 'POST', path: '/api/approvals/x/approve', headers: { host: '127.0.0.1', 'sec-fetch-site': 'cross-site' } });
    expect(res.status).toBe(403);
  });

  it('rejects non-JSON bodies even without an Origin header', async () => {
    const res = await raw(ctx.port, {
      method: 'POST',
      path: '/api/entities',
      headers: { host: '127.0.0.1', 'content-type': 'text/plain', 'content-length': '29' },
      body: '{"kind":"idea","title":"x12"}',
    });
    expect(res.status).toBe(415);
  });

  it('accepts the dashboard origin', async () => {
    const { status } = await ctx.call('POST', '/api/entities', { kind: 'idea', title: 'ok' }, { origin: 'http://127.0.0.1:5173' });
    expect(status).toBe(200);
  });

  it('sends hardening headers', async () => {
    const res = await raw(ctx.port, { path: '/api/health', headers: { host: '127.0.0.1' } });
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
  });
});

describe('opening the API address in a browser', () => {
  it('shows a pointer to the dashboard instead of an error, even with a token, but still checks the host', async () => {
    const ctx = await startServer({}, 'geheim-token');
    try {
      const page = await raw(ctx.port, { path: '/', headers: { host: `localhost:${ctx.port}` } });
      expect(page.status).toBe(200);
      expect(page.headers['content-type']).toContain('text/html');
      expect(page.body).toContain('http://localhost:5173');
      expect(page.body).not.toContain('geheim-token');
      expect((await raw(ctx.port, { path: '/', headers: { host: 'evil.example' } })).status).toBe(421);
      expect((await raw(ctx.port, { path: '/api/export', headers: { host: `localhost:${ctx.port}` } })).status).toBe(401);
    } finally {
      await ctx.close();
    }
  });
});
