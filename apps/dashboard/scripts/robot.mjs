// Draws the robot head of the start screen: an original 3D shape, computed here, so there is no stock picture to license.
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
const seams = (x, y) => Math.min(
  Math.abs(y - crownLine(x)),
  Math.abs(y - jawLine(x)) + (x < 0.19 ? 1 : 0),
  y > crownLine(x) ? Math.abs(x - 0.3 - 0.12 * (y - 0.7)) : 1,
  y < crownLine(x) && y > 0.24 ? Math.abs(x - 0.2 - 0.32 * (y - 0.24)) : 1,
  y < -0.02 && y > jawLine(x) ? Math.abs(x - 0.4 + 0.16 * Math.sin((-0.02 - y) * 5)) : 1,
  y < -0.72 ? Math.abs(x - 0.2 - 0.18 * (-0.72 - y)) : 1,
);

function metal(px, y, z) {
  const x = Math.abs(px);
  let d = ball(x, y - 0.4, z + 0.14, 0.73, 0.84, 0.9);
  d = blend(d, ball(x, y + 0.14, z - 0.06, 0.57, 0.92, 0.71), 0.2);
  d = blend(d, ball(x, y + 0.7, z - 0.2, 0.41, 0.4, 0.5), 0.2);
  d = blend(d, ball(x, y + 0.99, z - 0.5, 0.17, 0.12, 0.14), 0.16);
  d = blend(d, ball(x - 0.39, y + 0.17, z - 0.46, 0.17, 0.1, 0.17), 0.18);
  d = blend(d, ball(x, y + 0.53, z - 0.62, 0.24, 0.22, 0.17), 0.16);
  d = cut(d, ball(x - 0.265, y - 0.03, z - 0.86, 0.165, 0.064, 0.26), 0.09);
  d = blend(d, rod(x, y, z, [0.09, 0.15, 0.77], [0.44, 0.215, 0.6], 0.035, 0.03), 0.12);
  d = blend(d, rod(x, y, z, [0, 0.12, 0.75], [0, -0.24, 0.93], 0.045, 0.062), 0.085);
  d = blend(d, ball(x, y + 0.265, z - 0.93, 0.066, 0.055, 0.06), 0.05);
  d = blend(d, ball(x - 0.082, y + 0.292, z - 0.84, 0.04, 0.036, 0.07), 0.075);
  d = cut(d, ball(x - 0.044, y + 0.335, z - 0.89, 0.024, 0.017, 0.04), 0.02);
  d = blend(d, ball(x - 0.05, y + 0.512, z - 0.765, 0.135, 0.036, 0.07), 0.05);
  d = blend(d, ball(x, y + 0.588, z - 0.76, 0.14, 0.044, 0.078), 0.05);
  d = cut(d, rod(x, y, z, [0, -0.548, 0.85], [0.18, -0.542, 0.75], 0.012, 0.007), 0.02);
  // side vents on the jaw
  if (x > 0.3 && y < -0.3 && y > -0.95) {
    const u = x - 0.46 - 0.24 * (y + 0.6);
    d = cut(d, Math.max(Math.abs(u) - 0.052, Math.abs(y + 0.61) - 0.17, 0.02 - Math.abs(((y * 14 + 100) % 1) - 0.5) / 14), 0.012);
  }
  // ear: a disc with a ring
  const r = Math.hypot(y - 0.02, (z + 0.1) * 0.9);
  const ear = Math.max(r - 0.19, Math.abs(x - 0.7) - 0.07) - 0.02;
  d = blend(d, cut(ear, Math.hypot(r - 0.12, x - 0.79) - 0.03, 0.02), 0.03);
  if (z > -0.3) d += 0.013 * (1 - step(0.004, 0.013, seams(x, y)));
  return d;
}
const eye = (px, y, z) => ball(Math.abs(px) - 0.265, y - 0.022, z - 0.555, 0.125, 0.125, 0.125);
function neck(x, y, z) {
  const a = Math.atan2(x, z + 0.18);
  const r = Math.hypot(x, z + 0.18);
  const body = r - 0.36 - 0.05 * step(-1.2, -1.7, y) - 0.022 * Math.abs(Math.sin(a * 11));
  return Math.max(body, y + 0.72) * 0.7;
}

