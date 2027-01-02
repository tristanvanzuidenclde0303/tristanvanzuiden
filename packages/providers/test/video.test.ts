import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  FfmpegVideoProvider,
  HttpVideoProvider,
  MockVideoProvider,
  aspectFilter,
  createProviders,
  cuesForOutput,
  explain,
  mapToOutput,
  operationsFor,
  planOutputs,
  renderArgs,
  outputDuration,
  thumbnailArgs,
  toSrt,
  validateEdits,
} from '../src';

describe('video provider selection', () => {
  it('picks an adapter from VIDEO_PROVIDER and never a mock in Live Mode', () => {
    expect(createProviders({ VIDEO_PROVIDER: 'ffmpeg' }, 'live').video.id).toBe('ffmpeg');
    expect(createProviders({ VIDEO_PROVIDER: 'http' }, 'live').video.id).toBe('none');
    expect(createProviders({ VIDEO_PROVIDER: 'http', VIDEO_API_URL: 'https://v.example', VIDEO_API_KEY: 'k' }, 'live').video).toMatchObject({ id: 'http', external: true });
    expect(createProviders({ VIDEO_PROVIDER: 'mock' }, 'live').video.id).toBe('none');
    expect(createProviders({}, 'demo').video).toMatchObject({ id: 'mock', demo: true });
    expect(() => createProviders({ VIDEO_PROVIDER: 'acme' }, 'live')).toThrow(/Unknown VIDEO_PROVIDER/);
  });

  it('says what a job needs, including the upload to a hosted provider', () => {
    expect(operationsFor('edit', { edits: { aspect: '9:16', trim: { start: 1, end: 5 }, subtitles: { cues: [{ start: 1, end: 2, text: 'Hoi' }], burnIn: false } } }, false)).toEqual(['trim', 'vertical', 'subtitles']);
    expect(operationsFor('edit', { edits: { aspect: 'original', clips: [{ start: 0, end: 1 }], trim: { start: 0, end: 9 } } }, true)).toEqual(['upload', 'select_clips']);
    expect(operationsFor('generate', { prompt: 'x' }, true)).toEqual(['generate']);
    expect(operationsFor('thumbnail', { thumbnailAt: 2, edits: { aspect: '1:1' } }, false)).toEqual(['thumbnail', 'vertical']);
    const layer = { sha256: 'x', kind: 'text' as const, x: 0.5, y: 0.1, timeBase: 'output' as const };
    expect(operationsFor('edit', { edits: { aspect: 'original', clips: [{ start: 0, end: 1 }], clipMode: 'separate' }, layers: [layer] }, false)).toEqual(['separate_clips', 'text_overlay']);
    expect(operationsFor('thumbnail', { thumbnailAt: 1, edits: { aspect: 'original' }, layers: [layer] }, false)).toEqual(['thumbnail']);
  });
});

