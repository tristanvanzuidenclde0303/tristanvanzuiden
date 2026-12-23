import { SF_REPORT, SF_NO_GUARANTEE, shortReport } from '@sbos/types';
import { createApp } from '../src/app';
import { NOW, startServer } from './helpers';
import { approved, draw, engine, liveApp, scripted, voice, type App } from './shortFactoryHelpers';

const NAMES = { fast: 'claude-haiku-5-5', standard: 'claude-sonnet-5-5', deep: 'claude-opus-5-5' };
/** Wikipedia, as far as the free research needs it. */
const wiki = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (!url.includes('wikipedia.org')) return new Response('', { status: 404 });
  return Response.json({ query: { pages: [{ title: 'Knight', extract: 'A knight fought in 1300. '.repeat(20), fullurl: 'https://en.wikipedia.org/wiki/Knight' }], search: [{ title: 'Knight' }] } });
}) as typeof fetch;

describe('Short Factory in the three modes', () => {
  it('makes one Short in budget mode, says so, and keeps what you asked for', async () => {
    const { app } = liveApp();
    app.usage.updateSettings({ mode: 'budget' });
    const run = await app.shortFactory.create({ order: 'Maak 3 shorts over vreemde ridders' });
    expect(run).toMatchObject({ mode: 'budget', count: 1, wanted: { count: 3 } });
    expect(run.estimate.warnings.join(' ')).toMatch(/één Short per opdracht/);
    const full = await app.shortFactory.setMode(run.id, 'full');
    expect(full).toMatchObject({ mode: 'full', count: 3 });
    expect(full.estimate.high).toBeGreaterThan(run.estimate.high);
    expect(await app.shortFactory.setMode(run.id, 'budget')).toMatchObject({ count: 1 });
    app.close();
  });

  it('uses the cheapest model and free sources in free mode', async () => {
    const { app, asked } = liveApp(undefined, { connectorFetch: wiki });
    app.usage.updateSettings({ mode: 'free' });
    const run = await approved(app, { count: 1 });
    expect(run.error).toBeUndefined();
    expect(asked.length).toBeGreaterThan(2);
    expect(asked.every((r) => r.tier === 'fast')).toBe(true);
    expect(app.usage.records().reduce((n, r) => n + (r.webSearches ?? 0), 0)).toBe(0);
    expect(run.sources.some((s) => /wikipedia/.test(s.url))).toBe(true);
    app.close();
  });

  it('pauses between two steps at the limit, says what is done and what waits, and goes on after that', async () => {
    const { app, asked } = liveApp();
    app.usage.updateSettings({ maxCostPerJobUsd: 0.02 });
    const run = await approved(app);
    expect(run.status).toBe('stopped');
    expect(run.error).toMatch(/€/);
    expect(run.error).toMatch(/Klaar: research.*Wacht: /);
    const before = asked.length;
    app.usage.updateSettings({ maxCostPerJobUsd: 5 });
    await app.shortFactory.resume(run.id);
    const after = await app.shortFactory.idle(run.id);
    expect(after.status).toBe('render');
    expect(asked.length).toBeGreaterThan(before);
    app.close();
  });

  it('ends every Short with a cost check and always asks for approval', async () => {
    const { app } = liveApp();
    const run = await draw(app, await approved(app, { count: 1 }));
    expect(run.shorts[0].checks.find((c) => c.id === 'cost')).toMatchObject({ state: 'ok', detail: expect.stringMatching(/€/) });
    expect(SF_REPORT.map((r) => r.ok)).toEqual(['Productie geslaagd', 'Historische controle geslaagd', 'Audio geslaagd', 'Ondertitels geslaagd', 'Rechtencontrole geslaagd', 'YouTube-metadata geslaagd', 'Kostencontrole geslaagd']);
    expect(shortReport(run.shorts[0])).toHaveLength(SF_REPORT.length);
    expect(SF_NO_GUARANTEE).toBe('Dit is een scenario op basis van huidige gegevens en geen garantie.');
    app.close();
  });
});

