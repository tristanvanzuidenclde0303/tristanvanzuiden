import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProviderCheck, VideoOperation } from '@sbos/types';
import { cuesForOutput, mapToOutput, outputSize, planOutputs, plannedDuration, renderArgs, thumbnailArgs, toSrt, validateEdits, type OverlayInput } from './ffmpegArgs';
import type { RenderOutput, VideoProvider, VideoRenderRequest, VideoRenderState } from './VideoProvider';

interface Running {
  state: VideoRenderState;
  child?: ChildProcess;
  cancelled?: boolean;
}

interface Probe {
  duration?: number;
  hasAudio: boolean;
  hasVideo: boolean;
  width?: number;
  height?: number;
}

const MAX_JOBS = 2;

/**
 * Renders on this computer with FFmpeg (VIDEO_PROVIDER=ffmpeg). Nothing leaves the computer.
 * Needs the ffmpeg and ffprobe programs (FFMPEG_PATH / FFPROBE_PATH). Arguments are passed as an array, never
 * through a shell. A job is only "completed" when every ffmpeg run exited with 0 and ffprobe can read each
 * output file; otherwise it fails with FFmpeg's own error.
 */
export class FfmpegVideoProvider implements VideoProvider {
  readonly id = 'ffmpeg';
  readonly demo = false;
  readonly external = false;
  readonly supports: readonly VideoOperation[] = ['trim', 'select_clips', 'separate_clips', 'subtitles', 'vertical', 'thumbnail', 'text_overlay'];
  private readonly jobs = new Map<string, Running>();
  private counter = 0;

  constructor(private readonly opts: { ffmpeg?: string; ffprobe?: string } = {}) {}

  private get ffmpeg() {
    return this.opts.ffmpeg || 'ffmpeg';
  }
  private get ffprobe() {
    return this.opts.ffprobe || 'ffprobe';
  }

  async check(): Promise<ProviderCheck> {
    const version = await run(this.ffmpeg, ['-hide_banner', '-version']).catch(() => undefined);
    const probe = await run(this.ffprobe, ['-hide_banner', '-version']).catch(() => undefined);
    if (!version || !probe) {
      return {
        state: 'not_configured',
        id: this.id,
        detail: `${!version ? 'FFmpeg' : 'ffprobe'} is niet gevonden. Installeer FFmpeg (macOS: brew install ffmpeg) of zet FFMPEG_PATH en FFPROBE_PATH.`,
      };
    }
    const filters = await run(this.ffmpeg, ['-hide_banner', '-filters']).catch(() => '');
    const missing = ['overlay', 'concat', 'scale', 'crop', 'trim'].filter((f) => !new RegExp(`\\s${f}\\s`).test(filters));
    const v = version.match(/ffmpeg version (\S+)/)?.[1] ?? 'onbekend';
    if (!/--enable-libx264/.test(version)) return { state: 'error', id: this.id, detail: `FFmpeg ${v} heeft geen libx264 (H.264). Installeer FFmpeg met libx264, bijvoorbeeld via brew install ffmpeg.` };
    if (missing.length) return { state: 'error', id: this.id, detail: `FFmpeg ${v} mist de filters: ${missing.join(', ')}.` };
    return { state: 'connected', id: this.id, detail: `FFmpeg ${v} op deze computer. Er gaat niets naar buiten.`, meta: { version: v } };
  }

  describeTransfer(): string {
    return 'Lokaal met FFmpeg. Er gaat niets naar buiten.';
  }

  async start(req: VideoRenderRequest): Promise<{ providerJobId: string }> {
    const active = [...this.jobs.values()].filter((j) => j.state.state === 'processing' || j.state.state === 'queued').length;
    if (active >= MAX_JOBS) throw new Error(`Er lopen al ${MAX_JOBS} renders. Wacht tot er een klaar is.`);
    if (!req.input) throw new Error('Deze job heeft geen video.');
    if (req.kind === 'generate') throw new Error('FFmpeg kan geen video genereren. Kies een AI-videoprovider.');
    const id = `ff_${++this.counter}_${req.jobId}`;
    const running: Running = { state: { state: 'queued', progress: 0 } };
    this.jobs.set(id, running);
    void this.execute(req, running).catch((err: unknown) => {
      if (running.cancelled) return;
      running.state = { state: 'failed', progress: running.state.progress, error: err instanceof Error ? err.message : String(err) };
    });
    return { providerJobId: id };
  }

