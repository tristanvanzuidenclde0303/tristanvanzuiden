import { useSyncExternalStore } from 'react';
import { api } from '../api';
import { pauseCapture, stopCapture } from '../screen/capture';
import { isMicOpen, onMicChange } from '../voice/activity';
import { voiceLevel } from '../voice/jarvis';
import { playSound } from '../voice/sounds';
import { Ears, toWav, type Sensitivity } from './ears';

export type WakeTarget = 'dashboard' | 'copilot';
export const WAKE_EVENT = 'sbos:wake';
export const ASK_EVENT = 'sbos:ask';

export interface Wake {
  /** blocked = the browser wants one click first; question = "Hey Jarvis" was heard and your question may come. */
  phase: 'off' | 'starting' | 'blocked' | 'listening' | 'question';
  error?: string;
  /** What it noticed last, so you can try it out. */
  last?: string;
}

const ON = 'sbos.wake';
const HOW = 'sbos.wakeSensitivity';
/** After two claps you have this long to say the words. */
const CLAPS_COUNT_MS = 6_000;
const QUESTION_MS = 10_000;

let now: Wake = { phase: 'off' };
const listeners = new Set<() => void>();
const set = (next: Partial<Wake>) => {
  now = { ...now, ...next };
  for (const l of listeners) l();
};
export const useWake = (): Wake =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => now,
  );

/** Off until you switch it on, and remembered on this device only. */
export const wakeIsOn = (): boolean => localStorage.getItem(ON) === '1';
export const wakeSensitivity = (): Sensitivity => (localStorage.getItem(HOW) as Sensitivity | null) ?? 'normal';
export function setWakeSensitivity(s: Sensitivity): void {
  localStorage.setItem(HOW, s);
  if (ears) ears.sensitivity = s;
}
export const canListen = (): boolean => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode !== 'undefined';

let ears: Ears | undefined;
let stream: MediaStream | undefined;
let context: AudioContext | undefined;
let unlock: (() => void) | undefined;
let clapsAt = 0;
let mutedUntil = 0;
let questionTimer: number | undefined;
/** Counts up at every start and stop, so a slow start that was overtaken gives up. */
let turn = 0;

