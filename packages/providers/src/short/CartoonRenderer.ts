import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { SF_FPS, SF_HEIGHT, SF_WIDTH } from '@sbos/types';
import { explain } from '../video/FfmpegVideoProvider';

export interface CartoonLayer {
  path: string;
  x: number;
  y: number;
  start: number;
  end: number;
}

export interface CartoonInput {
  /** JPEG pictures after each other, SF_FPS a second. */
  frames: string;
  audio: string;
  layers: CartoonLayer[];
  durationSec: number;
  output: string;
}

export interface CartoonProbe {
  width?: number;
  height?: number;
  durationSec?: number;
  hasAudio: boolean;
  hasVideo: boolean;
}

export interface CartoonEngine {
  available(): Promise<boolean>;
  render(input: CartoonInput): Promise<void>;
  poster(video: string, output: string, atSec: number): Promise<void>;
  probe(path: string): Promise<CartoonProbe>;
  /** Any sound file → a mono WAV of at most 90 seconds. */
  toWav?(input: string, output: string): Promise<void>;
}

const n = (v: number) => v.toFixed(3);

/** Pictures + subtitles + sound → one 1080×1920 MP4 at 30 pictures a second. */
export function cartoonArgs({ frames, audio, layers, durationSec, output }: CartoonInput): string[] {
  const args = ['-hide_banner', '-nostdin', '-y', '-f', 'mjpeg', '-framerate', String(SF_FPS), '-i', frames, '-i', audio];
  for (const l of layers) args.push('-i', l.path);
  const parts = [`[0:v]scale=${SF_WIDTH}:${SF_HEIGHT},setsar=1,fps=30[v0]`];
  layers.forEach((l, i) => {
    parts.push(`[v${i}][${i + 2}:v]overlay=x=W*${n(l.x)}-w/2:y=H*${n(l.y)}-h/2:eof_action=repeat:enable=gte(t\\,${n(l.start)})*lt(t\\,${n(l.end)})[v${i + 1}]`);
  });
  parts.push(`[v${layers.length}]format=yuv420p[vout]`, '[1:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[aout]');
  args.push('-filter_complex', parts.join(';'), '-map', '[vout]', '-map', '[aout]', '-t', n(durationSec));
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-map_metadata', '-1', output);
  return args;
}

/** Runs FFmpeg on this computer. Arguments go in as a list, never through a shell. */
export class CartoonRenderer implements CartoonEngine {
  constructor(private readonly opts: { ffmpeg?: string; ffprobe?: string } = {}) {}

  private get ffmpeg() {
    return this.opts.ffmpeg || 'ffmpeg';
  }

  async available(): Promise<boolean> {
    const [a, b] = await Promise.all([this.ffmpeg, this.opts.ffprobe || 'ffprobe'].map((c) => run(c, ['-version']).then((o) => o, () => '')));
    return /--enable-libx264/.test(a) && !!b;
  }

  async render(input: CartoonInput): Promise<void> {
    await run(this.ffmpeg, cartoonArgs(input));
    if (!existsSync(input.output) || statSync(input.output).size === 0) throw new Error('FFmpeg maakte geen bestand.');
  }

  async poster(video: string, output: string, atSec: number): Promise<void> {
    await run(this.ffmpeg, ['-hide_banner', '-nostdin', '-y', '-ss', n(atSec), '-i', video, '-frames:v', '1', '-q:v', '3', output]);
  }

  async toWav(input: string, output: string): Promise<void> {
    await run(this.ffmpeg, ['-hide_banner', '-nostdin', '-y', '-i', input, '-t', '90', '-vn', '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', '-map_metadata', '-1', '-bitexact', output]);
  }

  async probe(path: string): Promise<CartoonProbe> {
    const json = JSON.parse(await run(this.opts.ffprobe || 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', path])) as {
      format?: { duration?: string };
      streams?: { codec_type?: string; width?: number; height?: number }[];
    };
    const video = json.streams?.find((s) => s.codec_type === 'video');
    return { width: video?.width, height: video?.height, durationSec: Number(json.format?.duration) || undefined, hasVideo: !!video, hasAudio: !!json.streams?.some((s) => s.codec_type === 'audio') };
  }
}

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 10 * 60_000 });
    let out = '';
    let err = '';
    child.stdout.on('data', (c: Buffer) => (out += c.toString()));
    child.stderr.on('data', (c: Buffer) => (err = (err + c.toString()).slice(-8000)));
    child.on('error', (e) => reject(new Error(`${cmd} kon niet starten: ${e.message}`)));
    child.on('close', (code, signal) => (code === 0 ? resolve(out) : reject(new Error(explain(err, code, signal)))));
  });
}
