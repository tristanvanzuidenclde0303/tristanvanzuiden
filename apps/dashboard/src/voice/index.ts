import type { AppMode } from '@sbos/types';
import { BrowserVoiceProvider } from './BrowserVoiceProvider';
import { MockVoiceProvider } from './MockVoiceProvider';
import { getVoiceLang } from './activity';
import type { VoiceProvider } from './VoiceProvider';

export type VoiceProviderId = VoiceProvider['id'];
const KEY = 'sbos.voiceProvider';

/** The browser provider is opt-in: the default never touches the microphone. */
export function getVoiceProviderId(): VoiceProviderId {
  return localStorage.getItem(KEY) === 'browser' ? 'browser' : 'mock';
}
export function setVoiceProviderId(id: VoiceProviderId) {
  localStorage.setItem(KEY, id);
}

/**
 * Demo Mode: the chosen provider (demo voice by default).
 * Live Mode: only real speech, and only after opt-in. The demo voice is never
 * used in Live Mode, so it can't save made-up sentences as your own input.
 */
export function createVoiceProvider(id: VoiceProviderId = getVoiceProviderId(), mode: AppMode = 'demo'): VoiceProvider | undefined {
  if (id === 'browser') return new BrowserVoiceProvider(getVoiceLang());
  return mode === 'demo' ? new MockVoiceProvider() : undefined;
}
export type { VoiceProvider } from './VoiceProvider';
export { BrowserVoiceProvider, MockVoiceProvider };
export * from './activity';