describe('ffmpeg commands', () => {
  it('trims, crops to 9:16 and adds a soft subtitle track', () => {
    const args = renderArgs({ input: 'in.mp4', output: 'out.mp4', ranges: [{ start: 2, end: 7.5 }], aspect: '9:16', hasAudio: true, softSubtitlesPath: '/w/s.srt' });
    expect(args.join(' ')).toContain('-ss 2.000 -to 7.500 -i in.mp4 -i /w/s.srt -filter_complex [0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1[va];[va]format=yuv420p[vout]');
    expect(args).toEqual(expect.arrayContaining(['-map', '1:0', '-c:s', 'mov_text', '-c:a', 'aac']));
    expect(args.at(-1)).toBe('out.mp4');
  });

  it('joins clips, with and without audio', () => {
    const withAudio = renderArgs({ input: 'in.mp4', output: 'o.mp4', ranges: [{ start: 0, end: 2 }, { start: 5, end: 6 }], aspect: 'original', hasAudio: true });
    expect(withAudio[withAudio.indexOf('-filter_complex') + 1]).toBe(
      '[0:v]trim=start=0.000:end=2.000,setpts=PTS-STARTPTS[v0];[0:a]atrim=start=0.000:end=2.000,asetpts=PTS-STARTPTS[a0];[0:v]trim=start=5.000:end=6.000,setpts=PTS-STARTPTS[v1];[0:a]atrim=start=5.000:end=6.000,asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[vc][ac];[vc]format=yuv420p[vout]',
    );
    expect(withAudio).toEqual(expect.arrayContaining(['-map', '[ac]']));
    const silent = renderArgs({ input: 'in.mp4', output: 'o.mp4', ranges: [{ start: 0, end: 2 }, { start: 3, end: 4 }], aspect: '1:1', hasAudio: false });
    expect(silent.join(' ')).toContain('[v0][v1]concat=n=2:v=1:a=0[vc];[vc]scale=1080:1080');
    expect(silent).not.toContain('-c:a');
  });

  it('lays images over the video with overlay only (no drawtext or libass), scaled and timed', () => {
    const args = renderArgs({ input: 'in.mp4', output: 'o.mp4', ranges: [], aspect: 'original', hasAudio: false, overlayScale: 2, overlays: [{ path: '/w/a.png', x: 0.5, y: 0.1 }, { path: '/w/b.png', x: 0.5, y: 0.9, start: 1, end: 2.5 }] });
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(args.join(' ')).toContain('-i in.mp4 -i /w/a.png -i /w/b.png');
    expect(graph).toContain('[1:v]format=rgba,scale=iw*2:ih*2[o0];[0:v][o0]overlay=x=max(0\\,min(W-w\\,W*0.5-w/2)):y=max(0\\,min(H-h\\,H*0.1-h/2)):eof_action=repeat[l0]');
    expect(graph).toContain(':enable=between(t\\,1.000\\,2.500)[l1];[l1]format=yuv420p[vout]');
    expect(graph).not.toMatch(/drawtext|subtitles=/);
  });

  it('plans one file per clip when clips are separate, and maps times onto each output', () => {
    expect(planOutputs({ aspect: 'original', clips: [{ start: 0, end: 2 }, { start: 5, end: 8 }], clipMode: 'separate' })).toEqual([
      { ranges: [{ start: 0, end: 2 }], clip: 1 },
      { ranges: [{ start: 5, end: 8 }], clip: 2 },
    ]);
    expect(planOutputs({ aspect: 'original', clips: [{ start: 0, end: 2 }, { start: 5, end: 8 }] })).toEqual([{ ranges: [{ start: 0, end: 2 }, { start: 5, end: 8 }] }]);
    expect(planOutputs({ aspect: 'original' })).toEqual([{ ranges: [] }]);
    // A cue from 1.5 to 6 s spans the cut: it shows at the end of clip 1 and the start of clip 2.
    expect(mapToOutput(1.5, 6, [{ start: 0, end: 2 }, { start: 5, end: 8 }])).toEqual([{ start: 1.5, end: 2 }, { start: 2, end: 3 }]);
    expect(cuesForOutput([{ start: 9, end: 10, text: 'weg' }, { start: 5.5, end: 6, text: 'Hoi' }], [{ start: 5, end: 8 }])).toEqual([{ start: 0.5, end: 1, text: 'Hoi' }]);
  });

  it('builds thumbnails with text layers, durations, SRT and validation messages', () => {
    expect(thumbnailArgs('in.mp4', 't.jpg', 3.25, 'original')).toEqual(['-hide_banner', '-nostdin', '-y', '-ss', '3.250', '-i', 'in.mp4', '-filter_complex', '[0:v]null[vout]', '-map', '[vout]', '-frames:v', '1', '-q:v', '2', 't.jpg']);
    expect(thumbnailArgs('in.mp4', 't.jpg', 1, '9:16', [{ path: '/w/t.png', x: 0.5, y: 0.2 }]).join(' ')).toContain('-i in.mp4 -i /w/t.png');
    expect(aspectFilter('original')).toBeUndefined();
    expect(outputDuration({ aspect: 'original', clips: [{ start: 0, end: 2 }, { start: 4, end: 7 }] })).toBe(5);
    expect(outputDuration({ aspect: 'original', clips: [{ start: 0, end: 2 }, { start: 4, end: 7 }], clipMode: 'separate' })).toBe(5);
    expect(outputDuration({ aspect: 'original', trim: { start: 1, end: 4 } }, 60)).toBe(3);
    expect(toSrt([{ start: 0.5, end: 2, text: 'Hoi' }])).toBe('1\n00:00:00,500 --> 00:00:02,000\nHoi\n');
    expect(validateEdits({ aspect: 'original', trim: { start: 5, end: 2 } })).toMatch(/einde moet na het begin/);
    expect(validateEdits({ aspect: 'original', trim: { start: 0, end: 90 } }, 60)).toMatch(/valt buiten de video/);
    expect(validateEdits({ aspect: 'original', overlays: [{ id: 'a', text: ' ', position: 'top', size: 'm', style: 'outline', color: 'white' }] })).toMatch(/tekstlaag is leeg/);
    expect(validateEdits({ aspect: 'original', clips: [{ start: 0, end: 1 }], subtitles: { cues: [{ start: 0, end: 1, text: 'x' }], burnIn: false } })).toBeUndefined();
    expect(validateEdits({ aspect: '9:16', trim: { start: 0, end: 5 } }, 60)).toBeUndefined();
  });

  it('explains common FFmpeg errors and keeps FFmpeg’s own line', () => {
    expect(explain('frame=1\n/out.mp4: No space left on device', 1)).toBe('FFmpeg stopte met code 1. De schijf is vol. Melding van FFmpeg: /out.mp4: No space left on device');
    expect(explain('in.mp4: Invalid data found when processing input', 183)).toMatch(/beschadigd of geen geldige video/);
  });
});

