import type { ChannelLook, ChannelStats, ProviderCheck, SfMarketVideo, VideoStats } from '@sbos/types';

/** Read-only channel numbers. There is deliberately no upload or publish method. */
export interface YouTubeProvider {
  readonly demo: boolean;
  check(): Promise<ProviderCheck>;
  /** Undefined when not configured. */
  stats(): Promise<ChannelStats | undefined>;
  /** Popular public Shorts about a subject (last year), only to see what works. Counts as one of 100 searches a day. */
  popularShorts?(query: string): Promise<SfMarketVideo[]>;
  /** The newest public Shorts of one channel, hits and flops. Costs 2 of 10,000 units a day. */
  channelShorts?(channelId: string): Promise<SfMarketVideo[]>;
  /** What visitors see of your channel, to check that nothing is missing. A few units a day. */
  look?(): Promise<ChannelLook>;
}

export class UnconfiguredYouTubeProvider implements YouTubeProvider {
  readonly demo = false;
  async check(): Promise<ProviderCheck> {
    return { state: 'not_configured', id: 'none', detail: 'Geen officiële YouTube-koppeling ingesteld (YOUTUBE_API_KEY en YOUTUBE_CHANNEL_ID).' };
  }
  async stats(): Promise<undefined> {
    return undefined;
  }
}

export interface DataApiOptions {
  apiKey: string;
  channelId: string;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

const API = 'https://www.googleapis.com/youtube/v3';

/**
 * The official YouTube Data API v3 with an API key: public numbers only (views, likes, comments, subscribers).
 * Read-only. The key is sent as the "key" parameter that this API requires, and never logged or returned.
 */
export class DataApiYouTubeProvider implements YouTubeProvider {
  readonly demo = false;
  private readonly fetchImpl: typeof fetch;
  constructor(private readonly options: DataApiOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async get<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = new URL(`${API}/${path}`);
    for (const [k, v] of Object.entries({ ...params, key: this.options.apiKey })) url.searchParams.set(k, v);
    const res = await this.fetchImpl(url, { headers: { accept: 'application/json' } });
    if (res.status === 400 || res.status === 403) throw new Error('YouTube weigert de aanvraag: controleer de API-sleutel en of de YouTube Data API aanstaat.');
    if (!res.ok) throw Object.assign(new Error(`YouTube antwoordde met HTTP ${res.status}.`), { status: res.status });
    return (await res.json()) as T;
  }

  async popularShorts(query: string): Promise<SfMarketVideo[]> {
    const year = new Date((this.options.now ?? (() => new Date()))().getTime() - 365 * 86_400_000).toISOString().slice(0, 19) + 'Z';
    const found = await this.get<{ items?: { id: { videoId?: string } }[] }>('search', { part: 'id', q: query.slice(0, 120), type: 'video', videoDuration: 'short', order: 'viewCount', relevanceLanguage: 'en', publishedAfter: year, maxResults: '15' });
    return this.publicVideos((found.items ?? []).flatMap((i) => i.id.videoId ?? []));
  }

  async channelShorts(channelId: string): Promise<SfMarketVideo[]> {
    // The list with all uploads of a channel has the same id, with UU in front instead of UC.
    const list = await this.get<{ items?: { contentDetails: { videoId: string } }[] }>('playlistItems', { part: 'contentDetails', playlistId: `UU${channelId.slice(2)}`, maxResults: '50' }).catch(emptyWhenNoUploads);
    return (await this.publicVideos((list.items ?? []).map((i) => i.contentDetails.videoId))).filter((v) => v.seconds! >= 8 && v.seconds! <= 90);
  }

