import { MockModelProvider } from '@sbos/providers';
import { startServer } from './helpers';

type Ctx = Awaited<ReturnType<typeof startServer>>;

class RecordingModel extends MockModelProvider {
  prompts: string[] = [];
  override async generate(request: Parameters<MockModelProvider['generate']>[0]) {
    this.prompts.push(request.prompt);
    return super.generate(request);
  }
}

const upload = (ctx: Ctx, name: string, text: string, category: string) =>
  fetch(`${ctx.base}/api/library/upload?name=${name}&type=text/markdown&category=${category}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: text }).then((r) => r.json());

async function approve(ctx: Ctx, draftId: string) {
  const draft = (await ctx.call('GET', `/api/content/drafts/${draftId}`)).json;
  const submitted = (await ctx.call('POST', `/api/content/drafts/${draftId}/submit`, { versionId: draft.versions.at(-1).id })).json;
  await ctx.call('POST', `/api/approvals/${submitted.approvalId}/approve`, {});
  return (await ctx.call('GET', `/api/content/drafts/${draftId}`)).json;
}

describe('marketing & social media studios', () => {
  it('writes one draft per platform with the Brand files in the prompt, and says which were used', async () => {
    const model = new RecordingModel();
    const ctx = await startServer({}, { mode: 'demo', providers: { model } });
    expect((await ctx.call('GET', '/api/marketing/brand')).json).toMatchObject({ sources: [], chars: 0 });
    const brand = await upload(ctx, 'tone-of-voice.md', 'Doelgroep: starters van 25-35. Tone of voice: nuchter, warm, geen jargon. Kleur: groen.', 'brand');
    await upload(ctx, 'oud.md', 'Niet gebruiken', 'archive');
    expect((await ctx.call('GET', '/api/marketing/brand')).json.sources).toEqual([{ id: brand.entity.id, kind: 'source', title: 'tone-of-voice.md' }]);

    const drafts = (await ctx.call('POST', '/api/marketing/generate', { format: 'social_post', platforms: ['instagram', 'tiktok', 'linkedin'], idea: 'Nieuwe cursus lanceren' })).json.drafts;
    expect(drafts.map((d: { brief: { platform: string } }) => d.brief.platform)).toEqual(['instagram', 'tiktok', 'linkedin']);
    expect(drafts[0]).toMatchObject({ status: 'draft', brand: [{ title: 'tone-of-voice.md' }], brief: { audience: 'Zoals beschreven in de Brand-bestanden' } });
    expect(drafts[0].versions[0].rationale).toMatch(/Merk volgens: tone-of-voice\.md/);
    expect(model.prompts[0]).toMatch(/voor Instagram over: Nieuwe cursus lanceren/);
    expect(model.prompts[0]).toMatch(/Tone of voice: nuchter, warm/);
    expect(model.prompts[1]).toMatch(/Conventies voor dit platform: TikTok/);
    expect(model.prompts.join('\n')).not.toMatch(/Niet gebruiken/);
    await ctx.close();
  });

  it('reuses a draft as variations per platform, and an existing file as new content', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const [campaign] = (await ctx.call('POST', '/api/marketing/generate', { format: 'campaign', idea: 'Zomeractie' })).json.drafts;
    const variants = (await ctx.call('POST', '/api/marketing/repurpose', { draftId: campaign.id, targets: [{ format: 'social_post', platform: 'facebook' }, { format: 'newsletter', platform: 'newsletter' }] })).json;
    expect(variants).toHaveLength(2);
    expect(variants[0]).toMatchObject({ derivedFrom: campaign.id, brief: { format: 'social_post', platform: 'facebook' } });

    const blog = await upload(ctx, 'blog.md', 'Vijf lessen uit ons eerste jaar als bedrijf.', 'content');
    const fromFile = (await ctx.call('POST', '/api/marketing/repurpose', { fileId: blog.entity.id, targets: [{ format: 'short_script', platform: 'youtube' }] })).json;
    expect(fromFile[0]).toMatchObject({ sources: [{ id: blog.entity.id, title: 'blog.md' }], brief: { platform: 'youtube' } });
    expect(fromFile[0].brief.idea).toMatch(/Vijf lessen uit ons eerste jaar/);
    expect((await ctx.call('POST', '/api/marketing/repurpose', { targets: [{ format: 'ad' }] })).status).toBe(400);
    await ctx.close();
  });

  it('export and scheduling need approval first; scheduling goes through the Approval Center and posts nothing', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const [ad] = (await ctx.call('POST', '/api/marketing/generate', { format: 'ad', platforms: ['facebook'], idea: 'Gratis proefles' })).json.drafts;
    expect((await fetch(`${ctx.base}/api/content/drafts/${ad.id}/export`)).status).toBe(409);
    expect((await ctx.call('POST', `/api/content/drafts/${ad.id}/schedule`, { date: '2026-12-20', platform: 'facebook' })).status).toBe(409);

    const approved = await approve(ctx, ad.id);
    expect(approved.status).toBe('approved');
    const file = await fetch(`${ctx.base}/api/content/drafts/${ad.id}/export`);
    expect(file.headers.get('content-disposition')).toMatch(/^attachment; filename="advertentie-/);
    expect(await file.text()).toMatch(/- Kanaal: Facebook/);
    expect((await ctx.call('GET', `/api/content/drafts/${ad.id}`)).json.exports).toHaveLength(1);

    expect((await ctx.call('POST', `/api/content/drafts/${ad.id}/schedule`, { date: '2026-12-01', platform: 'facebook' })).status).toBe(400);
    const waiting = (await ctx.call('POST', `/api/content/drafts/${ad.id}/schedule`, { date: '2026-12-20', platform: 'facebook' })).json;
    expect(waiting.schedule).toMatchObject({ status: 'awaiting_approval', date: '2026-12-20' });
    const request = (await ctx.call('GET', '/api/approvals')).json.find((a: { id: string }) => a.id === waiting.schedule.approvalId);
    expect(request).toMatchObject({ toolName: 'content.schedule' });
    expect(request.preview).toMatch(/Facebook, gepland op 2026-12-20/);

    await ctx.call('POST', `/api/approvals/${waiting.schedule.approvalId}/reject`, { note: 'Liever later' });
    expect((await ctx.call('GET', `/api/content/drafts/${ad.id}`)).json.schedule).toMatchObject({ status: 'rejected', note: 'Liever later' });

    const again = (await ctx.call('POST', `/api/content/drafts/${ad.id}/schedule`, { date: '2026-12-22', platform: 'facebook' })).json;
    await ctx.call('POST', `/api/approvals/${again.schedule.approvalId}/approve`, {});
    const scheduled = (await ctx.call('GET', `/api/content/drafts/${ad.id}`)).json;
    expect(scheduled).toMatchObject({ status: 'approved', schedule: { status: 'scheduled', date: '2026-12-22', platform: 'facebook' } });
    expect(scheduled.publishedAt).toBeUndefined();

    // A new version drops the slot: the calendar only ever holds approved text.
    const revised = (await ctx.call('POST', `/api/content/drafts/${ad.id}/versions`, { feedback: 'Korter graag' })).json;
    expect(revised).toMatchObject({ status: 'draft' });
    expect(revised.schedule).toBeUndefined();
    await ctx.close();
  });
});
