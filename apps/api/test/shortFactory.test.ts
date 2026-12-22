import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cartoonArgs, mixTrack, readWav, writeWav, type CartoonEngine, type CartoonInput, type GenerateRequest, type ModelProvider, type VoiceProvider } from '@sbos/providers';
import { SF_FPS, SF_MAX_SEC, SF_MIN_SEC, captionsFor, shortDuration, type SfLayer, type SfRun } from '@sbos/types';
import { createApp } from '../src/app';
import { ideaProblem, ideaTotal, jsonIn, readOrder, sourceStrength } from '../src/services/shortFactory';
import { withUsage } from '../src/services/usage';
import { NOW, startServer } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'sbos-sf-'));
type App = ReturnType<typeof createApp>;

/** 2.7 words a second, as loud as a voice. */
const voice: VoiceProvider = {
  id: 'fake-voice',
  label: 'Teststem',
  testOnly: true,
  voiceFor: async () => 'Fake',
  synthesize: async (text) => {
    const samples = new Float32Array(Math.round((text.split(' ').length / 2.7) * 22_050));
    for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i / 20) * 0.4;
    return writeWav(samples, 22_050);
  },
};

const engine = (over: Partial<CartoonEngine> = {}) => {
  let last: CartoonInput | undefined;
  const e: CartoonEngine = {
    available: async () => true,
    render: async (i) => {
      last = i;
      writeFileSync(i.output, 'video');
    },
    poster: async (_v, out) => writeFileSync(out, 'poster'),
    probe: async () => ({ width: 1080, height: 1920, durationSec: last?.durationSec, hasAudio: true, hasVideo: true }),
    ...over,
  };
  return e;
};

const png = (width: number, height: number) => {
  const b = Buffer.alloc(32);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
};

/** Does what the dashboard does: pictures per scene, subtitles, then the montage. */
async function draw(app: App, run: SfRun, width = 800): Promise<SfRun> {
  const sha256 = app.videoBlobs.put(png(width, 90));
  for (const short of run.shorts.filter((s) => s.render.state === 'needed')) {
    const s = app.shortFactory.claim(run.id, short.id, 'venster-1');
    for (const [scene, x] of s.scenes.entries()) {
      const path = join(dir, `${s.id}-${scene}.mjpeg`);
      writeFileSync(path, Buffer.concat(Array.from({ length: Math.round(x.durationSec! * SF_FPS) }, () => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]))));
      await app.shortFactory.addFrames(run.id, s.id, { version: s.version, client: 'venster-1', scene, path });
    }
    const layers: SfLayer[] = s.captions.map((c) => ({ sha256, x: 0.5, y: 0.75, start: c.start, end: c.end, width: 1, height: 1 }));
    app.shortFactory.render(run.id, s.id, { version: s.version, client: 'venster-1', layers });
    await vi.waitFor(async () => expect((await app.shortFactory.get(run.id)).shorts.find((o) => o.id === s.id)!.render.state).toMatch(/done|failed/));
  }
  return app.shortFactory.get(run.id);
}

const demoApp = (over: { voice?: VoiceProvider | null; cartoon?: CartoonEngine } = {}) => createApp({ env: {}, mode: 'demo', dbPath: ':memory:', now: () => NOW, seedDemo: false, voice, cartoon: engine(), ...over });
const ORDER = 'Maak 3 YouTube Shorts over een vreemde gebeurtenis uit de middeleeuwen. Gebruik grappige geanimeerde poppetjes.';

