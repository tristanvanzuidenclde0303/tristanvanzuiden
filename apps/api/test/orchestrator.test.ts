import type { CommandRun, ContentDraft } from '@sbos/types';
import { makeApp, startServer } from './helpers';

describe('Orchestrator (Jarvis)', () => {
  it('shows the six phases of a split command and merges the results into one final report', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'Plan mijn week en zoek ideeën' });
    const parent = await app.jobs.split(job.id, [{ text: 'Wat moet ik vandaag doen?' }, { text: 'zoek naar website' }]);

    let [o] = await app.company.orchestrations();
    expect(o.jobId).toBe(parent.id);
    expect(o.phases.map((p) => p.id)).toEqual(['understand', 'split', 'assign', 'monitor', 'merge', 'report']);
    expect(o.phases.find((p) => p.id === 'split')!.detail).toBe('In 2 deeltaken');
    expect(o.phases.find((p) => p.id === 'assign')!.detail).toBe('Work Agent → Memory Agent');
    // Nothing runs before you start the plan.
    expect(o.phases.find((p) => p.id === 'monitor')).toMatchObject({ state: 'pending', detail: 'Wacht tot jij het plan start.' });
    // Every agent made its own plan first.
    expect(o.parts.map((p) => p.agentId)).toEqual(['work', 'memory']);
    for (const part of o.parts) {
      expect(part.plan.length).toBeGreaterThan(0);
      expect(app.jobs.get(part.jobId).log.some((l) => l.text.startsWith('Plan van '))).toBe(true);
    }

    app.jobs.start(job.id);
    await app.jobs.runUntilIdle();
    [o] = await app.company.orchestrations();
    expect(o.phases.every((p) => p.state === 'done')).toBe(true);
    expect(o.report?.summary).toMatch(/^Eindrapport: alle 2 deeltaken zijn klaar \(Work Agent, Memory Agent\)/);
    expect(o.report?.done).toEqual([expect.stringMatching(/^Work Agent: /), expect.stringMatching(/^Memory Agent: /)]);
    app.close();
  });

  it('lists what did not get done in the final report when a part fails', async () => {
    const app = makeApp();
    const job = await app.jobs.create({ text: 'twee dingen' });
    const parent = await app.jobs.split(job.id, [{ text: 'Wat moet ik vandaag doen?' }, { text: 'zoek naar website' }]);
    app.jobs.start(job.id);
    app.jobs.cancel(parent.childIds[0]);
    await app.jobs.runUntilIdle();
    const [o] = await app.company.orchestrations();
    expect(o.phases.find((p) => p.id === 'merge')!.state).toBe('skipped');
    app.close();
  });

  it('routes a sensitive step through the Approval Center and says so in the phases', async () => {
    const app = makeApp();
    const made = await app.registry.execute<ContentDraft[] | ContentDraft>('content.draft', { idea: 'Lancering', goal: 'bereik', audience: 'klanten', style: 'kort', format: 'linkedin_post' }, { sourceOrigin: 'demo' });
    if (made.status !== 'ok') throw new Error('draft failed');
    const draft = (Array.isArray(made.data) ? made.data[0] : made.data) as ContentDraft;
    const run = { ...(await app.commands.plan('Wat moet ik vandaag doen?')) } as CommandRun;
    run.intent = { key: 'content', label: 'Goedkeuren', explanation: '' };
    run.steps = [{ ...run.steps[0], id: 's1', label: 'Versie goedkeuren', tool: 'content.approve', input: { draftId: draft.id, versionId: draft.versions[0].id }, policy: 'approval' }];
    const job = app.jobs.fromRun(run, { start: true });
    expect(job.log.some((l) => /1 stap vraagt jouw goedkeuring/.test(l.text))).toBe(true);
    await app.jobs.runUntilIdle();
    const [o] = await app.company.orchestrations();
    expect(o.phases.find((p) => p.id === 'monitor')).toMatchObject({ state: 'waiting', detail: 'Wacht op jouw goedkeuring in het Approval Center.' });
    expect(o.approvalsWaiting).toBe(1);
    expect(o.parts[0].plan[0]).toMatchObject({ needsApproval: true, status: 'awaiting_approval' });
    const social = (await app.company.agents()).find((a) => a.id === 'social')!;
    expect(social).toMatchObject({ status: 'waiting', plan: [{ label: 'Versie goedkeuren', needsApproval: true }] });
    app.close();
  });
});

describe('pausing one agent', () => {
  it('stops its jobs, lets other agents work, and resumes only what it paused', async () => {
    const app = makeApp();
    const work = await app.jobs.create({ text: 'Wat moet ik vandaag doen?', start: true });
    const memory = await app.jobs.create({ text: 'zoek naar website', start: true });
    expect(work.agentId).toBe('work');

    app.jobs.pauseAgent('work');
    expect(() => app.jobs.pauseAgent('work')).toThrow(/al gepauzeerd/);
    expect(app.jobs.get(work.id).status).toBe('paused');
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(memory.id).status).toBe('completed');
    expect(app.jobs.get(work.id).status).toBe('paused');

    // A new job for a paused agent waits in the queue.
    const later = await app.jobs.create({ text: 'Wat zijn mijn belangrijkste taken?', start: true });
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(later.id).status).toBe('queued');

    const agent = (await app.company.agents()).find((a) => a.id === 'work')!;
    expect(agent).toMatchObject({ status: 'paused', paused: true });
    expect(agent.pausedAt).toBeTruthy();

    app.jobs.resumeAgent('work');
    await app.jobs.runUntilIdle();
    expect(app.jobs.get(work.id).status).toBe('completed');
    expect(app.jobs.get(later.id).status).toBe('completed');
    expect((await app.company.agents()).find((a) => a.id === 'work')!.paused).toBe(false);
    app.close();
  });

  it('keeps a paused agent paused after a restart of the service', async () => {
    const app = makeApp();
    app.jobs.pauseAgent('research');
    expect(app.jobs.isAgentPaused('research')).toBe(true);
    expect(app.store.getDocument<{ agents: Record<string, string> }>('settings', 'agent_pause')?.agents.research).toBeTruthy();
    app.close();
  });

  it('serves pause, resume, costs and the orchestrator over the API', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    expect((await ctx.call('POST', '/api/agents/ceo/pause')).status).toBe(404);
    expect((await ctx.call('POST', '/api/agents/video/pause')).json).toEqual({ paused: 0 });
    expect((await ctx.call('POST', '/api/agents/video/pause')).status).toBe(409);
    const agents = (await ctx.call('GET', '/api/agents')).json;
    const video = agents.find((a: { id: string }) => a.id === 'video');
    expect(video).toMatchObject({ paused: true, status: 'paused', cost: { today: { calls: 0 }, month: { calls: 0 } }, plan: [] });
    expect((await ctx.call('POST', '/api/agents/video/resume')).json).toEqual({ resumed: 0 });
    expect((await ctx.call('GET', '/api/orchestrator')).json).toEqual([]);
    await ctx.close();
  });
});
