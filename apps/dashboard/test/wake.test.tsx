import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Ears, toWav } from '@sbos/types';

const RATE = 48_000;
let seed = 1;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const quiet = (sec: number, level = 0.001) => Float32Array.from({ length: RATE * sec }, () => noise() * level);
/** A burst of noise that dies out. */
const clap = (level = 0.6, decay = 0.012) => Float32Array.from({ length: RATE * 0.2 }, (_, i) => noise() * level * Math.exp(-i / RATE / decay));
/** A voice-like tone in syllables. */
const talk = (sec: number, level = 0.1) => Float32Array.from({ length: RATE * sec }, (_, i) => Math.sin((i / RATE) * 2 * Math.PI * 180) * level * (0.6 + 0.4 * Math.sin((i / RATE) * 2 * Math.PI * 4)));
const listen = (parts: Float32Array[], how?: 'low' | 'normal' | 'high') => {
  const out = { claps: 0, pairs: 0, speech: [] as number[] };
  const ears = new Ears(RATE, { claps: () => out.claps++, pair: () => out.pairs++, speech: (s) => out.speech.push(s.length / RATE) }, how);
  for (const p of [quiet(0.5), ...parts, quiet(1)]) for (let i = 0; i < p.length; i += 128) ears.push(p.slice(i, i + 128));
  return out;
};

describe('Ears', () => {
  it('hears two claps, also far away with high sensitivity', () => {
    expect(listen([clap(), quiet(0.2), clap()]).claps).toBe(1);
    expect(listen([clap(0.1), quiet(0.2), clap(0.1)]).claps).toBe(0);
    expect(listen([clap(0.12), quiet(0.2), clap(0.12)], 'high').claps).toBe(1);
  });
  it('ignores one clap, two far apart, talk and a noise that stays', () => {
    expect(listen([clap()]).claps).toBe(0);
    expect(listen([clap(), quiet(1.5), clap()]).claps).toBe(0);
    expect(listen([talk(2)]).claps).toBe(0);
    expect(listen([quiet(1, 0.5), quiet(0.2), quiet(1, 0.5)]).claps).toBe(0);
  });
  it('hears claps through talk, and then does not wait for the talk to stop', () => {
    const over = (a: Float32Array, b: Float32Array) => a.map((v, i) => v + (b[i] ?? 0));
    const claps = new Float32Array(RATE * 9);
    claps.set(clap(0.5), RATE * 2);
    claps.set(clap(0.5), RATE * 2.4);
    const { claps: heard, speech } = listen([over(talk(9), claps)]);
    expect(heard).toBe(1);
    expect(speech[0]).toBeGreaterThan(3);
    expect(speech[0]).toBeLessThan(4.5);
  });
  it('acts on claps alone only when there are exactly two, alike', () => {
    expect(listen([clap(), quiet(0.2), clap()]).pairs).toBe(1);
    expect(listen([clap(), quiet(0.1), clap(), quiet(0.1), clap(), quiet(0.2), clap()]).pairs).toBe(0);
    expect(listen([clap(), quiet(0.2), clap(0.12)]).pairs).toBe(0);
    expect(listen([quiet(1), clap(0.3), quiet(0.2), clap(), quiet(0.2), clap()]).pairs).toBe(0);
  });
  it('gives one sentence with a little before and after it, and no knocks', () => {
    const { speech } = listen([talk(1.5)]);
    expect(speech).toHaveLength(1);
    expect(speech[0]).toBeGreaterThan(1.9);
    expect(speech[0]).toBeLessThan(3);
    expect(listen([clap()]).speech).toEqual([]);
  });
  it('makes a WAV of 16 kHz', async () => {
    expect(toWav(talk(1), RATE).size).toBe(44 + 16_000 * 2);
  });
});

