/**
 * Geometry for the interactive brain on the home page: a point cloud shaped like a brain,
 * with links between nearby points, and the eight areas you can click.
 * Coordinates: x to the brain's right, y up, z to the front (the face).
 */

import type { AgentId } from '@sbos/types';

export type Vec3 = [number, number, number];

export type RegionId = 'trading' | 'video' | 'work' | 'marketing' | 'top' | 'core' | 'back' | 'bottom';

export interface RegionLink {
  label: string;
  /** Hash link; or an action on the home page itself. */
  href?: string;
  action?: 'command' | 'voice';
  /** Key into the home page's counts (see buildAreas), when there is one. */
  count?: string;
}

export interface BrainRegion {
  id: RegionId;
  label: string;
  /** One short line, shown on hover. */
  hint: string;
  /** The module "Open module" goes to. */
  module: { label: string; href: string };
  /** Where it sits, in plain words. */
  place: string;
  /** Where its label hangs, in brain coordinates. */
  anchor: Vec3;
  links: RegionLink[];
  /** The agents that work in this area (see agents/*.agent.json, field "region"). */
  agents: AgentId[];
}

export const BRAIN_REGIONS: readonly BrainRegion[] = [
  { id: 'trading', label: 'Trading', hint: 'Analyses en paper trading, nooit echte orders', module: { label: 'Trading Lab', href: '#/trading' }, place: 'linker voorkant', anchor: [-0.4, 0.14, 0.88], links: [{ label: 'Trading Lab', href: '#/trading', count: 'trading' }], agents: ['trading'] },
  { id: 'video', label: 'Video', hint: 'Video\'s voorbereiden en bewerken', module: { label: 'Video Studio', href: '#/video' }, place: 'rechter voorkant', anchor: [0.4, 0.14, 0.88], links: [{ label: 'Video Studio', href: '#/video', count: 'video' }], agents: ['video', 'quality'] },
  {
    id: 'work',
    label: 'Werk en Projecten',
    hint: 'Taken, projecten en je planning',
    module: { label: 'Projecten', href: '#/projects' },
    place: 'linkerzijde',
    anchor: [-0.82, 0.12, -0.1],
    links: [
      { label: 'Werk', href: '#/brain?tag=werk', count: 'werk' },
      { label: 'Projecten', href: '#/projects', count: 'projects' },
    ],
    agents: ['work', 'code'],
  },
  {
    id: 'marketing',
    label: 'Marketing en Social Media',
    hint: 'Campagnes, posts en social media',
    module: { label: 'Marketing Studio', href: '#/marketing' },
    place: 'rechterzijde',
    anchor: [0.82, 0.12, -0.1],
    links: [
      { label: 'Marketing Studio', href: '#/marketing' },
      { label: 'Social Media Studio', href: '#/social', count: 'social' },
    ],
    agents: ['marketing', 'social'],
  },
  {
    id: 'top',
    label: 'YouTube en Content',
    hint: 'Je kanaal, onderwerpen en contentkalender',
    module: { label: 'YouTube Studio', href: '#/youtube' },
    place: 'bovenkant',
    anchor: [0, 0.78, 0.05],
    links: [
      { label: 'YouTube Studio', href: '#/youtube', count: 'youtube' },
      { label: 'Content Studio', href: '#/content', count: 'content' },
    ],
    agents: ['youtube', 'analytics'],
  },
  {
    id: 'core',
    label: 'Command Center en Jarvis',
    hint: 'Geef je digitale team een opdracht',
    module: { label: 'Command Center', href: '#cmd' },
    place: 'midden',
    anchor: [0, 0.06, 0.06],
    links: [
      { label: 'Opdracht typen', action: 'command' },
      { label: 'Jarvis: praten met push-to-talk', action: 'voice' },
    ],
    agents: ['jarvis'],
  },
  {
    id: 'back',
    label: 'Files, Knowledge en Memory',
    hint: 'Bestanden, kennis en wat je app onthoudt',
    module: { label: 'Memory en Files', href: '#/memory' },
    place: 'achterkant',
    anchor: [0, 0.18, -1.0],
    links: [
      { label: 'Files', href: '#/brain?kind=source', count: 'files' },
      { label: 'Knowledge (Second Brain)', href: '#/brain' },
      { label: 'Memory', href: '#/memory' },
    ],
    agents: ['research', 'memory', 'asset-rights'],
  },
  {
    id: 'bottom',
    label: 'Automations en Goals',
    hint: 'Achtergrondtaken en je doelen',
    module: { label: 'Automations', href: '#/automations' },
    place: 'onderkant',
    anchor: [0, -0.62, -0.62],
    links: [
      { label: 'Automations', href: '#/automations' },
      { label: 'Goals', href: '#/brain?kind=goal', count: 'goals' },
    ],
    agents: ['automation', 'approval', 'finance'],
  },
];