  async look(): Promise<ChannelLook> {
    const id = this.options.channelId;
    type Branding = { items?: { brandingSettings?: { channel?: { description?: string; keywords?: string; unsubscribedTrailer?: string }; image?: { bannerExternalUrl?: string } } }[] };
    const found = (await this.get<Branding>('channels', { part: 'brandingSettings', id })).items?.[0];
    if (!found) throw new Error('Kanaal niet gevonden: controleer YOUTUBE_CHANNEL_ID.');
    type Items = { items?: { contentDetails: { videoId: string } }[]; nextPageToken?: string };
    // shortcut: the newest 50 videos and 50 playlists; read more pages when the channel outgrows that.
    const uploads = await this.get<Items>('playlistItems', { part: 'contentDetails', playlistId: `UU${id.slice(2)}`, maxResults: '50' }).catch(emptyWhenNoUploads);
    const ids = (uploads.items ?? []).map((i) => i.contentDetails.videoId).join(',');
    type Videos = { items?: { id: string; snippet: { title: string; description?: string; publishedAt: string } }[] };
    const videos = ids ? ((await this.get<Videos>('videos', { part: 'snippet', id: ids })).items ?? []) : [];
    const lists = videos.length ? ((await this.get<{ items?: { id: string }[] }>('playlists', { part: 'id', channelId: id, maxResults: '50' })).items ?? []) : [];
    const listed = new Set<string>();
    for (const { id: playlistId } of lists) {
      let pageToken: string | undefined;
      do {
        const page: Items = await this.get<Items>('playlistItems', { part: 'contentDetails', playlistId, maxResults: '50', ...(pageToken ? { pageToken } : {}) }).catch(emptyWhenNoUploads);
        for (const i of page.items ?? []) listed.add(i.contentDetails.videoId);
        pageToken = page.nextPageToken;
      } while (pageToken);
    }
    const b = found.brandingSettings;
    return {
      description: b?.channel?.description ?? '',
      banner: !!b?.image?.bannerExternalUrl,
      keywords: !!b?.channel?.keywords,
      trailer: !!b?.channel?.unsubscribedTrailer,
      videos: videos
        .map((v) => ({ id: v.id, title: v.snippet.title, description: v.snippet.description ?? '', publishedAt: v.snippet.publishedAt, inPlaylist: listed.has(v.id) }))
        .sort((x, y) => y.publishedAt.localeCompare(x.publishedAt)),
    };
  }

  private async publicVideos(list: string[]): Promise<SfMarketVideo[]> {
    const ids = list.join(',');
    if (!ids) return [];
    type Videos = { items?: { id: string; snippet: { title: string; channelTitle: string; publishedAt: string }; statistics: { viewCount?: string }; contentDetails: { duration?: string } }[] };
    const v = await this.get<Videos>('videos', { part: 'snippet,statistics,contentDetails', id: ids });
    return (v.items ?? []).map((x) => ({ id: x.id, title: x.snippet.title, channel: x.snippet.channelTitle, views: Number(x.statistics.viewCount ?? 0), publishedAt: x.snippet.publishedAt, seconds: seconds(x.contentDetails.duration) }));
  }

  async check(): Promise<ProviderCheck> {
    try {
      const data = await this.get<{ items?: { snippet?: { title?: string } }[] }>('channels', { part: 'snippet', id: this.options.channelId });
      const title = data.items?.[0]?.snippet?.title;
      if (!title) return { state: 'error', id: 'data-api', detail: 'Kanaal niet gevonden: controleer YOUTUBE_CHANNEL_ID.' };
      return { state: 'connected', id: 'data-api', detail: `Verbonden (alleen lezen) — ${title}`, meta: { channel: title } };
    } catch (err) {
      return { state: 'error', id: 'data-api', detail: err instanceof Error ? err.message : 'YouTube niet bereikbaar.' };
    }
  }

