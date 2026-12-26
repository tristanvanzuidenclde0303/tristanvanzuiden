import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrainCanvas } from '../src/home/BrainCanvas';
import { fly } from '../src/home/flight';
import { setMicOpen } from '../src/voice/activity';
import { unlockSound } from '../src/voice/jarvis';
import { playSound, setSoundsOn } from '../src/voice/sounds';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
});

describe('flying through the brain', () => {
  const start = vi.fn((change: () => void) => (change(), { ready: Promise.resolve(), finished: Promise.resolve() }));
  beforeEach(() => {
    start.mockClear();
    Object.assign(document, { startViewTransition: start });
  });

  it('flies only between the brain and a page, and always changes the page', async () => {
    const change = vi.fn();
    fly('command', 'youtube', change);
    expect(document.documentElement.dataset.fly).toBe('in');
    await waitFor(() => expect(document.documentElement.dataset.fly).toBeUndefined());
    fly('youtube', 'costs', change);
    expect(start).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledTimes(2);
  });

  it('just changes the page when you prefer less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const change = vi.fn();
    fly('command', 'youtube', change);
    expect(start).not.toHaveBeenCalled();
    expect(change).toHaveBeenCalledOnce();
  });
});

describe('the brain while you talk', () => {
  it('sends light to the core only while the microphone is open', async () => {
    let drawn = 0;
    let frame: FrameRequestCallback = () => undefined;
    const pen = new Proxy({}, { get: (_, k) => (k === 'drawImage' ? () => drawn++ : k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never);
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => ((frame = f), 1));
    let now = performance.now();
    const perFrame = () => {
      for (let i = 0; i < 40; i++) frame((now += 40));
      drawn = 0;
      frame((now += 40));
      return drawn;
    };
    render(<BrainCanvas state="ready" counts={{}} onCommand={() => undefined} onVoice={() => undefined} />);
    const quiet = perFrame();
    act(() => setMicOpen(true));
    expect(perFrame()).toBeGreaterThan(quiet + 50);
    act(() => setMicOpen(false));
    expect(perFrame()).toBe(quiet);
  });
});

describe('soft sounds', () => {
  it('stay silent when you switched them off', () => {
    const tone = vi.fn(() => ({ frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: () => ({ connect: vi.fn() }), start: vi.fn(), stop: vi.fn() }));
    vi.stubGlobal('AudioContext', class { state = 'running'; currentTime = 0; resume = async () => undefined; createOscillator = tone; createGain = () => ({ gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } }); });
    unlockSound();
    playSound('dive');
    expect(tone).toHaveBeenCalled();
    tone.mockClear();
    setSoundsOn(false);
    playSound('dive');
    expect(tone).not.toHaveBeenCalled();
    setSoundsOn(true);
  });
});