  async poll(id: string): Promise<VideoRenderState> {
    const job = this.jobs.get(id);
    if (!job) return { state: 'failed', progress: 0, error: 'Render niet gevonden. Is de app herstart tijdens het renderen?' };
    return { ...job.state };
  }

  async cancel(id: string): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) return;
    job.cancelled = true;
    job.child?.kill('SIGTERM');
    job.state = { state: 'failed', progress: job.state.progress, error: 'Geannuleerd.' };
  }

  private async execute(req: VideoRenderRequest, running: Running): Promise<void> {
    const input = req.input!;
    running.state = { state: 'processing', progress: 0 };
    const source = await this.probe(input.path).catch(() => undefined);
    if (!source?.hasVideo) throw new Error(`FFmpeg kan "${input.asset.name}" niet lezen als video. Is het bestand beschadigd of geen video?`);
    const edits = req.spec.edits ?? { aspect: 'original' as const };
    const size = outputSize(edits.aspect, source);
    const scale = size.width && req.spec.designWidth ? size.width / req.spec.designWidth : 1;
    const name = base(input.asset.name);

    if (req.kind === 'thumbnail') {
      const out = join(req.workDir, 'thumbnail.jpg');
      const layers = (req.layers ?? []).filter((l) => l.kind === 'text' && l.onThumbnail).map((l): OverlayInput => ({ path: l.path, x: l.x, y: l.y }));
      await this.ffmpegRun(thumbnailArgs(input.path, out, req.spec.thumbnailAt ?? 0, edits.aspect, layers, scale, { x: edits.focusX, y: edits.focusY }), running);
      await this.verify(out, 'image');
      running.state = { state: 'completed', progress: 100, outputs: [{ name: `${name}-thumbnail.jpg`, mime: 'image/jpeg', role: 'thumbnail', path: out }] };
      return;
    }

    const problem = validateEdits(edits, source.duration ?? input.asset.durationSec);
    if (problem) throw new Error(problem);
    const plan = planOutputs(edits);
    const durations = plan.map((o) => plannedDuration(o, source.duration ?? input.asset.durationSec));
    const total = durations.every((d) => d !== undefined) ? durations.reduce<number>((a, b) => a + b!, 0) : undefined;
    const outputs: RenderOutput[] = [];
    let done = 0;
    const suffix = edits.aspect === 'original' ? 'bewerkt' : edits.aspect.replace(':', 'x');

    for (const [i, out] of plan.entries()) {
      const tag = out.clip ? `-clip${out.clip}` : '';
      const length = durations[i];
      const cues = edits.subtitles?.cues.length ? cuesForOutput(edits.subtitles.cues, out.ranges) : [];
      const overlays: OverlayInput[] = [];
      for (const l of req.layers ?? []) {
        if (l.timeBase === 'source') {
          for (const r of mapToOutput(l.start ?? 0, l.end ?? Number.MAX_SAFE_INTEGER, out.ranges)) overlays.push({ path: l.path, x: l.x, y: l.y, start: r.start, end: r.end });
        } else if (l.start === undefined || length === undefined || l.start < length) {
          overlays.push({ path: l.path, x: l.x, y: l.y, start: l.start, end: l.end });
        }
      }
      let softSubtitlesPath: string | undefined;
      if (cues.length && !edits.subtitles?.burnIn) {
        softSubtitlesPath = join(req.workDir, `subtitles${tag}.srt`);
        writeFileSync(softSubtitlesPath, toSrt(cues), { mode: 0o600 });
      }
      const file = join(req.workDir, `render${tag}.mp4`);
      await this.ffmpegRun(
        renderArgs({ input: input.path, output: file, ranges: out.ranges, aspect: edits.aspect, focus: { x: edits.focusX, y: edits.focusY }, hasAudio: source.hasAudio, overlays, overlayScale: scale, softSubtitlesPath }),
        running,
        total,
        done,
      );
      await this.verify(file, 'video');
      outputs.push({ name: `${name}${tag}-${suffix}.mp4`, mime: 'video/mp4', role: 'render', path: file });
      if (cues.length) {
        const srt = softSubtitlesPath ?? join(req.workDir, `subtitles${tag}.srt`);
        if (!softSubtitlesPath) writeFileSync(srt, toSrt(cues), { mode: 0o600 });
        outputs.push({ name: `${name}${tag}.srt`, mime: 'application/x-subrip', role: 'subtitles', path: srt });
      }
      done += length ?? 0;
      if (running.cancelled) return;
    }
    running.state = { state: 'completed', progress: 100, outputs };
  }

  /** Only a file ffprobe can read counts as a result. */
  private async verify(path: string, kind: 'video' | 'image'): Promise<void> {
    if (!existsSync(path) || statSync(path).size === 0) throw new Error('FFmpeg meldde geen fout, maar maakte geen bestand. Er is niets opgeslagen.');
    const p = await this.probe(path).catch(() => undefined);
    if (!p?.hasVideo || (kind === 'video' && !(p.duration && p.duration > 0))) throw new Error('Het gemaakte bestand is niet te lezen als video. Er is niets opgeslagen.');
  }

  private async probe(path: string): Promise<Probe> {
    const out = await run(this.ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height:stream_side_data=rotation:stream_tags=rotate', '-of', 'json', path]);
    const json = JSON.parse(out) as {
      format?: { duration?: string };
      streams?: { codec_type?: string; width?: number; height?: number; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[] }[];
    };
    const duration = Number(json.format?.duration);
    const video = json.streams?.find((s) => s.codec_type === 'video');
    const rotation = Math.abs(Number(video?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? video?.tags?.rotate ?? 0)) % 180;
    return {
      duration: Number.isFinite(duration) ? duration : undefined,
      hasAudio: !!json.streams?.some((s) => s.codec_type === 'audio'),
      hasVideo: !!video,
      width: rotation === 90 ? video?.height : video?.width,
      height: rotation === 90 ? video?.width : video?.height,
    };
  }

  private ffmpegRun(args: string[], running: Running, totalSec?: number, doneSec = 0): Promise<void> {
    return new Promise((resolve, reject) => {
      if (running.cancelled) return reject(new Error('Geannuleerd.'));
      const child = spawn(this.ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      running.child = child;
      let err = '';
      child.stdout.on('data', (chunk: Buffer) => {
        const us = [...chunk.toString().matchAll(/out_time_(?:us|ms)=(\d+)/g)].at(-1)?.[1];
        if (us && totalSec && !running.cancelled) running.state = { ...running.state, progress: Math.max(running.state.progress, Math.min(99, Math.round(((doneSec + Number(us) / 1e6) / totalSec) * 100))) };
      });
      child.stderr.on('data', (chunk: Buffer) => (err = (err + chunk.toString()).slice(-8000)));
      child.on('error', (e) => reject(new Error(`FFmpeg kon niet starten: ${e.message}`)));
      child.on('close', (code, signal) => {
        running.child = undefined;
        if (code === 0) resolve();
        else if (running.cancelled) reject(new Error('Geannuleerd.'));
        else reject(new Error(explain(err, code, signal)));
      });
    });
  }
}

/** FFmpeg's error in plain words where we recognise it, always with its own last line. */
export function explain(stderr: string, code: number | null, signal?: NodeJS.Signals | null): string {
  const last = lastLine(stderr);
  const known: [RegExp, string][] = [
    [/No space left on device/i, 'De schijf is vol.'],
    [/Invalid data found when processing input|moov atom not found/i, 'Het bronbestand is beschadigd of geen geldige video.'],
    [/No such filter: '?(\w+)/i, 'Deze FFmpeg mist een filter dat nodig is.'],
    [/Unknown encoder|Encoder .* not found/i, 'Deze FFmpeg mist een encoder (libx264).'],
    [/Permission denied/i, 'FFmpeg mag een bestand niet lezen of schrijven.'],
    [/Cannot allocate memory|Out of memory/i, 'Te weinig geheugen.'],
  ];
  const hit = known.find(([re]) => re.test(stderr))?.[1];
  const how = signal ? `FFmpeg werd gestopt (${signal}).` : `FFmpeg stopte met code ${code}.`;
  return [how, hit, `Melding van FFmpeg: ${last}`].filter(Boolean).join(' ');
}

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (c: Buffer) => (out += c.toString()));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} stopte met code ${code}`))));
  });
}

function base(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 80) || 'video';
}

function lastLine(text: string): string {
  const lines = text.trim().split('\n').filter((l) => l.trim() && !/^\s*(frame|size|Press|Stream mapping)/.test(l));
  return lines.at(-1)?.slice(0, 300) ?? 'onbekende fout';
}