  async stats(): Promise<ChannelStats> {
    type Channel = { items?: { id: string; snippet: { title: string }; statistics: { viewCount?: string; subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount?: string }; contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] };
    const ch = (await this.get<Channel>('channels', { part: 'snippet,statistics,contentDetails', id: this.options.channelId })).items?.[0];
    if (!ch) throw new Error('Kanaal niet gevonden: controleer YOUTUBE_CHANNEL_ID.');
    const uploads = ch.contentDetails?.relatedPlaylists?.uploads;
    let videos: VideoStats[] = [];
    if (uploads) {
      const list = await this.get<{ items?: { contentDetails: { videoId: string } }[] }>('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '25' }).catch(emptyWhenNoUploads);
      const ids = (list.items ?? []).map((i) => i.contentDetails.videoId).join(',');
      if (ids) {
        type Videos = { items?: { id: string; snippet: { title: string; publishedAt: string }; statistics: { viewCount?: string; likeCount?: string; commentCount?: string }; contentDetails: { duration?: string } }[] };
        const v = await this.get<Videos>('videos', { part: 'snippet,statistics,contentDetails', id: ids });
        videos = (v.items ?? []).map((x) => ({
          id: x.id,
          title: x.snippet.title,
          publishedAt: x.snippet.publishedAt,
          views: Number(x.statistics.viewCount ?? 0),
          likes: x.statistics.likeCount !== undefined ? Number(x.statistics.likeCount) : undefined,
          comments: x.statistics.commentCount !== undefined ? Number(x.statistics.commentCount) : undefined,
          duration: x.contentDetails.duration,
          isShort: seconds(x.contentDetails.duration) <= 60,
        }));
      }
    }
    return {
      channelId: ch.id,
      title: ch.snippet.title,
      subscribers: ch.statistics.hiddenSubscriberCount ? undefined : Number(ch.statistics.subscriberCount ?? 0),
      views: Number(ch.statistics.viewCount ?? 0),
      videoCount: Number(ch.statistics.videoCount ?? 0),
      videos,
      origin: 'external',
      fetchedAt: (this.options.now ?? (() => new Date()))().toISOString(),
    };
  }
}

/** A channel without any video has no uploads list yet: YouTube answers 404. That is an empty channel, not a fault. */
export function emptyWhenNoUploads(err: unknown): { items: [] } {
  if ((err as { status?: number }).status === 404) return { items: [] };
  throw err;
}

/** "PT1H2M3S" → seconds. */
export function seconds(iso?: string): number {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : Number.POSITIVE_INFINITY;
}

/** Demo Mode only: clearly labelled sample numbers. */
export class MockYouTubeProvider implements YouTubeProvider {
  readonly demo = true;
  async check(): Promise<ProviderCheck> {
    return { state: 'demo', id: 'mock', detail: 'Voorbeeldcijfers (alleen Demo Mode).' };
  }
  async stats(): Promise<ChannelStats> {
    const v = (id: string, title: string, days: number, views: number, likes: number, duration: string): VideoStats => ({
      id,
      title: `DEMO DATA: ${title}`,
      publishedAt: new Date(Date.UTC(2026, 11, 17 - days)).toISOString(),
      views,
      likes,
      comments: Math.round(likes / 8),
      duration,
      isShort: seconds(duration) <= 60,
    });
    return {
      channelId: 'demo',
      title: 'DEMO DATA kanaal',
      subscribers: 1240,
      views: 86_300,
      videoCount: 6,
      videos: [
        v('d1', 'Zo begin je met sparen', 3, 4200, 310, 'PT9M40S'),
        v('d2', '3 fouten bij beleggen', 5, 12800, 920, 'PT45S'),
        v('d3', 'Mijn budget per maand', 10, 2100, 120, 'PT12M5S'),
        v('d4', 'Spaarrekening of beleggen?', 14, 9600, 610, 'PT38S'),
        v('d5', 'Een jaar sparen, de resultaten', 21, 3100, 240, 'PT15M2S'),
        v('d6', 'Waarom ik geen creditcard gebruik', 28, 1500, 70, 'PT52S'),
      ],
      origin: 'demo',
      fetchedAt: new Date(Date.UTC(2026, 11, 17)).toISOString(),
    };
  }
}
