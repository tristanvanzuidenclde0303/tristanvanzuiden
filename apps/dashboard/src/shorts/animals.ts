import { joint, walk, type Ctx2 } from './people';

/** Our own drawn animals for crowds: feet at 0,0, looking to the right, in the same thick line as the people. */
const INK = '#0d0a14';
const TAU = Math.PI * 2;
const part = (c: Ctx2, col: string, path: () => void, lw = 11) => {
  c.beginPath();
  path();
  c.fillStyle = col;
  c.fill();
  if (!lw) return;
  c.lineWidth = lw;
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = INK;
  c.stroke();
};
const limb = (c: Ctx2, col: string, w: number, pts: [number, number][]) => {
  for (const [lw, s] of [[w + 18, INK], [w, col]] as const) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineWidth = lw;
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = s;
    c.stroke();
  }
};
export type Feel = 'calm' | 'happy' | 'smug' | 'shock' | 'angry';
/** Two big eyes and brows; `r` is the size of an eye. */
function eyes(c: Ctx2, x: number, y: number, gap: number, r: number, feel: Feel, t: number, look: [number, number], lid: string) {
  const blink = t % 2.7 < 0.09;
  for (const s of [-1, 1]) {
    const ex = x + s * gap;
    if (blink || feel === 'happy') {
      c.beginPath();
      c.arc(ex, y + 4, r * 0.8, Math.PI * 1.1, Math.PI * 1.9);
      c.lineWidth = 7;
      c.strokeStyle = INK;
      c.stroke();
    } else {
      part(c, '#fff', () => c.ellipse(ex, y, r * 0.88, feel === 'shock' ? r * 1.25 : r, 0, 0, TAU), 7);
      part(c, INK, () => c.arc(ex + look[0] * r * 0.42, y + look[1] * r * 0.4, r * (feel === 'shock' ? 0.3 : 0.44), 0, TAU), 0);
      if (feel === 'smug' || feel === 'angry') {
        c.save();
        c.beginPath();
        c.ellipse(ex, y, r * 0.88, r, 0, 0, TAU);
        c.clip();
        c.translate(ex, y - r * 0.3);
        c.rotate(feel === 'angry' ? -s * 0.4 : 0);
        part(c, lid, () => c.rect(-r * 1.6, -r * 1.6, r * 3.2, r * 1.6), 7);
        c.restore();
      }
    }
  }
}

export interface Rabbit { n: number; t: number; feel?: Feel; /** 0 on the ground, 0 to 1 is one jump. */ hop?: number; look?: [number, number]; chew?: boolean; /** Drawn on the head. */ hat?: (c: Ctx2) => void }
const FUR = [['#fffaf2', '#f4b6bd'], ['#b98a5c', '#e8b9a4'], ['#a9a7ae', '#efc0c4'], ['#ead2a2', '#efb6a8'], ['#7b5a43', '#d9a08f'], ['#fffaf2', '#f4b6bd']];
export function rabbit(c: Ctx2, { n, t, feel = 'calm', hop = 0, look = [0.3, 0], chew, hat }: Rabbit) {
  const [fur, pink] = FUR[n % FUR.length];
  const air = Math.sin(hop * Math.PI);
  const long = 1 + 0.28 * air;
  c.save();
  c.translate(0, -58 * air);
  c.rotate(hop ? 0.32 * Math.cos(hop * Math.PI) * -1 : 0);
  part(c, '#fffdf8', () => c.arc(-66 * long, -44, 21, 0, TAU), 10);
  // Hind leg, body, front paws.
  part(c, fur, () => c.ellipse(-44 - 20 * air, -10 + 8 * air, 36, 14, -0.5 * air, 0, TAU), 10);
  part(c, fur, () => c.ellipse(-14, -52, 60 * long, 48 / (1 + 0.1 * air), -0.12, 0, TAU));
  if (n % 6 === 5) part(c, '#5c5560', () => c.ellipse(-30, -66, 26, 19, 0.3, 0, TAU), 0);
  part(c, fur, () => c.ellipse(-34 - 16 * air, -34, 32, 27, 0, 0, TAU), 9);
  for (const x of [22, 40]) part(c, fur, () => c.ellipse(x + 26 * air, -10 - 8 * air, 15, 11, 0, 0, TAU), 9);
  c.translate(38 + 10 * air, -98);
  c.rotate(0.05 * Math.sin(t * 7 + n));
  const flap = hop ? -0.55 * air : 0.05 * Math.sin(t * 4 + n * 2);
  for (const [x, a] of [[-26, -0.3], [8, 0.1]]) {
    c.save();
    c.translate(x, -36);
    c.rotate(a + flap);
    part(c, fur, () => c.ellipse(0, -46, 18, 54, 0, 0, TAU));
    part(c, pink, () => c.ellipse(2, -44, 8, 38, 0, 0, TAU), 0);
    c.restore();
  }
  part(c, fur, () => c.ellipse(0, 0, 58, 51, 0, 0, TAU));
  part(c, 'rgb(240 90 110 / 0.3)', () => (c.ellipse(-22, 20, 12, 8, 0, 0, TAU), c.moveTo(58, 18), c.ellipse(46, 18, 10, 7, 0, 0, TAU)), 0);
  eyes(c, 14, -6, 23, 17, feel, t + n * 0.61, look, fur);
  part(c, pink, () => (c.moveTo(6, 14), c.lineTo(26, 14), c.lineTo(16, 24), c.closePath()), 6);
  const bite = chew ? 5 * Math.abs(Math.sin(t * 13 + n)) : 0;
  if (feel === 'shock' || feel === 'angry') part(c, '#6d1626', () => c.ellipse(16, 35, 9, 9, 0, 0, TAU), 6);
  part(c, '#fff', () => c.rect(10, 27 + bite, 13, 11), 5);
  if (n % 6 === 5) part(c, '#5c5560', () => c.ellipse(-36, -22, 14, 17, 0.4, 0, TAU), 0);
  if (hat) (c.translate(4, -42), hat(c));
  c.restore();
}

