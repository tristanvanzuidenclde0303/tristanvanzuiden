import type { AddressInfo } from 'node:net';
import type { MarketDataProvider, Providers } from '@sbos/providers';
import type { AppMode } from '@sbos/types';
import { createApp } from '../src/app';
import { Runtime } from '../src/runtime';
import { createHttpServer } from '../src/server';
import type { SecurityOptions } from '../src/http/security';

export const NOW = new Date('2026-12-17T09:00:00Z');

/** Defaults to Demo Mode (mock providers) without seed data, unless DEMO_MODE=true. */
export function makeApp(env: Record<string, string> = {}, now: () => Date = () => NOW, mode: AppMode = 'demo') {
  return createApp({ env, mode, dbPath: ':memory:', now, seedDemo: env.DEMO_MODE === 'true' });
}

export interface ServerOptions {
  token?: string;
  mode?: AppMode;
  dataDir?: string;
  providers?: Partial<Providers>;
  market?: MarketDataProvider;
  security?: SecurityOptions;
}

export async function startServer(env: Record<string, string> = {}, options: ServerOptions | string = {}) {
  const opts: ServerOptions = typeof options === 'string' ? { token: options } : options;
  const runtime = new Runtime({
    env,
    dataDir: opts.dataDir ?? ':memory:',
    now: () => NOW,
    mode: opts.mode ?? (opts.dataDir ? undefined : 'demo'),
    seedDemo: env.DEMO_MODE === 'true',
    providers: opts.providers,
    market: opts.market,
  });
  const server = createHttpServer(runtime, { apiToken: opts.token, ...opts.security });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : undefined };
  };
  return {
    runtime,
    get app() {
      return runtime.app;
    },
    server,
    port,
    base,
    call,
    close: () => new Promise<void>((r) => server.close(() => (runtime.close(), r()))),
  };
}

/** A stored demo video with a project and a draft render job (in-memory blobs). */
export function demoVideoJob(app: ReturnType<typeof makeApp>, kind: 'edit' | 'thumbnail' = 'edit') {
  const data = Buffer.from('not really a video');
  const sha256 = app.videoBlobs.put(data);
  const asset = app.video.addAsset({ name: 'intro.mp4', mime: 'video/mp4', size: data.length, sha256, role: 'upload', durationSec: 10 });
  const project = app.video.createProject({ assetId: asset.id });
  app.video.updateProject(project.id, { edits: { aspect: '9:16', trim: { start: 1, end: 4 } }, thumbnailAt: 2 });
  return { asset, project, job: app.video.createJob({ projectId: project.id, kind }) };
}
