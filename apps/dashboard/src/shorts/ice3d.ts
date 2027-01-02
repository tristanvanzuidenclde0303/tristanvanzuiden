import { BoxGeometry, type BufferGeometry, DoubleSide, Group as G3, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, Shape, ShapeGeometry, SphereGeometry, Vector2, CylinderGeometry, ExtrudeGeometry } from 'three';
import { clamp, mix, ramp, talk, TAU, type Act } from './film3d';
import type { Ctx2, Pose2 } from './people';
import { box, canvas, mat, pole, put, random, worldUv, type At } from './stage3d';
import { cheer, hills, stroll, tale, type Shot, type Who } from './tale3d';
import { bone, eye, oval, shape } from './tales2';

/** How the Persians made ice in the desert: a thin pool under a clear night sky, a wall for shade and a dome to keep it. */
const HIDE = '#dca365';
interface Camel { t: number; feel?: 'bored' | 'smug' | 'shock' | 'happy' | 'angry'; look?: [number, number]; mouth?: number; chew?: boolean; /** Sticks to the ice, this long. */ tongue?: number; walk?: number; /** In the water up to the belly. */ bath?: boolean; spoon?: boolean; load?: boolean; dip?: number }
/** Looks to the right, feet at 0,0. */
const camel = ({ t, feel = 'bored', look = [0.4, 0.1], mouth = 0, chew, tongue = 0, walk, bath, spoon, load, dip = 0 }: Camel) => (c: Ctx2) => {
  c.save();
  if (bath) c.translate(0, 170);
  const swing = (o: number) => (walk === undefined ? 0 : Math.sin((walk + o) * TAU) * 34);
  const legs = (xs: number[], col: string, o: number) => xs.forEach((x, i) => { const s = swing(o + i * 0.5); bone(c, col, 25, [x, -240], [x + 8 + s * 0.4, -124], [x + s, -16]); oval(c, '#8a5a34', x + s + 7, -9, 25, 12, 9); });
  if (!bath) legs([-128, 78], '#c48a4c', 0.25);
  const tail = Math.sin(t * 4) * 16;
  bone(c, HIDE, 11, [-196, -300], [-226, -236 + tail * 0.4], [-222 + tail, -188]);
  oval(c, '#6b4426', -222 + tail, -180, 13, 21, 8);
  shape(c, HIDE, () => { c.moveTo(-150, -330); c.bezierCurveTo(-104, -392, -86, -462, -40, -462); c.bezierCurveTo(6, -462, 20, -392, 74, -330); c.closePath(); });
  oval(c, HIDE, -34, -288, 172, 84);
  if (!bath) legs([-104, 52], HIDE, 0);
  // The neck goes down before it goes up; that is what makes it a camel.
  c.save();
  c.translate(110, -292);
  c.rotate(dip);
  c.translate(-110, 292);
  for (const [w, col] of [[82, '#0d0a14'], [60, HIDE]] as const) { c.beginPath(); c.moveTo(92, -296); c.bezierCurveTo(196, -224, 206, -330, 192, -470); c.lineWidth = w; c.lineCap = 'round'; c.strokeStyle = col; c.stroke(); }
  oval(c, HIDE, 160, -548, 14, 28, 10, -0.5);
  // Straight down, whatever the head does.
  if (tongue) { c.save(); c.translate(264, -456); c.rotate(-dip); shape(c, '#ff7f9b', () => { c.moveTo(-18, 0); c.lineTo(18, 0); c.lineTo(17, tongue); c.quadraticCurveTo(24, tongue + 16, 0, tongue + 16); c.quadraticCurveTo(-24, tongue + 16, -17, tongue); c.closePath(); }, 9); c.restore(); }
  const jaw = chew ? 9 * Math.sin(t * 11) : 0;
  oval(c, '#cf9252', 252 + jaw * 0.6, -462 + 20 * mouth, 42, 25);
  if (mouth > 0.15) oval(c, '#6d1626', 262, -462 + 12 * mouth, 30, 10 + 14 * mouth, 8);
  oval(c, HIDE, 208, -508, 64, 52);
  oval(c, '#ecc08a', 266, -492, 47, 32);
  oval(c, '#0d0a14', 290, -506, 6, 8, 0, 0.4);
  if (feel === 'happy' || feel === 'smug') { c.beginPath(); c.arc(258, -490, 24, 0.15 * Math.PI, 0.75 * Math.PI); c.lineWidth = 8; c.strokeStyle = '#0d0a14'; c.stroke(); }
  const lid = feel === 'bored' || feel === 'smug' ? '#c48a4c' : '';
  const big = feel === 'shock' ? 31 : 25;
  eye(c, 222, -534, big, t + 0.4, look, lid);
  eye(c, 176, -532, big * 0.9, t + 0.4, look, lid);
  for (const [x, a] of [[-14, -0.5], [2, 0], [18, 0.5]]) bone(c, '#0d0a14', 1, [222 + x, -534 - big], [222 + x * 1.5, -546 - big - (a ? 0 : 5)]);
  if (feel === 'angry') { bone(c, '#0d0a14', 2, [150, -574], [190, -556]); bone(c, '#0d0a14', 2, [244, -574], [208, -556]); }
  shape(c, '#8a5a34', () => { c.moveTo(150, -548); c.quadraticCurveTo(150, -600, 178, -582); c.quadraticCurveTo(196, -612, 208, -580); c.quadraticCurveTo(232, -596, 224, -562); c.quadraticCurveTo(186, -574, 150, -548); }, 9);
  if (spoon) { bone(c, '#d9dee6', 9, [330, -440], [300, -474]); oval(c, '#eef2f7', 294, -480, 19, 13, 8, 0.6); }
  c.restore();
  // The saddle cloth.
  shape(c, '#c8342f', () => { c.moveTo(-104, -392); c.quadraticCurveTo(-40, -486, 30, -392); c.lineTo(46, -270); c.quadraticCurveTo(-34, -246, -118, -270); c.closePath(); });
  shape(c, '#2aa7a0', () => { c.moveTo(-112, -310); c.quadraticCurveTo(-34, -288, 40, -310); c.lineTo(45, -274); c.quadraticCurveTo(-34, -250, -117, -274); c.closePath(); }, 7);
  for (let i = 0; i < 6; i++) oval(c, '#ffd23c', -104 + i * 28, -254 + Math.sin(t * 5 + i) * 3 + (i > 0 && i < 5 ? 5 : 0), 7, 13, 6);
  if (load) for (const [x, y] of [[-96, -520], [-12, -516], [-54, -596]]) { shape(c, '#bfeaff', () => c.roundRect(x, y, 84, 78, 10)); bone(c, '#ffffff', 0, [x + 16, y + 52], [x + 34, y + 20]); }
  c.restore();
};
/** A cloud that is proud of its work. */
const cloud = (o: { t: number; feel: 'smug' | 'shock'; mouth?: number }) => (c: Ctx2) => {
  c.save();
  c.translate(50, -270);
  const puffs: [number, number, number][] = [[-250, 24, 78], [-160, -50, 98], [-30, -84, 122], [110, -58, 104], [214, 14, 82], [90, 52, 86], [-60, 60, 92], [-170, 56, 76]];
  c.fillStyle = '#0d0a14';
  for (const [x, y, r] of puffs) (c.beginPath(), c.arc(x, y, r + 11, 0, TAU), c.fill());
  c.fillStyle = '#f3f6ff';
  for (const [x, y, r] of puffs) (c.beginPath(), c.arc(x, y, r, 0, TAU), c.fill());
  for (const x of [-56, 28]) eye(c, x, -24, 33, o.t, [0, 0.8], o.feel === 'smug' ? '#ccd6f0' : '');
  for (const x of [-116, 90]) oval(c, '#ffb3c1', x, 22, 24, 13, 0);
  if (o.feel === 'shock' || (o.mouth ?? 0) > 0.2) oval(c, '#6d1626', -14, 34, 20, 9 + 16 * (o.mouth ?? 0.8), 8);
  else { c.beginPath(); c.arc(-14, 14, 26, 0.15 * Math.PI, 0.85 * Math.PI); c.lineWidth = 9; c.strokeStyle = '#0d0a14'; c.stroke(); }
  c.restore();
};
/** The jug; with `flow` the water falls all the way down to the ground. */
const jug = (t: number, flow = 0) => (c: Ctx2) => {
  if (flow > 0) for (const [lw, col] of [[36, '#0d0a14'], [22, '#4db4ff'], [8, '#d4f1ff']] as const) {
    c.beginPath();
    c.moveTo(74, 22);
    for (let i = 1; i <= 14; i++) c.lineTo(74 + 30 * Math.sqrt(i / 14) + Math.sin(i * 1.3 - t * 22) * 4, 22 + 190 * (i / 14) * Math.min(1, flow));
    c.lineWidth = lw; c.lineCap = 'round'; c.strokeStyle = col; c.stroke();
  }
  c.save();
  c.rotate(flow > 0 ? 1.25 : 0.05);
  shape(c, '#2aa7a0', () => { c.moveTo(-26, -70); c.lineTo(26, -70); c.lineTo(20, -48); c.bezierCurveTo(70, -20, 54, 62, 0, 66); c.bezierCurveTo(-54, 62, -70, -20, -20, -48); c.closePath(); }, 12);
  bone(c, '#ffd23c', 2, [-44, 4], [44, 4]);
  c.restore();
};
const cube = (c: Ctx2) => { c.save(); c.translate(6, -34); shape(c, '#bfeaff', () => c.roundRect(-52, -50, 104, 96, 12), 12); bone(c, '#ffffff', 0, [-26, 18], [-2, -24]); bone(c, '#ffffff', 0, [6, 22], [18, 0]); c.restore(); };
const bowl = (c: Ctx2) => { oval(c, '#fff4fb', 0, -26, 40, 24, 9); for (const [x, y] of [[-18, -34], [4, -44], [20, -30]]) oval(c, '#ff8fb5', x, y, 13, 9, 6); shape(c, '#2f6fc0', () => { c.moveTo(-48, -20); c.quadraticCurveTo(-34, 32, 0, 32); c.quadraticCurveTo(34, 32, 48, -20); c.closePath(); }, 10); };

