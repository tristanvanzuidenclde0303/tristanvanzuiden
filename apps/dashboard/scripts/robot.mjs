// Draws the hologram head of the start screen: an original 3D shape of black glass under a net of glowing lines,
// computed here, so there is no stock picture to license.
// Usage: node apps/dashboard/scripts/robot.mjs [out folder] [height in pixels]. Needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const VIEW = { x: 1.2, top: 1.42, bottom: -1.68 };
const LAYERS = ['neck', 'crown', 'left', 'right', 'jaw', 'eyes'];

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const cut = (a, b, k) => -blend(-a, b, k);
const ball = (x, y, z, rx, ry, rz) => { const k0 = Math.hypot(x / rx, y / ry, z / rz); const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
const rod = (x, y, z, a, b, ra, rb) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const p = [x - a[0], y - a[1], z - a[2]];
  const t = clamp((p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2));
  return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - mix(ra, rb, t);
};

// The lines where the plates meet, seen from the front (x is already mirrored).
const crownLine = (x) => 0.7 - 0.42 * x * x;
const jawLine = (x) => -0.548 + 0.36 * step(0.17, 0.62, x);

function metal(px, y, z) {
  const x = Math.abs(px);
  let d = ball(x, y - 0.4, z + 0.14, 0.73, 0.84, 0.9);
  d = blend(d, ball(x, y + 0.14, z - 0.06, 0.57, 0.92, 0.71), 0.2);
  d = blend(d, ball(x, y + 0.7, z - 0.2, 0.41, 0.4, 0.5), 0.2);
  d = blend(d, ball(x, y + 0.99, z - 0.5, 0.17, 0.12, 0.14), 0.16);
  d = blend(d, ball(x - 0.39, y + 0.17, z - 0.46, 0.17, 0.1, 0.17), 0.18);
  d = blend(d, ball(x, y + 0.53, z - 0.62, 0.24, 0.22, 0.17), 0.16);
  const u = x - 0.27;
  const v = y - 0.028;
  d = cut(d, ball(u * 0.97 + v * 0.24, v * 0.97 - u * 0.24, z - 0.86, 0.17, 0.056, 0.27), 0.085);
  d = blend(d, rod(x, y, z, [0.075, 0.105, 0.785], [0.45, 0.245, 0.6], 0.045, 0.028), 0.1);
  d = blend(d, rod(x, y, z, [0, 0.12, 0.75], [0, -0.24, 0.93], 0.045, 0.062), 0.085);
  d = blend(d, ball(x, y + 0.265, z - 0.93, 0.066, 0.055, 0.06), 0.05);
  d = blend(d, ball(x - 0.082, y + 0.292, z - 0.84, 0.04, 0.036, 0.07), 0.075);
  d = cut(d, ball(x - 0.044, y + 0.335, z - 0.89, 0.024, 0.017, 0.04), 0.02);
  d = blend(d, ball(x - 0.05, y + 0.512, z - 0.765, 0.135, 0.036, 0.07), 0.05);
  d = blend(d, ball(x, y + 0.588, z - 0.76, 0.14, 0.044, 0.078), 0.05);
  d = cut(d, rod(x, y, z, [0, -0.548, 0.85], [0.18, -0.542, 0.75], 0.012, 0.007), 0.02);
  // ear
  d = blend(d, Math.max(ball(x - 0.7 - 0.12 * (y - 0.02), y - 0.02, z + 0.14, 0.055, 0.2, 0.12), -ball(x - 0.76 - 0.12 * (y - 0.02), y - 0.04, z + 0.03, 0.035, 0.12, 0.06)), 0.05);
  return d;
}
const eye = (px, y, z) => ball(Math.abs(px) - 0.265, y - 0.022, z - 0.555, 0.125, 0.125, 0.125);
function neck(x, y, z) {
  const a = Math.atan2(x, z + 0.18);
  const r = Math.hypot(x, z + 0.18);
  const body = r - 0.36 - 0.05 * step(-1.2, -1.7, y) - 0.022 * Math.abs(Math.sin(a * 11));
  return Math.max(body, y + 0.72) * 0.7;
}

/** The room the glass mirrors: almost dark, with a red lamp on each side and a thin cold one above. */
function room(x, y, z) {
  const band = (v, a, b, soft) => step(a - soft, a, v) * (1 - step(b, b + soft, v));
  const side = band(Math.abs(x), 0.88, 0.95, 0.07) * band(y, -0.5, 0.4, 0.25);
  const top = band(y, 0.55, 0.7, 0.25) * (1 - step(0.05, 0.6, Math.abs(x)));
  return [0.004 + 0.06 * side + 0.012 * top, 0.004 + 0.001 * side + 0.02 * top, 0.007 + 0.003 * side + 0.045 * top];
}

