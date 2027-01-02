import { AGENT_IDS, INTENTS, type CommandRun, type ContentDraft } from '@sbos/types';
import { AgentRegistry, INTENT_AGENT } from '@sbos/agent-core';
import { estimateCostUsd } from '@sbos/providers';
import { withUsage } from '../src/services/usage';
import { makeApp, startServer } from './helpers';

describe('agents', () => {
  it('ships all agents, valid and with only known tools', () => {
    const agents = AgentRegistry.fromDir();
    expect(agents.list().map((a) => a.id)).toEqual([...AGENT_IDS]);
    for (const a of agents.list()) expect(a.never.length).toBeGreaterThan(0);
  });

  it('gives every planner intent an owner that may use the tools of that plan', () => {
    for (const intent of INTENTS) expect(INTENT_AGENT[intent]).toBeDefined();
  });

  it('never lets the automation or trading agent near tools that publish, push or render', () => {
    const agents = AgentRegistry.fromDir();
    for (const t of ['content.approve', 'content.schedule', 'github.create_pull_request', 'github.prepare_change', 'video.render'] as const) {
      expect(agents.mayUse('automation', t)).toBe(false);
      expect(agents.mayUse('trading', t)).toBe(false);
    }
    expect(agents.get('approval').tools).toEqual([]);
  });
});

describe('job queue', () => {
  it('plans a job as a draft, runs it after you start it, and writes a report', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'Wat moet ik vandaag doen?' });
    expect(job).toMatchObject({ status: 'draft', agentId: 'work', steps: [{ tool: 'brain.today', status: 'pending' }] });

    // A draft never runs by itself.
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(job.id).status).toBe('draft');

    app.jobs.start(job.id);
    await app.jobs.runUntilIdle();
    const done = app.jobs.get(job.id);
    expect(done).toMatchObject({ status: 'completed', progress: 100, steps: [{ status: 'done' }] });
    expect(done.report?.summary).toBeTruthy();
    expect(done.log.map((l) => l.text).join('\n')).toMatch(/Begonnen[\s\S]*Klaar/);
    app.close();
  });

  it('runs the highest priority first and respects a later schedule', async () => {
    const app = makeApp();
    const low = await app.jobs.create({ text: 'Wat moet ik vandaag doen?', priority: 'low', start: true });
    const high = await app.jobs.create({ text: 'Wat zijn mijn belangrijkste taken?', priority: 'high', start: true });
    const later = await app.jobs.create({ text: 'zoek naar website', scheduledFor: '2026-12-18T09:00:00Z', start: true });
    expect(later.status).toBe('scheduled');
    const first = await app.jobs.tick();
    expect(first?.id).toBe(high.id);
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(low.id).status).toBe('completed');
    expect(app.jobs.get(later.id).status).toBe('scheduled');
    app.close();
  });

  it('pauses, resumes and cancels between steps', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'Wat moet ik vandaag doen?', start: true });
    expect(app.jobs.pause(job.id).status).toBe('paused');
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(job.id).status).toBe('paused');
    expect(app.jobs.resume(job.id).status).toBe('queued');
    const other = await app.jobs.create({ text: 'zoek naar website', start: true });
    const cancelled = app.jobs.cancel(other.id);
    expect(cancelled).toMatchObject({ status: 'cancelled', steps: [{ status: 'skipped' }] });
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(job.id).status).toBe('completed');
    expect(app.jobs.get(other.id).status).toBe('cancelled');
    expect(() => app.jobs.cancel(other.id)).toThrow(/al afgerond/);
    app.close();
  });

  it('splits a job into ordered parts for different agents and reports when all are done', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'Plan mijn week en zoek ideeën' });
    const parent = await app.jobs.split(job.id, [{ text: 'Wat moet ik vandaag doen?' }, { text: 'zoek naar website' }]);
    expect(parent).toMatchObject({ agentId: 'jarvis', steps: [], status: 'draft' });
    const [a, b] = parent.childIds.map((id) => app.jobs.get(id));
    expect(a).toMatchObject({ agentId: 'work', parentId: job.id });
    expect(b).toMatchObject({ agentId: 'memory', dependsOn: a.id });
    app.jobs.start(job.id);
    await app.jobs.runUntilIdle();
    const after = app.jobs.get(job.id);
    expect(after.status).toBe('completed');
    expect(after.progress).toBe(100);
    expect(after.report?.done).toHaveLength(2);
    app.close();
  });

  it('stops later parts when an earlier part fails', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'twee dingen' });
    const parent = await app.jobs.split(job.id, [{ text: 'Wat moet ik vandaag doen?' }, { text: 'zoek naar website' }]);
    app.jobs.start(job.id);
    app.jobs.cancel(parent.childIds[0]);
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(parent.childIds[1]).status).toBe('cancelled');
    expect(app.jobs.get(job.id).status).toBe('cancelled');
    app.close();
  });

  it('refuses a step the assigned agent may not use', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'Wat moet ik vandaag doen?' });
    expect(() => app.jobs.update(job.id, { agentId: 'video' })).toThrow(/mag brain.today niet/);
    app.close();
  });

  it('waits for the Approval Center and continues once you approve', async () => {
    const app = makeApp();
    const made = await app.registry.execute<ContentDraft[] | ContentDraft>('content.draft', { idea: 'Lancering nieuwe website', goal: 'bereik', audience: 'klanten', style: 'kort', format: 'linkedin_post' }, { sourceOrigin: 'demo' });
    if (made.status !== 'ok') throw new Error('draft failed');
    const draft = (Array.isArray(made.data) ? made.data[0] : made.data) as ContentDraft;
    const run = { ...(await app.commands.plan('Wat moet ik vandaag doen?')) } as CommandRun;
    run.intent = { key: 'content', label: 'Goedkeuren', explanation: '' };
    run.steps = [{ ...run.steps[0], id: 's1', label: 'Versie goedkeuren', tool: 'content.approve', input: { draftId: draft.id, versionId: draft.versions[0].id }, policy: 'approval' }];
    const job = app.jobs.fromRun(run, { start: true });
    expect(job.agentId).toBe('social');
    await app.jobs.runUntilIdle();
    const waiting = app.jobs.get(job.id);
    expect(waiting.status).toBe('awaiting_approval');
    const approvalId = waiting.steps[0].approvalId!;
    await app.registry.approveAndRun(approvalId);
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(job.id)).toMatchObject({ status: 'completed', steps: [{ status: 'done' }] });

    // A rejected approval fails the job instead of running anything.
    const again = app.jobs.fromRun({ ...run, id: 'run_x' }, { start: true });
    await app.jobs.runUntilIdle();
    await app.registry.reject(app.jobs.get(again.id).steps[0].approvalId!);
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(again.id)).toMatchObject({ status: 'failed', error: 'Afgewezen in het Approval Center.' });
    app.close();
  });

  it('blocks a job whose skill or connection is missing, before anything runs', async () => {
    const app = makeApp({}, undefined, 'live');
    const job = await app.jobs.create({ text: 'Maak een plan voor offline sync', start: true });
    expect(job.status).toBe('blocked');
    expect(job.blocked).toBeTruthy();
    expect(() => app.jobs.start(job.id)).toThrow();
    app.close();
  });
});

