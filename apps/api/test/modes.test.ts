import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from './helpers';

describe('Demo Mode and Live Mode', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'sbos-modes-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('starts in Live Mode by default, with no seed data and no mock providers', async () => {
    const ctx = await startServer({ DEMO_MODE: '' }, { dataDir: dir });
    expect((await ctx.call('GET', '/api/mode')).json).toEqual({ mode: 'live' });
    expect((await ctx.call('GET', '/api/entities')).json).toEqual([]);
    const status = (await ctx.call('GET', '/api/status')).json;
    expect(status.providers.map((p: { state: string }) => p.state)).toEqual(['not_configured', 'not_configured', 'not_configured', 'not_configured', 'not_configured']);
    await ctx.close();
  });

  it('never shows demo records in Live Mode, even after switching back and forth', async () => {
    const ctx = await startServer({ DEMO_MODE: 'true' }, { dataDir: dir });
    await ctx.call('POST', '/api/mode', { mode: 'demo' });
    const demo = (await ctx.call('GET', '/api/entities')).json as { source: { origin: string } }[];
    expect(demo.length).toBeGreaterThan(0);
    expect(demo.every((e) => e.source.origin === 'demo')).toBe(true);

    await ctx.call('POST', '/api/mode', { mode: 'live' });
    expect((await ctx.call('GET', '/api/entities')).json).toEqual([]);
    await ctx.call('POST', '/api/entities', { kind: 'idea', title: 'Echt idee' });
    const live = (await ctx.call('GET', '/api/entities')).json as { title: string; source: { origin: string } }[];
    expect(live.map((e) => [e.title, e.source.origin])).toEqual([['Echt idee', 'user']]);
    expect((await ctx.call('GET', '/api/brain/graph')).json.nodes.every((n: { origin: string }) => n.origin !== 'demo')).toBe(true);

    await ctx.call('POST', '/api/mode', { mode: 'demo' });
    expect(((await ctx.call('GET', '/api/entities')).json as { title: string }[]).some((e) => e.title === 'Echt idee')).toBe(false);
    await ctx.close();
  });

  it('remembers the chosen mode across restarts and keeps live data on disk', async () => {
    let ctx = await startServer({}, { dataDir: dir });
    await ctx.call('POST', '/api/entities', { kind: 'task', title: 'Blijft bewaard', priority: 'high' });
    await ctx.call('POST', '/api/mode', { mode: 'demo' });
    await ctx.close();
    expect(JSON.parse(readFileSync(join(dir, 'mode.json'), 'utf8'))).toEqual({ mode: 'demo' });

    ctx = await startServer({}, { dataDir: dir });
    expect((await ctx.call('GET', '/api/mode')).json.mode).toBe('demo');
    await ctx.call('POST', '/api/mode', { mode: 'live' });
    const [task] = (await ctx.call('GET', '/api/entities')).json;
    expect(task).toMatchObject({ title: 'Blijft bewaard', priority: 'high' });
    await ctx.close();
  });

  it('rejects demo voice input and mock output in Live Mode', async () => {
    const ctx = await startServer({}, { dataDir: dir });
    expect((await ctx.call('POST', '/api/command', { text: 'idee x', demo: true })).status).toBe(400);
    const draft = await ctx.call('POST', '/api/tools/content.draft', { input: { idea: 'x', goal: 'y', audience: 'z', style: 'kort', format: 'x_post' } });
    expect(draft.status).toBe(400);
    expect(draft.json.error).toMatch(/Taalmodel is niet geconfigureerd/);
    expect((await ctx.call('GET', '/api/content/drafts')).json).toEqual([]);
    await ctx.close();
  });

  it('validates the mode', async () => {
    const ctx = await startServer({}, { dataDir: dir });
    expect((await ctx.call('POST', '/api/mode', { mode: 'test' })).status).toBe(400);
    await ctx.close();
  });
});
