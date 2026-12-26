import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from './helpers';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const post = (base: string, path: string, data: Buffer) => fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(data) });

describe('video studio with FFmpeg (only runs when ffmpeg is installed)', () => {
  it('checks layers, renders separate 9:16 clips with a text layer and burned-in subtitles after approval, and cleans up', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sbos-vff-'));
    const src = join(dir, 'in.mp4');
    const png = join(dir, 'layer.png');
    spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=duration=4:size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=duration=4', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', src]);
    spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=white@0.8:s=300x60,format=rgba', '-frames:v', '1', png]);
    const ctx = await startServer({ VIDEO_PROVIDER: 'ffmpeg' }, { mode: 'live', dataDir: mkdtempSync(join(tmpdir(), 'sbos-vffd-')) });

    expect((await ctx.call('GET', '/api/video/provider')).json).toMatchObject({ id: 'ffmpeg', check: { state: 'connected' } });
    const asset = await (await post(ctx.base, '/api/video/assets?name=talk.mp4&type=video%2Fmp4&duration=4', readFileSync(src))).json();
    expect((await post(ctx.base, '/api/video/layers', Buffer.from('<svg/>'))).status).toBe(415);
    const { sha256 } = await (await post(ctx.base, '/api/video/layers', readFileSync(png))).json();

    const project = (await ctx.call('POST', '/api/video/projects', { assetId: asset.id })).json;
    const edits = {
      aspect: '9:16',
      clipMode: 'separate',
      clips: [{ start: 0, end: 1.5 }, { start: 2, end: 3.5 }],
      subtitles: { cues: [{ start: 0.5, end: 2.5, text: 'Hallo' }], burnIn: true },
      overlays: [{ id: 't1', text: 'Kijk dit', position: 'top', size: 'l', style: 'box', color: 'yellow', onThumbnail: true }],
    };
    expect((await ctx.call('PATCH', `/api/video/projects/${project.id}`, { edits, description: 'Over sparen.', thumbnailAt: 1 })).json).toMatchObject({ edits, description: 'Over sparen.' });

    const text = { sha256, kind: 'text', x: 0.5, y: 0.14, timeBase: 'output', onThumbnail: true };
    const sub = { sha256, kind: 'subtitle', x: 0.5, y: 0.72, timeBase: 'source', start: 0.5, end: 2.5 };
    expect((await ctx.call('POST', '/api/video/jobs', { kind: 'edit', projectId: project.id, layers: [text], designWidth: 1080 })).json.error).toMatch(/ingebrande ondertitels/);
    expect((await ctx.call('POST', '/api/video/jobs', { kind: 'edit', projectId: project.id, layers: [{ ...text, sha256: 'a'.repeat(64) }, sub] })).status).toBe(409);
    const job = (await ctx.call('POST', '/api/video/jobs', { kind: 'edit', projectId: project.id, layers: [text, sub], designWidth: 1080 })).json;
    expect(job).toMatchObject({ status: 'draft', provider: 'ffmpeg', operations: ['separate_clips', 'vertical', 'subtitles', 'text_overlay'] });

    const waiting = (await ctx.call('POST', `/api/video/jobs/${job.id}/request`, {})).json;
    const approval = (await ctx.call('GET', '/api/approvals?status=pending')).json[0];
    expect(approval.preview).toMatch(/Elke clip wordt een aparte video \(2 bestanden\)[\s\S]*ingebrand in het beeld\nTekstlagen: 1/);
    expect(approval.preview).toMatch(/Lokaal met FFmpeg\. Er gaat niets naar buiten\./);
    expect(waiting.status).toBe('awaiting_approval');
    // Nothing runs before approval.
    expect((await ctx.call('GET', '/api/video/jobs')).json[0].status).toBe('awaiting_approval');

    await ctx.call('POST', `/api/approvals/${approval.id}/approve`, {});
    let done = (await ctx.call('GET', '/api/video/jobs')).json[0];
    for (let i = 0; i < 300 && done.status !== 'completed' && done.status !== 'failed'; i++) {
      await new Promise((r) => setTimeout(r, 100));
      done = (await ctx.call('GET', '/api/video/jobs')).json[0];
    }
    expect(done.error).toBeUndefined();
    expect(done).toMatchObject({ status: 'completed', progress: 100 });
    const assets = (await ctx.call('GET', '/api/video/assets')).json as { id: string; name: string; role: string; origin: string }[];
    const outputs = done.outputAssetIds.map((id: string) => assets.find((a) => a.id === id)!);
    expect(outputs.map((a: { name: string }) => a.name)).toEqual(['talk-clip1-9x16.mp4', 'talk-clip1.srt', 'talk-clip2-9x16.mp4', 'talk-clip2.srt']);
    expect(outputs[0].origin).toBe('user');
    const file = await fetch(`${ctx.base}/api/video/assets/${outputs[0].id}`);
    expect(file.headers.get('content-disposition')).toMatch(/^attachment;/);
    expect((await file.arrayBuffer()).byteLength).toBeGreaterThan(1000);

    // Thumbnail with the text layer marked for the thumbnail.
    const thumb = (await ctx.call('POST', '/api/video/jobs', { kind: 'thumbnail', projectId: project.id, layers: [text, sub], designWidth: 1080 })).json;
    expect(thumb).toMatchObject({ operations: ['thumbnail', 'vertical', 'text_overlay'], spec: { layers: [{ kind: 'text' }] } });

    // Deleting the jobs removes their layer images.
    await ctx.call('DELETE', `/api/video/jobs/${thumb.id}`);
    await ctx.call('DELETE', `/api/video/jobs/${job.id}`);
    expect(ctx.app.videoBlobs.has(sha256)).toBe(false);
    await ctx.close();
  }, 90_000);
});
