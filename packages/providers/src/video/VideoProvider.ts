import type { ProviderCheck, RenderLayer, VideoAsset, VideoJobKind, VideoJobSpec, VideoOperation } from '@sbos/types';

/** The input file, as a path on this computer. */
export interface RenderInput {
  asset: Pick<VideoAsset, 'name' | 'mime' | 'size' | 'sha256' | 'durationSec'>;
  path: string;
}

export interface VideoRenderRequest {
  jobId: string;
  kind: VideoJobKind;
  spec: VideoJobSpec;
  input?: RenderInput;
  /** The spec's layers, each with the path of its PNG on this computer. */
  layers?: (RenderLayer & { path: string })[];
  /** A private, writable folder for this job's output. */
  workDir: string;
}

export interface RenderOutput {
  name: string;
  mime: string;
  role: 'render' | 'thumbnail' | 'subtitles';
  /** Local file (local providers). */
  path?: string;
  /** Remote file (hosted providers); fetched and stored when the job completes. */
  url?: string;
}

export interface VideoRenderState {
  state: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  error?: string;
  outputs?: RenderOutput[];
  /** Kept as is when there is no file to store (demo). */
  outputUrl?: string;
}

/**
 * Provider-neutral video layer, selected with VIDEO_PROVIDER. Never hardcode a provider.
 * Jobs are stored by the app; an adapter only starts work and reports its state.
 */
export interface VideoProvider {
  readonly id: string;
  readonly demo: boolean;
  /** True when files or prompts leave this computer. */
  readonly external: boolean;
  readonly supports: readonly VideoOperation[];
  check(): Promise<ProviderCheck>;
  /** What leaves the computer for this job, for the Approval Center. */
  describeTransfer(request: Omit<VideoRenderRequest, 'workDir'>): string;
  start(request: VideoRenderRequest): Promise<{ providerJobId: string }>;
  poll(providerJobId: string): Promise<VideoRenderState>;
  cancel?(providerJobId: string): Promise<void>;
  /** Fetch a remote output (hosted providers). */
  download?(url: string): Promise<Buffer>;
}

export class UnsupportedVideoOperationError extends Error {
  constructor(provider: string, operation: VideoOperation) {
    super(`Videoprovider "${provider}" kan "${operation}" niet.`);
    this.name = 'UnsupportedVideoOperationError';
  }
}

/** Operations a job needs, used to check what a provider supports and to show it. */
export function operationsFor(kind: VideoJobKind, spec: VideoJobSpec, external: boolean): VideoOperation[] {
  const ops = new Set<VideoOperation>();
  if (external && kind !== 'generate') ops.add('upload');
  if (kind === 'generate') ops.add('generate');
  if (kind === 'thumbnail') ops.add('thumbnail');
  const e = spec.edits;
  if (e) {
    if (e.clips?.length) ops.add(e.clipMode === 'separate' ? 'separate_clips' : 'select_clips');
    else if (e.trim) ops.add('trim');
    if (e.aspect !== 'original') ops.add('vertical');
    if (kind === 'edit' && e.subtitles?.cues.length) ops.add('subtitles');
  }
  const layers = spec.layers ?? [];
  if (layers.some((l) => l.kind === 'text' && (kind === 'edit' || l.onThumbnail))) ops.add('text_overlay');
  return [...ops];
}
