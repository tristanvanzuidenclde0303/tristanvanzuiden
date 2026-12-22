import { useSyncExternalStore } from 'react';
import { api } from '../api';
import { getVoiceLang } from './activity';

/** The most one spoken answer and one thought-up answer may cost, in dollars. You agree to this when you switch Jarvis on. */
export const SAY_OK_USD = 0.03;
export const CHAT_OK_USD = 0.01;
export const GREETING = 'Hello boss. Want to go to work?';

const ON_KEY = 'sbos.jarvis';
const GREETING_KEY = 'sbos.jarvisHello';
const GREETED_KEY = 'sbos.jarvisGreeted';
const listeners = new Set<() => void>();

/** Off until you switch it on yourself: every answer costs a little. */
export const jarvisIsOn = (): boolean => localStorage.getItem(ON_KEY) === '1';
export function setJarvis(on: boolean): void {
  if (on) localStorage.setItem(ON_KEY, '1');
  else {
    localStorage.removeItem(ON_KEY);
    localStorage.removeItem(GREETING_KEY);
    stopVoice();
  }
  listeners.forEach((l) => l());
}
export const useJarvis = (): boolean =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    jarvisIsOn,
    () => false,
  );

export const spokenLanguage = (): 'nl' | 'en' => (getVoiceLang().startsWith('en') ? 'en' : 'nl');

// ---- one voice at a time in the whole dashboard ----
let stopCurrent: (() => void) | undefined;
export function claimVoice(stop: () => void): void {
  const before = stopCurrent;
  stopCurrent = stop;
  if (before !== stop) before?.();
}
export function stopVoice(): void {
  const before = stopCurrent;
  stopCurrent = undefined;
  before?.();
}

/** The last few sentences, so hearing one again is free. */
const made = new Map<string, string>();
async function audioFor(text: string): Promise<string> {
  const key = `${spokenLanguage()}:${text}`;
  const known = made.get(key);
  if (known) return known;
  const { audio } = await api.say(text, spokenLanguage(), SAY_OK_USD);
  made.set(key, audio);
  if (made.size > 8) made.delete(made.keys().next().value!);
  return audio;
}

let ctx: AudioContext | undefined;
let meter: AnalyserNode | undefined;
/** How loud the voice is now, 0 to 1. */
export function voiceLevel(): number {
  if (!meter) return 0;
  const wave = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(wave);
  return Math.min(1, Math.sqrt(wave.reduce((n, v) => n + v * v, 0) / wave.length) * 5);
}
const context = () => (ctx ??= new AudioContext());
/** Browsers allow sound only after a click or key: call this while one is being handled. */
export function unlockSound(): void {
  if (typeof AudioContext !== 'undefined') void context().resume().catch(() => undefined);
}
/** Resolves once sound is allowed: at once, or at your first click or key. */
export const soundAllowed = (): Promise<void> => (typeof AudioContext === 'undefined' ? Promise.resolve() : allowed(context()));
function allowed(c: AudioContext): Promise<void> {
  if (c.state === 'running') return Promise.resolve();
  return new Promise((resolve) => {
    const events = ['pointerdown', 'pointerup', 'keydown'] as const;
    const check = () => {
      if (c.state !== 'running') return;
      c.removeEventListener('statechange', check);
      events.forEach((e) => window.removeEventListener(e, unlockSound, true));
      resolve();
    };
    c.addEventListener('statechange', check);
    events.forEach((e) => window.addEventListener(e, unlockSound, true));
    unlockSound();
  });
}

/** Plays one sound; done when it ended or was stopped. */
async function play(load: () => Promise<string>): Promise<void> {
  let stopped = false;
  let source: AudioBufferSourceNode | undefined;
  let finish: () => void = () => undefined;
  const stop = () => {
    stopped = true;
    try {
      source?.stop();
    } catch {
      /* it had not started yet */
    }
    finish();
  };
  claimVoice(stop);
  const b64 = await load();
  if (stopped) return;
  const c = context();
  const sound = await c.decodeAudioData(Uint8Array.from(atob(b64), (x) => x.charCodeAt(0)).buffer);
  await new Promise<void>((resolve) => {
    finish = resolve;
    if (stopped) return resolve();
    void allowed(c).then(() => {
      if (stopped) return;
      source = c.createBufferSource();
      source.buffer = sound;
      if (!meter) {
        meter = c.createAnalyser();
        meter.fftSize = 1024;
        meter.connect(c.destination);
      }
      source.connect(meter);
      source.onended = () => resolve();
      source.start();
    });
  });
}

export const speakJarvis = (text: string): Promise<void> => play(() => audioFor(text));

/** The hello when the app opens. Made once and kept in this browser, so every next time is free. */
export async function greet(): Promise<void> {
  if (sessionStorage.getItem(GREETED_KEY)) return;
  sessionStorage.setItem(GREETED_KEY, '1');
  await play(async () => {
    const kept = localStorage.getItem(GREETING_KEY);
    if (kept) return kept;
    const { audio } = await api.say(GREETING, 'en', SAY_OK_USD);
    try {
      localStorage.setItem(GREETING_KEY, audio);
    } catch {
      /* no room: it is made again next time */
    }
    return audio;
  });
}
