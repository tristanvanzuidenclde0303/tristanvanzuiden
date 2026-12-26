import type { SubtitleCue, TimeRange, VideoAspect, VideoEditSpec } from '@sbos/types';

const SIZE: Record<Exclude<VideoAspect, 'original'>, [number, number]> = {
  '9:16': [1080, 1920],
  '1:1': [1080, 1080],
  '16:9': [1920, 1080],
};

const t = (s: number) => s.toFixed(3);

/** Fill the frame, then crop to the target size: centred, or at the focus point you chose (0–1 per axis). */
export function aspectFilter(aspect: VideoAspect, focusX = 0.5, focusY = 0.5): string | undefined {
  if (aspect === 'original') return undefined;
  const [w, h] = SIZE[aspect];
  const clamp = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0.5));
  const fx = clamp(focusX);
  const fy = clamp(focusY);
  if (fx === 0.5 && fy === 0.5) return `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
  return `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}:(iw-${w})*${num(fx)}:(ih-${h})*${num(fy)},setsar=1`;
}

/** Width and height of the finished video. */
export function outputSize(aspect: VideoAspect, source?: { width?: number; height?: number }): { width?: number; height?: number } {
  if (aspect !== 'original') return { width: SIZE[aspect][0], height: SIZE[aspect][1] };
  return { width: source?.width, height: source?.height };
}

/** One file the render makes: the source ranges it uses, after each other. No ranges = the whole video. */
export interface PlannedOutput {
  ranges: TimeRange[];
  /** 1-based clip number when clips are rendered separately. */
  clip?: number;
}

export function planOutputs(edits: VideoEditSpec | undefined): PlannedOutput[] {
  if (edits?.clips?.length) {
    if (edits.clipMode === 'separate') return edits.clips.map((c, i) => ({ ranges: [c], clip: i + 1 }));
    return [{ ranges: edits.clips }];
  }
  if (edits?.trim) return [{ ranges: [edits.trim] }];
  return [{ ranges: [] }];
}

export function plannedDuration(out: PlannedOutput, sourceDuration?: number): number | undefined {
  return out.ranges.length ? out.ranges.reduce((sum, r) => sum + (r.end - r.start), 0) : sourceDuration;
}

/** Seconds of output over all files, for progress. */
export function outputDuration(edits: VideoEditSpec | undefined, sourceDuration?: number): number | undefined {
  const parts = planOutputs(edits).map((o) => plannedDuration(o, sourceDuration));
  return parts.some((p) => p === undefined) ? undefined : parts.reduce<number>((a, b) => a + b!, 0);
}

/**
 * Where a moment of the source video ends up in an output: the parts of [start, end] that fall in the output's
 * ranges, shifted onto the output's own timeline. Empty when it is not in this output.
 */
export function mapToOutput(start: number, end: number, ranges: TimeRange[]): TimeRange[] {
  if (!ranges.length) return end > start ? [{ start, end }] : [];
  const out: TimeRange[] = [];
  let offset = 0;
  for (const r of ranges) {
    const s = Math.max(start, r.start);
    const e = Math.min(end, r.end);
    if (e > s) out.push({ start: offset + s - r.start, end: offset + e - r.start });
    offset += r.end - r.start;
  }
  return out;
}

/** Subtitle cues moved onto an output's timeline (a cue split by a cut becomes two). */
export function cuesForOutput(cues: SubtitleCue[], ranges: TimeRange[]): SubtitleCue[] {
  return cues.flatMap((c) => mapToOutput(c.start, c.end, ranges).map((r) => ({ ...r, text: c.text })));
}

export function validateEdits(edits: VideoEditSpec, sourceDuration?: number): string | undefined {
  const ranges: TimeRange[] = [...(edits.trim ? [edits.trim] : []), ...(edits.clips ?? [])];
  for (const r of ranges) {
    if (!(r.start >= 0) || !(r.end > r.start)) return `Ongeldig stuk: ${r.start}–${r.end} s. Het einde moet na het begin liggen.`;
    if (r.end - r.start < 0.2) return `Het stuk ${t(r.start)}–${t(r.end)} s is te kort (minimaal 0,2 s).`;
    if (sourceDuration && r.end > sourceDuration + 0.05) return `Het stuk ${t(r.start)}–${t(r.end)} s valt buiten de video (${t(sourceDuration)} s).`;
  }
  if (edits.clips && edits.clips.length > 20) return 'Maximaal 20 clips per render.';
  for (const o of edits.overlays ?? []) {
    if (!o.text.trim()) return 'Een tekstlaag is leeg. Vul tekst in of haal de laag weg.';
    if (o.text.length > 200) return 'Een tekstlaag mag maximaal 200 tekens hebben.';
    if (o.start !== undefined && o.end !== undefined && !(o.end > o.start)) return `Tekstlaag "${o.text.slice(0, 30)}": het einde moet na het begin liggen.`;
  }
  if ((edits.overlays?.length ?? 0) > 20) return 'Maximaal 20 tekstlagen.';
  for (const f of [edits.focusX, edits.focusY]) if (f !== undefined && !(f >= 0 && f <= 1)) return 'Het kader moet binnen het beeld liggen (0 tot 1).';
  return undefined;
}

/** SRT text for cues that are already on the output's timeline. */
export function toSrt(cues: SubtitleCue[]): string {
  const stamp = (s: number) => {
    const ms = Math.max(0, Math.round(s * 1000));
    const hh = String(Math.floor(ms / 3_600_000)).padStart(2, '0');
    const mm = String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, '0');
    const ss = String(Math.floor((ms % 60_000) / 1000)).padStart(2, '0');
    return `${hh}:${mm}:${ss},${String(ms % 1000).padStart(3, '0')}`;
  };
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text.replace(/\r/g, '')}\n`).join('\n');
}