describe('Short Factory: reading and scoring', () => {
  it('reads how many Shorts and about what', () => {
    expect(readOrder(ORDER)).toEqual({ count: 3, topic: 'een vreemde gebeurtenis uit de middeleeuwen' });
    expect(readOrder('Make two funny videos about the Great Emu War').count).toBe(2);
    expect(readOrder('Maak 40 shorts over Rome').count).toBe(3);
    expect(readOrder('Maak drie shorts').topic).toBe('');
  });

  it('scores reliability double, treats copyright risk as bad and refuses ideas without a source', () => {
    const top = { curiosity: 5, clarity: 5, humor: 5, visual: 5, reliability: 5, shortFit: 5, copyrightRisk: 1 };
    expect(ideaTotal(top)).toBe(100);
    expect(ideaTotal({ ...top, reliability: 1 })).toBeLessThan(ideaTotal({ ...top, humor: 1 }));
    expect(ideaProblem({ scores: top, sources: [] })).toBe('Geen bron');
    expect(ideaProblem({ scores: { ...top, reliability: 2 }, sources: [1] })).toMatch(/onzeker/);
    expect(ideaProblem({ scores: { ...top, copyrightRisk: 4 }, sources: [1] })).toMatch(/Rechten/);
    expect(ideaProblem({ scores: top, sources: [1] })).toBeUndefined();
  });

  it('labels sources by address only and is not fooled by a lookalike', () => {
    expect(sourceStrength('https://www.britannica.com/x')).toBe('strong');
    expect(sourceStrength('https://nl.wikipedia.org/wiki/X')).toBe('reference');
    expect(sourceStrength('https://notbritannica.com/x')).toBe('check');
    expect(sourceStrength('geen adres')).toBe('check');
  });

  it('finds JSON between words and gives nothing for broken JSON', () => {
    expect(jsonIn('Hier: {"a":1} klaar')).toEqual({ a: 1 });
    expect(jsonIn('{"a":')).toBeUndefined();
  });

  it('times subtitles so they contain every word and end with the video', () => {
    const scenes = [{ line: 'Eén zin. En nog een wat langere zin erachteraan!', durationSec: 4 }, { line: 'Klaar?', durationSec: 1 }];
    const cues = captionsFor(scenes);
    expect(cues.map((c) => c.text).join(' ')).toBe(scenes.map((s) => s.line).join(' '));
    expect(cues.at(-1)!.end).toBe(5);
    expect(shortDuration(scenes)).toBe(5);
  });
});

describe('Short Factory: sound and montage', () => {
  it('mixes voice, effects and beat to exactly the length of the scenes, and notices long silences', () => {
    const tone = writeWav(new Float32Array(44_100).fill(0.3));
    const mix = mixTrack([{ durationSec: 1.5, voice: tone, sfx: 'pop' }, { durationSec: 4, sfx: 'none' }]);
    expect(mix.durationSec).toBeCloseTo(5.5, 2);
    expect(readWav(mix.wav).samples.length / readWav(mix.wav).rate).toBeCloseTo(5.5, 2);
    expect(mix.longestSilenceSec).toBeGreaterThan(3);
  });

  it('asks FFmpeg for a vertical video without a shell or watermark', () => {
    const args = cartoonArgs({ frames: 'a b.mjpeg', audio: 's.wav', layers: [{ path: 'c.png', x: 0.5, y: 0.75, start: 1, end: 2 }], durationSec: 40, output: 'o.mp4' });
    expect(args).toContain('a b.mjpeg');
    expect(args.join(' ')).toMatch(/scale=1080:1920/);
    expect(args.join(' ')).not.toMatch(/drawtext|logo|watermark/i);
  });
});

