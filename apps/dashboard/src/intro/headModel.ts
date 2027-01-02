/**
 * The head of the start screen, drawn like the brain: flowing lines over a 3D shape, with points and links between them.
 * An original shape, computed here. Coordinates as in brainModel: x to the side, y up, z to the front.
 */
import type { Vec3 } from '../home/brainModel';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
// distances to simple shapes, and ways to melt them together
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const carve = (a: number, b: number, k: number) => -melt(-a, b, k);
const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
  const k = len(x / rx, y / ry, z / rz);
  return (k * (k - 1)) / Math.max(1e-6, len(x / (rx * rx), y / (ry * ry), z / (rz * rz)));
};
const rod = (x: number, y: number, z: number, a: Vec3, b: Vec3, ra: number, rb: number) => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return len(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
};

function skin(px: number, y: number, z: number): number {
  const x = Math.abs(px);
  let d = ball(x, y - 0.4, z + 0.14, 0.73, 0.84, 0.9); // skull
  d = melt(d, ball(x, y + 0.14, z - 0.06, 0.57, 0.92, 0.71), 0.2); // face
  d = melt(d, ball(x, y + 0.7, z - 0.2, 0.41, 0.4, 0.5), 0.2); // jaw
  d = melt(d, ball(x, y + 0.99, z - 0.5, 0.17, 0.12, 0.14), 0.16); // chin
  d = melt(d, ball(x - 0.39, y + 0.17, z - 0.46, 0.17, 0.1, 0.17), 0.18); // cheekbone
  d = melt(d, ball(x, y + 0.53, z - 0.62, 0.24, 0.22, 0.17), 0.16); // mouth
  const [u, v] = [x - 0.27, y - 0.028];
  d = carve(d, ball(u * 0.97 + v * 0.24, v * 0.97 - u * 0.24, z - 0.86, 0.17, 0.056, 0.27), 0.085); // eye socket
  d = melt(d, rod(x, y, z, [0.075, 0.105, 0.785], [0.45, 0.245, 0.6], 0.045, 0.028), 0.1); // brow
  d = melt(d, rod(x, y, z, [0, 0.12, 0.75], [0, -0.24, 0.93], 0.045, 0.062), 0.085); // nose
  d = melt(d, ball(x, y + 0.265, z - 0.93, 0.066, 0.055, 0.06), 0.05);
  d = melt(d, ball(x - 0.082, y + 0.292, z - 0.84, 0.04, 0.036, 0.07), 0.075);
  d = melt(d, ball(x - 0.05, y + 0.512, z - 0.765, 0.135, 0.036, 0.07), 0.05); // lips
  d = melt(d, ball(x, y + 0.588, z - 0.76, 0.14, 0.044, 0.078), 0.05);
  d = carve(d, rod(x, y, z, [0, -0.548, 0.85], [0.18, -0.542, 0.75], 0.012, 0.007), 0.02);
  d = melt(d, ball(x - 0.7 - 0.12 * (y - 0.02), y - 0.02, z + 0.14, 0.055, 0.2, 0.12), 0.05); // ear
  return Math.min(d, Math.max(len(x, 0, z + 0.18) - 0.35 - 0.12 * smooth(-1.25, -1.75, y), y + 0.75)); // neck
}

const AXIS_Z = -0.05;
/** The first skin you meet when you come from outside towards the middle of the head. */
function surface(a: number, y: number): Vec3 | undefined {
  const [sx, sz] = [Math.sin(a), Math.cos(a)];
  for (let r = 1.2; r > 0.02; ) {
    const d = skin(sx * r, y, AXIS_Z + sz * r);
    if (d < 0.004) return [sx * r, y, AXIS_Z + sz * r];
    r -= Math.max(d * 0.85, 0.004);
  }
  return undefined;
}