describe('waking', () => {
  let answer: object;
  let port: { onmessage?: (e: { data: Float32Array }) => void };
  let calls: string[];
  const stop = vi.fn();
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    calls = [];
    window.location.hash = '';
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined });
    const track = Object.assign(new EventTarget(), { stop });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }) } });
    const node = { connect: (n: unknown) => n };
    vi.stubGlobal('AudioContext', class extends EventTarget {
      state = 'running';
      sampleRate = RATE;
      audioWorklet = { addModule: async () => undefined };
      createMediaStreamSource = () => node;
      resume = async () => undefined;
      close = async () => undefined;
    });
    vi.stubGlobal('AudioWorkletNode', class {
      port = (port = {});
      connect = (n: unknown) => n;
    });
    vi.stubGlobal('fetch', async (url: string) => (calls.push(url), Response.json(url.includes('/hear') ? answer : { ready: true, available: true })));
  });
  afterEach(async () => {
    cleanup();
    (await import('../src/wake/wake')).setWake(false);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const say = async (...parts: Float32Array[]) => {
    await act(async () => {
      for (const data of [...parts, quiet(1.4)]) port.onmessage?.({ data });
      await new Promise((r) => setTimeout(r, 20));
    });
  };
  const start = async () => {
    const wake = await import('../src/wake/wake');
    const { WakeLight } = await import('../src/wake/WakeLight');
    const { Intro } = await import('../src/intro/Intro');
    sessionStorage.setItem('sbos.introSeen', '1');
    render(<><WakeLight paused={false} /><Intro /></>);
    return wake;
  };

  it('never opens the microphone by itself, shows it when on, and closes it with one click', async () => {
    const wake = await start();
    expect(calls.filter((c) => c !== '/api/wake')).toEqual([]);
    expect(screen.queryByText(/luistert naar Jarvis/)).toBeNull();
    act(() => wake.setWake(true));
    await screen.findByText('Microfoon luistert naar Jarvis');
    fireEvent.click(screen.getByRole('button', { name: 'Uit' }));
    expect(stop).toHaveBeenCalled();
    expect(localStorage.getItem('sbos.wake')).toBeNull();
  });

  it('listens again after reopening when you left it on, and closes the microphone on the global pause', async () => {
    const { WakeLight } = await import('../src/wake/WakeLight');
    localStorage.setItem('sbos.wake', '1');
    const { rerender } = render(<WakeLight paused={false} />);
    await screen.findByText('Microfoon luistert naar Jarvis');
    stop.mockClear();
    rerender(<WakeLight paused />);
    expect(stop).toHaveBeenCalled();
    expect(screen.queryByText(/luistert naar Jarvis/)).toBeNull();
    rerender(<WakeLight paused={false} />);
    await screen.findByText('Microfoon luistert naar Jarvis');
  });

  it('opens the dashboard after two claps and the words, and not after the words alone', async () => {
    const wake = await start();
    wake.setClapsOnly(false);
    act(() => wake.setWake(true));
    await screen.findByText('Microfoon luistert naar Jarvis');
    answer = { wake: 'wakeup' };
    await say(quiet(0.5), talk(1));
    expect(document.querySelector('.intro')).toBeNull();
    await say(quiet(0.5), clap(), quiet(0.2), clap(), quiet(1), talk(1));
    await waitFor(() => expect(document.querySelector('.intro')).toHaveAttribute('data-phase', 'awake'));
    expect(window.location.hash).toBe('#/command');
  });

  it('opens a sleeping start screen on two claps alone, and leaves open work as it is', async () => {
    const wake = await start();
    act(() => wake.setWake(true));
    await screen.findByText('Microfoon luistert naar Jarvis');
    window.location.hash = '#/trading';
    await say(quiet(0.5), clap(), quiet(0.2), clap());
    expect(document.querySelector('.intro')).toBeNull();
    expect(window.location.hash).toBe('#/trading');
    sessionStorage.removeItem('sbos.introSeen');
    await say(quiet(0.5), clap(), quiet(0.2), clap());
    await waitFor(() => expect(document.querySelector('.intro')).toHaveAttribute('data-phase', 'awake'));
  });

  it('asks for the question after "Hey Jarvis" and hands it to the Copilot without sending anything', async () => {
    const wake = await start();
    act(() => wake.setWake(true));
    await screen.findByText('Microfoon luistert naar Jarvis');
    answer = { wake: 'hey' };
    await say(quiet(0.5), talk(1));
    await screen.findByText(/Ja, ik luister/);
    answer = { text: 'wat zie je op mijn scherm' };
    await say(quiet(0.5), talk(1));
    expect(window.location.hash).toBe('#/screen');
    expect(wake.takeQuestion()).toBe('Wat zie je op mijn scherm');
    expect(wake.takeQuestion()).toBeUndefined();
    expect(calls.some((c) => c.includes('question=1'))).toBe(true);
    expect(calls.some((c) => c.includes('/api/screen'))).toBe(false);
  });

  it('does in the app what you said to the menu bar listener, and leaves its own microphone closed', async () => {
    const background = { possible: true, state: 'listening', sensitivity: 'normal', clapsOnly: true, fullscreen: true, allowed: true };
    const ask = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: ask } });
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    let turn = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      if (!url.includes('/next')) return Response.json({ available: true, background });
      if (turn++) return Response.json({ events: [], background: { ...background, state: 'off' } });
      return Response.json({ events: [{ id: 7, target: 'dashboard' }], background });
    });
    localStorage.setItem('sbos.wake', '1');
    await start();
    await waitFor(() => expect(document.querySelector('.intro')).toHaveAttribute('data-phase', 'awake'));
    expect(sessionStorage.getItem('sbos.wakeHeard')).toBe('7');
    expect(ask).not.toHaveBeenCalled();
  });
});
