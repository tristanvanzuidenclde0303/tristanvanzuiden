import {
  ACESFilmicToneMapping, AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group,
  HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, RepeatWrapping, Scene, SphereGeometry,
  DepthTexture, FloatType, HalfFloatType, Matrix4, OrthographicCamera, ShaderMaterial, SRGBColorSpace, TorusGeometry, Vector2, WebGLRenderTarget, Vector3, WebGLRenderer, type Material, type Texture,
} from 'three';
import { SF_FPS, SF_HEIGHT, SF_WIDTH, type SfSet3d } from '@sbos/types';
import { cameraAt, FEET, UNIT, type Mood, type Shot3d, type Stage, type Spot } from './stage';

/**
 * Real 3D sets for the look "depth", built from plain shapes and textures this file draws itself: no models, photos or
 * downloads. The figures stay hand-drawn; the camera tells the drawer where they stand.
 */
const W = 2.35; // half the width of a room
const BACK = -4.2;
const HIGH = 4.7;

export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

// ---- textures ----
type Skin = 'stone' | 'brick' | 'tile' | 'plank' | 'plaster' | 'earth' | 'cobble' | 'marble';
export function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const skins = new Map<string, Texture>();
/** Light grey patterns that a material colours; dark lines are also the low parts of the surface. */
function skin(kind: Skin): Texture {
  const have = skins.get(kind);
  if (have) return have;
  const n = 1024;
  const rnd = random(kind.length * 97 + kind.charCodeAt(0));
  const t = canvas(n, n, (c) => {
    const grey = (v: number) => `rgb(${v} ${v} ${v})`;
    const block = (x: number, y: number, w: number, h: number, r: number, lo: number, hi: number) => {
      c.fillStyle = grey(lo + rnd() * (hi - lo));
      // Drawn on both sides of the edge, so the pattern repeats without a seam.
      for (const dx of [0, -n]) (c.beginPath(), c.roundRect(x + dx, y, w, h, r), c.fill());
    };
    c.fillStyle = grey(kind === 'plaster' || kind === 'earth' || kind === 'marble' ? 222 : kind === 'tile' ? 120 : 74);
    c.fillRect(0, 0, n, n);
    if (kind === 'stone' || kind === 'brick') {
      const [rows, cols] = kind === 'stone' ? [6, 3] : [16, 6];
      const [h, w] = [n / rows, n / cols];
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) block(x * w + (y % 2 ? w / 2 : 0) + 5, y * h + 5, w - 10, h - 10, kind === 'stone' ? 16 : 5, 165, 235);
    }
    if (kind === 'tile') for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) block(x * 128 + 3, y * 128 + 3, 122, 122, 4, 224, 250);
    if (kind === 'plank') for (let x = 0; x < 6; x++) {
      const w = n / 6;
      block(x * w + 3, -20, w - 6, n + 40, 2, 165, 225);
      c.strokeStyle = 'rgb(60 60 60 / 0.22)';
      for (let i = 0; i < 9; i++) {
        const at = x * w + 12 + rnd() * (w - 24);
        c.lineWidth = 1 + rnd() * 3;
        c.beginPath();
        c.moveTo(at, 0);
        c.bezierCurveTo(at + 12 - rnd() * 24, n / 3, at + 12 - rnd() * 24, (2 * n) / 3, at, n);
        c.stroke();
      }
    }
    if (kind === 'cobble') for (let y = 0; y < 9; y++) for (let x = 0; x < 8; x++) block(x * 128 + (y % 2) * 64 + 5, y * (n / 9) + 5, 116, n / 9 - 10, 44, 150, 230);
    if (kind === 'marble') {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) block(x * 256 + 2, y * 256 + 2, 252, 252, 0, (x + y) % 2 ? 242 : 176, (x + y) % 2 ? 250 : 190);
    }
    // Grain and stains, so no surface is one flat colour.
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgb(255 255 255 / 0.06)' : 'rgb(0 0 0 / 0.055)';
      const s = kind === 'earth' ? 2 + rnd() * 9 : 1 + rnd() * 4;
      c.fillRect(rnd() * n, rnd() * n, s, s);
    }
    for (let i = 0; i < 26; i++) {
      const [x, y, r] = [rnd() * n, rnd() * n, 50 + rnd() * 160];
      for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, i % 2 ? 'rgb(0 0 0 / 0.13)' : 'rgb(255 255 255 / 0.1)');
        g.addColorStop(1, 'rgb(0 0 0 / 0)');
        c.fillStyle = g;
        c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  skins.set(kind, t);
  return t;
}
const glowDot = canvas.bind(null, 128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgb(255 255 255 / 1)');
  g.addColorStop(0.35, 'rgb(255 255 255 / 0.45)');
  g.addColorStop(1, 'rgb(255 255 255 / 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
let dotTexture: Texture | undefined;
const dot = () => (dotTexture ??= glowDot());

const mats = new Map<string, MeshStandardMaterial>();
export function mat(color: string, kind?: Skin, rough = 0.88, metal = 0): MeshStandardMaterial {
  const key = `${color}${kind}${rough}${metal}`;
  let m = mats.get(key);
  if (!m) {
    const map = kind && skin(kind);
    m = new MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(map ? { map, bumpMap: map, bumpScale: kind === 'tile' ? 1.4 : kind === 'earth' || kind === 'plaster' ? 1.5 : 4 } : {}) });
    mats.set(key, m);
  }
  return m;
}
const lit = (color: string, power = 1) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), fog: false });

// ---- shapes ----
/** Lets a pattern keep its true size on every side of a shape: one repeat is `size` units. */
export function worldUv(g: BufferGeometry, size = 2.6): BufferGeometry {
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    uv[i * 2] = (ax > ay && ax > az ? p.getZ(i) : p.getX(i)) / size;
    uv[i * 2 + 1] = (ay > ax && ay > az ? p.getZ(i) : p.getY(i)) / size;
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}
export type At = [number, number, number];
export function put(to: Object3D, g: BufferGeometry, m: Material, [x, y, z]: At, shadow = true): Mesh {
  const mesh = new Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}
/** A box that stands on y. */
export const box = (to: Object3D, w: number, h: number, d: number, m: Material, [x, y, z]: At, shadow = true) => put(to, worldUv(new BoxGeometry(w, h, d)), m, [x, y + h / 2, z], shadow);
export const pole = (to: Object3D, r: number, h: number, m: Material, [x, y, z]: At, top = r, sides = 20) => put(to, new CylinderGeometry(top, r, h, sides), m, [x, y + h / 2, z]);
export const ground = (to: Object3D, m: Material, y = 0) => {
  const g = new BoxGeometry(90, 0.1, 90);
  return put(to, worldUv(g), m, [0, y - 0.05, -25], false);
};
/** Something that glows: added to the light behind it, never casts a shadow. */
export function shine(to: Object3D, w: number, h: number, color: string, alpha: number, at: At, map: Texture = dot()): Mesh {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color, map, transparent: true, opacity: alpha, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }));
  m.position.set(...at);
  to.add(m);
  return m;
}

// ---- a set being built ----
interface Build {
  back: Group;
  /** Between the camera and the figures; only in wide shots. */
  front: Group;
  moves: ((t: number) => void)[];
  rnd: () => number;
}
const WOOD = '#7b5232';
const DARK = '#3a2a20';
const IRON = '#3b3f4a';

