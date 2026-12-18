import type { DataOrigin } from './origin';

/** Public channel numbers from the official YouTube Data API (read-only). */
export interface ChannelStats {
  channelId: string;
  title: string;
  subscribers?: number;
  views: number;
  videoCount: number;
  videos: VideoStats[];
  origin: Extract<DataOrigin, 'external' | 'demo'>;
  fetchedAt: string;
}

export interface VideoStats {
  id: string;
  title: string;
  publishedAt: string;
  views: number;
  likes?: number;
  comments?: number;
  /** ISO 8601 duration, e.g. PT8M12S. */
  duration?: string;
  isShort?: boolean;
}

/** A Short cut from a long video, as the model proposed it. Timestamps only when the transcript had them. */
export interface ShortConcept {
  title: string;
  start?: string;
  end?: string;
  hook: string;
  script: string;
  onScreen?: string;
  cta?: string;
  why: string;
}
