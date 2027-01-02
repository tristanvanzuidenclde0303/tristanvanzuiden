import { soundContext } from './jarvis';

const KEY = 'sbos.sounds';
/** Soft effect sounds; on until you switch them off in Settings. */
export const soundsOn = (): boolean => localStorage.getItem(KEY) !== '0';
export const setSoundsOn = (on: boolean): void => (on ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, '0'));

/** Made on the spot, so nothing has to load: [start tone, end tone, start time, seconds, loudness]. */
const SOUNDS: Record<'wake' | 'flow' | 'dive' | 'rise', [number, number, number, number, number][]> = {
  wake: [[55, 110, 0, 1.3, 0.09], [220, 329.6, 0.35, 0.9, 0.018]],
  flow: [[130.8, 65.4, 0, 1.5, 0.08], [261.6, 523.3, 0.25, 1.4, 0.022], [392, 784, 0.5, 1.4, 0.015], [659.3, 1318.5, 0.85, 1.3, 0.009]],
  dive: [[196, 98, 0, 0.4, 0.04], [392, 587.3, 0.04, 0.35, 0.01]],
  rise: [[98, 196, 0, 0.4, 0.035], [587.3, 392, 0.04, 0.35, 0.009]],
};

/** Plays only when the browser already allows sound; never asks for it. */
export function playSound(name: keyof typeof SOUNDS): void {
  if (!soundsOn()) return;
  const c = soundContext();
  if (c?.state !== 'running' || !c.createOscillator) return;
  for (const [from, to, at, length, loud] of SOUNDS[name]) {
    const start = c.currentTime + at;
    const tone = c.createOscillator();
    const level = c.createGain();
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.exponentialRampToValueAtTime(to, start + length * 0.8);
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(loud, start + length * 0.35);
    level.gain.exponentialRampToValueAtTime(0.0001, start + length);
    tone.connect(level).connect(c.destination);
    tone.start(start);
    tone.stop(start + length);
  }
}