function flame(b: Build, [x, y, z]: At, s = 1, light = 9) {
  const parts = [shine(b.back, 1.5 * s, 1.7 * s, '#ff7a1c', 0.5, [x, y, z]), shine(b.back, 0.34 * s, 0.62 * s, '#ffb13b', 1, [x, y, z + 0.01]), shine(b.back, 0.18 * s, 0.36 * s, '#fff0b0', 1, [x, y - 0.06 * s, z + 0.02])];
  const lamp = light ? new PointLight('#ff9a45', light, 9, 1.8) : undefined;
  if (lamp) (lamp.position.set(x * 0.86, y + 0.1, z + 0.5), b.back.add(lamp));
  b.moves.push((t) => {
    const f = 1 + 0.07 * Math.sin(t * 9 + x * 5) + 0.05 * Math.sin(t * 15.3 + z * 3);
    parts.forEach((p, i) => i && p.scale.set(2 - f, f, 1));
    if (lamp) lamp.intensity = light * f;
  });
}
const torch = (b: Build, x: number, y: number, z: number) => {
  const stick = pole(b.back, 0.045, 0.6, mat(WOOD), [x, y - 0.6, z], 0.07);
  stick.rotation.z = x > 0 ? 0.24 : -0.24;
  flame(b, [x - Math.sign(x) * 0.08, y + 0.16, z], 0.9);
};
const barrel = (to: Object3D, [x, y, z]: At, s = 1) => {
  put(to, new CylinderGeometry(0.34 * s, 0.34 * s, 0.9 * s, 18), mat('#8a5a32', 'plank'), [x, y + 0.45 * s, z]).scale.set(1, 1, 1);
  for (const h of [0.14, 0.45, 0.76]) put(to, new TorusGeometry(0.35 * s, 0.025 * s, 8, 24), mat(IRON, undefined, 0.45, 0.7), [x, y + h * s, z]).rotation.x = Math.PI / 2;
};
const column = (to: Object3D, x: number, z: number, h: number, m: Material, r = 0.3) => {
  pole(to, r, h - 0.4, m, [x, 0.2, z], r * 0.86, 24);
  box(to, r * 2.8, 0.2, r * 2.8, m, [x, 0, z]);
  box(to, r * 2.8, 0.22, r * 2.8, m, [x, h - 0.22, z]);
};
const table = (to: Object3D, [x, y, z]: At, w: number, d = 0.8) => {
  box(to, w, 0.1, d, mat(WOOD, 'plank'), [x, y + 0.78, z]);
  for (const k of [-1, 1]) for (const j of [-1, 1]) box(to, 0.1, 0.78, 0.1, mat(DARK), [x + k * (w / 2 - 0.12), y, z + j * (d / 2 - 0.1)]);
};
function shelf(b: Build, x: number, y: number, z: number, w: number, what: 'books' | 'jars') {
  box(b.back, w, 0.07, 0.36, mat(DARK, 'plank'), [x, y, z]);
  for (let at = -w / 2 + 0.1; at < w / 2 - 0.08; ) {
    const s = 0.09 + b.rnd() * 0.08;
    const col = ['#a63d35', '#2f5d8a', '#d3a63f', '#3f7f5f', '#7b4f93', '#e6d9b8'][Math.floor(b.rnd() * 6)];
    if (what === 'books') box(b.back, s, 0.3 + b.rnd() * 0.14, 0.24, mat(col), [x + at + s / 2, y + 0.07, z]);
    else pole(b.back, s * 0.75, 0.2 + b.rnd() * 0.16, mat(col, undefined, 0.15), [x + at + s / 2, y + 0.07, z], s * 0.5, 14);
    at += s * (what === 'books' ? 1.06 : 2.1);
  }
}
const banner = (to: Object3D, x: number, y: number, z: number, col: string, h = 1.7) => {
  put(to, new BoxGeometry(0.72, h, 0.03), mat(col), [x, y - h / 2, z]);
  put(to, new BoxGeometry(0.9, 0.06, 0.08), mat('#c9a04a', undefined, 0.4, 0.6), [x, y, z]);
  put(to, new CylinderGeometry(0.2, 0.2, 0.02, 20), mat('#e9c65a', undefined, 0.4, 0.5), [x, y - h * 0.45, z + 0.03]).rotation.x = Math.PI / 2;
};
const rock = (b: Build, to: Object3D, [x, y, z]: At, s: number, col = '#5c6270') => {
  const g = new IcosahedronGeometry(s, 2);
  const p = g.getAttribute('position');
  const [a, d] = [b.rnd() * 9, b.rnd() * 9];
  // The same bump for the same corner, so the faces stay closed.
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i) / s, p.getY(i) / s, p.getZ(i) / s];
    const k = 1 + 0.16 * Math.sin(px * 4 + a) * Math.cos(pz * 5 + d) + 0.12 * Math.sin(py * 6 + a);
    p.setXYZ(i, p.getX(i) * k * 1.25, p.getY(i) * k * 0.72, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  put(to, worldUv(g, 1.8), mat(col, 'earth', 0.95), [x, y, z]).rotation.y = b.rnd() * 6;
};
const pine = (b: Build, x: number, z: number, s: number, col = '#24503c') => {
  pole(b.back, 0.13 * s, 1.2 * s, mat(DARK), [x, 0, z]);
  for (let i = 0; i < 4; i++) put(b.back, new ConeGeometry((1.15 - i * 0.24) * s, 1.25 * s, 14), mat(col, 'earth'), [x, (1.35 + i * 0.68) * s, z]);
};
const oak = (b: Build, x: number, z: number, s: number, col = '#4f8a43') => {
  pole(b.back, 0.16 * s, 1.7 * s, mat('#5a3f2a'), [x, 0, z], 0.1 * s);
  for (const [dx, dy, dz, r] of [[0, 2.3, 0, 0.95], [-0.6, 1.9, 0.2, 0.65], [0.62, 2, -0.1, 0.7], [0.1, 2.85, 0, 0.62]]) put(b.back, new IcosahedronGeometry(r * s, 2), mat(col, 'earth'), [x + dx * s, dy * s, z + dz * s]);
};
const house = (b: Build, x: number, z: number, w: number, h: number, d: number, wall: string, roof: string, night = false) => {
  box(b.back, w, h, d, mat(wall, 'plaster'), [x, 0, z]);
  const top = put(b.back, new CylinderGeometry(1, 1, d + 0.5, 3), mat(roof, 'brick'), [x, h + w * 0.23, z]);
  top.rotation.set(-Math.PI / 2, 0, 0);
  top.rotation.order = 'YXZ';
  top.scale.set(w * 0.66, 1, w * 0.48);
  top.rotation.y = 0;
  const beam = mat(DARK);
  const inner = -Math.sign(x || 1);
  // Beams and windows on the side of the street and on the front.
  for (const at of [0.02, h * 0.5, h - 0.14]) (box(b.back, w + 0.06, 0.13, 0.08, beam, [x, at, z + d / 2]), box(b.back, 0.08, 0.13, d + 0.06, beam, [x + (inner * w) / 2, at, z]));
  for (const k of [-0.5, 0.5]) box(b.back, 0.13, h, 0.1, beam, [x + k * w, 0, z + d / 2]);
  const pane = night ? lit('#ffc15a', 1.5) : mat('#35506b', undefined, 0.2);
  for (const y of [h * 0.18, h * 0.64]) {
    for (const k of [-0.24, 0.24]) (box(b.back, 0.5, 0.66, 0.05, beam, [x + k * w, y, z + d / 2 + 0.03]), box(b.back, 0.38, 0.54, 0.05, pane, [x + k * w, y + 0.06, z + d / 2 + 0.05], false));
    for (const k of [-0.25, 0.25]) (box(b.back, 0.05, 0.66, 0.5, beam, [x + inner * (w / 2 + 0.03), y, z + k * d]), box(b.back, 0.05, 0.54, 0.38, pane, [x + inner * (w / 2 + 0.05), y + 0.06, z + k * d], false));
  }
};
const hill = (b: Build, x: number, z: number, r: number, h: number, col: string) => put(b.back, worldUv(new SphereGeometry(1, 40, 20), 0.4), mat(col, 'earth'), [x, -0.2, z], false).scale.set(r, h, r * 0.6);

/** Rolling water. The part in front of the figures goes on the front layer, so somebody can stand in it. */
function water(b: Build, to: Object3D, y: number, from: number, till: number, col = '#1c5a80', wild = 1) {
  const [nx, nz] = [70, Math.max(8, Math.round((till - from) * 2.4))];
  const g = new PlaneGeometry(46, till - from, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, (from + till) / 2);
  const m = new Mesh(g, new MeshStandardMaterial({ color: col, roughness: 0.34, metalness: 0.1 }));
  m.position.y = y;
  m.receiveShadow = true;
  to.add(m);
  const [p, n] = [g.getAttribute('position') as BufferAttribute, g.getAttribute('normal') as BufferAttribute];
  const waves = [[0.9, 0.35, 0.075, 1.5], [-0.5, 1.3, 0.05, 2.1], [2.3, 0.9, 0.022, 3], [1.1, -2.9, 0.018, 2.6], [4.1, 3.3, 0.008, 4.2]];
  b.moves.push((t) => {
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      let [h, dx, dz] = [0, 0, 0];
      for (const [kx, kz, a, w] of waves) {
        const f = kx * x + kz * z + w * t;
        h += a * wild * Math.sin(f);
        dx += a * wild * kx * Math.cos(f);
        dz += a * wild * kz * Math.cos(f);
      }
      p.setY(i, h);
      const l = Math.hypot(dx, 1, dz);
      n.setXYZ(i, -dx / l, 1 / l, -dz / l);
    }
    p.needsUpdate = n.needsUpdate = true;
  });
}
/** Dust, snow or sparks that drift; the place follows from the time, so every picture can be made again. */
function drift(b: Build, count: number, color: string, size: number, speed: At, alpha = 0.7) {
  const at = Array.from({ length: count }, () => [b.rnd() * 9 - 4.5, b.rnd() * 7, b.rnd() * 13 - 6, b.rnd() * 6]);
  const g = new BufferGeometry();
  const p = new BufferAttribute(new Float32Array(count * 3), 3);
  g.setAttribute('position', p);
  const pts = new Points(g, new PointsMaterial({ color, size, map: dot(), transparent: true, opacity: alpha, depthWrite: false, blending: AdditiveBlending }));
  pts.frustumCulled = false;
  b.back.add(pts);
  const wrap = (v: number, n: number) => ((v % n) + n) % n;
  b.moves.push((t) => {
    at.forEach(([x, y, z, f], i) => p.setXYZ(i, wrap(x + 4.5 + speed[0] * t + 0.25 * Math.sin(t * 0.8 + f), 9) - 4.5, wrap(y + speed[1] * t, 7), wrap(z + 6 + speed[2] * t, 13) - 6));
    p.needsUpdate = true;
  });
}
/** Clouds of steam or smoke that rise and fade. */
function steam(b: Build, to: Object3D, [x, y, z]: At, color = '#c9d6e6', alpha = 0.14, high = 2.4, n = 7) {
  const puffs = Array.from({ length: n }, () => shine(to, 1, 1, color, 0, [x, y, z]));
  b.moves.push((t) => puffs.forEach((p, i) => {
    const k = (t * 0.16 + i / n) % 1;
    p.position.set(x + 0.5 * Math.sin(i * 2.4 + t * 0.4), y + high * k, z + 0.3 * Math.cos(i * 1.7));
    p.scale.setScalar(1 + 2.2 * k);
    (p.material as MeshBasicMaterial).opacity = alpha * Math.sin(k * Math.PI);
  }));
}

let beamTexture: Texture | undefined;
const beam = () =>
  (beamTexture ??= canvas(128, 256, (c) => {
    const down = c.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, 'rgb(255 255 255 / 0.95)');
    down.addColorStop(1, 'rgb(255 255 255 / 0)');
    c.fillStyle = down;
    c.fillRect(0, 0, 128, 256);
    c.globalCompositeOperation = 'destination-in';
    const across = c.createLinearGradient(0, 0, 128, 0);
    for (const [at, a] of [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]) across.addColorStop(at, `rgb(0 0 0 / ${a})`);
    c.fillStyle = across;
    c.fillRect(0, 0, 128, 256);
  }));

const skull = () => canvas(256, 256, (c) => {
  c.strokeStyle = c.fillStyle = '#efe9dc';
  c.lineWidth = 20;
  c.lineCap = 'round';
  c.beginPath();
  for (const k of [-1, 1]) (c.moveTo(128 - k * 96, 170), c.lineTo(128 + k * 96, 236));
  c.stroke();
  c.beginPath();
  c.ellipse(128, 92, 72, 68, 0, 0, 7);
  c.roundRect(88, 130, 80, 50, 12);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.beginPath();
  for (const x of [98, 158]) (c.moveTo(x + 20, 98), c.arc(x, 98, 20, 0, 7));
  c.moveTo(128, 116);
  c.lineTo(138, 136);
  c.lineTo(118, 136);
  for (const x of [108, 126, 144]) c.rect(x, 156, 5, 24);
  c.fill();
});

type Sky = 'day' | 'dusk' | 'night' | 'grey';
function paintSky(kind: Sky): CanvasTexture {
  return canvas(1100, 1120, (c) => {
    const rnd = random(5);
    // 10 pixels are one unit; the horizon is 160 pixels from the bottom.
    const g = c.createLinearGradient(0, 560, 0, 980);
    const [top, mid, low] = { day: ['#2f86d8', '#7cc3f2', '#e4f4fb'], dusk: ['#3f5aa0', '#e79a7c', '#ffdf9f'], night: ['#070d26', '#15264f', '#3d5f93'], grey: ['#5d6d80', '#8fa0b0', '#ccd5da'] }[kind];
    g.addColorStop(0, top);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, low);
    c.fillStyle = g;
    c.fillRect(0, 0, 1100, 1120);
    const ball = (x: number, y: number, r: number, col: string, halo: string) => {
      const h = c.createRadialGradient(x, y, r * 0.6, x, y, r * 6);
      h.addColorStop(0, halo);
      h.addColorStop(1, 'rgb(0 0 0 / 0)');
      c.fillStyle = h;
      c.fillRect(0, 0, 1100, 1120);
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    };
    if (kind === 'night') {
      for (let i = 0; i < 420; i++) {
        c.fillStyle = `rgb(255 255 255 / ${0.25 + rnd() * 0.7})`;
        const s = 0.5 + rnd() * 1.1;
        c.fillRect(rnd() * 1100, 420 + rnd() * 470, s, s);
      }
      ball(620, 822, 17, '#fdf6dc', 'rgb(190 215 255 / 0.5)');
      c.fillStyle = 'rgb(190 190 180 / 0.5)';
      for (const [x, y, r] of [[614, 818, 4], [627, 827, 3], [622, 813, 2.4]]) (c.beginPath(), c.arc(x, y, r, 0, 7), c.fill());
    }
    if (kind === 'day') ball(630, 800, 15, '#fffbe2', 'rgb(255 250 215 / 0.75)');
    if (kind === 'dusk') ball(480, 915, 24, '#fff0c0', 'rgb(255 205 120 / 0.85)');
    // Soft clouds: many see-through puffs with a lit top.
    const cloud = { day: '255 255 255', dusk: '255 190 160', night: '80 105 160', grey: '225 230 235' }[kind];
    for (let i = 0; i < 13; i++) {
      const [x, y, s] = [380 + rnd() * 360, 690 + rnd() * 210, 0.5 + rnd() * 0.8];
      for (let k = 0; k < 16; k++) {
        const [px, py, r] = [x + (rnd() - 0.5) * 110 * s, y + (rnd() - 0.5) * 16 * s, (10 + rnd() * 16) * s];
        const p = c.createRadialGradient(px, py, 0, px, py, r);
        p.addColorStop(0, `rgb(${cloud} / ${kind === 'night' ? 0.16 : 0.26})`);
        p.addColorStop(1, `rgb(${cloud} / 0)`);
        c.fillStyle = p;
        c.fillRect(px - r, py - r, 2 * r, 2 * r);
      }
    }
  });
}
const skies = new Map<Sky, Texture>();
const sky = (kind: Sky): Texture => {
  if (!skies.has(kind)) skies.set(kind, paintSky(kind));
  return skies.get(kind)!;
};