describe('jobs and money', () => {
  const live = (): { app: App; asked: ReturnType<typeof scripted>['asked'] } => {
    const { model, asked } = scripted(() => 'Een antwoord.');
    Object.assign(model, { models: NAMES });
    return { app: createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model }, voice, cartoon: engine() }), asked };
  };
  const paid = 'Schrijf een LinkedIn-post over sparen';

  it('pauses a job before a paid step that no longer fits, and nothing is lost', async () => {
    const { app, asked } = live();
    app.usage.updateSettings({ dailyBudgetUsd: 0.0005 });
    const job = await app.jobs.create({ text: paid, start: true });
    await app.jobs.runUntilIdle();
    const leaves = [app.jobs.get(job.id), ...app.jobs.get(job.id).childIds.map((c) => app.jobs.get(c))];
    const stopped = leaves.find((j) => j.status === 'paused')!;
    expect(stopped.log.at(-1)!.text).toMatch(/Gepauzeerd vóór .* Klaar: .* Wacht: /);
    expect(asked).toHaveLength(0);
    expect(app.costLog.list().find((r) => r.id === job.id)).toMatchObject({ status: 'paused', reason: expect.stringMatching(/Gepauzeerd/) });
    app.usage.updateSettings({ dailyBudgetUsd: 20 });
    app.jobs.resume(stopped.id);
    await app.jobs.runUntilIdle();
    expect(asked.length).toBeGreaterThan(0);
    app.close();
  });

  it('never runs more agents at once than allowed, and one job per agent', async () => {
    const { app } = live();
    app.usage.updateSettings({ maxParallelAgents: 1 });
    await app.jobs.create({ text: paid, start: true });
    await app.jobs.create({ text: 'Wat moet ik vandaag doen?', start: true });
    let most = 0;
    const timer = setInterval(() => (most = Math.max(most, app.jobs.list().filter((j) => j.status === 'running' && !j.childIds.length).length)), 1);
    await app.jobs.runUntilIdle();
    clearInterval(timer);
    expect(most).toBeLessThanOrEqual(1);
    expect(app.jobs.list().every((j) => j.status !== 'queued')).toBe(true);
    app.close();
  });
});

describe('connectors, skills and approvals', () => {
  it('tells for each service who sends the bill, what it falls back on, and never a key', async () => {
    const ctx = await startServer({ OPENAI_API_KEY: 'oa-secret-456' }, { mode: 'live' });
    const list = (await ctx.call('GET', '/api/connectors')).json;
    for (const c of list) {
      expect(c.version && c.priceModel && c.fallback).toBeTruthy();
      if (c.paid === 'paid' && c.id !== 'ai-video') expect(c.billing.url).toMatch(/^https:/);
    }
    expect(list.find((c: { id: string }) => c.id === 'openai-images').settings).toContainEqual({ name: 'OPENAI_API_KEY', filled: true });
    expect(JSON.stringify(list)).not.toContain('oa-secret-456');
    expect((await ctx.call('GET', '/api/connectors/model/billing')).json).toMatchObject({ checked: false, text: expect.stringMatching(/betaalpagina/) });
    expect((await ctx.call('GET', '/api/connector-secrets')).json).toMatchObject({ ok: false }); // no project folder in this test
    await ctx.close();
  });

  it('lists seventeen Shorts skills and calls none of them tested without a real Short', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const skills = (await ctx.call('GET', '/api/skills/shorts')).json as { never: string[]; test: { state: string } }[];
    expect(skills).toHaveLength(17);
    expect(skills.every((s) => s.never.length > 0 && s.test.state === 'todo')).toBe(true);
    await ctx.close();
  });

  it('shows costs, service, rights and risks before you approve, and limits trying again', async () => {
    const { model } = scripted();
    Object.assign(model, { models: NAMES, research: async () => Promise.reject(new Error('Zoeken mislukt')) });
    const ctx = await startServer({}, { mode: 'live', providers: { model } });
    const { approvalId: id } = (await ctx.call('POST', '/api/research', { question: 'Trends rond sparen' })).json;
    const card = (await ctx.call('GET', '/api/approvals')).json[0];
    expect(card.check).toMatchObject({ connector: expect.stringMatching(/Webzoeken/), rights: { ok: true } });
    expect(card.check.cost.high).toBeGreaterThan(0);
    expect(card.check.risks.length).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) {
      await ctx.call('POST', `/api/approvals/${id}/approve`, {}, { 'x-cost-ok': '5' });
      const again = await ctx.call('POST', `/api/approvals/${id}/retry`, {});
      expect(again.status).toBe(i < 3 ? 200 : 409);
    }
    await ctx.close();
  });
});
