import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type Object3D, Points, PointsMaterial, Quaternion, ShaderMaterial, Shape, SphereGeometry, SRGBColorSpace, Texture, Vector2, Vector3 } from 'three';
import { label, pop, W, type C2, type Mood, type V } from './fable';

/**
 * Countries as real things: every country is a thick plate in its own shape with its own flag, made from open map data
 * (Natural Earth) and real numbers (World Bank, Wikipedia). No figures, no faces: the countries do the acting.
 */
export interface Land { id: string; name: string; area: number; pop: number; high: number; coast: number; shape: [number, number][][]; S: number; lon: number; lat: number; /** How it lies in the hole of Texas: turn, x, y, and whether it fits. */ fit?: [number, number, number, number]; /** The same for the hole of India. */ fitIn?: [number, number, number, number] }
export let LANDS: Land[] = [];
let sheet: Texture;
export let earthMap: Texture;
const load = (url: string) => new Promise<Texture>((ok, no) => {
  const img = new Image();
  img.onload = () => { const t = new Texture(img); t.colorSpace = SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true; ok(t); };
  img.onerror = () => no(new Error(`Kan ${url} niet laden`));
  img.src = url;
});
/** Reads the map data once; every film needs this first. */
export async function loadLands(from = 'map/') {
  if (LANDS.length) return;
  const [r, s, e] = await Promise.all([fetch(`${from}landen.json`), load(`${from}vlaggen.jpg`), load(`${from}world.jpg`)]);
  if (!r.ok) throw new Error('Kan de landen niet laden');
  [LANDS, sheet, earthMap] = [await r.json(), s, e];
}
export const land = (id: string) => LANDS.find((l) => l.id === id)!;
/** All flags on one picture. */
export const flags = () => sheet;
/** Only the countries, without the state of Texas. */
export const countries = () => LANDS.filter((l) => l.id !== 'tx');

const COLS = 14;
let skins: { top: MeshStandardMaterial; rims: Map<string, MeshStandardMaterial> } | undefined;
const skin = (rim: string) => {
  skins ??= { top: new MeshStandardMaterial({ map: sheet, roughness: 0.42, metalness: 0.02 }), rims: new Map() };
  if (!skins.rims.has(rim)) skins.rims.set(rim, new MeshStandardMaterial({ color: rim, roughness: 0.38, metalness: 0.25 }));
  return [skins.top, skins.rims.get(rim)!];
};
/** Middle and size of the outline, in kilometres. */
export const box = (l: Land) => {
  let [a, b, c, d] = [1e9, 1e9, -1e9, -1e9];
  for (const r of l.shape) for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b };
};
/** Puts the flag of a country over a flat shape. */
export const flagUv = (g: BufferGeometry, l: Land, w: number, h: number, middle: [number, number] = [0, 0]) => {
  const n = LANDS.indexOf(l);
  const [p, uv] = [g.getAttribute('position'), new Float32Array(g.getAttribute('position').count * 2)];
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [Math.min(0.985, Math.max(0.015, (p.getX(i) - middle[0]) / w + 0.5)), Math.min(0.985, Math.max(0.015, (p.getY(i) - middle[1]) / h + 0.5))];
    uv[i * 2] = ((n % COLS) + u) / COLS;
    uv[i * 2 + 1] = 1 - (Math.floor(n / COLS) + 1 - v) / COLS;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
};
/**
 * A country as a plate, lying in the x-y plane with the flag towards +z. `k` is how many units one kilometre is;
 * without it the plate gets a surface of 1, so all countries look equally large.
 */
