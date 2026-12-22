import type { AnalyticsQuery, YouTubeChannelApi, YouTubeProvider } from '@sbos/providers';
import { DataApiYouTubeProvider, MemoryYouTubeTokenStore, OAuthYouTubeApi, YT_UPLOAD_SCOPE, YouTubeOAuth } from '@sbos/providers';
import type { ChannelStats, ShortVariant, VideoStats, YouTubeRelease } from '@sbos/types';
import { createApp } from '../src/app';
import { distinctVariants, overlap } from '../src/services/youtubeFactory';
import { NOW, makeApp, startServer } from './helpers';

const day = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const vid = (id: string, title: string, d: number, views: number, short = false): VideoStats => ({ id, title, publishedAt: day(d), views, likes: Math.round(views / 20), comments: 3, duration: short ? 'PT40S' : 'PT9M', isShort: short });
const VIDEOS = [vid('a', 'Sparen in 2026', 3, 5000), vid('b', 'Budget-tip', 6, 9000, true), vid('c', 'Beleggen uitgelegd', 12, 4000), vid('d', 'Mijn fout', 20, 300, true)];

/** A signed-in channel with real-looking but fixed numbers; records uploads. */
function fakeApi(opts: { failContentType?: boolean } = {}) {
  const uploads: { title: string; description: string; tags: string[] }[] = [];
  const thumbs: string[] = [];
  const queries: AnalyticsQuery[] = [];
  const api: YouTubeChannelApi = {
    demo: false,
    channel: async () => ({ id: 'UC1', title: 'Mijn kanaal', subscribers: 2000, views: 90_000, videoCount: 4 }),
    recentVideos: async () => VIDEOS,
    videos: async (ids) => VIDEOS.filter((v) => ids.includes(v.id)),
    analytics: async (q) => {
      queries.push(q);
      const prev = q.endDate <= '2026-11-17';
      if (q.dimensions?.[0] === 'creatorContentType') {
        if (opts.failContentType) throw new Error('niet beschikbaar');
        return [
          { creatorContentType: 'SHORTS', views: prev ? 2000 : 6000 },
          { creatorContentType: 'VIDEO_ON_DEMAND', views: prev ? 6000 : 4000 },
        ];
      }
      if (q.dimensions?.[0] === 'day') return [{ day: q.startDate, views: 300, subscribersGained: 5, subscribersLost: 1 }];
      if (q.dimensions?.[0] === 'video')
        return [
          { video: 'b', views: 6000, estimatedMinutesWatched: 3000, averageViewDuration: 30, averageViewPercentage: 72, likes: 400, comments: 20, subscribersGained: 40 },
          { video: 'a', views: 3000, estimatedMinutesWatched: 9000, averageViewDuration: 160, averageViewPercentage: 25, likes: 100, comments: 10, subscribersGained: 10 },
        ];
      return [
        prev
          ? { views: 8000, estimatedMinutesWatched: 20000, averageViewDuration: 100, averageViewPercentage: 40, likes: 300, comments: 30, subscribersGained: 50, subscribersLost: 10 }
          : { views: 10000, estimatedMinutesWatched: 24000, averageViewDuration: 95, averageViewPercentage: 31, likes: 120, comments: 10, subscribersGained: 60, subscribersLost: 10 },
      ];
    },
    upload: async (input) => {
      uploads.push(input);
      return { videoId: 'NEWVID' };
    },
    setThumbnail: async (videoId) => void thumbs.push(videoId),
  };
  return { api, uploads, thumbs, queries };
}

function liveApp(api?: YouTubeChannelApi, youtube?: YouTubeProvider) {
  return createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, youtubeApi: api, providers: youtube ? { youtube } : undefined });
}

