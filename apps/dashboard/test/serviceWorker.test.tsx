// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildServiceWorker, SHELL_FILES } from '../pwa/buildServiceWorker';

const template = readFileSync(resolve(import.meta.dirname, '../pwa/sw.template.js'), 'utf8');

/** Runs the generated worker against a fake `self`, `caches` and `fetch`. */
function loadWorker(source: string, network: (url: string) => Promise<Response>) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const store = new Map<string, Map<string, Response>>();
  const caches = {
    open: async (name: string) => {
      if (!store.has(name)) store.set(name, new Map());
      const c = store.get(name)!;
      return { addAll: async (urls: string[]) => urls.forEach((u) => c.set(u, new Response(`cached ${u}`))) };
    },
    keys: async () => [...store.keys()],
    delete: async (k: string) => store.delete(k),
    match: async (req: Request | string) => {
      const path = typeof req === 'string' ? req : new URL(req.url).pathname;
      for (const c of store.values()) if (c.has(path)) return c.get(path)!.clone();
      return undefined;
    },
  };
  const self = {
    location: { origin: 'http://127.0.0.1:4173' },
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
    skipWaiting: vi.fn(),
    clients: { claim: async () => undefined },
  };
  new Function('self', 'caches', 'fetch', source)(self, caches, (r: Request) => network(typeof r === 'string' ? r : r.url));

  async function lifecycle(type: string) {
    let p: Promise<unknown> = Promise.resolve();
    listeners[type]({ waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  }
  /** Returns the response the worker gives, or "network" when it does not handle the request. */
  async function request(url: string, init: { method?: string; mode?: string } = {}) {
    let responded: Promise<Response> | undefined;
    listeners.fetch({ request: { url, method: init.method ?? 'GET', mode: init.mode ?? 'cors' }, respondWith: (r: Promise<Response>) => (responded = r) });
    return responded ? (await responded).text() : 'network';
  }
  return { lifecycle, request, store, listeners, self };
}

describe('service worker', () => {
  it('lists the app shell and built files, never the API or source maps, with a version that follows the build', () => {
    const a = buildServiceWorker(template, ['assets/index-abc.js', 'assets/index-abc.css', 'assets/index-abc.js.map', 'api/x']);
    expect(a.assets).toEqual([...SHELL_FILES, '/assets/index-abc.js', '/assets/index-abc.css']);
    expect(a.source).not.toContain('__VERSION__');
    expect(a.source).not.toContain('__ASSETS__');
    const b = buildServiceWorker(template, ['assets/index-def.js']);
    expect(b.version).not.toBe(a.version);
    expect(buildServiceWorker(template, ['assets/index-abc.css', 'assets/index-abc.js']).version).toBe(a.version);
  });

  it('never answers API calls, writes or other sites; serves the shell offline', async () => {
    const { source } = buildServiceWorker(template, ['assets/app.js']);
    let online = true;
    const w = loadWorker(source, async (url) => (online ? new Response(`net ${new URL(url).pathname}`) : Promise.reject(new TypeError('offline'))));
    await w.lifecycle('install');
    await w.lifecycle('activate');

    expect(await w.request('http://127.0.0.1:4173/api/entities')).toBe('network');
    expect(await w.request('http://127.0.0.1:4173/assets/app.js', { method: 'POST' })).toBe('network');
    expect(await w.request('https://example.com/x.js')).toBe('network');

    expect(await w.request('http://127.0.0.1:4173/#/brain', { mode: 'navigate' })).toBe('net /');
    expect(await w.request('http://127.0.0.1:4173/assets/app.js')).toBe('cached /assets/app.js');

    online = false;
    expect(await w.request('http://127.0.0.1:4173/', { mode: 'navigate' })).toBe('cached /index.html');
    // Nothing from the API was ever cached.
    for (const c of w.store.values()) for (const key of c.keys()) expect(key.startsWith('/api/')).toBe(false);
  });

  it('removes old versions on activate, waits for the user before taking over, and reports its version', async () => {
    const old = loadWorker(buildServiceWorker(template, ['assets/old.js']).source, async () => new Response(''));
    await old.lifecycle('install');
    const next = buildServiceWorker(template, ['assets/new.js']);
    const w = loadWorker(next.source, async () => new Response(''));
    for (const [k, v] of old.store) w.store.set(k, v);
    await w.lifecycle('install');
    expect(w.self.skipWaiting).not.toHaveBeenCalled();
    await w.lifecycle('activate');
    expect([...w.store.keys()]).toEqual([`sbos-shell-${next.version}`]);

    w.listeners.message({ data: { type: 'SKIP_WAITING' } });
    expect(w.self.skipWaiting).toHaveBeenCalledOnce();
    const port = { postMessage: vi.fn() };
    w.listeners.message({ data: { type: 'GET_VERSION' }, ports: [port] });
    expect(port.postMessage).toHaveBeenCalledWith({ version: next.version, files: next.assets.length });
  });
});