/** The room the metal mirrors: black glass with a white lamp above and neon at the sides. */
function room(x, y, z) {
  const band = (v, a, b, soft) => step(a - soft, a, v) * (1 - step(b, b + soft, v));
  const lamp = band(y, 0.5, 0.8, 0.16) * (1 - step(0.12, 0.5, Math.abs(x))) * 1.15;
  const sky = band(y, 0.06, 0.3, 0.06) * 0.2 * (1 - 0.6 * step(0.3, 0.8, Math.abs(x)));
  const slit = band(Math.abs(x), 0.3, 0.36, 0.05) * band(y, -0.5, 0.75, 0.2) * 0.42;
  const side = band(Math.abs(x), 0.86, 0.93, 0.07) * band(y, -0.45, 0.4, 0.22) * 1.25;
  const cyan = x < 0 ? side : 0;
  const pink = x < 0 ? 0 : side;
  const violet = band(y, -0.93, -0.84, 0.1) * 0.22;
  const base = 0.028 + 0.07 * step(-0.2, 0.5, y) + lamp + sky + slit;
  return [base * 0.94 + 0.03 * cyan + pink + 0.36 * violet, base * 0.98 + 0.78 * cyan + 0.07 * pink + 0.14 * violet, base * 1.1 + cyan + 0.72 * pink + violet];
}

function shoot(sx, sy, cache) {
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
    const dark = kind === 'neck' ? 0.34 : 0.8;
    const out = c.map((v, i) => (v * clear * (dark + 0.5 * rim) + 0.05 * Math.max(0, n[1] * 0.6 + n[2] * 0.5)) * open * grain + rim * 0.12 * (n[0] < 0 ? [0.1, 0.9, 1] : [1, 0.2, 0.85])[i] * open);
    if (kind !== 'neck' && p[2] > -0.1) {
      const g = Math.exp(-((seams(Math.abs(p[0]), p[1]) / 0.006) ** 2));
      const tone = p[0] < 0 ? [0.1, 0.85, 1] : [1, 0.22, 0.85];
      out.forEach((_, i) => (out[i] += g * tone[i] * 0.85));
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
      const ring = Math.exp(-(((r - 0.06) / 0.008) ** 2)) * 1.4;
      const spokes = r > 0.032 && r < 0.056 ? 0.5 + 0.35 * Math.sin(Math.atan2(s.p[1] - 0.022, ax - 0.265) * 24) : 0;
      const heart = Math.exp(-((r / 0.024) ** 4)) * 2.4;
      const haze = Math.exp(-r / 0.045) * 0.9;
      g = [heart + 0.25 * (ring + spokes + haze), heart + 0.85 * (ring + spokes + haze), heart + 1.1 * (ring + spokes + haze)];
    } else {
      const v = [0.265 - ax, 0.022 - s.p[1], 0.78 - s.p[2]];
      const q = Math.hypot(...v);
      const lit = (Math.max(0, ((s.p[0] < 0 ? -1 : 1) * v[0] * s.n[0] + v[1] * s.n[1] + v[2] * s.n[2]) / q) * 0.02) / (q * q + 0.008);
      g = [lit * 0.12, lit * 0.72, lit * 1.05];
    }
    px.eyes = [...g, 1];
  }
  return px;
}

if (!isMainThread) {
  const { w, h, rows } = workerData;
  const n = 3;
  const k = (VIEW.top - VIEW.bottom) / h;
  for (const y of rows) {
    const line = Object.fromEntries(LAYERS.map((l) => [l, new Uint8ClampedArray(w * 4)]));
    for (let x = 0; x < w; x++) {
      const sum = {};
      for (let i = 0; i < n * n; i++) {
        const hit = shoot((x + ((i % n) + 0.5) / n - w / 2) * k, VIEW.top - (y + (Math.floor(i / n) + 0.5) / n) * k);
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