describe('FfmpegVideoProvider', () => {
  it('reports "not configured" with install help when ffmpeg is missing', async () => {
    const check = await new FfmpegVideoProvider({ ffmpeg: '/nonexistent/ffmpeg', ffprobe: '/nonexistent/ffprobe' }).check();
    expect(check).toMatchObject({ state: 'not_configured', id: 'ffmpeg' });
    expect(check.detail).toMatch(/brew install ffmpeg/);
  });

  const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
  it.skipIf(!hasFfmpeg)('renders a real 9:16 clip and a thumbnail (only runs when ffmpeg is installed)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sbos-ff-'));
    const input = join(dir, 'in.mp4');
    spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=duration=3:size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=duration=3', '-shortest', input]);
    const ff = new FfmpegVideoProvider();
    const asset = { name: 'in.mp4', mime: 'video/mp4', size: 1, sha256: 'x' };
    const { providerJobId } = await ff.start({ jobId: 'j1', kind: 'edit', spec: { edits: { aspect: '9:16', trim: { start: 0.5, end: 2 } } }, input: { asset, path: input }, workDir: dir });
    let state = await ff.poll(providerJobId);
    for (let i = 0; i < 200 && state.state !== 'completed' && state.state !== 'failed'; i++) state = (await new Promise((r) => setTimeout(r, 50)), await ff.poll(providerJobId));
    expect(state).toMatchObject({ state: 'completed', outputs: [{ role: 'render', mime: 'video/mp4' }] });

    // Two separate clips, each with a timed image layer; then a trim outside the video fails with a clear message.
    const png = join(dir, 'layer.png');
    spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=red@0.5:s=200x50,format=rgba', '-frames:v', '1', png]);
    const layers = [{ sha256: 'l', kind: 'subtitle' as const, x: 0.5, y: 0.85, timeBase: 'source' as const, start: 0.2, end: 2.4, path: png }];
    const sep = await ff.start({ jobId: 'j2', kind: 'edit', spec: { designWidth: 1080, edits: { aspect: '9:16', clipMode: 'separate', clips: [{ start: 0, end: 1 }, { start: 2, end: 2.8 }] } }, input: { asset, path: input }, layers, workDir: mkdtempSync(join(tmpdir(), 'sbos-ff-')) });
    let s2 = await ff.poll(sep.providerJobId);
    for (let i = 0; i < 400 && s2.state !== 'completed' && s2.state !== 'failed'; i++) s2 = (await new Promise((r) => setTimeout(r, 50)), await ff.poll(sep.providerJobId));
    expect(s2.error).toBeUndefined();
    expect(s2.outputs?.map((o) => o.name)).toEqual(['in-clip1-9x16.mp4', 'in-clip2-9x16.mp4']);
    const bad = await ff.start({ jobId: 'j3', kind: 'edit', spec: { edits: { aspect: 'original', trim: { start: 1, end: 30 } } }, input: { asset, path: input }, workDir: mkdtempSync(join(tmpdir(), 'sbos-ff-')) });
    let s3 = await ff.poll(bad.providerJobId);
    for (let i = 0; i < 200 && s3.state !== 'completed' && s3.state !== 'failed'; i++) s3 = (await new Promise((r) => setTimeout(r, 50)), await ff.poll(bad.providerJobId));
    expect(s3).toMatchObject({ state: 'failed', error: expect.stringMatching(/valt buiten de video/) });
  }, 60_000);
});

