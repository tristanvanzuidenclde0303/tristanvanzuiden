import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { GenerateRequest, ModelProvider } from '@sbos/providers';
import { AnthropicModelProvider, DEFAULT_TIER_MODELS } from '@sbos/providers';
import { TOOL_NAMES } from '@sbos/types';
import { createApp } from '../src/app';
import { withUsage } from '../src/services/usage';
import { NOW, makeApp, startServer } from './helpers';

/** A real-looking model that reports tokens, so costs and limits apply. */
function fakeModel(tokens = { inputTokens: 1000, outputTokens: 500 }) {
  const calls: GenerateRequest[] = [];
  const model: ModelProvider = {
    id: 'fake',
    demo: false,
    check: async () => ({ state: 'connected', id: 'fake', detail: 'ok' }),
    async generate(req) {
      calls.push(req);
      const id = req.tier === 'fast' ? 'claude-haiku-5-5' : req.tier === 'deep' ? 'claude-opus-5-5' : 'claude-sonnet-5-5';
      return { text: 'antwoord', model: id, demo: false, usage: tokens };
    },
  };
  return { model, calls };
}

const liveApp = (env: Record<string, string> = {}, tokens?: { inputTokens: number; outputTokens: number }) => {
  const fake = fakeModel(tokens);
  const app = createApp({ env, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model: fake.model } });
  app.usage.updateSettings({ mode: 'full' });
  return { app, calls: fake.calls };
};

describe('model choice per task', () => {
  it('uses Haiku, Sonnet and Opus by default, and keeps ANTHROPIC_MODEL for the deep tier', () => {
    expect(DEFAULT_TIER_MODELS).toEqual({ fast: 'claude-haiku-5-5', standard: 'claude-sonnet-5-5', deep: 'claude-opus-5-5' });
    expect(new AnthropicModelProvider({ apiKey: 'x' }).models).toEqual(DEFAULT_TIER_MODELS);
    expect(new AnthropicModelProvider({ apiKey: 'x', model: 'claude-opus-5', models: { fast: 'claude-haiku-4-5' } }).models).toEqual({ fast: 'claude-haiku-4-5', standard: 'claude-sonnet-5-5', deep: 'claude-opus-5' });
  });

  it('gives every model call in the code a task weight', () => {
    const roots = ['../../packages/agent-core/src', '../../packages/providers/src', 'src'].map((r) => join(__dirname, '..', r));
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith('.ts') && files.push(join(d, f))));
    roots.forEach(walk);
    const missing: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/model\.generate\(\{([\s\S]{0,400})/g)) if (!/tier:/.test(m[1].split('\n').slice(0, 3).join('\n'))) missing.push(f);
    }
    expect(missing).toEqual([]);
  });

  it('runs complex work on Sonnet when Opus is switched off', async () => {
    const { app, calls } = liveApp();
    await app.providers.model.generate({ prompt: 'x', tier: 'deep' });
    app.usage.updateSettings({ allowDeepModel: false });
    await app.providers.model.generate({ prompt: 'x', tier: 'deep' });
    await app.providers.model.generate({ prompt: 'x', tier: 'fast' });
    expect(calls.map((c) => c.tier)).toEqual(['deep', 'standard', 'fast']);
    app.close();
  });
});

describe('cost limits', () => {
  it('warns at 50, 80 and 100% and refuses new calls at the limit', async () => {
    // Sonnet: 1000 in + 500 out = $0.007 per call
    const { app } = liveApp({ MODEL_DAILY_BUDGET_USD: '0.02' });
    const call = () => app.providers.model.generate({ prompt: 'x' });
    await call();
    expect(app.usage.overview().dailyLevel).toBe(0);
    await call();
    expect(app.usage.overview().dailyLevel).toBe(50);
    let warnings = (await app.company.overview()).warnings.map((w) => `${w.level}: ${w.text}`);
    expect(warnings).toContainEqual(expect.stringMatching(/^info: 50% van je dagbudget/));
    await call();
    expect(app.usage.overview().dailyLevel).toBe(100);
    await expect(call()).rejects.toThrow(/budget is op/);
    warnings = (await app.company.overview()).warnings.map((w) => `${w.level}: ${w.text}`);
    expect(warnings).toContainEqual(expect.stringMatching(/^error: Je dagbudget/));
    // Raising the limit in the app beats .env; null means no limit at all.
    app.usage.updateSettings({ dailyBudgetUsd: 1 });
    expect(app.usage.overview().dailyLevel).toBe(0);
    app.usage.updateSettings({ dailyBudgetUsd: null });
    expect(app.usage.settings().dailyBudgetUsd).toBeUndefined();
    await call();
    app.close();
  });

  it('counts per model and per agent', async () => {
    const { app } = liveApp();
    await withUsage({ agentId: 'code', purpose: 't' }, () => app.providers.model.generate({ prompt: 'x', tier: 'deep' }));
    await app.providers.model.generate({ prompt: 'x', tier: 'fast' });
    const o = app.usage.overview();
    expect(o.byModel.map((m) => m.model).sort()).toEqual(['claude-haiku-5-5', 'claude-opus-5-5']);
    expect(o.byAgent.map((a) => a.agentId)).toEqual(['code', 'other']);
    app.close();
  });

  it('stops a job at its token limit and never asks for more than is left', async () => {
    const { app, calls } = liveApp({}, { inputTokens: 1500, outputTokens: 600 });
    app.usage.updateSettings({ maxTokensPerJob: 5000 });
    const run = (n: number) => withUsage({ jobId: 'job_t', purpose: 't' }, () => app.providers.model.generate({ prompt: String(n), maxTokens: 16000 }));
    await run(1);
    await run(2);
    expect(calls[1].maxTokens).toBe(5000 - 2100);
    await run(3);
    expect(calls[2].maxTokens).toBe(800);
    await expect(run(4)).rejects.toThrow(/tokenlimiet per taak/);
    expect(calls).toHaveLength(3);
    app.close();
  });

  it('refuses a plan or split with more steps than allowed', async () => {
    const app = makeApp();
    app.usage.updateSettings({ maxStepsPerJob: 1 });
    const job = await app.jobs.create({ text: 'twee dingen' });
    await expect(app.jobs.split(job.id, [{ text: 'Wat moet ik vandaag doen?' }, { text: 'zoek naar website' }])).rejects.toThrow(/Maximaal 1 delen/);
    app.usage.updateSettings({ maxStepsPerJob: 2 });
    const ok = await app.jobs.split(job.id, [{ text: 'Wat moet ik vandaag doen?' }, { text: 'zoek naar website' }]);
    expect(ok.childIds).toHaveLength(2);
    app.close();
  });
});

