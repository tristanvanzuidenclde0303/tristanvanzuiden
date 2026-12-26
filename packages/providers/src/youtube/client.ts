import { createReadStream, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import type { VideoStats } from '@sbos/types';
import { emptyWhenNoUploads, seconds } from './YouTubeProvider';

const DATA_API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/youtube/v3';
const ANALYTICS_API = 'https://youtubeanalytics.googleapis.com/v2/reports';

export interface AnalyticsQuery {
  startDate: string;
  endDate: string;
  metrics: string[];
  dimensions?: string[];
  sort?: string;
  maxResults?: number;
  filters?: string;
}

/** Rows as objects, keyed by column name. */
export type AnalyticsRow = Record<string, string | number>;

export interface ChannelInfo {
  id: string;
  title: string;
  subscribers?: number;
  views: number;
  videoCount: number;
  uploadsPlaylist?: string;
}

export interface UploadInput {
  /** Absolute path of the video file. */
  path: string;
  mime: string;
  title: string;
  description: string;
  tags: string[];
  /** ISO time at which YouTube makes the private video public. Left out: it stays private. */
  publishAt?: string;
}

/**
 * Your own channel through the official APIs, signed in with Google.
 * Reading uses youtube.readonly and yt-analytics.readonly; upload() needs youtube.upload and is only
 * called by the upload tool after you approved it. Uploads are always private; with a publishAt that you approved,
 * YouTube makes the video public at that time.
 */
export interface YouTubeChannelApi {
  readonly demo: boolean;
  channel(): Promise<ChannelInfo>;
  recentVideos(max?: number): Promise<VideoStats[]>;
  videos(ids: string[]): Promise<VideoStats[]>;
  analytics(q: AnalyticsQuery): Promise<AnalyticsRow[]>;
  upload(input: UploadInput): Promise<{ videoId: string }>;
  setThumbnail(videoId: string, image: { path: string; mime: string }): Promise<void>;
  /** Makes one of your own videos public. Only called by the publish tool, after its own approval. */
  publish?(videoId: string): Promise<void>;
}

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export class OAuthYouTubeApi implements YouTubeChannelApi {
  readonly demo = false;
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly token: () => Promise<string | undefined>,
    fetchImpl?: typeof fetch,
  ) {
    this.fetchImpl = fetchImpl ?? fetch;
  }

  private async auth(): Promise<string> {
    const t = await this.token();
    if (!t) throw new YouTubeApiError('Niet aangemeld bij Google. Log in onder YouTube Studio → Kanaal.', 401);
    return `Bearer ${t}`;
  }

  private async get<T>(url: string): Promise<T> {
    const res = await this.fetchImpl(url, { headers: { authorization: await this.auth(), accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw await apiError(res);
    return (await res.json()) as T;
  }

  async channel(): Promise<ChannelInfo> {
    type Body = { items?: { id: string; snippet: { title: string }; statistics: { viewCount?: string; subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount?: string }; contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] };
    const ch = (await this.get<Body>(`${DATA_API}/channels?part=snippet,statistics,contentDetails&mine=true`)).items?.[0];
    if (!ch) throw new YouTubeApiError('Dit Google-account heeft geen YouTube-kanaal.', 404);
    return {
      id: ch.id,
      title: ch.snippet.title,
      subscribers: ch.statistics.hiddenSubscriberCount ? undefined : Number(ch.statistics.subscriberCount ?? 0),
      views: Number(ch.statistics.viewCount ?? 0),
      videoCount: Number(ch.statistics.videoCount ?? 0),
      uploadsPlaylist: ch.contentDetails?.relatedPlaylists?.uploads,
    };
  }

  async recentVideos(max = 50): Promise<VideoStats[]> {
    const ch = await this.channel();
    if (!ch.uploadsPlaylist) return [];
    const list = await this.get<{ items?: { contentDetails: { videoId: string } }[] }>(`${DATA_API}/playlistItems?part=contentDetails&maxResults=${Math.min(max, 50)}&playlistId=${encodeURIComponent(ch.uploadsPlaylist)}`).catch(emptyWhenNoUploads);
    return this.videos((list.items ?? []).map((i) => i.contentDetails.videoId));
  }

  async videos(ids: string[]): Promise<VideoStats[]> {
    if (!ids.length) return [];
    type Body = { items?: { id: string; snippet: { title: string; publishedAt: string }; statistics: { viewCount?: string; likeCount?: string; commentCount?: string }; contentDetails: { duration?: string } }[] };
    const out: VideoStats[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const body = await this.get<Body>(`${DATA_API}/videos?part=snippet,statistics,contentDetails&id=${ids.slice(i, i + 50).map(encodeURIComponent).join(',')}`);
      out.push(...(body.items ?? []).map(toVideo));
    }
    return out;
  }

  async analytics(q: AnalyticsQuery): Promise<AnalyticsRow[]> {
    const params = new URLSearchParams({ ids: 'channel==MINE', startDate: q.startDate, endDate: q.endDate, metrics: q.metrics.join(',') });
    if (q.dimensions?.length) params.set('dimensions', q.dimensions.join(','));
    if (q.sort) params.set('sort', q.sort);
    if (q.maxResults) params.set('maxResults', String(q.maxResults));
    if (q.filters) params.set('filters', q.filters);
    const body = await this.get<{ columnHeaders?: { name: string }[]; rows?: (string | number)[][] }>(`${ANALYTICS_API}?${params}`);
    const cols = (body.columnHeaders ?? []).map((c) => c.name);
    return (body.rows ?? []).map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
  }

  /** Resumable upload (the documented protocol). privacyStatus is fixed to private. */
  async upload(input: UploadInput): Promise<{ videoId: string }> {
    // YouTube publishes at once when this time has passed, so a late one is refused here too.
    if (input.publishAt && !(Date.parse(input.publishAt) > Date.now())) throw new YouTubeApiError('Het geplande moment is al voorbij. Er is niets geüpload.');
    const size = statSync(input.path).size;
    const start = await this.fetchImpl(`${UPLOAD_API}/videos?uploadType=resumable&part=snippet,status`, {
      method: 'POST',
      headers: {
        authorization: await this.auth(),
        'content-type': 'application/json; charset=UTF-8',
        'x-upload-content-type': input.mime,
        'x-upload-content-length': String(size),
      },
      body: JSON.stringify({
        snippet: { title: input.title, description: input.description, tags: input.tags, categoryId: '22' },
        status: { privacyStatus: 'private', selfDeclaredMadeForKids: false, ...(input.publishAt ? { publishAt: input.publishAt } : {}) },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!start.ok) throw await apiError(start);
    const location = start.headers.get('location');
    if (!location || !location.startsWith(`${UPLOAD_API}/`)) throw new YouTubeApiError('YouTube gaf geen uploadadres terug.');
    const put = await this.fetchImpl(location, {
      method: 'PUT',
      headers: { authorization: await this.auth(), 'content-type': input.mime, 'content-length': String(size) },
      body: Readable.toWeb(createReadStream(input.path)) as unknown as BodyInit,
      duplex: 'half',
    } as RequestInit);
    if (!put.ok) throw await apiError(put);
    const body = (await put.json()) as { id?: string };
    if (!body.id) throw new YouTubeApiError('YouTube gaf geen video-id terug.');
    return { videoId: body.id };
  }

  async setThumbnail(videoId: string, image: { path: string; mime: string }): Promise<void> {
    const size = statSync(image.path).size;
    const res = await this.fetchImpl(`${UPLOAD_API}/thumbnails/set?videoId=${encodeURIComponent(videoId)}`, {
      method: 'POST',
      headers: { authorization: await this.auth(), 'content-type': image.mime, 'content-length': String(size) },
      body: Readable.toWeb(createReadStream(image.path)) as unknown as BodyInit,
      duplex: 'half',
    } as RequestInit);
    if (!res.ok) throw await apiError(res);
  }

  async publish(videoId: string): Promise<void> {
    // An update replaces the whole status part, so the other settings of the video are sent back as they were.
    const cur = (await this.get<{ items?: { status: Record<string, unknown> }[] }>(`${DATA_API}/videos?part=status&id=${encodeURIComponent(videoId)}`)).items?.[0]?.status;
    if (!cur) throw new YouTubeApiError('Deze video staat niet (meer) op je kanaal.', 404);
    const keep = Object.fromEntries(['embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia'].flatMap((k) => (cur[k] === undefined ? [] : [[k, cur[k]]])));
    const res = await this.fetchImpl(`${DATA_API}/videos?part=status`, {
      method: 'PUT',
      headers: { authorization: await this.auth(), 'content-type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ id: videoId, status: { ...keep, privacyStatus: 'public' } }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw await apiError(res);
  }
}

async function apiError(res: Response): Promise<YouTubeApiError> {
  let reason = '';
  try {
    const body = (await res.json()) as { error?: { message?: string; errors?: { reason?: string }[] } };
    reason = body.error?.errors?.[0]?.reason ?? body.error?.message ?? '';
  } catch {
    // no body
  }
  if (res.status === 401) return new YouTubeApiError('Je Google-aanmelding is verlopen. Log opnieuw in.', 401);
  if (res.status === 403 && /insufficient|scope/i.test(reason)) return new YouTubeApiError('Daarvoor heeft deze app nog geen toestemming van Google. Log opnieuw in (en sta uploads toe als dat nodig is).', 403);
  if (res.status === 403 && /quota/i.test(reason)) return new YouTubeApiError('Je dagelijkse YouTube-quotum is op. Probeer het morgen opnieuw.', 403);
  if (res.status === 403) return new YouTubeApiError(`YouTube weigert dit${reason ? ` (${reason})` : ''}. Staan de YouTube Data API en YouTube Analytics API aan in je Google Cloud-project?`, 403);
  return new YouTubeApiError(`YouTube antwoordde met HTTP ${res.status}${reason ? ` (${reason})` : ''}.`, res.status);
}

function toVideo(x: { id: string; snippet: { title: string; publishedAt: string }; statistics: { viewCount?: string; likeCount?: string; commentCount?: string }; contentDetails: { duration?: string } }): VideoStats {
  return {
    id: x.id,
    title: x.snippet.title,
    publishedAt: x.snippet.publishedAt,
    views: Number(x.statistics.viewCount ?? 0),
    likes: x.statistics.likeCount !== undefined ? Number(x.statistics.likeCount) : undefined,
    comments: x.statistics.commentCount !== undefined ? Number(x.statistics.commentCount) : undefined,
    duration: x.contentDetails.duration,
    isShort: seconds(x.contentDetails.duration) <= 180,
  };
}

/**
 * Demo Mode only: a small, clearly labelled sample channel so the screens can be tried.
 * Every title starts with DEMO DATA. Upload is refused.
 */
export class MockYouTubeChannelApi implements YouTubeChannelApi {
  readonly demo = true;
  constructor(private readonly now: () => Date = () => new Date()) {}

  async channel(): Promise<ChannelInfo> {
    return { id: 'demo', title: 'DEMO DATA kanaal', subscribers: 1240, views: 86_300, videoCount: 6 };
  }

  private list(): VideoStats[] {
    const day = (n: number) => new Date(this.now().getTime() - n * 86_400_000).toISOString();
    const v = (id: string, title: string, d: number, views: number, likes: number, duration: string): VideoStats => ({
      id,
      title: `DEMO DATA: ${title}`,
      publishedAt: day(d),
      views,
      likes,
      comments: Math.round(likes / 8),
      duration,
      isShort: seconds(duration) <= 180,
    });
    return [
      v('d1', 'Zo begin je met sparen', 3, 4200, 310, 'PT9M40S'),
      v('d2', '3 fouten bij beleggen', 5, 12800, 920, 'PT45S'),
      v('d3', 'Mijn budget per maand', 10, 2100, 120, 'PT12M5S'),
      v('d4', 'Spaarrekening of beleggen?', 14, 9600, 610, 'PT38S'),
      v('d5', 'Een jaar sparen, de resultaten', 21, 3100, 240, 'PT15M2S'),
      v('d6', 'Waarom ik geen creditcard gebruik', 28, 1500, 70, 'PT52S'),
    ];
  }

  async recentVideos(): Promise<VideoStats[]> {
    return this.list();
  }

  async videos(ids: string[]): Promise<VideoStats[]> {
    return this.list().filter((v) => ids.includes(v.id));
  }

  async analytics(q: AnalyticsQuery): Promise<AnalyticsRow[]> {
    const days = Math.max(1, Math.round((Date.parse(q.endDate) - Date.parse(q.startDate)) / 86_400_000) + 1);
    // The current period ends two days ago (Analytics lag); anything ending before that is the period before.
    const older = Date.parse(q.endDate) < this.now().getTime() - 3 * 86_400_000;
    const f = older ? 0.8 : 1;
    const dims = q.dimensions ?? [];
    if (dims[0] === 'elapsedVideoTimeRatio')
      return Array.from({ length: 100 }, (_, i) => ({ elapsedVideoTimeRatio: (i + 1) / 100, audienceWatchRatio: Math.round((1.05 - i * 0.005 - (i > 40 ? 0.12 : 0)) * 100) / 100, relativeRetentionPerformance: 0.6 }));
    if (dims[0] === 'day')
      return Array.from({ length: days }, (_, i) => ({
        day: new Date(Date.parse(q.startDate) + i * 86_400_000).toISOString().slice(0, 10),
        views: Math.round((900 + 300 * Math.sin(i / 3) + i * 12) * f),
        subscribersGained: 6 + (i % 4),
        subscribersLost: 1 + (i % 2),
        estimatedMinutesWatched: Math.round(1800 * f),
      }));
    if (dims[0] === 'creatorContentType')
      return [
        { creatorContentType: 'SHORTS', views: Math.round(620 * days * f), estimatedMinutesWatched: Math.round(300 * days * f) },
        { creatorContentType: 'VIDEO_ON_DEMAND', views: Math.round(360 * days * f), estimatedMinutesWatched: Math.round(1500 * days * f) },
      ];
    if (dims[0] === 'video')
      return this.list().map((v, i) => ({
        video: v.id,
        views: Math.round(v.views * 0.4 * f),
        estimatedMinutesWatched: Math.round(v.views * (v.isShort ? 0.3 : 2.4) * f),
        averageViewDuration: v.isShort ? 31 - i : 210 - i * 20,
        averageViewPercentage: v.isShort ? 78 - i * 3 : 41 - i * 4,
        likes: Math.round((v.likes ?? 0) * 0.4),
        comments: Math.round((v.comments ?? 0) * 0.4),
        shares: Math.round((v.likes ?? 0) * 0.05),
        subscribersGained: 20 - i * 2,
      }));
    return [
      {
        views: Math.round(980 * days * f),
        estimatedMinutesWatched: Math.round(1800 * days * f),
        averageViewDuration: 96,
        averageViewPercentage: older ? 44 : 39,
        likes: Math.round(70 * days * f),
        comments: Math.round(9 * days * f),
        shares: Math.round(4 * days * f),
        subscribersGained: Math.round(8 * days * f),
        subscribersLost: Math.round(1.5 * days),
      },
    ];
  }

  async upload(): Promise<{ videoId: string }> {
    throw new YouTubeApiError('In Demo Mode wordt er nooit iets naar YouTube geüpload.');
  }

  async setThumbnail(): Promise<void> {
    throw new YouTubeApiError('In Demo Mode wordt er nooit iets naar YouTube geüpload.');
  }
}
