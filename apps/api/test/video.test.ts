import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app';
import { NOW, demoVideoJob, startServer } from './helpers';

const upload = async (base: string, name: string, data: Buffer, type = 'video/mp4', extra = '') =>
  fetch(`${base}/api/video/assets?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}&duration=12.5${extra}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: new Uint8Array(data),
  });

describe('video studio', () => {
  it('stores uploads on disk, deduplicates them and streams them with Range support', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'sbos-video-'));
    const ctx = await startServer({}, { mode: 'demo', dataDir });
    const bytes = Buffer.from('0123456789'.repeat(100));
    const first = await (await upload(ctx.base, 'Intro clip.mp4', bytes)).json();
    expect(first).toMatchObject({ name: 'Intro clip.mp4', size: 1000, role: 'upload', durationSec: 12.5, origin: 'demo' });
    expect((await (await upload(ctx.base, 'zelfde.mp4', bytes)).json()).id).toBe(first.id);
    expect(readdirSync(join(dataDir, 'demo-video'))).toHaveLength(1);
    expect((await upload(ctx.base, 'x.html', Buffer.from('<script>'), 'text/html')).status).toBe(415);

    const part = await fetch(`${ctx.base}/api/video/assets/${first.id}?inline=1`, { headers: { range: 'bytes=10-19' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 10-19/1000');
    expect(part.headers.get('content-disposition')).toMatch(/^inline;/);
    expect(part.headers.get('content-security-policy')).toContain('sandbox');
    expect(await part.text()).toBe('0123456789');
    const whole = await fetch(`${ctx.base}/api/video/assets/${first.id}`);
    expect(whole.headers.get('content-disposition')).toMatch(/^attachment;/);
    expect((await whole.arrayBuffer()).byteLength).toBe(1000);
    await ctx.close();
  });

  it('keeps an edit plan, validates it, and renders only after approval', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const asset = await (await upload(ctx.base, 'talk.mp4', Buffer.from('video'))).json();
    const project = (await ctx.call('POST', '/api/video/projects', { assetId: asset.id })).json;
    expect(project).toMatchObject({ title: 'talk', edits: { aspect: 'original' } });
    expect((await ctx.call('PATCH', `/api/video/projects/${project.id}`, { edits: { aspect: '9:16', trim: { start: 5, end: 20 } } })).json.error).toMatch(/valt buiten de video/);
    const edits = { aspect: '9:16', trim: { start: 1, end: 6 }, subtitles: { cues: [{ start: 1, end: 3, text: 'Hallo' }], burnIn: false } };
    expect((await ctx.call('PATCH', `/api/video/projects/${project.id}`, { edits, thumbnailAt: 2 })).json.edits).toEqual(edits);
    expect((await ctx.call('DELETE', `/api/video/assets/${asset.id}`)).status).toBe(409);

    const job = (await ctx.call('POST', '/api/video/jobs', { kind: 'edit', projectId: project.id })).json;
    expect(job).toMatchObject({ status: 'draft', provider: 'mock', demo: true, operations: ['trim', 'vertical', 'subtitles'] });
    const waiting = (await ctx.call('POST', `/api/video/jobs/${job.id}/request`, {})).json;
    expect(waiting).toMatchObject({ status: 'awaiting_approval', approvalId: expect.any(String) });
    const approval = (await ctx.call('GET', '/api/approvals?status=pending')).json[0];
    expect(approval).toMatchObject({ toolName: 'video.render', summary: 'Video renderen: Render: talk', risk: 'medium' });
    expect(approval.preview).toMatch(/Trim: 0:01\.0–0:06\.0\nBeeldformaat: 9:16\nOndertitels: 1 regel, als apart ondertitelspoor/);
    expect(approval.preview).toMatch(/Wat naar buiten gaat: DEMO DATA/);
    expect((await ctx.call('DELETE', `/api/video/jobs/${job.id}`)).status).toBe(409);

    await ctx.call('POST', `/api/approvals/${approval.id}/approve`, {});
    let jobs = (await ctx.call('GET', '/api/video/jobs')).json;
    for (let i = 0; i < 5 && jobs[0].status !== 'completed'; i++) jobs = (await ctx.call('GET', '/api/video/jobs')).json;
    expect(jobs[0]).toMatchObject({ status: 'completed', progress: 100, outputUrl: expect.stringMatching(/^demo:\/\//) });
    await ctx.close();
  });

  it('goes back to draft with the reason after a rejection', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const { job } = demoVideoJob(ctx.app);
    const waiting = (await ctx.call('POST', `/api/video/jobs/${job.id}/request`, {})).json;
    await ctx.call('POST', `/api/approvals/${waiting.approvalId}/reject`, { note: 'eerst korter' });
    expect((await ctx.call('GET', '/api/video/jobs')).json[0]).toMatchObject({ status: 'draft', error: 'Afgewezen: eerst korter' });
    expect((await ctx.call('POST', `/api/video/jobs/${job.id}/request`, {})).json.status).toBe('awaiting_approval');
    await ctx.close();
  });

  it('says clearly when Live Mode has no video provider', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const provider = (await ctx.call('GET', '/api/video/provider')).json;
    expect(provider).toMatchObject({ id: 'none', demo: false, check: { state: 'not_configured' } });
    const asset = await (await upload(ctx.base, 'a.mp4', Buffer.from('v'))).json();
    expect(asset.origin).toBe('user');
    const project = (await ctx.call('POST', '/api/video/projects', { assetId: asset.id })).json;
    const res = await ctx.call('POST', '/api/video/jobs', { kind: 'edit', projectId: project.id });
    expect(res.status).toBe(409);
    expect(res.json.error).toMatch(/VIDEO_PROVIDER=ffmpeg/);
    await ctx.close();
  });

  it('marks local renders that were cut off by a restart as failed', () => {
    const app = createApp({ env: {}, mode: 'demo', dbPath: ':memory:', now: () => NOW, seedDemo: false });
    const { job } = demoVideoJob(app);
    app.store.putDocument('video_jobs', { ...job, status: 'processing', providerJobId: 'mock_9' });
    const again = new (app.video.constructor as new (d: unknown) => typeof app.video)({ store: app.store, blobs: app.videoBlobs, provider: app.providers.video, approvals: app.docs.approvals, now: () => NOW, demo: true });
    expect(again.list()[0]).toMatchObject({ status: 'failed', error: expect.stringMatching(/herstart/) });
    app.close();
  });

  it('deletes videos with "Alles wissen"', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'sbos-video-'));
    const ctx = await startServer({}, { mode: 'demo', dataDir });
    await upload(ctx.base, 'a.mp4', Buffer.from('video'));
    await ctx.call('DELETE', '/api/data?confirm=DELETE-ALL');
    expect((await ctx.call('GET', '/api/video/assets')).json).toEqual([]);
    expect(readdirSync(join(dataDir, 'demo-video'))).toEqual([]);
    await ctx.close();
  });
});