/** An image laid over the video: centre at (x, y) as fractions of the frame, shown between start and end (output seconds). */
export interface OverlayInput {
  path: string;
  x: number;
  y: number;
  start?: number;
  end?: number;
}

export interface RenderArgsInput {
  input: string;
  output: string;
  /** Source ranges, after each other. Empty = the whole video. */
  ranges: TimeRange[];
  aspect: VideoAspect;
  /** Crop focus for the aspect ratio (0–1); centre when left out. */
  focus?: { x?: number; y?: number };
  hasAudio: boolean;
  overlays?: OverlayInput[];
  /** Overlay images are drawn this many times too small or large for the output (output width / design width). */
  overlayScale?: number;
  /** SRT file for a separate subtitle track. */
  softSubtitlesPath?: string;
}

const ENCODE = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
const num = (n: number) => String(Math.round(n * 10000) / 10000);

function overlayChain(from: string, overlays: OverlayInput[], firstInput: number, scale: number, parts: string[]): string {
  let prev = from;
  overlays.forEach((o, i) => {
    const k = firstInput + i;
    parts.push(`[${k}:v]format=rgba,scale=iw*${num(scale)}:ih*${num(scale)}[o${i}]`);
    const x = `max(0\\,min(W-w\\,W*${num(o.x)}-w/2))`;
    const y = `max(0\\,min(H-h\\,H*${num(o.y)}-h/2))`;
    const enable = o.start !== undefined || o.end !== undefined ? `:enable=between(t\\,${t(o.start ?? 0)}\\,${t(o.end ?? 1e6)})` : '';
    parts.push(`[${prev}][o${i}]overlay=x=${x}:y=${y}:eof_action=repeat${enable}[l${i}]`);
    prev = `l${i}`;
  });
  return prev;
}

/**
 * Arguments for one ffmpeg run: the ranges after each other, the aspect ratio, image layers and a separate subtitle
 * track. Only filters that every FFmpeg build has (trim, concat, scale, crop, overlay): no drawtext or libass needed.
 */
export function renderArgs({ input, output, ranges, aspect, focus, hasAudio, overlays = [], overlayScale = 1, softSubtitlesPath }: RenderArgsInput): string[] {
  const args = ['-hide_banner', '-nostdin', '-y', '-progress', 'pipe:1', '-nostats'];
  const single = ranges.length === 1 ? ranges[0] : undefined;
  if (single) args.push('-ss', t(single.start), '-to', t(single.end));
  args.push('-i', input);
  // A single image: overlay repeats its one frame (eof_action=repeat) until the video ends.
  for (const o of overlays) args.push('-i', o.path);
  const subsInput = softSubtitlesPath ? 1 + overlays.length : undefined;
  if (softSubtitlesPath) args.push('-i', softSubtitlesPath);

  const parts: string[] = [];
  let video = '0:v';
  let audio: string | undefined = hasAudio ? '0:a:0?' : undefined;
  if (ranges.length > 1) {
    ranges.forEach((c, i) => {
      parts.push(`[0:v]trim=start=${t(c.start)}:end=${t(c.end)},setpts=PTS-STARTPTS[v${i}]`);
      if (hasAudio) parts.push(`[0:a]atrim=start=${t(c.start)}:end=${t(c.end)},asetpts=PTS-STARTPTS[a${i}]`);
    });
    const inputs = ranges.map((_, i) => (hasAudio ? `[v${i}][a${i}]` : `[v${i}]`)).join('');
    parts.push(`${inputs}concat=n=${ranges.length}:v=1:a=${hasAudio ? 1 : 0}${hasAudio ? '[vc][ac]' : '[vc]'}`);
    video = 'vc';
    audio = hasAudio ? '[ac]' : undefined;
  }
  const aspectF = aspectFilter(aspect, focus?.x, focus?.y);
  if (aspectF) {
    parts.push(`[${video}]${aspectF}[va]`);
    video = 'va';
  }
  video = overlayChain(video, overlays, 1, overlayScale, parts);
  parts.push(`[${video}]format=yuv420p[vout]`);
  args.push('-filter_complex', parts.join(';'), '-map', '[vout]');
  if (audio) args.push('-map', audio);
  if (subsInput !== undefined) args.push('-map', `${subsInput}:0`, '-c:s', 'mov_text', '-metadata:s:s:0', 'language=nld');
  args.push(...ENCODE);
  if (audio) args.push('-c:a', 'aac', '-b:a', '160k');
  args.push(output);
  return args;
}

/** One frame as JPEG, with the aspect ratio and any thumbnail text layers. */
export function thumbnailArgs(input: string, output: string, at: number, aspect: VideoAspect, overlays: OverlayInput[] = [], overlayScale = 1, focus?: { x?: number; y?: number }): string[] {
  const args = ['-hide_banner', '-nostdin', '-y', '-ss', t(Math.max(0, at)), '-i', input];
  for (const o of overlays) args.push('-i', o.path);
  const parts: string[] = [];
  let video = '0:v';
  const aspectF = aspectFilter(aspect, focus?.x, focus?.y);
  if (aspectF) {
    parts.push(`[${video}]${aspectF}[va]`);
    video = 'va';
  }
  video = overlayChain(video, overlays.map((o) => ({ ...o, start: undefined, end: undefined })), 1, overlayScale, parts);
  parts.push(`[${video}]null[vout]`);
  args.push('-filter_complex', parts.join(';'), '-map', '[vout]', '-frames:v', '1', '-q:v', '2', output);
  return args;
}
