import type { VideoProvider } from './VideoProvider';
import { FfmpegVideoProvider } from './FfmpegVideoProvider';
import { HttpVideoProvider } from './HttpVideoProvider';

type Env = Record<string, string | undefined>;

/**
 * One way to render video, chosen with VIDEO_PROVIDER. Add a new AI video service by writing a class that implements
 * VideoProvider (see docs/video-adapters.md) and adding one entry here. The app around it — jobs, approvals,
 * progress, storing results — does not change. An adapter returns undefined when its settings are missing; the app
 * then shows "not configured" and never falls back to a mock or a fake status.
 */
export interface VideoAdapter {
  /** Value of VIDEO_PROVIDER. */
  id: string;
  label: string;
  /** True when your video or prompt leaves this computer. */
  external: boolean;
  /** Settings it reads, for the setup help. */
  env: string[];
  create(env: Env): VideoProvider | undefined;
}

export const VIDEO_ADAPTERS: readonly VideoAdapter[] = [
  {
    id: 'ffmpeg',
    label: 'FFmpeg op deze computer',
    external: false,
    env: ['FFMPEG_PATH', 'FFPROBE_PATH'],
    create: (env) => new FfmpegVideoProvider({ ffmpeg: env.FFMPEG_PATH || undefined, ffprobe: env.FFPROBE_PATH || undefined }),
  },
  {
    id: 'http',
    label: 'Algemene HTTP-videodienst',
    external: true,
    env: ['VIDEO_API_URL', 'VIDEO_API_KEY', 'VIDEO_STORAGE_URL'],
    create: (env) =>
      env.VIDEO_API_URL && env.VIDEO_API_KEY ? new HttpVideoProvider({ apiUrl: env.VIDEO_API_URL, apiKey: env.VIDEO_API_KEY, storageUrl: env.VIDEO_STORAGE_URL || undefined }) : undefined,
  },
  // Future AI video services: add an adapter here, e.g. { id: 'acme', external: true, env: ['ACME_API_KEY'], create: ... }.
];