describe('Short Factory: test order (DEMO DATA)', () => {
  it('goes from one order to three previews that you approve yourself', async () => {
    const app = demoApp();
    let run = await app.shortFactory.idle((await app.shortFactory.create({ order: ORDER })).id);
    expect(run).toMatchObject({ status: 'render', test: true, origin: 'demo', count: 3, estimate: { high: 0 } });
    expect(run.ideas.length).toBeGreaterThanOrEqual(10);
    expect(run.ideas.filter((i) => i.selected)).toHaveLength(3);
    for (const s of run.shorts) {
      expect(s.hooks.length).toBeGreaterThanOrEqual(3);
      expect(s.scenes[0].line).toBe([...s.hooks].sort((a, b) => b.score - a.score)[0].text);
      expect(s.titles).toHaveLength(5);
      expect(s.descriptions).toHaveLength(3);
      expect(s.sources.map((n) => run.sources[n - 1].url)[0]).toMatch(/^https:/);
      expect(shortDuration(s.scenes)).toBeGreaterThanOrEqual(SF_MIN_SEC);
      expect(shortDuration(s.scenes)).toBeLessThanOrEqual(SF_MAX_SEC);
      expect(s.warnings.join(' ')).toMatch(/DEMO DATA[\s\S]*teststem/);
      expect(() => app.shortFactory.review(run.id, s.id, 'approved')).toThrow(/nog niet klaar/);
    }

    run = await draw(app, run);
    expect(run.status).toBe('review');
    expect(run.shorts.flatMap((s) => s.checks.filter((c) => c.state === 'fail'))).toEqual([]);
    expect(app.video.getAsset(run.shorts[0].render.assetId!)).toMatchObject({ role: 'render', origin: 'demo', name: expect.stringMatching(/^DEMO-/) });

    for (const [i, s] of run.shorts.entries()) {
      const after = app.shortFactory.review(run.id, s.id, 'approved');
      expect(after.status).toBe(i === 2 ? 'done' : 'review');
    }
    const kept = app.assets.list();
    expect(kept).toHaveLength(3);
    expect(kept[0]).toMatchObject({ rights: 'restricted', project: 'ChronoMischief TV' });
    // Nothing asked to leave the computer, nothing was uploaded, nothing cost money.
    expect(await app.docs.approvals.list()).toEqual([]);
    expect(app.usage.records()).toEqual([]);
    app.close();
  });

  it('remakes one part and leaves the other Shorts alone', async () => {
    const app = demoApp();
    const sf = app.shortFactory;
    let run = await draw(app, await sf.idle((await sf.create({ order: ORDER })).id));
    const [a, b] = run.shorts;
    sf.review(run.id, a.id, 'approved');

    sf.redo(run.id, a.id, { part: 'title' });
    run = await sf.idle(run.id);
    expect(run.shorts[0]).toMatchObject({ version: 1, titleIndex: 1, review: 'approved', render: { state: 'done' } });

    sf.redo(run.id, a.id, { part: 'hook' });
    run = await sf.idle(run.id);
    expect(run.shorts[0]).toMatchObject({ version: 2, review: 'pending', render: { state: 'needed' } });
    expect(run.shorts[0].scenes[0].line).toBe(a.hooks[1].text);
    expect(run.shorts[0].scenes[1].voiceSha).toBe(a.scenes[1].voiceSha);
    expect(run.shorts[1]).toEqual(b);
    run = await draw(app, run);
    expect(run.shorts[0].earlier).toEqual([a.render.assetId]);

    sf.redo(run.id, a.id, { part: 'scene', scene: 2 });
    run = await sf.idle(run.id);
    expect(run.shorts[0].scenes[2].camera).not.toBe(a.scenes[2].camera);
    expect(() => sf.redo(run.id, a.id, { part: 'scene', scene: 19 })).toThrow(/Kies een scène/);
    run = await draw(app, run);

    sf.redo(run.id, a.id, { part: 'short' });
    run = await sf.idle(run.id);
    expect(run.shorts[0].ideaId).not.toBe(a.ideaId);
    run = await draw(app, run);

    const before = run.shorts.map((s) => s.ideaId);
    sf.redoAll(run.id);
    run = await sf.idle(run.id);
    run.shorts.forEach((s, i) => expect(s.ideaId).not.toBe(before[i]));
    expect(run.shorts.every((s) => s.review === 'pending')).toBe(true);
    app.close();
  });

  it('blocks approval when a subtitle leaves the picture, and reports a failed montage', async () => {
    const app = demoApp();
    const run = await draw(app, await app.shortFactory.idle((await app.shortFactory.create({ order: ORDER, count: 1 })).id), 1200);
    expect(run.shorts[0].checks.find((c) => c.id === 'bounds')?.state).toBe('fail');
    expect(() => app.shortFactory.review(run.id, run.shorts[0].id, 'approved')).toThrow(/Nog niet goed te keuren/);
    app.close();

    const broken = demoApp({ cartoon: engine({ render: async () => Promise.reject(new Error('FFmpeg stopte.')) }) });
    const failed = await draw(broken, await broken.shortFactory.idle((await broken.shortFactory.create({ order: ORDER, count: 1 })).id));
    expect(failed).toMatchObject({ status: 'render', shorts: [{ render: { state: 'failed', error: 'FFmpeg stopte.' } }] });
    expect(broken.shortFactory.claim(failed.id, failed.shorts[0].id, 'venster-1').render.state).toBe('rendering');
    broken.close();
  });

  it('lets one window draw, and refuses missing or outdated pictures', async () => {
    const app = demoApp();
    const sf = app.shortFactory;
    const run = await sf.idle((await sf.create({ order: ORDER, count: 1 })).id);
    const s = sf.claim(run.id, run.shorts[0].id, 'venster-1');
    expect(() => sf.claim(run.id, s.id, 'venster-2')).toThrow(/ander venster/);
    const path = join(dir, 'one.mjpeg');
    writeFileSync(path, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    await expect(sf.addFrames(run.id, s.id, { version: 1, client: 'venster-1', scene: 0, path })).rejects.toThrow(/1 tekeningen/);
    await expect(sf.addFrames(run.id, s.id, { version: 9, client: 'venster-1', scene: 0, path })).rejects.toThrow(/veranderd/);
    expect(() => sf.render(run.id, s.id, { version: 1, client: 'venster-1', layers: [] })).toThrow(/scène 1 ontbreken/);
    app.close();
  });

  it('still makes a preview, with a clear warning, on a computer without a voice', async () => {
    const app = demoApp({ voice: null });
    const run = await app.shortFactory.idle((await app.shortFactory.create({ order: ORDER, count: 1 })).id);
    expect(run.shorts[0]).toMatchObject({ voice: { state: 'off' }, render: { state: 'needed' } });
    expect(run.shorts[0].warnings.join(' ')).toMatch(/Geen voice-over/);
    expect((await app.shortFactory.connectors()).find((c) => c.id === 'voice')?.state).toBe('missing');
    app.close();
  });

  it('works over HTTP, takes pictures only on their own address, and has no upload or publish route', async () => {
    const ctx = await startServer();
    const bytes = (path: string) => fetch(ctx.base + path, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array([0xff, 0xd8, 0xff]) });
    expect((await ctx.call('POST', '/api/short-factory', { order: 'x' })).status).toBe(400);
    expect((await ctx.call('GET', '/api/short-factory/nietbestaand')).status).toBe(404);
    expect((await bytes('/api/short-factory/a/shorts/b/frames?version=1&client=venster-1&scene=0')).status).toBe(404);
    expect((await bytes('/api/short-factory/a/shorts/b/render?version=1&client=venster-1')).status).toBe(415);
    for (const what of ['upload', 'publish']) expect((await ctx.call('POST', `/api/short-factory/a/shorts/b/${what}`, {})).status).toBe(404);
    const upload = (await ctx.call('GET', '/api/short-factory/connectors')).json.find((c: { id: string }) => c.id === 'upload');
    expect(upload).toMatchObject({ state: 'missing', detail: 'YouTube-upload vereist nog Google OAuth.' });
    await ctx.close();
  });
});