export function plate(l: Land, o: { k?: number; thick?: number; rim?: string; bevel?: number; whole?: boolean } = {}) {
  const k = o.k ?? 1 / Math.sqrt(l.S);
  const b = box(l);
  const thick = o.thick ?? 0.16;
  const bevel = o.bevel ?? 0.025;
  const turn = (r: [number, number][]) => new Shape(r.map(([x, y]) => new Vector2((x - b.x) * k, (y - b.y) * k)));
  const g = new ExtrudeGeometry(l.shape.map(turn), { depth: thick, bevelEnabled: bevel > 0, bevelSize: bevel * 0.6, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -thick / 2);
  flagUv(g, l, b.w * k, b.h * k);
  const m = new Mesh(g, skin(o.rim ?? '#f3ead6'));
  m.castShadow = m.receiveShadow = true;
  m.userData = { w: b.w * k, h: b.h * k };
  return m;
}

// ---- the earth ----
export const DEG = Math.PI / 180;
/** A place on a ball, matching how three.js lays a world map over a ball. */
export const onBall = (lon: number, lat: number, r = 1) => new Vector3(Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.sin(lat * DEG), -Math.cos(lat * DEG) * Math.sin(lon * DEG)).multiplyScalar(r);
export function earth(r = 1) {
  const g = new Group();
  const m = new Mesh(new SphereGeometry(r, 128, 96), new MeshStandardMaterial({ map: earthMap, roughness: 0.82, metalness: 0 }));
  m.receiveShadow = true;
  g.add(m);
  return g;
}
/** The point `x` km east and `y` km north on the map of a country, back on the ball. */
export const back = (l: Land, x: number, y: number) => {
  const R = 6371.0088;
  const p = Math.hypot(x, y);
  if (p < 1e-6) return [l.lon, l.lat];
  const c = 2 * Math.asin(Math.min(1, p / (2 * R)));
  const f0 = l.lat * DEG;
  const lat = Math.asin(Math.cos(c) * Math.sin(f0) + (y * Math.sin(c) * Math.cos(f0)) / p);
  const lon = l.lon * DEG + Math.atan2(x * Math.sin(c), p * Math.cos(f0) * Math.cos(c) - y * Math.sin(f0) * Math.sin(c));
  return [lon / DEG, lat / DEG];
};
/** The flag of a country as a thin skin on the ball; big countries are cut in small pieces so they follow the curve. */
export function patch(l: Land, r = 1.002) {
  const b = box(l);
  const g = new ExtrudeGeometry(l.shape.map((s) => new Shape(s.map(([x, y]) => new Vector2(x, y)))), { depth: 1, bevelEnabled: false }).toNonIndexed();
  const src = g.getAttribute('position');
  const pos: number[] = [];
  const flat: number[] = [];
  const step = Math.max(60, Math.sqrt(l.S) / 9);
  const cut = (a: V, c: V, d: V, deep: number) => {
    const e = [[a, c], [c, d], [d, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]));
    const m = Math.max(...e);
    if (m > step && deep < 9) {
      const i = e.indexOf(m);
      const [p, q, s] = [[a, c, d], [c, d, a], [d, a, c]][i] as [V, V, V];
      const h: V = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0];
      cut(p, h, s, deep + 1);
      cut(h, q, s, deep + 1);
      return;
    }
    for (const v of [a, c, d]) { const [lon, lat] = back(l, v[0], v[1]); const w = onBall(lon, lat, r); pos.push(w.x, w.y, w.z); flat.push(v[0], v[1], 0); }
  };
  for (let i = 0; i < src.count; i += 3) {
    if (src.getZ(i) < 0.5 || src.getZ(i + 1) < 0.5 || src.getZ(i + 2) < 0.5) continue;
    cut([src.getX(i), src.getY(i), 0], [src.getX(i + 1), src.getY(i + 1), 0], [src.getX(i + 2), src.getY(i + 2), 0], 0);
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(flat, 3));
  flagUv(out, l, b.w, b.h, [b.x, b.y]);
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new Float32BufferAttribute(pos.map((x) => x / r), 3));
  return new Mesh<BufferGeometry, MeshStandardMaterial>(out, new MeshStandardMaterial({ map: sheet, color: '#c4c4c4', roughness: 0.7, transparent: true, side: 2 }));
}

