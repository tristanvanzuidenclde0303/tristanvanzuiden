import type { DataOrigin } from './origin';

export const VIDEO_OPERATIONS = [
  'upload',
  'trim',
  'select_clips',
  'subtitles',
  'hooks_titles',
  'vertical',
  'thumbnail',
  'captions',
  'generate',
  'text_overlay',
  'separate_clips',
] as const;
export type VideoOperation = (typeof VIDEO_OPERATIONS)[number];

export const VIDEO_OPERATION_LABELS: Record<VideoOperation, string> = {
  upload: 'Uploaden naar de provider',
  trim: 'Trimmen',
  select_clips: 'Clips samenvoegen',
  subtitles: 'Ondertitels',
  hooks_titles: 'Hooks en titels',
  vertical: 'Ander beeldformaat (9:16, 1:1)',
  thumbnail: 'Thumbnail',
  captions: 'Captions',
  generate: 'AI-video genereren',
  text_overlay: 'Tekstlagen',
  separate_clips: 'Clips als losse video’s',
};

export const VIDEO_JOB_STATUSES = ['draft', 'awaiting_approval', 'queued', 'processing', 'completed', 'failed'] as const;
export type VideoJobStatus = (typeof VIDEO_JOB_STATUSES)[number];

export const VIDEO_JOB_STATUS_LABELS: Record<VideoJobStatus, string> = {
  draft: 'concept',
  awaiting_approval: 'wacht op goedkeuring',
  queued: 'in de wachtrij',
  processing: 'bezig',
  completed: 'klaar',
  failed: 'mislukt',
};

/** A file kept by this app: an upload, a render, a thumbnail or a subtitle file. */
export interface VideoAsset {
  id: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  role: 'upload' | 'render' | 'thumbnail' | 'subtitles';
  /** Read by the browser on upload; a hint, not verified by the server. */
  durationSec?: number;
  width?: number;
  height?: number;
  /** The render job that made it. */
  jobId?: string;
  origin: DataOrigin;
  createdAt: string;
}

export interface TimeRange {
  start: number;
  end: number;
  label?: string;
}

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

export const VIDEO_ASPECTS = ['original', '9:16', '1:1', '16:9'] as const;
export type VideoAspect = (typeof VIDEO_ASPECTS)[number];

export const TEXT_POSITIONS = ['top', 'middle', 'bottom'] as const;
export type TextPosition = (typeof TEXT_POSITIONS)[number];

/** Text on top of the video. Times are in the finished video (each clip on its own when clips are separate). */
export interface TextOverlay {
  id: string;
  text: string;
  position: TextPosition;
  size: 's' | 'm' | 'l';
  style: 'outline' | 'box';
  color: 'white' | 'yellow';
  /** Seconds in the finished video; empty = from the start / to the end. */
  start?: number;
  end?: number;
  /** Also put this text on the thumbnail. */
  onThumbnail?: boolean;
}

/** What to do with the source video. Clips replace trim when both are set. */
export interface VideoEditSpec {
  trim?: TimeRange;
  clips?: TimeRange[];
  /** join: one video with the clips after each other (default). separate: one video per clip. */
  clipMode?: 'join' | 'separate';
  aspect: VideoAspect;
  subtitles?: { cues: SubtitleCue[]; burnIn: boolean };
  overlays?: TextOverlay[];
}

/**
 * A transparent PNG drawn by the dashboard (text layer or burned-in subtitle line), laid over the video by the renderer.
 * Drawn in the browser so it works with any FFmpeg build, also one without drawtext or libass.
 */
export interface RenderLayer {
  sha256: string;
  kind: 'text' | 'subtitle';
  /** Centre of the image, as a fraction of the frame width and height. */
  x: number;
  y: number;
  /** subtitle: times in the source video (mapped onto each output). text: times in the finished video. */
  timeBase: 'source' | 'output';
  start?: number;
  end?: number;
  onThumbnail?: boolean;
}

/** An edit plan for one uploaded video, plus its hooks and caption. */
export interface VideoProject {
  id: string;
  title: string;
  assetId: string;
  edits: VideoEditSpec;
  thumbnailAt?: number;
  hooks?: string;
  caption?: string;
  /** Description for YouTube or a post; written by you or suggested by the model. */
  description?: string;
  /** Content Studio draft this video belongs to, if any. */
  contentDraftId?: string;
  createdAt: string;
  updatedAt: string;
}

export type VideoJobKind = 'edit' | 'thumbnail' | 'generate';

export interface VideoJobSpec {
  edits?: VideoEditSpec;
  thumbnailAt?: number;
  /** Text layers and burned-in subtitle lines, drawn at designWidth pixels wide. */
  layers?: RenderLayer[];
  designWidth?: number;
  /** For AI generation. */
  prompt?: string;
  durationSec?: number;
}

export interface VideoJob {
  id: string;
  kind: VideoJobKind;
  title: string;
  projectId?: string;
  inputAssetId?: string;
  /** Provider chosen when the job was made (VIDEO_PROVIDER). */
  provider: string;
  operations: VideoOperation[];
  spec: VideoJobSpec;
  status: VideoJobStatus;
  progress: number;
  /** True when the provider runs outside this computer. */
  external: boolean;
  demo: boolean;
  approvalId?: string;
  providerJobId?: string;
  outputAssetIds: string[];
  /** For demo results and outputs that stay at the provider. */
  outputUrl?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
}