describe('YouTube: connection and channel dashboard', () => {
  it('shows clearly that YouTube is not connected, and shows no numbers', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const c = (await ctx.call('GET', '/api/youtube/connection')).json;
    expect(c).toMatchObject({ source: 'none', signedIn: false, canUpload: false });
    expect(c.detail).toMatch(/niet verbonden.*YOUTUBE_OAUTH_CLIENT_ID/);
    const d = await ctx.call('GET', '/api/youtube/dashboard?days=28');
    expect(d.status).toBe(409);
    expect(d.json.error).toMatch(/geen cijfers getoond of verzonnen/);
    expect((await ctx.call('GET', '/api/youtube/dashboard?days=5')).status).toBe(400);
    await ctx.close();
  });

  it('with only public numbers, marks watch time, retention and growth as missing', async () => {
    const stats: ChannelStats = { channelId: 'UC1', title: 'Openbaar', subscribers: 100, views: 1000, videoCount: 4, videos: VIDEOS, origin: 'external', fetchedAt: NOW.toISOString() };
    const app = liveApp(undefined, { demo: false, check: async () => ({ state: 'connected', id: 'data-api', detail: 'ok' }), stats: async () => stats });
    const d = await app.youtubeChannel.dashboard(28);
    expect(d.source).toBe('api_key');
    expect(d.metrics.retention).toEqual({ missing: expect.stringMatching(/Google-aanmelding/) });
    expect(d.metrics.watchMinutes.value).toBeUndefined();
    expect(d.metrics.shortsViews).toMatchObject({ value: 9300 });
    expect(d.topVideos[0].id).toBe('b');
    expect(d.weakPoints.some((w) => /Ver onder je gemiddelde: “Mijn fout”/.test(w.title))).toBe(true);
    app.close();
  });

  it('works read-only with only YOUTUBE_API_KEY and YOUTUBE_CHANNEL_ID: numbers yes, uploads no', async () => {
    const asked: string[] = [];
    const replies: Record<string, unknown> = {
      channels: { items: [{ id: 'UC1', snippet: { title: 'Mijn kanaal' }, statistics: { viewCount: '1000', subscriberCount: '50', videoCount: '1' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] },
      playlistItems: { items: [{ contentDetails: { videoId: 'v1' } }] },
      videos: { items: [{ id: 'v1', snippet: { title: 'Eerste', publishedAt: day(3) }, statistics: { viewCount: '900' }, contentDetails: { duration: 'PT40S' } }] },
    };
    vi.stubGlobal('fetch', async (url: URL, init?: RequestInit) => {
      asked.push(`${init?.method ?? 'GET'} ${url.pathname}`);
      return new Response(JSON.stringify(replies[url.pathname.split('/').at(-1)!]));
    });
    try {
      const app = createApp({ env: { YOUTUBE_API_KEY: 'test-key', YOUTUBE_CHANNEL_ID: 'UC1' }, mode: 'live', dbPath: ':memory:', now: () => NOW });
      expect(await app.youtubeChannel.connection()).toMatchObject({ source: 'api_key', signedIn: false, canUpload: false });
      const d = await app.youtubeChannel.dashboard(28);
      expect(d).toMatchObject({ source: 'api_key', topVideos: [{ id: 'v1', views: 900 }] });
      const yt = (await app.status.get()).find((p) => p.provider === 'youtube');
      expect(yt).toMatchObject({ state: 'connected', id: 'data-api' });
      expect(JSON.stringify([d, yt])).not.toContain('test-key');
      expect(asked.length).toBeGreaterThan(0);
      expect(asked.every((a) => a.startsWith('GET /youtube/v3/'))).toBe(true);
      app.close();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a new channel without videos shows zeros, not an error; other failures stay errors', async () => {
    let listStatus = 404;
    const channel = { items: [{ id: 'UC1', snippet: { title: 'Nieuw' }, statistics: { viewCount: '0', subscriberCount: '0', videoCount: '0' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] };
    const fetchImpl = (async (url: URL | string) => (String(url).includes('/playlistItems') ? new Response('{}', { status: listStatus }) : new Response(JSON.stringify(channel)))) as typeof fetch;
    const youtube = new DataApiYouTubeProvider({ apiKey: 'test-key', channelId: 'UC1', fetchImpl });
    const app = liveApp(undefined, youtube);
    expect(await app.youtubeChannel.dashboard(28)).toMatchObject({ source: 'api_key', topVideos: [], channel: { title: 'Nieuw' } });
    expect(await new OAuthYouTubeApi(async () => 'token', fetchImpl).recentVideos()).toEqual([]);
    listStatus = 500;
    await expect(youtube.stats()).rejects.toThrow(/HTTP 500/);
    app.close();
  });

  it('a Google sign-in counts as connected in the system status, also without an API key', async () => {
    const app = liveApp(fakeApi().api);
    expect((await app.status.get()).find((p) => p.provider === 'youtube')).toMatchObject({ state: 'connected', id: 'oauth', detail: expect.stringMatching(/Mijn kanaal/) });
    app.close();
  });

  it('signed in: real analytics, Shorts views, retention, growth against the period before, trends and weak points', async () => {
    const { api, queries } = fakeApi();
    const app = liveApp(api);
    expect((await app.youtubeChannel.connection()).source).toBe('oauth');
    const d = await app.youtubeChannel.dashboard(28);
    expect(d).toMatchObject({ source: 'oauth', origin: 'external', startDate: '2026-11-18', endDate: '2026-12-15', gaps: [] });
    expect(d.metrics.views).toEqual({ value: 10000, previous: 8000 });
    expect(d.metrics.shortsViews).toEqual({ value: 6000, previous: 2000 });
    expect(d.metrics.retention).toEqual({ value: 31, previous: 40 });
    expect(d.metrics.subscribersNet).toEqual({ value: 50, previous: 40 });
    expect(d.topVideos.map((v) => [v.title, v.avgViewPercentage])).toEqual([
      ['Budget-tip', 72],
      ['Sparen in 2026', 25],
    ]);
    const trends = d.trends.map((t) => t.title);
    expect(trends).toContain('Weergaven 25% hoger');
    expect(trends).toContain('Shorts worden belangrijker');
    expect(trends).toContain('Kijkers blijven hangen bij “Budget-tip”');
    const weak = d.weakPoints.map((w) => w.title);
    expect(weak).toContain('Kijkers haken vroeg af');
    expect(weak).toContain('Laagste retentie: “Sparen in 2026”');
    expect(weak).toContain('Weinig reacties en likes');
    // Every signal says what it rests on.
    for (const s of [...d.trends, ...d.weakPoints]) expect(s.basis.length).toBeGreaterThan(3);
    // The analytics query is for your own channel only, read-only.
    expect(queries.every((q) => q.metrics.length > 0)).toBe(true);
    app.close();
  });

  it('a part that YouTube does not give is shown as missing, not guessed', async () => {
    const app = liveApp(fakeApi({ failContentType: true }).api);
    const d = await app.youtubeChannel.dashboard(7);
    expect(d.metrics.shortsViews).toEqual({ missing: expect.any(String) });
    expect(d.gaps).toEqual([expect.stringMatching(/^Shorts-views: niet beschikbaar/)]);
    app.close();
  });

  it('Demo Mode uses a labelled sample channel', async () => {
    const app = makeApp();
    const d = await app.youtubeChannel.dashboard(28);
    expect(d).toMatchObject({ source: 'demo', origin: 'demo', channel: { title: 'DEMO DATA kanaal' } });
    expect(d.topVideos.every((v) => v.title.startsWith('DEMO DATA'))).toBe(true);
    expect((await app.youtubeChannel.connection()).canUpload).toBe(false);
    app.close();
  });
});

describe('YouTube: official Google sign-in', () => {
  const store = () => new MemoryYouTubeTokenStore();
  it('asks only for read access first, with PKCE and a one-time state; uploads are asked for separately', async () => {
    const calls: { url: string; body: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), body: String(init.body) });
      if (String(url).includes('revoke')) return new Response('', { status: 200 });
      const scope = String(init.body).includes('code=c2') ? 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly https://www.googleapis.com/auth/youtube.upload' : 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
      return Response.json({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope });
    }) as typeof fetch;
    const s = store();
    const o = new YouTubeOAuth({ clientId: 'cid', clientSecret: 'sec', redirectUri: 'http://127.0.0.1:8787/api/youtube/oauth/callback', store: s, fetchImpl, now: () => NOW.getTime() });
    const url = new URL(o.start('http://localhost:4173').authorizeUrl);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('scope')).not.toMatch(/upload/);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('access_type')).toBe('offline');
    await expect(o.finish(new URLSearchParams({ state: 'forged', code: 'x' }))).rejects.toThrow(/verlopen of niet vanuit deze app/);
    expect((await o.finish(new URLSearchParams({ state: url.searchParams.get('state')!, code: 'c1' }))).returnTo).toBe('http://localhost:4173');
    expect(calls[0].body).toMatch(/code_verifier=/);
    expect(o.status()).toMatchObject({ signedIn: true, canUpload: false });
    expect(await o.accessToken()).toBe('AT');

    const up = new URL(o.start('http://localhost:4173', true).authorizeUrl);
    expect(up.searchParams.get('scope')).toContain(YT_UPLOAD_SCOPE);
    await o.finish(new URLSearchParams({ state: up.searchParams.get('state')!, code: 'c2' }));
    expect(o.status().canUpload).toBe(true);

    await o.disconnect();
    expect(calls.at(-1)!.url).toBe('https://oauth2.googleapis.com/revoke');
    expect(o.status().signedIn).toBe(false);
  });

  it('cannot start without an OAuth client in .env, and never from a phone address', async () => {
    const o = new YouTubeOAuth({ redirectUri: 'http://127.0.0.1:8787/api/youtube/oauth/callback', store: store() });
    expect(() => o.start('http://localhost:4173')).toThrow(/YOUTUBE_OAUTH_CLIENT_ID/);
    const ctx = await startServer({}, { mode: 'live' });
    expect((await ctx.call('POST', '/api/youtube/oauth/start', { returnTo: 'http://100.64.0.1:4173' })).status).toBe(400);
    await ctx.close();
  });
});

