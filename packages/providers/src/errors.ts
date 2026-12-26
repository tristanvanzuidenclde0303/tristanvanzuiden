import type { ProviderKind } from '@sbos/types';

const HINT: Record<ProviderKind, string> = {
  model: 'Taalmodel is niet geconfigureerd. Zet MODEL_PROVIDER=anthropic en log in (zie docs/setup.md).',
  graphify: 'Graphify is niet gekoppeld. Zet GRAPHIFY_REPOSITORY in .env en klik in Settings op "Inloggen met Graphify".',
  github: 'GitHub is niet geconfigureerd. Zet GITHUB_TOKEN en GITHUB_REPOSITORY.',
  youtube: 'Er is geen YouTube-koppeling. Zet YOUTUBE_API_KEY en YOUTUBE_CHANNEL_ID (alleen lezen, zie .env.example).',
  video: 'Er is geen videoprovider geconfigureerd. Zet VIDEO_PROVIDER=ffmpeg (lokaal) of VIDEO_PROVIDER=http met VIDEO_API_URL en VIDEO_API_KEY (zie docs/setup.md).',
};

/** Thrown in Live Mode when a provider is used without configuration. Never falls back to mock data. */
export class ProviderNotConfiguredError extends Error {
  readonly status = 503;
  constructor(readonly provider: ProviderKind) {
    super(HINT[provider]);
    this.name = 'ProviderNotConfiguredError';
  }
}

export function notConfiguredDetail(provider: ProviderKind): string {
  return HINT[provider];
}