/**
 * Each area's own colour, inside the Liquid Chrome / Electric Aurora palette (no purple, violet or magenta).
 * Only used to light that one area on hover or selection. As "r,g,b".
 */
export const REGION_COLOR: Record<RegionId, string> = {
  trading: '255,200,72', // gold: analyses and paper trading
  video: '255,160,64', // amber: renders
  work: '96,200,255', // ice cyan
  marketing: '238,96,255', // magenta: creative agents
  top: '255,79,216', // hot magenta: YouTube and Content
  core: '168,136,255', // electric violet: Jarvis
  back: '206,212,240', // chrome silver: memory
  bottom: '46,229,157', // emerald
};

/** The area of the brain each page belongs to: its icon has that colour, and you fly in there. */
export const SECTION_REGION: Record<string, RegionId> = {
  command: 'core', company: 'core', agents: 'core', settings: 'core',
  trading: 'trading',
  video: 'video', shorts: 'video', faceless: 'video',
  projects: 'work', planning: 'work', queue: 'work', code: 'work', screen: 'work',
  marketing: 'marketing', social: 'marketing',
  youtube: 'top', content: 'top',
  memory: 'back', brain: 'back', assets: 'back', research: 'back',
  automations: 'bottom', nightshift: 'bottom', approvals: 'bottom', costs: 'bottom', skills: 'bottom', tools: 'bottom',
};

export type Part = 'cortex' | 'temporal' | 'cerebellum' | 'stem' | 'core';

export interface BrainNode {
  p: Vec3;
  part: Part;
  region: RegionId;
  /** Amber "synapse" nodes glow, as in the reference picture. */
  spark: boolean;
}

export interface BrainGeometry {
  nodes: BrainNode[];
  /** Pairs of node indexes. */
  edges: [number, number][];
  /** Curved lines over the cortex (the gyri of the glass brain), each a list of points. */
  /** Each with the centre and radii of the shape it lies on, so the glass can shine at its edge. */
  strands: { pts: Vec3[]; region: RegionId; c: Vec3; r: Vec3 }[];
  /** Far-away stars around the brain, with a few faint links between them. */
  stars: { p: Vec3; gold: boolean }[];
}

/** A point on one hemisphere for a direction on the unit sphere (the same shape the nodes use). */
function hemiShape(side: number, [x, y, z]: Vec3): Vec3 {
  const front = 1 - 0.14 * Math.max(0, z) + 0.04 * Math.max(0, -z);
  let px = x * front;
  // underneath: the back (occipital lobe) and the front sit higher, so the cerebellum and the temporal lobe show below
  const under = 0.5 - 0.28 * Math.max(0, -z - 0.15) - 0.16 * Math.max(0, z - 0.45);
  const py = (y < 0 ? y * under : y * (1 - 0.18 * Math.max(0, -z))) * front;
  if (side * px < -0.84) px = side * -0.84;
  return [px, py, z];
}

/** Radii of one hemisphere: a little higher and shorter than an egg, like a real brain in profile. */
export const HEMI_R: Vec3 = [0.42, 0.66, 0.92];
const TEMPORAL_R: Vec3 = [0.26, 0.24, 0.58];
const CEREBELLUM_C: Vec3 = [0, -0.44, -0.66];
const CEREBELLUM_R: Vec3 = [0.5, 0.24, 0.3];

