import type { AnalyticsQuery, YouTubeChannelApi } from '@sbos/providers';
import { MemoryYouTubeTokenStore, OAuthYouTubeApi, YT_PUBLISH_SCOPE, YT_READ_SCOPES, YT_UPLOAD_SCOPE, YouTubeOAuth, downloadStock, isPrivateAddress, writeWav } from '@sbos/providers';
import { SF_NO_GUARANTEE, shortReport, type SfConfirm, type SfRun } from '@sbos/types';
import { SHORT_FACTORY } from '../src/services/shortFactory';
import { moments, scenarios } from '../src/services/youtubeGrowth';
import { NOW, startServer } from './helpers';
import { approved, draw, liveApp, type App } from './shortFactoryHelpers';

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]);
const KEYS = { ELEVENLABS_API_KEY: 'el-secret-123', OPENAI_API_KEY: 'oa-secret-456' };

/** A pretend internet: voice, pictures and one stock service. Remembers what was asked. */
function net(over: { tier?: string; files?: Record<string, () => Response> } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const count = (part: string) => calls.filter((c) => c.url.includes(part)).length;
  const ov = { id: 'ov1', title: 'Old castle', creator: 'Ann', foreign_landing_url: 'https://example.org/p', url: 'https://files.example.org/a.jpg', license: 'by', license_version: '4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/' };
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (over.files?.[url]) return over.files[url]();
    if (url.includes('/user/subscription')) return Response.json({ tier: over.tier ?? 'creator', character_count: 100, character_limit: 100_000 });
    if (url.includes('/v2/voices')) return Response.json({ voices: [{ voice_id: 'abcdefgh1234', name: 'Max', labels: { accent: 'british' } }] });
    if (url.includes('/text-to-speech/')) {
      const text: string = JSON.parse(String(init!.body)).text;
      const words = text.split(' ').length;
      const pcm = Buffer.alloc(Math.round((words / 2.7) * 24_000) * 2);
      for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 20) * 12_000), i * 2);
      if (url.includes('/with-timestamps')) {
        const sec = pcm.length / 2 / 24_000 / text.length;
        return Response.json({ audio_base64: pcm.toString('base64'), alignment: { characters: [...text], character_start_times_seconds: [...text].map((_, i) => i * sec), character_end_times_seconds: [...text].map((_, i) => (i + 1) * sec) } });
      }
      return new Response(new Uint8Array(pcm));
    }
    if (url.includes('/v1/models/')) return Response.json({ id: 'm' });
    if (url.includes('/images/generations')) return Response.json({ data: [{ b64_json: JPG.toString('base64') }], usage: { input_tokens: 100, output_tokens: 200 } });
    if (url.includes('openverse.org/v1/images/stats')) return Response.json({});
    if (url.includes('openverse.org/v1/images/?')) return Response.json({ results: [ov, { ...ov, id: 'ov2', license: 'by-nc' }] });
    if (url.includes('openverse.org/v1/images/ov1')) return Response.json(ov);
    if (url.includes('openverse.org/v1/images/ov2')) return Response.json({ ...ov, id: 'ov2', license: 'by-nc' });
    if (url === ov.url) return new Response(new Uint8Array(JPG));
    return new Response('', { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, calls, count };
}
const online = (env: Record<string, string> = KEYS, n = net()) => {
  const l = liveApp(undefined, { env, connectorFetch: n.fetchImpl, connectorResolve: async () => ['93.184.216.34'] });
  l.app.usage.updateSettings({ maxCostPerJobUsd: 5 });
  return { ...l, n };
};
const pickVoice = (app: App) => app.connectors.updateSettings({ voice: { voiceId: 'abcdefgh1234', voiceName: 'Max' } });