// ---- light and words ----
export const DAY: Mood = { top: '#0b55c9', low: '#6db9f2', halo: '#2a3a4a', fog: '#86c3ee', near: 40, far: 190, sun: '#ffe9c2', power: 3.4, fill: '#a9ccff', floor: '#b98d5c', soft: 0.85, bloom: 0.05 };
export const SPACE: Mood = { top: '#02030c', low: '#0a1230', halo: '#0c1638', fog: '#02030c', near: 200, far: 400, sun: '#fff4e0', power: 3, fill: '#9db8ff', floor: '#1a2450', soft: 1, bloom: 0.22 };
export const YELLOW = '#ffd60a';
export const nr = (n: number) => Math.round(n).toLocaleString('en-US');
/** A name in the picture, kept inside the edges and below the big number. */
export const nameAt = (c: C2, x: number, y: number, s: string, px: number, col = '#ffffff', top = 500) => {
  c.font = `800 ${px}px "Sora Variable", Sora, Arial`;
  const half = c.measureText(s).width / 2 + 26;
  label(c, s, Math.min(W - half, Math.max(half, x)), Math.min(1720, Math.max(top, y)), px, col);
};
/** The number that keeps running, on a dark pill so it reads over everything. */
export const counter = (c: C2, big: string, small: string, y = 250, col = '#ffffff', x = W / 2, px = 118) => {
  c.save();
  c.font = `800 ${px}px "Sora Variable", Sora, Arial`;
  const w = Math.max(c.measureText(big).width, 240) + px * 0.75;
  c.fillStyle = 'rgb(6 9 24 / 0.72)';
  c.beginPath();
  c.roundRect(x - w / 2, y - px * 0.75, w, px * 1.95, px * 0.42);
  c.fill();
  c.restore();
  label(c, big, x, y, px, col);
  label(c, small, x, y + px * 0.78, px * 0.36, '#cfe0ff');
};
/** The first words of the film: large, two lines, the second yellow. */
export const title = (c: C2, t: number, end: number, a: string, b: string, y = 300) => {
  if (t > end) return;
  const k = 1 + 0.05 * (1 - pop(t, 0, 0.35));
  c.save();
  c.globalAlpha = Math.min(1, (end - t) / 0.2);
  c.translate(W / 2, y);
  c.scale(k, k);
  for (const [i, s] of [a, b].entries()) { c.font = '800 112px "Sora Variable", Sora, Arial'; label(c, s, 0, i * 126, Math.min(112, (112 * 940) / c.measureText(s).width), i ? YELLOW : '#ffffff'); }
  c.restore();
};
export const turnTo = (o: Object3D, from: V, to: Vector3) => o.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(...from).normalize(), to.clone().normalize()));
/** Paper confetti from a point; everything follows from the time. */
export const confetti = (c: C2, t: number, at: number, rnd: (n: number) => number, n = 170) => {
  const u = t - at;
  if (u < 0 || u > 4) return;
  const cols = ['#ff5a5f', '#ffd60a', '#3ddc97', '#4cc9f0', '#b388ff', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const [a, v] = [(rnd(i) - 0.5) * 2.6 - Math.PI / 2, 900 + rnd(i + 300) * 1500];
    const x = W / 2 + (Math.cos(a) * v * (1 - Math.exp(-1.6 * u))) / 1.6 + Math.sin(u * 5 + i) * 16;
    const y = 1000 + (Math.sin(a) * v * (1 - Math.exp(-1.6 * u))) / 1.6 + 420 * u * u * 0.8;
    c.save();
    c.translate(x, y);
    c.rotate(u * (3 + rnd(i + 9) * 6) + i);
    c.globalAlpha = Math.min(1, (4 - u) / 0.6);
    c.fillStyle = cols[i % 6];
    c.fillRect(-13, -8 * Math.abs(Math.cos(u * 7 + i)), 26, 16 * Math.abs(Math.cos(u * 7 + i)) + 2);
    c.restore();
  }
};
/** Stars far away; they stand still, so the ball seems to turn. */
export function stars(to: Object3D, n = 1800, far = 170) {
  const p: number[] = [];
  const r = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };
  for (let i = 0; i < n; i++) { const [a, z] = [r(i) * Math.PI * 2, r(i + 5000) * 2 - 1]; const q = Math.sqrt(1 - z * z); p.push(Math.cos(a) * q * far, z * far, Math.sin(a) * q * far); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  const m = new Points(g, new PointsMaterial({ color: '#dfe9ff', size: 2.6, sizeAttenuation: false, fog: false }));
  to.add(m);
  return m;
}
/** The thin blue edge of air round the earth. */
export const air = (r: number) => new Mesh(new SphereGeometry(r * 1.045, 96, 64), new ShaderMaterial({
  transparent: true, depthWrite: false, side: 1, fog: false,
  vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(p.xyz); gl_Position=projectionMatrix*p; }',
  fragmentShader: 'varying vec3 n; varying vec3 v; void main(){ float k=pow(max(0.,dot(n,v)),2.2); gl_FragColor=vec4(vec3(.16,.45,1.)*k*2.2,k); }',
}));
/** Looks at the ball from above a place, `d` from the middle. */
export const over = (lon: number, lat: number, d: number): V => { const v = onBall(lon, lat, d); return [v.x, v.y, v.z]; };