export interface Emu { n: number; t: number; feel?: Feel; /** Steps, 1 is two steps; without it the bird stands. */ run?: number; /** 0 head up, 1 head on the ground. */ dip?: number; /** Makes the neck longer, to look over things. */ tall?: number; look?: [number, number]; beak?: number; medal?: boolean }
const COATS = [['#6f5a45', '#51402f'], ['#7d6650', '#5b4838'], ['#5e4c3c', '#43362a'], ['#8a725a', '#665240']];
export function emu(c: Ctx2, { n, t, feel = 'smug', run, dip = 0, tall = 0, look = [0.2, 0.1], beak = 0, medal }: Emu) {
  const [coat, dark] = COATS[n % COATS.length];
  const feet = run === undefined ? ([[-24, 0], [26, 0]] as [number, number][]) : walk(run, 96, 74);
  const bob = run === undefined ? 0 : 12 * Math.abs(Math.sin(run * TAU));
  const hip: [number, number] = [-14, -186 - bob];
  for (const i of [0, 1]) {
    const f = feet[i];
    const a: [number, number] = [hip[0] + (i ? 14 : -14), hip[1]];
    limb(c, '#8e8478', 15, [a, joint(a, [f[0], f[1] - 8], 100, 1), [f[0], f[1] - 8]]);
    for (const toe of [-6, 14, 34]) limb(c, '#8e8478', 6, [[f[0], f[1] - 9], [f[0] + toe, f[1] - 2]]);
    if (!i) part(c, dark, () => c.ellipse(a[0], a[1] + 6, 26, 34, 0, 0, TAU), 9);
  }
  c.save();
  c.translate(-22, -232 - bob);
  const lean = (run === undefined ? 0 : 0.1) + dip * 0.24;
  c.rotate(lean);
  // A shaggy coat: loose strands that hang and swing.
  const swing = run === undefined ? 0.03 * Math.sin(t * 2 + n) : 0.2 * Math.sin(run * TAU * 2);
  part(c, coat, () => {
    c.moveTo(92, -36);
    c.bezierCurveTo(50, -92, -70, -92, -112, -18);
    for (let i = 0; i < 9; i++) {
      const x = -118 + i * 25;
      c.lineTo(x - 14 - swing * 60, 34 + 30 * Math.sin((i / 8) * Math.PI) + (i % 2) * 12);
      c.lineTo(x + 12, 18 + 24 * Math.sin((i / 8) * Math.PI));
    }
    c.quadraticCurveTo(112, 6, 92, -36);
    c.closePath();
  });
  c.strokeStyle = dark;
  c.lineWidth = 8;
  for (let i = 0; i < 11; i++) {
    const [x, y] = [-88 + ((i * 47) % 160), -46 + ((i * 29) % 62)];
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - 13 - swing * 30, y + 21);
    c.stroke();
  }
  c.restore();
  const base: [number, number] = [56, -252 - bob + dip * 30];
  const up: [number, number] = [92 + (run === undefined ? 0 : 20), -414 - bob - tall];
  const head: [number, number] = [up[0] + (152 - up[0]) * dip, up[1] + (-46 - up[1]) * dip];
  const mid: [number, number] = [(base[0] + head[0]) / 2 + 34 * (1 - dip) + 26 * dip, (base[1] + head[1]) / 2 + 26 * (1 - dip) - 30 * dip];
  for (const [w, s] of [[52, INK], [32, '#5f86a0']] as const) {
    c.beginPath();
    c.moveTo(...base);
    c.quadraticCurveTo(...mid, ...head);
    c.lineWidth = w;
    c.lineCap = 'round';
    c.strokeStyle = s;
    c.stroke();
  }
  part(c, coat, () => c.ellipse(base[0] - 4, base[1] + 4, 40, 34, 0.7, 0, TAU), 0);
  if (medal) {
    limb(c, '#d8443c', 11, [[42, -300 - bob], [74, -226 - bob], [98, -300 - bob]]);
    part(c, '#ffd23c', () => c.arc(74, -204 - bob, 30, 0, TAU), 10);
    part(c, '#b77d12', () => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 8 : 18; c.lineTo(74 + Math.cos(a) * r, -204 - bob + Math.sin(a) * r); } c.closePath(); }, 0);
  }
  c.save();
  c.translate(...head);
  c.rotate(dip * 0.9 + 0.05 * Math.sin(t * 5 + n));
  c.strokeStyle = INK;
  c.lineWidth = 8;
  for (let i = 0; i < 7; i++) {
    const a = -2.7 + i * 0.32;
    c.beginPath();
    c.moveTo(Math.cos(a) * 36, Math.sin(a) * 34);
    c.lineTo(Math.cos(a - 0.12) * (66 + (i % 2) * 12), Math.sin(a - 0.12) * (64 + (i % 2) * 14));
    c.stroke();
  }
  part(c, '#4a3d35', () => c.ellipse(0, 0, 50, 45, 0, 0, TAU));
  part(c, '#5f86a0', () => c.ellipse(4, 20, 34, 20, 0, 0, TAU), 0);
  const open = beak * 15;
  part(c, '#8a7a5c', () => (c.moveTo(32, 14 + open * 0.4), c.lineTo(88, 20 + open), c.lineTo(34, 32 + open * 0.6), c.closePath()), 9);
  part(c, '#a8966e', () => (c.moveTo(26, -8), c.quadraticCurveTo(76, -8, 100, 18), c.lineTo(32, 18), c.closePath()), 9);
  eyes(c, 6, -14, 22, 19, feel, t + n * 0.77, look, '#4a3d35');
  c.restore();
}