export interface HeadPoint {
  p: Vec3;
  /** Which way the skin faces there. */
  n: Vec3;
  /** Extra light, for the lines that make the face: brows and lips. */
  glow?: number;
}
function point(a: number, y: number): HeadPoint | undefined {
  const p = surface(a, y);
  return p && facing(p);
}
/** The skin straight behind a spot of the face. */
function front(x: number, y: number): Vec3 {
  let z = 1.1;
  for (let d = 1; d > 0.004 && z > 0; z -= d * 0.8) d = skin(x, y, z);
  return [x, y, z + 0.01];
}
function facing(p: Vec3): HeadPoint {
  const e = 0.012;
  const [x, y, z] = p;
  const g: Vec3 = [skin(x + e, y, z) - skin(x - e, y, z), skin(x, y + e, z) - skin(x, y - e, z), skin(x, y, z + e) - skin(x, y, z - e)];
  const l = len(...g) || 1;
  return { p, n: [g[0] / l, g[1] / l, g[2] / l] };
}

export interface HeadGeometry {
  /** Lines around the head from low to high, each from one side over the face to the other side. */
  strands: (HeadPoint | undefined)[][];
  /** Points on the skin, from high to low. */
  nodes: HeadPoint[];
  edges: [number, number][];
  /** The outline of the right eye; the left one is its mirror image. */
  eye: Vec3[];
}

const HALF = 56;
export function buildHead(count: number): HeadGeometry {
  const strands: HeadGeometry['strands'] = [];
  for (let y0 = -1.62; y0 < 1.23; y0 += y0 > -0.72 && y0 < 0.32 ? 0.022 : 0.036) {
    const phase = y0 * 23;
    const half = Array.from({ length: HALF + 1 }, (_, i) => {
      const a = (i / HALF) * 2.9;
      // calm on the face, more wavy towards the back, like the folds of the brain
      return point(a, y0 + 0.02 * Math.sin(a * 4 + phase) * smooth(0.5, 1.5, a));
    });
    strands.push([...half.slice(1).reverse().map((h) => h && { p: [-h.p[0], h.p[1], h.p[2]] as Vec3, n: [-h.n[0], h.n[1], h.n[2]] as Vec3 }), ...half]);
  }

  // the lines a face needs: brows, the lips and where they meet
  const face = (at: (t: number) => [number, number], glow: number) => strands.push(Array.from({ length: 41 }, (_, i) => ({ ...facing(front(...at(i / 20 - 1))), glow: glow * (1 - Math.abs(i / 20 - 1) ** 4) })));
  for (const side of [-1, 1])
    for (const k of [0, 1, 2]) face((t) => [side * (0.255 + 0.185 * t), 0.142 + 0.03 * k + 0.075 * t - 0.03 * t * t], 0.5 - 0.14 * k);
  face((t) => [0.185 * t, -0.547], 0.6);
  face((t) => [0.17 * t, -0.482 - 0.035 * t * t - 0.012 * Math.exp(-((t * 7) ** 2))], 0.34);
  face((t) => [0.15 * t, -0.625 + 0.05 * t * t], 0.34);

  let seed = 5;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const nodes: HeadPoint[] = [];
  while (nodes.length < count) {
    const h = point((rand() - 0.5) * 2 * Math.PI, -1.5 + rand() * 2.74);
    if (h) nodes.push(h);
  }
  nodes.sort((a, b) => b.p[1] - a.p[1]);
  const seen = new Set<number>();
  const edges: [number, number][] = [];
  nodes.forEach((a, i) => {
    const near: [number, number][] = [];
    nodes.forEach((b, j) => {
      const d = (a.p[0] - b.p[0]) ** 2 + (a.p[1] - b.p[1]) ** 2 + (a.p[2] - b.p[2]) ** 2;
      if (j !== i && d < 0.05) near.push([d, j]);
    });
    for (const [, j] of near.sort((x, y) => x[0] - y[0]).slice(0, 3)) {
      const key = Math.min(i, j) * count + Math.max(i, j);
      if (!seen.has(key)) seen.add(key), edges.push([i, j]);
    }
  });

  // a narrow eye that rises to the outside, on the skin of the socket
  const eye = Array.from({ length: 24 }, (_, i): Vec3 => {
    const t = (i / 24) * Math.PI * 2;
    const u = Math.cos(t) * 0.118;
    const v = Math.sin(t) * 0.03 * (1 - 0.35 * Math.cos(t) ** 2);
    const [x, y] = [0.272 + u * 0.96 - v * 0.27, 0.028 + v * 0.96 + u * 0.27];
    return front(x, y);
  });
  return { strands, nodes, edges, eye };
}
