import { useSyncExternalStore } from 'react';
import { api } from '../api';
import greeting from '../intro/greeting.mp3';
import { getVoiceLang } from './activity';

/** The most one spoken answer and one thought-up answer may cost, in dollars. You agree to this when you switch Jarvis on. */
export const SAY_OK_USD = 0.03;
export const CHAT_OK_USD = 0.01;

const ON_KEY = 'sbos.jarvis';
const listeners = new Set<() => void>();

/** Off until you switch it on yourself: every answer costs a little. */
export const jarvisIsOn = (): boolean => localStorage.getItem(ON_KEY) === '1';
export function setJarvis(on: boolean): void {
  if (on) localStorage.setItem(ON_KEY, '1');
  else {
    localStorage.removeItem(ON_KEY);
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
const wave = new Float32Array(1024);
/** How loud the voice is now, 0 to 1. */
export function voiceLevel(): number {
  if (!meter) return 0;
  meter.getFloatTimeDomainData(wave);
  return Math.min(1, Math.sqrt(wave.reduce((n, v) => n + v * v, 0) / wave.length) * 2.6);
}
const context = () => (ctx ??= new AudioContext());
/** The one sound context of the app, if there is one yet. */
export const soundContext = (): AudioContext | undefined => ctx;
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
async function play(load: () => Promise<ArrayBuffer>, onStart?: () => void): Promise<void> {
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
  const data = await load();
  if (stopped) return;
  const c = context();
  const sound = await c.decodeAudioData(data);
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
      onStart?.();
    });
  });
}

export const speakJarvis = (text: string): Promise<void> => play(async () => Uint8Array.from(atob(await audioFor(text)), (x) => x.charCodeAt(0)).buffer);

/** "Hello boss." One recording that comes with the app, so it is free and ready at once. onStart: the first sound. */
export const greet = (onStart?: () => void): Promise<void> => play(async () => (await fetch(greeting)).arrayBuffer(), onStart);