const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0][0]; if (c) this.port.postMessage(c.slice()); return true; }
})`;

export async function startWake(): Promise<void> {
  if (now.phase !== 'off') return;
  const mine = ++turn;
  set({ phase: 'starting', error: undefined });
  try {
    if (!canListen()) throw new Error('Deze browser kan niet meeluisteren.');
    await api.wakePrepare();
    if (mine !== turn) return;
    // Noise and echo filters would take the claps out.
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (mine !== turn) return s.getTracks().forEach((t) => t.stop());
    stream = s;
    const c = (context = new AudioContext());
    const module = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
    await c.audioWorklet.addModule(module).finally(() => URL.revokeObjectURL(module));
    if (mine !== turn) return;
    ears = new Ears(c.sampleRate, { clap: () => set({ last: 'Eén klap gehoord.' }), claps: heardClaps, speech: (x) => void heardSpeech(x, c.sampleRate) }, wakeSensitivity());
    const tap = new AudioWorkletNode(c, 'tap');
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => listen(e.data);
    c.createMediaStreamSource(s).connect(tap).connect(c.destination);
    s.getAudioTracks()[0].addEventListener('ended', () => mine === turn && (release(), set({ error: 'De microfoon is losgekoppeld of uitgezet.' })));
    const check = () => mine === turn && now.phase !== 'question' && set({ phase: c.state === 'running' ? 'listening' : 'blocked' });
    c.addEventListener('statechange', check);
    const resume = () => void c.resume().catch(() => undefined);
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
    unlock = () => (window.removeEventListener('pointerdown', resume, true), window.removeEventListener('keydown', resume, true));
    resume();
    check();
  } catch (e) {
    if (mine !== turn) return;
    release();
    set({ error: (e as Error).name === 'NotAllowedError' ? 'De microfoon mag niet van je browser. Sta hem toe en probeer het opnieuw.' : (e as Error).message });
  }
}

function release(): void {
  turn++;
  window.clearTimeout(questionTimer);
  unlock?.();
  stream?.getTracks().forEach((t) => t.stop());
  void context?.close().catch(() => undefined);
  stream = context = ears = unlock = undefined;
  clapsAt = 0;
  set({ phase: 'off' });
}
/** Closes the microphone. The switch stays as it is. */
export const stopWake = (): void => void (now.phase !== 'off' && release());

export function setWake(on: boolean): void {
  if (on) localStorage.setItem(ON, '1');
  else localStorage.removeItem(ON);
  set({ error: undefined, last: undefined });
  if (on) void startWake();
  else stopWake();
}

function listen(sound: Float32Array): void {
  // The dashboard must not wake itself with its own voice.
  if (voiceLevel() > 0.02) mutedUntil = Date.now() + 600;
  if (Date.now() < mutedUntil) return ears?.reset();
  ears?.push(sound);
}

function heardClaps(): void {
  clapsAt = Date.now();
  set({ last: 'Twee klappen gehoord. Zeg nu “Wake up Jarvis”.' });
}

async function heardSpeech(sound: Float32Array, rate: number): Promise<void> {
  const mine = turn;
  const asked = now.phase === 'question';
  const began = Date.now() - (sound.length / rate) * 1000;
  const clapped = clapsAt > 0 && began - clapsAt < CLAPS_COUNT_MS;
  try {
    const heard = await api.wakeHear(toWav(sound, rate), asked);
    if (mine !== turn) return;
    if (now.error) set({ error: undefined });
    // After two claps a half-heard "Jarvis" is clear enough.
    if (clapped && (heard.wake === 'wakeup' || (heard.wake === 'hey' && !heard.text))) {
      clapsAt = 0;
      set({ last: '“Wake up Jarvis” gehoord.' });
      return wakeDashboard();
    }
    if (heard.wake === 'wakeup') return set({ last: 'Ik hoorde “Wake up Jarvis”, maar geen twee klappen ervoor.' });
    if (heard.wake === 'hey') set({ last: '“Hey Jarvis” gehoord.' });
    if (heard.text) return wakeCopilot(heard.text);
    if (heard.wake === 'hey') return waitForQuestion();
  } catch (e) {
    if (mine === turn) set({ error: (e as Error).message });
  }
}

const front = () => {
  const here = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  if (here && window.matchMedia?.('(display-mode: standalone)').matches) void api.wakeOpen().catch(() => undefined);
};
const tell = (target: WakeTarget) => window.dispatchEvent(new CustomEvent(WAKE_EVENT, { detail: target }));

export function wakeDashboard(): void {
  front();
  window.location.hash = '/command';
  tell('dashboard');
}

function calm(): void {
  window.clearTimeout(questionTimer);
  if (ears) ears.patience = 70;
  if (now.phase === 'question') set({ phase: 'listening' });
}

function waitForQuestion(): void {
  front();
  window.location.hash = '/screen';
  tell('copilot');
  playSound('rise');
  // You may think for a moment in the middle of a question.
  if (ears) ears.patience = 120;
  set({ phase: 'question' });
  window.clearTimeout(questionTimer);
  questionTimer = window.setTimeout(calm, QUESTION_MS);
}

let question: string | undefined;
/** The spoken question, once. */
export function takeQuestion(): string | undefined {
  const q = question;
  question = undefined;
  return q;
}

export function wakeCopilot(text: string): void {
  calm();
  // Looking less is always allowed by voice. Starting to look, or sending something, is not.
  if (text.split(/\s+/).length <= 6) {
    if (/^(stop|hou op)\b/i.test(text)) return void stopCapture('Gestopt met je stem.');
    if (/^(pauze|pauzeer)\b/i.test(text)) return void pauseCapture(true);
  }
  front();
  question = text.charAt(0).toUpperCase() + text.slice(1);
  window.location.hash = '/screen';
  tell('copilot');
  window.dispatchEvent(new Event(ASK_EVENT));
}

// The talk button needs the microphone for itself.
onMicChange(() => {
  if (isMicOpen()) stopWake();
  else if (wakeIsOn()) void startWake();
});