// ---- light ----
interface Light {
  sun: [string, number, At];
  fill: [string, string, number];
  fog: [string, number, number];
  mood: Mood;
}
const LIGHT: Record<'day' | 'dusk' | 'night' | 'grey' | 'warm' | 'cold' | 'bright' | 'cell', Light> = {
  day: { sun: ['#fff1d6', 3.4, [-4, 7, 6]], fill: ['#bfe0ff', '#8a7a5c', 1.5], fog: ['#cfe6f3', 24, 80], mood: { key: '255 240 205', lit: 0.2, shade: '40 60 110', dim: 0.2, rim: '255 250 225', dark: 0 } },
  dusk: { sun: ['#ffb36b', 3.6, [-6, 4, 5]], fill: ['#d6c2e0', '#a0745a', 2.3], fog: ['#f0b088', 18, 70], mood: { key: '255 186 110', lit: 0.36, shade: '64 32 96', dim: 0.32, rim: '255 210 140', dark: 0.06 } },
  night: { sun: ['#9dbcff', 2.1, [5, 7, 4]], fill: ['#5f80c8', '#232a44', 1.6], fog: ['#24395f', 14, 60], mood: { key: '160 195 255', lit: 0.26, shade: '12 18 60', dim: 0.46, rim: '185 210 255', dark: 0.2, right: true } },
  grey: { sun: ['#e8eef5', 2, [-4, 8, 5]], fill: ['#c5d2de', '#6b6a62', 1.7], fog: ['#b9c4cc', 12, 55], mood: { key: '235 242 250', lit: 0.14, shade: '40 50 70', dim: 0.28, rim: '240 246 255', dark: 0.04 } },
  warm: { sun: ['#ffcf96', 1.9, [-3, 6, 6]], fill: ['#d6a988', '#5a3c30', 1.45], fog: ['#4a2f28', 14, 40], mood: { key: '255 190 110', lit: 0.3, shade: '50 20 50', dim: 0.32, rim: '255 205 140', dark: 0.08 } },
  cold: { sun: ['#cfe0ff', 1.7, [-3, 7, 5]], fill: ['#93abd6', '#3a3f55', 1.9], fog: ['#27324a', 12, 36], mood: { key: '185 212 255', lit: 0.24, shade: '14 20 56', dim: 0.36, rim: '200 222 255', dark: 0.12 } },
  cell: { sun: ['#ffe3ae', 4.6, [-6, 7, 6]], fill: ['#d9d8f0', '#9a8468', 1.75], fog: ['#d8c49a', 24, 70], mood: { key: '255 232 180', lit: 0.18, shade: '60 40 90', dim: 0.24, rim: '255 246 215', dark: 0 } },
  bright: { sun: ['#fff4e2', 2.5, [-3, 7, 6]], fill: ['#e8e2d8', '#8a7a6a', 1.7], fog: ['#d9d2c8', 18, 50], mood: { key: '255 240 214', lit: 0.18, shade: '50 45 90', dim: 0.2, rim: '255 246 225', dark: 0 } },
};

// ---- rooms ----
interface Room {
  wall: Material;
  floor: Material;
  ceil?: Material;
  window?: { x: number; y: number; w: number; h: number; sky: Sky; bars?: boolean; round?: boolean; light: string };
  beams?: boolean;
}
function room(b: Build, r: Room) {
  const depth = 18;
  const mid = BACK + depth / 2;
  // Walls let the light through: it stands in for every lamp and window we do not see.
  box(b.back, 2 * W + 0.4, 0.1, depth, r.floor, [0, -0.1, mid], false);
  box(b.back, 2 * W + 0.4, HIGH, 0.2, r.wall, [0, 0, BACK - 0.1], false);
  for (const k of [-1, 1]) box(b.back, 0.2, HIGH, depth, r.wall, [k * (W + 0.1), 0, mid], false);
  box(b.back, 2 * W + 0.4, 0.1, depth, r.ceil ?? r.wall, [0, HIGH, mid], false);
  for (const k of [-1, 1]) box(b.back, 0.06, 0.2, depth, mat(DARK), [k * (W - 0.03), 0, mid], false);
  if (r.beams) for (let z = BACK + 0.8; z < 7; z += 1.7) box(b.back, 2 * W, 0.26, 0.26, mat('#4d3322', 'plank'), [0, HIGH - 0.26, z], false);
  const v = r.window;
  if (!v) return;
  const frame = mat('#6d6862', 'earth');
  box(b.back, v.w + 0.34, v.h + 0.34, 0.12, frame, [v.x, v.y - v.h / 2 - 0.17, BACK + 0.04], false);
  const pane = new Mesh(new PlaneGeometry(v.w, v.h), new MeshBasicMaterial({ map: sky(v.sky).clone(), fog: false, toneMapped: false }));
  const map = (pane.material as MeshBasicMaterial).map!;
  map.repeat.set(0.2, 0.2 * (v.h / v.w));
  map.offset.set(0.45, 0.17);
  map.needsUpdate = true;
  pane.position.set(v.x, v.y, BACK + 0.12);
  b.back.add(pane);
  if (v.bars) {
    for (let i = 1; i < 5; i++) pole(b.back, 0.035, v.h, mat(IRON, undefined, 0.5, 0.6), [v.x - v.w / 2 + (i * v.w) / 5, v.y - v.h / 2, BACK + 0.2], 0.035, 10);
  } else (box(b.back, 0.07, v.h, 0.05, mat(DARK), [v.x, v.y - v.h / 2, BACK + 0.15], false), box(b.back, v.w, 0.07, 0.05, mat(DARK), [v.x, v.y, BACK + 0.15], false));
  box(b.back, v.w + 0.5, 0.12, 0.34, frame, [v.x, v.y - v.h / 2 - 0.22, BACK + 0.14], false);
  // Light that falls in: a few beams and a patch on the floor.
  for (const k of [-0.28, 0, 0.28]) {
    const s = shine(b.back, v.w * 0.5, 5.6, v.light, 0.2, [v.x + k * v.w - v.x * 0.35, v.y * 0.5, BACK + 1.9], beam());
    s.rotation.set(-0.72, 0, v.x * 0.14);
  }
  const patch = shine(b.back, v.w * 2.1, 2.4, v.light, 0.34, [v.x * 0.4, 0.015, BACK + 3.1]);
  patch.rotation.x = -Math.PI / 2;
  drift(b, 90, v.light, 0.035, [0.05, 0.04, 0.02], 0.55);
}
/** A window behind the camera that nobody sees: it only cuts the sun into slanted patches with bars in them. */
const gobo = (b: Build) => {
  const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const g = new Group();
  g.position.set(-3.55, 5.4, 1.1);
  g.lookAt(0, 1.25, -2.4);
  for (const [w, h, x, y] of [[5, 1.5, 0, 1.95], [5, 1.4, 0, -1.9], [1.1, 2.6, -1.95, 0], [1.1, 2.6, 1.95, 0], [0.16, 2.6, 0, 0], [0.05, 2.6, -0.75, 0], [0.05, 2.6, 0.75, 0], [3, 0.1, 0, 0]]) put(g, new BoxGeometry(w, h, 0.05), unseen, [x, y, 0]);
  b.back.add(g);
};
const bars = (b: Build, z: number) => {
  const iron = mat('#4a505e', undefined, 0.42, 0.75);
  // Open in the middle, so the bars never stand before a face for long.
  for (const x of [-2.3, -1.95, 1.95, 2.3]) pole(b.front, 0.045, HIGH, iron, [x, 0, z], 0.045, 14);
  for (const y of [0.35, 3.3]) for (const k of [-1, 1]) box(b.front, 1.4, 0.08, 0.08, iron, [k * 2.6, y, z]);
};

// ---- outside ----
function outside(b: Build, kind: Sky, floor?: Material) {
  const s = new Mesh(new PlaneGeometry(110, 112), new MeshBasicMaterial({ map: sky(kind), fog: false, toneMapped: false }));
  s.position.set(0, 40, -58);
  b.back.add(s);
  if (floor) ground(b.back, floor);
}
/** Tufts, stones or snow heaps near the camera. */
const scatter = (b: Build, n: number, make: (x: number, z: number) => void, near = 2.6) => {
  for (let i = 0; i < n; i++) make((i % 2 ? 1 : -1) * (near + b.rnd() * 5), 1.5 - b.rnd() * 17);
};
const grassTuft = (b: Build, to: Object3D, x: number, z: number, col = '#5d9447') => {
  for (let i = 0; i < 5; i++) put(to, new ConeGeometry(0.035, 0.34 + b.rnd() * 0.3, 5), mat(col), [x + (b.rnd() - 0.5) * 0.3, 0.15, z + (b.rnd() - 0.5) * 0.3]).rotation.z = (b.rnd() - 0.5) * 0.7;
};
const deck = (b: Build) => {
  box(b.back, 6.4, 0.2, 15, mat('#a87647', 'plank'), [0, -0.2, 3.4], false);
  for (const y of [0.55, 1.05]) box(b.back, 6.4, 0.1, 0.12, mat(DARK), [0, y, -3.6]);
  for (let x = -3; x <= 3; x += 0.75) box(b.back, 0.1, 1.05, 0.1, mat(WOOD), [x, 0, -3.6]);
};
const sail = (b: Build, stripe: string) => {
  pole(b.back, 0.14, 8, mat(WOOD), [0.2, 0, -2.2], 0.1);
  for (let i = 0; i < 6; i++) put(b.back, worldUv(new CylinderGeometry(3, 3, 0.67, 24, 1, true, Math.PI - 0.42, 0.84), 3), new MeshStandardMaterial({ color: i % 2 ? stripe : '#efe4cc', roughness: 1, side: DoubleSide }), [0.2 - 1.65 + i * 0.66, 4.4, 0.6]).rotation.z = Math.PI / 2;
};

