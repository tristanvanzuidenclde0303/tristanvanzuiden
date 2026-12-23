import { describe, expect, it, vi } from 'vitest';
import { SF_ACTIONS, SF_CAMERAS, SF_EXPRESSIONS, SF_LOOKS, SF_PROPS, SF_ROLES, SF_SETTINGS, type SfFigure, type SfLook, type SfScene } from '@sbos/types';
import { cellTrick, drawScene, project, shotAt, steadyHead, tallyAt, wordAt } from '../src/shorts/cartoon';
import { frameOf } from '../src/shorts/map3d';
import { joint, person } from '../src/shorts/people';
import { cameraAt, type Shot3d } from '../src/shorts/stage';

/** A canvas that counts, and fails on a number that is not a number or a negative radius: a browser stops there too. */
function paper() {
  let calls = 0;
  const c = new Proxy({} as Record<string, unknown>, {
    get: (store, key: string) =>
      store[key] ??
      ((...a: unknown[]) => {
        calls++;
        for (const n of a) if (typeof n === 'number' && !Number.isFinite(n)) throw new Error(`${key}: ${a.join(', ')}`);
        if (key === 'ellipse' && (Number(a[2]) < 0 || Number(a[3]) < 0)) throw new Error(`negative radius: ${a.join(', ')}`);
        if (key === 'measureText') return { width: 300 };
        return { addColorStop() {} };
      }),
  });
  return { c: c as unknown as CanvasRenderingContext2D, calls: () => calls };
}
const fig = (over: Partial<SfFigure> = {}): SfFigure => ({ role: 'clerk', expression: 'happy', action: 'idle', side: 'left', prop: 'none', ...over });
const scene = (over: Partial<SfScene> = {}): SfScene => ({ line: '', text: 'TEKST', visual: '', setting: 'village', figures: [fig()], camera: 'static', sfx: 'none', durationSec: 4, ...over });
const play = (s: SfScene, look?: SfLook) => {
  const p = paper();
  for (let t = 0; t < 4; t += 1 / 15) drawScene(p.c, s, t, { look });
  return p.calls();
};

describe('acted scenes', () => {
  it('bends an elbow with two bones of the same length, also when the hand is too far away', () => {
    for (const hand of [[80, 20], [-30, 90], [0, 0], [400, 0]] as [number, number][]) {
      const e = joint([0, 0], hand, 62, 1);
      expect(e.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(...e)).toBeCloseTo(62, 0);
    }
  });
  it('draws every kind of person in every mood', () => {
    for (const kit of ['puller', 'pourer', 'boss', 'scholar', 'soldier', 'captain', 'friend'] as const)
      for (const mood of ['calm', 'strain', 'smug', 'shock', 'happy', 'bored', 'angry'] as const) {
        const p = paper();
        for (const t of [0, 1.7]) person(p.c, { kit, mood, t, n: 2, feet: [[-20, 0], [20, 0]], hands: [[-40, 60], [70, 10]] });
        expect(p.calls()).toBeGreaterThan(50);
      }
  });
  it('lets the number end on the right value and fits every place on the map', () => {
    const n = { from: 172, to: 86, label: 'men' };
    expect([0, 0.8, 1].map((k) => tallyAt(n, k))).toEqual([172, 86, 86]);
    expect([0.5, 0.7, 0.73].map((k) => tallyAt({ from: 80, to: 81, label: 'men' }, k))).toEqual([80, 80, 81]); // the last one is the surprise
    expect([0, 0.5, 0.65, 0.8, 0.9].map((k) => tallyAt({ from: 60, to: 81, label: 'men' }, k, true))).toEqual([60, 78, 79, 80, 81]);
    const f = frameOf([[6.4, -47.1], [7.1, -46.5]]);
    expect(f.zoom).toBeGreaterThan(1);
    expect(0.7 * f.zoom).toBeLessThanOrEqual(2.51);
    expect(frameOf([[-50, -40]]).zoom).toBeLessThan(1); // no sharp picture there
  });
});

