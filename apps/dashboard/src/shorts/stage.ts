import type { PerspectiveCamera, Scene } from 'three';
import type { SfSet3d } from '@sbos/types';

/** What the drawer needs to know about the 3D stage, without loading three.js. */

/** Pixels of the drawing per unit in the 3D set, and the height of the feet. */
export const UNIT = 300;
export const FEET = 1306;
/** From here one unit is exactly UNIT pixels, with a view of 40 degrees. */
export const FAR = 8.79;

/** Colours of the light on the drawn figures, as "r g b". */
export interface Mood {
  key: string;
  lit: number;
  shade: string;
  dim: number;
  rim: string;
  /** How much darker the whole figure gets. */
  dark: number;
  /** The light comes from the right. */
  right?: boolean;
}
export interface Shot3d {
  /** Which move the camera makes; the same number always gives the same move. */
  move: number;
  close: boolean;
  /** 0 at the start of the shot, 1 at the end. */
  k: number;
  /** How much k grows in one picture; the camera blurs the set by that much. */
  dk?: number;
  /** The very first picture of the Short: from the faces outwards. */
  opening: boolean;
  /** Middle of the head to look at, in pixels of the drawing. */
  head: { x: number; y: number };
  /** One hit that dies out, in units. */
  jolt: number;
}
/** a, b, c, d, e, f of a canvas transform that puts the feet of a figure on its place in the set. */
export type Spot = [number, number, number, number, number, number];

/** A world with its own actors and camera path; look puts the camera where it is at time t. */
export interface Film {
  scene: Scene;
  cam: PerspectiveCamera;
  look(t: number): void;
}
export interface Stage {
  canvas: HTMLCanvasElement;
  lost(): boolean;
  /** Draws one picture of an acted world on the canvas of the stage. */
  film(world: Film, t: number, smear?: number): void;
  /** Draws the set on the canvas of the stage; drawShade draws the figures that throw the shadows. */
  back(id: SfSet3d, t: number, shot: Shot3d, drawShade: (c: OffscreenCanvasRenderingContext2D) => void): Mood;
  /** Draws what stands before the figures. False when there is nothing. */
  front(shot: Shot3d): boolean;
  spot(x: number): Spot;
}

let stage: Stage | undefined;
let acts: typeof import('./acts3d') | undefined;
let loading: Promise<void> | undefined;
/** Loads three.js once. Without WebGL there is no stage and the drawer uses the flat film look. */
export const loadStage = (scenes: { act?: string }[] = []): Promise<void> =>
  (loading ??= Promise.all([import('./stage3d'), import('./acts3d')]).then(([m, a]) => {
    stage = m.createStage();
    acts = a;
  }).catch(() => undefined)).then(() => (stage && scenes.some((s) => s.act?.startsWith('map_')) ? import('./map3d').then((m) => m.loadMap()) : undefined));
export const theActs = () => (theStage() ? acts : undefined);
export const theStage = (): Stage | undefined => (stage && !stage.lost() ? stage : undefined);

type P = [number, number, number];
const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** From, to and what is in the middle at both ends. x is mirrored for every other shot. */
const WIDE: [P, P, P, P][] = [
  // Fast towards the figures.
  [[0.9, 2.5, FAR * 1.2], [0.2, 1.45, FAR * 0.8], [0, 1.25, -1], [0, 1.2, 0]],
  // Low along the floor: everybody looks tall.
  [[1.5, 0.35, FAR * 0.86], [-0.5, 0.5, FAR * 0.74], [0, 1.6, 0], [0, 1.45, 0]],
  // From above down to eye height.
  [[-0.9, 4.3, FAR * 0.86], [0.3, 2.9, FAR * 0.78], [0, 0.95, 0], [0, 1.1, 0]],
  // Around them.
  [[2, 1.6, FAR * 0.86], [0.5, 1.4, FAR * 0.78], [0.1, 1.3, 0], [0, 1.22, 0]],
];

/** Where the camera is and what it looks at. Quick at the start of a shot, then a slow glide that never stops: no trembling, no still picture. */
export function cameraAt(s: Shot3d): { at: P; to: P; roll: number } {
  const x = Math.min(1, Math.max(0, s.k));
  const k = 0.72 * (1 - (1 - x) ** 4) + 0.28 * x;
  const side = s.move % 2 ? -1 : 1;
  const [hx, hy] = [(s.head.x - 540) / UNIT, (FEET - s.head.y) / UNIT];
  let [at, to]: [P, P] = [[0, 0, 0], [0, 0, 0]];
  if (s.close) {
    // The face stays between the headline and the subtitles.
    const near = s.move % 3 === 2 ? [FAR * 0.4, FAR * 0.48] : [FAR * 0.6, FAR * 0.45];
    at = mix([hx * 0.8 + side * 0.95, hy + (s.move % 3 === 1 ? -0.55 : 0.35), near[0]], [hx * 0.9 + side * 0.2, hy - 0.1, near[1]], k);
    to = [hx, hy - 0.42, 0];
  } else if (s.opening) {
    at = mix([side * 0.5, 1.6, FAR * 0.5], [side * 0.1, 1.4, FAR * 0.94], k);
    to = mix([0, 1.2, 0], [0, 1.16, 0], k);
  } else {
    const [a, b, c, d] = WIDE[s.move % WIDE.length];
    at = mix(a, b, k);
    to = mix(c, d, k);
    [at[0], to[0]] = [at[0] * side, to[0] * side];
  }
  return { at: [at[0], at[1] + s.jolt, at[2]], to: [to[0], to[1] + s.jolt * 0.6, to[2]], roll: side * 0.018 * (1 - k) };
}