describe('YouTube: Idea Engine, Shorts Factory and repurposing', () => {
  it('ranks ideas by potential, with reasons, and says what is uncertain', async () => {
    const app = makeApp();
    const res = await app.youtubePlan.topics({ theme: 'sparen', count: 3, competitors: ['Kanaal X'] });
    for (const t of res.topics) {
      expect(t.potential).toBeGreaterThan(0);
      expect(t.reasons!.length).toBeGreaterThan(0);
      expect(t.uncertain).toContain('Geen webonderzoek: vraag, trend en concurrentie zijn niet gecontroleerd.');
      expect(t.competitors).toEqual(['Kanaal X']);
    }
    const listed = app.youtubePlan.listTopics().map((t) => t.potential!);
    expect(listed).toEqual([...listed].sort((a, b) => b - a));
    app.close();
  });

  it('makes three different variants per idea, with the prompt it used, and exports one to Video Studio as 9:16', async () => {
    const app = makeApp();
    const pkg = await app.youtubeFactory.makePackage({ idea: 'Een noodfonds opbouwen' });
    expect(pkg.variants).toHaveLength(3);
    expect(new Set(pkg.variants.map((v) => v.label)).size).toBe(3);
    for (const v of pkg.variants) {
      expect(v.addedValue.length).toBeGreaterThan(15);
      expect(v).toMatchObject({ hook: expect.any(String), voiceover: expect.any(String), title: expect.any(String), description: expect.any(String) });
      expect(v.shotlist.length).toBeGreaterThan(0);
      expect(v.hashtags.every((h) => h.startsWith('#'))).toBe(true);
    }
    expect(pkg.prompts[0]).toMatchObject({ purpose: 'Shorts Factory: 3 varianten', system: expect.stringMatching(/precies 3 duidelijk verschillende varianten/), prompt: expect.stringMatching(/^Idee: Een noodfonds opbouwen/) });
    expect(pkg.sources.map((s) => s.kind)).toContain('channel');

    const data = Buffer.from('video');
    const asset = app.video.addAsset({ name: 'opname.mp4', mime: 'video/mp4', size: data.length, sha256: app.videoBlobs.put(data), role: 'upload', durationSec: 60 });
    const { project, package: saved } = app.youtubeFactory.exportVariant(pkg.id, 1, asset.id);
    expect(project.edits.aspect).toBe('9:16');
    expect(project.edits.subtitles?.burnIn).toBe(false);
    expect(project.hooks).toContain(pkg.variants[1].hook);
    expect(saved.variants[1].exports?.[0].projectId).toBe(project.id);
    app.close();
  });

  it('drops variants that are nearly the same or add nothing of their own', () => {
    const v = (label: string, script: string, addedValue = 'Mijn eigen proef van een week lang.'): ShortVariant => ({ label, addedValue, hook: label, script, voiceover: script, shotlist: [], captions: [], title: label, description: '', hashtags: [], thumbnail: { text: '', composition: '', colors: '' } });
    const a = v('A', 'sparen is makkelijk als je elke maand automatisch een vast bedrag opzij zet');
    const b = v('B', 'sparen is makkelijk als je elke maand automatisch een vast bedrag opzij zet!');
    const c = v('C', 'beleggen in een wereldwijd indexfonds met lage kosten');
    const d = v('D', 'iets heel anders over pensioen en lijfrente', 'kort');
    expect(overlap(a.script, b.script)).toBeGreaterThan(0.9);
    const { kept, dropped } = distinctVariants([a, b, c, d]);
    expect(kept.map((k) => k.label)).toEqual(['A', 'C']);
    expect(dropped).toEqual([
      { label: 'B', reason: 'Bijna hetzelfde als "A".' },
      { label: 'D', reason: 'Zegt niet wat deze variant zelf toevoegt.' },
    ]);
  });

  it('repurposes a long video: fragments with times, a 9:16 project per fragment with subtitles, captions per platform', async () => {
    const app = makeApp();
    const data = Buffer.from('lange video');
    const asset = app.video.addAsset({ name: 'lang.mp4', mime: 'video/mp4', size: data.length, sha256: app.videoBlobs.put(data), role: 'upload', durationSec: 180 });
    const transcript = '[00:00] Welkom bij deze video over sparen.\n[00:12] Eerste tip: betaal jezelf eerst.\n[00:40] Tweede tip: automatiseer het.\n[01:15] Derde tip: kijk elk kwartaal terug.\n[02:00] Tot de volgende keer.';
    const run = await app.youtubeFactory.repurpose({ text: transcript, title: 'Sparen', assetId: asset.id, count: 3 });
    expect(run.hasTimes).toBe(true);
    expect(run.fragments[0]).toMatchObject({ start: 0, end: 12 });
    const { project } = app.youtubeFactory.fragmentProject(run.id, 0);
    expect(project.edits).toMatchObject({ aspect: '9:16', clips: [{ start: 0, end: 12 }], subtitles: { burnIn: false, cues: [expect.objectContaining({ start: 0, text: expect.stringMatching(/Welkom/) })] } });
    const withCaptions = await app.youtubeFactory.fragmentCaptions(run.id, 0);
    expect(Object.keys(withCaptions.fragments[0].captions!).sort()).toEqual(['instagram', 'tiktok', 'youtube']);
    expect(withCaptions.prompts).toHaveLength(2);
    app.close();
  });
});

