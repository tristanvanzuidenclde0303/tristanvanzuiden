import type { GitHubClient, GraphifyClient } from '@sbos/providers';
import type { GraphifyIndexInfo } from '@sbos/types';
import { createApp } from '../src/app';
import { NOW, startServer } from './helpers';

const SHA = '5697b9c7971c9ccbe5a5ecf5892757a64eb35ff7';
const OTHER = '1111111111111111111111111111111111111111';

/** A Graphify client whose answers the test controls. */
function fakeGraphify(state: { info?: GraphifyIndexInfo; fail?: string }): GraphifyClient {
  return {
    demo: false,
    check: async () => ({ state: 'connected', id: 'fake', detail: '' }),
    status: async () => ({ configured: true, demo: false }),
    overview: async () => {
      if (state.fail) throw new Error(state.fail);
      return state.info!;
    },
    lookup: async () => {
      throw new Error('niet gebruikt');
    },
    query: async () => ({ text: '', origin: 'graphify' }),
    impact: async () => ({ affected: [], tests: [], origin: 'graphify' }),
  };
}
const github = (head: string): GitHubClient => ({
  demo: false,
  check: async () => ({ state: 'connected', id: 'fake', detail: '' }),
  readFile: async () => undefined,
  listCommits: async () => [{ sha: head, message: 'm', author: 'a', date: NOW.toISOString() }],
  listBranches: async () => [],
  checkRuns: async () => [],
  createPullRequest: async () => {
    throw new Error('nee');
  },
});

const info: GraphifyIndexInfo = { repository: 'o/r', commitSha: SHA, indexedAt: '2026-12-17T08:15:16Z', nodes: 43, edges: 47 };

describe('Graphify overview', () => {
  it('Live without configuration: no index, no made-up data, lookups refused', async () => {
    const s = await startServer({}, { mode: 'live' });
    try {
      const o = await s.call('GET', '/api/graphify/overview');
      expect(o.json).toMatchObject({ state: 'not_configured', configured: false, stale: false });
      expect(o.json.index).toBeUndefined();
      const r = await s.call('POST', '/api/tools/graphify.lookup', { input: { kind: 'find', query: 'App' } });
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.json)).toMatch(/Graphify is niet gekoppeld/);
    } finally {
      await s.close();
    }
  });

  it('marks the index stale when GitHub has moved on, and current when it matches', async () => {
    const state = { info };
    const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { graphify: fakeGraphify(state), github: github(OTHER) } });
    const stale = await app.graphify.overview();
    expect(stale).toMatchObject({ state: 'connected', stale: true, remoteHead: OTHER, index: { nodes: 43, commitSha: SHA }, lastSyncAt: NOW.toISOString() });
    expect(stale.staleReasons[0]).toContain('GitHub staat op 1111111, de index op 5697b9c');
    app.close();

    const fresh = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { graphify: fakeGraphify(state), github: github(SHA) } });
    expect(await fresh.graphify.overview()).toMatchObject({ stale: false, staleReasons: [] });
    fresh.close();
  });

  it('when Graphify fails, keeps the last real index with its sync time and says so', async () => {
    const state: { info?: GraphifyIndexInfo; fail?: string } = { info };
    let now = NOW;
    const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => now, providers: { graphify: fakeGraphify(state), github: github(SHA) } });
    await app.graphify.refresh();
    state.fail = 'Graphify HTTP 503';
    now = new Date(NOW.getTime() + 3_600_000);
    await app.graphify.refresh();
    const o = await app.graphify.overview();
    expect(o).toMatchObject({ state: 'error', detail: 'Graphify HTTP 503', stale: true, index: { commitSha: SHA }, lastSyncAt: NOW.toISOString() });
    expect(o.staleReasons).toContain('Graphify is nu niet bereikbaar; je ziet de laatst bekende index.');
    app.close();
  });

  it('flags an old index, refreshes over HTTP, and is removed by the data wipe', async () => {
    const s = await startServer({}, { mode: 'live', providers: { graphify: fakeGraphify({ info: { ...info, indexedAt: '2026-11-01T00:00:00Z' } }), github: github(SHA) } });
    try {
      const r = await s.call('POST', '/api/graphify/refresh');
      expect(r.json.staleReasons).toEqual(['De index is 46 dagen oud.']);
      expect(s.app.store.getDocument('graphify_sync', 'state')).toBeDefined();
      s.app.graphify.wipe();
      expect(s.app.store.getDocument('graphify_sync', 'state')).toBeUndefined();
    } finally {
      await s.close();
    }
  });

  it('Demo Mode is labelled demo and lookups go through the audit log', async () => {
    const s = await startServer();
    try {
      expect((await s.call('GET', '/api/graphify/overview')).json).toMatchObject({ state: 'demo', demo: true, index: { repository: expect.stringContaining('DEMO DATA') } });
      const r = await s.call('POST', '/api/tools/graphify.lookup', { input: { kind: 'callers', query: 'saveNote' } });
      expect(r.json).toMatchObject({ status: 'ok', origin: 'demo', data: { data: { kind: 'callers', total: 2 } } });
      const logs = (await s.call('GET', '/api/logs')).json as { tool: string }[];
      expect(logs.some((l) => l.tool === 'graphify.lookup')).toBe(true);
    } finally {
      await s.close();
    }
  });
});

describe('Graphify with an empty index', () => {
  it('says the index has no code yet', async () => {
    const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { graphify: fakeGraphify({ info: { ...info, nodes: 0, edges: 0 } }), github: github(SHA) } });
    await app.graphify.refresh();
    const o = await app.graphify.overview();
    expect(o.staleReasons).toContain('De index bevat nog geen code (0 knooppunten). Laat Graphify de repository eerst indexeren.');
    app.close();
  });
});
