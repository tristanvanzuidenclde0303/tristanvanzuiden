import { GraphifyOAuth, MemoryTokenStore, MemoryYouTubeTokenStore, MockModelProvider, OpenAiImages, YouTubeOAuth, type GenerateRequest, type ModelProvider } from '@sbos/providers';
import type { YouTubeTokens } from '@sbos/providers';
import { isRealDate } from '@sbos/types';
import { createApp } from '../src/app';
import { Runtime } from '../src/runtime';
import { createHttpServer } from '../src/server';
import { withUsage } from '../src/services/usage';
import { NOW, makeApp, startServer } from './helpers';

const models = { fast: 'claude-haiku-5-5', standard: 'claude-sonnet-5-5', deep: 'claude-opus-5-5' };

/** A model that answers only when the test says so, to see what runs at the same time. */
function slowModel(usage = { inputTokens: 1000, outputTokens: 1000 }) {
  const open: { req: GenerateRequest; done: () => void; fail: () => void }[] = [];
  const model: ModelProvider = {
    id: 'fake',
    demo: false,
    models,
    check: async () => ({ state: 'connected', id: 'fake', detail: 'ok' }),
    generate: (req) =>
      new Promise((resolve, reject) =>
        open.push({ req, done: () => resolve({ text: 'x', model: models[req.tier ?? 'standard'], demo: false, usage }), fail: () => reject(new Error('fetch failed')) }),
      ),
  };
  return { model, open };
}
const live = (model: ModelProvider) => {
  const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model } });
  app.usage.updateSettings({ mode: 'full', dailyBudgetUsd: 0.015, maxCostPerJobUsd: null });
  return app;
};
const tick = () => new Promise((r) => setTimeout(r, 5));
// Sonnet: 1000 tokens out = $0.01 at most, plus a little for the prompt.
const ask = { prompt: 'x', tier: 'standard' as const, maxTokens: 1000 };

describe('budget with calls at the same time', () => {
  it('lets a second call wait until the first is booked, and refuses it when the budget is then used up', async () => {
    const { model, open } = slowModel({ inputTokens: 0, outputTokens: 1500 });
    const app = live(model);
    const first = app.providers.model.generate(ask);
    const second = app.providers.model.generate(ask);
    const refused = expect(second).rejects.toThrow(/budget is op/);
    await tick();
    expect(open).toHaveLength(1);
    open[0].done();
    await first;
    await refused;
    expect(open).toHaveLength(1);
    expect(app.usage.overview().today.costUsd).toBeLessThanOrEqual(0.015);
    app.close();
  });

  it('runs calls next to each other when both fit, and lets the next one go when a call fails', async () => {
    const { model, open } = slowModel();
    const app = live(model);
    app.usage.updateSettings({ dailyBudgetUsd: 0.025 });
    const calls = [1, 2, 3].map(() => app.providers.model.generate(ask));
    const failed = expect(calls[0]).rejects.toThrow('fetch failed');
    await tick();
    expect(open).toHaveLength(2);
    open[0].fail();
    await failed;
    await tick();
    expect(open).toHaveLength(3);
    open.slice(1).forEach((o) => o.done());
    await Promise.all(calls.slice(1));
    app.close();
  });

  it('holds the limit per task apart from other tasks', async () => {
    const { model, open } = slowModel();
    const app = live(model);
    app.usage.updateSettings({ dailyBudgetUsd: 1, maxCostPerJobUsd: 0.015 });
    const run = (jobId: string) => withUsage({ jobId, purpose: 't' }, () => app.providers.model.generate(ask));
    const all = [run('a'), run('a'), run('b')];
    await tick();
    expect(open).toHaveLength(2);
    open.forEach((o) => o.done());
    await tick();
    open.slice(2).forEach((o) => o.done());
    await Promise.all(all);
    app.close();
  });

  it('gives the room back after a paid picture, also when it failed', async () => {
    let given = 0;
    const images = new OpenAiImages({ apiKey: 'test', before: async () => () => void given++, fetchImpl: (async () => new Response('{}', { status: 500 })) as typeof fetch });
    await expect(images.generate('x', 'low')).rejects.toThrow(/500/);
    expect(given).toBe(1);
  });
});