describe('HttpVideoProvider', () => {
  it('uploads to storage, starts a job, polls and only downloads from its own hosts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sbos-http-'));
    const input = join(dir, 'in.mp4');
    writeFileSync(input, 'video-bytes');
    const calls: { method: string; url: string; auth?: string; body?: string }[] = [];
    const fake = (async (url: URL | string, init?: RequestInit) => {
      const u = url.toString();
      calls.push({ method: init?.method ?? 'GET', url: u, auth: (init?.headers as Record<string, string>)?.authorization, body: typeof init?.body === 'string' ? init.body : undefined });
      if (u.endsWith('/health')) return new Response('{}');
      if (init?.method === 'PUT') return new Response(JSON.stringify({ url: 'https://store.example/in/abc' }));
      if (u.endsWith('/jobs') && init?.method === 'POST') return new Response(JSON.stringify({ id: 'p-1' }));
      if (u.endsWith('/jobs/p-1')) return new Response(JSON.stringify({ status: 'completed', progress: 100, outputs: [{ url: 'https://store.example/out.mp4', name: 'out.mp4', mime: 'video/mp4', role: 'render' }] }));
      if (u === 'https://store.example/out.mp4') return new Response('rendered');
      return new Response('nope', { status: 404 });
    }) as typeof fetch;
    const p = new HttpVideoProvider({ apiUrl: 'https://api.example/v1', apiKey: 'secret', storageUrl: 'https://store.example/in', fetch: fake });
    expect(await p.check()).toMatchObject({ state: 'connected', meta: { host: 'api.example' } });
    const asset = { name: 'Mijn clip.mp4', mime: 'video/mp4', size: 11, sha256: 'abc' };
    expect(p.describeTransfer({ jobId: 'j', kind: 'edit', spec: {}, input: { asset, path: input } })).toMatch(/^Uploadt "Mijn clip\.mp4" \(0\.0 MB\) naar store\.example\. .*api\.example.*geld kosten/);

    const { providerJobId } = await p.start({ jobId: 'j', kind: 'edit', spec: { edits: { aspect: '9:16' } }, input: { asset, path: input }, workDir: dir });
    expect(providerJobId).toBe('p-1');
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ url: 'https://store.example/in/abc/Mijn%20clip.mp4', auth: 'Bearer secret' });
    expect(JSON.parse(calls.find((c) => c.method === 'POST')!.body!)).toMatchObject({ kind: 'edit', input: { url: 'https://store.example/in/abc', sha256: 'abc' } });
    const state = await p.poll('p-1');
    expect(state).toMatchObject({ state: 'completed', outputs: [{ url: 'https://store.example/out.mp4', role: 'render' }] });
    expect((await p.download('https://store.example/out.mp4')).toString()).toBe('rendered');
    await expect(p.download('https://evil.example/x')).rejects.toThrow(/niet je videoprovider/);
  });

  it('refuses to send a video without storage configured', async () => {
    const p = new HttpVideoProvider({ apiUrl: 'https://api.example', apiKey: 'k', fetch: (async () => new Response('{}')) as typeof fetch });
    await expect(p.start({ jobId: 'j', kind: 'edit', spec: {}, input: { asset: { name: 'a.mp4', mime: 'video/mp4', size: 1, sha256: 'x' }, path: '/nope' }, workDir: '/tmp' })).rejects.toThrow(/VIDEO_STORAGE_URL/);
  });
});

describe('MockVideoProvider', () => {
  it('moves a demo job to completed with a demo address and no file', async () => {
    const video = new MockVideoProvider();
    const { providerJobId } = await video.start();
    expect((await video.poll(providerJobId)).state).toBe('queued');
    expect((await video.poll(providerJobId)).state).toBe('processing');
    expect(await video.poll(providerJobId)).toEqual({ state: 'completed', progress: 100, outputUrl: `demo://video/${providerJobId}.mp4` });
    expect(video.describeTransfer()).toMatch(/^DEMO DATA/);
  });
});