// ---- live, with a scripted model ----
const words = (n: number) => Array.from({ length: n }, (_, i) => `woord${i}`).join(' ');
const scriptFor = (title: string) => ({
  hooks: [{ text: `${title} hook zwak`, score: 40, why: 'w' }, { text: `${title} hook sterk`, score: 90, why: 'w' }, { text: `${title} hook midden`, score: 60, why: 'w' }],
  scenes: Array.from({ length: 8 }, (_, i) => ({ line: `${title} ${words(13)} ${i}.`, text: 'TEKST', visual: 'Een ridder zwaait.', setting: i ? 'castle' : 'ruimteschip', figures: [{ role: 'knight', expression: 'happy', action: 'wave', side: 'center', prop: 'none' }], camera: 'static', sfx: 'pop' })),
  titles: [1, 2, 3, 4, 5].map((n) => `${title} titel ${n}`),
  descriptions: ['a', 'b', 'c'],
  hashtags: ['geschiedenis', '#Ridder!', 'shorts'],
  thumbnailText: 'WAT?',
  seoScore: 70,
  retentionScore: 140,
  scoreWhy: 'Inschatting.',
  why: 'Sterk.',
  sources: [1, 99],
});

function scripted(answer?: (req: GenerateRequest, n: number) => string | undefined) {
  const asked: GenerateRequest[] = [];
  const model: ModelProvider = {
    id: 'fake',
    demo: false,
    check: async () => ({ state: 'connected', id: 'fake', detail: 'ok', meta: { standard: 'claude-sonnet-5-5' } }),
    generate: async (req) => {
      asked.push(req);
      const title = /Titel van het idee: (.+)/.exec(req.prompt)?.[1];
      const text =
        answer?.(req, asked.length) ??
        (title
          ? JSON.stringify(scriptFor(title))
          : /strenge feitenchecker/.test(req.system ?? '')
            ? '{"issues":["scène 3: jaartal staat niet in de bron"]}'
            : JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ title: `Idee${i}`, angle: 'hoek', scores: { curiosity: 5, clarity: 4, humor: 4, visual: 4, reliability: i === 0 ? 1 : 4, shortFit: 4, copyrightRisk: 1 }, sources: i === 1 ? [77] : [1] }))));
      return { text, model: 'claude-sonnet-5-5', demo: false, usage: { inputTokens: 1000, outputTokens: 1000 } };
    },
    research: async () => ({ text: 'Een ridder vocht in 1300. [1]', sources: [{ url: 'https://www.britannica.com/a', title: 'Ridders', quote: 'q' }], queries: ['ridders'], searches: 1, model: 'claude-sonnet-5-5', demo: false, usage: { inputTokens: 1000, outputTokens: 200 } }),
  };
  return { model, asked };
}

