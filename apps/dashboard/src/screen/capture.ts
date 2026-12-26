import { useSyncExternalStore } from 'react';
import { SCREEN_MAX_PX, type ScreenBox, type ScreenMode, type ScreenSession } from '@sbos/types';
import { api } from '../api';

/**
 * The one place that can see a window. The browser asks you which one, every time, and shows its own recording mark.
 * No picture is taken until something calls grab(), and that only happens after a click on the Screen Copilot page.
 */
export interface Capture {
  state: 'off' | 'asking' | 'on' | 'paused';
  session?: ScreenSession;
  /** What the browser says is shared: a window, a tab or the whole screen. */
  surface?: string;
  error?: string;
}

let now: Capture = { state: 'off' };
let stream: MediaStream | undefined;
let video: HTMLVideoElement | undefined;
let timer: number | undefined;
const listeners = new Set<() => void>();
const set = (next: Capture) => {
  now = next;
  for (const l of listeners) l();
};

export const useCapture = (): Capture =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => now,
  );
export const captureNow = (): Capture => now;
export const canCapture = (): boolean => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;

function release(): void {
  window.clearTimeout(timer);
  for (const t of stream?.getTracks() ?? []) t.stop();
  if (video) video.srcObject = null;
  stream = undefined;
  video = undefined;
}

export async function startCapture(mode: ScreenMode, app: string | undefined, minutes: number | null, confirmUnlimited = false): Promise<ScreenSession | undefined> {
  if (now.state !== 'off') return undefined;
  set({ state: 'asking' });
  try {
    const wanted: DisplayMediaStreamOptions & Record<string, unknown> = { video: { frameRate: 5, ...(mode === 'focus' ? { displaySurface: 'window' } : {}) }, audio: false, ...(mode === 'focus' ? { monitorTypeSurfaces: 'exclude' } : {}) };
    stream = await navigator.mediaDevices.getDisplayMedia(wanted);
    const track = stream.getVideoTracks()[0];
    const surface = (track.getSettings() as { displaySurface?: string }).displaySurface;
    if (mode === 'focus' && surface === 'monitor') throw new Error('Je koos je hele scherm. Bij App-focus mag dat niet: kies één venster.');
    video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
    await video.play();
    const session = await api.screenStart({ mode, app, minutes, confirmUnlimited });
    // You stopped sharing while the session was being made.
    if (track.readyState === 'ended') {
      void api.screenStop(session.id, 'Delen gestopt in de browser.').catch(() => undefined);
      throw new Error('Het delen is gestopt.');
    }
    track.addEventListener('ended', () => void stopCapture('Delen gestopt in de browser of door macOS.'));
    if (session.endsAt) timer = window.setTimeout(() => void stopCapture('De tijd is om.'), Date.parse(session.endsAt) - Date.now());
    set({ state: 'on', session, surface });
    return session;
  } catch (e) {
    release();
    const refused = (e as Error).name === 'NotAllowedError';
    set({ state: 'off', error: refused ? 'Er is geen venster gedeeld. Koos je er wel een? Kijk dan bij "Toestemming op je Mac".' : (e as Error).message });
    return undefined;
  }
}

/** One picture of what is shared right now, or nothing when it is paused or off. */
export async function grab(): Promise<Blob> {
  if (now.state !== 'on' || !video?.videoWidth) throw new Error('Screen Copilot kijkt nu niet mee.');
  for (let max = SCREEN_MAX_PX; ; max = Math.round(max * 0.75)) {
    const scale = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(video.videoWidth * scale), height: Math.round(video.videoHeight * scale) });
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const png = await toPng(canvas);
    if (png.size < 7_000_000 || max < 900) return png;
  }
}

const toPng = (canvas: HTMLCanvasElement) => new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Het beeld kon niet worden gemaakt.'))), 'image/png'));

/** The same picture with black boxes over the given parts. */
export async function mask(png: Blob, boxes: ScreenBox[]): Promise<Blob> {
  const image = await createImageBitmap(png);
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const c = canvas.getContext('2d')!;
  c.drawImage(image, 0, 0);
  c.fillStyle = '#000';
  for (const b of boxes) c.fillRect(b.x * image.width, b.y * image.height, b.w * image.width, b.h * image.height);
  return toPng(canvas);
}

export async function pauseCapture(paused: boolean): Promise<void> {
  if (!now.session || (now.state !== 'on' && now.state !== 'paused')) return;
  // The picture goes black at once; the server hears it after that.
  for (const t of stream?.getTracks() ?? []) t.enabled = !paused;
  set({ ...now, state: paused ? 'paused' : 'on' });
  await api.screenPause(now.session.id, paused).catch((e: Error) => set({ ...now, error: e.message }));
}

/** Stops looking. keepSession: one screenshot is taken, the questions about it may still come. */
export async function stopCapture(reason?: string, keepSession = false): Promise<void> {
  const { session, state } = now;
  if (state === 'off' || state === 'asking') return;
  release();
  set({ state: 'off', error: keepSession ? undefined : reason });
  if (session && !keepSession) await api.screenStop(session.id, reason).catch(() => undefined);
}

if (typeof window !== 'undefined') {
  // Works on every page of the dashboard, also while you are typing.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.shiftKey) void stopCapture('Gestopt met de sneltoets.');
  }, true);
  window.addEventListener('pagehide', () => void stopCapture('Het dashboard is gesloten.'));
}