function hemiPoint(side: number, d: Vec3): Vec3 {
  const s = hemiShape(side, d);
  const fold = 1 + 0.05 * Math.sin(d[0] * 9 + d[1] * 5) * Math.sin(d[2] * 8 - d[1] * 6);
  return [side * 0.36 + s[0] * HEMI_R[0] * fold, 0.1 + s[1] * HEMI_R[1] * fold, s[2] * HEMI_R[2] * fold];
}

/** Which area a point belongs to. The order of the checks matters. */
export function regionOf(p: Vec3, part: Part): RegionId {
  const [x, y, z] = p;
  if (part === 'core') return 'core';
  if (part === 'cerebellum' || part === 'stem') return 'bottom';
  if (y < -0.36) return 'bottom';
  if (y > 0.5) return 'top';
  if (z < -0.5) return 'back';
  if (z > 0.42) return x < 0 ? 'trading' : 'video';
  return x < 0 ? 'work' : 'marketing';
}

/** Small seeded random, so the brain looks the same on every visit. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Evenly spread directions on a unit sphere (Fibonacci). */
function sphere(n: number, rand: () => number): Vec3[] {
  const out: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = i * golden + (rand() - 0.5) * 0.35;
    out.push([Math.cos(t) * r, y, Math.sin(t) * r]);
  }
  return out;
}

function shell(center: Vec3, radii: Vec3, n: number, rand: () => number, shape?: (d: Vec3) => Vec3 | null): Vec3[] {
  const out: Vec3[] = [];
  for (const d of sphere(n, rand)) {
    const s = shape ? shape(d) : d;
    if (!s) continue;
    // cortical folds: a gentle ripple on the surface
    const fold = 1 + 0.05 * Math.sin(d[0] * 9 + d[1] * 5) * Math.sin(d[2] * 8 - d[1] * 6) + (rand() - 0.5) * 0.025;
    out.push([center[0] + s[0] * radii[0] * fold, center[1] + s[1] * radii[1] * fold, center[2] + s[2] * radii[2] * fold]);
  }
  return out;
}

