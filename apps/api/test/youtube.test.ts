import { DataApiYouTubeProvider } from '@sbos/providers';
import { startServer } from './helpers';

const transcript = '[00:00] Welkom bij deze video over sparen.\n[00:12] Eerste tip: betaal jezelf eerst.\n[00:40] Tweede tip: automatiseer het.\n[01:15] Derde tip: kijk elk kwartaal terug.\n[02:00] Tot de volgende keer.';

describe('youtube studio', () => {
  it('turns a long video into several Shorts drafts, each with its fragment, and none published', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const res = (await ctx.call('POST', '/api/youtube/shorts', { text: transcript, title: 'Sparen voor beginners', count: 3 })).json;
    expect(res).toMatchObject({ timestamps: true, source: 'Sparen voor beginners' });
    expect(res.drafts).toHaveLength(3);
    expect(res.drafts[0]).toMatchObject({ status: 'draft', brief: { format: 'short_script', platform: 'youtube' } });
    expect(res.drafts[0].versions[0].text).toMatch(/Fragment: 00:00–00:12 uit "Sparen voor beginners"/);
    expect(res.drafts[0].versions[0].source.origin).toBe('demo');
    expect(new Set(res.drafts.map((d: { derivedFrom: string }) => d.derivedFrom)).size).toBe(1);
    expect((await ctx.call('POST', '/api/youtube/shorts', { text: 'te kort' })).status).toBe(400);
    expect((await ctx.call('POST', '/api/youtube/shorts', { text: transcript, fileId: 'x' })).status).toBe(400);
    await ctx.close();
  });

  it('in Live Mode without a model it says so instead of making something up', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const res = await ctx.call('POST', '/api/youtube/shorts', { text: transcript });
    expect(res.status).toBe(424);
    expect(res.json.error).toMatch(/taalmodel/);
    await ctx.close();
  });

  it('subtitles are made locally, exported as SRT only after approval', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const res = (await ctx.call('POST', '/api/youtube/subtitles', { text: transcript, title: 'Sparen' })).json;
    expect(res).toMatchObject({ cues: 5, estimated: false, how: 'transcript', draft: { brief: { format: 'subtitles' } } });
    expect(res.draft.versions[0]).toMatchObject({ source: { origin: 'user', detail: 'lokaal gemaakt' } });
    expect((await fetch(`${ctx.base}/api/content/drafts/${res.draft.id}/export`)).status).toBe(409);

    const submitted = (await ctx.call('POST', `/api/content/drafts/${res.draft.id}/submit`, { versionId: res.draft.versions[0].id })).json;
    await ctx.call('POST', `/api/approvals/${submitted.approvalId}/approve`, {});
    const file = await fetch(`${ctx.base}/api/content/drafts/${res.draft.id}/export`);
    expect(file.headers.get('content-disposition')).toMatch(/\.srt"$/);
    expect(await file.text()).toMatch(/^1\n00:00:00,000 --> 00:00:07,000\nWelkom/);

    const script = (await ctx.call('POST', '/api/youtube/subtitles', { text: 'Hallo allemaal. Vandaag gaan we het over sparen hebben, en over waarom beginnen belangrijker is dan het bedrag.' })).json;
    expect(script).toMatchObject({ estimated: true, how: 'script' });
    expect(script.draft.versions[0].rationale).toMatch(/Geschatte tijden/);
    await ctx.close();
  });

  it('channel numbers only through the official connection; without it nothing is shown or analysed', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    expect((await ctx.call('GET', '/api/youtube/stats')).json).toEqual({ connected: false, detail: expect.stringMatching(/YOUTUBE_API_KEY/) });
    expect((await ctx.call('POST', '/api/youtube/stats/analyze')).status).toBe(409);
    const status = (await ctx.call('GET', '/api/status')).json;
    expect(status.providers.find((p: { provider: string }) => p.provider === 'youtube')).toMatchObject({ state: 'not_configured' });
    await ctx.close();

    const demo = await startServer({}, { mode: 'demo' });
    const stats = (await demo.call('GET', '/api/youtube/stats')).json;
    expect(stats).toMatchObject({ connected: true, stats: { origin: 'demo', title: 'DEMO DATA kanaal' } });
    const analysis = (await demo.call('POST', '/api/youtube/stats/analyze')).json;
    expect(analysis).toMatchObject({ origin: 'demo', basedOn: { videos: 6, statsOrigin: 'demo' } });
    await demo.close();
  });

  it('the Data API client is read-only, sends the key only as the API asks, and maps the numbers', async () => {
    const seen: string[] = [];
    const fetchImpl = (async (url: URL) => {
      seen.push(url.pathname.split('/').pop()!);
      const body: Record<string, unknown> = {
        channels: { items: [{ id: 'UC1', snippet: { title: 'Mijn kanaal' }, statistics: { viewCount: '900', subscriberCount: '50', videoCount: '2' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] },
        playlistItems: { items: [{ contentDetails: { videoId: 'v1' } }, { contentDetails: { videoId: 'v2' } }] },
        videos: { items: [{ id: 'v1', snippet: { title: 'Lang', publishedAt: '2026-12-01T10:00:00Z' }, statistics: { viewCount: '700', likeCount: '30' }, contentDetails: { duration: 'PT10M2S' } }, { id: 'v2', snippet: { title: 'Kort', publishedAt: '2026-12-02T10:00:00Z' }, statistics: { viewCount: '200' }, contentDetails: { duration: 'PT40S' } }] },
      };
      return new Response(JSON.stringify(body[url.pathname.split('/').pop()!]), { status: 200 });
    }) as unknown as typeof fetch;
    const yt = new DataApiYouTubeProvider({ apiKey: 'test-key', channelId: 'UC1', fetchImpl, now: () => new Date('2026-12-18T00:00:00Z') });
    expect(await yt.check()).toMatchObject({ state: 'connected', detail: 'Verbonden (alleen lezen) — Mijn kanaal' });
    const stats = await yt.stats();
    expect(stats).toMatchObject({ title: 'Mijn kanaal', subscribers: 50, views: 900, origin: 'external' });
    expect(stats.videos.map((v) => [v.title, v.isShort])).toEqual([['Lang', false], ['Kort', true]]);
    expect(seen.every((p) => ['channels', 'playlistItems', 'videos'].includes(p))).toBe(true);
    expect(JSON.stringify(stats)).not.toContain('test-key');
  });
});
