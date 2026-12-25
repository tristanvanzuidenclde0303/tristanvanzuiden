import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cartoonArgs, mixTrack, readWav, speedUp, trimSilence, writeWav, type CartoonEngine, type VoiceProvider } from '@sbos/providers';
import { SF_CRITERIA, SF_MAX_SEC, SF_MIN_SEC, SF_TOPICS, captionsFor, shortDuration, shortReport, tempoFor, type SfRun, type SfSetting } from '@sbos/types';
import { createApp } from '../src/app';
import { ownScriptSchema, ideaProblem, ideaTotal, jsonIn, readOrder, sourceStrength } from '../src/services/shortFactory';
import { GROWTH_PROMPTS, derivedChecks, dutchWords, historyShorts, isWeak, lostAt, openingProblem, secondProblem, seriesScores, studyOf, whatWorks } from '../src/services/shortFactoryRules';
import { NOW, startServer } from './helpers';
import { approved, dir, draw, engine, judged, liveApp, scriptFor, scripted, voice } from './shortFactoryHelpers';

const demoApp = (over: { voice?: VoiceProvider | null; cartoon?: CartoonEngine } = {}) => createApp({ env: {}, mode: 'demo', dbPath: ':memory:', now: () => NOW, seedDemo: false, voice, cartoon: engine(), ...over });
const ORDER = 'Maak 3 YouTube Shorts over een vreemde gebeurtenis uit de middeleeuwen. Gebruik grappige geanimeerde poppetjes.';

