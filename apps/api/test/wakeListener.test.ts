import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Heard } from '@sbos/types';
import { WakeListener } from '../src/services/wakeListener';

const RATE = 48_000;
let seed = 1;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const quiet = (sec: number) => Float32Array.from({ length: RATE * sec }, () => noise() * 0.001);
const clap = () => Float32Array.from({ length: RATE * 0.2 }, (_, i) => noise() * 0.6 * Math.exp(-i / RATE / 0.012));
const talk = (sec = 1) => Float32Array.from({ length: RATE * sec }, (_, i) => Math.sin((i / RATE) * 1130) * 0.1);

const setup = () => {
  const x = { answer: {} as Heard, paused: false, opened: 0, started: 0, asked: [] as boolean[] };
  const file = join(mkdtempSync(join(tmpdir(), 'sbos-wake-')), 'on.json');
  const make = () =>
    new WakeListener({
      hear: async (_w, q) => (x.asked.push(q), x.answer),
      paused: () => x.paused,
      openDashboard: async () => void x.opened++,
      dashboardIds: async () => ['dash'],
      app: { version: 'v1', open: async () => void x.started++ },
      file,
    });
  const w = make();
  const say = async (...parts: Float32Array[]) => {
    let last;
    for (const p of [...parts, quiet(1.4)]) for (let i = 0; i < p.length; i += 12_000) last = w.stream(Buffer.from(Int16Array.from(p.slice(i, i + 12_000), (v) => v * 32767).buffer), RATE, 'ok', 'v1');
    await new Promise((r) => setTimeout(r, 5));
    return last;
  };
  return { x, w, say, file, make };
};

describe('listening while the dashboard is closed', () => {
  it('is off until switched on, remembers that, and tells the app to stop when switched off', async () => {
    const { x, w, say, file, make } = setup();
    expect(w.status().state).toBe('off');
    expect(await say(talk())).toEqual({ state: 'off' });
    expect(x).toMatchObject({ started: 0, asked: [] });
    w.set(true, 'high');
    expect(x.started).toBe(1);
    const again = make();
    expect(again.status()).toMatchObject({ state: 'starting', sensitivity: 'high' });
    again.close();
    w.set(false);
    expect(existsSync(file)).toBe(false);
    expect(await say(talk())).toEqual({ state: 'off' });
    w.close();
  });

  it('opens the dashboard after two claps and the words, not after the words alone', async () => {
    const { x, w, say } = setup();
    w.set(true, 'normal', false);
    x.answer = { wake: 'wakeup' };
    await say(quiet(0.5), talk());
    expect(x.opened).toBe(0);
    await say(quiet(0.5), clap(), quiet(0.2), clap(), quiet(1), talk());
    expect(x.opened).toBe(1);
    const { events } = await w.next(0, 0);
    expect(events).toMatchObject([{ target: 'dashboard' }]);
    expect((await w.next(events[0].id, 0)).events).toEqual([]);
    w.close();
  });

  it('opens it on two claps alone, when they are alike', async () => {
    const { x, w, say, make } = setup();
    w.set(true);
    await say(quiet(0.5), clap(), quiet(0.2), clap().map((v) => v * 0.2));
    expect(x.opened).toBe(0);
    await say(quiet(0.5), clap(), quiet(0.2), clap());
    expect((await w.next(0, 0)).events).toMatchObject([{ target: 'claps' }]);
    expect(x.opened).toBe(1);
    w.set(true, 'normal', false);
    const again = make();
    expect(again.status().clapsOnly).toBe(false);
    again.close();
    w.close();
  });

  it('names the dashboard for full screen only while you want that', async () => {
    const { w, say } = setup();
    w.set(true);
    await say(quiet(0.1));
    expect((await say(quiet(0.1)))?.full).toEqual(['dash']);
    expect(w.set(true, undefined, undefined, false).fullscreen).toBe(false);
    expect((await say(quiet(0.1)))?.full).toBeUndefined();
    w.close();
  });

  it('waits for the question after "Hey Jarvis" and passes it on to a waiting dashboard', async () => {
    const { x, w, say } = setup();
    w.set(true);
    x.answer = { wake: 'hey' };
    await say(quiet(0.5), talk());
    expect(w.stream(Buffer.alloc(0), RATE, 'ok', 'v1')).toEqual({ state: 'question', sound: true, full: ['dash'] });
    const first = (await w.next(0, 0)).events[0];
    const waiting = w.next(first.id);
    x.answer = { text: 'wat zie je' };
    await say(quiet(0.5), talk());
    expect((await waiting).events).toMatchObject([{ target: 'copilot', text: 'wat zie je' }]);
    expect(x.asked).toEqual([false, true]);
    w.close();
  });

  it('closes the microphone on the global pause and refuses an older build', async () => {
    const { x, w, say } = setup();
    w.set(true);
    expect(w.stream(Buffer.alloc(0), RATE, 'ok', 'old')).toEqual({ state: 'off' });
    x.paused = true;
    expect(await say(talk())).toMatchObject({ state: 'paused' });
    expect(x.asked).toEqual([]);
    w.close();
  });
});