type Maker = (b: Build) => Light;
const SETS: Record<SfSet3d, Maker> = {
  prison_cell: (b) => {
    room(b, { wall: mat('#e6cf9f', 'plaster'), floor: mat('#a89a86', 'tile', 0.6), ceil: mat('#e9ddc0'), window: { x: 0.75, y: 3.05, w: 1.05, h: 1.05, sky: 'day', bars: true, light: '#ffe2a6' } });
    // Painted halfway up, with pipes and a lamp, like a real old prison.
    const paint = mat('#5f9a8f', 'plaster');
    box(b.back, 2 * W, 1.45, 0.04, paint, [0, 0, BACK], false);
    for (const k of [-1, 1]) box(b.back, 0.04, 1.45, 18, paint, [k * W, 0, BACK + 9], false);
    box(b.back, 2 * W, 0.07, 0.07, mat('#3f6f68'), [0, 1.45, BACK + 0.02], false);
    for (const y of [4.1, 4.32]) put(b.back, new CylinderGeometry(0.06, 0.06, 2 * W, 14), mat('#b5532f', undefined, 0.5, 0.4), [0, y, BACK + 0.2]).rotation.z = Math.PI / 2;
    pole(b.back, 0.06, 4.1, mat('#b5532f', undefined, 0.5, 0.4), [2.1, 0, BACK + 0.2], 0.06, 14);
    pole(b.back, 0.02, 0.7, mat(IRON), [-0.5, HIGH - 0.7, -1.8]);
    put(b.back, new ConeGeometry(0.36, 0.26, 24, 1, true), mat('#2f5f57', undefined, 0.4, 0.4), [-0.5, HIGH - 0.75, -1.8]);
    // The door of the cell on the right, a stool and a bucket.
    box(b.back, 0.1, 2.7, 1.35, mat('#6d7f8c', undefined, 0.5, 0.5), [W - 0.06, 0, -1.2]);
    for (const y of [0.4, 1.3, 2.3]) box(b.back, 0.05, 0.1, 1.35, mat('#4a5a66', undefined, 0.5, 0.5), [W - 0.13, y, -1.2]);
    pole(b.back, 0.2, 0.06, mat(WOOD, 'plank'), [1.35, 0.55, -2.9], 0.2);
    for (const [x, z] of [[-0.13, 0], [0.13, 0.08], [0, -0.14]]) pole(b.back, 0.025, 0.56, mat(WOOD), [1.35 + x, 0, -2.9 + z], 0.025, 8);
    pole(b.back, 0.16, 0.34, mat('#8d99a3', undefined, 0.35, 0.7), [-0.75, 0, -3.6], 0.22);
    // Bed, blanket, sink and scratches that count the days.
    box(b.back, 1.05, 0.12, 2.1, mat(IRON, undefined, 0.5, 0.6), [-1.75, 0.55, -2.8]);
    box(b.back, 0.98, 0.18, 2.04, mat('#b9b3a4', 'plaster'), [-1.75, 0.67, -2.8]);
    box(b.back, 1, 0.1, 1.2, mat('#5b6d84', 'plaster'), [-1.75, 0.83, -2.4]);
    for (const z of [-3.7, -1.9]) box(b.back, 0.06, 0.6, 0.06, mat(IRON), [-1.28, 0, z]);
    box(b.back, 0.6, 0.2, 0.42, mat('#dfe4e6', undefined, 0.25), [1.95, 0.95, -3.4]);
    pole(b.back, 0.05, 0.95, mat('#9aa1a8', undefined, 0.3, 0.7), [2.05, 0, -3.4]);
    for (let i = 0; i < 14; i++) box(b.back, 0.022, 0.24, 0.02, mat('#5a4a38'), [-0.9 + i * 0.075 + Math.floor(i / 5) * 0.09, 1.95, BACK + 0.01], false);
    bars(b, 3.1);
    gobo(b);
    return LIGHT.cell;
  },
  dungeon: (b) => {
    room(b, { wall: mat('#c9b79a', 'stone'), floor: mat('#a08d78', 'cobble', 0.7), window: { x: 0.2, y: 3.4, w: 0.95, h: 0.7, sky: 'day', bars: true, light: '#ffe2a6' } });
    torch(b, -W + 0.2, 2.4, -2.4);
    torch(b, W - 0.2, 2.4, -2.4);
    barrel(b.back, [1.75, 0, -3.5]);
    barrel(b.back, [1.2, 0, -3.75], 0.8);
    for (const x of [-1.5, -0.9]) for (let i = 0; i < 7; i++) put(b.back, new TorusGeometry(0.07, 0.02, 6, 12), mat(IRON, undefined, 0.4, 0.8), [x, 2.7 - i * 0.12, BACK + 0.08]).rotation.y = i % 2 ? 0 : Math.PI / 2;
    drift(b, 26, '#ffab4a', 0.05, [0.06, 0.3, 0.05], 0.8);
    gobo(b);
    return LIGHT.cell;
  },
  crypt: (b) => {
    room(b, { wall: mat('#8f8a80', 'stone'), floor: mat('#746d66', 'cobble', 0.7) });
    for (const z of [-3, -0.6, 1.8]) for (const k of [-1, 1]) column(b.back, k * 1.95, z, HIGH, mat('#a39b8c', 'earth'), 0.24);
    box(b.back, 1.9, 0.9, 1, mat('#d8d2c6', 'marble', 0.4), [0, 0, -3.1]);
    box(b.back, 2.1, 0.16, 1.2, mat('#eae5da', 'marble', 0.35), [0, 0.9, -3.1]);
    for (const x of [-1.3, 1.3]) (pole(b.back, 0.07, 1.1, mat('#d8b04a', undefined, 0.35, 0.7), [x, 0, -3.3]), flame(b, [x, 1.36, -3.3], 0.55, 5));
    steam(b, b.back, [0, 0, -1.6], '#8fa8c8', 0.09, 0.8);
    return LIGHT.warm;
  },
  throne_room: (b) => {
    room(b, { wall: mat('#8a6a72', 'stone'), floor: mat('#b9a28c', 'marble', 0.35), window: { x: 0, y: 3.35, w: 1.3, h: 1.7, sky: 'dusk', light: '#ffcf8a' } });
    box(b.back, 1.5, 0.03, 15, mat('#a3263a', 'plaster'), [0, 0, 3.4], false);
    box(b.back, 2.5, 0.22, 1.5, mat('#9b8874', 'marble', 0.4), [0, 0, -3.4]);
    const gold = mat('#e0b23c', undefined, 0.3, 0.75);
    box(b.back, 1.1, 0.6, 0.8, gold, [0, 0.22, -3.6]);
    box(b.back, 1.1, 2, 0.2, gold, [0, 0.22, -4]);
    box(b.back, 0.86, 1.4, 0.06, mat('#8e1f33'), [0, 0.86, -3.88]);
    for (const x of [-0.5, 0.5]) put(b.back, new SphereGeometry(0.13, 16, 12), gold, [x, 2.32, -4]);
    for (const z of [-2.9, 0.2]) for (const k of [-1, 1]) column(b.back, k * 1.98, z, HIGH, mat('#cbb79f', 'earth'), 0.22);
    for (const k of [-1, 1]) banner(b.back, k * 1.45, 3.9, BACK + 0.14, k > 0 ? '#274b86' : '#a3263a');
    return LIGHT.warm;
  },
  feast_hall: (b) => {
    room(b, { wall: mat('#7a5636', 'plank'), floor: mat('#8d6440', 'plank'), ceil: mat('#4a3122', 'plank'), beams: true });
    table(b.back, [0, 0, -2.9], 3.6, 0.9);
    for (const [x, col] of [[-1.3, '#c98d4a'], [-0.5, '#a63d35'], [0.4, '#d9b65a'], [1.2, '#7f9b4a']] as const) (pole(b.back, 0.26, 0.05, mat('#c9b27a', undefined, 0.4, 0.5), [x, 0.88, -2.8]), put(b.back, new SphereGeometry(0.17, 16, 12), mat(col), [x, 1.03, -2.8]));
    for (const k of [-1, 1]) (put(b.back, new CylinderGeometry(0.42, 0.42, 0.08, 28), mat(k > 0 ? '#2f5d8a' : '#a63d35'), [k * 1.3, 2.9, BACK + 0.08]).rotation.x = Math.PI / 2, torch(b, k * (W - 0.2), 2.5, -1.4));
    flame(b, [0, 1.5, -4], 0.8, 8);
    drift(b, 30, '#ffab4a', 0.05, [0.05, 0.35, 0.05], 0.8);
    return LIGHT.warm;
  },
  tavern: (b) => {
    room(b, { wall: mat('#c79a68', 'plaster'), floor: mat('#8d6440', 'plank'), ceil: mat('#5a3c28', 'plank'), beams: true, window: { x: -1.1, y: 2.75, w: 1, h: 1.1, sky: 'dusk', light: '#ffc27a' } });
    shelf(b, 0.95, 2.6, BACK + 0.2, 2, 'jars');
    shelf(b, 0.95, 2.05, BACK + 0.2, 2, 'jars');
    box(b.back, 2.2, 1.05, 0.5, mat(WOOD, 'plank'), [1, 0, -3.2]);
    box(b.back, 2.3, 0.1, 0.66, mat('#a87647', 'plank', 0.5), [1, 1.05, -3.2]);
    barrel(b.back, [-1.85, 0, -3.5], 1.15);
    barrel(b.back, [-1.2, 0, -3.75], 0.9);
    table(b.front, [1.45, 0, 3.4], 1, 0.7);
    pole(b.front, 0.1, 0.26, mat('#c9a04a', undefined, 0.35, 0.6), [1.14, 0.88, 3.4]);
    pole(b.back, 0.01, 1, mat(DARK), [0, HIGH - 1.2, -1.6]);
    flame(b, [0, HIGH - 1.3, -1.6], 0.6, 11);
    return LIGHT.warm;
  },
  office: (b) => {
    room(b, { wall: mat('#6f8a7a', 'plaster'), floor: mat('#8d6440', 'plank'), window: { x: 0.95, y: 2.7, w: 1.3, h: 1.6, sky: 'day', light: '#fff0c9' } });
    for (const y of [1.2, 1.85, 2.5, 3.15]) shelf(b, -1.2, y, BACK + 0.22, 1.9, 'books');
    for (const x of [-2.2, -0.22]) box(b.back, 0.08, 3.7, 0.4, mat(DARK, 'plank'), [x, 0, BACK + 0.22]);
    table(b.back, [0.9, 0, -2.9], 1.7);
    box(b.back, 0.5, 0.05, 0.36, mat('#f3ead2'), [0.8, 0.88, -2.9]);
    pole(b.back, 0.07, 0.14, mat('#23304a', undefined, 0.2), [1.3, 0.88, -2.9]);
    put(b.back, new SphereGeometry(0.24, 24, 16), mat('#4a88a8', 'earth'), [-1.75, 0.98, -2.7]);
    pole(b.back, 0.14, 0.72, mat(WOOD), [-1.75, 0, -2.7], 0.04);
    return LIGHT.bright;
  },
  laboratory: (b) => {
    room(b, { wall: mat('#9a8468', 'brick'), floor: mat('#7f6a55', 'cobble', 0.7), window: { x: -0.9, y: 2.9, w: 1.1, h: 1.3, sky: 'dusk', light: '#ffc27a' }, beams: true });
    shelf(b, 1.1, 2.75, BACK + 0.2, 2, 'jars');
    shelf(b, 1.1, 2.15, BACK + 0.2, 2, 'books');
    table(b.back, [0.4, 0, -3], 2.9);
    for (const [x, col] of [[-0.6, '#59d08a'], [0.3, '#f0b23c'], [1.2, '#9a6be0']] as const) {
      put(b.back, new SphereGeometry(0.2, 20, 14), mat(col, undefined, 0.08), [x, 1.08, -2.9]);
      pole(b.back, 0.06, 0.3, mat('#dfeaf0', undefined, 0.1), [x, 1.22, -2.9]);
      steam(b, b.back, [x, 1.5, -2.9], col, 0.12, 1.2, 4);
    }
    return LIGHT.warm;
  },
  navy_office: (b) => {
    room(b, { wall: mat('#dfe7ea', 'tile', 0.3), floor: mat('#8fa0ab', 'tile', 0.25), ceil: mat('#eef2f3', 'plaster'), window: { x: 0.9, y: 2.8, w: 1.3, h: 1.3, sky: 'day', light: '#fff6dd' } });
    table(b.back, [-1.1, 0, -3.1], 1.7);
    box(b.back, 0.9, 1.2, 0.04, mat('#f3ead2'), [-1.1, 2, BACK + 0.03]);
    box(b.back, 0.7, 0.12, 0.05, mat('#2f5d8a'), [-1.1, 2.95, BACK + 0.05]);
    for (const y of [2.3, 2.5, 2.7]) box(b.back, 0.6, 0.05, 0.05, mat('#8a94a0'), [-1.1, y, BACK + 0.05]);
    return LIGHT.bright;
  },
  courtroom: (b) => {
    room(b, { wall: mat('#8d6444', 'plank'), floor: mat('#b8a48c', 'marble', 0.35), window: { x: -1.2, y: 3.2, w: 1, h: 1.7, sky: 'day', light: '#ffecc0' } });
    box(b.back, 3.2, 1.5, 0.8, mat('#6b4529', 'plank', 0.5), [0.3, 0, -3.5]);
    box(b.back, 3.4, 0.14, 1, mat('#8d6444', 'plank', 0.4), [0.3, 1.5, -3.5]);
    box(b.back, 0.9, 1.5, 0.12, mat('#8e1f33'), [0.3, 1.64, -4]);
    const gold = mat('#e0b23c', undefined, 0.3, 0.75);
    pole(b.back, 0.03, 0.8, gold, [1.2, 1.64, -3.4]);
    box(b.back, 0.8, 0.04, 0.04, gold, [1.2, 2.4, -3.4]);
    for (const k of [-0.36, 0.36]) pole(b.back, 0.04, 0.06, gold, [1.2 + k, 2.05, -3.4], 0.16);
    return LIGHT.bright;
  },
  church: (b) => {
    room(b, { wall: mat('#cfc3ac', 'stone'), floor: mat('#a89a86', 'marble', 0.35) });
    // A rose window in colours, with its light on the floor.
    const glass = ['#e2574c', '#f0b23c', '#4a9ad8', '#5cb87a', '#9a6be0'];
    const rose = put(b.back, new CylinderGeometry(0.95, 0.95, 0.1, 36), mat('#8a7f6c'), [0, 3.4, BACK + 0.02], false);
    rose.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      put(b.back, new CylinderGeometry(0.2, 0.2, 0.05, 20), lit(glass[i % 5], 1.35), [Math.cos(a) * 0.63, 3.4 + Math.sin(a) * 0.63, BACK + 0.1], false).rotation.x = Math.PI / 2;
      if (i < 5) shine(b.back, 1.2, 1.2, glass[i], 0.4, [-1 + i * 0.5, 0.015, BACK + 2.6 + (i % 2) * 0.5]).rotation.x = -Math.PI / 2;
    }
    put(b.back, new CylinderGeometry(0.32, 0.32, 0.05, 24), lit('#fff0c0', 1.4), [0, 3.4, BACK + 0.1], false).rotation.x = Math.PI / 2;
    for (const k of [-0.5, 0, 0.5]) shine(b.back, 0.9, 5.8, '#ffe2a8', 0.17, [k, 1.8, BACK + 1.9], beam()).rotation.set(-0.72, 0, k * 0.3);
    box(b.back, 1.7, 1, 0.7, mat('#efe6d2', 'marble', 0.4), [0, 0, -3.6]);
    const gold = mat('#e0b23c', undefined, 0.3, 0.75);
    (box(b.back, 0.07, 0.8, 0.07, gold, [0, 1, -3.6]), box(b.back, 0.44, 0.07, 0.07, gold, [0, 1.48, -3.6]));
    for (const z of [-2.7, 0, 2.7]) for (const k of [-1, 1]) column(b.back, k * 1.98, z, HIGH, mat('#dccfb6', 'earth'), 0.22);
    drift(b, 80, '#ffe2a8', 0.035, [0.05, 0.04, 0.02], 0.55);
    return LIGHT.bright;
  },
  stable: (b) => {
    room(b, { wall: mat('#94683f', 'plank'), floor: mat('#c9a052', 'earth'), ceil: mat('#5a3c28', 'plank'), beams: true, window: { x: 0.8, y: 2.9, w: 1.2, h: 0.9, sky: 'day', light: '#ffe2a0' } });
    for (const [x, z] of [[-1.7, -3.4], [-0.9, -3.7], [-1.4, -3.5]]) box(b.back, 0.9, 0.55, 0.6, mat('#dcb45a', 'earth'), [x, x === -1.4 ? 0.55 : 0, z]).rotation.y = x * 0.3;
    for (const y of [0.55, 1.05]) box(b.back, 2.2, 0.12, 0.08, mat(WOOD, 'plank'), [1.3, y, -2.9]);
    barrel(b.back, [2, 0, -2.4], 0.8);
    return LIGHT.warm;
  },
  ship_cabin: (b) => {
    room(b, { wall: mat('#e3d8c0', 'plank'), floor: mat('#7d2f36', 'plaster'), ceil: mat('#f1ead9', 'plaster') });
    for (const x of [-1.05, 1.05]) {
      put(b.back, new TorusGeometry(0.42, 0.08, 12, 32), mat('#d0a040', undefined, 0.3, 0.8), [x, 2.6, BACK + 0.06]);
      const pane = put(b.back, new CylinderGeometry(0.4, 0.4, 0.03, 32), lit('#8fc6e8', 1.1), [x, 2.6, BACK + 0.03], false);
      pane.rotation.x = Math.PI / 2;
    }
    box(b.back, 1.7, 0.7, 1, mat(WOOD, 'plank', 0.5), [-1.4, 0, -3.5]);
    box(b.back, 1.66, 0.2, 0.96, mat('#f3f0e8', 'plaster'), [-1.4, 0.7, -3.5]);
    table(b.back, [1.4, 0, -3.4], 1.3, 0.6);
    pole(b.back, 0.12, 0.3, lit('#ffd890', 1.5), [1.4, 0.95, -3.4], 0.08);
    b.moves.push((t) => (b.back.rotation.z = 0.012 * Math.sin(t * 0.9)));
    return LIGHT.bright;
  },
  street: (b) => {
    outside(b, 'dusk', mat('#8b8078', 'cobble', 0.75));
    const walls = ['#e2c99a', '#d99f74', '#cfd0b4', '#c98d7a', '#e8dcc0'];
    for (let i = 0; i < 7; i++) for (const k of [-1, 1]) house(b, k * (3.55 + (i % 2) * 0.15), 1.5 - i * 3.5, 2.6, 3.4 + b.rnd() * 1.3, 3.1, walls[(i * 2 + (k > 0 ? 1 : 0)) % 5], i % 2 ? '#8e4636' : '#6d4a52', true);
    box(b.back, 2, 9, 2, mat('#b3a68e', 'stone'), [0.4, 0, -27]);
    put(b.back, new ConeGeometry(1.7, 3.6, 4), mat('#5d4a63', 'brick'), [0.4, 10.8, -27]).rotation.y = Math.PI / 4;
    barrel(b.back, [1.9, 0, -1.6], 0.9);
    barrel(b.front, [-1.28, 0, 3.6], 0.95);
    return LIGHT.dusk;
  },
  village: (b) => {
    outside(b, 'day', mat('#86a85c', 'earth'));
    box(b.back, 2.6, 0.02, 40, mat('#c9a878', 'earth'), [0, 0, -10], false);
    for (const [x, z, s] of [[-3.7, -3.5, 1], [3.8, -5.5, 1.1], [-4.4, -10, 1.2], [4.6, -12.5, 1.1], [-3.2, -18, 1.1]] as const) house(b, x, z, 2.7 * s, 2.3 * s, 2.6 * s, ['#efe0bd', '#e3b98c', '#d8d6b8'][Math.abs(Math.round(z)) % 3], '#a8743c');
    for (const [x, z, s] of [[2.6, -1.6, 0.8], [-2.7, -7, 1], [6.4, -9, 1.4], [-7, -14, 1.6], [2.8, -17, 1.2]]) oak(b, x, z, s);
    hill(b, -10, -40, 18, 6, '#7fa865');
    hill(b, 12, -46, 22, 9, '#8fb487');
    scatter(b, 26, (x, z) => grassTuft(b, b.back, x * 0.75, z));
    grassTuft(b, b.front, -1.05, 3.9);
    grassTuft(b, b.front, 1.1, 4.1);
    return LIGHT.day;
  },
  market: (b) => {
    outside(b, 'day', mat('#b5a792', 'cobble', 0.8));
    for (const [x, z, c1] of [[-2.35, -2.6, '#c8443a'], [2.35, -2.9, '#2f6fa8'], [-2.4, -6.6, '#3f8f5f'], [2.4, -7, '#c8443a']] as const) {
      for (const k of [-1, 1]) for (const j of [-0.5, 0.6]) pole(b.back, 0.05, 2.3, mat(WOOD), [x + k * 0.95, 0, z + j]);
      for (let i = 0; i < 6; i++) box(b.back, 0.36, 0.06, 1.6, mat(i % 2 ? '#f3ead2' : c1), [x - 0.9 + i * 0.36, 2.35, z]).rotation.x = 0.2;
      box(b.back, 2, 0.8, 0.8, mat(WOOD, 'plank'), [x, 0, z]);
      for (let i = 0; i < 18; i++) put(b.back, new SphereGeometry(0.1, 12, 8), mat(['#e2574c', '#f0a03c', '#8fb84a'][Math.floor(i / 6)]), [x - 0.8 + (i % 6) * 0.31, 0.88, z + 0.24 - Math.floor((i % 12) / 6) * 0.24]);
    }
    for (const [x, z] of [[-3.8, -12], [0, -17], [3.9, -13]]) house(b, x, z, 3.2, 4, 3, '#e2c99a', '#a8543c');
    barrel(b.front, [1.25, 0, 3.6], 0.9);
    return LIGHT.day;
  },
  castle: (b) => {
    outside(b, 'day', mat('#7fa05c', 'earth'));
    box(b.back, 2.4, 0.02, 40, mat('#c9b28c', 'earth'), [0, 0, -10], false);
    const stone = mat('#b3a994', 'stone');
    box(b.back, 11, 4.6, 1.4, stone, [0, 0, -15]);
    for (let x = -5.2; x <= 5.2; x += 1.05) box(b.back, 0.6, 0.6, 1.4, stone, [x, 4.6, -15]);
    for (const [x, h, r] of [[-5, 8.4, 1.5], [5, 7.6, 1.5], [-1.9, 6, 0.9], [1.9, 6, 0.9]]) {
      pole(b.back, r, h, stone, [x, 0, -14.6], r, 24);
      put(b.back, new ConeGeometry(r * 1.3, r * 2.1, 24), mat('#8e3f3a', 'brick'), [x, h + r, -14.6]);
      box(b.back, 0.3, 0.8, 0.3, mat('#2a2530'), [x, h * 0.62, -14.6 + r * 0.92], false);
    }
    put(b.back, new CylinderGeometry(1.1, 1.1, 0.2, 28), mat('#2a2018'), [0, 1.9, -14.25], false).rotation.x = Math.PI / 2;
    box(b.back, 2.2, 1.9, 0.2, mat('#2a2018'), [0, 0, -14.25], false);
    hill(b, -14, -48, 20, 10, '#86a889');
    hill(b, 12, -50, 22, 13, '#94b0a0');
    for (const [x, z, s] of [[-3.6, -4, 1], [4, -6, 1.2], [-6, -9, 1.3], [6.4, -11, 1.2]]) oak(b, x, z, s);
    scatter(b, 26, (x, z) => grassTuft(b, b.back, x * 0.75, z));
    grassTuft(b, b.front, 1.1, 3.9);
    return LIGHT.day;
  },
  battlefield: (b) => {
    outside(b, 'grey', mat('#7d6a4c', 'earth'));
    hill(b, -9, -26, 14, 5, '#6d7452');
    hill(b, 11, -32, 17, 7, '#7a8264');
    for (const [x, z, c] of [[-2.3, -3, '#a63d35'], [2.5, -4.5, '#2f5d8a'], [-3.4, -9, '#a63d35'], [3.6, -11, '#2f5d8a'], [0.4, -15, '#a63d35']] as const) {
      pole(b.back, 0.05, 3.8, mat(WOOD), [x, 0, z]);
      const flag = put(b.back, new PlaneGeometry(1.1, 0.8, 10, 1), new MeshStandardMaterial({ color: c, side: DoubleSide, roughness: 1 }), [x + 0.58, 3.3, z]);
      const p = flag.geometry.getAttribute('position') as BufferAttribute;
      b.moves.push((t) => {
        for (let i = 0; i < p.count; i++) p.setZ(i, 0.14 * (p.getX(i) + 0.55) * Math.sin(p.getX(i) * 5 - t * 5 + z));
        p.needsUpdate = true;
      });
    }
    for (const x of [-3, 2.8]) steam(b, b.back, [x, 0.2, -10], '#8c8f94', 0.3, 5);
    scatter(b, 12, (x, z) => rock(b, b.back, [x, 0, z], 0.2 + b.rnd() * 0.3, '#74705f'));
    for (const [x, r] of [[1.15, 0.3], [-1.3, -0.24]]) pole(b.front, 0.035, 2.2, mat(WOOD), [x, 0, 3.7]).rotation.z = r;
    return LIGHT.grey;
  },
  forest: (b) => {
    outside(b, 'day', mat('#4f6b3a', 'earth'));
    scatter(b, 34, (x, z) => pine(b, x * 0.95, z - 1.5, 1 + b.rnd() * 0.7, ['#24503c', '#2f6246', '#1f4636'][Math.floor(b.rnd() * 3)]), 2.5);
    for (let i = 0; i < 12; i++) pine(b, -8 + i * 1.5, -19 - b.rnd() * 4, 2, '#2f5a4a');
    scatter(b, 20, (x, z) => grassTuft(b, b.back, x * 0.6, z, '#6f9a4a'));
    for (const k of [-1, 0.2, 1.3]) shine(b.back, 1.1, 9, '#fff0b8', 0.2, [k * 1.8, 3.4, -4.5], beam()).rotation.z = 0.3;
    drift(b, 60, '#fff2b0', 0.05, [0.08, 0.05, 0.02], 0.6);
    pole(b.front, 0.2, 6, mat('#4a3626', 'plank'), [-1.35, 0, 3.6], 0.17);
    return { ...LIGHT.day, sun: ['#fff0c0', 2.8, [-4, 7, 5]], fill: ['#a8cfa0', '#4a4a30', 1.2], fog: ['#a9c6a6', 8, 34] };
  },
  horse_meet: (b) => {
    outside(b, 'night', mat('#3a5a48', 'earth'));
    scatter(b, 30, (x, z) => pine(b, x * 0.95, z - 1.5, 1 + b.rnd() * 0.7, '#1c4038'), 2.6);
    for (let i = 0; i < 12; i++) pine(b, -8 + i * 1.5, -19 - b.rnd() * 4, 2, '#1c3c40');
    drift(b, 34, '#d8ff9a', 0.08, [0.1, 0.05, 0.04], 0.9);
    steam(b, b.back, [0, 0, -5], '#8fb0dc', 0.12, 1);
    pole(b.front, 0.2, 6, mat('#2a2628', 'plank'), [1.35, 0, 3.6], 0.17);
    return LIGHT.night;
  },
  road: (b) => {
    outside(b, 'day', mat('#8fae5f', 'earth'));
    box(b.back, 2.4, 0.02, 60, mat('#c9a878', 'earth'), [0, 0, -20], false);
    for (const [x, z, r, h] of [[-9, -24, 12, 4], [10, -30, 14, 6], [-4, -46, 20, 10]]) hill(b, x, z, r, h, z < -40 ? '#94b0a0' : '#8aae66');
    scatter(b, 12, (x, z) => oak(b, x + Math.sign(x), z - 1, 0.8 + b.rnd() * 0.5));
    for (let z = 2; z > -18; z -= 1.6) (box(b.back, 0.12, 0.9, 0.12, mat(WOOD), [-1.9, 0, z]), box(b.back, 0.06, 0.1, 1.6, mat(WOOD), [-1.9, 0.6, z - 0.8]));
    scatter(b, 26, (x, z) => grassTuft(b, b.back, x * 0.75, z));
    grassTuft(b, b.front, 1.05, 3.9);
    return LIGHT.day;
  },
  desert: (b) => {
    outside(b, 'dusk', mat('#e0b26c', 'earth'));
    for (const [x, z, r, h] of [[-7, -14, 9, 2.4], [8, -20, 12, 3.6], [-2, -34, 18, 5]]) hill(b, x, z, r, h, '#dba65c');
    for (const [x, z, s] of [[2.5, -4, 1], [-3, -7, 1.3]]) (pole(b.back, 0.2 * s, 2.2 * s, mat('#4f8a52'), [x, 0, z], 0.17 * s), box(b.back, 0.7 * s, 0.2 * s, 0.2 * s, mat('#4f8a52'), [x + 0.35 * s, 1 * s, z]), pole(b.back, 0.12 * s, 0.6 * s, mat('#4f8a52'), [x + 0.66 * s, 1.05 * s, z]));
    scatter(b, 10, (x, z) => rock(b, b.back, [x, 0, z], 0.16 + b.rnd() * 0.3, '#b9854c'));
    drift(b, 70, '#ffe0a0', 0.04, [0.9, 0.03, 0.05], 0.5);
    return LIGHT.dusk;
  },
  egypt: (b) => {
    outside(b, 'dusk', mat('#e0b26c', 'earth'));
    for (const [x, z, s] of [[-4.5, -26, 7], [5.5, -34, 9], [0.6, -44, 6]]) put(b.back, worldUv(new ConeGeometry(s, s * 1.15, 4), 3), mat('#d9a95c', 'brick'), [x, s * 0.57, z], false).rotation.y = Math.PI / 4 + 0.25;
    for (const k of [-1, 1]) for (const z of [-3, -7, -11]) {
      box(b.back, 0.9, 0.5, 1.5, mat('#c9995a', 'stone'), [k * 2.4, 0, z]);
      box(b.back, 0.6, 0.6, 1.2, mat('#d9b06c', 'earth'), [k * 2.4, 0.5, z]);
      box(b.back, 0.5, 0.56, 0.5, mat('#d9b06c', 'earth'), [k * 2.4, 1, z + 0.5]);
    }
    scatter(b, 8, (x, z) => rock(b, b.back, [x * 1.2, 0, z], 0.2 + b.rnd() * 0.25, '#b9854c'));
    drift(b, 50, '#ffe0a0', 0.04, [0.6, 0.03, 0.05], 0.45);
    return LIGHT.dusk;
  },
  rome: (b) => {
    outside(b, 'day', mat('#d3c4a8', 'marble', 0.5));
    const m = mat('#efe6d4', 'earth', 0.6);
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) column(b.back, k * 2.35, 1 - i * 2.7, 4.4, m, 0.27);
    for (const k of [-1, 1]) box(b.back, 0.9, 0.5, 14, m, [k * 2.35, 4.4, -4.4]);
    for (let i = 0; i < 4; i++) box(b.back, 10 - i * 0.5, 0.26, 3.4 - i * 0.4, m, [0, i * 0.26, -19]);
    for (let x = -3.9; x < 4; x += 1.3) column(b.back, x, -18.6, 5.2, m, 0.3);
    box(b.back, 9.4, 0.8, 2.4, m, [0, 5.2, -19]);
    const roof = put(b.back, new CylinderGeometry(1, 1, 2.6, 3), mat('#c98d5a', 'brick'), [0, 6.7, -19]);
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(5.6, 1, 1.5);
    for (const k of [-1, 1]) banner(b.back, k * 2.02, 3.7, -0.3, '#a3263a', 1.8);
    return LIGHT.day;
  },
  temple: (b) => {
    outside(b, 'day', mat('#e0d3b4', 'marble', 0.5));
    const m = mat('#f3ede0', 'earth', 0.6);
    for (const x of [-2.3, -0.8, 0.8, 2.3]) column(b.back, x, -3.6, 4.3, m, 0.28);
    box(b.back, 6, 0.55, 1, m, [0, 4.3, -3.6]);
    for (let i = 0; i < 3; i++) box(b.back, 7 - i * 0.5, 0.18, 2.2 - i * 0.3, m, [0, i * 0.18 - 0.2, -3.8]);
    hill(b, -11, -40, 17, 8, '#8fae86');
    hill(b, 9, -46, 20, 11, '#9ab8b0');
    for (const [x, z] of [[-3.4, -9], [3.6, -11], [-5, -15]]) pine(b, x, z, 1.4, '#3f6a4a');
    return LIGHT.day;
  },
  theater: (b) => {
    outside(b, 'dusk', mat('#d8c49a', 'earth'));
    const m = mat('#e3d5b8', 'stone');
    for (let i = 0; i < 9; i++) {
      put(b.back, worldUv(new CylinderGeometry(7 + i, 7 + i, 0.6, 48, 1, true, Math.PI * 0.6, Math.PI * 0.8)), new MeshStandardMaterial({ map: skin('stone'), color: '#e3d5b8', side: DoubleSide }), [0, 0.3 + i * 0.6, 1], false);
      for (let k = 0; k < 24; k++) {
        const a = Math.PI * 0.62 + (k / 24) * Math.PI * 0.76 + (i % 2) * 0.05;
        const col = ['#c8443a', '#e8d9b8', '#2f6fa8', '#d9a23c', '#6f9a5a'][Math.floor(b.rnd() * 5)];
        const [x, z] = [Math.sin(a) * (7.4 + i), 1 + Math.cos(a) * (7.4 + i)];
        put(b.back, new SphereGeometry(0.2, 8, 6), mat(col), [x, 0.75 + i * 0.6, z], false).scale.y = 1.2;
        put(b.back, new SphereGeometry(0.14, 8, 6), mat('#e8bd94'), [x, 1.07 + i * 0.6, z], false);
      }
    }
    box(b.back, 5, 0.16, 5, m, [0, -0.15, 0.4]);
    return LIGHT.dusk;
  },
  arena: (b) => {
    SETS.theater(b);
    for (const k of [-1, 1]) (column(b.back, k * 1.7, -5.4, 3.4, mat('#efe6d4', 'earth'), 0.24), banner(b.back, k * 1.7, 3.3, -5.1, '#a3263a', 1.5));
    drift(b, 40, '#ffe0a0', 0.05, [0.3, 0.05, 0.05], 0.5);
    return LIGHT.dusk;
  },
  asgard: (b) => {
    outside(b, 'dusk', mat('#e6d19a', 'marble', 0.35));
    const gold = mat('#e8b93c', undefined, 0.3, 0.7);
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) column(b.back, k * 2.35, 1 - i * 2.6, 4.8, gold, 0.24);
    for (const [x, h, r] of [[0, 11, 1.7], [-3.4, 8, 1.2], [3.4, 8.6, 1.2], [-6, 6, 1], [6, 6.4, 1]]) (pole(b.back, r, h, mat('#d9a83c', 'earth', 0.4, 0.4), [x, 0, -21]), put(b.back, new ConeGeometry(r * 1.2, r * 2.6, 24), gold, [x, h + r * 1.3, -21]));
    steam(b, b.back, [-2, -0.5, -12], '#ffd9a8', 0.24, 1.6);
    steam(b, b.back, [2, -0.5, -12], '#ffd9a8', 0.24, 1.6);
    drift(b, 60, '#fff0b8', 0.05, [0.05, 0.12, 0.02], 0.8);
    return LIGHT.dusk;
  },
  giant_land: (b) => {
    outside(b, 'grey', mat('#e8f0f7', 'earth'));
    for (const [x, z, s] of [[-6, -22, 7], [5, -27, 10], [-1, -36, 12], [12, -32, 9]]) (put(b.back, new ConeGeometry(s * 0.75, s * 1.3, 7), mat('#7d90a8', 'earth'), [x, s * 0.6, z], false), put(b.back, new ConeGeometry(s * 0.33, s * 0.58, 7), mat('#f3f8fc', 'earth'), [x, s * 0.98, z], false));
    scatter(b, 14, (x, z) => rock(b, b.back, [x, 0, z], 0.3 + b.rnd() * 0.5, '#c6d6e4'));
    drift(b, 260, '#ffffff', 0.07, [0.4, -0.9, 0.1], 0.9);
    rock(b, b.front, [-1.3, 0, 3.7], 0.42, '#c6d6e4');
    return LIGHT.grey;
  },
  giant_throne: (b) => {
    room(b, { wall: mat('#8fb8d8', 'stone', 0.35), floor: mat('#b8d8ea', 'marble', 0.12), window: { x: 0, y: 3.6, w: 1.4, h: 1, sky: 'night', light: '#a9d6ff' } });
    const ice = mat('#bfe6fa', undefined, 0.08, 0.1);
    box(b.back, 1.6, 0.8, 1, ice, [0, 0, -3.6]);
    for (let i = 0; i < 7; i++) put(b.back, new ConeGeometry(0.2, 1.6 + (3 - Math.abs(i - 3)) * 0.4, 6), ice, [-0.9 + i * 0.3, 1.5, -4]);
    for (let i = 0; i < 12; i++) put(b.back, new ConeGeometry(0.1, 0.6 + b.rnd() * 0.7, 6), ice, [-2.1 + i * 0.38, HIGH - 0.4, -2.6 - (i % 3) * 0.5]).rotation.x = Math.PI;
    torch(b, -W + 0.2, 2.4, -1.9);
    torch(b, W - 0.2, 2.4, -1.9);
    return LIGHT.cold;
  },
  trench: (b) => trench(b, 'grey'),
  trench_night: (b) => trench(b, 'night'),
  no_mans_land: (b) => noMansLand(b, 'grey'),
  no_mans_night: (b) => noMansLand(b, 'night'),
  island: (b) => {
    outside(b, 'day');
    box(b.back, 16, 0.4, 12, mat('#ecd08a', 'earth'), [0, -0.4, 2], false);
    water(b, b.back, -0.12, -50, -3.4, '#1f8fb0', 0.7);
    for (const [x, z, k] of [[-1.9, -2.6, 0.18], [2.2, -3, -0.2]]) {
      for (let i = 0; i < 7; i++) pole(b.back, 0.13 - i * 0.008, 0.56, mat(i % 2 ? '#a87b4a' : '#94683c'), [x + k * i * i * 0.08, i * 0.52, z], 0.11);
      const top: At = [x + k * 3.9, 3.7, z];
      for (let i = 0; i < 8; i++) {
        const leaf = put(b.back, new SphereGeometry(1, 14, 8), mat('#3f9a4f', 'earth'), top);
        leaf.scale.set(0.95, 0.05, 0.2);
        leaf.geometry.translate(0.9, 0, 0);
        leaf.rotation.set(0, (i / 8) * Math.PI * 2, -0.42, 'YXZ');
      }
      for (const d of [-0.12, 0.12]) put(b.back, new SphereGeometry(0.12, 12, 10), mat('#6b4428'), [top[0] + d, top[1] - 0.16, z + 0.12]);
    }
    rock(b, b.back, [1, -0.1, -2.9], 0.34, '#8d8672');
    scatter(b, 8, (x, z) => rock(b, b.back, [x * 0.8, -0.05, Math.max(-2.6, z)], 0.1 + b.rnd() * 0.12, '#a89c80'));
    return LIGHT.day;
  },
  shore_night: (b) => {
    outside(b, 'night');
    box(b.back, 20, 0.4, 13, mat('#5f6474', 'earth'), [0, -0.4, 3.6], false);
    water(b, b.back, -0.1, -52, -2.2, '#16385c');
    for (const [x, z, s] of [[-2.2, -2.2, 0.7], [2.3, -2.5, 0.9], [-1.1, -2.9, 0.34], [3.2, -1, 0.8], [-3.2, -0.4, 0.9], [1, -2.7, 0.26]]) rock(b, b.back, [x, 0, z], s, '#555b6a');
    // An island far away with a tower; its light sweeps over the water.
    for (const [x, s] of [[-5, 3], [-2.6, 2.2], [-7.4, 2.4]]) rock(b, b.back, [x, -0.4, -30], s, '#2c3346');
    pole(b.back, 0.55, 4.6, mat('#c9ccd6', 'brick'), [-4.6, 1.2, -29], 0.4);
    pole(b.back, 0.5, 0.7, lit('#fff3c0', 2.2), [-4.6, 5.8, -29], 0.5);
    put(b.back, new ConeGeometry(0.7, 0.7, 20), mat('#8e3f3a'), [-4.6, 6.8, -29]);
    const arm = new Group();
    arm.position.set(-4.6, 6.1, -28.4);
    shine(arm, 5, 30, '#fff3c0', 0.34, [0, -15, 0], beam());
    b.back.add(arm);
    shine(b.back, 5, 5, '#fff3c0', 0.6, [-4.6, 6.1, -28.3]);
    b.moves.push((t) => arm.rotation.set(0, 0, 1.15 + 0.32 * Math.sin(t * 0.7)));
    // The moon on the water.
    shine(b.back, 2.4, 13, '#bcd4ff', 0.24, [3.2, 0.12, -14]).rotation.x = -Math.PI / 2;
    steam(b, b.back, [0, -0.1, -4], '#8fb0dc', 0.09, 0.8);
    rock(b, b.front, [1.35, -0.05, 3.7], 0.46, '#3a4050');
    return LIGHT.night;
  },
  sea: (b) => {
    outside(b, 'day');
    water(b, b.back, 0.6, -52, 0.02, '#0f5f8f');
    water(b, b.front, 0.6, 0, 12, '#0f5f8f');
    for (const [x, z] of [[-2.4, -3], [2.6, -5.5]]) shine(b.back, 1.6, 0.5, '#ffffff', 0.25, [x, 0.7, z]).rotation.x = -Math.PI / 2;
    return LIGHT.day;
  },
  pirate_ship: (b) => {
    outside(b, 'dusk');
    water(b, b.back, -1.6, -52, -3.9, '#24607e');
    deck(b);
    pole(b.back, 0.17, 9, mat(WOOD, 'plank'), [-1.35, 0, -2.4], 0.12);
    put(b.back, worldUv(new PlaneGeometry(3.6, 2.5)), new MeshStandardMaterial({ color: '#2a2630', roughness: 1, side: DoubleSide }), [-1.2, 4.6, -2.2]);
    put(b.back, new PlaneGeometry(1.7, 1.7), new MeshBasicMaterial({ map: skull(), transparent: true }), [-1, 4.4, -2.15], false);
    barrel(b.back, [1.9, 0, -2.9]);
    barrel(b.back, [1.25, 0, -3.1], 0.8);
    pole(b.back, 0.2, 1.3, mat(IRON, undefined, 0.4, 0.7), [2.4, 0.4, -1.8], 0.16).rotation.x = -1.4;
    pole(b.front, 0.03, 7, mat('#c9a878'), [1.75, 0, 3.7], 0.03).rotation.z = 0.2;
    b.moves.push((t) => (b.back.rotation.z = 0.016 * Math.sin(t * 0.8)));
    return LIGHT.dusk;
  },
  longship: (b) => {
    outside(b, 'day');
    water(b, b.back, -0.9, -52, -3.9, '#2b7596');
    deck(b);
    sail(b, '#a63d35');
    for (let i = 0; i < 7; i++) {
      put(b.back, new CylinderGeometry(0.42, 0.42, 0.08, 28), mat(['#a63d35', '#d9a23c', '#2f5d8a'][i % 3]), [-2.7 + i * 0.9, 0.72, -3.5]).rotation.x = Math.PI / 2;
      put(b.back, new SphereGeometry(0.12, 14, 10), mat('#c9ccd6', undefined, 0.3, 0.8), [-2.7 + i * 0.9, 0.72, -3.45]);
    }
    b.moves.push((t) => (b.back.rotation.z = 0.018 * Math.sin(t * 0.9)));
    return LIGHT.day;
  },
  ship_deck: (b) => {
    outside(b, 'day');
    water(b, b.back, -4.5, -52, -3.9, '#236d94', 0.8);
    deck(b);
    for (const x of [-1.9, 2]) (pole(b.back, 0.16, 1, mat('#f3f0e8', undefined, 0.4), [x, 0, -2.7]), put(b.back, new SphereGeometry(0.34, 20, 14, 0, Math.PI * 2, 0, Math.PI / 1.7), mat('#a63d35', undefined, 0.4), [x, 1.1, -2.6]).rotation.x = 1);
    put(b.back, new TorusGeometry(0.32, 0.1, 12, 28), mat('#f0e9dc'), [0.9, 0.75, -3.45]);
    b.moves.push((t) => (b.back.rotation.z = 0.008 * Math.sin(t * 0.7)));
    return LIGHT.day;
  },
};
function trench(b: Build, kind: 'grey' | 'night'): Light {
  outside(b, kind, mat('#6b523a', 'earth'));
  for (const k of [-1, 1]) {
    box(b.back, 0.2, 2.2, 22, mat('#7d5c3c', 'plank'), [k * 2.3, 0, -4], false);
    for (let z = 5; z > -14; z -= 0.72) for (let r = 0; r < 2; r++) put(b.back, new SphereGeometry(0.4, 14, 10), mat(r ? '#b5a17a' : '#a08c66', 'earth'), [k * 2.4, 2.3 + r * 0.28, z + r * 0.36]).scale.set(0.9, 0.42, 1);
  }
  box(b.back, 4.6, 2.2, 0.2, mat('#7d5c3c', 'plank'), [0, 0, -9], false);
  for (let x = -2.2; x < 2.3; x += 0.72) put(b.back, new SphereGeometry(0.42, 14, 10), mat('#b5a17a', 'earth'), [x, 2.3, -9]).scale.y = 0.45;
  for (let z = 4; z > -8.5; z -= 0.42) box(b.back, 1.8, 0.05, 0.3, mat('#94714a', 'plank'), [0, 0, z]);
  for (const y of [0.4, 0.9, 1.4, 1.9]) box(b.back, 0.7, 0.07, 0.07, mat(WOOD), [1.5, y, -8.7]);
  for (const x of [1.15, 1.85]) box(b.back, 0.08, 2.5, 0.08, mat(WOOD), [x, 0, -8.7]);
  box(b.back, 0.8, 0.5, 0.55, mat('#6f7a4a', 'plank'), [-1.7, 0, -3.2]);
  if (kind === 'night') (flame(b, [-1.7, 0.75, -3.2], 0.5, 9), drift(b, 200, '#ffffff', 0.06, [0.2, -0.7, 0.1], 0.9));
  else steam(b, b.back, [2, 2, -11], '#8c8f94', 0.3, 4);
  return LIGHT[kind];
}
function noMansLand(b: Build, kind: 'grey' | 'night'): Light {
  outside(b, kind, mat('#dfe8f0', 'earth'));
  for (const [x, z] of [[-3, -6], [3.4, -9], [-1.8, -14]]) {
    pole(b.back, 0.15, 2.6, mat('#3a302a'), [x, 0, z], 0.07);
    for (const [r, h] of [[0.7, 1.8], [-0.8, 2.1]]) pole(b.back, 0.06, 1.1, mat('#3a302a'), [x + r * 0.5, h, z], 0.02).rotation.z = -r;
  }
  for (const z of [-3.6, -11]) for (let x = -5; x <= 5; x += 1.25) {
    for (const k of [-1, 1]) box(b.back, 0.07, 1.3, 0.07, mat(WOOD), [x, 0, z]).rotation.z = k * 0.6;
    for (let i = 0; i < 4; i++) put(b.back, new TorusGeometry(0.2, 0.012, 5, 18), mat('#6d7480', undefined, 0.4, 0.7), [x + i * 0.31, 0.9, z]).rotation.y = 0.7;
  }
  scatter(b, 10, (x, z) => rock(b, b.back, [x * 0.9, -0.05, z], 0.25 + b.rnd() * 0.3, '#e6eef6'));
  drift(b, 260, '#ffffff', 0.065, [0.3, -0.7, 0.1], 0.9);
  return LIGHT[kind];
}

