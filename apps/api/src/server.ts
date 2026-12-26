import { createServer, type Server, type ServerResponse } from 'node:http';
import { z } from 'zod';
import { APP_MODES } from '@sbos/types';
import { buildRouter } from './http/routes';
import { Router } from './http/router';
import { checkHost, checkRequest, type SecurityOptions } from './http/security';
import type { Runtime } from './runtime';

/** HTTP entry point: security checks, then mode routes, then the current mode's routes. */
export function createHttpServer(runtime: Runtime, security: SecurityOptions = {}): Server {
  let router = buildRouter(runtime.app);
  let routerFor = runtime.app;

  const system = new Router();
  system.get('/api/mode', () => ({ mode: runtime.mode }));
  system.post('/api/mode', ({ body }) => {
    const { mode } = z.object({ mode: z.enum(APP_MODES) }).parse(body);
    runtime.switchMode(mode);
    return { mode: runtime.mode };
  });

  return createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    // Someone who opens the API's own address in a browser gets a pointer to the dashboard,
    // not a bare 404. The page holds no data, so it needs no token; the host check still applies.
    if ((req.method === 'GET' || req.method === 'HEAD') && path === '/') {
      const rejection = checkRequest(req, { ...security, apiToken: undefined });
      if (rejection) return reject(res, rejection.status, rejection.error);
      return pointer(res, dashboardUrl(security));
    }
    // Graphify sends the browser back here after you sign in. That is a cross-site GET without the API token,
    // so only the host check applies; the one-time state and PKCE verifier stop forged or replayed callbacks.
    if (req.method === 'GET' && path === '/api/graphify/oauth/callback') {
      const hostRejection = checkHost(req, security);
      if (hostRejection) return reject(res, hostRejection.status, hostRejection.error);
      void graphifyCallback(runtime, req.url ?? '', res, dashboardUrl(security));
      return;
    }
    // Same for Google after you sign in for YouTube: one-time state plus PKCE.
    if (req.method === 'GET' && path === '/api/youtube/oauth/callback') {
      const hostRejection = checkHost(req, security);
      if (hostRejection) return reject(res, hostRejection.status, hostRejection.error);
      void youtubeCallback(runtime, req.url ?? '', res, dashboardUrl(security));
      return;
    }
    const rejection = checkRequest(req, security);
    if (rejection) return reject(res, rejection.status, rejection.error);
    if (routerFor !== runtime.app) {
      router = buildRouter(runtime.app);
      routerFor = runtime.app;
    }
    void (path === '/api/mode' ? system : router).handle(req, res);
  });
}

async function graphifyCallback(runtime: Runtime, url: string, res: ServerResponse, fallback: string): Promise<void> {
  const oauth = runtime.graphifyOAuth;
  const params = new URL(url, 'http://localhost').searchParams;
  let target = fallback;
  let result = 'connected';
  try {
    if (!oauth) throw new Error('Graphify-aanmelding is niet beschikbaar.');
    target = (await oauth.finish(params)).returnTo;
  } catch (err) {
    target = (err as { returnTo?: string }).returnTo ?? fallback;
    result = 'error';
    console.warn(`[api] Graphify-aanmelding mislukt: ${err instanceof Error ? err.message : 'onbekend'}`);
  }
  // Only ever back to a local dashboard address; never to an address taken from the request.
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(target)) target = fallback;
  res.statusCode = 302;
  res.setHeader('location', `${target}/#/settings?graphify=${result}`);
  res.setHeader('cache-control', 'no-store');
  res.setHeader('referrer-policy', 'no-referrer');
  res.end();
}

async function youtubeCallback(runtime: Runtime, url: string, res: ServerResponse, fallback: string): Promise<void> {
  const oauth = runtime.youtubeOAuth;
  const params = new URL(url, 'http://localhost').searchParams;
  let target = fallback;
  let result = 'connected';
  try {
    if (!oauth) throw new Error('YouTube-aanmelding is niet beschikbaar.');
    target = (await oauth.finish(params)).returnTo;
  } catch (err) {
    target = (err as { returnTo?: string }).returnTo ?? fallback;
    result = 'error';
    console.warn(`[api] YouTube-aanmelding mislukt: ${err instanceof Error ? err.message : 'onbekend'}`);
  }
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(target)) target = fallback;
  res.statusCode = 302;
  res.setHeader('location', `${target}/#/youtube?google=${result}`);
  res.setHeader('cache-control', 'no-store');
  res.setHeader('referrer-policy', 'no-referrer');
  res.end();
}

function dashboardUrl(security: SecurityOptions): string {
  const origins = security.allowedOrigins ?? [];
  return origins.find((o) => o.startsWith('http://localhost')) ?? origins[0] ?? 'http://localhost:5173';
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function pointer(res: ServerResponse, url: string): void {
  const href = escapeHtml(url);
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Second Brain OS · API</title></head><body>
<h1>Dit is de API van Second Brain OS</h1>
<p>De API draait. Het dashboard staat op een ander adres: <a href="${href}">${href}</a></p>
<p>Werkt dat adres niet? Start het dashboard met <code>npm run dev</code> in de map van het project.</p>
</body></html>`;
  res.statusCode = 200;
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
  res.end(html);
}

function reject(res: ServerResponse, status: number, error: string): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify({ error }));
}