export const ices = (): Act => tale(['#ecc489', 'earth'], (s) => {
  hills(s.scene, '#e3b272', '#d9a262');
  const mud = mat('#d8a56c', 'plaster');
  const dark = mat('#b98350', 'plaster');
  const inside = new MeshStandardMaterial({ color: '#a97a4c', roughness: 1, side: DoubleSide });
  const rnd = random(5);
  // ---- ice ----
  const frost = canvas(512, 512, (c) => {
    c.fillStyle = '#93dcff'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 34; i++) { c.beginPath(); let [x, y] = [rnd() * 512, rnd() * 512]; c.moveTo(x, y); for (let j = 0; j < 4; j++) c.lineTo((x += (rnd() - 0.5) * 150), (y += (rnd() - 0.5) * 150)); c.strokeStyle = i % 3 ? 'rgb(255 255 255 / 0.85)' : 'rgb(60 160 220 / 0.6)'; c.lineWidth = 2 + rnd() * 5; c.stroke(); }
  });
  const ice = new MeshStandardMaterial({ map: frost, roughness: 0.14, emissive: '#2a9be0', emissiveIntensity: 0.32 });
  const block = (to: Object3D, w: number, at: At, h = w, d = w) => put(to, new BoxGeometry(w, h, d), ice, [at[0], at[1] + h / 2, at[2]]);

  // ---- the town far away, with a wind tower ----
  for (const [x, z, w, h] of [[-15, -30, 5, 3.4], [-10.5, -33, 4, 4.4], [12, -31, 5, 3.6], [16.5, -28, 4, 4.8], [-20, -27, 4, 4]]) { box(s.scene, w, h, 4, mud, [x, 0, z]); box(s.scene, w * 0.2, h * 0.4, 0.1, dark, [x, 0, z + 2.02], false); }
  for (const x of [-12.8, 14.4]) { box(s.scene, 1.5, 8, 1.5, mud, [x, 0, -31]); for (const q of [-0.4, 0, 0.4]) box(s.scene, 0.22, 1.7, 0.1, mat('#6b4426'), [x + q, 5.8, -30.2], false); }

  // ---- the ice house: thick walls in steps, with a front that can go down ----
  const house = s.part('house');
  house.position.set(0, 0, -17);
  const outer: Vector2[] = [];
  for (let i = 0; i < 13; i++) { const r = 7.4 * (1 - i / 13) ** 0.8 + 0.5; outer.push(new Vector2(r, i * 1.15), new Vector2(r, (i + 1) * 1.15)); }
  const inner = [new Vector2(0.01, 13.9), new Vector2(1.5, 12.2), new Vector2(3, 9), new Vector2(4.2, 5.4), new Vector2(5.4, 0)];
  const wall = [...outer, new Vector2(0.01, 14.95), ...inner];
  const OPEN = 0.66;
  const shell = (from: number, long: number) => { const g = new LatheGeometry(wall, 56, from, long).toNonIndexed() as BufferGeometry; g.computeVertexNormals(); return worldUv(g, 3); };
  const both = mud.clone(); both.side = DoubleSide;
  put(house, shell(OPEN, TAU - OPEN * 2), both, [0, 0, 0]);
  const cut = new Shape(wall.map((p) => p.clone()));
  for (const a of [OPEN, -OPEN]) put(house, new ShapeGeometry(cut), inside, [0, 0, 0], false).rotation.y = a - Math.PI / 2;
  const front = put(house, shell(-OPEN, OPEN * 2), both, [0, 0, 0]);
  const door = box(front, 1.5, 2.4, 0.5, mat('#5b3a26', 'plank'), [0, 0, 7.75]);
  door.castShadow = false;
  const heap: Mesh[] = [];
  for (let y = 0; y < 6; y++) for (let x = -3 + Math.ceil(y / 2); x <= 3 - Math.ceil(y / 2); x++) for (let z = 0; z < 3; z++) { const m = block(house, 1.12, [x * 1.2 + (y % 2) * 0.3, y * 1.14, 2.4 - z * 1.25]); m.rotation.y = (rnd() - 0.5) * 0.25; heap.push(m); }
  const open = (u: number, full = 1) => { front.position.y = -16 * u; front.visible = u < 0.99; heap.forEach((m, i) => (m.visible = i < heap.length * full)); };

  // ---- the pools ----
  const water = new MeshStandardMaterial({ color: '#3f9fe0', roughness: 0.08, emissive: '#1b5fa8', emissiveIntensity: 0.25 });
  const pool = s.part('pool');
  const basin = (to: Object3D, w: number, d: number, h: number) => { for (const q of [-1, 1]) (box(to, w + 0.7, h, 0.35, mud, [0, 0, q * (d / 2 + 0.17)]), box(to, 0.35, h, d, mud, [q * (w / 2 + 0.17), 0, 0])); box(to, w, 0.04, d, dark, [0, 0, 0], false); };
  basin(pool, 6.4, 3.2, 0.26);
  const film = box(pool, 6.4, 0.12, 3.2, water, [0, 0.04, 0], false);
  const layers = [0, 1, 2].map((i) => block(pool, 6.36, [0, 0.06 + i * 0.3, 0], 0.28, 3.16));
  const plates: { m: Mesh; d: number }[] = [];
  for (let x = 0; x < 11; x++) for (let z = 0; z < 6; z++) { const [px, pz] = [-2.9 + x * 0.58, -1.33 + z * 0.533]; const m = block(pool, 0.6, [px, 0.13, pz], 0.07, 0.55); m.castShadow = false; plates.push({ m, d: Math.min(1, (Math.hypot(px + 0.2, (pz - 0.3) * 1.4) / 3.4) * 0.8 + rnd() * 0.2) }); }
  /** wet: how much water is seen; solid: how far the ice has come; rows: how many finished layers. */
  const wet = (level = 1, solid = 0, rows = 0) => {
    film.visible = level > 0; film.scale.y = 0.4 + level * 0.6;
    plates.forEach(({ m, d }) => { const u = clamp((solid * 1.15 - d) / 0.12); m.visible = u > 0 && !rows; m.scale.set(u, 1, u); });
    layers.forEach((m, i) => { const u = clamp(rows - i); m.visible = u > 0; m.scale.set(1, u * (1 + 0.35 * Math.sin(u * Math.PI)) + 1e-3, 1); });
  };
  const deep = s.part('deep');
  basin(deep, 6, 3.4, 1.25);
  const bath = box(deep, 6, 1.1, 3.4, water, [0, 0, 0], false);

  // ---- shade ----
  const tall = box(s.part('wall'), 0.9, 10, 15, mud, [0, 0, 0]);
  for (let i = 0; i < 6; i++) box(tall, 1.5, 10, 0.5, mud, [0.35, -5, -6.8 + i * 2.7]);

  // ---- the night ----
  const night = s.part('night');
  const star = new MeshBasicMaterial({ color: '#ffffff', fog: false });
  for (let i = 0; i < 150; i++) put(night, new SphereGeometry(0.1 + rnd() * 0.16, 6, 5), star, [(rnd() - 0.5) * 90, 6 + rnd() * 62, -62 - rnd() * 10], false);
  const moon = s.part('moon');
  put(moon, new SphereGeometry(3, 28, 20), new MeshBasicMaterial({ color: '#fff6d0', fog: false }), [9, 27, -70], false);

  // ---- heat that leaves the water ----
  const heat = s.part('heat');
  const tip = new Shape();
  for (const [i, [x, y]] of ([[-0.13, 0], [0.13, 0], [0.13, 0.62], [0.34, 0.62], [0, 1.1], [-0.34, 0.62], [-0.13, 0.62]] as const).entries()) (i ? tip.lineTo(x, y) : tip.moveTo(x, y));
  const arrow = new ExtrudeGeometry(tip, { depth: 0.12, bevelEnabled: false });
  const [glow, rim] = [new MeshBasicMaterial({ color: '#ff7a2e', fog: false }), new MeshBasicMaterial({ color: '#0d0a14', fog: false })];
  const arrows = Array.from({ length: 12 }, () => { const g = new G3(); put(g, arrow, glow, [0, 0, 0], false); const o = put(g, arrow, rim, [0, -0.07, -0.05], false); o.scale.set(1.3, 1.14, 1); heat.add(g); return g; });
  /** Up into space, or against the cloud and back down. */
  const rise = (t: number, top: number, back = 0, on = 1) => arrows.forEach((g, i) => {
    const u = (t * 0.62 + i * 0.381) % 1;
    const down = back && u > 0.5;
    g.position.set(-1.9 + (((i * 5) % 12) / 11) * 4 + 0.12 * Math.sin(t * 5 + i), 0.3 + top * (back ? 1 - Math.abs(u * 2 - 1) : u), -1 + ((i * 0.37) % 1) * 2);
    g.rotation.z = down ? Math.PI : 0.1 * Math.sin(t * 6 + i);
    g.scale.setScalar(on * Math.min(1, u * 9, (1 - u) * 6) + 1e-3);
  });

  // ---- summer ----
  const stall = s.part('stall');
  box(stall, 3.4, 0.95, 0.9, mat('#8d5a34', 'plank'), [0, 0, 0]);
  box(stall, 3.6, 0.1, 1.1, mat('#a86c3e', 'plank'), [0, 0.95, 0]);
  for (const x of [-1.6, 1.6]) pole(stall, 0.07, 3.5, mat('#6b4426', 'plank'), [x, 0, -0.5]);
  for (let i = 0; i < 8; i++) { const m = box(stall, 0.46, 0.07, 1.9, mat(i % 2 ? '#fff4dc' : '#c8342f'), [-1.6 + i * 0.457, 3.3, 0]); m.rotation.x = 0.28; }
  for (const x of [-1.25, -0.7]) { put(stall, new CylinderGeometry(0.22, 0.12, 0.2, 20), mat('#2f6fc0', undefined, 0.3), [x, 1.15, 0.15]); put(stall, new SphereGeometry(0.2, 16, 12), mat('#ffe9f2', undefined, 0.5), [x, 1.27, 0.15]); put(stall, new SphereGeometry(0.09, 12, 10), mat('#ff6f9f', undefined, 0.4), [x + 0.05, 1.45, 0.2]); }
  block(stall, 0.5, [1.3, 1.05, 0]);

  // ---- the block that falls ----
  const big = s.part('big');
  const lump = block(big, 1.25, [0, 0, 0]);
  const chips = Array.from({ length: 12 }, (_, i) => block(big, 0.12 + (i % 3) * 0.05, [0, 0, 0]));
  const X = 0.12;
  const crash = (t: number, land: number) => {
    lump.position.set(X, 0.62 + (t < land ? 6 * (1 - (t / land) ** 1.6) : 0), 0.35);
    lump.rotation.set(0, 0.35, t > land ? 0.09 * Math.exp(-(t - land) * 5) * Math.sin(t * 26) : 0.12);
    chips.forEach((m, i) => { const u = t - land; const a = i * 2.4; m.visible = u > 0; m.position.set(X + Math.cos(a) * (0.6 + Math.min(u, 0.7) * 2.2), Math.max(0.07, 0.6 + u * 3.4 - u * u * 8), 0.35 + Math.sin(a) * (0.5 + Math.min(u, 0.7) * 1.4)); m.rotation.set(Math.min(u, 0.8) * 9 + i, i, 0); });
  };

  // ---- people ----
  const him = (p: Partial<Pose2> = {}): Partial<Pose2> => ({ kit: 'persian', n: 0, scarf: true, mood: 'smug', ...p });
  const beast = (at: At, o: Camel, more: Partial<Who> = {}): Who => ({ at, draw: camel(o), tall: 2.85, ahead: 0.95, ...more });
  const COATS = ['#c8603a', '#3f7fc4', '#8a5fb0', '#5f9a4a', '#d9a532'];
  const folk = (i: number, p: Partial<Pose2>): Partial<Pose2> & { kit: Pose2['kit'] } => ({ kit: 'persian', n: i + 1, coat: COATS[i % 5], ...p });
  const blow = (t: number): Partial<Pose2> => ({ mood: 'strain', lean: -0.1 + 0.03 * Math.sin(t * 20), look: [0.5, -0.8], hands: [[-60, 30], [70, 26]] });
  const START: [number, At, At] = [0, [0.15, 1.95, 9.2], [0.15, 1.8, 0]];

  return {
    ice_drop: {
      show: ['big', 'house'], whip: 'out', hits: [[0.3, [X, 0.1, 0.5], 1.3]],
      cam: [START, [0.2, [0.15, 1.95, 9.3], [0.15, 1.8, 0]], [0.62, [1.6, 3.4, 12.5], [0.3, 3.4, -6]], [1, [1.2, 3.6, 13.4], [0.2, 3.9, -8]]],
      go: (t) => { open(0); crash(t, 0.3); },
      cast: (t) => [
        { ...him({ hands: [[-44, 34], [104, -8 + 6 * Math.sin(t * 7)]] }), at: [-1.05, 0, 0.7] },
        beast([1.55, t > 0.3 && t < 0.75 ? 0.5 * Math.sin((t - 0.3) * 7) : 0, -0.9], { t, feel: 'shock', mouth: t > 0.3 && t < 1.6 ? 0.9 : 0.2, look: [0.3, 0.7] }, { left: true, say: t > 0.45 && t < 2.3 ? 'ICE?!' : undefined }),
      ],
    },
    ice_dome: {
      show: ['house'], whip: 'both',
      cam: [[0, [-1.6, 1.6, 8.2], [0, 3.5, -14]], [0.45, [-0.4, 2.1, 8.6], [0, 4.4, -16]], [1, [0.7, 3.4, 2.6], [0, 4.7, -16]]],
      go: (_, k) => open(ramp(k, 0.42, 0.62)),
      crowd: (t, k) => ({ n: 7, at: (i, a) => [(i % 2 ? 1 : -1) * (2.4 + (i >> 1) * 1.15 + a * 0.3), 0, -7.4 + (i % 3) * 0.5], pose: (i) => folk(i, k > 0.55 ? cheer(t, i) : { mood: 'happy', hands: [[-30, 74], [100, -70]] }) }),
      cast: (t, k) => k < 0.5 ? [{ ...him({ mouth: talk(t), hands: [[-44, 34], [128, -66]] }), at: [-0.75, 0, 0.4] }] : [],
    },
    ice_pour: {
      show: ['pool', 'night', 'moon'], night: true, whip: 'both',
      cam: [[0, [-0.7, 2.3, 9.6], [-0.2, 1.5, 0]], [0.5, [0.1, 2.7, 10.8], [0.1, 1.6, 0]], [1, [0, 2.4, 9.8], [0, 1.6, 0]]],
      go: (_, k) => wet(ramp(k, 0, 0.8)),
      cast: (t, k) => [
        { ...him({ mouth: k < 0.5 ? talk(t) * 0.6 : 0, hands: [[62, 44], [84, -4 + 5 * Math.sin(t * 2.2)]], hold: jug(t, 1), look: [0.6, 0.8], lean: 0.08 }), at: [-1.3, 0, 1.95] },
        beast([1.2, 0, 1.95], { t, feel: 'bored', chew: k < 0.6, look: [0.6, k > 0.6 ? -0.2 : 0.5], mouth: k > 0.62 ? talk(t) : 0 }, { left: true, say: k > 0.6 ? 'What an\nidiot.' : undefined }),
      ],
    },
    ice_deep: {
      show: ['deep', 'night', 'moon'], night: true, whip: 'both',
      cam: [[0, [-1, 4.6, 10.6], [0, 1.9, 0]], [1, [0.8, 5.2, 11.2], [0, 1.8, 0]]],
      go: (_, k) => { bath.scale.y = 0.15 + 0.85 * ramp(k, 0, 0.7); bath.position.y = 0.55 * bath.scale.y; },
      cast: (t, k) => [
        { ...him({ mood: 'happy', mouth: talk(t), hands: [[62, 30], [84, -6]], hold: jug(t, 1), lean: 0.1 }), at: [-1.35, 1.25, 1.88], size: 0.95 },
        { ...folk(1, { mood: 'strain', hands: [[62, 30], [84, -6]], hold: jug(t + 1, 1), lean: 0.12 }), at: [1.35, 1.25, 1.88], left: true, size: 0.95, say: k > 0.45 ? 'MORE?!' : undefined },
      ],
    },
    ice_bath: {
      show: ['deep'], whip: 'both',
      cam: [[0, [0.2, 4, 11.4], [0, 1.3, 0]], [1, [0.3, 3.4, 9.8], [0.1, 1.35, 0]]],
      go: (t) => { bath.scale.y = 1; bath.position.y = 0.55 + 0.02 * Math.sin(t * 5); },
      cast: (t, k) => [
        beast([0.1, 0.78 + 0.04 * Math.sin(t * 3), 0.2], { t, feel: 'happy', bath: true, mouth: k > 0.45 ? 0.4 : 0, look: [0, -0.4] }, { tall: 1.98, size: 1.08, say: k > 0.35 ? 'Ahhhh.' : undefined }),
        { ...him({ mood: 'angry', hands: [[-54, 20], [56, 20]], look: [0.8, 0] }), at: [-1.15, 0, 2.6] },
      ],
    },
    ice_cloud: {
      show: ['pool'], night: (k) => k < 0.57, whip: 'both',
      cam: [[0, [-0.6, 3.2, 11], [0, 2.6, 0]], [0.565, [0.4, 3.4, 12.4], [0, 2.9, 0]], [0.57, [0.3, 3, 11], [0, 1.7, 0]], [1, [0, 2.7, 9.8], [0, 1.6, 0]]],
      go: (t, k) => { night.visible = k < 0.57; wet(k < 0.57 ? 0.7 : 0.25 + 0.05 * Math.sin(t * 6)); },
      cast: (t, k) => k < 0.57
        ? [{ ...him({ mood: k > 0.4 ? 'shock' : 'smug', look: k > 0.4 ? [0.4, -0.9] : [0.3, 0.7], hands: [[-44, 34], [60, 40]] }), at: [-1.35, 0, 2] }, { at: [mix(5.4, 0.5, ramp(k, 0.24, 0.46)), 2.3, -1.2], draw: cloud({ t, feel: 'smug' }), size: 1.25, tall: 3.05, say: k > 0.42 ? 'Hiiii.' : undefined }]
        : [{ ...him({ mood: 'angry', look: [0.4, 0.8], hands: [[-54, 20], [56, 20]] }), at: [-1.3, 0, 1.95] }, beast([1.2, 0, 1.95], { t, feel: 'smug', dip: 0.1, look: [0.2, 0.6], mouth: k > 0.75 ? talk(t) : 0 }, { left: true, say: k > 0.7 ? 'Nice\npuddle.' : undefined })],
    },
    ice_space: {
      show: ['pool', 'night', 'heat'], night: true, whip: 'in',
      cam: [[0, [0.2, 4.2, 10.4], [0, 1.6, 0]], [0.4, [0.2, 3.4, 11.4], [0, 2.8, 0]], [1, [0, 1.6, 12.6], [0, 7.4, -6]]],
      go: (t, k) => { wet(0.8, 0.45 * ramp(k, 0.3, 1)); rise(t, mix(3.5, 13, ramp(k, 0.2, 0.7))); },
      cast: (t, k) => [{ ...him({ mood: 'happy', look: [0.3, -0.9], hands: [[-44, 34], [128, -80]] }), at: [-1.35, 0, 2] }, beast([1.25, 0, 1.95], { t, feel: k > 0.35 ? 'shock' : 'bored', look: [0.2, -0.9], dip: -0.12 }, { left: true, size: 0.9, say: k > 0.3 && k < 0.62 ? 'SPACE?!' : undefined })],
    },
    ice_blanket: {
      show: ['pool', 'night', 'heat'], night: true, whip: 'out',
      cam: [[0, [0.5, 3, 12.6], [0, 2.9, 0]], [0.5, [0.2, 3, 11.8], [0, 2.8, 0]], [1, [-0.3, 2.6, 11.6], [0, 3.6, 0]]],
      go: (t, k) => { wet(0.8, 0.45 * ramp(k, 0.6, 1)); rise(t, k < 0.52 ? 2.3 : 9, k < 0.52 ? 1 : 0); },
      cast: (t, k) => {
        const off = ramp(k, 0.5, 0.66);
        return [
          { ...him(k > 0.4 && k < 0.7 ? blow(t) : { mood: k < 0.4 ? 'angry' : 'smug', look: [0.4, -0.8], hands: [[-44, 34], [46, 34]] }), at: [-1.35, 0, 2.1] },
          { at: [mix(0, 9, off), 2.3 + 1.5 * off, -0.6], tilt: -0.35 * off, draw: cloud({ t, feel: k > 0.46 ? 'shock' : 'smug' }), size: 1.3, tall: 2.1, say: k < 0.42 ? 'Cozy?' : k < 0.6 ? 'RUDE!' : undefined },
        ];
      },
    },
    ice_freeze: {
      show: ['pool', 'night', 'moon'], night: true, whip: 'both',
      cam: [[0, [-0.4, 4.4, 9], [-0.1, 0.9, 0]], [0.5, [0, 3.4, 10.2], [0, 1.7, 0]], [1, [0.1, 3, 9.6], [0, 1.8, 0]]],
      go: (_, k) => wet(0.9, ramp(k, 0, 0.6)),
      cast: (t, k) => [
        { ...him(k > 0.4 ? cheer(t) : { mood: 'shock', look: [0.4, 0.9], hands: [[-60, 30], [70, 24]] }), at: [-1.35, 0, 1.95] },
        beast([1.35, 0, 1.95], { t, feel: k > 0.5 ? 'shock' : 'bored', dip: 0.5 * ramp(k, 0.28, 0.5), tongue: k > 0.42 ? 205 + 10 * Math.sin(t * 16) : 0, look: [0.4, 0.8] }, { left: true, tall: 2.5, say: k > 0.6 ? 'Thtuck.' : undefined }),
      ],
    },
    ice_wall: {
      show: ['pool', 'wall'], night: (k) => (k > 0.46 && k < 0.66) || k > 0.8, whip: 'both', hits: [[0.45, [-3.9, 0.2, 2.6], 1.5]],
      cam: [[0, [7.2, 6, 13], [-1.6, 3.6, 0]], [0.45, [6.2, 5.4, 12], [-1.3, 2.5, 0]], [1, [4.6, 4.4, 10.4], [-0.9, 1.7, 0]]],
      go: (t, k) => { s.part('wall').position.set(-4.9, t < 0.45 ? 9 * (1 - (t / 0.45) ** 1.6) : 0, 2.4); wet(0.9, 0, 1 + ramp(k, 0.44, 0.54) + ramp(k, 0.68, 0.78)); },
      cast: (t, k) => [
        { ...him({ mood: 'happy', hands: [[62, 44], [84, -4]], hold: jug(t, k > 0.36 ? 1 : 0), look: [0.4, 0.8] }), at: [-1.7, 0, 2.7] },
        beast([0.2, 0, -2.6], { t, feel: 'smug', chew: true, look: [0, 0] }, { left: true, size: 0.95, say: k > 0.2 && k < 0.46 ? 'Oooh.\nShade.' : undefined }),
      ],
    },
    ice_store: {
      show: ['house'], whip: 'both',
      cam: [[0, [3, 3.4, 8.4], [0.5, 3.1, -9]], [0.5, [2.3, 3.4, 5.4], [0.9, 3.3, -12]], [1, [2.1, 3.3, 2.4], [1.3, 3.1, -13]]],
      go: (_, k) => open(1, mix(0.45, 1, k)),
      crowd: (t) => ({ n: 9, at: (i) => { const u = (i / 9 + t * 0.1) % 1; return [mix(-3.4, 0.2, u), 0, mix(1.5, -12, u)]; }, left: () => false, pose: (i) => folk(i, { ...stroll(t, i, 1.6), hands: [[40, -10], [64, -16]], hold: cube }) }),
      cast: (t, k) => [beast([mix(2.5, 1.3, k), 0, mix(-1.6, -5, k)], { t, walk: t * 1.1, load: true, feel: 'angry', mouth: k > 0.15 ? talk(t) * 0.6 : 0 }, { left: true, tall: 3, say: k > 0.12 && k < 0.7 ? 'I quit.' : undefined })],
    },
    ice_end: {
      show: ['house', 'stall', 'big'], whip: 'in',
      cam: (_, k) => k < 0.5 ? [[0, [-1.4, 3.4, 13.4], [-0.6, 2.5, 0]], [0.5, [-0.5, 2.6, 10.6], [-0.2, 2, 0]]] : [[0.5, [0.9, 2.4, 9.4], [0.6, 2, 0]], [0.86, [0.6, 2.2, 8.6], [0.5, 1.95, 0]], [1, START[1], START[2]]],
      go: (_, k) => { open(0); s.part('stall').position.set(-0.5, 0, -1.1); big.visible = k > 0.95; lump.position.set(X, mix(6.6, 4.2, ramp(k, 0.95, 1)), 0.35); chips.forEach((m) => (m.visible = false)); },
      crowd: (t) => ({ n: 7, at: (i, a) => [-2 - i * 0.5, 0, -1.6 - i * 0.7 + a * 0.2], left: () => false, pose: (i) => folk(i, { mood: 'strain', mouth: 0.3, sink: 8, lean: 0.08, hands: [[-30, 74], [40 + 8 * Math.sin(t * 7 + i), i % 2 ? -60 : 40]] }) }),
      cast: (t, k) => [
        { ...him({ mood: 'happy', mouth: talk(t), hands: [[-40, 40], [100, -20 + 8 * Math.sin(t * 6)]], hold: bowl }), at: [-0.5, 0, -1.85] },
        { ...folk(2, { mood: 'happy', mouth: 0.6, hands: [[-30, 70], [70, -20]], hold: bowl }), at: [-1.55, 0, 0.6], left: true },
        beast([1.35, 0, 0.3], { t, feel: k > 0.94 ? 'shock' : 'happy', spoon: k > 0.5, mouth: k > 0.52 ? talk(t) : 0, look: k > 0.94 ? [0.4, -0.9] : [0.5, 0] }, { left: true, say: k > 0.52 && k < 0.92 ? 'Extra\nlarge.' : undefined }),
      ],
    },
  } satisfies Record<string, Shot>;
});