describe('Connector Setup Center', () => {
  it('never shows a key, and paid services stay off until you switch them on after a working free test', async () => {
    const { app, n } = online();
    let list = await app.connectors.list();
    expect(JSON.stringify(list)).not.toMatch(/secret/);
    expect(list.find((c) => c.id === 'elevenlabs')).toMatchObject({ status: 'setup_required', enabled: false, paid: 'paid', dailyLimitUsd: 1, missing: [] });
    expect(list.find((c) => c.id === 'pexels')).toMatchObject({ status: 'not_configured', missing: ['PEXELS_API_KEY'] });
    expect(list.find((c) => c.id === 'youtube-oauth')).toMatchObject({ status: 'not_configured' });
    expect(app.connectors.voice()?.id).toBe('fake-voice');
    expect(app.connectors.images()).toBeUndefined();

    pickVoice(app);
    await app.connectors.update('elevenlabs', { enabled: true });
    await app.connectors.update('openai-images', { enabled: true });
    list = await app.connectors.list();
    expect(list.find((c) => c.id === 'elevenlabs')).toMatchObject({ status: 'connected', enabled: true, detail: expect.stringMatching(/creator/) });
    expect(app.connectors.voice()?.id).toBe('elevenlabs');
    expect([n.count('/text-to-speech/'), n.count('/images/generations')]).toEqual([0, 0]); // testing is free
    expect(app.usage.records()).toEqual([]);
    expect(JSON.stringify(app.store.exportAll())).not.toMatch(/secret/);
    app.close();
  });

  it('does not switch on a service whose key is refused, and says why without the key', async () => {
    const n = net({ files: { 'https://api.elevenlabs.io/v1/user/subscription': () => new Response('', { status: 401 }) } });
    const { app } = online(KEYS, n);
    pickVoice(app);
    await expect(app.connectors.update('elevenlabs', { enabled: true })).rejects.toThrow(/Niet aangezet: ElevenLabs weigert de sleutel/);
    expect((await app.connectors.list()).find((c) => c.id === 'elevenlabs')).toMatchObject({ status: 'error', enabled: false });
    app.close();
  });

  it('blocks a paid service at its own daily limit before the call is made', async () => {
    const { app, n } = online();
    pickVoice(app);
    await app.connectors.update('elevenlabs', { enabled: true, dailyLimitUsd: 0.001 });
    await expect(app.connectors.voice()!.synthesize('A line that costs more than a tenth of a cent, really.', 'en')).rejects.toThrow(/daglimiet/);
    expect(n.count('/text-to-speech/')).toBe(0);
    await app.connectors.update('elevenlabs', { dailyLimitUsd: 0 });
    expect((await app.connectors.list()).find((c) => c.id === 'elevenlabs')?.status).toBe('cost_blocked');
    app.close();
  });

  it('reads an answer aloud in the calm voice, short and without links, and keeps nothing', async () => {
    const { app, n } = online();
    await expect(app.connectors.say('Hallo daar.', 'nl')).rejects.toThrow(/ElevenLabs nodig/);
    pickVoice(app);
    await app.connectors.update('elevenlabs', { enabled: true });
    const long = `**Klaar.** Zie [de lijst](https://example.org/x). ${'Dit is een zin. '.repeat(80)}`;
    const { audio } = await app.connectors.say(long, 'nl');
    expect(Buffer.from(audio, 'base64').subarray(0, 4).toString()).toBe('RIFF');
    const sent = JSON.parse(String(n.calls.find((c) => c.url.includes('/text-to-speech/'))!.init!.body));
    expect(sent).toMatchObject({ model_id: 'eleven_flash_v2_5', language_code: 'nl' });
    expect(sent.text).toMatch(/^Klaar\. Zie de lijst\..*zin\.$/);
    expect(sent.text.length).toBeLessThanOrEqual(600);
    expect(app.connectors.sayLoad(long).lines![0].high).toBeCloseTo((sent.text.length / 1000) * 0.04);
    expect(app.usage.records()).toHaveLength(1);
    expect(app.assets.list()).toEqual([]);
    // The voice of your Shorts stays as it was.
    expect(app.connectors.settings().voice).toMatchObject({ model: 'eleven_multilingual_v2', style: 'energetic' });
    app.close();
  });

  it('works over HTTP and refuses unknown services and settings', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    expect((await ctx.call('GET', '/api/connectors')).json.length).toBeGreaterThanOrEqual(12);
    expect((await ctx.call('POST', '/api/connectors/onzin/test', {})).status).toBe(400);
    expect((await ctx.call('PATCH', '/api/connectors/elevenlabs', { enabled: true })).status).toBe(409);
    expect((await ctx.call('PATCH', '/api/connector-settings', { voice: { speed: 9 } })).status).toBe(400);
    expect((await ctx.call('PATCH', '/api/connector-settings', { voice: { say: [{ word: 'Modena', as: 'MOH-deh-na' }] } })).json.voice.say).toHaveLength(1);
    expect((await ctx.call('PATCH', '/api/short-factory/style', { palette: { dark: 'red' } })).status).toBe(400);
    expect((await ctx.call('PATCH', '/api/short-factory/style', { lineWidth: 12 })).json).toMatchObject({ lineWidth: 12, palette: { main: '#ffd60a' } });
    await ctx.close();
  });
});

