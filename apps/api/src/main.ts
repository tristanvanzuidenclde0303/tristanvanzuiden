import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { FileTokenStore, FileYouTubeTokenStore, GRAPHIFY_MCP_DEFAULT_URL, GraphifyOAuth, YouTubeOAuth } from '@sbos/providers';
import { Runtime } from './runtime';
import { createHttpServer } from './server';
import { parseList } from './http/security';

const env = process.env;
const repoDir = resolve(import.meta.dirname, '../../..');
const dataDir = resolve(env.DATA_DIR || resolve(repoDir, 'data'));
mkdirSync(dataDir, { recursive: true });

const host = env.API_HOST ?? '127.0.0.1';
const port = Number(env.API_PORT ?? 8787);
// Graphify's official sign-in (OAuth 2.1 + PKCE). Graphify sends the browser back to this loopback address.
const graphifyOAuth = new GraphifyOAuth({
  mcpUrl: env.GRAPHIFY_MCP_URL || GRAPHIFY_MCP_DEFAULT_URL,
  redirectUri: `http://${host === 'localhost' ? 'localhost' : '127.0.0.1'}:${port}/api/graphify/oauth/callback`,
  store: new FileTokenStore(join(dataDir, 'graphify-oauth.json')),
});

// Google's official sign-in for YouTube (OAuth 2.0 + PKCE, loopback). Read access first; uploads only when you allow them.
const youtubeOAuth = new YouTubeOAuth({
  clientId: env.YOUTUBE_OAUTH_CLIENT_ID || undefined,
  clientSecret: env.YOUTUBE_OAUTH_CLIENT_SECRET || undefined,
  redirectUri: `http://${host === 'localhost' ? 'localhost' : '127.0.0.1'}:${port}/api/youtube/oauth/callback`,
  store: new FileYouTubeTokenStore(join(dataDir, 'youtube-oauth.json')),
});

const runtime = new Runtime({ env, dataDir, repoDir, graphifyOAuth, youtubeOAuth });
if (runtime.app.automations.wanted) runtime.app.automations.start();
const server = createHttpServer(runtime, {
  apiToken: env.API_TOKEN || undefined,
  allowedHosts: parseList(env.API_ALLOWED_HOSTS),
  allowedOrigins: parseList(env.DASHBOARD_ORIGINS),
});

server.listen(port, host, () => {
  console.log(`[api] Second Brain OS API on http://${host}:${port}`);
  console.log(`[api] mode: ${runtime.mode.toUpperCase()} — database ${runtime.dbPath(runtime.mode)}`);
  if (runtime.mode === 'demo') console.log('[api] Demo Mode: mock providers, records labelled DEMO DATA.');
  if (!env.API_TOKEN && host !== '127.0.0.1' && host !== 'localhost') console.warn('[api] WARNING: listening beyond loopback without API_TOKEN.');
  if (runtime.app.automations.running) console.log('[api] automation scheduler running (drafts only).');
});

// A dashboard waiting for a wake word must not hold up a restart.
const shutdown = () => (runtime.app.wakeListener.close(), server.close(() => (runtime.close(), process.exit(0))));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
