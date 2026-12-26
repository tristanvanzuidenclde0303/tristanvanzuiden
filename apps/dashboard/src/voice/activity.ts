import { useSyncExternalStore } from 'react';

/**
 * Whether the microphone is open right now, for the indicator in the top bar
 * and the tab title. Only push-to-talk sets it; listening for the wake words has its own light.
 */
let micOpen = false;
const listeners = new Set<() => void>();
const BASE_TITLE = typeof document !== 'undefined' ? document.title.replace(/^● Microfoon aan · /, '') : '';

export function setMicOpen(open: boolean): void {
  if (open === micOpen) return;
  micOpen = open;
  if (typeof document !== 'undefined') document.title = open ? `● Microfoon aan · ${BASE_TITLE}` : BASE_TITLE;
  for (const l of listeners) l();
}

export const onMicChange = (l: () => void): (() => void) => (listeners.add(l), () => void listeners.delete(l));
export const isMicOpen = (): boolean => micOpen;

export function useMicOpen(): boolean {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => micOpen,
    () => false,
  );
}

const LANG_KEY = 'sbos.voiceLang';
export const VOICE_LANGS = [
  { id: 'nl-NL', label: 'Nederlands' },
  { id: 'en-US', label: 'Engels' },
] as const;
export function getVoiceLang(): string {
  return localStorage.getItem(LANG_KEY) ?? 'nl-NL';
}
export function setVoiceLang(lang: string): void {
  localStorage.setItem(LANG_KEY, lang);
}

/** Longest a single press may keep the microphone open. */
export const MAX_RECORDING_MS = 60_000;
