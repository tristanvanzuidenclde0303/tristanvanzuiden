import type { SfSfx } from '@sbos/types';

/** The sound track of a Short, mixed here: voice lines, sound effects made from formulas and a quiet plucked rhythm. */
export const RATE = 44_100;

/** Samples (−1…1) of a 16-bit PCM WAV; stereo is mixed down. */
export function readWav(data: Buffer): { samples: Float32Array; rate: number } {
  if (data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WAVE') throw new Error('Geen geldig WAV-bestand.');
  let channels = 1;
  let rate = RATE;
  let bits = 16;
  let at = 12;
  while (at + 8 <= data.length) {
    const id = data.toString('latin1', at, at + 4);
    const size = data.readUInt32LE(at + 4);
    const body = at + 8;
    if (id === 'fmt ') {
      channels = data.readUInt16LE(body + 2);
      rate = data.readUInt32LE(body + 4);
      bits = data.readUInt16LE(body + 14);
    } else if (id === 'data') {
      if (bits !== 16 || channels < 1) throw new Error('Alleen 16-bits WAV wordt ondersteund.');
      const n = Math.floor(Math.min(size, data.length - body) / (2 * channels));
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let c = 0; c < channels; c++) sum += data.readInt16LE(body + (i * channels + c) * 2);
        samples[i] = sum / channels / 32768;
      }
      return { samples, rate };
    }
    at = body + size + (size % 2);
  }
  throw new Error('Het WAV-bestand bevat geen geluid.');
}

export function writeWav(samples: Float32Array, rate = RATE): Buffer {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0, 'latin1');
  out.writeUInt32LE(36 + samples.length * 2, 4);
  out.write('WAVEfmt ', 8, 'latin1');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'latin1');
  out.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return out;
}

/** Without the silence a voice service leaves before and after a line. */
export function trimSilence(samples: Float32Array, rate: number): Float32Array {
  const loud = (v: number) => Math.abs(v) > 0.012;
  const first = samples.findIndex(loud);
  if (first < 0) return samples;
  let last = samples.length - 1;
  while (!loud(samples[last])) last--;
  return samples.slice(Math.max(0, first - Math.round(rate * 0.03)), Math.min(samples.length, last + Math.round(rate * 0.1)));
}

/** Faster at the same pitch (WSOLA): short pieces laid closer together, each shifted a little to where the waves fit. */
export function speedUp(samples: Float32Array, rate: number, factor: number): Float32Array {
  const hop = Math.round(rate * 0.012);
  const size = hop * 2;
  if (factor <= 1.001 || samples.length < size * 4) return samples;
  const reach = Math.round(rate * 0.008);
  const length = Math.floor(samples.length / factor);
  const out = new Float32Array(length + size);
  let from = 0;
  for (let at = 0; at < length; at += hop) {
    const target = Math.round(at * factor);
    if (at) {
      // The piece that would have followed on by itself: the new one has to look like it.
      const next = from + hop;
      let best = -Infinity;
      for (let d = -reach; d <= reach; d += 2) {
        const p = target + d;
        if (p < 0 || p + size >= samples.length || next + size >= samples.length) continue;
        let sum = 0;
        let power = 1e-6;
        for (let i = 0; i < size; i += 3) {
          sum += samples[p + i] * samples[next + i];
          power += samples[p + i] ** 2;
        }
        const fit = sum / Math.sqrt(power);
        if (fit > best) {
          best = fit;
          from = p;
        }
      }
      if (best === -Infinity) from = Math.min(target, samples.length - 1);
    }
    for (let i = 0; i < size && from + i < samples.length; i++) {
      const w = at === 0 && i < hop ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * i) / hop);
      out[at + i] += samples[from + i] * w;
    }
  }
  return out.slice(0, length);
}

const TAU = Math.PI * 2;
/** Repeatable noise, so the same Short always sounds the same. */
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

