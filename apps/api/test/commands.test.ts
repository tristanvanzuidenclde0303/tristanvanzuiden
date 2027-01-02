import { demoVideoJob, startServer } from './helpers';

const until = async <T>(fn: () => Promise<T>, ok: (v: T) => boolean) => {
  for (let i = 0; i < 50; i++) {
    const v = await fn();
    if (ok(v)) return v;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('timeout');
};

describe('command center: plan, then run', () => {
  it('plans without side effects, then runs and stores the result', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const project = (await ctx.call('POST', '/api/entities', { kind: 'project', title: 'Website' })).json;
    await ctx.call('POST', '/api/entities', { kind: 'idea', title: 'Website in donkere kleuren', relations: [{ targetId: project.id, type: 'relates_to' }] });

    const plan = (await ctx.call('POST', '/api/command/plan', { text: 'Welke ideeën horen bij dit project?', contextId: project.id })).json;
    expect(plan).toMatchObject({
      status: 'planned',
      intent: { key: 'related_ideas' },
      skill: { name: 'idea-organizer', version: '1.1.0' },
      context: { id: project.id, how: 'selected' },
      approval: { required: false },
      steps: [{ tool: 'brain.related_ideas', status: 'pending', policy: 'auto', external: false, requires: [] }],
    });
    expect((await ctx.call('GET', '/api/logs')).json).toEqual([]);

    expect((await ctx.call('POST', `/api/command/runs/${plan.id}/start`)).json.status).toBe('running');
    const done = await until(() => ctx.call('GET', `/api/command/runs/${plan.id}`).then((r) => r.json), (r) => r.status !== 'running');
    expect(done).toMatchObject({ status: 'completed', steps: [{ status: 'done', origin: 'memory' }], result: { origin: 'memory' } });
    expect(done.result.data.ideas).toMatchObject([{ title: 'Website in donkere kleuren', reasons: ['direct gekoppeld', 'noemt "website"'] }]);
    expect((await ctx.call('POST', `/api/command/runs/${plan.id}/start`)).status).toBe(409);
    expect((await ctx.call('GET', '/api/command/runs')).json.map((r: { id: string }) => r.id)).toEqual([plan.id]);
    await ctx.close();
  });

  it('blocks in Live Mode when the model is not configured, and says so before running', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const plan = (await ctx.call('POST', '/api/command/plan', { text: 'Maak een plan voor offline sync' })).json;
    expect(plan.status).toBe('blocked');
    expect(plan.blocked).toMatch(/^Taalmodel is niet geconfigureerd\. Zet MODEL_PROVIDER/);
    expect(plan.steps[0]).toMatchObject({ requires: ['model'], external: true, sends: expect.stringMatching(/taalmodel/) });
    expect((await ctx.call('POST', `/api/command/runs/${plan.id}/start`)).status).toBe(409);
    // reading your own data needs no connection
    expect((await ctx.call('POST', '/api/command/plan', { text: 'Wat moet ik vandaag doen?' })).json.status).toBe('planned');
    await ctx.close();
  });

  it('runs the feature plan and repository commands in Demo Mode, labelled as demo', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const plan = (await ctx.call('POST', '/api/command/plan', { text: 'Maak een plan voor offline sync' })).json;
    expect(plan.uncertainties.join(' ')).toMatch(/DEMO DATA/);
    await ctx.call('POST', `/api/command/runs/${plan.id}/start`);
    const run = await ctx.app.commands.wait(plan.id);
    expect(run).toMatchObject({ status: 'completed', result: { origin: 'demo', links: [{ section: 'brain' }] } });
    const [note] = (await ctx.call('GET', '/api/entities?kind=note')).json;
    expect(note).toMatchObject({ title: 'Plan: offline sync', tags: ['plan', 'concept'] });

    const repo = (await ctx.call('POST', '/api/command', { text: 'Analyseer wat er in mijn repository veranderd is' })).json;
    expect(repo.run.result.data.commits[0].message).toMatch(/^DEMO DATA/);
    await ctx.close();
  });

  it('stops at a step that needs approval and follows the approval', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    // video.render needs approval; drive the service directly with a plan that uses it
    const plan = (await ctx.call('POST', '/api/command/plan', { text: 'taak: iets' })).json;
    const run = ctx.app.store.putDocument('command_runs', {
      ...plan,
      skill: { ...plan.skill, name: 'video-editor' },
      steps: [{ ...plan.steps[0], tool: 'video.render', input: { jobId: demoVideoJob(ctx.app).job.id }, policy: 'approval' }],
    });
    await ctx.call('POST', `/api/command/runs/${run.id}/start`);
    const waiting = await ctx.app.commands.wait(run.id);
    expect(waiting).toMatchObject({ status: 'awaiting_approval', steps: [{ status: 'awaiting_approval' }], result: { links: [{ section: 'approvals' }] } });
    await ctx.call('POST', `/api/approvals/${waiting.steps[0].approvalId}/approve`, {});
    expect((await ctx.call('GET', `/api/command/runs/${run.id}`)).json).toMatchObject({ status: 'completed', steps: [{ status: 'done' }] });
    await ctx.close();
  });

  it('reports a failing step and skips the rest', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const plan = (await ctx.call('POST', '/api/command/plan', { text: 'Welke ideeën horen bij dit project?', contextId: (await ctx.call('POST', '/api/entities', { kind: 'project', title: 'Tijdelijk' })).json.id })).json;
    await ctx.call('DELETE', `/api/entities/${plan.context.id}`);
    await ctx.call('POST', `/api/command/runs/${plan.id}/start`);
    const run = await ctx.app.commands.wait(plan.id);
    expect(run).toMatchObject({ status: 'failed', steps: [{ status: 'failed', error: 'Dat item bestaat niet meer.' }], result: { summary: 'Dat item bestaat niet meer.' } });
    await ctx.close();
  });
});
