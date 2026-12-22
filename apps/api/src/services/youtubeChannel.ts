import type { ChannelDashboard, ChannelSignal, ChannelStats, ChannelSource, Metric, TopVideo, VideoStats, YouTubeConnection, YtPeriod } from '@sbos/types';
import type { AnalyticsRow, YouTubeChannelApi } from '@sbos/providers';
import { YouTubeError } from './youtube';

interface Deps {
  /** Your own channel, signed in with Google (or the labelled demo channel). Undefined when not signed in. */
  api: () => YouTubeChannelApi | undefined;
  /** Public numbers through an API key, the older read-only connection. */
  publicStats: () => Promise<{ connected: false; detail: string } | { connected: true; stats: ChannelStats }>;
  connection: () => Omit<YouTubeConnection, 'source' | 'detail' | 'channelTitle'>;
  apiKeyConfigured: boolean;
  demo: boolean;
  now: () => Date;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? Number(v) : undefined);
const nl = (n: number) => Math.round(n).toLocaleString('nl-NL');
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : 0);

function median(values: number[]): number | undefined {
  if (!values.length) return undefined;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * The channel dashboard. Numbers come only from YouTube itself: the Analytics API when you signed in with
 * Google, otherwise the public numbers of the Data API. What cannot be fetched is shown as missing, never guessed.
 */
export class YouTubeChannelService {
  constructor(private readonly deps: Deps) {}

  async connection(): Promise<YouTubeConnection> {
    const c = this.deps.connection();
    const api = this.deps.api();
    if (this.deps.demo) return { ...c, source: 'demo', signedIn: false, canUpload: false, channelTitle: 'DEMO DATA kanaal', detail: 'Demo Mode: voorbeeldcijfers, gelabeld DEMO DATA. Er wordt niets geüpload.' };
    if (api) {
      try {
        const ch = await api.channel();
        return { ...c, source: 'oauth', channelTitle: ch.title, detail: `Aangemeld met Google: ${ch.title}.${c.canUpload ? ` Uploads mogen na jouw goedkeuring.${c.canPublish ? ' Openbaar maken ook, met een aparte goedkeuring.' : ''}` : ' Alleen lezen.'}` };
      } catch (err) {
        return { ...c, source: 'oauth', detail: (err as Error).message };
      }
    }
    if (this.deps.apiKeyConfigured) return { ...c, source: 'api_key', detail: 'Alleen openbare cijfers via een API-sleutel. Log in met Google voor kijktijd, retentie, Shorts-views en uploads.' };
    return {
      ...c,
      source: 'none',
      detail: c.oauthConfigured
        ? 'YouTube is niet verbonden. Log in met Google om je kanaalcijfers te zien.'
        : 'YouTube is niet verbonden. Zet YOUTUBE_OAUTH_CLIENT_ID en YOUTUBE_OAUTH_CLIENT_SECRET in .env (zie .env.example) en log daarna in met Google.',
    };
  }

  async dashboard(period: YtPeriod): Promise<ChannelDashboard> {
    const api = this.deps.api();
    if (api) return this.fromAnalytics(api, period);
    const pub = await this.deps.publicStats();
    if (pub.connected) return this.fromPublic(pub.stats, period);
    throw new YouTubeError(`YouTube is niet verbonden: ${pub.detail} Er worden geen cijfers getoond of verzonnen.`, 409);
  }

  private async fromAnalytics(api: YouTubeChannelApi, period: YtPeriod): Promise<ChannelDashboard> {
    const now = this.deps.now();
    // YouTube Analytics is about two days behind; the last two days would look like a drop.
    const end = addDays(now, -2);
    const start = addDays(end, -(period - 1));
    const prevEnd = addDays(start, -1);
    const prevStart = addDays(prevEnd, -(period - 1));
    const gaps: string[] = [];
    const attempt = async <T>(what: string, fn: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await fn();
      } catch (err) {
        gaps.push(`${what}: ${(err as Error).message}`);
        return undefined;
      }
    };
    const channel = await api.channel().catch((err: Error) => {
      throw new YouTubeError(`Kanaal niet opgehaald: ${err.message}`, 424);
    });
    const totals = ['views', 'estimatedMinutesWatched', 'averageViewDuration', 'averageViewPercentage', 'likes', 'comments', 'subscribersGained', 'subscribersLost'];
    const range = (s: Date, e: Date) => ({ startDate: day(s), endDate: day(e) });
    const [cur, prev, daily, types, perVideo, recent] = await Promise.all([
      attempt('Totalen', () => api.analytics({ ...range(start, end), metrics: totals })),
      attempt('Vorige periode', () => api.analytics({ ...range(prevStart, prevEnd), metrics: totals })),
      attempt('Per dag', () => api.analytics({ ...range(start, end), metrics: ['views', 'subscribersGained', 'subscribersLost'], dimensions: ['day'], sort: 'day' })),
      attempt('Shorts-views', () => api.analytics({ ...range(start, end), metrics: ['views'], dimensions: ['creatorContentType'] })),
      attempt('Best presterende video’s', () =>
        api.analytics({ ...range(start, end), metrics: ['views', 'estimatedMinutesWatched', 'averageViewDuration', 'averageViewPercentage', 'likes', 'comments', 'subscribersGained'], dimensions: ['video'], sort: '-views', maxResults: 10 }),
      ),
      attempt('Recente uploads', () => api.recentVideos(50)),
    ]);
    let prevTypes: AnalyticsRow[] | undefined;
    if (types) prevTypes = await attempt('Shorts-views vorige periode', () => api.analytics({ ...range(prevStart, prevEnd), metrics: ['views'], dimensions: ['creatorContentType'] }));

    const c = cur?.[0] ?? {};
    const p = prev?.[0] ?? {};
    const metric = (key: string, ok: boolean): Metric => (ok ? { value: num(c[key]) ?? 0, previous: prev ? (num(p[key]) ?? 0) : undefined } : { missing: 'Niet opgehaald (zie hieronder).' });
    const shorts = (rows?: AnalyticsRow[]) => rows?.filter((r) => /short/i.test(String(r.creatorContentType))).reduce((a, r) => a + (num(r.views) ?? 0), 0);
    const net = (r: AnalyticsRow) => (num(r.subscribersGained) ?? 0) - (num(r.subscribersLost) ?? 0);

    const known = new Map((recent ?? []).map((v) => [v.id, v]));
    const missingIds = (perVideo ?? []).map((r) => String(r.video)).filter((id) => !known.has(id));
    if (missingIds.length) for (const v of (await attempt('Videotitels', () => api.videos(missingIds))) ?? []) known.set(v.id, v);
    const topVideos: TopVideo[] = (perVideo ?? []).map((r) => {
      const v = known.get(String(r.video));
      return {
        id: String(r.video),
        title: v?.title ?? String(r.video),
        publishedAt: v?.publishedAt,
        isShort: v?.isShort,
        views: num(r.views) ?? 0,
        likes: num(r.likes),
        comments: num(r.comments),
        watchMinutes: num(r.estimatedMinutesWatched),
        avgViewDuration: num(r.averageViewDuration),
        avgViewPercentage: num(r.averageViewPercentage),
        subscribersGained: num(r.subscribersGained),
      };
    });

    const dash: ChannelDashboard = {
      source: api.demo ? 'demo' : 'oauth',
      origin: api.demo ? 'demo' : 'external',
      period,
      startDate: day(start),
      endDate: day(end),
      channel: { id: channel.id, title: channel.title, subscribers: channel.subscribers, totalViews: channel.views, videoCount: channel.videoCount },
      metrics: {
        views: metric('views', !!cur),
        shortsViews: types ? { value: shorts(types), previous: shorts(prevTypes) } : { missing: 'YouTube gaf geen uitsplitsing naar Shorts.' },
        watchMinutes: metric('estimatedMinutesWatched', !!cur),
        avgViewDuration: metric('averageViewDuration', !!cur),
        retention: metric('averageViewPercentage', !!cur),
        likes: metric('likes', !!cur),
        comments: metric('comments', !!cur),
        subscribersNet: cur ? { value: net(c), previous: prev ? net(p) : undefined } : { missing: 'Niet opgehaald (zie hieronder).' },
      },
      daily: (daily ?? []).map((r) => ({ date: String(r.day), views: num(r.views) ?? 0, subscribersNet: net(r) })),
      topVideos,
      trends: [],
      weakPoints: [],
      gaps,
      fetchedAt: now.toISOString(),
    };
    dash.trends = trendsOf(dash, recent ?? []);
    dash.weakPoints = weakPointsOf(dash, recent ?? [], now);
    return dash;
  }

  /** Only public numbers: views, likes and comments per video. Everything from Analytics is marked missing. */
  private fromPublic(s: ChannelStats, period: YtPeriod): ChannelDashboard {
    const now = this.deps.now();
    const signIn = 'Alleen met Google-aanmelding (YouTube Analytics).';
    const sum = (list: VideoStats[], k: 'views' | 'likes' | 'comments') => list.reduce((a, v) => a + (v[k] ?? 0), 0);
    const recent = s.videos;
    const shortsList = recent.filter((v) => v.isShort);
    const dash: ChannelDashboard = {
      source: s.origin === 'demo' ? 'demo' : 'api_key',
      origin: s.origin,
      period,
      startDate: day(addDays(now, -(period - 1))),
      endDate: day(now),
      channel: { id: s.channelId, title: s.title, subscribers: s.subscribers, totalViews: s.views, videoCount: s.videoCount },
      metrics: {
        views: { value: sum(recent, 'views'), missing: `Totaal van je laatste ${recent.length} uploads, niet per periode. ${signIn}` },
        shortsViews: { value: sum(shortsList, 'views'), missing: `Totaal van ${shortsList.length} Shorts onder je laatste uploads. ${signIn}` },
        watchMinutes: { missing: signIn },
        avgViewDuration: { missing: signIn },
        retention: { missing: signIn },
        likes: { value: sum(recent, 'likes'), missing: `Totaal van je laatste ${recent.length} uploads.` },
        comments: { value: sum(recent, 'comments'), missing: `Totaal van je laatste ${recent.length} uploads.` },
        subscribersNet: { missing: signIn },
      },
      daily: [],
      topVideos: [...recent]
        .sort((a, b) => b.views - a.views)
        .slice(0, 10)
        .map((v) => ({ id: v.id, title: v.title, publishedAt: v.publishedAt, isShort: v.isShort, views: v.views, likes: v.likes, comments: v.comments })),
      trends: [],
      weakPoints: [],
      gaps: ['Kijktijd, retentie, groei per periode en abonnees per periode staan alleen in YouTube Analytics. Log in met Google om ze te zien.'],
      fetchedAt: s.fetchedAt,
    };
    dash.trends = trendsOf(dash, recent);
    dash.weakPoints = weakPointsOf(dash, recent, now);
    return dash;
  }
}