/** [length in seconds, sample at time t]. Sweeps use the integral of the frequency, so they do not click. */
const SFX: Record<Exclude<SfSfx, 'none'>, [number, (t: number, i: number) => number]> = {
  pop: [0.12, (t) => Math.sin(TAU * (500 * t + 2500 * t * t)) * Math.exp(-t * 35)],
  whoosh: [0.4, (t, i) => noise(Math.floor(i / 5)) * Math.sin((Math.PI * t) / 0.4) ** 2 * 0.5],
  boing: [0.6, (t) => Math.sin(TAU * 190 * t + 7 * Math.sin(TAU * 11 * t)) * Math.exp(-t * 5)],
  splash: [0.7, (t, i) => noise(Math.floor(i / 3)) * Math.exp(-t * 6) * (0.6 + 0.4 * Math.sin(TAU * 17 * t))],
  thud: [0.35, (t, i) => (Math.sin(TAU * (110 * t - 90 * t * t)) + noise(i) * 0.15) * Math.exp(-t * 12)],
  bell: [1.4, (t) => (Math.sin(TAU * 440 * t) + 0.6 * Math.sin(TAU * 1213 * t) + 0.3 * Math.sin(TAU * 2207 * t)) * Math.exp(-t * 3) * 0.5],
  drum: [0.55, (t, i) => [0, 0.14, 0.28].reduce((s, d) => (t < d ? s : s + (Math.sin(TAU * 130 * (t - d)) + noise(i) * 0.3) * Math.exp(-(t - d) * 22)), 0) * 0.7],
  sting: [0.9, (t) => (Math.sin(TAU * 220 * t) + Math.sin(TAU * 311 * t) + Math.sin(TAU * 466 * t)) * Math.exp(-t * 3.5) * 0.4],
};

export interface MixScene {
  durationSec: number;
  /** WAV of the spoken line. */
  voice?: Buffer;
  sfx: SfSfx;
}

export interface Mix {
  wav: Buffer;
  durationSec: number;
  /** Longest stretch without speech, in seconds. The whole length when there is no voice. */
  longestSilenceSec: number;
  /** Loudness of the spoken parts, 0–1 (RMS). */
  voiceLevel: number;
}

/** tempo: the lines without silence around them and this much faster; empty = as spoken. music: a WAV from the Asset Library, looped quietly under the voice in place of the own rhythm. */
export function mixTrack(scenes: MixScene[], music?: Buffer, tempo?: number): Mix {
  const durationSec = scenes.reduce((n, s) => n + s.durationSec, 0);
  const total = Math.round(durationSec * RATE);
  const speech = new Float32Array(total);
  const out = new Float32Array(total);
  let at = 0;
  for (const s of scenes) {
    const from = Math.round(at * RATE);
    if (s.voice) {
      const { samples: spoken, rate } = readWav(s.voice);
      const samples = tempo ? speedUp(trimSilence(spoken, rate), rate, tempo) : spoken;
      const n = Math.floor((samples.length / rate) * RATE);
      for (let i = 0; i < n && from + i < total; i++) speech[from + i] += sampleAt(samples, (i * rate) / RATE);
    }
    if (s.sfx !== 'none') {
      const [len, f] = SFX[s.sfx];
      for (let i = 0; i < len * RATE && from + i < total; i++) out[from + i] += f(i / RATE, i) * 0.3;
    }
    at += s.durationSec;
  }
  const track = music ? readWav(music) : undefined;
  if (track?.samples.length) {
    let peak = 0.05;
    for (const s of track.samples) peak = Math.max(peak, Math.abs(s));
    const n = Math.floor((track.samples.length / track.rate) * RATE);
    for (let i = 0; i < total; i++) out[i] += (sampleAt(track.samples, ((i % n) * track.rate) / RATE) / peak) * 0.11 * Math.min(1, (total - i) / RATE);
  }
  // A quiet plucked bass, two notes a second.
  const notes = [98, 147, 117, 147, 87, 131, 110, 147];
  for (let i = 0; !track && i < total; i++) {
    const beat = Math.floor((i / RATE) * 2);
    const t = i / RATE - beat / 2;
    const f = notes[beat % notes.length];
    out[i] += (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2 * t)) * Math.exp(-t * 9) * 0.07;
  }
  const { longest, level } = speechStats(speech);
  for (let i = 0; i < total; i++) out[i] = Math.tanh(out[i] + speech[i]);
  return { wav: writeWav(out), durationSec, longestSilenceSec: longest, voiceLevel: level };
}

/** Between two samples, so a voice at another rate stays clean. */
function sampleAt(samples: Float32Array, at: number): number {
  const i = Math.floor(at);
  const a = samples[i] ?? 0;
  return a + ((samples[i + 1] ?? a) - a) * (at - i);
}

function speechStats(speech: Float32Array): { longest: number; level: number } {
  const win = Math.round(RATE * 0.05);
  let quiet = 0;
  let longest = 0;
  let sum = 0;
  let loud = 0;
  for (let i = 0; i < speech.length; i += win) {
    let e = 0;
    const end = Math.min(speech.length, i + win);
    for (let k = i; k < end; k++) e += speech[k] * speech[k];
    const rms = Math.sqrt(e / (end - i));
    if (rms < 0.008) longest = Math.max(longest, (quiet += end - i));
    else {
      quiet = 0;
      sum += rms;
      loud++;
    }
  }
  return { longest: Math.round((longest / RATE) * 100) / 100, level: loud ? sum / loud : 0 };
}
