import type { Provenance } from './origin';

export const CONTENT_FORMATS = [
  'instagram_post',
  'linkedin_post',
  'x_post',
  'script',
  'newsletter',
  'caption',
  'hooks',
  'carousel',
  'content_calendar',
  'campaign',
  'short_script',
  'social_post',
  'ad',
  'hashtags',
  'content_strategy',
  'video_ideas',
  'shorts_ideas',
  'yt_titles',
  'yt_description',
  'chapters',
  'thumbnail',
  'subtitles',
  'series',
  'channel_strategy',
  'upload_plan',
] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const CONTENT_CHANNELS = ['instagram', 'tiktok', 'linkedin', 'facebook', 'youtube', 'x', 'newsletter', 'video', 'multi'] as const;
export type ContentChannel = (typeof CONTENT_CHANNELS)[number];

export const CHANNEL_LABELS: Record<ContentChannel, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  youtube: 'YouTube',
  x: 'X / Twitter',
  newsletter: 'Nieuwsbrief',
  video: 'Video',
  multi: 'Meerdere kanalen',
};

/** The channel a format is written for. Captions and carousels default to Instagram. */
export const FORMAT_CHANNEL: Record<ContentFormat, ContentChannel> = {
  instagram_post: 'instagram',
  linkedin_post: 'linkedin',
  x_post: 'x',
  script: 'video',
  newsletter: 'newsletter',
  caption: 'instagram',
  hooks: 'video',
  carousel: 'instagram',
  content_calendar: 'multi',
  campaign: 'multi',
  short_script: 'video',
  social_post: 'multi',
  ad: 'multi',
  hashtags: 'multi',
  content_strategy: 'multi',
  video_ideas: 'youtube',
  shorts_ideas: 'youtube',
  yt_titles: 'youtube',
  yt_description: 'youtube',
  chapters: 'youtube',
  thumbnail: 'youtube',
  subtitles: 'youtube',
  series: 'youtube',
  channel_strategy: 'youtube',
  upload_plan: 'youtube',
};

/** The platforms the marketing and social studios write for. */
export const PLATFORMS = ['instagram', 'tiktok', 'linkedin', 'facebook', 'youtube', 'newsletter'] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Channel shown for a brief: its platform when set, otherwise the format's channel. */
export function channelOf(brief: Pick<ContentBrief, 'format' | 'platform'>): ContentChannel {
  return brief.platform ?? FORMAT_CHANNEL[brief.format];
}

/** Formats per studio. Both make ordinary drafts that go through the same approval. */
export const MARKETING_FORMATS = ['campaign', 'content_strategy', 'ad', 'content_calendar', 'newsletter'] as const satisfies readonly ContentFormat[];
/** YouTube Studio: everything around a channel. Subtitles are made locally, without a model. */
export const YOUTUBE_FORMATS = ['video_ideas', 'shorts_ideas', 'script', 'short_script', 'hooks', 'yt_titles', 'yt_description', 'chapters', 'thumbnail', 'subtitles', 'series', 'upload_plan', 'channel_strategy'] as const satisfies readonly ContentFormat[];
export const SOCIAL_FORMATS = ['social_post', 'caption', 'hooks', 'hashtags', 'short_script', 'script', 'carousel'] as const satisfies readonly ContentFormat[];

export interface ContentBrief {
  idea: string;
  goal: string;
  audience: string;
  /** Tone of voice. */
  style: string;
  format: ContentFormat;
  /** How many posts or variants to write in one concept (default 1). */
  count?: number;
  /** The platform it is written for, when the format itself does not say. */
  platform?: Platform;
}

/** Your Brand files, read for audience, tone of voice and house style. */
export interface BrandContext {
  text: string;
  sources: ContentSource[];
}

/** A slot in your own content calendar. Nothing is posted: on the day you publish it yourself. */
export interface ContentSchedule {
  date: string;
  platform: Platform;
  versionId: string;
  status: 'awaiting_approval' | 'scheduled' | 'rejected';
  approvalId?: string;
  note?: string;
}

/** A Second Brain item the content is based on. */
export interface ContentSource {
  id: string;
  kind: string;
  title: string;
}

export interface CalendarItem {
  date: string;
  channel: string;
  topic: string;
  format?: ContentFormat;
  goal?: string;
}

/** Channel-specific shape read from the text, for display and follow-up actions. */
export type ContentStructure =
  | { type: 'slides'; slides: { n: number; text: string }[] }
  | { type: 'hooks'; hooks: string[] }
  | { type: 'thread'; posts: { text: string; chars: number }[] }
  | { type: 'newsletter'; subject?: string; preheader?: string }
  | { type: 'calendar'; items: CalendarItem[] };

export type ContentVersionKind = 'generated' | 'revision' | 'brief_change' | 'manual';

export interface ContentVersion {
  id: string;
  text: string;
  /** Why this version differs / key choices made. */
  rationale: string;
  source: Provenance;
  createdAt: string;
  kind?: ContentVersionKind;
  /** The brief this version was written for (goal, audience and tone can change per version). */
  brief?: ContentBrief;
  feedback?: string;
  structure?: ContentStructure;
}

export const CONTENT_STATUSES = ['draft', 'ready_for_review', 'awaiting_approval', 'approved', 'rejected', 'published'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: 'concept',
  ready_for_review: 'klaar voor review',
  awaiting_approval: 'wacht op goedkeuring',
  approved: 'goedgekeurd',
  rejected: 'afgewezen',
  published: 'gepubliceerd (door jou)',
};

export interface ContentDraft {
  id: string;
  brief: ContentBrief;
  status: ContentStatus;
  versions: ContentVersion[];
  /** Id of the draft this was repurposed from (or the calendar it came from). */
  derivedFrom?: string;
  sources?: ContentSource[];
  /** Brand files that were in the prompt. */
  brand?: ContentSource[];
  /** In your own calendar, after approval. Never posted by this app. */
  schedule?: ContentSchedule;
  /** Each export of the approved version. */
  exports?: { at: string; versionId: string }[];
  /** Pending or decided approval in the Approval Center. */
  approvalId?: string;
  approvedVersionId?: string;
  /** Set when the user marks it as published elsewhere. This app never publishes. */
  publishedAt?: string;
  decisionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export const CONTENT_FORMAT_LABELS: Record<ContentFormat, string> = {
  instagram_post: 'Instagram-post',
  linkedin_post: 'LinkedIn-post',
  x_post: 'X-post',
  script: 'Script',
  newsletter: 'Nieuwsbrief',
  caption: 'Caption',
  hooks: 'Hooks',
  carousel: 'Carrousel',
  content_calendar: 'Contentkalender',
  campaign: 'Campagne',
  short_script: 'Kort videoscript (TikTok/Shorts/Reels)',
  social_post: 'Post',
  ad: 'Advertentie',
  hashtags: 'Hashtags',
  content_strategy: 'Contentstrategie',
  video_ideas: 'Video-ideeën',
  shorts_ideas: 'Shorts-ideeën',
  yt_titles: 'Titels',
  yt_description: 'Beschrijving',
  chapters: 'Hoofdstukken',
  thumbnail: 'Thumbnailconcepten',
  subtitles: 'Ondertitels (SRT)',
  series: 'Contentserie',
  channel_strategy: 'Kanaalstrategie',
  upload_plan: 'Uploadplanning',
};