export function buildBrain(seed = 7): BrainGeometry {
  const rand = rng(seed);
  const raw: { p: Vec3; part: Part }[] = [];
  const add = (pts: Vec3[], part: Part) => pts.forEach((p) => raw.push({ p, part }));

  for (const side of [-1, 1]) {
    // a hemisphere: flatter underneath, a little narrower at the front, flat along the middle
    add(
      // narrower and lower at the front, fuller at the back, flat underneath, flat along the middle
      shell([side * 0.36, 0.1, 0], HEMI_R, 420, rand, (d) => hemiShape(side, d)),
      'cortex',
    );
    add(shell([side * 0.5, -0.22, 0.12], TEMPORAL_R, 90, rand), 'temporal');
  }
  add(shell(CEREBELLUM_C, CEREBELLUM_R, 130, rand), 'cerebellum');
  for (let i = 0; i < 42; i++) {
    const t = i / 41;
    const a = rand() * Math.PI * 2;
    const r = 0.11 * (1 - t * 0.35);
    raw.push({ p: [Math.cos(a) * r, -0.32 - t * 0.72, -0.34 - t * 0.12 + Math.sin(a) * r], part: 'stem' });
  }
  for (let i = 0; i < 64; i++) {
    const a = rand() * Math.PI * 2;
    const b = Math.acos(2 * rand() - 1);
    const r = 0.3 * Math.cbrt(rand());
    raw.push({ p: [Math.sin(b) * Math.cos(a) * r, 0.06 + Math.cos(b) * r * 0.8, 0.06 + Math.sin(b) * Math.sin(a) * r], part: 'core' });
  }

  const nodes: BrainNode[] = raw.map(({ p, part }) => ({ p, part, region: regionOf(p, part), spark: part === 'core' ? rand() < 0.45 : rand() < 0.1 }));

  // Link each node to its nearest neighbours in the same part (core nodes also reach the cortex).
  const edges: [number, number][] = [];
  const seen = new Set<number>();
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    const near: { j: number; d: number }[] = [];
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const b = nodes[j];
      if (a.part !== b.part && !(a.part === 'core' && b.part === 'cortex')) continue;
      const dx = a.p[0] - b.p[0];
      const dy = a.p[1] - b.p[1];
      const dz = a.p[2] - b.p[2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d > (a.part === 'core' ? 0.5 : 0.07)) continue;
      near.push({ j, d });
    }
    near.sort((x, y) => x.d - y.d);
    for (const { j } of near.slice(0, a.part === 'core' ? 2 : 3)) {
      const key = i < j ? i * n + j : j * n + i;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([i, j]);
    }
  }
  // Gyri: winding lines over each hemisphere, from the front to the back, like folds in glass.
  const strands: BrainGeometry['strands'] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 26; k++) {
      const y0 = -0.5 + (k / 25) * 1.42; // from low on the side up over the top
      const phase = rand() * Math.PI * 2;
      const amp = 0.05 + rand() * 0.07;
      const freq = 3 + (k % 4);
      const pts: Vec3[] = [];
      for (let i = 0; i <= 56; i++) {
        const u = 0.22 + (i / 56) * (Math.PI - 0.44); // front to back, not quite to the poles (no bunching there)
        const y = Math.max(-0.95, Math.min(0.97, y0 + amp * Math.sin(u) * Math.sin(u * freq + phase))); // calmer towards the ends
        const ring = Math.sqrt(1 - y * y);
        const z = Math.cos(u) * ring;
        const x = side * Math.sqrt(Math.max(0, 1 - y * y - z * z));
        const p = hemiPoint(side, [x, y, z]);
        if (p[1] < -0.28) continue;
        pts.push(p);
      }
      if (pts.length > 6) strands.push({ pts, region: regionOf(pts[Math.floor(pts.length / 2)], 'cortex'), c: [side * 0.36, 0.1, 0], r: HEMI_R });
    }
    // the temporal lobe: a few lines along its outer side, front to back
    const tc: Vec3 = [side * 0.5, -0.22, 0.12];
    for (let k = 0; k < 6; k++) {
      const yy = -0.75 + k * 0.3;
      const pts: Vec3[] = [];
      for (let i = 0; i <= 30; i++) {
        const u = 0.3 + (i / 30) * (Math.PI - 0.6);
        const ring = Math.sqrt(Math.max(0, 1 - yy * yy));
        const d: Vec3 = [side * Math.sin(u) * ring, yy, Math.cos(u) * ring];
        pts.push([tc[0] + d[0] * TEMPORAL_R[0], tc[1] + d[1] * TEMPORAL_R[1], tc[2] + d[2] * TEMPORAL_R[2]]);
      }
      strands.push({ pts, region: regionOf(pts[15], 'temporal'), c: tc, r: TEMPORAL_R });
    }
  }
  // the cerebellum: fine horizontal ridges, as in the reference picture
  for (let k = 0; k < 9; k++) {
    const yy = -0.85 + k * 0.21;
    const ring = Math.sqrt(Math.max(0, 1 - yy * yy));
    const pts: Vec3[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      pts.push([CEREBELLUM_C[0] + Math.cos(a) * ring * CEREBELLUM_R[0], CEREBELLUM_C[1] + yy * CEREBELLUM_R[1], CEREBELLUM_C[2] + Math.sin(a) * ring * CEREBELLUM_R[2]]);
    }
    strands.push({ pts, region: 'bottom', c: CEREBELLUM_C, r: CEREBELLUM_R });
  }

  // Stars: a wide, sparse shell far behind and around the brain.
  const stars: { p: Vec3; gold: boolean }[] = [];
  for (let i = 0; i < 140; i++) {
    const a = rand() * Math.PI * 2;
    const b = Math.acos(2 * rand() - 1);
    const r = 1.7 + rand() * 1.6;
    stars.push({ p: [Math.sin(b) * Math.cos(a) * r * 1.4, Math.cos(b) * r * 0.75, Math.sin(b) * Math.sin(a) * r], gold: rand() < 0.35 });
  }
  return { nodes, edges, strands, stars };
}