describe('Short Factory: reading and scoring', () => {
  it('reads how many Shorts and about what', () => {
    expect(readOrder(ORDER)).toEqual({ count: 3, topic: 'een vreemde gebeurtenis uit de middeleeuwen' });
    expect(readOrder('Make two funny videos about the Great Emu War').count).toBe(2);
    expect(readOrder('Maak 40 shorts over Rome').count).toBe(3);
    expect(readOrder('Maak drie shorts').topic).toBe('');
  });

  it('counts humour most, treats copyright risk as bad and refuses ideas without a source', () => {
    const risks = ['competition', 'copyrightRisk', 'monetizationRisk'];
    const top = Object.fromEntries(SF_CRITERIA.map((c) => [c, risks.includes(c) ? 1 : 5])) as SfRun['ideas'][number]['scores'];
    expect(ideaTotal(top)).toBe(100);
    expect(ideaTotal({ ...top, reliability: 1 })).toBeGreaterThan(ideaTotal({ ...top, humor: 1 }));
    // Funny never beats a missing or shaky source.
    expect(ideaProblem({ scores: { ...top, humor: 5, reliability: 1 }, sources: [1] })).toMatch(/onzeker/);
    expect(ideaProblem({ scores: top, sources: [] })).toBe('Geen bron');
    expect(ideaProblem({ scores: { ...top, reliability: 2 }, sources: [1] })).toMatch(/onzeker/);
    expect(ideaProblem({ scores: { ...top, copyrightRisk: 4 }, sources: [1] })).toMatch(/Rechten/);
    expect(ideaProblem({ scores: top, sources: [1] })).toBeUndefined();
    // Orders from before December 2026 have seven scores and still count to 100.
    expect(ideaTotal({ curiosity: 5, clarity: 5, humor: 5, visual: 5, reliability: 5, shortFit: 5, copyrightRisk: 1 })).toBe(100);
  });

  it('notices Dutch in an English script, but not a single lookalike', () => {
    expect(dutchWords('Het was niet leuk voor de koning')).not.toEqual([]);
    expect(dutchWords('They won a war and took een bucket')).toEqual([]);
    expect(readOrder('Create 3 funny animated history Shorts about the strangest jobs in medieval Europe. Research the facts.')).toEqual({ count: 3, topic: 'the strangest jobs in medieval Europe' });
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
      expect(s.hooks.length).toBeGreaterThanOrEqual(10);
      expect([s.openings, s.endings, s.thumbnailTexts].map((x) => x!.length)).toEqual([3, 2, 3]);
      expect(new Set(s.sources).size).toBeGreaterThanOrEqual(3);
      expect(dutchWords([...s.scenes.map((x) => `${x.line} ${x.text}`), ...s.titles, ...s.descriptions].join(' '))).toEqual([]);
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
    // Test material never passes the rights check and never goes to YouTube Studio.
    expect(shortReport(run.shorts[0]).find((l) => l.id === 'rights')).toMatchObject({ ok: false, label: 'Rechten nog niet rond' });
    expect(() => app.shortFactory.toYouTube(run.id, run.shorts[0].id)).toThrow(/DEMO DATA/);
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
    await ctx.close();
    const live = await startServer({}, { mode: 'live' });
    const upload = (await live.call('GET', '/api/short-factory/connectors')).json.find((c: { id: string }) => c.id === 'upload');
    expect(upload).toMatchObject({ state: 'missing', detail: 'YouTube-upload vereist nog Google OAuth.' });
    expect((await live.call('GET', '/api/short-factory/gate')).json).toMatchObject({ open: false });
    await live.close();
  });
});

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
    expect(JSON.stringify(approval)).toMatch(/Geschatte kosten van de hele opdracht\. Short 1: €[\d,]+\. Short 2: €[\d,]+\. Totaal: €.*Daglimiet: .*Resterend budget: /);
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
    expect(s.scenes[0]).toMatchObject({ line: s.hooks[1].text, setting: 'village' }); // scores → strongest hook; unknown place → safe default
    expect(s).toMatchObject({ retentionScore: 100, sources: [1], hashtags: ['#geschiedenis', '#ridder', '#shorts'] });
    expect(s.warnings.join(' ')).toMatch(/Feitencheck: scène 3/);
    expect(s.facts).toMatchObject({ strongest: 1, claims: [{ kind: 'fact', sources: [1] }, { kind: 'disputed' }] });
    expect(asked).toHaveLength(17); // 1 ideas, and per Short: tellings, audience, script, first second, strict viewer, fact check, correction, fact check: nothing double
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
    await ctx.call('POST', `/api/approvals/${waiting.approvalId}/approve`, {}, { 'x-cost-ok': '5' });
    await ctx.call('GET', `/api/short-factory/${made.id}`);
    const run = await ctx.app.shortFactory.idle(made.id);
    expect(run.status).toBe('render');
    const booked = ctx.app.usage.records().filter((r) => r.jobId === made.id);
    expect(booked.some((r) => r.webSearches === 1)).toBe(true);
    expect(run.costUsd).toBeCloseTo(booked.reduce((n, r) => n + r.costUsd!, 0), 6);
    await ctx.close();
  });

  it('asks for new research, with a new approval, after research without sources', async () => {
    const { model } = scripted();
    const good = model.research!;
    model.research = async (r) => ({ ...(await good(r)), sources: [] });
    const { app } = liveApp(undefined, { providers: { model } });
    const failed = await approved(app, { count: 1 });
    expect(failed).toMatchObject({ status: 'failed', error: expect.stringMatching(/geen bronnen op.*Hervatten/) });
    const calls = app.usage.records().length;
    const again = app.shortFactory.resume(failed.id);
    expect(again.status).toBe('awaiting_approval');
    expect(again.approvalId).toBeUndefined();
    expect(app.usage.records()).toHaveLength(calls); // nothing paid before your approval
    model.research = good;
    const waiting = await app.shortFactory.start(failed.id);
    expect(waiting.approvalId).not.toBe(failed.approvalId);
    await app.registry.approveAndRun(waiting.approvalId!);
    await app.shortFactory.get(failed.id);
    expect((await app.shortFactory.idle(failed.id)).status).toBe('render');
    app.close();
  });

  it('keeps every title together with its own cover, also after the facts are corrected', async () => {
    const eight = [1, 2, 3, 4, 5, 6, 7, 8];
    let checks = 0;
    const { app } = liveApp((req) => {
      if (/MAKE THIS SHORT/.test(req.prompt)) return JSON.stringify({ ...scriptFor('Loki'), titles: eight.map((n) => `Titel ${n}`), covers: eight.map((n) => ({ text: `COVER ${n}`, picture: `Beeld ${n}` })) });
      if (/strict fact checker/.test(req.system ?? '')) return JSON.stringify({ issues: checks++ ? [] : ['titel 1 klopt niet'], claims: [], jokes: [], strongest: 1, summary: 'Goed.' });
      if (/CORRECT THE FACTS/.test(req.prompt)) return JSON.stringify({ lines: [], titles: eight.map((n) => `Beter ${n}`), descriptions: ['a', 'b', 'c'] });
      return undefined;
    });
    const run = await approved(app, { count: 1 });
    expect(run.shorts[0]).toMatchObject({ thumbnailText: 'COVER 1', titles: eight.map((n) => `Beter ${n}`) });
    expect(app.shortFactory.choose(run.id, run.shorts[0].id, { titleIndex: 3 }).shorts[0]).toMatchObject({ titleIndex: 3, thumbnailText: 'COVER 4' });
    app.close();
  });

  it('keeps jokes apart from facts, but not a joke with a number', async () => {
    const check = (jokes: string[], issues: string[] = []) => (req: { system?: string }) =>
      /strict fact checker/.test(req.system ?? '') ? JSON.stringify({ issues, claims: [{ text: 'Er was een oorlog.', kind: 'fact', sources: [1] }], jokes, strongest: 1, summary: 'Goed.' }) : undefined;
    const facts = async (answer: ReturnType<typeof check>) => {
      const { app, asked } = liveApp(answer);
      const run = await approved(app, { count: 1 });
      app.close();
      return { facts: run.shorts[0].facts, asked };
    };
    const funny = await facts(check(['De rat zucht.']));
    expect(funny.facts).toMatchObject({ state: 'ok', issues: [], claims: [{ kind: 'fact' }, { text: 'De rat zucht.', kind: 'joke', sources: [] }] });
    const script = funny.asked.find((r) => /MAKE THIS SHORT/.test(r.prompt))!;
    expect(script.system).toMatch(/stand-up comedian/);
    expect(script.prompt).toMatch(/at most 9 words[\s\S]*8 titles of at most 50 characters[\s\S]*3 descriptions/);
    // The five growth prompts go along.
    for (const part of ['script', 'hook', 'cover', 'description'] as const) expect(script.prompt).toContain(GROWTH_PROMPTS[part].en);
    expect(funny.asked.find((r) => /12 different ideas/.test(r.prompt))!.prompt).toContain(GROWTH_PROMPTS.idea.en);
    expect((await facts(check(['De ridder betaalde 40 munten.']))).facts).toMatchObject({ state: 'issues', issues: [expect.stringMatching(/Grap met een getal/)], claims: [{ kind: 'fact' }] });
    // A real mistake still counts, however funny the rest is.
    expect((await facts(check(['De rat zucht.'], ['scène 2: staat niet in de bron']))).facts.state).toBe('issues');
  });

  it('tells the fact check which hero is made up, and still lets it object', async () => {
    const invented = ['Sir Bucket-Lover, a knight who loves a bucket', ''];
    let issues: string[] = [''];
    const { app, asked } = liveApp((req) => {
      const title = /Title of the idea: (.+)/.exec(req.prompt)?.[1];
      if (title) return JSON.stringify({ ...scriptFor(title), invented });
      return /strict fact checker/.test(req.system ?? '') ? JSON.stringify({ issues, claims: [], jokes: ['Sir Bucket-Lover', ' '], strongest: 1, summary: 'Goed.' }) : undefined;
    });
    const run = await approved(app, { count: 1 });
    expect(run.shorts[0]).toMatchObject({ invented: [invented[0]], facts: { state: 'ok', claims: [{ text: 'Sir Bucket-Lover', kind: 'joke' }] } });
    const check = asked.find((r) => /strict fact checker/.test(r.system ?? ''))!;
    expect(check.prompt).toContain(`Made up on purpose, according to the writer: ${invented[0]}`);
    expect(check.prompt).toMatch(/you decide[\s\S]*sources say others did/);
    // The writer's list is no free pass.
    issues = ['scène 1: de ridder doet wat volgens de bron soldaten deden'];
    const next = await approved(app, { count: 1, order: 'Maak 1 short over een andere ridder' });
    expect(next.shorts[0].facts).toMatchObject({ state: 'issues', issues });
    app.close();
  });

  it('thinks out the story first, keeps to it when a scene is made again, and pays no second time for a missing plan', async () => {
    const plan = { hero: 'Filip, a secretary', want: 'a quiet day', stakes: 'his life', question: 'Does he survive?', runningJoke: 'He stays polite.', payoff: 'He becomes Baron of Highfall.' };
    let given: unknown = plan;
    const { app, asked } = liveApp((req) => {
      if (/Make scene \d+ again/.test(req.prompt)) return JSON.stringify({ ...scriptFor('x').scenes[0], line: 'But now they look at Filip.', setting: 'forest' });
      const title = /Title of the idea: (.+)/.exec(req.prompt)?.[1];
      return title ? JSON.stringify({ ...scriptFor(title), plan: given }) : undefined;
    });
    let run = await approved(app, { count: 1 });
    const s = run.shorts[0];
    expect(s.plan).toEqual(plan);
    const script = asked.find((r) => /MAKE THIS SHORT/.test(r.prompt))!;
    expect(script.system).toMatch(/Story first/);
    expect(script.prompt).toMatch(/plan: make this first[\s\S]*running joke comes back three times/);
    expect(script.prompt).not.toMatch(/Every scene has one joke/);

    await app.shortFactory.redo(run.id, s.id, { part: 'scene', scene: 2, costOk: true });
    run = await app.shortFactory.idle(run.id);
    expect(run.shorts[0].scenes[2].line).toBe('But now they look at Filip.');
    expect(asked.find((r) => /Make scene 3 again/.test(r.prompt))!.prompt).toContain(`Payoff: ${plan.payoff}`);

    given = { hero: 'only half a plan' };
    const before = asked.length;
    const next = await approved(app, { count: 1, order: 'Maak 1 short over een andere ridder' });
    expect(next.shorts[0].plan).toBeUndefined();
    expect(asked.slice(before).filter((r) => /MAKE THIS SHORT/.test(r.prompt))).toHaveLength(1);
    app.close();
  });

  it('warns when the second scene explains instead of going on', async () => {
    const { app } = liveApp();
    const [s] = (await approved(app, { count: 1 })).shorts;
    const second = (line: string, action: 'talk' | 'run') => secondProblem({ ...s.scenes[1], act: undefined, line, figures: s.scenes[1].figures.map((f) => ({ ...f, action })) });
    expect(second('Young Caesar, who later ruled Rome, was kidnapped by pirates.', 'run')).toMatch(/legt uit/);
    expect(second('He laughs in their faces.', 'talk')).toMatch(/alleen te praten/);
    expect(second('He laughs in their faces.', 'run')).toBeUndefined();
    for (const year of ['Japan, 1936. He picks his first lock.', "It's nineteen forty-two. Enemy planes hunt every ship.", 'Eighteen oh seven. He has just won a war.', 'France, the seventeen eighties. Nobody will touch them.'])
      expect(second(year, 'run')).toMatch(/jaartal/);
    expect(second('Behind him, a hundred and seventy-two men pull a statue.', 'run')).toBeUndefined();
    expect(second('Twenty thousand emus eat the wheat.', 'run')).toBeUndefined();
    app.close();
  });

  it('warns when the whole Short stays in the same place', async () => {
    const { app } = liveApp();
    const run = await approved(app, { count: 1 });
    const [s] = run.shorts;
    const variety = (places: SfSetting[]) => derivedChecks(run, { ...s, scenes: s.scenes.map((x, i) => ({ ...x, setting: places[i % places.length] })) }).find((c) => c.id === 'variety');
    expect(variety(['courtroom'])).toMatchObject({ state: 'warn', detail: expect.stringMatching(/1 plek\./) });
    expect(variety(['castle', 'forest', 'sea'])).toMatchObject({ state: 'ok' });
    app.close();
  });

  describe('the strict viewer', () => {
    const RETRY = /AN IMPATIENT VIEWER SCORED IT/;
    const story = (scores: number[], retry?: string) => {
      const left = [...scores];
      return liveApp((req) => {
        if (/impatient viewer/.test(req.system ?? '')) return judged(left.shift() ?? 5);
        return RETRY.test(req.prompt) ? (retry ?? JSON.stringify(scriptFor('Beter'))) : undefined;
      });
    };
    const rewrites = (asked: { prompt: string }[]) => asked.filter((r) => RETRY.test(r.prompt));

    it('leaves a gripping story alone', async () => {
      const { app, asked } = story([4]);
      const [s] = (await approved(app, { count: 1 })).shorts;
      expect(s.grip).toMatchObject({ state: 'done', score: 80 });
      expect(rewrites(asked)).toHaveLength(0);
      app.close();
    });

    it('has a dull story written again once, with the criticism, and checks the facts of the new one', async () => {
      const { app, asked } = story([2, 3]);
      const [s] = (await approved(app, { count: 1 })).shorts;
      expect(s.grip).toMatchObject({ state: 'done', score: 60, before: 40, rewritten: true });
      expect(s.titles[0]).toBe('Beter titel 1');
      expect(rewrites(asked)).toHaveLength(1); // still not great, but never a loop
      expect(rewrites(asked)[0].prompt).toMatch(/SWIPED AWAY AT SCENE 3[\s\S]*laat zien wat er misgaat/);
      const checks = asked.filter((r) => /strict fact checker/.test(r.system ?? ''));
      expect(checks).toHaveLength(0); // 60 is too weak: it waits for you before anything else is paid
      app.close();
    });

    it('keeps the first version when the new one is worse or unusable', async () => {
      const worse = story([3, 2]);
      expect((await approved(worse.app, { count: 1 })).shorts[0]).toMatchObject({ grip: { state: 'done', score: 60 }, titles: expect.not.arrayContaining(['Beter titel 1']) });
      worse.app.close();
      const broken = story([2], 'geen JSON');
      const run = await approved(broken.app, { count: 1 });
      expect(run).toMatchObject({ status: 'review', shorts: [{ held: true, voice: { state: 'todo' }, grip: { state: 'done', score: 40 } }] });
      broken.app.close();
    });

    it('waits before the paid voice when the story stays weak, and goes on when you say so', async () => {
      const { app, asked } = story([2, 3]);
      const run = await approved(app, { count: 1 });
      expect(run).toMatchObject({ status: 'review', shorts: [{ held: true, voice: { state: 'todo' }, render: { state: 'waiting' }, facts: { state: 'todo' } }] });
      expect(run.log.some((l) => /Gestopt voor het inspreken: het verhaal kreeg 60\/100/.test(l.text))).toBe(true);
      expect(app.shortFactory.choose(run.id, run.shorts[0].id, { look: 'night' }).shorts[0]).toMatchObject({ look: 'night', held: true });
      app.shortFactory.redo(run.id, run.shorts[0].id, { part: 'voice', costOk: true });
      const after = await app.shortFactory.idle(run.id);
      expect(after).toMatchObject({ status: 'render', shorts: [{ held: false, voice: { state: 'done' }, render: { state: 'needed' }, grip: { score: 60 } }] });
      expect(after.shorts[0].facts.state).not.toBe('todo');
      expect(asked.filter((r) => /impatient viewer/.test(r.system ?? ''))).toHaveLength(2);
      app.close();
    });

    it('does not stop the order when it gives no usable answer', async () => {
      const { app } = liveApp((req) => (/impatient viewer/.test(req.system ?? '') ? 'mooi hoor' : undefined));
      const run = await approved(app, { count: 1 });
      expect(run).toMatchObject({ status: 'render', shorts: [{ grip: { state: 'failed' } }] });
      app.close();
    });

    it('only judges a scene you made again yourself, and is part of the price', async () => {
      const left = [4, 2];
      const { app, asked } = liveApp((req) => (/impatient viewer/.test(req.system ?? '') ? judged(left.shift()!) : /Make scene/.test(req.prompt) ? JSON.stringify({ ...scriptFor('x').scenes[0], line: 'But then the door opens.' }) : undefined));
      const run = await approved(app, { count: 1 });
      expect(run.estimate.lines.find((l) => /Strenge kijker/.test(l.label))!.usd).toBeGreaterThan(0);
      app.shortFactory.redo(run.id, run.shorts[0].id, { part: 'scene', scene: 2, costOk: true });
      const [s] = (await app.shortFactory.idle(run.id)).shorts;
      expect(s.scenes[2].line).toBe('But then the door opens.');
      expect(s.grip).toMatchObject({ state: 'done', score: 40 });
      expect(rewrites(asked)).toHaveLength(0);
      app.close();
    });

    it('calls a story weak on one bad link', () => {
      expect(isWeak({ clarity: 3, hook: 5, stakes: 5, tension: 5, humor: 5, payoff: 5 })).toBe(true);
      expect(isWeak({ clarity: 5, hook: 5, stakes: 5, tension: 5, humor: 5, payoff: 2 })).toBe(true);
      expect(isWeak({ clarity: 4, hook: 4, stakes: 3, tension: 4, humor: 3, payoff: 4 })).toBe(false);
    });
  });

  it('looks at what works in history Shorts for every order, without games and stories in another script', async () => {
    const video = (id: string, title: string, seconds = 40) => ({ id, title, channel: 'c', views: 5000, publishedAt: '2026-01-01T00:00:00Z', seconds });
    const good = Array.from({ length: 6 }, (_, i) => video(`g${i}`, `Why did King ${i} hide? 😱`));
    const list = [...good, good[0], video('a', 'King of Roblox #history'), video('b', 'महादेव king history'), video('c', 'My cousin dances'), video('d', 'History of Rome', 140)];
    expect(historyShorts(list).map((v) => v.id)).toEqual(good.map((v) => v.id));

    const popularShorts = async (q: string) => {
      if (/sailors/.test(q)) throw new Error('quotum');
      return list;
    };
    const youtube = { demo: false, check: async () => ({ state: 'connected' as const, id: 'yt', detail: 'ok' }), stats: async () => undefined, popularShorts };
    const { model, asked } = scripted();
    const { app } = liveApp(undefined, { providers: { model, youtube } });
    const run = await approved(app, { count: 1 });
    expect(run.trends?.videos).toHaveLength(6);
    for (const part of [/Come up with 12/, /MAKE THIS SHORT/]) expect(asked.find((r) => part.test(r.prompt))!.prompt).toMatch(/Doing best:[\s\S]*Why did King/);
    app.close();
  });

  it('tells the story first, lets a test audience pick, and puts wrong facts right before the voice', async () => {
    const { app, asked } = liveApp();
    const [s] = (await approved(app, { count: 1 })).shorts;
    expect(s.story).toMatchObject({ text: 'Verteld verhaal 2.', told: 3, remarks: ['Wie is de ridder?'] });
    expect(asked.find((r) => /MAKE THIS SHORT/.test(r.prompt))!.prompt).toMatch(/Verteld verhaal 2\.[\s\S]*Wie is de ridder/);
    expect(asked.filter((r) => /strict fact checker/.test(r.system ?? ''))).toHaveLength(2); // before and after, never a loop
    expect(s.scenes[2].line).toMatch(/^Verbeterd/);
    expect(s.facts).toMatchObject({ corrected: true, state: 'issues' });
    app.close();
  });

  it('writes on without the telling when that fails', async () => {
    const { app } = liveApp((req) => (/three really different ways/.test(req.prompt) ? 'nee' : undefined));
    const [s] = (await approved(app, { count: 1 })).shorts;
    expect(s.story).toBeUndefined();
    expect(s.scenes.length).toBeGreaterThan(5);
    app.close();
  });

  it('works out whether a Short has to be faster', () => {
    expect(tempoFor(108, 36, 4, 'en')).toMatchObject({ factor: 1.3, from: 2.7 }); // slow: faster
    expect(tempoFor(150, 38, 3, 'en').factor).toBe(1); // already quick
    expect(tempoFor(60, 40, 4, 'en').factor).toBe(1.3); // never more than your own fastest choice
    expect(tempoFor(60, 29, 2, 'en').factor).toBe(1); // never under the shortest length
    expect(tempoFor(130, 38, 3, 'en', 1.3)).toMatchObject({ factor: 1.3, chosen: 1.3 }); // your choice wins
  });

  it('plays a voice faster at the same pitch and leaves out the silence around it', () => {
    const rate = 44_100;
    const tone = Float32Array.from({ length: rate * 2 }, (_, i) => (i < rate / 2 || i > rate * 1.5 ? 0 : 0.5 * Math.sin((2 * Math.PI * 220 * i) / rate)));
    const voice = trimSilence(tone, rate);
    expect(voice.length / rate).toBeCloseTo(1.13, 1);
    const fast = speedUp(voice, rate, 1.25);
    expect(fast.length).toBe(Math.floor(voice.length / 1.25));
    const mid = fast.slice(5000, 5000 + rate / 2);
    let ups = 0;
    for (let i = 1; i < mid.length; i++) if (mid[i - 1] < 0 && mid[i] >= 0) ups++;
    expect(Math.abs(ups * 2 - 220)).toBeLessThan(8); // still 220 waves a second
    expect(Math.max(...mid)).toBeLessThan(0.6); // and no louder where pieces meet
    expect(Math.max(...mid)).toBeGreaterThan(0.4);
  });

  it('keeps an acted scene only where it fits, and then draws the whole Short in 3D', () => {
    const { app } = liveApp();
    const figures = [{ role: 'soldier', expression: 'happy', action: 'walk', side: 'center' }];
    const places = [{ name: 'Vaduz', lat: 47.14, lon: 9.52 }, { name: 'Stelvio', lat: 46.53, lon: 10.45 }];
    const map = { text: '', setting: 'map', camera: 'static', figures, places, act: 'map_route', areas: [{ name: 'Liechtenstein', color: 'blue' }], counter: { from: 80, to: 81, label: 'soldiers' } };
    const lines = ['Eighty soldiers left this country.', 'Eighty-one came back home.', 'Nobody knew the last one.', 'Would you count again?'];
    const script = { topic: 'Liechtenstein', titles: ['81 came back'], description: 'A legend.', hashtags: ['history'], notes: 'A legend.', sources: [{ title: 'Lexikon', url: 'https://historisches-lexikon.li/' }], scenes: lines.map((line, i) => ({ line, ...(i < 2 ? map : { text: '', setting: 'road', camera: 'static', figures, act: 'alps_count' }) })) };
    const short = app.shortFactory.own(ownScriptSchema.parse(script)).shorts[0];
    expect(short.look).toBe('depth');
    expect(short.scenes[0]).toMatchObject({ act: 'map_route', places, counter: { to: 81 } });
    for (const wrong of [{ act: 'map_route', places: places.slice(1) }, { act: 'alps_count' }, { act: 'dance' }]) expect(() => ownScriptSchema.parse({ ...script, scenes: script.scenes.map((x, i) => (i ? x : { ...x, ...wrong })) })).toThrow();
  });

  it('takes your own script for free and speaks it only after your yes', async () => {
    const { app } = liveApp();
    const scene = (line: string) => ({ line, text: 'NERO', setting: 'theater', camera: 'static', figures: [{ role: 'nero', expression: 'smug', action: 'talk', side: 'left', prop: 'lyre' }] });
    const lines = ['People pretended to be dead to escape this concert.', 'That man is Nero.', 'The gates are locked.', 'Nero wants to win the Olympics.', 'Would you clap?'];
    const script = { topic: 'Emperor Nero', titles: ['They Played Dead'], description: 'A true story.', hashtags: ['nero'], notes: 'Suetonius, Nero 23.', sources: [{ title: 'Suetonius', url: 'https://www.gutenberg.org/files/6400/' }], scenes: lines.map(scene) };
    expect(() => ownScriptSchema.parse({ ...script, scenes: script.scenes.map((x) => ({ ...x, setting: 'moon' })) })).toThrow();
    expect(() => ownScriptSchema.parse({ ...script, scenes: script.scenes.map((x) => ({ ...x, setting: 'map' })) })).toThrow(/plaatsen/);
    const run = app.shortFactory.own(ownScriptSchema.parse(script));
    const short = run.shorts[0];
    expect(short.scenes.map((x) => x.line)).toEqual(lines);
    expect(short).toMatchObject({ held: true, voice: { state: 'todo' } });
    expect((await app.shortFactory.idle(run.id)).costUsd ?? 0).toBe(0);
    expect(() => app.shortFactory.redo(run.id, short.id, { part: 'voice' })).toThrow(/kost/);
    app.shortFactory.redo(run.id, short.id, { part: 'voice', costOk: true });
    const [spoken] = (await app.shortFactory.idle(run.id)).shorts;
    expect(spoken.held).toBe(false);
    expect(spoken.voice.state).toBe('done');
    expect(spoken.scenes.map((x) => x.line)).toEqual(lines);
  });

  it('changes the tempo without speaking again', async () => {
    const { app } = liveApp();
    const run = await approved(app, { count: 1 });
    const before = run.shorts[0];
    expect(before.tempo?.factor).toBeGreaterThanOrEqual(1);
    app.shortFactory.choose(run.id, before.id, { tempo: 1.3 });
    const [after] = (await app.shortFactory.idle(run.id)).shorts;
    expect(after.tempo).toMatchObject({ chosen: 1.3, factor: 1.3 });
    expect(after.scenes.map((x) => x.voiceSha)).toEqual(before.scenes.map((x) => x.voiceSha));
    expect(after.facts).toEqual(before.facts);
    expect(after.scenes[1].durationSec!).toBeLessThan(before.scenes[1].durationSec! + 0.001);
    app.close();
  });

  it('has big stories ready that fit the order field and are read as one Short', () => {
    for (const x of SF_TOPICS) {
      expect(x.order.length, x.id).toBeLessThanOrEqual(1500);
      expect(readOrder(x.order).count, x.id).toBe(1);
      expect(readOrder(x.order).topic.length, x.id).toBeGreaterThan(20);
    }
    const scores = Object.fromEntries(SF_CRITERIA.map((c) => [c, 3])) as Parameters<typeof ideaTotal>[0];
    expect(ideaTotal({ ...scores, worldwide: 5 })).toBeGreaterThan(ideaTotal({ ...scores, curiosity: 5 }));
  });

  it('brings a long script back to size with a question at the end, dresses soldiers for their time and changes the look', async () => {
    const long = { ...scriptFor('Lang'), endings: [1, 2].map(() => ({ ...scriptFor('x').endings[0], line: `${'woord '.repeat(40)}klaar.` })) };
    long.scenes[0] = { ...long.scenes[0], setting: 'tank_camp', figures: [{ ...long.scenes[0].figures[0], role: 'soldier' }] };
    const places = [{ name: 'Basel', lat: 47.56, lon: 7.59 }];
    Object.assign(long.scenes[1], { setting: 'map' });
    Object.assign(long.scenes[2], { setting: 'map', places });
    Object.assign(long.scenes[3], { places });
    const { app, asked } = liveApp((req) => (/MAKE THIS SHORT/.test(req.prompt) ? JSON.stringify(long) : /TIDY THIS SCRIPT/.test(req.prompt) ? JSON.stringify({ lines: [{ scene: 8, line: 'Zou jij dit durven?' }] }) : undefined));
    const run = await approved(app, { count: 1 });
    const [s] = run.shorts;
    expect(asked.filter((r) => /TIDY THIS SCRIPT/.test(r.prompt))).toHaveLength(1);
    expect(s.scenes.at(-1)!.line).toBe('Zou jij dit durven?');
    expect(s.scenes[1].figures[0].role).toBe('trooper');
    // A map without places becomes a road; only a map keeps places.
    expect(s.scenes.slice(2, 5).map((x) => [x.setting, x.places])).toEqual([['road', undefined], ['map', places], [expect.any(String), undefined]]);
    expect(s.look).toBe('sunny');
    const again = app.shortFactory.choose(run.id, s.id, { look: 'storybook' });
    expect(again.status).toBe('running');
    const [t] = (await app.shortFactory.idle(run.id)).shorts;
    expect(t).toMatchObject({ look: 'storybook', facts: s.facts, render: { state: 'needed' } });
    expect(t.scenes.map((x) => x.voiceSha)).toEqual(s.scenes.map((x) => x.voiceSha));
    app.close();
  });

  it('uses a line you wrote yourself word for word, with a new picture', async () => {
    const { app } = liveApp((req) => (/Make scene/.test(req.prompt) ? JSON.stringify({ ...scriptFor('x').scenes[0], line: 'Iets heel anders.', setting: 'forest' }) : undefined));
    const run = await approved(app, { count: 1 });
    const id = run.shorts[0].id;
    app.shortFactory.redo(run.id, id, { part: 'scene', scene: 3, line: ' Dit zeg ik zelf. ', costOk: true });
    const [s] = (await app.shortFactory.idle(run.id)).shorts;
    expect(s.scenes[3]).toMatchObject({ line: 'Dit zeg ik zelf.', setting: 'forest' });
    app.shortFactory.redo(run.id, id, { part: 'scene', scene: 0, line: 'Mijn eigen hook.', costOk: true });
    const [t] = (await app.shortFactory.idle(run.id)).shorts;
    expect([t.scenes[0].line, t.hooks[t.hookIndex].text]).toEqual(['Mijn eigen hook.', 'Mijn eigen hook.']);
    app.close();
  });

  it('learns from numbers per day, and draws no conclusion from new or few videos', () => {
    const now = Date.parse('2026-12-22T12:00:00Z');
    const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
    const trends = { query: 'q', origin: 'external' as const, at: ago(0), videos: Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, title: `V${i}`, channel: 'c', views: 1000, publishedAt: ago(10 ** (i / 2) + 1) })) };
    const text = whatWorks(trends, { at: ago(0), videos: [{ title: 'Nieuw', views: 900, publishedAt: ago(1) }, { title: 'Ouder', views: 90, publishedAt: ago(3) }] }, now);
    expect(text).toMatch(/Doing best:\n- V0[\s\S]*Doing worst of this list:[\s\S]*V5/);
    expect(text).toMatch(/Ouder: 90 views, 30 a day[\s\S]*Too few to draw conclusions/);
    expect(text).not.toContain('Nieuw');
    expect(whatWorks(undefined, undefined, now)).toBe('');
  });

  it('compares a Short with its own channel, so a big channel does not win by being big', () => {
    const now = Date.parse('2026-12-23T12:00:00Z');
    const list = (channel: string, views: number[], days = 30) => views.map((v, i) => ({ id: `${channel}${i}`, title: `${channel} ${i}`, channel, views: v, publishedAt: new Date(now - days * 86_400_000).toISOString() }));
    const study = studyOf([list('groot', Array(9).fill(1_000_000)), list('klein', [90_000, 90, 100, 100, 100, 100, 100, 100, 10]), list('nieuw', Array(9).fill(5), 1), []], now);
    expect(study).toMatchObject({ channels: 2, shorts: 18 });
    expect(study.best.map((v) => [v.id, v.times])).toEqual([['klein0', 900]]);
    expect(study.worst.map((v) => v.id)).toEqual(['klein8']);
    const own = { at: '', videos: [{ title: 'Emmer', views: 66, publishedAt: new Date(now).toISOString(), stayed: 19.2, hook: 'A bucket.' }, { title: 'Caesar', views: 600, publishedAt: new Date(now).toISOString(), stayed: 51.6, avgSec: 29, seconds: 42 }] };
    expect(whatWorks(undefined, own, now, study)).toMatch(/Hits:\n- klein 0 \(900 times[\s\S]*51.6% stayed: Caesar. Watched 29 of 42 seconds\n- 19.2% stayed: Emmer. First sentence: "A bucket."/);
  });

  it('sees a weak first second without a model', () => {
    const first = (line: string, action = 'panic', durationSec = 3) => ({ line, durationSec, text: '', visual: '', setting: 'castle', camera: 'static', sfx: 'none', figures: [{ role: 'knight', expression: 'scared', action, side: 'center', prop: 'none' }] }) as SfRun['shorts'][number]['scenes'][number];
    expect(openingProblem(first('He plays dead to escape the concert.'))).toBeUndefined();
    expect(openingProblem(first('In 1325 two cities went to war.'))).toMatch(/jaartal/);
    expect(openingProblem(first('It is Christmas Eve, nineteen fourteen.'))).toMatch(/jaartal/);
    expect(openingProblem(first('In the middle of a war, the enemy shouts.'))).toBeUndefined();
    expect(openingProblem(first('He waits.', 'idle'))).toMatch(/gebeurt niets/);
    expect(openingProblem(first('He runs.', 'panic', 5))).toMatch(/duurt/);
  });

  it('lets a viewer of only the first second pick the hook and the picture, and reads the channels once a day', async () => {
    let read = 0;
    const channelShorts = async (c: string) => (read++, Array.from({ length: 8 }, (_, i) => ({ id: `${c}${i}`, title: `King ${i}`, channel: c, views: i ? 100 : 5000, publishedAt: '2026-01-01T00:00:00Z', seconds: 40 })));
    const youtube = { demo: false, check: async () => ({ state: 'connected' as const, id: 'yt', detail: 'ok' }), stats: async () => undefined, channelShorts };
    const { model, asked } = scripted((req) => (/WHICH OPENING STOPS/.test(req.prompt) ? '{"openings":[{"hook":99,"picture":1,"stop":5,"why":"x"},{"hook":4,"picture":3,"stop":4,"why":"Ik wil weten hoe het afloopt."}]}' : undefined));
    const { app } = liveApp(undefined, { providers: { model, youtube } });
    const run = await approved(app, { count: 1 });
    const [s] = run.shorts;
    expect(s).toMatchObject({ hookIndex: 3, openingIndex: 2, stop: { score: 4 } });
    expect(s.scenes[0]).toMatchObject({ line: s.hooks[3].text, setting: 'forest' });
    expect(asked.find((r) => /MAKE THIS SHORT/.test(r.prompt))!.prompt).toMatch(/THE FIRST SECOND DECIDES/);
    expect(asked.find((r) => /Come up with 12/.test(r.prompt))!.prompt).toMatch(/50 times the usual views/);
    const before = read;
    const short = (series: 'history' | 'myth', stayed: number, avgSec = 29) => ({ title: series, views: 1, publishedAt: '', seconds: 42, stayed, avgSec, series });
    expect([short('history', 19), short('history', 54, 19), short('history', 52)].map(lostAt)).toEqual(['opening', 'middle', 'nowhere']);
    const four = (series: 'history' | 'myth', stayed: number) => Array.from({ length: 4 }, () => short(series, stayed));
    expect(seriesScores(four('history', 50)).map((s) => s.verdict)).toEqual(['testing', 'testing', 'testing']);
    expect(seriesScores([...four('history', 50), ...four('myth', 34)]).map((s) => s.verdict)).toEqual(['best', 'pause', 'testing']);
    expect(seriesScores([...four('history', 50), ...four('myth', 40)])[1].verdict).toBe('go_on');
    app.shortFactory.setStayed('abc123', { stayed: 51.6 });
    expect((await app.shortFactory.lessons()).study?.channels).toBe(before);
    expect(read).toBe(before);
    await app.shortFactory.lessons(true);
    expect(read).toBe(before * 2);
    app.close();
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
    const { app, asked } = liveApp((req) => (bad && /Title of the idea/.test(req.prompt) ? 'Sorry, geen JSON.' : undefined));
    let run = await approved(app);
    expect(run).toMatchObject({ status: 'failed', shorts: [], error: expect.stringMatching(/Er is niets verzonnen/) });
    bad = false;
    const before = asked.length;
    app.shortFactory.resume(run.id);
    run = await app.shortFactory.idle(run.id);
    expect(run.status).toBe('render');
    expect(asked.slice(before).filter((r) => /Come up with 12/.test(r.prompt))).toHaveLength(0);
    app.close();
  });

  it('stops at the cost limit and keeps what is ready', async () => {
    const { app } = liveApp();
    app.usage.updateSettings({ maxCostPerJobUsd: 0.08 });
    const run = await approved(app);
    expect(run.status).toBe('stopped');
    expect(run.error).toMatch(/limiet/i);
    expect(run.shorts).toHaveLength(1); // the second script no longer fits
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