describe('global pause', () => {
  it('stops model calls, the queue and automations until you resume', async () => {
    const { app, calls } = liveApp();
    app.usage.setPaused(true);
    await expect(app.providers.model.generate({ prompt: 'x' })).rejects.toThrow(/pauze/);
    expect(calls).toHaveLength(0);
    await expect(app.automations.run('daily-briefing')).rejects.toThrow(/pauze/);
    app.close();

    const demo = makeApp();
    const job = await demo.jobs.create({ text: 'Wat moet ik vandaag doen?', start: true });
    demo.usage.setPaused(true);
    await demo.jobs.runUntilIdle();
    expect(demo.jobs.get(job.id).status).toBe('queued');
    expect((await demo.company.overview()).warnings[0].text).toMatch(/pauze/);
    demo.usage.setPaused(false);
    await demo.jobs.runUntilIdle();
    expect(demo.jobs.get(job.id).status).toBe('completed');
    demo.close();
  });

  it('serves the pause and limits over HTTP, with strict validation', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    expect((await ctx.call('POST', '/api/costs/pause', { paused: true })).json).toMatchObject({ paused: true });
    expect((await ctx.call('GET', '/api/usage')).json.settings.paused).toBe(true);
    expect((await ctx.call('POST', '/api/costs/pause', { paused: false })).json.paused).toBe(false);
    expect((await ctx.call('PATCH', '/api/costs/settings', { dailyBudgetUsd: 5, maxStepsPerJob: 4 })).json).toMatchObject({ dailyBudgetUsd: 5, maxStepsPerJob: 4 });
    expect((await ctx.call('PATCH', '/api/costs/settings', { maxStepsPerJob: 0 })).status).toBe(400);
    expect((await ctx.call('PATCH', '/api/costs/settings', { paused: true })).status).toBe(400);
    expect((await ctx.call('PATCH', '/api/costs/settings', { autoReload: true })).status).toBe(400);
    expect((await ctx.call('GET', '/api/costs/records')).json).toEqual([]);
    await ctx.close();
  });
});

describe('automations stay bounded', () => {
  it('are off by default and stop at the daily maximum', async () => {
    const app = makeApp();
    expect(app.automations.list().every((a) => !a.enabled)).toBe(true);
    expect(app.automations.scheduler()).toMatchObject({ enabled: false, running: false });
    app.usage.updateSettings({ maxAutomationRunsPerDay: 1 });
    await app.automations.run('daily-briefing');
    await expect(app.automations.run('daily-briefing')).rejects.toThrow(/maximum is 1 per dag/);
    app.close();
  });
});

describe('tool and skill registry', () => {
  it('puts every tool under a connection, with one of the five statuses', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const entries = (await ctx.call('GET', '/api/tool-registry')).json as { id: string; status: string; tools: { name: string }[]; agents: string[] }[];
    const covered = new Set(entries.flatMap((e) => e.tools.map((t) => t.name)));
    expect(TOOL_NAMES.filter((t) => !covered.has(t))).toEqual([]);
    for (const e of entries) expect(['connected', 'not_connected', 'permission', 'error', 'read_only']).toContain(e.status);
    const by = Object.fromEntries(entries.map((e) => [e.id, e]));
    expect(by.web.status).toBe('not_connected');
    expect(by.trading.status).toBe('not_connected');
    expect(by.voice.status).toBe('permission');
    expect(by.model.status).toBe('not_connected'); // no key in this test
    expect(by.github.agents).toContain('code');
    await ctx.close();
  });

  it('marks shipped skills as trusted, with no packages and the agents that use them', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const skills = (await ctx.call('GET', '/api/skills/registry')).json as { name: string; trust: string; agents: string[]; requirements: { packages: string[]; files: string[] } }[];
    expect(skills.length).toBeGreaterThan(5);
    expect(skills.every((s) => s.trust === 'trusted' && s.requirements.packages.length === 0)).toBe(true);
    expect(skills.find((s) => s.name === 'trading-analyst')?.agents).toEqual(['trading']);
    expect(skills.find((s) => s.name === 'code-reviewer')?.requirements.files[0]).toMatch(/^skills\/code-reviewer\//);
    await ctx.close();
  });
});
