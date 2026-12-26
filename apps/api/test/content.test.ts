import { startServer } from './helpers';

const brief = { idea: 'Lancering', goal: 'Bekendheid', audience: 'Makers', style: 'Direct', format: 'content_calendar' };

describe('content studio', () => {
  it('keeps sources, versions and the approval state, and never publishes by itself', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const project = (await ctx.call('POST', '/api/entities', { kind: 'project', title: 'Second Brain OS' })).json;
    const draft = (await ctx.call('POST', '/api/tools/content.draft', { input: { ...brief, sourceIds: [project.id, 'missing'] } })).json.data;
    expect(draft).toMatchObject({ status: 'draft', sources: [{ id: project.id, kind: 'project', title: 'Second Brain OS' }] });
    expect(draft.versions[0].structure.type).toBe('calendar');

    // a calendar row becomes its own draft, linked back to the calendar
    const row = draft.versions[0].structure.items[0];
    const child = (await ctx.call('POST', '/api/tools/content.draft', { input: { ...brief, idea: row.topic, format: row.format, derivedFrom: draft.id } })).json.data;
    expect(child).toMatchObject({ derivedFrom: draft.id, brief: { format: 'linkedin_post' } });

    // brief change, then submit for approval
    const v2 = (await ctx.call('POST', `/api/content/drafts/${draft.id}/versions`, { brief: { style: 'Speels' } })).json;
    expect(v2.versions).toHaveLength(2);
    expect(v2.versions[1]).toMatchObject({ kind: 'brief_change', brief: { style: 'Speels' } });
    expect((await ctx.call('PATCH', `/api/content/drafts/${draft.id}`, { status: 'published' })).status).toBe(409);

    const submitted = (await ctx.call('POST', `/api/content/drafts/${draft.id}/submit`, { versionId: v2.versions[1].id })).json;
    expect(submitted).toMatchObject({ status: 'awaiting_approval', approvalId: expect.any(String) });
    const approval = (await ctx.call('GET', '/api/approvals?status=pending')).json[0];
    expect(approval).toMatchObject({ id: submitted.approvalId, toolName: 'content.approve', risk: 'low' });
    expect(approval.preview).toMatch(/Contentkalender, versie 2\n.*\n.*\nToon: Speels/);
    expect((await ctx.call('POST', `/api/content/drafts/${draft.id}/versions`, { feedback: 'korter' })).status).toBe(409);
    expect((await ctx.call('POST', `/api/content/drafts/${draft.id}/submit`, { versionId: v2.versions[1].id })).status).toBe(409);

    await ctx.call('POST', `/api/approvals/${approval.id}/approve`, {});
    const approved = (await ctx.call('GET', `/api/content/drafts/${draft.id}`)).json;
    expect(approved).toMatchObject({ status: 'approved', approvedVersionId: v2.versions[1].id });

    const published = (await ctx.call('PATCH', `/api/content/drafts/${draft.id}`, { status: 'published' })).json;
    expect(published).toMatchObject({ status: 'published', publishedAt: expect.any(String) });
    await ctx.close();
  });

  it('shows a rejection with its reason, and allows a new version after it', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const draft = (await ctx.call('POST', '/api/tools/content.draft', { input: { ...brief, format: 'x_post' } })).json.data;
    const submitted = (await ctx.call('POST', `/api/content/drafts/${draft.id}/submit`, { versionId: draft.versions[0].id })).json;
    await ctx.call('POST', `/api/approvals/${submitted.approvalId}/reject`, { note: 'Te formeel' });
    const list = (await ctx.call('GET', '/api/content/drafts')).json;
    expect(list[0]).toMatchObject({ status: 'rejected', decisionNote: 'Te formeel' });
    const manual = (await ctx.call('POST', `/api/content/drafts/${draft.id}/versions`, { text: '1/ Losser\n2/ Korter' })).json;
    expect(manual).toMatchObject({ status: 'draft' });
    expect(manual.versions[1]).toMatchObject({ kind: 'manual', source: { origin: 'demo' }, structure: { type: 'thread' } });
    expect((await ctx.call('POST', `/api/content/drafts/${draft.id}/versions`, {})).status).toBe(400);
    await ctx.close();
  });

  it('cannot write a draft in Live Mode without a model', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const res = await ctx.call('POST', '/api/tools/content.draft', { input: brief });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatch(/niet geconfigureerd/i);
    expect((await ctx.call('GET', '/api/content/drafts')).json).toEqual([]);
    await ctx.close();
  });
});