describe('delete everything', () => {
  async function server(fetchImpl: typeof fetch) {
    const g = new MemoryTokenStore();
    g.save({ clientId: 'c', accessToken: 'AT', refreshToken: 'RT' } as never);
    const y = new MemoryYouTubeTokenStore();
    y.save({ accessToken: 'AT', refreshToken: 'RT', scopes: [], expiresAt: 0 } as unknown as YouTubeTokens);
    const runtime = new Runtime({
      env: {},
      dataDir: ':memory:',
      mode: 'live',
      now: () => NOW,
      graphifyOAuth: new GraphifyOAuth({ mcpUrl: 'https://api.graphify.example/mcp', redirectUri: 'http://127.0.0.1:1/cb', store: g, fetchImpl }),
      youtubeOAuth: new YouTubeOAuth({ clientId: 'cid', clientSecret: 'sec', redirectUri: 'http://127.0.0.1:1/cb', store: y, fetchImpl }),
    });
    const http = createHttpServer(runtime, {});
    await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
    const wipe = () => fetch(`http://127.0.0.1:${(http.address() as { port: number }).port}/api/data?confirm=DELETE-ALL`, { method: 'DELETE' });
    return { runtime, g, y, wipe, close: () => new Promise<void>((r) => http.close(() => (runtime.close(), r()))) };
  }
  const offline = (async () => {
    throw new TypeError('fetch failed');
  }) as typeof fetch;

  it('also removes files and both sign-ins when Graphify and Google cannot be reached', async () => {
    const s = await server(offline);
    const files = vi.spyOn(s.runtime.app.blobs, 'wipe');
    const media = vi.spyOn(s.runtime.app.assets, 'wipe');
    const res = await s.wipe();
    expect(res.status).toBe(200);
    expect((await res.json()).notes).toEqual([expect.stringMatching(/Graphify-login is van deze computer verwijderd/)]);
    expect(files).toHaveBeenCalled();
    expect(media).toHaveBeenCalled();
    expect(s.g.load()).toBeUndefined();
    expect(s.y.load()).toBeUndefined();
    await s.close();
  });

  it('goes on after a part that fails, and says what is still there', async () => {
    const s = await server(offline);
    vi.spyOn(s.runtime.app.video, 'wipe').mockImplementation(() => {
      throw new Error('EBUSY');
    });
    const media = vi.spyOn(s.runtime.app.assets, 'wipe');
    const res = await s.wipe();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Dit staat er nog: video's\./);
    expect(media).toHaveBeenCalled();
    expect(s.y.load()).toBeUndefined();
    await s.close();
  });
});

/** Makes asking for approval slow, so two requests really overlap. */
function slowApprovals(ctx: Awaited<ReturnType<typeof startServer>>) {
  const { registry } = ctx.app;
  const execute = registry.execute.bind(registry);
  vi.spyOn(registry, 'execute').mockImplementation((async (...args: Parameters<typeof execute>) => {
    await new Promise((r) => setTimeout(r, 60));
    return execute(...args);
  }) as never);
}

