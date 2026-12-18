import { demoVideoJob, startServer } from './helpers';

describe('HTTP API', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  beforeEach(async () => {
    ctx = await startServer();
  });
  afterEach(async () => {
    await ctx.close();
  });

  it('reports health with the current mode', async () => {
    const { status, json } = await ctx.call('GET', '/api/health');
    expect(status).toBe(200);
    expect(json).toMatchObject({ ok: true, mode: 'demo', demoMode: true });
  });

  it('CRUD for entities with validation and 404s', async () => {
    const created = await ctx.call('POST', '/api/entities', { kind: 'idea', title: 'Podcast', tags: ['content'] });
    expect(created.status).toBe(200);
    const id = created.json.id;
    expect((await ctx.call('GET', `/api/entities?q=pod`)).json).toHaveLength(1);
    expect((await ctx.call('PATCH', `/api/entities/${id}`, { status: 'done' })).json.status).toBe('done');
    expect((await ctx.call('POST', '/api/entities', { kind: 'bogus', title: 'x' })).status).toBe(400);
    expect((await ctx.call('DELETE', `/api/entities/${id}`)).status).toBe(204);
    expect((await ctx.call('GET', `/api/entities/${id}`)).status).toBe(404);
  });

  it('routes commands through skills and tools', async () => {
    const planned = (await ctx.call('POST', '/api/command', { text: 'taak: docs schrijven' })).json;
    expect(planned).toMatchObject({ needsConfirmation: true, run: { status: 'planned' } });
    const { json } = await ctx.call('POST', `/api/command/runs/${planned.run.id}/execute`);
    expect(json.run).toMatchObject({ status: 'completed', intent: { key: 'create_task' }, skill: { name: 'project-manager' }, source: 'voice' });
    expect(json.run.steps).toMatchObject([{ tool: 'tasks.create', status: 'done' }]);
    expect(json.reply).toContain('docs schrijven');
  });

  it('refuses a command when the skill is disabled', async () => {
    await ctx.call('POST', '/api/skills/project-manager/status', { status: 'disabled' });
    const { json } = await ctx.call('POST', '/api/command', { text: 'taak: x' });
    expect(json.run.status).toBe('blocked');
    expect(json.reply).toMatch(/project-manager staat uit/);
    expect((await ctx.call('GET', '/api/entities?kind=task')).json).toEqual([]);
  });

  it('approval flow over HTTP: queue, list, approve, executed', async () => {
    const { job } = demoVideoJob(ctx.app, 'thumbnail');
    const queued = await ctx.call('POST', '/api/tools/video.render', { input: { jobId: job.id }, rationale: 'thumbnail nodig' });
    expect(queued.json.status).toBe('pending_approval');
    const pending = await ctx.call('GET', '/api/approvals?status=pending');
    expect(pending.json).toHaveLength(1);
    const approved = await ctx.call('POST', `/api/approvals/${queued.json.approvalId}/approve`, {});
    expect(approved.json.status).toBe('ok');
    expect((await ctx.call('GET', '/api/approvals?status=executed')).json).toHaveLength(1);
    expect((await ctx.call('GET', '/api/video/jobs')).json).toMatchObject([{ id: job.id, status: 'queued', providerJobId: expect.any(String) }]);
  });

  it('rejecting an approval prevents execution', async () => {
    const { job } = demoVideoJob(ctx.app);
    const queued = await ctx.call('POST', '/api/tools/video.render', { input: { jobId: job.id } });
    await ctx.call('POST', `/api/approvals/${queued.json.approvalId}/reject`, { note: 'nee' });
    expect((await ctx.call('POST', `/api/approvals/${queued.json.approvalId}/approve`, {})).status).toBe(409);
    expect((await ctx.call('GET', '/api/video/jobs')).json).toMatchObject([{ id: job.id, status: 'draft' }]);
  });

  it('content drafts keep every version with its rationale', async () => {
    const draft = await ctx.call('POST', '/api/tools/content.draft', {
      input: { idea: 'Focus', goal: 'Inspireren', audience: 'Makers', style: 'Kort', format: 'x_post' },
    });
    const id = draft.json.data.id;
    const v2 = await ctx.call('POST', `/api/content/drafts/${id}/versions`, { feedback: 'Korter en scherper' });
    expect(v2.json.versions).toHaveLength(2);
    expect(v2.json.versions[1].rationale).toContain('Korter en scherper');
  });

  it('skill proposals are listed but not activated', async () => {
    const res = await ctx.call('POST', '/api/skills/proposals', {
      name: 'podcast-planner',
      description: 'Plant podcastafleveringen.',
      allowedTools: ['memory.search'],
      risk: 'low',
      reason: 'Nieuwe podcast',
    });
    expect(res.json).toMatchObject({ status: 'proposed', source: 'local', version: '0.1.0' });
    const skills = await ctx.call('GET', '/api/skills');
    expect(skills.json.skills.find((s: { name: string }) => s.name === 'podcast-planner')).toMatchObject({ status: 'proposed' });
    expect(skills.json.problems).toEqual([]);
  });

  it('exports data and requires explicit confirmation to wipe', async () => {
    await ctx.call('POST', '/api/entities', { kind: 'note', title: 'n' });
    expect((await ctx.call('GET', '/api/export')).json.entities).toHaveLength(1);
    expect((await ctx.call('DELETE', '/api/data')).status).toBe(400);
    expect((await ctx.call('DELETE', '/api/data?confirm=DELETE-ALL')).status).toBe(200);
    expect((await ctx.call('GET', '/api/export')).json.entities).toHaveLength(0);
  });

  it('stores and clears voice transcripts', async () => {
    await ctx.call('POST', '/api/voice/turns', { transcript: 'hallo', response: 'hoi', responseOrigin: 'demo' });
    expect((await ctx.call('GET', '/api/voice/turns')).json).toHaveLength(1);
    await ctx.call('DELETE', '/api/voice/turns');
    expect((await ctx.call('GET', '/api/voice/turns')).json).toHaveLength(0);
  });

  it('rejects invalid JSON and unknown routes', async () => {
    const res = await fetch(`http://127.0.0.1:${(ctx.server.address() as { port: number }).port}/api/entities`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
    expect(res.status).toBe(400);
    expect((await ctx.call('GET', '/api/nope')).status).toBe(404);
  });
});

describe('HTTP API with token', () => {
  it('requires the bearer token when API_TOKEN is set', async () => {
    const ctx = await startServer({}, 'local-test-token');
    expect((await ctx.call('GET', '/api/health')).status).toBe(401);
    expect((await ctx.call('GET', '/api/health', undefined, { authorization: 'Bearer local-test-token' })).status).toBe(200);
    await ctx.close();
  });
});

describe('demo mode', () => {
  it('seeds only labelled demo data', async () => {
    const ctx = await startServer({ DEMO_MODE: 'true' });
    const entities = (await ctx.call('GET', '/api/entities')).json as { source: { origin: string }; tags: string[] }[];
    expect(entities.length).toBeGreaterThan(0);
    expect(entities.every((e) => e.source.origin === 'demo' && e.tags.includes('demo'))).toBe(true);
    await ctx.close();
  });
});

describe('demo commands', () => {
  it('labels what a demo command stores as DEMO DATA', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const { json } = await ctx.call('POST', '/api/command', { text: 'idee demo-idee', demo: true });
    await ctx.call('POST', `/api/command/runs/${json.run.id}/execute`);
    const [idea] = (await ctx.call('GET', '/api/entities?kind=idea')).json;
    expect(idea.source.origin).toBe('demo');
    expect(idea.tags).toContain('demo');
    await ctx.close();
  });
});
