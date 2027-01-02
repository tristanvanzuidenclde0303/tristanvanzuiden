import type { Fable } from './fable';

/**
 * Our own music and sounds, worked out by the computer: no samples and no music of others. A soft piano and strings
 * over a slow heartbeat; `lift` is the moment the story turns and the music opens up.
 */
const RATE = 48000;
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
const SAD = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]];
const GLAD = [[53, 57, 60, 65], [55, 59, 62, 67], [57, 60, 64, 69], [48, 55, 64, 72]];

export async function sound(f: Fable, beat = f.fun ? 0.5 : 0.75): Promise<AudioBuffer> {
  const a = new OfflineAudioContext(2, Math.ceil(f.dur * RATE), RATE);
  const out = new DynamicsCompressorNode(a, { threshold: -14, ratio: 4, attack: 0.004, release: 0.2 });
  out.connect(a.destination);
  // A room: noise that dies away.
  const hall = a.createBuffer(2, RATE * 2.6, RATE);
  let seed = 7;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  for (const ch of [0, 1]) hall.getChannelData(ch).forEach((_, i, d) => { d[i] = noise() * (1 - i / d.length) ** 3.2; });
  const room = new ConvolverNode(a, { buffer: hall });
  const wet = new GainNode(a, { gain: 0.35 });
  room.connect(wet).connect(out);
  const hiss = a.createBuffer(1, RATE * 2, RATE);
  hiss.getChannelData(0).forEach((_, i, d) => { d[i] = noise(); });

  const tone = (at: number, n: number, long: number, loud: number, type: OscillatorType = 'sine', attack = 0.006, cut = 6000, bend = 0) => {
    if (at >= f.dur) return;
    const g = new GainNode(a, { gain: 0 });
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, at + long);
    const lp = new BiquadFilterNode(a, { type: 'lowpass', frequency: cut });
    const o = new OscillatorNode(a, { type, frequency: hz(n) });
    if (bend) o.frequency.exponentialRampToValueAtTime(hz(n + bend), at + long * 0.8);
    o.connect(lp).connect(g);
    g.connect(out);
    g.connect(room);
    o.start(at);
    o.stop(at + long + 0.05);
  };
  const air = (at: number, long: number, from: number, to: number, loud: number, q = 1.2) => {
    if (at < 0) at = 0;
    const s = new AudioBufferSourceNode(a, { buffer: hiss, loop: true });
    const bp = new BiquadFilterNode(a, { type: 'bandpass', frequency: from, Q: q });
    bp.frequency.exponentialRampToValueAtTime(to, at + long);
    bp.frequency.setValueAtTime(from, at);
    bp.frequency.exponentialRampToValueAtTime(to, at + long);
    const g = new GainNode(a, { gain: 0 });
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + long * 0.55);
    g.gain.linearRampToValueAtTime(0, at + long);
    s.connect(bp).connect(g);
    g.connect(out);
    g.connect(room);
    s.start(at);
    s.stop(at + long);
  };
  const piano = (at: number, n: number, loud: number) => { tone(at, n, 2.6, loud, 'triangle', 0.004, 2600); tone(at, n + 12, 1.4, loud * 0.28, 'sine'); tone(at, n + 0.06, 2.2, loud * 0.4, 'sine'); };
  const strings = (at: number, long: number, n: number, loud: number, cut: number) => { for (const d of [-0.08, 0.07]) tone(at, n + d, long * 1.35, loud, 'sawtooth', long * 0.4, cut); };
  const kick = (at: number, loud: number) => { tone(at, 43, 0.32, loud, 'sine', 0.003, 900, -19); };

  const lift = f.lift ?? f.dur;
  const bar = beat * 4;
  // The bars count back from the turn, so the new chord falls exactly on it.
  const first = lift - Math.ceil(lift / bar) * bar;
  // The playful tune: short wooden notes over a walking bass; after the turn everything joins in.
  const FUN = [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [55, 59, 62, 65]];
  if (f.fun) for (let i = 0; first + i * bar < f.dur; i++) {
    const at = first + i * bar;
    const after = at >= lift - 0.01;
    const hush = !after && at + bar > lift - 0.01;
    const n = FUN[(after ? Math.round((at - lift) / bar) : i + 8) % 4];
    for (let b = 0; b < 8; b++) {
      const u = at + (b * beat) / 2;
      if (u < 0 || (hush && b > 1)) continue;
      const wood = (note: number, loud: number) => { tone(u, note, 0.34, loud, 'sine', 0.002, 5200); tone(u, note + 24, 0.09, loud * 0.35, 'sine', 0.001); };
      if ([0, 2, 3, 5, 6].includes(b)) wood(n[[0, 0, 2, 1, 0, 3, 2, 0][b]] + 12, after ? 0.15 : 0.1);
      if (after) wood(n[(b * 3) % 4] + 24, 0.05);
      if (b === 0 || b === 3 || b === 6) tone(u, n[0] - 24 + (b === 6 ? 7 : 0), 0.3, after ? 0.3 : 0.2, 'triangle', 0.004, 700);
      if (b % 4 === 0) kick(u, after ? 0.5 : 0.26);
      if (after && b % 4 === 2) air(u, 0.12, 2200, 1600, 0.2, 0.7);
      air(u + (b % 2 ? 0.02 : 0), 0.035, 9000, 8000, b % 2 ? 0.05 : 0.025, 0.9);
    }
  }
  else for (let i = 0; first + i * bar < f.dur; i++) {
    const at = first + i * bar;
    const after = at >= lift - 0.01;
    const chord = (after ? GLAD : SAD)[(after ? Math.round((at - lift) / bar) : i) % 4];
    const near = Math.min(1, 0.45 + (Math.max(0, at) / lift) * 0.55);
    // Just before the turn the music holds its breath.
    const hush = !after && at + bar > lift - 0.01;
    for (const n of chord) if (at + bar > 0.05) strings(Math.max(0, at), bar, n, (after ? 0.034 : 0.022 * near) * (hush ? 0.6 : 1), after ? 2400 : 700 + 700 * near);
    strings(Math.max(0, at), bar, chord[0] - 12, after ? 0.05 : 0.035, 420);
    for (let b = 0; b < 8; b++) {
      const u = at + (b * beat) / 2;
      if (u < 0 || (hush && b > 2)) continue;
      const n = chord[[0, 2, 1, 2, 0, 2, 1, 2][b] % chord.length] + 12;
      if (after || b % 2 === 0) piano(u, n + (after && b % 4 === 3 ? 12 : 0), after ? 0.13 : 0.12 * near);
      if (after && b % 2 === 0) kick(u, 0.42);
      if (after && b % 4 === 2) air(u, 0.16, 1900, 1500, 0.16, 0.7);
      if (after) air(u + beat / 4, 0.05, 8000, 8000, 0.05, 0.8);
      if (!after && b % 4 === 0 && at > 0) { kick(u, 0.34 * near); kick(u + 0.2, 0.2 * near); }
    }
  }
  for (const [at, name, loud = 1] of f.cues) {
    if (name === 'tick') { tone(at, 98, 0.05, 0.2 * loud, 'square', 0.001, 5200); tone(at + 0.004, 86, 0.06, 0.13 * loud, 'triangle', 0.001); }
    if (name === 'whoosh') air(at - 0.16, 0.42, 380, 2600, 0.42 * loud);
    if (name === 'hit') { tone(at, 38, 1.4, 0.75 * loud, 'sine', 0.003, 700, -10); air(at, 0.3, 500, 120, 0.5 * loud, 0.6); }
    if (name === 'thud') { tone(at, 40, 0.4, 0.8 * loud, 'sine', 0.002, 600, -14); air(at, 0.14, 700, 200, 0.6 * loud, 0.6); }
    if (name === 'no') { tone(at, 52, 0.3, 0.22 * loud, 'sawtooth', 0.01, 700); tone(at + 0.16, 47, 0.5, 0.22 * loud, 'sawtooth', 0.01, 600); }
    if (name === 'pop') tone(at, 72, 0.14, 0.28 * loud, 'sine', 0.002, 5000, 9);
    if (name === 'step') air(at, 0.07, 500, 220, 0.3 * loud, 0.8);
    if (name === 'crack') { air(at, 0.09, 3800, 1500, 0.6 * loud, 0.5); tone(at, 60, 0.08, 0.3 * loud, 'square', 0.001, 2400); }
    if (name === 'warm') [72, 76, 79].forEach((n, i) => tone(at + i * 0.12, n, 1.6, 0.09 * loud, 'sine', 0.02));
    if (name === 'give') { [77, 81, 84, 89, 93].forEach((n, i) => tone(at + i * 0.055, n, 1.8, 0.12 * loud, 'sine', 0.003)); tone(at, 41, 1.6, 0.5 * loud, 'sine', 0.004, 500, -5); air(at, 0.8, 3000, 9000, 0.16 * loud, 0.7); }
    if (name === 'rise') air(at, 2, 300, 5200, 0.3 * loud, 0.9);
    if (name === 'end') [65, 72, 77, 81].forEach((n, i) => tone(at + i * 0.09, n, 2.6, 0.13 * loud, 'triangle', 0.004, 3000));
  }
  return a.startRendering();
}
/** The sound as a file, evenly loud, with a short fade at the end. */
export function wav(b: AudioBuffer): Blob {
  const n = b.length;
  const ch = [b.getChannelData(0), b.getChannelData(1)];
  let top = 0;
  for (const c of ch) for (const v of c) top = Math.max(top, Math.abs(v));
  const v = new DataView(new ArrayBuffer(44 + n * 4));
  const word = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  word(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (const c of [0, 1]) v.setInt16(44 + i * 4 + c * 2, (ch[c][i] / (top || 1)) * 30000 * Math.min(1, (n - i) / (b.sampleRate * 0.25)), true);
  return new Blob([v], { type: 'audio/wav' });
}