/**
 * The finish of a comic: a dark line where the depth breaks or two surfaces meet, stronger colours, and the smear of a
 * moving camera. One over the depth is a straight line over a flat surface, so only edges and corners get ink.
 */
const FINISH = /* glsl */ `
  uniform sampler2D map, depth;
  uniform vec2 px;
  uniform mat4 back, before;
  uniform float smear;
  varying vec2 at;
  const float NEAR = 0.3, FARTHEST = 140.0;
  float w(vec2 p) { float d = texture2D(depth, p).x; return (FARTHEST - d * (FARTHEST - NEAR)) / (FARTHEST * NEAR); }
  float ink(vec2 p) {
    float m = w(p);
    float r = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 0.7854;
      vec2 o = vec2(cos(a), sin(a)) * px * 2.1;
      r = max(r, abs(w(p + o) + w(p - o) - 2.0 * m) / m);
    }
    // Thin and faint far away, so a distant roof does not turn black.
    return smoothstep(0.0035, 0.016, r) * smoothstep(0.02, 0.07, m);
  }
  vec4 seen(vec2 p) {
    vec4 c = texture2D(map, p);
    float k = ink(p);
    return vec4(mix(c.rgb, vec3(0.012, 0.01, 0.022), k * 0.92), max(c.a, k * step(0.01, c.a)));
  }
  void main() {
    vec4 c = vec4(0.0);
    vec2 v = vec2(0.0);
    if (smear > 0.0) {
      vec4 q = back * vec4(at * 2.0 - 1.0, texture2D(depth, at).x * 2.0 - 1.0, 1.0);
      vec4 o = before * vec4(q.xyz / q.w, 1.0);
      v = (at - (o.xy / o.w * 0.5 + 0.5)) * smear;
      v *= min(1.0, 0.05 / max(length(v), 1e-5));
    }
    if (length(v / px) < 1.5) c = seen(at);
    else for (int i = 0; i < 14; i++) c += seen(at - v * (float(i) / 13.0 - 0.5)) / 14.0;
    float g = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(max(mix(vec3(g), c.rgb, 1.22), 0.0), c.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Makes the one 3D stage of this page. Throws when the browser has no WebGL. */
export function createStage(): Stage {
  const gl = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(1);
  gl.setSize(SF_WIDTH, SF_HEIGHT, false);
  gl.toneMapping = ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.22;
  gl.shadowMap.enabled = true;
  gl.setClearColor(0, 0);
  const scene = new Scene();
  const cam = new PerspectiveCamera(40, SF_WIDTH / SF_HEIGHT, 0.3, 140);
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 40 });
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 1.6;
  const fill = new HemisphereLight();
  scene.add(sun, sun.target, fill);
  // The drawn figures as a flat, invisible card: only their shadow falls on the set.
  const shade = new OffscreenCanvas(SF_WIDTH / 2, SF_HEIGHT / 2);
  const shadeMap = new CanvasTexture(shade);
  const card = new Mesh(new PlaneGeometry(SF_WIDTH / UNIT, SF_HEIGHT / UNIT), new MeshBasicMaterial({ map: shadeMap, alphaTest: 0.5, side: DoubleSide, colorWrite: false, depthWrite: false }));
  card.position.set(0, (FEET - SF_HEIGHT / 2) / UNIT, 0);
  card.castShadow = true;
  scene.add(card);

  const shot = new WebGLRenderTarget(SF_WIDTH, SF_HEIGHT, { samples: 4, type: HalfFloatType, depthTexture: new DepthTexture(SF_WIDTH, SF_HEIGHT, FloatType) });
  const finish = new ShaderMaterial({
    uniforms: { map: { value: shot.texture }, depth: { value: shot.depthTexture }, px: { value: new Vector2(1 / SF_WIDTH, 1 / SF_HEIGHT) }, back: { value: new Matrix4() }, before: { value: new Matrix4() }, smear: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: FINISH,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const flatScene = new Scene();
  const quad = new Mesh(new PlaneGeometry(2, 2), finish);
  quad.frustumCulled = false;
  flatScene.add(quad);
  const flatCam = new OrthographicCamera();
  const aim = (s: Shot3d, id: SfSet3d) => {
    const eye = cameraAt(s);
    // Never under water.
    if (id === 'sea') eye.at[1] = Math.max(1.45, eye.at[1] + 0.5);
    cam.position.set(...eye.at);
    cam.up.set(Math.sin(eye.roll), Math.cos(eye.roll), 0);
    cam.lookAt(...eye.to);
    cam.updateMatrixWorld();
  };
  const develop = (what: Scene = scene, eye: PerspectiveCamera = cam) => {
    gl.setRenderTarget(shot);
    gl.clear();
    gl.render(what, eye);
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(flatScene, flatCam);
  };

  let now: { id: SfSet3d; b: Build; light: Light } | undefined;
  function open(id: SfSet3d) {
    if (now?.id === id) return now;
    if (now) {
      scene.remove(now.b.back, now.b.front);
      // Materials with a pattern are shared between sets; the shapes are not.
      for (const g of [now.b.back, now.b.front]) g.traverse((o) => (o as Mesh).geometry?.dispose());
    }
    const b: Build = { back: new Group(), front: new Group(), moves: [], rnd: random(id.length * 31 + id.charCodeAt(0)) };
    const light = SETS[id](b);
    scene.add(b.back, b.front);
    scene.fog = new Fog(light.fog[0], light.fog[1], light.fog[2]);
    sun.color.set(light.sun[0]);
    sun.intensity = light.sun[1] * 1.3;
    sun.position.set(...light.sun[2]);
    fill.color.set(light.fill[0]);
    fill.groundColor.set(light.fill[1]);
    fill.intensity = light.fill[2];
    return (now = { id, b, light });
  }
  const v = new Vector3();
  const onPage = (x: number, y: number) => {
    v.set((x - SF_WIDTH / 2) / UNIT, (FEET - y) / UNIT, 0).project(cam);
    return [((v.x + 1) / 2) * SF_WIDTH, ((1 - v.y) / 2) * SF_HEIGHT];
  };

  return {
    canvas: gl.domElement,
    lost: () => gl.getContext().isContextLost(),
    film(w, t, smear = 0.8) {
      const u = finish.uniforms;
      w.look(Math.max(0, t - 1 / SF_FPS));
      u.before.value.multiplyMatrices(w.cam.projectionMatrix, w.cam.matrixWorldInverse);
      w.look(t);
      u.back.value.multiplyMatrices(w.cam.projectionMatrix, w.cam.matrixWorldInverse).invert();
      u.smear.value = t > 0 ? smear : 0;
      gl.shadowMap.needsUpdate = gl.shadowMap.autoUpdate = true;
      develop(w.scene, w.cam);
    },
    back(id: SfSet3d, t: number, view: Shot3d, drawShade: (c: OffscreenCanvasRenderingContext2D) => void): Mood {
      const { b, light } = open(id);
      for (const move of b.moves) move(t);
      const u = finish.uniforms;
      aim({ ...view, k: Math.max(0, view.k - (view.dk ?? 0)) }, id);
      u.before.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      aim(view, id);
      u.back.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
      u.smear.value = view.dk ? 0.8 : 0;
      const c = shade.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, shade.width, shade.height);
      c.scale(0.5, 0.5);
      drawShade(c);
      shadeMap.needsUpdate = true;
      card.visible = b.back.visible = true;
      b.front.visible = false;
      gl.shadowMap.needsUpdate = gl.shadowMap.autoUpdate = true;
      develop();
      return light.mood;
    },
    front(view: Shot3d): boolean {
      // The water somebody stands in belongs in every shot; a pole before the lens does not.
      if (!now?.b.front.children.length || (view.close && now.id !== 'sea')) return false;
      card.visible = now.b.back.visible = false;
      now.b.front.visible = true;
      gl.shadowMap.autoUpdate = false;
      develop();
      return true;
    },
    spot(x: number): Spot {
      const [ax, ay] = onPage(x, FEET);
      const [bx, by] = onPage(x + 100, FEET);
      const [dx, dy] = onPage(x, FEET - 400);
      return [(bx - ax) / 100, (by - ay) / 100, (ax - dx) / 400, (ay - dy) / 400, ax, ay];
    },
  };
}
