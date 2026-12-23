import { HEAR_RATE } from './wake';

export const SENSITIVITY = {
  low: { label: 'Laag, voor een drukke kamer', clap: 0.14, speech: 0.014 },
  normal: { label: 'Normaal', clap: 0.07, speech: 0.007 },
  high: { label: 'Hoog, voor klappen op afstand', clap: 0.03, speech: 0.0035 },
} as const;
export type Sensitivity = keyof typeof SENSITIVITY;

/** Everything is measured in frames of 10 ms. */
const TAIL = 12;
const PREROLL = 40;
const LONGEST = 1000;
/** After two claps the words come now: do not wait for other people to stop talking. */
const AFTER_CLAPS = 380;
/** How long it must be free of other sharp sounds before and after a pair of claps. */
const ALONE = 60;

/**
 * Hears two things in the sound of the room: two hand claps, and where a sentence begins and ends. A clap is sudden,
 * bright and gone within a tenth of a second. Only this small amount of sound is kept: the sentence being spoken.
 */
export class Ears {
  private readonly size: number;
  private rest = new Float32Array(0);
  private floor = 0.002;
  private sharpFloor = 0.002;
  private last = 0;
  private frame = 0;
  private recent: number[] = [];
  private clap?: { at: number; peak: number; tail: number[] };
  private lastClap = -1000;
  /** The last sharp sounds; clap: it was gone as fast as a clap. */
  private sharps: { at: number; peak: number; clap: boolean }[] = [];
  private before: Float32Array[] = [];
  private speech?: { frames: Float32Array[]; loud: number; quiet: number; longest: number };
  /** How long you may pause within one sentence, in frames. */
  patience = 70;

  constructor(
    private readonly rate: number,
    private readonly on: { claps(): void; /** Exactly two, alike and loud, with nothing sharp around them: enough to act on without any words. */ pair?(): void; clap?(): void; speech(sound: Float32Array): void },
    public sensitivity: Sensitivity = 'normal',
  ) {
    this.size = Math.round(rate / 100);
  }

  /** Forget what was heard, for instance because the dashboard itself was talking. */
  reset(): void {
    this.speech = undefined;
    this.clap = undefined;
    this.before = [];
    this.recent = [];
    this.lastClap = -1000;
    this.sharps = [];
  }

  push(sound: Float32Array): void {
    const all = new Float32Array(this.rest.length + sound.length);
    all.set(this.rest);
    all.set(sound, this.rest.length);
    let i = 0;
    for (; i + this.size <= all.length; i += this.size) this.hear(all.slice(i, i + this.size));
    this.rest = all.slice(i);
  }

  private hear(f: Float32Array): void {
    this.frame++;
    let sum = 0;
    let steps = 0;
    for (let i = 0; i < f.length; i++) {
      sum += f[i] * f[i];
      steps += (f[i] - this.last) ** 2;
      this.last = f[i];
    }
    const loud = Math.sqrt(sum / f.length);
    // How much of it is high: a clap is, the voices around it are not. 1 means 2 kHz or more.
    const sharp = Math.min(loud, (Math.sqrt(steps / f.length) * this.rate) / (2 * Math.PI * 2000));
    this.sentence(f, loud);
    this.claps(sharp);
    this.floor = loud < this.floor ? this.floor * 0.9 + loud * 0.1 : Math.min(0.05, Math.max(this.floor, 1e-4) * 1.0007);
    this.sharpFloor = sharp < this.sharpFloor ? this.sharpFloor * 0.9 + sharp * 0.1 : Math.min(0.05, Math.max(this.sharpFloor, 1e-4) * 1.0007);
    this.recent = [...this.recent, sharp].slice(-5);
  }

  private exactlyTwo(): boolean {
    const [b, a, before] = this.sharps.toReversed();
    if (!a || this.frame !== b.at + ALONE || !a.clap || !b.clap) return false;
    const gap = b.at - a.at;
    const [soft, hard] = [a.peak, b.peak].sort((x, y) => x - y);
    return gap >= 13 && gap < ALONE && (!before || a.at - before.at > ALONE) && soft > SENSITIVITY[this.sensitivity].clap * 1.5 && hard < soft * 3;
  }

  private claps(loud: number): void {
    if (this.on.pair && this.exactlyTwo()) this.on.pair();
    const c = this.clap;
    if (c) {
      c.peak = Math.max(c.peak, this.frame - c.at < 3 ? loud : 0);
      c.tail.push(loud);
      if (c.tail.length < TAIL) return;
      this.clap = undefined;
      const end = c.tail.slice(-4).reduce((a, b) => a + b, 0) / 4;
      const clap = end <= c.peak * 0.35;
      this.sharps = [...this.sharps, { at: c.at, peak: c.peak, clap }].slice(-3);
      if (!clap) return;
      this.on.clap?.();
      const gap = c.at - this.lastClap;
      this.lastClap = c.at;
      if (gap >= 13 && gap <= 100) {
        this.lastClap = -1000;
        this.speech = { frames: [], loud: 0, quiet: 0, longest: AFTER_CLAPS };
        this.on.claps();
      }
      return;
    }
    const was = this.recent.length ? this.recent.reduce((a, b) => a + b, 0) / this.recent.length : 1;
    if (loud > SENSITIVITY[this.sensitivity].clap && loud > 5 * Math.max(was, this.sharpFloor)) this.clap = { at: this.frame, peak: loud, tail: [] };
  }

  private sentence(f: Float32Array, loud: number): void {
    const enough = Math.max(SENSITIVITY[this.sensitivity].speech, this.floor * 3);
    if (!this.speech) {
      this.before = [...this.before, f].slice(-PREROLL);
      if (loud > enough) this.speech = { frames: this.before, loud: 1, quiet: 0, longest: LONGEST };
      if (this.speech) this.before = [];
      return;
    }
    const s = this.speech;
    s.frames.push(f);
    if (loud > enough * 0.6) (s.loud++, (s.quiet = 0));
    else s.quiet++;
    // Right after the claps you may still have to start.
    const begun = s.longest === LONGEST || s.loud >= 22;
    if ((!begun || s.quiet < this.patience) && s.frames.length < s.longest) return;
    this.speech = undefined;
    // A knock or a cough is no sentence.
    if (s.loud >= 22) this.on.speech(join(s.frames));
  }
}

function join(frames: Float32Array[]): Float32Array {
  const out = new Float32Array(frames.reduce((n, f) => n + f.length, 0));
  let at = 0;
  for (const f of frames) (out.set(f, at), (at += f.length));
  return out;
}

/** A 16-bit mono WAV at the rate the recognition wants, made louder when you were far away. */
export function toWav(sound: Float32Array, rate: number): Blob {
  const step = rate / HEAR_RATE;
  const n = Math.floor(sound.length / step);
  const small = new Float32Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const from = Math.floor(i * step);
    const to = Math.max(from + 1, Math.floor((i + 1) * step));
    for (let j = from; j < to; j++) small[i] += sound[j] / (to - from);
    peak = Math.max(peak, Math.abs(small[i]));
  }
  const gain = Math.min(20, 0.9 / (peak || 1));
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, HEAR_RATE, true);
  v.setUint32(28, HEAR_RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(small[i] * gain * 32767), true);
  return new Blob([v.buffer]);
}
