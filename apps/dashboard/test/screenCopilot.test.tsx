import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ScreenRead } from '@sbos/types';
import { ScreenCopilot } from '../src/screen/ScreenCopilot';
import { ScreenLight } from '../src/screen/ScreenLight';
import { captureNow, stopCapture } from '../src/screen/capture';

type Track = EventTarget & { stop: () => void; enabled: boolean; readyState: string; getSettings: () => object };
let calls: { method: string; url: string; body?: unknown }[];
let track: Track;
let surface: string;
let reads: Partial<ScreenRead>[];

const clean: Partial<ScreenRead> = { lines: [{ text: 'Projectplan', confidence: 1, x: 0, y: 0, w: 0.2, h: 0.1 }], findings: [], trading: false, unclear: false };
const secret: Partial<ScreenRead> = { ...clean, findings: [{ kind: 'email', boxes: [{ x: 0, y: 0, w: 0.5, h: 0.1 }] }] };
const overview = { canRead: true, sessions: [], agents: [], eurPerUsd: 0.9, costTodayUsd: 0 };

beforeEach(() => {
  calls = [];
  surface = 'window';
  reads = [clean];
  const makeTrack = () => (track = Object.assign(new EventTarget(), { stop: vi.fn(), enabled: true, readyState: 'live', getSettings: () => ({ displaySurface: surface }) }));
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: vi.fn(async () => (makeTrack(), { getTracks: () => [track], getVideoTracks: () => [track] })) } });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', { configurable: true, writable: true, value: null });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, value: 1200 });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, value: 800 });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn(), fillRect: vi.fn() } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['x'])));
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1200, height: 800 }));
  Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined });
  let n = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    if (url === '/api/screen/sessions') return Response.json({ id: 's1', ...JSON.parse(init!.body as string), startedAt: new Date().toISOString(), endsAt: new Date(Date.now() + 900_000).toISOString(), paused: false, shots: 0, answers: [], images: 'nooit bewaard' });
    if (url.includes('/read')) return Response.json({ imageId: `i${++n}`, ...reads[Math.min(n, reads.length) - 1] });
    if (url === '/api/screen/ask') return Response.json({ id: 'a', at: new Date().toISOString(), question: 'q', answer: 'Dit is een plan.', points: [], next: 'Lees hoofdstuk 2.', model: 'claude', costUsd: 0.01, demo: false });
    if (url === '/api/screen') return Response.json(overview);
    return Response.json({});
  });
});
afterEach(async () => {
  await act(() => stopCapture());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const show = () => render(<><ScreenLight paused={false} /><ScreenCopilot health={undefined} mode="live" status={{} as never} navigate={() => undefined} /></>);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const session = async () => {
  fireEvent.click(screen.getByLabelText(/Actieve sessie/));
  fireEvent.click(button('Start meekijken'));
  await screen.findByText('SCREEN COPILOT ACTIEF');
  await screen.findByAltText('Het gekozen schermbeeld');
};
const question = async () => {
  fireEvent.change(screen.getByLabelText('Wat wil je weten?'), { target: { value: 'Wat staat hier?' } });
  fireEvent.click(button('Vraag aan Copilot'));
  await screen.findByRole('group', { name: 'Beeld versturen' });
};
const sent = () => calls.filter((c) => c.url === '/api/screen/ask');

describe('Screen Copilot page', () => {
  it('is off until you start it, and one screenshot stops sharing at once', async () => {
    show();
    expect(screen.getByText('SCREEN COPILOT UIT')).toBeTruthy();
    expect(navigator.mediaDevices.getDisplayMedia).not.toHaveBeenCalled();
    fireEvent.click(button('Maak één screenshot'));
    await screen.findByAltText('Het gekozen schermbeeld');
    expect(track.stop).toHaveBeenCalled();
    expect(captureNow().state).toBe('off');
    await question();
    expect(sent()).toHaveLength(0);
    fireEvent.click(button('Eenmalig versturen'));
    await screen.findByText('Dit is een plan.');
    expect(sent()[0].body).toMatchObject({ consent: 'clean', question: 'Wat staat hier?' });
  });

  it('warns for sensitive data, and masking sends a new picture that is checked again', async () => {
    reads = [secret, secret, clean];
    show();
    await session();
    await question();
    expect(screen.getByText(/bevat mogelijk gevoelige informatie/)).toBeTruthy();
    fireEvent.click(button('Gevoelige delen maskeren'));
    await screen.findByText(/vond geen gevoelige gegevens/);
    expect(calls.some((c) => c.url.includes('replaces=i2'))).toBe(true);
    expect(sent()).toHaveLength(0);
    fireEvent.click(button('Annuleren'));
    expect(sent()).toHaveLength(0);
  });

  it('pauses, resumes and stops with the hotkey', async () => {
    show();
    await session();
    fireEvent.click(button('Pauzeer meekijken'));
    await screen.findByText('SCREEN COPILOT GEPAUZEERD');
    expect(track.enabled).toBe(false);
    expect(screen.queryByAltText('Het gekozen schermbeeld')).toBeNull();
    fireEvent.click(button('Ga verder met kijken'));
    await screen.findByText('SCREEN COPILOT ACTIEF');
    fireEvent.keyDown(window, { key: 'Escape', shiftKey: true });
    await screen.findByText('SCREEN COPILOT UIT');
    expect(track.stop).toHaveBeenCalled();
    await waitFor(() => expect(calls.find((c) => c.url.endsWith('/stop'))?.body).toEqual({ reason: 'Gestopt met de sneltoets.' }));
  });

  it('refuses the whole screen in App-focus', async () => {
    surface = 'monitor';
    show();
    fireEvent.click(screen.getByLabelText(/App-focus/));
    fireEvent.click(button('Start meekijken'));
    await screen.findByText(/hele scherm. Bij App-focus/);
    expect(track.stop).toHaveBeenCalled();
    expect(calls.some((c) => c.url === '/api/screen/sessions')).toBe(false);
  });

  it('makes a task only after Uitvoeren', async () => {
    show();
    await session();
    await question();
    fireEvent.click(button('Eenmalig versturen'));
    fireEvent.click(await screen.findByRole('button', { name: 'Zet als taak klaar' }));
    expect(calls.some((c) => c.url === '/api/entities')).toBe(false);
    fireEvent.click(button('Uitvoeren'));
    await screen.findByText('De taak staat in je Second Brain.');
    expect(calls.find((c) => c.url === '/api/entities')?.body).toEqual({ kind: 'task', title: 'Lees hoofdstuk 2.' });
  });
});