/** What goes well or is growing, each with the numbers it rests on. */
export function trendsOf(d: ChannelDashboard, recent: VideoStats[]): ChannelSignal[] {
  const out: ChannelSignal[] = [];
  const m = d.metrics;
  if (m.views.value !== undefined && m.views.previous) {
    const change = pct(m.views.value, m.views.previous);
    if (change >= 10) out.push({ title: `Weergaven ${change}% hoger`, detail: `Je kreeg meer weergaven dan de ${d.period} dagen ervoor.`, basis: `${nl(m.views.value)} tegen ${nl(m.views.previous)} weergaven` });
  }
  if (m.shortsViews.value !== undefined && m.views.value && !m.views.missing) {
    const share = Math.round((m.shortsViews.value / m.views.value) * 100);
    const prevShare = m.shortsViews.previous !== undefined && m.views.previous ? Math.round((m.shortsViews.previous / m.views.previous) * 100) : undefined;
    if (prevShare !== undefined && share - prevShare >= 10) out.push({ title: 'Shorts worden belangrijker', detail: `Een groter deel van je weergaven komt uit Shorts.`, basis: `${share}% van de weergaven, was ${prevShare}%` });
  }
  const withPct = d.topVideos.filter((v) => v.avgViewPercentage !== undefined);
  const best = [...withPct].sort((a, b) => (b.avgViewPercentage ?? 0) - (a.avgViewPercentage ?? 0))[0];
  if (best && (best.avgViewPercentage ?? 0) >= 50) out.push({ title: `Kijkers blijven hangen bij “${best.title}”`, detail: 'Dit onderwerp of deze opbouw houdt mensen vast: een kandidaat voor een vervolg.', basis: `gemiddeld ${Math.round(best.avgViewPercentage ?? 0)}% bekeken, ${nl(best.views)} weergaven` });
  const subs = [...d.topVideos].filter((v) => (v.subscribersGained ?? 0) > 0).sort((a, b) => (b.subscribersGained ?? 0) - (a.subscribersGained ?? 0))[0];
  if (subs) out.push({ title: `Meeste nieuwe abonnees: “${subs.title}”`, detail: 'Deze video overtuigt kijkers om te blijven.', basis: `${nl(subs.subscribersGained ?? 0)} nieuwe abonnees in deze periode` });
  const evergreen = d.topVideos.find((v) => v.publishedAt && Date.parse(d.startDate) - Date.parse(v.publishedAt) > 60 * 86_400_000);
  if (evergreen) out.push({ title: `Blijft goed lopen: “${evergreen.title}”`, detail: 'Een oudere video die nog steeds weergaven trekt: zoekverkeer of aanbevelingen werken hier.', basis: `${nl(evergreen.views)} weergaven in deze periode, gepubliceerd ${evergreen.publishedAt?.slice(0, 10)}` });
  if (!out.length && recent.length >= 4) {
    const shortsMed = median(recent.filter((v) => v.isShort).map((v) => v.views));
    const longMed = median(recent.filter((v) => !v.isShort).map((v) => v.views));
    if (shortsMed !== undefined && longMed !== undefined)
      out.push({
        title: shortsMed > longMed ? 'Shorts halen meer weergaven dan lange video’s' : 'Lange video’s halen meer weergaven dan Shorts',
        detail: 'Mediaan van je recente uploads per soort.',
        basis: `Shorts ${nl(shortsMed)}, lange video’s ${nl(longMed)} weergaven (mediaan)`,
      });
  }
  return out;
}

