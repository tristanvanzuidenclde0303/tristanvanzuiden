import type { RenderLayer, SubtitleCue, TextOverlay, TextPosition, VideoAspect, VideoAsset, VideoEditSpec } from '@sbos/types';

/**
 * Text layers and burned-in subtitle lines are drawn here, in the browser, as transparent PNGs. FFmpeg only lays
 * them over the video (the overlay filter), so rendering works with any FFmpeg build, also one without drawtext or
 * libass. Images are drawn at designWidth pixels wide and scaled by FFmpeg to the real output width.
 */

export const FONT = '"Helvetica Neue", Helvetica, Arial, system-ui, sans-serif';
const SIZE_FACTOR = { s: 0.045, m: 0.065, l: 0.09 } as const;
const COLORS = { white: '#ffffff', yellow: '#ffd60a' } as const;

export function designWidthFor(aspect: VideoAspect, asset?: Pick<VideoAsset, 'width' | 'height'>): number {
  if (aspect === '9:16' || aspect === '1:1') return 1080;
  if (aspect === '16:9') return 1920;
  return Math.min(4096, Math.max(320, Math.round(asset?.width ?? 1920)));
}

/** Width / height of the finished frame, for the preview. */
export function frameRatio(aspect: VideoAspect, asset?: Pick<VideoAsset, 'width' | 'height'>): number {
  if (aspect === '9:16') return 9 / 16;
  if (aspect === '1:1') return 1;
  if (aspect === '16:9') return 16 / 9;
  return asset?.width && asset.height ? asset.width / asset.height : 16 / 9;
}

const portrait = (aspect: VideoAspect, asset?: Pick<VideoAsset, 'width' | 'height'>) => frameRatio(aspect, asset) < 1;

export function positionY(position: TextPosition, aspect: VideoAspect, asset?: Pick<VideoAsset, 'width' | 'height'>): number {
  if (position === 'top') return portrait(aspect, asset) ? 0.14 : 0.12;
  if (position === 'middle') return 0.5;
  return portrait(aspect, asset) ? 0.78 : 0.84;
}

/** Subtitles sit above the bottom; on vertical video above the buttons of Reels, Shorts and TikTok. */
export function subtitleY(aspect: VideoAspect, asset?: Pick<VideoAsset, 'width' | 'height'>): number {
  return portrait(aspect, asset) ? 0.72 : 0.87;
}

export interface DrawStyle {
  fontPx: number;
  color: string;
  style: 'outline' | 'box';
  maxWidth: number;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(test).width > maxWidth) {
        out.push(line);
        line = word;
      } else line = test;
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

/** One transparent PNG with the text, cropped to its size. */
export async function drawText(text: string, s: DrawStyle): Promise<Blob> {
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('Deze browser kan geen tekstlagen tekenen (canvas ontbreekt).');
  const font = `700 ${Math.round(s.fontPx)}px ${FONT}`;
  measure.font = font;
  const lines = wrapLines(measure, text, s.maxWidth);
  const lineH = s.fontPx * 1.22;
  const pad = s.style === 'box' ? s.fontPx * 0.45 : s.fontPx * 0.2;
  const width = Math.ceil(Math.max(...lines.map((l) => measure.measureText(l).width)) + pad * 2);
  const height = Math.ceil(lines.length * lineH + pad * 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (s.style === 'box') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    const r = s.fontPx * 0.25;
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, canvas.height, r);
    ctx.fill();
  }
  lines.forEach((l, i) => {
    const y = pad + lineH * (i + 0.5);
    if (s.style === 'outline') {
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, s.fontPx * 0.16);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
      ctx.strokeText(l, canvas.width / 2, y);
    }
    ctx.fillStyle = s.color;
    ctx.fillText(l, canvas.width / 2, y);
  });
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Tekenen van een tekstlaag mislukte.'))), 'image/png'));
}

export function overlayStyle(o: TextOverlay, designWidth: number): DrawStyle {
  return { fontPx: designWidth * SIZE_FACTOR[o.size], color: COLORS[o.color], style: o.style, maxWidth: designWidth * 0.86 };
}

export function subtitleStyle(designWidth: number, aspect: VideoAspect, asset?: Pick<VideoAsset, 'width' | 'height'>): DrawStyle {
  return { fontPx: designWidth * (portrait(aspect, asset) ? 0.052 : 0.036), color: '#ffffff', style: 'outline', maxWidth: designWidth * 0.86 };
}

export type Upload = (png: Blob) => Promise<{ sha256: string }>;

/**
 * Draws and uploads every layer a render needs. Same text = same image, uploaded once.
 * For a thumbnail only the text layers marked for the thumbnail are drawn.
 */
export async function buildLayers(
  kind: 'edit' | 'thumbnail',
  edits: VideoEditSpec,
  asset: Pick<VideoAsset, 'width' | 'height'> | undefined,
  upload: Upload,
  onProgress?: (done: number, total: number) => void,
): Promise<{ layers: RenderLayer[]; designWidth: number }> {
  const designWidth = designWidthFor(edits.aspect, asset);
  const texts = (edits.overlays ?? []).filter((o) => o.text.trim() && (kind === 'edit' || o.onThumbnail));
  const cues: SubtitleCue[] = kind === 'edit' && edits.subtitles?.burnIn ? edits.subtitles.cues : [];
  const total = texts.length + new Set(cues.map((c) => c.text)).size;
  const cache = new Map<string, string>();
  let done = 0;
  const shaFor = async (key: string, draw: () => Promise<Blob>) => {
    const hit = cache.get(key);
    if (hit) return hit;
    const { sha256 } = await upload(await draw());
    cache.set(key, sha256);
    onProgress?.(++done, total);
    return sha256;
  };
  const layers: RenderLayer[] = [];
  for (const o of texts) {
    const style = overlayStyle(o, designWidth);
    const sha256 = await shaFor(`t:${o.size}:${o.style}:${o.color}:${o.text}`, () => drawText(o.text, style));
    layers.push({ sha256, kind: 'text', x: 0.5, y: positionY(o.position, edits.aspect, asset), timeBase: 'output', start: o.start, end: o.end, onThumbnail: o.onThumbnail });
  }
  const subStyle = subtitleStyle(designWidth, edits.aspect, asset);
  for (const c of cues) {
    const sha256 = await shaFor(`s:${c.text}`, () => drawText(c.text, subStyle));
    layers.push({ sha256, kind: 'subtitle', x: 0.5, y: subtitleY(edits.aspect, asset), timeBase: 'source', start: c.start, end: c.end });
  }
  return { layers, designWidth };
}