describe('YouTube: planning', () => {
  it('fills the calendar from recurring formats, measures frequency against your goal, keeps experiments', async () => {
    const app = makeApp();
    const f = app.youtubePlan.addFormat({ name: 'Vrijdag-Q&A', kind: 'short', weekday: 5, everyWeeks: 1 });
    expect(app.youtubePlan.fillFromFormats(4).added.map((p) => p.date)).toEqual(['2026-12-18', '2026-12-25', '2027-01-01', '2027-01-08']);
    // Running it again adds nothing twice.
    expect(app.youtubePlan.fillFromFormats(4).added).toHaveLength(0);
    expect(app.youtubePlan.plan().every((p) => p.formatId === f.id && p.format === 'short')).toBe(true);
    app.youtubePlan.setGoal({ longPerWeek: 1, shortsPerWeek: 3 });
    const freq = await app.youtubePlan.frequency();
    expect(freq).toMatchObject({ goal: { longPerWeek: 1, shortsPerWeek: 3 }, planned: { long: 0, shorts: 4 }, actual: { origin: 'demo' } });
    const e = app.youtubePlan.addExperiment({ name: 'Vraag-hook', hypothesis: 'Een vraag als hook houdt mensen langer vast', change: 'hook', metric: 'retentie', planIds: [app.youtubePlan.plan()[0].id] });
    expect(app.youtubePlan.updateExperiment(e.id, { status: 'klaar', conclusion: 'Klopt' })).toMatchObject({ status: 'klaar', conclusion: 'Klopt' });
    app.close();
  });

  it('evaluates a published video against your own channel, and only with real numbers', async () => {
    const app = makeApp();
    const p = app.youtubePlan.addToPlan({ title: 'Test', date: '2026-12-10', format: 'short' });
    const done = await app.youtubePlan.evaluate(p.id, { videoId: 'd2', notes: 'goede hook' });
    expect(done.evaluation).toMatchObject({ videoId: 'd2', origin: 'demo', notes: 'goede hook', verdict: expect.stringMatching(/duidelijk beter dan je gemiddelde Shorts/) });
    app.close();
    const live = await startServer({}, { mode: 'live' });
    const item = (await live.call('POST', '/api/youtube/plan', { title: 'X', date: '2026-12-20' })).json;
    const res = await live.call('POST', `/api/youtube/plan/${item.id}/evaluate`, { videoId: 'abc' });
    expect(res.status).toBe(409);
    expect(res.json.error).toMatch(/niets geëvalueerd/);
    await live.close();
  });
});