describe('drafts and approvals', () => {
  it('keeps the drafts that worked when a later platform fails, and names the one that did not', async () => {
    class Flaky extends MockModelProvider {
      n = 0;
      override async generate(r: GenerateRequest) {
        if (++this.n === 2) throw new Error('Te druk');
        return super.generate(r);
      }
    }
    const ctx = await startServer({}, { mode: 'demo', providers: { model: new Flaky() } });
    const res = await ctx.call('POST', '/api/marketing/generate', { format: 'social_post', platforms: ['instagram', 'tiktok', 'linkedin'], idea: 'Nieuwe cursus' });
    expect(res.status).toBe(200);
    expect(res.json.drafts.map((d: { brief: { platform: string } }) => d.brief.platform)).toEqual(['instagram', 'linkedin']);
    expect(res.json.failed).toEqual([{ platform: 'tiktok', error: expect.stringContaining('Te druk') }]);
    await ctx.close();
  });

  it('does not delete a draft that waits for approval; double requests make one approval; impossible dates are refused', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const pending = async () => (await ctx.call('GET', '/api/approvals?status=pending')).json as { id: string }[];
    const [draft] = (await ctx.call('POST', '/api/marketing/generate', { format: 'ad', idea: 'Gratis proefles' })).json.drafts;
    slowApprovals(ctx);
    const path = `/api/content/drafts/${draft.id}`;
    const submit = () => ctx.call('POST', `${path}/submit`, { versionId: draft.versions[0].id });
    expect((await Promise.all([submit(), submit()])).map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await pending()).toHaveLength(1);
    expect((await ctx.call('DELETE', path)).status).toBe(409);
    await ctx.call('POST', `/api/approvals/${(await pending())[0].id}/approve`, {});
    expect((await ctx.call('POST', `${path}/schedule`, { date: '2027-02-31', platform: 'instagram' })).status).toBe(400);
    expect((await ctx.call('POST', `${path}/schedule`, { date: '2027-02-28', platform: 'instagram' })).status).toBe(200);
    expect((await ctx.call('DELETE', path)).status).toBe(409);
    await ctx.call('POST', `/api/approvals/${(await pending())[0].id}/reject`, {});
    expect((await ctx.call('DELETE', path)).status).toBeLessThan(300);
    expect((await ctx.call('DELETE', path)).status).toBe(404);
    await ctx.close();
  });

  it('a double click on a code change creates one approval', async () => {
    const ctx = await startServer();
    const change = (await ctx.call('POST', '/api/tools/github.prepare_change', { input: { title: 'README', summary: 'tekst', files: [{ path: 'README.md', action: 'modify', after: '# Nieuw (DEMO DATA)\n', reason: 'duidelijker' }] } })).json.data;
    slowApprovals(ctx);
    const ask = () => ctx.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'docs/readme' });
    expect((await Promise.all([ask(), ask()])).map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await ctx.call('GET', '/api/approvals?status=pending')).json).toHaveLength(1);
    await ctx.close();
  });

  it('knows which days exist', () => {
    expect(['2026-02-31', '2026-02-29', '2028-02-29', '2026-12-31', '2026-13-01', 'x'].map(isRealDate)).toEqual([false, false, true, true, false, false]);
  });
});

describe('jobs and reports', () => {
  it('splitting into too many steps leaves no parts behind', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'Wat moet ik vandaag doen?' });
    const parts = [{ text: 'Wat moet ik vandaag doen?' }, { text: 'zoek naar website' }];
    const plan = vi.spyOn(app.commands, 'plan');
    const real = plan.getMockImplementation();
    expect(real).toBeUndefined();
    const run = await app.commands.plan(parts[0].text);
    plan.mockResolvedValue({ ...run, steps: [run.steps[0], { ...run.steps[0], id: 's2' }] });
    app.usage.updateSettings({ maxStepsPerJob: 3 });
    const before = app.jobs.list().length;
    await expect(app.jobs.split(job.id, parts)).rejects.toThrow(/Samen hebben deze delen 4 stappen/);
    expect(app.jobs.list()).toHaveLength(before);
    app.close();
  });

  it('the marketing report counts its 14 days in local time, also just after midnight', async () => {
    const app = makeApp({}, () => new Date(2027, 5, 10, 0, 30));
    vi.spyOn(app.youtubePlan, 'plan').mockReturnValue([{ date: '2027-06-24', title: 'Laatste dag', stage: 'idea' }, { date: '2027-06-25', title: 'Te laat', stage: 'idea' }] as never);
    const rep = await app.automations.run('marketing-report');
    expect(JSON.stringify(rep)).toMatch(/1 video’s ingepland/);
    app.close();
  });
});