describe('the cartoon', () => {
  it.each(SF_CAMERAS)('draws every place with the camera %s from start to end', (camera) => {
    for (const setting of SF_SETTINGS) expect(play(scene({ setting, camera }))).toBeGreaterThan(100);
  });

  it('draws every role, action, feeling and prop from start to end', () => {
    for (const role of SF_ROLES) for (const expression of SF_EXPRESSIONS) play(scene({ figures: [fig({ role, expression })] }));
    for (const action of SF_ACTIONS) for (const setting of ['window', 'falling'] as const) play(scene({ setting, sfx: 'thud', figures: [fig({ action }), fig({ role: 'noble', action: 'push', side: 'right' })] }));
    for (const prop of SF_PROPS) play(scene({ figures: [fig({ prop })] }));
    // Horses have a gait of their own.
    for (const role of ['mare', 'stallion', 'foal'] as const) for (const action of ['run', 'walk', 'push', 'jump', 'talk'] as const) play(scene({ setting: 'horse_chase', camera: 'close_up', figures: [fig({ role, action })] }));
    // The veil only hangs at the feast, and lifts there.
    for (const expression of ['happy', 'burning'] as const) play(scene({ setting: 'feast_hall', figures: [fig({ role: 'bride', expression })] }));
  });

  it.each(SF_LOOKS)('draws every place and role in the look %s', (look) => {
    for (const setting of SF_SETTINGS) expect(play(scene({ setting }), look)).toBeGreaterThan(100);
    for (const role of SF_ROLES) play(scene({ camera: 'close_up', figures: [fig({ role, expression: 'scared' })] }), look);
  });

  it('draws a map with its route, every place between the headline and the figure', () => {
    const at = (name: string, lat: number, lon: number) => ({ name, lat, lon });
    for (const places of [[at('Basel', 47.6, 7.6)], [at('Bergen', 60.4, 5.3), at('Greenland', 61.2, -45.4), at('Newfoundland', 51.6, -55.5)], [at('Cape Town', -33.9, 18.4), at('London', 51.5, -0.1)]]) {
      const to = project(places);
      for (const p of places) {
        const [x, y] = to(p.lat, p.lon);
        expect(x).toBeGreaterThan(200);
        expect(x).toBeLessThan(880);
        expect(y).toBeGreaterThan(520);
        expect(y).toBeLessThan(960);
      }
      for (const look of SF_LOOKS) expect(play(scene({ setting: 'map', places }), look)).toBeGreaterThan(100);
    }
  });

  it('cuts a long scene into shots and leaves a short one whole', () => {
    expect(shotAt({ camera: 'static' }, 1, 2).n).toBe(0);
    const shots = [0, 2, 4, 6].map((t) => shotAt({ camera: 'static' }, t, 7));
    expect(shots.map((x) => x.close)).toEqual([false, true, false, true]);
    expect(shotAt({ camera: 'close_up' }, 0, 3).close).toBe(true);
    expect(shotAt({ camera: 'static' }, 99, 3).n).toBe(1); // never past the last shot
    // The very first scene changes after 1.2 seconds.
    expect([0, 1.1, 1.3, 2.5, 99].map((t) => shotAt({ camera: 'static' }, t, 3.6, true).n)).toEqual([0, 0, 1, 2, 2]);
  });

  it('keeps the camera still while a figure jumps about', () => {
    const wild = (t: number) => ({ x: 500 + 46 * Math.sin(t * 9), y: 800 - 26 * Math.abs(Math.sin(t * 9)) });
    const seen = Array.from({ length: 90 }, (_, i) => steadyHead(wild, 2 + i / 30));
    for (const k of ['x', 'y'] as const) expect(Math.max(...seen.map((h) => h[k])) - Math.min(...seen.map((h) => h[k]))).toBeLessThan(4);
  });

  it('moves the camera through the 3D set without a jump, inside the room and never standing still', () => {
    const shot = (over: Partial<Shot3d>): Shot3d => ({ move: 0, close: false, k: 0, opening: false, head: { x: 760, y: 900 }, jolt: 0, ...over });
    for (let move = 0; move < 12; move++) for (const kind of [{}, { close: true }, { opening: true }]) {
      const path = Array.from({ length: 61 }, (_, i) => cameraAt(shot({ move, k: i / 60, ...kind })).at);
      for (const [x, y, z] of path) {
        expect(Math.abs(x)).toBeLessThan(2.1);
        expect(y).toBeGreaterThan(0.3);
        expect(y).toBeLessThan(4.5);
        expect(z).toBeGreaterThan(1.8);
      }
      const steps = path.slice(1).map((p, i) => Math.hypot(...p.map((v, j) => v - path[i][j])));
      expect(Math.max(...steps)).toBeLessThan(0.35);
      expect(Math.min(...steps)).toBeGreaterThan(0.0005);
    }
  });

  it('digs out of a cell and slides through the food slot', () => {
    for (const f of [fig({ action: 'hide', prop: 'mug' }), fig({ action: 'play_dead', expression: 'dizzy' })]) {
      const p = paper();
      for (let t = 0; t < 5; t += 1 / 10) cellTrick(p.c, f, 540, 0.8, t, 'prison_cell');
      expect(p.calls()).toBeGreaterThan(1000);
    }
    play(scene({ setting: 'prison_cell', figures: [fig({ action: 'cheer', prop: 'chains' }), fig({ prop: 'flashlight', side: 'right' })] }));
  });

  it('marks the word that is being said', () => {
    const cue = { start: 1, end: 2, text: 'He runs eleven' };
    expect([0.9, 1, 1.3, 1.99, 5].map((t) => wordAt(cue, t))).toEqual([0, 0, 1, 2, 2]);
  });

  it('changes from scene to scene, and starts with the figures already there', () => {
    /** Horizontal places of everything drawn in the first picture. */
    const first = (index: number, from?: CanvasImageSource) => {
      const { c, calls } = paper();
      const drawn = vi.fn();
      const xs: number[] = [];
      Object.assign(c, { drawImage: drawn, translate: (x: number) => xs.push(x) });
      drawScene(c, scene(), 0, { index, from });
      expect(calls()).toBeGreaterThan(100);
      return { pasted: drawn.mock.calls.length, xs };
    };
    const last = {} as CanvasImageSource;
    expect([0, 1, 2, 3].map((i) => first(i, last).pasted)).toEqual([0, 2, 1, 0]);
    const spots = (i: number) => first(i, last).xs.map(Math.round);
    expect(spots(0)).toContain(429); // on its own spot in the very first picture
    expect(spots(3)).not.toContain(429); // hops in from the side
  });
});
