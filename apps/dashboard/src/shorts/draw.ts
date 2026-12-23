import { SF_FPS, SF_HEIGHT, SF_WIDTH, type SfLayer, type SfPicture, type SfRun, type SfShort } from '@sbos/types';
import { api } from '../api';
import { drawText, FONT } from '../video/layers';
import { drawCaption, drawScene } from './cartoon';
import { loadStage, theStage } from './stage';

const CLIENT_KEY = 'sbos.shortsClient';
/** This tab, also after a reload, so it can pick up its own work. */
function clientId(): string {
  try {
    const have = sessionStorage.getItem(CLIENT_KEY);
    if (have) return have;
    const id = crypto.randomUUID();
    sessionStorage.setItem(CLIENT_KEY, id);
    return id;
  } catch {
    return 'dit-venster';
  }
}

/**
 * toDataURL and not toBlob: browsers encode a toBlob picture only when the page is idle, which made a Short take
 * a minute instead of ten seconds.
 */
function jpeg(canvas: HTMLCanvasElement): Uint8Array<ArrayBuffer> {
  const url = canvas.toDataURL('image/jpeg', 0.88);
  return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (ch) => ch.charCodeAt(0));
}

/** Lets the page breathe between pictures; unlike a timer this is not slowed down in a tab you are not looking at. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(0);
  });

const pictures = new Map<string, Promise<ImageBitmap>>();
/** The background of a scene, loaded once. */
export function loadPicture(p: SfPicture | undefined): Promise<ImageBitmap | undefined> {
  if (!p) return Promise.resolve(undefined);
  let have = pictures.get(p.sha256);
  if (!have) {
    have = api.assetBlob(p.assetId).then((b) => createImageBitmap(b));
    pictures.set(p.sha256, have);
    have.catch(() => pictures.delete(p.sha256));
  }
  return have;
}

export const CAPTION_Y = 0.755;
const CAPTION_PX = 88;
const CAPTION_WIDTH = 900;

/** Dutch has words such as "achthonderdzevenennegentig": one word that is too wide gets smaller letters, never cut off. */
export function captionPx(widestWord: number): number {
  return widestWord <= CAPTION_WIDTH ? CAPTION_PX : Math.floor((CAPTION_PX * CAPTION_WIDTH) / widestWord);
}

/** Draws every picture and subtitle of one Short here in the browser and hands them to FFmpeg on this computer. */
export async function drawShort(run: SfRun, short: SfShort, onProgress: (pct: number) => void, signal: AbortSignal): Promise<void> {
  const client = clientId();
  const s = await api.sfClaim(run.id, short.id, client);
  await document.fonts?.load('800 100px "Sora Variable"').catch(() => undefined);
  const canvas = document.createElement('canvas');
  canvas.width = SF_WIDTH;
  canvas.height = SF_HEIGHT;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Deze browser kan niet tekenen (canvas ontbreekt).');
  const deep = s.look === 'depth';
  if (deep) await loadStage(s.scenes);
  const counts = s.scenes.map((x) => Math.round((x.durationSec ?? 0) * SF_FPS));
  const total = counts.reduce((a, b) => a + b, 0) + s.captions.length;
  let done = 0;
  let at = 0;
  // The last picture of the scene before, for the change to the next one.
  const from = document.createElement('canvas');
  from.width = SF_WIDTH;
  from.height = SF_HEIGHT;
  for (const [i, scene] of s.scenes.entries()) {
    const frames: Uint8Array<ArrayBuffer>[] = [];
    const picture = await loadPicture(scene.picture).catch(() => {
      throw new Error(`De achtergrond van scène ${i + 1} is niet te laden. Kies een andere of haal hem weg.`);
    });
    // Half a Short in 3D and half flat would be worse than no Short.
    if (deep && !theStage()) throw new Error('Deze browser kan het 3D-decor niet tekenen. Kies een andere tekenstijl, of herlaad de pagina en probeer het opnieuw.');
    for (let f = 0; f < counts[i]; f++) {
      signal.throwIfAborted();
      drawScene(c, scene, f / SF_FPS, { demo: run.test, style: run.style, picture, look: s.look, index: i, from });
      const now = at + f / SF_FPS;
      const cue = deep && s.captions.find((x) => now >= x.start && now < x.end);
      if (cue) drawCaption(c, cue, now, SF_HEIGHT * CAPTION_Y);
      frames.push(jpeg(canvas));
      if (++done % 6 === 0) onProgress(Math.round((done / total) * 100));
      await breathe();
    }
    at += counts[i] / SF_FPS;
    from.getContext('2d')?.drawImage(canvas, 0, 0);
    await api.sfFrames(run.id, s.id, { version: s.version, client, scene: i }, new Blob(frames));
  }
  const layers: SfLayer[] = [];
  c.font = `700 ${CAPTION_PX}px ${FONT}`;
  for (const cue of s.captions) {
    signal.throwIfAborted();
    const widest = Math.max(...cue.text.split(' ').map((w) => c.measureText(w).width));
    const png = await drawText(cue.text, { fontPx: captionPx(widest), color: run.style?.palette.white ?? '#ffffff', style: 'outline', maxWidth: CAPTION_WIDTH });
    const { sha256 } = await api.uploadVideoLayer(png);
    layers.push({ sha256, x: 0.5, y: CAPTION_Y, start: cue.start, end: cue.end, width: 0, height: 0 });
    onProgress(Math.round((++done / total) * 100));
  }
  await api.sfRender(run.id, s.id, { version: s.version, client }, layers);
}