export interface Dog { t: number; feel?: Feel | 'sad'; at?: 'stand' | 'sit' | 'lie'; /** 1 is two steps; without it the dog stands. */ run?: number; wag?: number; look?: [number, number]; bark?: boolean; /** Head to one side. */ tilt?: number; ears?: number; hold?: (c: Ctx2) => void; medal?: boolean; coat?: [string, string] }
/** The dog of the house: brown with a white nose, floppy ears and a red collar. */
export function dog(c: Ctx2, { t, feel = 'calm', at = 'stand', run, wag = 1, look = [0.3, 0], bark, tilt = 0, ears = 0, hold, medal, coat = ['#c98645', '#7d4a28'] }: Dog) {
  const [fur, dark] = coat;
  const cream = '#fff1da';
  const yap = bark ? Math.max(0, Math.sin(t * 13)) : 0;
  const bob = run === undefined ? 2.5 * Math.sin(t * 3) : 10 * Math.abs(Math.sin(run * TAU));
  const tail = (x: number, y: number, up: number) => { const a = up + 0.42 * wag * Math.sin(t * 17); limb(c, fur, 21, [[x, y], [x + 46 * Math.cos(a), y + 46 * Math.sin(a)], [x + 82 * Math.cos(a - 0.4), y + 82 * Math.sin(a - 0.4)]]); };
  let head: [number, number];
  c.save();
  c.translate(0, -bob);
  if (at === 'lie') {
    head = [104, -58];
    tail(-138, -34, -2.9);
    part(c, fur, () => c.ellipse(-30, -50, 122, 48, 0, 0, TAU));
    part(c, fur, () => c.ellipse(-92, -36, 54, 38, 0, 0, TAU));
    for (const x of [70, 112]) part(c, cream, () => c.ellipse(x, -12, 44, 14, 0, 0, TAU), 10);
  } else if (at === 'sit') {
    head = [40, -258];
    tail(-92, -22, -2.7);
    limb(c, dark, 27, [[26, -140], [50, -6]]);
    part(c, fur, () => c.ellipse(-20, -118, 108, 64, -1.02, 0, TAU));
    part(c, cream, () => c.ellipse(30, -146, 34, 56, -0.25, 0, TAU), 0);
    part(c, fur, () => c.ellipse(-46, -46, 60, 47, 0, 0, TAU));
    part(c, cream, () => c.ellipse(-10, -10, 38, 14, 0, 0, TAU), 9);
    limb(c, fur, 27, [[14, -136], [28, -6]]);
    part(c, cream, () => c.ellipse(38, -8, 28, 13, 0, 0, TAU), 9);
  } else {
    head = [100, -226];
    const [front, back] = run === undefined ? [[[0, 0], [0, 0]], [[0, 0], [0, 0]]] : [walk(run % 1, 84, 46), walk((run + 0.55) % 1, 84, 46)];
    tail(-108, -152, -2.2);
    const leg = (x: number, [fx, fy]: number[], col: string) => { const f: [number, number] = [x + fx, fy - 10 + bob]; limb(c, col, 27, [[x, -118], joint([x, -118], f, 58, x > 0 ? 1 : -1), f]); part(c, cream, () => c.ellipse(f[0] + 9, f[1] + 1, 23, 12, 0, 0, TAU), 8); };
    leg(74, front[0], dark); leg(-66, back[0], dark);
    part(c, fur, () => c.ellipse(-8, -136, 116, 54, -0.06, 0, TAU));
    part(c, dark, () => c.ellipse(-30, -160, 46, 24, -0.1, 0, TAU), 0);
    limb(c, fur, 62, [[72, -150], [92, -196]]);
    leg(50, front[1], fur); leg(-90, back[1], fur);
  }
  const lie = at === 'lie';
  if (!lie) limb(c, '#e0342c', 15, [[head[0] - 42, head[1] + 46], [head[0] - 6, head[1] + 62], [head[0] + 24, head[1] + 56]]);
  if (medal) { limb(c, '#2f7ac0', 9, [[head[0] - 30, head[1] + 56], [head[0] - 4, head[1] + 104], [head[0] + 20, head[1] + 58]]); part(c, '#ffd23c', () => c.arc(head[0] - 4, head[1] + 122, 29, 0, TAU), 9); part(c, '#b77d12', () => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 7 : 17; c.lineTo(head[0] - 4 + Math.cos(a) * r, head[1] + 122 + Math.sin(a) * r); } c.closePath(); }, 0); } else if (!lie) part(c, '#ffd23c', () => c.arc(head[0] - 6, head[1] + 78, 13, 0, TAU), 7);
  c.translate(...head);
  c.rotate(tilt - 0.16 * yap + 0.03 * Math.sin(t * 2.3));
  const ear = (x: number, y: number, s: number) => { c.save(); c.translate(x, y); c.rotate(s * (0.36 + ears * 1.5 + 0.06 * Math.sin(t * 5 + x))); part(c, dark, () => (c.moveTo(-20, -8), c.bezierCurveTo(-40, 40, -30, 88, 0, 90), c.bezierCurveTo(28, 86, 32, 34, 18, -8), c.closePath())); c.restore(); };
  ear(40, -40, -1);
  part(c, fur, () => c.ellipse(0, 0, 68, 62, 0, 0, TAU));
  part(c, cream, () => (c.moveTo(10, -58), c.quadraticCurveTo(34, -30, 26, 0), c.lineTo(8, 0), c.quadraticCurveTo(12, -30, 2, -60), c.closePath()), 0);
  if (yap > 0.1 || feel === 'happy') { part(c, '#6d1626', () => c.ellipse(40, 42 + 12 * yap, 25, 12 + 16 * yap, 0.1, 0, TAU), 9); part(c, '#ff7f92', () => c.ellipse(44, 52 + 16 * yap, 14, feel === 'happy' ? 17 : 8, 0.1, 0, TAU), 5); }
  part(c, cream, () => c.ellipse(42, 21 - 7 * yap, 47, 28, 0.05, 0, TAU));
  part(c, INK, () => c.ellipse(74, 5 - 9 * yap, 18, 13, 0.1, 0, TAU), 0);
  part(c, '#ffffff', () => c.ellipse(78, 0 - 9 * yap, 5, 3, 0, 0, TAU), 0);
  eyes(c, 14, -17, 24, 19, feel === 'sad' ? 'calm' : feel, t, feel === 'sad' ? [look[0], 0.5] : look, fur);
  if (feel === 'sad') for (const s of [-1, 1]) { c.beginPath(); c.moveTo(14 + s * 14, -52); c.lineTo(14 + s * 42, -40); c.lineWidth = 9; c.lineCap = 'round'; c.strokeStyle = INK; c.stroke(); }
  ear(-40, -34, 1);
  if (hold) (c.translate(66, 40), hold(c));
  c.restore();
}
