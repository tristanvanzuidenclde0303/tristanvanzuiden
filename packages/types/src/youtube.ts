import type { DataOrigin } from './origin';
import type { SubtitleCue } from './video';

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

/** How the public side of the channel looks: only what any visitor can see. */
export interface ChannelLook {
  description: string;
  banner: boolean;
  keywords: boolean;
  trailer: boolean;
  /** Newest public videos first. */
  videos: { id: string; title: string; description: string; publishedAt: string; inPlaylist: boolean }[];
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

// ---------------------------------------------------------------------------------------------
// Growth module: channel dashboard, idea engine, Shorts factory, repurposing, planning, release.
// ---------------------------------------------------------------------------------------------

/** Where the channel numbers come from. Nothing is ever estimated or invented. */
export type ChannelSource = 'oauth' | 'api_key' | 'demo' | 'none';

export interface YouTubeConnection {
  source: ChannelSource;
  /** Signed in with Google (official OAuth). */
  signedIn: boolean;
  /** OAuth client set up in .env (YOUTUBE_OAUTH_CLIENT_ID and _SECRET). */
  oauthConfigured: boolean;
  /** Uploads allowed: the youtube.upload scope was granted. */
  canUpload: boolean;
  /** Making a video public is allowed (youtube.force-ssl), asked for apart from uploading. */
  canPublish?: boolean;
  scopes: string[];
  channelTitle?: string;
  connectedAt?: string;
  detail: string;
}

export const YT_PERIODS = [7, 28, 90] as const;
export type YtPeriod = (typeof YT_PERIODS)[number];

/** A number with the same number for the period before, when it is known. */
export interface Metric {
  value?: number;
  previous?: number;
  /** Why the number is missing, e.g. "alleen met Google-aanmelding". */
  missing?: string;
}

export interface TopVideo {
  id: string;
  title: string;
  publishedAt?: string;
  isShort?: boolean;
  views: number;
  likes?: number;
  comments?: number;
  watchMinutes?: number;
  /** Seconds. */
  avgViewDuration?: number;
  /** 0–100: how much of the video an average viewer watched. */
  avgViewPercentage?: number;
  subscribersGained?: number;
}

/** Something that stands out in your own numbers, with the numbers it rests on. */
export interface ChannelSignal {
  title: string;
  detail: string;
  /** The numbers behind it, in words. */
  basis: string;
  severity?: 'info' | 'warn';
}

export interface ChannelDashboard {
  source: ChannelSource;
  origin: 'external' | 'demo';
  period: YtPeriod;
  startDate: string;
  endDate: string;
  channel: { id: string; title: string; subscribers?: number; totalViews: number; videoCount: number };
  metrics: {
    views: Metric;
    shortsViews: Metric;
    watchMinutes: Metric;
    /** Seconds. */
    avgViewDuration: Metric;
    /** 0–100. */
    retention: Metric;
    likes: Metric;
    comments: Metric;
    subscribersNet: Metric;
  };
  daily: { date: string; views: number; subscribersNet?: number }[];
  topVideos: TopVideo[];
  trends: ChannelSignal[];
  weakPoints: ChannelSignal[];
  /** Parts that could not be fetched, in plain words. */
  gaps: string[];
  fetchedAt: string;
}

/** How promising an idea is, each part 1–5 with a reason. */
export interface IdeaScores {
  demand: number;
  channelFit: number;
  competition: number;
  originality: number;
}

export interface ShotItem {
  /** e.g. "0–3 s". */
  time: string;
  shot: string;
}

/** One of three takes on the same idea. Each must say what it adds of its own. */
export interface ShortVariant {
  label: string;
  /** The own angle or added value: commentary, a test, an example, an opinion. */
  addedValue: string;
  hook: string;
  script: string;
  voiceover: string;
  shotlist: ShotItem[];
  /** On-screen text lines. */
  captions: string[];
  title: string;
  description: string;
  hashtags: string[];
  thumbnail: { text: string; composition: string; colors: string };
  /** Exports to Video Studio, newest last. */
  exports?: { projectId: string; at: string }[];
}

/** The prompt that was sent, so you can see exactly what the model was asked. */
export interface PromptRecord {
  purpose: string;
  system: string;
  prompt: string;
  model: string;
  at: string;
}

export interface ShortPackage {
  id: string;
  idea: string;
  topicId?: string;
  variants: ShortVariant[];
  /** Variants dropped because they were (nearly) the same as another, or added nothing. */
  dropped: { label: string; reason: string }[];
  sources: { kind: 'topic' | 'research' | 'brand' | 'channel'; label: string; id?: string }[];
  prompts: PromptRecord[];
  origin: 'model' | 'demo';
  model: string;
  createdAt: string;
  updatedAt: string;
}

export const CAPTION_PLATFORMS = ['youtube', 'tiktok', 'instagram'] as const;
export type CaptionPlatform = (typeof CAPTION_PLATFORMS)[number];

export interface RepurposeFragment {
  title: string;
  /** Seconds in the long video; only when the transcript had times. */
  start?: number;
  end?: number;
  hook: string;
  script: string;
  why: string;
  projectId?: string;
  captions?: Partial<Record<CaptionPlatform, string>>;
}

export interface RepurposeRun {
  id: string;
  title: string;
  /** The long video in Video Studio, when you picked one. */
  assetId?: string;
  /** Transcript lines with times, used for 9:16 projects and subtitles. */
  cues: SubtitleCue[];
  hasTimes: boolean;
  fragments: RepurposeFragment[];
  prompts: PromptRecord[];
  origin: 'model' | 'demo';
  model: string;
  createdAt: string;
  updatedAt: string;
}

/** A format you make again and again, e.g. "Vrijdag-Q&A". */
export interface RecurringFormat {
  id: string;
  name: string;
  description?: string;
  kind: 'long' | 'short';
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  everyWeeks: 1 | 2 | 4;
  active: boolean;
  createdAt: string;
}

export interface UploadGoal {
  longPerWeek: number;
  shortsPerWeek: number;
}

export interface Experiment {
  id: string;
  name: string;
  hypothesis: string;
  /** What you change, e.g. "hook met een vraag". */
  change: string;
  /** What you look at, e.g. "retentie na 7 dagen". */
  metric: string;
  planIds: string[];
  status: 'idee' | 'loopt' | 'klaar';
  conclusion?: string;
  createdAt: string;
  updatedAt: string;
}

/** After publishing: real numbers of the uploaded video against your channel. */
export interface Evaluation {
  videoId: string;
  title: string;
  views: number;
  likes?: number;
  comments?: number;
  /** Median views of your other recent uploads of the same kind. */
  channelMedian?: number;
  verdict: string;
  notes?: string;
  origin: 'external' | 'demo';
  at: string;
}

export const RELEASE_PARTS = ['title', 'description', 'thumbnail', 'video'] as const;
export type ReleasePart = (typeof RELEASE_PARTS)[number];

export interface ReleasePartState {
  status: 'draft' | 'pending' | 'approved' | 'rejected';
  approvalId?: string;
  /** Fingerprint of what was approved: any change after that needs a new approval. */
  approvedHash?: string;
  decidedAt?: string;
}

/** Everything that goes to YouTube for one video, each part approved on its own. */
export interface YouTubeRelease {
  id: string;
  title: string;
  description: string;
  tags: string[];
  /** A video file in Video Studio (upload or render). */
  videoAssetId?: string;
  /** A thumbnail image in Video Studio. */
  thumbnailAssetId?: string;
  /** Text and idea for the thumbnail when there is no image yet. */
  thumbnailConcept?: string;
  isShort: boolean;
  parts: Record<ReleasePart, ReleasePartState>;
  /** Where it came from: a Shorts package variant, a fragment, a plan item. */
  from?: { kind: 'package' | 'repurpose' | 'plan' | 'short_factory'; id: string; variant?: number; label: string };
  sources: { label: string; detail?: string }[];
  prompts: PromptRecord[];
  upload?: {
    status: 'pending' | 'uploading' | 'done' | 'failed';
    approvalId?: string;
    videoId?: string;
    /** Always private at first. With publishAt, YouTube makes it public at that time. */
    privacy: 'private';
    publishAt?: string;
    error?: string;
    at?: string;
  };
  /** Moment you chose for a planned upload (ISO). Empty = stays private. */
  publishAt?: string;
  /** Making it public: its own approval, after the upload. */
  publish?: { status: 'pending' | 'publishing' | 'done' | 'failed'; approvalId?: string; error?: string; at?: string };
  planId?: string;
  createdAt: string;
  updatedAt: string;
}