/** Where the channel loses viewers or momentum, each with the numbers it rests on. */
export function weakPointsOf(d: ChannelDashboard, recent: VideoStats[], now: Date): ChannelSignal[] {
  const out: ChannelSignal[] = [];
  const m = d.metrics;
  if (m.views.value !== undefined && m.views.previous) {
    const change = pct(m.views.value, m.views.previous);
    if (change <= -15) out.push({ title: `Weergaven ${Math.abs(change)}% lager`, detail: `Minder weergaven dan de ${d.period} dagen ervoor.`, basis: `${nl(m.views.value)} tegen ${nl(m.views.previous)}`, severity: 'warn' });
  }
  if (m.retention.value !== undefined && m.retention.value < 35)
    out.push({ title: 'Kijkers haken vroeg af', detail: 'Gemiddeld zien kijkers minder dan een derde van een video. Kijk naar de eerste 30 seconden: belofte, tempo en hook.', basis: `gemiddeld ${Math.round(m.retention.value)}% bekeken`, severity: 'warn' });
  const weakest = d.topVideos.filter((v) => !v.isShort && v.avgViewPercentage !== undefined).sort((a, b) => (a.avgViewPercentage ?? 0) - (b.avgViewPercentage ?? 0))[0];
  if (weakest && (weakest.avgViewPercentage ?? 100) < 30) out.push({ title: `Laagste retentie: “${weakest.title}”`, detail: 'Hier stoppen kijkers het snelst. Vergelijk de opening met je best bekeken video.', basis: `${Math.round(weakest.avgViewPercentage ?? 0)}% bekeken`, severity: 'warn' });
  if (m.likes.value !== undefined && m.comments.value !== undefined && m.views.value) {
    const rate = ((m.likes.value + m.comments.value) / m.views.value) * 100;
    if (rate < 2) out.push({ title: 'Weinig reacties en likes', detail: 'Kijkers reageren weinig. Een concrete vraag of opdracht aan het eind kan helpen.', basis: `${rate.toFixed(1).replace('.', ',')}% van de kijkers liket of reageert`, severity: 'info' });
  }
  if (m.subscribersNet.value !== undefined && m.subscribersNet.value <= 0) out.push({ title: 'Geen groei in abonnees', detail: 'Er gingen evenveel of meer abonnees weg dan erbij kwamen.', basis: `netto ${nl(m.subscribersNet.value)} in ${d.period} dagen`, severity: 'warn' });
  const last = recent.map((v) => Date.parse(v.publishedAt)).filter(Number.isFinite).sort((a, b) => b - a)[0];
  if (last) {
    const days = Math.floor((now.getTime() - last) / 86_400_000);
    if (days > 14) out.push({ title: `${days} dagen geen upload`, detail: 'Een vaste uploadfrequentie helpt het algoritme en je kijkers. Zie Planning.', basis: `laatste upload ${new Date(last).toISOString().slice(0, 10)}`, severity: 'warn' });
  }
  const med = median(recent.map((v) => v.views));
  const low = recent.filter((v) => med !== undefined && v.views < med / 3).slice(0, 2);
  for (const v of low) out.push({ title: `Ver onder je gemiddelde: “${v.title}”`, detail: 'Titel, thumbnail of onderwerp sloeg minder aan dan normaal.', basis: `${nl(v.views)} weergaven, mediaan ${nl(med ?? 0)}`, severity: 'info' });
  return out;
}

export type { ChannelSource };
