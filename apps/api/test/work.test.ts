import { startServer } from './helpers';

type Ctx = Awaited<ReturnType<typeof startServer>>;
const task = async (ctx: Ctx, title: string, extra: Record<string, unknown> = {}) => (await ctx.call('POST', '/api/entities', { kind: 'task', title, status: 'open', ...extra })).json;
const snapshot = async (ctx: Ctx) => JSON.stringify((await ctx.call('GET', '/api/entities?limit=500')).json);

describe('work module', () => {
  it('completing a recurring task creates the next one; a normal task just closes', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const weekly = await task(ctx, 'Weekreview', { meta: { dueDate: '2026-12-17', repeatEvery: 'week' } });
    const { task: done, next } = (await ctx.call('POST', `/api/work/tasks/${weekly.id}/complete`)).json;
    expect(done.status).toBe('done');
    expect(next).toMatchObject({ title: 'Weekreview', status: 'open', meta: { dueDate: '2026-12-24', repeatEvery: 'week', recurrenceOf: weekly.id } });
    // completing twice does not create another one
    expect((await ctx.call('POST', `/api/work/tasks/${weekly.id}/complete`)).json.next).toBeUndefined();
    const once = await task(ctx, 'Eenmalig');
    expect((await ctx.call('POST', `/api/work/tasks/${once.id}/complete`)).json.next).toBeUndefined();
    await ctx.close();
  });

  it('dependencies: add, refuse loops, remove; day plan lists blocked tasks apart', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const offerte = await task(ctx, 'Offerte maken', { priority: 'high' });
    const sturen = await task(ctx, 'Offerte sturen', { meta: { dueDate: '2026-12-17' } });
    await ctx.call('POST', `/api/work/tasks/${sturen.id}/dependencies`, { blockerId: offerte.id });
    const loop = await ctx.call('POST', `/api/work/tasks/${offerte.id}/dependencies`, { blockerId: sturen.id });
    expect(loop.status).toBe(400);
    expect(loop.json.error).toMatch(/kring/);

    const day = (await ctx.call('GET', '/api/work/day?date=2026-12-17')).json;
    expect(day.items.map((p: { task: { title: string } }) => p.task.title)).toEqual(['Offerte maken']);
    expect(day.blocked[0]).toMatchObject({ task: { title: 'Offerte sturen' }, blockedBy: [{ title: 'Offerte maken' }] });

    await ctx.call('POST', `/api/work/tasks/${sturen.id}/dependencies`, { blockerId: offerte.id, remove: true });
    expect((await ctx.call('GET', '/api/work/day?date=2026-12-17')).json.blocked).toEqual([]);
    expect((await ctx.call('GET', '/api/work/week')).json.weekStart).toBe('2026-12-14');
    await ctx.close();
  });

  it('a proposal changes nothing until you accept each change; delete only archives', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const late = await task(ctx, 'Factuur', { meta: { dueDate: '2026-12-10' } });
    const urgent = await task(ctx, 'Belasting', { meta: { dueDate: '2026-12-18' } });
    const before = await snapshot(ctx);

    const proposal = (await ctx.call('POST', '/api/work/proposals', { source: 'rules' })).json;
    expect(proposal).toMatchObject({ origin: 'rules', changes: [{ entityId: late.id, status: 'pending' }, { entityId: urgent.id, fields: { priority: 'high' } }] });
    expect(await snapshot(ctx)).toBe(before);

    const accepted = (await ctx.call('POST', `/api/work/proposals/${proposal.id}/changes/${proposal.changes[0].id}/accept`)).json;
    expect(accepted.changes[0].status).toBe('accepted');
    const { entity } = (await ctx.call('GET', `/api/entities/${late.id}`)).json;
    expect(entity.meta).toMatchObject({ dueDate: '2026-12-10', scheduledFor: '2026-12-17' });
    const [entry] = (await ctx.call('GET', `/api/entities/${late.id}/history`)).json.filter((h: { action: string }) => h.action === 'updated');
    expect(entry.actor).toBe('automation');

    const rejected = (await ctx.call('POST', `/api/work/proposals/${proposal.id}/changes/${proposal.changes[1].id}/reject`)).json;
    expect(rejected.changes[1].status).toBe('rejected');
    expect((await ctx.call('GET', `/api/entities/${urgent.id}`)).json.entity.priority).toBe('none');
    expect((await ctx.call('POST', `/api/work/proposals/${proposal.id}/changes/${proposal.changes[1].id}/accept`)).status).toBe(409);
    await ctx.close();
  });

  it('model proposals: in Live Mode without a model it says so; in Demo Mode they are labelled DEMO DATA', async () => {
    const live = await startServer({}, { mode: 'live' });
    const res = await live.call('POST', '/api/work/proposals', { source: 'model', request: 'Plan mijn week' });
    expect(res.status).toBe(424);
    expect(res.json.error).toMatch(/vaste controle werkt wel zonder model/);
    expect((await live.call('GET', '/api/work/proposals/context')).json.sends).toMatch(/Geen notities of bestanden/);
    await live.close();

    const ctx = await startServer({}, { mode: 'demo' });

    const before = await snapshot(ctx);
    const proposal = (await ctx.call('POST', '/api/work/proposals', { source: 'model', request: 'Plan mijn week' })).json;
    expect(proposal.origin).toBe('demo');
    expect(proposal.summary).toMatch(/DEMO DATA/);
    expect(await snapshot(ctx)).toBe(before);
    const create = proposal.changes.find((c: { op: string }) => c.op === 'create');
    const after = (await ctx.call('POST', `/api/work/proposals/${proposal.id}/changes/${create.id}/accept`)).json;
    const made = (await ctx.call('GET', `/api/entities/${after.changes.find((c: { id: string }) => c.id === create.id).resultId}`)).json.entity;
    expect(made).toMatchObject({ kind: 'task', title: expect.stringMatching(/^DEMO DATA/), tags: ['demo'], source: { origin: 'demo' } });
    await ctx.close();
  });
});
