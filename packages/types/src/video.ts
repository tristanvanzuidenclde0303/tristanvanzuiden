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

export const VIDEO_JOB_STATUSES = ['draft', 'awaiting_approval', 'queued', 'processing', 'completed', 'failed', 'cancelled'] as const;
export type VideoJobStatus = (typeof VIDEO_JOB_STATUSES)[number];

/** "voltooid" only when the render really produced a file; a failed FFmpeg run is "mislukt". */
export const VIDEO_JOB_STATUS_LABELS: Record<VideoJobStatus, string> = {
  draft: 'concept',
  awaiting_approval: 'wacht op goedkeuring',
  queued: 'wachtend',
  processing: 'bezig',
  completed: 'voltooid',
  failed: 'mislukt',
  cancelled: 'geannuleerd',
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
  /**
   * Which part of the picture stays when the aspect ratio crops it: 0 = left/top edge, 0.5 = centre (default),
   * 1 = right/bottom edge. For 9:16 from a wide video this picks the person or subject.
   */
  focusX?: number;
  focusY?: number;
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
  /** Your own review step in the Content Pipeline. Never publishes anything. */
  review?: 'in_review' | 'approved';
  /** You marked it ready to publish by hand (this app never publishes). */
  readyToPublishAt?: string;
  /** What happened to this project, newest last (at most 60 entries). */
  history?: VideoProjectEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface VideoProjectEvent {
  at: string;
  text: string;
}

/** The ten steps from source video to a video you publish yourself. */
export const PIPELINE_STAGES = ['source', 'fragments', 'clips', 'subtitles', 'thumbnail', 'copy', 'review', 'approved', 'exported', 'ready'] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const PIPELINE_STAGE_LABELS: Record<PipelineStage, string> = {
  source: 'Bronvideo',
  fragments: 'Fragmenten',
  clips: 'Gekozen clips',
  subtitles: 'Ondertiteling',
  thumbnail: 'Thumbnail',
  copy: 'Titel en beschrijving',
  review: 'Review',
  approved: 'Goedgekeurd',
  exported: 'Geëxporteerd',
  ready: 'Klaar om handmatig te publiceren',
};

export interface PipelineStep {
  stage: PipelineStage;
  done: boolean;
  /** Why it is (not) done, in a few words. */
  detail: string;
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

/**
 * Where a project stands in the Content Pipeline, worked out from what really exists: the edit plan, its render
 * jobs and your own review marks. "Geëxporteerd" needs a finished render with a file; nothing here publishes.
 */
export function pipelineSteps(project: VideoProject, jobs: VideoJob[]): PipelineStep[] {
  const e = project.edits;
  const ranges = (e.clips?.length ?? 0) + (e.trim ? 1 : 0);
  const mine = jobs.filter((j) => j.projectId === project.id);
  const rendered = mine.filter((j) => j.kind === 'edit' && j.status === 'completed' && (j.outputAssetIds.length > 0 || !!j.outputUrl));
  const thumbs = mine.filter((j) => j.kind === 'thumbnail' && j.status === 'completed' && (j.outputAssetIds.length > 0 || !!j.outputUrl));
  const cues = e.subtitles?.cues.length ?? 0;
  const copy = [project.description, project.caption, project.hooks].filter((x) => x?.trim()).length;
  const aspect = e.aspect === 'original' ? 'origineel formaat' : e.aspect;
  const step = (stage: PipelineStage, done: boolean, yes: string, no: string): PipelineStep => ({ stage, done, detail: done ? yes : no });
  return [
    step('source', true, 'Video geüpload', ''),
    step('fragments', ranges > 0, ranges === 1 ? '1 stuk gemarkeerd' : `${ranges} stukken gemarkeerd`, 'Nog geen stukken gemarkeerd'),
    step('clips', ranges > 0 && (e.clips?.length ?? 0) > 0, `${e.clips?.length ?? 0} clips, ${aspect}`, 'Nog geen clips gekozen'),
    step('subtitles', cues > 0, `${cues} regels`, 'Nog geen ondertitels'),
    step('thumbnail', thumbs.length > 0 || project.thumbnailAt !== undefined, thumbs.length ? 'Thumbnail gemaakt' : 'Moment gekozen', 'Nog geen moment gekozen'),
    step('copy', copy > 0 && !!project.description?.trim(), 'Titel en beschrijving staan klaar', 'Beschrijving ontbreekt'),
    step('review', !!project.review, project.review === 'approved' ? 'Bekeken' : 'Ligt bij jou ter review', 'Nog niet ter review'),
    step('approved', project.review === 'approved', 'Door jou goedgekeurd', 'Wacht op jouw goedkeuring'),
    step('exported', rendered.length > 0, rendered.length === 1 ? '1 render voltooid' : `${rendered.length} renders voltooid`, 'Nog geen voltooide render'),
    step('ready', !!project.readyToPublishAt, 'Klaar: publiceer zelf', 'Nog niet klaar'),
  ];
}