// ---- the net: points on the face, closer together where the shape changes, joined into triangles ----
function rng(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const onHead = (x, y) => { for (let z = 1.2; z > -0.8; ) { const v = metal(x, y, z); if (v < 0.004) return true; z -= Math.max(v * 0.8, 0.004); } return false; };
function net() {
  const rand = rng(11);
  const pts = [];
  const add = (x, y, r) => pts.every((p) => Math.hypot(p[0] - x, p[1] - y) > r) && pts.push([x, y]);
  const both = (x, y, r) => (add(x, y, r), add(-x, y, r));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const c = Math.cos(a) * 0.17; const q = Math.sin(a) * 0.075; both(0.27 + c * 0.97 - q * 0.24, 0.03 + q * 0.97 + c * 0.24, 0.02); }
  for (let i = 0; i <= 6; i++) both(0.075 + i * 0.065, 0.13 + i * 0.026, 0.02);
  for (const [x, y] of [[0, 0.12], [0, 0], [0, -0.12], [0, -0.23], [0.05, 0.02], [0.065, -0.12], [0.075, -0.22], [0.12, -0.3], [0.05, -0.33], [0, -0.3], [0, -0.42], [0.04, -0.475], [0.1, -0.495], [0.18, -0.54], [0, -0.548], [0.09, -0.548], [0.1, -0.62], [0, -0.64]]) both(x, y, 0.015);
  for (let x = 0.24; x < 0.72; x += 0.075) both(x, jawLine(x), 0.03);
  for (let x = 0; x < 0.75; x += 0.095) both(x, crownLine(x), 0.03);
  for (let i = 0; i < 9000; i++) {
    const x = (rand() - 0.5) * 1.7;
    const y = -1.15 + rand() * 2.5;
    if (!onHead(x, y)) continue;
    const near = Math.min(Math.hypot(Math.abs(x) - 0.27, y - 0.03), Math.hypot(x, y + 0.25), Math.hypot(x, y + 0.55));
    add(x, y, 0.045 + 0.06 * step(0.12, 0.55, near) + 0.025 * rand());
  }
  // Bowyer-Watson
  const all = [...pts, [-20, -20], [20, -20], [0, 30]];
  const circle = (a, b, c) => {
    const [ax, ay] = all[a], [bx, by] = all[b], [cx, cy] = all[c];
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    const A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy;
    const x = (A * (by - cy) + B * (cy - ay) + C * (ay - by)) / d;
    const y = (A * (cx - bx) + B * (ax - cx) + C * (bx - ax)) / d;
    return { v: [a, b, c], x, y, r: (ax - x) ** 2 + (ay - y) ** 2 };
  };
  let tris = [circle(pts.length, pts.length + 1, pts.length + 2)];
  pts.forEach(([x, y], i) => {
    const edges = new Map();
    tris = tris.filter((t) => {
      if ((t.x - x) ** 2 + (t.y - y) ** 2 >= t.r) return true;
      for (let k = 0; k < 3; k++) { const e = [t.v[k], t.v[(k + 1) % 3]].sort((m, n) => m - n); const key = e.join(); edges.has(key) ? edges.set(key, null) : edges.set(key, e); }
      return false;
    });
    for (const e of edges.values()) if (e) tris.push(circle(e[0], e[1], i));
  });
  const seen = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) { const e = [t.v[k], t.v[(k + 1) % 3]].sort((m, n) => m - n); if (e[1] < pts.length) seen.set(e.join(), e); }
  const lines = [...seen.values()].map(([a, b]) => [...pts[a], ...pts[b], 0.35 + 0.65 * rand() ** 2]).filter(([a, b, c, d]) => Math.hypot(a - c, b - d) < 0.32);
  return { pts: pts.map((p) => [...p, rand()]), lines };
}
const CELL = 0.05;
function grid({ pts, lines }) {
  const cells = new Map();
  const put = (x, y, kind, v) => { const k = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`; const c = cells.get(k) ?? cells.set(k, { lines: new Set(), pts: new Set() }).get(k); c[kind].add(v); };
  const wide = (x, y, kind, v) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) put(x + i * CELL, y + j * CELL, kind, v); };
  for (const l of lines) for (let i = 0; i <= 12; i++) wide(mix(l[0], l[2], i / 12), mix(l[1], l[3], i / 12), 'lines', l);
  for (const p of pts) wide(p[0], p[1], 'pts', p);
  return cells;
}
/** The lines of the lips. */
const lips = (x, y) => Math.max(...[[-0.548, 0, 0.19, 1], [-0.482 - 0.014 * Math.cos(x * 60) * step(0.07, 0, Math.abs(x)), -1.8, 0.17, 0.7], [-0.632, 1.9, 0.17, 0.7]].map(([base, bow, wide, w]) => w * Math.exp(-(((y - base - bow * x * x) / 0.0032) ** 2)) * step(wide, wide - 0.05, Math.abs(x))));
/** Light of the net at a point of the face: thin bright lines, a soft glow around them, and knots. */
function netLight(cells, x, y) {
  const c = cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
  if (!c) return 0;
  let v = 0;
  let glow = 0;
  for (const [ax, ay, bx, by, w] of c.lines) {
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    const d = Math.hypot(x - mix(ax, bx, t), y - mix(ay, by, t));
    v = Math.max(v, w * Math.exp(-((d / 0.0021) ** 2)));
    glow = Math.max(glow, w * Math.exp(-d / 0.009));
  }
  for (const [px, py, w] of c.pts) v = Math.max(v, (0.6 + 1.2 * w * w) * Math.exp(-((Math.hypot(x - px, y - py) / (0.0035 + 0.003 * w)) ** 2)));
  return v + 0.16 * glow;
}

function shoot(sx, sy, cells) {
  const o = [0, sy * 0.12, 6];
  const target = [sx, sy, 0];
  const l = Math.hypot(target[0], target[1] - o[1], 6);
  const d = [target[0] / l, (target[1] - o[1]) / l, -6 / l];
  const at = (t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const march = (f) => {
    let t = 4.7;
    for (let i = 0; i < 160 && t < 7.6; i++) {
      const v = f(...at(t));
      if (v < 0.0006) return t;
      t += v * 0.8;
    }
    return Infinity;
  };
  const shade = (f, t, kind) => {
    const p = at(t);
    const e = 0.0012;
    const n = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)];
    const nl = Math.hypot(...n) || 1;
    n.forEach((_, i) => (n[i] /= nl));
    const nd = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
    const m = [d[0] - 2 * nd * n[0], d[1] - 2 * nd * n[1], d[2] - 2 * nd * n[2]];
    let open = 1;
    for (const h of [0.03, 0.08, 0.16, 0.3]) open -= (0.32 * Math.max(0, h - metal(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h))) / h;
    open = clamp(open);
    // what the mirror sees: another part of the head, or the room
    let clear = 1;
    for (let s = 0.04; s < 0.9; ) { const v = metal(p[0] + m[0] * s, p[1] + m[1] * s, p[2] + m[2] * s); clear = Math.min(clear, (9 * v) / s); if (v < 0.002) break; s += Math.max(v, 0.02); }
    clear = mix(0.16, 1, clamp(clear));
    const c = room(...m);
    const rim = (1 - Math.abs(nd)) ** 3;
    const grain = 1 + 0.05 * Math.sin(p[1] * 900 + Math.sin(p[0] * 60) * 2);
    
    const out = c.map((v, i) => v * clear * (0.8 + 0.5 * rim) * open * grain + [0.005, 0.0004, 0.001][i] * open);
    const ember = [1, 0.2, 0.035];
    const blood = [1, 0.006, 0.022];
    if (kind === 'metal') {
      // height lines that crowd together at the edge of the head, like a scan
      const turn = Math.abs(nd);
      const rings = step(0.72, 0.3, turn) * Math.exp(-(((((turn * 17) % 1) - 0.5) / 0.13) ** 2));
      const front = p[2] > -0.35 ? Math.max(netLight(cells, p[0], p[1]), lips(p[0], p[1])) : 0;
      const warm = Math.max(Math.exp(-((Math.hypot(p[0], (p[1] + 0.27) * 1.3) / 0.13) ** 2)), Math.exp(-((Math.hypot(p[0] * 0.55, p[1] + 0.55) / 0.075) ** 2)));
      const tone = blood.map((v, i) => mix(v, ember[i], clamp(warm + rim * 0.55)));
      const power = front * (0.8 + 1.1 * warm + 0.8 * rim) + rings * 0.6 + rim * rim * 1.6 + rim * 0.12 + warm * 0.07 * (0.3 + Math.max(0, n[1]));
      out.forEach((_, i) => (out[i] += power * tone[i]));
    }
    if (kind === 'neck') {
      const a = Math.atan2(p[0], p[2] + 0.18) * 13;
      const id = Math.floor(a);
      const len = -1.02 - 0.55 * Math.abs(Math.sin(id * 12.9898) * 43758.5 % 1);
      const strand = Math.exp(-(((a - id - 0.5) / 0.07) ** 2)) * step(len - 0.02, len + 0.03, p[1]);
      const knot = Math.exp(-((Math.hypot((a - id - 0.5) * 0.03, p[1] - len) / 0.012) ** 2)) * 2;
      const net = netLight(cells, p[0] * 0.9, p[1] + 0.55) * step(-1.35, -0.95, p[1]) * 0.7;
      out.forEach((v, i) => (out[i] = v * 0.4 + (strand * 0.55 + knot + net) * blood[i]));
    }
    return { p, n, out };
  };
  const px = {};
  const nt = march(neck);
  if (nt < 9) { const s = shade(neck, nt, 'neck'); px.neck = [...s.out, step(-1.62, -1.2, s.p[1])]; }
  const mt = march(metal);
  const et = march(eye);
  if (Math.min(mt, et) < 9) {
    const isEye = et < mt;
    const s = shade(isEye ? eye : metal, Math.min(mt, et), isEye ? 'eye' : 'metal');
    const ax = Math.abs(s.p[0]);
    const r = Math.hypot(ax - 0.265, s.p[1] - 0.022);
    if (isEye) s.out = s.out.map((v) => v * 0.25 + 0.004);
    const part = s.p[1] > crownLine(ax) ? 'crown' : s.p[1] < jawLine(ax) ? 'jaw' : s.p[0] < 0 ? 'left' : 'right';
    px[part] = [...s.out, 1];
    // the halves overlap a little, so no line shows while the face is closed
    if (ax < 0.006 && (part === 'left' || part === 'right')) px.left = px.right = px[part];
    // light of the eyes, as its own layer so it can switch on
    let g;
    if (isEye) {
      const ex = ax - 0.268;
      const ey = s.p[1] - 0.026;
      const heart = Math.exp(-((Math.hypot((ex + ey * 0.3) * 0.42, ey - ex * 0.3) / 0.026) ** 2));
      const haze = Math.exp(-r / 0.09);
      g = [3 * heart + 1.5 * haze, 2.1 * heart ** 1.7 + 0.03 * haze, 1.3 * heart ** 2.4 + 0.03 * haze];
    } else {
      const v = [0.265 - ax, 0.022 - s.p[1], 0.78 - s.p[2]];
      const q = Math.hypot(...v);
      const lit = (Math.max(0, ((s.p[0] < 0 ? -1 : 1) * v[0] * s.n[0] + v[1] * s.n[1] + v[2] * s.n[2]) / q) * 0.0095) / (q * q + 0.008);
      g = [lit, lit * 0.012, lit * 0.015];
    }
    px.eyes = [...g, 1];
  }
  return px;
}

if (!isMainThread) {
  const { w, h, rows } = workerData;
  const cells = grid(net());
  const n = 3;
  const k = (VIEW.top - VIEW.bottom) / h;
  for (const y of rows) {
    const line = Object.fromEntries(LAYERS.map((l) => [l, new Uint8ClampedArray(w * 4)]));
    for (let x = 0; x < w; x++) {
      const sum = {};
      for (let i = 0; i < n * n; i++) {
        const hit = shoot((x + ((i % n) + 0.5) / n - w / 2) * k, VIEW.top - (y + (Math.floor(i / n) + 0.5) / n) * k, cells);
        for (const [l, c] of Object.entries(hit)) {
          const s = (sum[l] ??= [0, 0, 0, 0]);
          for (let j = 0; j < 3; j++) s[j] += (1 - Math.exp(-1.5 * Math.max(0, c[j]))) ** (1 / 1.75) * c[3];
          s[3] += c[3];
        }
      }
      for (const [l, s] of Object.entries(sum)) for (let j = 0; j < 4; j++) line[l][x * 4 + j] = (255 * s[j]) / (j < 3 ? s[3] || 1 : n * n);
    }
    // light has no body: its strength becomes the transparency, so it can lie over the face
    for (let i = 0, e = line.eyes; i < e.length; i += 4) {
      const m = Math.max(e[i], e[i + 1], e[i + 2]);
      if (m) for (let j = 0; j < 3; j++) e[i + j] = (e[i + j] * 255) / m;
      e[i + 3] = (e[i + 3] * m) / 255;
    }
    parentPort.postMessage({ y, line });
  }
} else {
  const out = process.argv[2] ?? join(import.meta.dirname, '../src/intro/robot');
  const h = Number(process.argv[3] ?? 1100);
  const w = 2 * Math.round((h * VIEW.x) / (VIEW.top - VIEW.bottom));
  const img = Object.fromEntries(LAYERS.map((l) => [l, Buffer.alloc(w * h * 4)]));
  const jobs = Math.max(1, availableParallelism() - 2);
  await Promise.all(Array.from({ length: jobs }, (_, j) => new Promise((done, fail) => {
    const rows = Array.from({ length: h }, (_, y) => y).filter((y) => y % jobs === j);
    new Worker(new URL(import.meta.url), { workerData: { w, h, rows } })
      .on('message', ({ y, line }) => LAYERS.forEach((l) => img[l].set(line[l], y * w * 4)))
      .on('error', fail).on('exit', done);
  })));
  mkdirSync(out, { recursive: true });
  for (const l of LAYERS) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', join(out, `${l}.png`)], { input: img[l] });
  console.log(`${w}x${h}`);
}