function liveApp(answer?: (req: GenerateRequest, n: number) => string | undefined) {
  const { model, asked } = scripted(answer);
  return { app: createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model }, voice, cartoon: engine() }), asked };
}

async function approved(app: App, input: { order?: string; count?: number } = {}) {
  const made = await app.shortFactory.create({ order: input.order ?? 'Maak 2 shorts over vreemde ridders', count: input.count });
  const waiting = await app.shortFactory.start(made.id);
  // As the approve route does: the research is booked on this order.
  await withUsage({ jobId: app.shortFactory.jobFor(waiting.approvalId!), purpose: 'test' }, () => app.registry.approveAndRun(waiting.approvalId!));
  await app.shortFactory.get(made.id);
  return app.shortFactory.idle(made.id);
}

describe('Short Factory: live order with a scripted model', () => {
  it('shows the costs first, asks once, and then works through to the previews', async () => {
    const { app, asked } = liveApp();
    const made = await app.shortFactory.create({ order: 'Maak 2 shorts over vreemde ridders' });
    expect(made).toMatchObject({ status: 'awaiting_approval', test: false, count: 2 });
    expect(made.approvalId).toBeUndefined();
    expect(made.estimate.high).toBeGreaterThan(made.estimate.low);
    expect(asked).toHaveLength(0);

    const waiting = await app.shortFactory.start(made.id);
    const approval = await app.docs.approvals.get(waiting.approvalId!);
    expect(approval).toMatchObject({ status: 'pending' });
    expect(JSON.stringify(approval)).toMatch(/Geschatte kosten van de hele opdracht/);
    await app.shortFactory.get(made.id);
    expect(asked).toHaveLength(0); // waiting means waiting
    await expect(app.shortFactory.start(made.id)).rejects.toThrow(/al gestart/);

    await app.registry.approveAndRun(waiting.approvalId!);
    await Promise.all([app.shortFactory.get(made.id), app.shortFactory.get(made.id), app.shortFactory.list()]);
    let run = await app.shortFactory.idle(made.id);
    expect(run).toMatchObject({ status: 'render', origin: 'model' });
    expect(run.error).toBeUndefined();
    expect(run.sources[0].strength).toBe('strong');
    // Unreliable, and with a source that does not exist: never chosen.
    expect(run.ideas.find((i) => i.title === 'Idee0')).toMatchObject({ selected: false, rejected: expect.stringMatching(/onzeker/) });
    expect(run.ideas.find((i) => i.title === 'Idee1')).toMatchObject({ selected: false, rejected: 'Geen bron' });
    const s = run.shorts[0];
    expect(s.scenes[0]).toMatchObject({ line: s.hooks[1].text, setting: 'village' }); // strongest hook; unknown place → safe default
    expect(s).toMatchObject({ retentionScore: 100, sources: [1], hashtags: ['#geschiedenis', '#ridder', '#shorts'] });
    expect(s.warnings.join(' ')).toMatch(/Feitencheck: scène 3/);
    expect(asked).toHaveLength(5); // 1 ideas, 2 scripts, 2 fact checks: nothing double
    expect(run.costUsd).toBeGreaterThan(0);

    run = await draw(app, run);
    expect(run.status).toBe('review');
    expect(run.shorts[0].checks.find((c) => c.id === 'facts')?.state).not.toBe('ok');
    expect(await app.docs.approvals.list()).toHaveLength(1); // only the research; nothing to publish
    app.close();
  });

  it('counts the approved web research toward the costs of the order', async () => {
    const ctx = await startServer({}, { mode: 'live', providers: { model: scripted().model } });
    const { json: made } = await ctx.call('POST', '/api/short-factory', { order: 'Maak 1 short over vreemde ridders', useVoice: false });
    const { json: waiting } = await ctx.call('POST', `/api/short-factory/${made.id}/start`, {});
    await ctx.call('POST', `/api/approvals/${waiting.approvalId}/approve`, {});
    await ctx.call('GET', `/api/short-factory/${made.id}`);
    const run = await ctx.app.shortFactory.idle(made.id);
    expect(run.status).toBe('render');
    const booked = ctx.app.usage.records().filter((r) => r.jobId === made.id);
    expect(booked.some((r) => r.webSearches === 1)).toBe(true);
    expect(run.costUsd).toBeCloseTo(booked.reduce((n, r) => n + r.costUsd!, 0), 6);
    await ctx.close();
  });

  it('asks one question when the order has no subject', async () => {
    const { app } = liveApp();
    const run = await app.shortFactory.create({ order: 'Maak drie shorts' });
    expect(run).toMatchObject({ status: 'clarify', question: expect.stringMatching(/gebeurtenis/) });
    expect(app.shortFactory.answer(run.id, 'De pest in Venetië')).toMatchObject({ status: 'awaiting_approval', topic: 'De pest in Venetië' });
    app.close();
  });

  it('does nothing after a rejection', async () => {
    const { app, asked } = liveApp();
    const run = await app.shortFactory.start((await app.shortFactory.create({ order: 'Maak 1 short over vreemde ridders' })).id);
    await app.registry.reject(run.approvalId!);
    expect(await app.shortFactory.get(run.id)).toMatchObject({ status: 'stopped', error: expect.stringMatching(/afgewezen/) });
    expect(asked).toHaveLength(0);
    app.close();
  });

  it('makes nothing up when the model answers badly, and resumes without paying twice', async () => {
    let bad = true;
    const { app, asked } = liveApp((req) => (bad && /Titel van het idee/.test(req.prompt) ? 'Sorry, geen JSON.' : undefined));
    let run = await approved(app);
    expect(run).toMatchObject({ status: 'failed', shorts: [], error: expect.stringMatching(/Er is niets verzonnen/) });
    bad = false;
    const before = asked.length;
    app.shortFactory.resume(run.id);
    run = await app.shortFactory.idle(run.id);
    expect(run.status).toBe('render');
    expect(asked.slice(before).filter((r) => /Bedenk 12/.test(r.prompt))).toHaveLength(0);
    app.close();
  });

  it('stops at the cost limit and keeps what is ready', async () => {
    const { app } = liveApp();
    app.usage.updateSettings({ maxCostPerJobUsd: 0.03 });
    const run = await approved(app);
    expect(run.status).toBe('stopped');
    expect(run.error).toMatch(/limiet/i);
    expect(run.shorts).toHaveLength(1); // $0.014 research + $0.012 ideas + $0.012 script: no second script
    expect(run.ideas.length).toBeGreaterThanOrEqual(10);
    app.close();
  });

  it('stops when you stop it or pause all AI work', async () => {
    const { app, asked } = liveApp();
    const made = await app.shortFactory.create({ order: 'Maak 1 short over vreemde ridders' });
    app.usage.setPaused(true);
    await expect(app.shortFactory.start(made.id)).rejects.toThrow();
    app.usage.setPaused(false);
    expect(app.shortFactory.stop(made.id).status).toBe('stopped');
    expect(asked).toHaveLength(0);
    expect(app.shortFactory.delete(made.id)).toEqual({ deleted: true });
    app.close();
  });
});