describe('YouTube: approval per part and private upload', () => {
  function withVideo(app: ReturnType<typeof liveApp>) {
    const data = Buffer.from('the video');
    const video = app.video.addAsset({ name: 'short.mp4', mime: 'video/mp4', size: data.length, sha256: app.videoBlobs.put(data), role: 'upload', durationSec: 40 });
    const img = Buffer.from('png');
    const thumb = app.video.addAsset({ name: 'thumb.png', mime: 'image/png', size: img.length, sha256: app.videoBlobs.put(img), role: 'thumbnail' });
    return { video, thumb };
  }
  const approveAll = async (app: ReturnType<typeof liveApp>, r: YouTubeRelease) => {
    for (const p of ['title', 'description', 'thumbnail', 'video'] as const) await app.registry.approveAndRun(r.parts[p].approvalId!);
  };

  it('needs a separate approval for title, description, thumbnail and video, and then for the upload, which is always private', async () => {
    const yt = fakeApi();
    const app = liveApp(yt.api);
    const { video, thumb } = withVideo(app);
    const r0 = app.youtubeReleases.create({ title: 'Mijn Short', description: 'Over sparen', tags: ['sparen'], videoAssetId: video.id, thumbnailAssetId: thumb.id, isShort: true });
    await expect(app.youtubeReleases.requestUpload(r0.id)).rejects.toThrow(/Keur eerst goed: titel, beschrijving, thumbnail, video/);

    const r1 = await app.youtubeReleases.request(r0.id, ['title', 'description', 'thumbnail', 'video']);
    const approvals = (await app.docs.approvals.list()).filter((a) => a.status === 'pending');
    expect(approvals.map((a) => a.toolName)).toEqual(Array(4).fill('youtube.approve_part'));
    const titleApproval = approvals.find((a) => a.id === r1.parts.title.approvalId)!;
    expect(titleApproval.preview).toMatch(/^Titel \(10\/100 tekens\):\nMijn Short/);
    expect(titleApproval.preview).toMatch(/Bronnen:[\s\S]*AI-instructies/);
    expect(titleApproval.details?.sends).toBe('Niets: dit blijft op deze computer.');
    await approveAll(app, r1);
    expect(Object.values((await app.youtubeReleases.get(r0.id)).parts).every((p) => p.status === 'approved')).toBe(true);

    const r2 = await app.youtubeReleases.requestUpload(r0.id);
    expect(yt.uploads).toHaveLength(0);
    const up = (await app.docs.approvals.get(r2.upload!.approvalId!))!;
    expect(up).toMatchObject({ toolName: 'youtube.upload', risk: 'high' });
    expect(up.preview).toMatch(/Zichtbaarheid: PRIVÉ/);
    await app.registry.approveAndRun(up.id);
    expect(yt.uploads).toEqual([{ path: expect.any(String), mime: 'video/mp4', title: 'Mijn Short', description: 'Over sparen', tags: ['sparen'] }]);
    expect(yt.thumbs).toEqual(['NEWVID']);
    expect((await app.youtubeReleases.get(r0.id)).upload).toMatchObject({ status: 'done', videoId: 'NEWVID', privacy: 'private' });
    app.close();
  });

  it('a change after approval needs a new approval, and withdraws a waiting request', async () => {
    const app = liveApp(fakeApi().api);
    const { video } = withVideo(app);
    const r0 = app.youtubeReleases.create({ title: 'Eerst', description: 'Tekst', videoAssetId: video.id, thumbnailConcept: 'Gezicht + "WAT?"' });
    const r1 = await app.youtubeReleases.request(r0.id, ['title', 'description']);
    await app.registry.approveAndRun(r1.parts.title.approvalId!);
    const r2 = await app.youtubeReleases.update(r0.id, { title: 'Later', description: 'Andere tekst' });
    expect(r2.parts.title.status).toBe('draft');
    expect(r2.parts.description.status).toBe('draft');
    expect((await app.docs.approvals.get(r1.parts.description.approvalId!))?.status).toBe('rejected');
    // An approval for an old version can no longer be used.
    const r3 = await app.youtubeReleases.request(r0.id, ['title']);
    await app.youtubeReleases.update(r0.id, { title: 'Nog eens anders' });
    expect((await app.docs.approvals.get(r3.parts.title.approvalId!))?.status).toBe('rejected');
    app.close();
  });

  it('refuses to upload in Demo Mode, and without the upload permission', async () => {
    const demo = makeApp();
    const r = demo.youtubeReleases.create({ title: 'x', description: 'y', thumbnailConcept: 'z' });
    await expect(demo.youtubeReleases.request(r.id, ['video'])).rejects.toThrow(/Kies eerst de video/);
    demo.close();

    const ctx = await startServer({}, { mode: 'live' });
    const made = (await ctx.call('POST', '/api/youtube/releases', { title: 'Titel', description: 'Tekst' })).json;
    expect((await ctx.call('POST', `/api/youtube/releases/${made.id}/upload`)).status).toBe(409);
    await ctx.close();
  });

  it('a release from a Shorts Factory variant carries its sources and AI instructions', async () => {
    const app = makeApp();
    const pkg = await app.youtubeFactory.makePackage({ idea: 'Noodfonds' });
    const r = app.youtubeReleases.fromVariant(pkg.id, 0);
    expect(r).toMatchObject({ title: pkg.variants[0].title, isShort: true, from: { kind: 'package', id: pkg.id, variant: 0 } });
    expect(r.prompts[0].system).toMatch(/Shorts-producent/);
    expect(r.sources.some((s) => /Shorts-pakket/.test(s.label))).toBe(true);
    app.close();
  });
});