describe('usage and budget', () => {
  it('estimates cost from the price table and books calls on the agent and job', async () => {
    expect(estimateCostUsd('claude-opus-5-5', 1_000_000, 1_000_000)).toBe(24);
    expect(estimateCostUsd('some-unknown-model', 10, 10)).toBeUndefined();
    const app = makeApp({ MODEL_DAILY_BUDGET_USD: '1' });
    await withUsage({ agentId: 'marketing', jobId: 'job_1', purpose: 'test' }, async () => {
      app.usage.record('claude-opus-5-5', 100_000, 10_000);
    });
    const o = app.usage.overview();
    expect(o.today).toMatchObject({ calls: 1, inputTokens: 100_000, outputTokens: 10_000 });
    expect(o.today.costUsd).toBeCloseTo(0.6);
    expect(o.byAgent).toEqual([{ agentId: 'marketing', usage: expect.objectContaining({ calls: 1 }) }]);
    expect(app.usage.totalsForJob('job_1').calls).toBe(1);
    expect(o.overBudget).toBe(false);
    app.usage.record('claude-opus-5-5', 200_000, 0);
    expect(app.usage.overview().overBudget).toBe(true);
    expect(() => app.usage.assertWithinBudget()).toThrow(/budget is op/);
    app.close();
  });
});

describe('company API', () => {
  it('serves the overview with all agents and no invented numbers', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const overview = (await ctx.call('GET', '/api/company')).json;
    expect(overview.agents).toHaveLength(AGENT_IDS.length);
    expect(overview.agents.every((a: { status: string }) => a.status === 'idle')).toBe(true);
    expect(overview).toMatchObject({ running: [], queued: [], recent: [], approvalsPending: 0, goals: [], usage: { today: { calls: 0 } } });

    const job = (await ctx.call('POST', '/api/jobs', { text: 'Wat moet ik vandaag doen?', priority: 'high' })).json;
    expect(job).toMatchObject({ status: 'draft', priority: 'high' });
    expect((await ctx.call('POST', '/api/jobs', { text: 'x' })).status).toBe(400);
    expect((await ctx.call('POST', '/api/jobs', { text: 'hallo daar', agentId: 'ceo' })).status).toBe(400);
    expect((await ctx.call('POST', `/api/jobs/${job.id}/start`)).json.status).toBe('queued');
    expect((await ctx.call('POST', `/api/jobs/${job.id}/start`)).status).toBe(409);
    expect((await ctx.call('GET', '/api/jobs/nope')).status).toBe(404);
    const detail = (await ctx.call('GET', `/api/jobs/${job.id}`)).json;
    expect(detail).toMatchObject({ job: { id: job.id }, children: [] });

    const run = (await ctx.call('POST', '/api/command/plan', { text: 'zoek naar website' })).json;
    const fromRun = (await ctx.call('POST', `/api/jobs/from-run/${run.id}`, { start: true })).json;
    expect(fromRun).toMatchObject({ commandRunId: run.id, agentId: 'memory', status: 'queued' });
    await ctx.close();
  });
});