describe('Stock pictures and sound', () => {
  it('shows only safe licences and saves the licence, maker, date and address', async () => {
    const { app } = online({});
    const found = await app.connectors.searchStock('openverse', 'castle', 'image');
    expect(found).toHaveLength(1);
    expect(found[0]).not.toHaveProperty('fileUrl');
    await expect(app.connectors.addStock({ provider: 'openverse', id: 'ov1', kind: 'image', licenceChecked: false })).rejects.toThrow(/licentie/);
    await expect(app.connectors.addStock({ provider: 'openverse', id: 'ov2', kind: 'image', licenceChecked: true })).rejects.toThrow(/geen licentie/);
    const a = await app.connectors.addStock({ provider: 'openverse', id: 'ov1', kind: 'image', licenceChecked: true });
    expect(a).toMatchObject({ licence: 'CC BY 4.0', maker: 'Ann', downloadUrl: 'https://example.org/p', date: '2026-12-17', credit: expect.stringMatching(/by Ann/), file: { mime: 'image/jpeg' } });
    app.close();
  });

  it('never fetches from your own network, over http, through a sneaky redirect, or something that is not a picture', async () => {
    expect(['127.0.0.1', '10.1.2.3', '192.168.1.1', '169.254.169.254', '100.100.1.1', '::1', 'fd00::1', '::ffff:127.0.0.1'].every(isPrivateAddress)).toBe(true);
    expect(isPrivateAddress('93.184.216.34')).toBe(false);
    const resolve = async (h: string) => [h === 'evil.example' ? '10.0.0.5' : '93.184.216.34'];
    const never = (async () => new Response(new Uint8Array(JPG))) as unknown as typeof fetch;
    await expect(downloadStock('http://a.example/x.jpg', 'image', { resolve, fetchImpl: never })).rejects.toThrow(/https/);
    await expect(downloadStock('https://evil.example/x.jpg', 'image', { resolve, fetchImpl: never })).rejects.toThrow(/niet vertrouwd/);
    const hop = (async () => new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/x' } })) as unknown as typeof fetch;
    await expect(downloadStock('https://a.example/x.jpg', 'image', { resolve, fetchImpl: hop })).rejects.toThrow(/niet vertrouwd/);
    const html = (async () => new Response('<html>')) as unknown as typeof fetch;
    await expect(downloadStock('https://a.example/x.jpg', 'image', { resolve, fetchImpl: html })).rejects.toThrow(/geen gewoon beeld/);
    await expect(downloadStock('https://a.example/x.jpg', 'image', { resolve, fetchImpl: never, maxBytes: 10 })).rejects.toThrow(/te groot/);
  });
});

const tickAll = (app: App, run: SfRun, points: SfConfirm[] = ['pronunciation', 'watermark', 'facts', 'humor', 'explanation']) => points.forEach((p) => app.shortFactory.confirm(run.id, run.shorts[0].id, p, true));

/** One live Short with the paid voice, drawn and ready to judge. */
async function finished(app: App, pictures = 0) {
  pickVoice(app);
  await app.connectors.update('elevenlabs', { enabled: true });
  if (pictures) await app.connectors.update('openai-images', { enabled: true });
  const made = await app.shortFactory.create({ order: 'Make 1 Short about strange knights', pictures });
  const waiting = await app.shortFactory.start(made.id);
  await app.registry.approveAndRun(waiting.approvalId!);
  await app.shortFactory.get(made.id);
  return draw(app, await app.shortFactory.idle(made.id));
}

describe('Short Factory: trial, paid services and the way to YouTube', () => {
  it('allows three at once only after a trial with one Short went well', async () => {
    const { app } = online({});
    app.store.deleteDocument(SHORT_FACTORY, 'proef');
    app.usage.updateSettings({ mode: 'full' });
    await expect(app.shortFactory.create({ order: 'Make 3 Shorts about strange knights' })).rejects.toThrow(/proef met één Short/);
    const made = await app.shortFactory.create({ order: 'Make 3 Shorts about strange knights', pilot: true, count: 3 });
    expect(made).toMatchObject({ pilot: true, count: 1, language: 'en' });
    const waiting = await app.shortFactory.start(made.id);
    await app.registry.approveAndRun(waiting.approvalId!);
    await app.shortFactory.get(made.id);
    let run = await app.shortFactory.idle(made.id);
    expect(app.shortFactory.gate().open).toBe(false);
    run = await draw(app, run);
    expect(run.shorts).toHaveLength(1);
    expect(app.shortFactory.gate()).toMatchObject({ open: true });
    app.shortFactory.review(run.id, run.shorts[0].id, 'approved');
    expect(() => app.shortFactory.toYouTube(run.id, run.shorts[0].id)).toThrow(/proef gaat niet/);
    expect((await app.shortFactory.create({ order: 'Make 3 Shorts about strange knights' })).count).toBe(3);
    app.close();
  });

  it('uses the paid voice and pictures only within the approved order, books them, and saves pictures with their origin', async () => {
    const { app, n } = online();
    const run = await finished(app, 2);
    const s = run.shorts[0];
    expect(run.estimate.lines.map((l) => l.label).join()).toMatch(/ElevenLabs.*2 AI-achtergronden/);
    expect(n.count('/images/generations')).toBe(2);
    // The whole story in one request, cut into one piece for every scene.
    expect(n.count('/text-to-speech/')).toBe(1);
    expect(new Set(s.scenes.map((x) => x.voiceSha)).size).toBe(s.scenes.length);
    expect(s.scenes.every((x) => x.durationSec! > 0.5)).toBe(true);
    expect(s.scenes.filter((x) => x.picture)).toHaveLength(2);
    expect(app.assets.list().filter((a) => a.source === 'ai')[0]).toMatchObject({ model: 'gpt-image-2.6-flare', maker: 'OpenAI' });
    expect(app.usage.records().filter((r) => r.model.startsWith('elevenlabs:') && r.jobId === run.id)).toHaveLength(1);
    expect(s.voice).toMatchObject({ state: 'done', testOnly: false });
    expect(s.rights!.every((r) => r.ok)).toBe(true);

    // Speaking or drawing again costs money: first a yes for the amount.
    expect(() => app.shortFactory.redo(run.id, s.id, { part: 'voice' })).toThrow(/Dit kost ongeveer €/);
    expect(() => app.shortFactory.choose(run.id, s.id, { hookIndex: 3 })).toThrow(/Dit kost ongeveer €/);
    await expect(app.shortFactory.variants(run.id, s.id, 1, { count: 2 })).rejects.toThrow(/Dit kost ongeveer €/);
    expect(await app.shortFactory.variants(run.id, s.id, 1, { count: 2, costOk: true })).toHaveLength(2);
    expect(app.shortFactory.choose(run.id, s.id, { titleIndex: 2, thumbnailIndex: 1 }).shorts[0]).toMatchObject({ titleIndex: 2, thumbnailText: 'NO WAY', version: s.version });
    app.close();
  });

  it('switching on a paid voice later never makes an older order use it', async () => {
    const { app, n } = online();
    pickVoice(app);
    const made = await app.shortFactory.create({ order: 'Make 1 Short about strange knights' });
    await app.connectors.update('elevenlabs', { enabled: true });
    const waiting = await app.shortFactory.start(made.id);
    await app.registry.approveAndRun(waiting.approvalId!);
    await app.shortFactory.get(made.id);
    const run = await app.shortFactory.idle(made.id);
    expect(run.shorts[0].voice).toMatchObject({ state: 'done', testOnly: true });
    expect(n.count('/text-to-speech/')).toBe(0);
    app.close();
  });

  it('puts a Short ready for YouTube only when everything is judged, and uploads nothing', async () => {
    const { app } = online();
    let run = await finished(app);
    const id = run.shorts[0].id;
    expect(() => app.shortFactory.toYouTube(run.id, id)).toThrow(/Keur de preview eerst goed/);
    app.shortFactory.review(run.id, id, 'approved');
    expect(() => app.shortFactory.toYouTube(run.id, id)).toThrow(/Uitspraak/);
    tickAll(app, run);
    // One source: the goal is three. That stays blocked, whatever you tick.
    expect(() => app.shortFactory.toYouTube(run.id, id)).toThrow(/Bronnen/);
    app.store.putDocument(SHORT_FACTORY, { ...(app.store.getDocument<SfRun>(SHORT_FACTORY, run.id)!), sources: ['a', 'b', 'c'].map((x) => ({ title: x, url: `https://www.${x}.edu/x`, strength: 'strong' as const })), shorts: run.shorts.map((s) => ({ ...app.store.getDocument<SfRun>(SHORT_FACTORY, run.id)!.shorts[0], id: s.id, sources: [1, 2, 3] })) });
    run = app.shortFactory.toYouTube(run.id, id);
    const release = (await app.youtubeReleases.list())[0];
    expect(run.shorts[0].releaseId).toBe(release.id);
    expect(release).toMatchObject({ isShort: true, from: { kind: 'short_factory', id: run.id }, description: expect.stringMatching(/Sources:/) });
    expect(Object.values(release.parts).every((p) => p.status === 'draft')).toBe(true);
    expect(() => app.shortFactory.toYouTube(run.id, id)).toThrow(/staat al klaar/);
    app.close();
  });

  it('gives the seven report lines, and never calls something checked that was not', async () => {
    const { app } = online();
    const run = await finished(app);
    const before = shortReport(run.shorts[0]);
    expect(before.find((l) => l.id === 'audio')).toMatchObject({ ok: false });
    expect(before.find((l) => l.id === 'rights')).toMatchObject({ ok: true, label: 'Rechtencontrole geslaagd' });
    tickAll(app, run);
    const after = (await app.shortFactory.get(run.id)).shorts[0];
    expect(shortReport(after).find((l) => l.id === 'audio')).toMatchObject({ ok: true, label: 'Audio geslaagd' });
    expect(after.policy).toHaveLength(10);
    app.close();
  });

  it('refuses music with unknown rights', async () => {
    const { app } = online();
    const run = await finished(app);
    const a = app.assets.create({ name: 'Liedje', kind: 'audio', source: 'own', rights: 'unknown', tags: [], status: 'concept' } as never);
    app.assets.attach(a.id, { sha256: app.assetBlobs.put(writeWav(new Float32Array(100))), name: 'x.wav', mime: 'audio/wav', size: 10 });
    await expect(app.shortFactory.setMusic(run.id, run.shorts[0].id, a.id)).rejects.toThrow(/rechten zijn onbekend/);
    app.close();
  });

  it('stops at the limit before a paid voice and pays once after you raise it', async () => {
    const { app, n } = online();
    pickVoice(app);
    await app.connectors.update('elevenlabs', { enabled: true, dailyLimitUsd: 0.02 });
    const run = await approved(app, { order: 'Make 1 Short about strange knights', count: 1 });
    expect(run).toMatchObject({ status: 'stopped', error: expect.stringMatching(/daglimiet/) });
    expect(n.count('/text-to-speech/')).toBe(0);
    await app.connectors.update('elevenlabs', { dailyLimitUsd: 2 });
    app.shortFactory.resume(run.id);
    const on = await app.shortFactory.idle(run.id);
    expect(on.status).toBe('render');
    expect(n.count('/text-to-speech/')).toBe(1);
    app.close();
  });
});

describe('YouTube: planned upload and publishing', () => {
  const setup = () => {
    const uploads: Record<string, unknown>[] = [];
    const published: string[] = [];
    const curve = Array.from({ length: 100 }, (_, i) => ({ elapsedVideoTimeRatio: (i + 1) / 100, audienceWatchRatio: i < 60 ? 1 - i * 0.002 : 0.5 }));
    const api: YouTubeChannelApi = {
      demo: false,
      channel: async () => ({ id: 'UC1', title: 'ChronoMischief TV', subscribers: 200, views: 10, videoCount: 1 }),
      recentVideos: async () => [],
      videos: async (ids) => ids.map((id) => ({ id, title: 'T', publishedAt: '2026-12-01T00:00:00Z', views: 5, duration: 'PT40S', isShort: true })),
      analytics: async (q: AnalyticsQuery) => (q.dimensions?.[0] === 'elapsedVideoTimeRatio' ? curve : q.dimensions?.[0] === 'day' ? Array.from({ length: 30 }, () => ({ views: 100, subscribersGained: 3, subscribersLost: 1 })) : q.dimensions ? [{ creatorContentType: 'shorts', views: 900, estimatedMinutesWatched: 50 }, { creatorContentType: 'videoOnDemand', views: 10, estimatedMinutesWatched: 600 }] : [{ views: 900, averageViewDuration: 20, averageViewPercentage: 60, likes: 9, comments: 2, shares: 4, subscribersGained: 7 }]),
      upload: async (i) => (uploads.push({ ...i }), { videoId: 'VID12345' }),
      setThumbnail: async () => undefined,
      publish: async (id) => void published.push(id),
    };
    return { api, uploads, published };
  };
  const ready = async (app: App) => {
    const data = Buffer.from('v');
    const v = app.video.addAsset({ name: 's.mp4', mime: 'video/mp4', size: 1, sha256: app.videoBlobs.put(data), role: 'render' });
    const r = app.youtubeReleases.create({ title: 'T', description: 'D', videoAssetId: v.id, thumbnailConcept: 'X', isShort: true });
    const asked = await app.youtubeReleases.request(r.id, ['title', 'description', 'thumbnail', 'video']);
    for (const p of Object.values(asked.parts)) await app.registry.approveAndRun(p.approvalId!);
    return r.id;
  };

  it('plans only in the future, says so in the approval, and publishes only with one more approval', async () => {
    const yt = setup();
    const { app } = liveApp(undefined, { youtubeApi: yt.api });
    const id = await ready(app);
    await expect(app.youtubeReleases.requestUpload(id, '2026-12-17T09:10:00Z')).rejects.toThrow(/half uur/);
    await expect(app.youtubeReleases.requestPublish(id)).rejects.toThrow(/eerst privé/);
    const at = '2026-12-20T15:00:00.000Z';
    const up = await app.youtubeReleases.requestUpload(id, at);
    const a = (await app.docs.approvals.get(up.upload!.approvalId!))!;
    expect(a.preview).toMatch(/PRIVÉ tot .*OPENBAAR/);
    await app.registry.approveAndRun(a.id);
    expect(yt.uploads[0]).toMatchObject({ publishAt: at });

    expect(yt.published).toEqual([]);
    const pub = await app.youtubeReleases.requestPublish(id);
    expect((await app.docs.approvals.get(pub.publish!.approvalId!))!).toMatchObject({ toolName: 'youtube.publish', risk: 'high', preview: expect.stringMatching(/OPENBAAR/) });
    expect(yt.published).toEqual([]);
    await app.registry.approveAndRun(pub.publish!.approvalId!);
    expect(yt.published).toEqual(['VID12345']);
    expect((await app.youtubeReleases.get(id)).publish?.status).toBe('done');
    app.close();
  });

  it('a rejected publication stays private', async () => {
    const yt = setup();
    const { app } = liveApp(undefined, { youtubeApi: yt.api });
    const id = await ready(app);
    await app.registry.approveAndRun((await app.youtubeReleases.requestUpload(id)).upload!.approvalId!);
    await app.registry.reject((await app.youtubeReleases.requestPublish(id)).publish!.approvalId!);
    expect((await app.youtubeReleases.get(id)).publish).toBeUndefined();
    expect(yt.published).toEqual([]);
    app.close();
  });

  it('asks Google for reading, uploading and publishing apart', () => {
    const o = new YouTubeOAuth({ clientId: 'id', clientSecret: 'geheim', redirectUri: 'http://127.0.0.1:8787/api/youtube/oauth/callback', store: new MemoryYouTubeTokenStore() });
    const scopes = (...a: [boolean?, boolean?]) => new URL(o.start('http://localhost:4173', ...a).authorizeUrl).searchParams.get('scope')!.split(' ');
    expect(scopes()).toEqual([...YT_READ_SCOPES]);
    expect(scopes(true)).toEqual([...YT_READ_SCOPES, YT_UPLOAD_SCOPE]);
    expect(scopes(false, true)).toEqual([...YT_READ_SCOPES, YT_UPLOAD_SCOPE, YT_PUBLISH_SCOPE]);
  });

  it('keeps the other settings of the video when it makes it public', async () => {
    const sent: { method?: string; body?: string }[] = [];
    const f = (async (_u: string, init?: RequestInit) => (sent.push({ method: init?.method, body: init?.body as string }), Response.json({ items: [{ status: { privacyStatus: 'private', embeddable: false, selfDeclaredMadeForKids: false, uploadStatus: 'processed' } }] }))) as unknown as typeof fetch;
    await new OAuthYouTubeApi(async () => 't', f).publish('VID12345');
    expect(sent).toHaveLength(2);
    expect(JSON.parse(sent[1].body!)).toEqual({ id: 'VID12345', status: { embeddable: false, selfDeclaredMadeForKids: false, privacyStatus: 'public' } });
  });

  it('shows retention, the way to monetization and scenarios without a promise', async () => {
    const { app } = liveApp(undefined, { youtubeApi: setup().api });
    const i = await app.youtubeGrowth.insight('VID12345');
    expect(i).toMatchObject({ shares: 4, retention: 60, drop: { at: 0.61 } });
    const m = await app.youtubeGrowth.monetization();
    expect(m).toMatchObject({ subscribers: 200, shortsViews90: 900, watchHours365: 10, growth: [{ subscribers: 2 }, { subscribers: 14 }, { subscribers: 60 }] });
    expect(m.scenarios).toHaveLength(3);
    expect(m.scenarios.every((s) => s.detail.endsWith(SF_NO_GUARANTEE))).toBe(true);
    expect(scenarios(200, 0, 0)[0].detail).toMatch(/niet te berekenen/);
    app.close();
  });

  it('names the scene where viewers left', () => {
    const curve = Array.from({ length: 20 }, (_, i) => ({ at: (i + 1) / 20, watching: i < 10 ? 1 : 0.6 }));
    const short = { scenes: ['a', 'b', 'c', 'd'].map((line) => ({ line, durationSec: 5 })) } as never;
    expect(moments(curve, short)).toMatchObject({ drop: { scene: 2, line: 'c', atSec: 11 }, best: { scene: 1 } });
    expect(moments([], short)).toEqual({});
  });

  it('makes a weekly report from real numbers and ideas, or none at all', async () => {
    const { app } = liveApp((req) => (/growth analyst/.test(req.system ?? '') ? JSON.stringify({ topics: [{ title: 'Goose trial', why: 'inschatting' }], formats: [], extra: 1 }) : undefined));
    app.store.deleteDocument(SHORT_FACTORY, 'proef');
    await expect(app.youtubeGrowth.makeWeekly()).rejects.toThrow(/nog geen cijfers/);
    app.store.putDocument(SHORT_FACTORY, { id: 'r', test: false, shorts: [], ideas: [{ id: 'i', title: 'Goose', angle: 'a', total: 80, scores: {}, sources: [1] }] } as never);
    const w = await app.youtubeGrowth.makeWeekly();
    expect(w).toMatchObject({ origin: 'model', lists: { topics: [{ title: 'Goose trial' }], avoid: [] } });
    expect(w.basis.join()).toMatch(/Geen kanaalcijfers.*Geen retentie/);
    expect(app.youtubeGrowth.weekly()).toHaveLength(1);
    expect(NOW.toISOString()).toBe(w.at);
    app.close();
  });
});
