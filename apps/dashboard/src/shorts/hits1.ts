import { CatmullRomCurve3, ExtrudeGeometry, Group as G3, InstancedMesh, type Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { Card, clamp, mix, ramp, talk, TAU, turnTo, type Act } from './film3d';
import type { Ctx2, Pose2 } from './people';
import { box, canvas, mat, pole, put, random, type At } from './stage3d';
import { cheer, framed, paint, room, sea, stroll, tale, tree, type Shot, type Who } from './tale3d';
import { bone, eye, oval, shape } from './tales2';

/**
 * Stories after the big one-man-does-something-crazy Shorts: the odd act first, a boss who turns purple, everybody
 * laughs, and only at the end it turns out to be clever.
 */
type Half = Partial<Pose2>;
export const gent = (n: number, coat: string, p: Half = {}): Half => ({ kit: 'gent', n, coat, ...p });
export const rage = (t: number, from = 0, k = 1): Half => ({ mood: k > from ? 'angry' : 'shock', rage: ramp(k, from, from + 0.12), mouth: k > from + 0.1 ? talk(t) : 0.3, hands: [[-84, -40 + 12 * Math.sin(t * 24)], [92, -44 - 12 * Math.sin(t * 24)]], lean: 0.05 * Math.sin(t * 30) });
export const laugh = (t: number, i = 0): Half => ({ mood: 'happy', mouth: 0.5 + 0.4 * Math.sin(t * 12 + i), lean: -0.08 + 0.05 * Math.sin(t * 12 + i), hands: [[-20, 40], [110, -20 + 6 * Math.sin(t * 12 + i)]] });
export const lever = (t: number, i = 0): Half => ({ mood: 'strain', lean: 0.2 + 0.1 * Math.sin(t * 5 + i), hands: [[70, 16 + 10 * Math.sin(t * 5 + i)], [96, 10 + 10 * Math.sin(t * 5 + i)]], feet: [[-52, 0], [36, 0]] });

const sheep = (t: number, o: { ring?: boolean; mouth?: number; wet?: boolean } = {}) => (c: Ctx2) => {
  if (!o.ring) for (const x of [-70, -30, 40, 78]) bone(c, '#3a3040', 14, [x, -70], [x, -14]);
  for (const [x, y, r] of [[-86, -120, 50], [-40, -164, 58], [30, -168, 60], [84, -124, 52], [-50, -86, 50], [30, -84, 54], [0, -124, 74]]) oval(c, '#fffdf6', x, y, r, r);
  for (const [x, y, r] of [[-86, -120, 46], [-40, -160, 54], [30, -164, 56], [84, -124, 48], [-50, -90, 46], [30, -88, 50], [0, -124, 74]]) oval(c, '#fffdf6', x, y, r, r, 0);
  oval(c, '#3a3040', 118, -190, 44, 52, 10, 0.2);
  oval(c, '#3a3040', 70, -214, 26, 12, 9, -0.4);
  oval(c, '#fffdf6', 104, -236, 34, 22, 9);
  for (const x of [108, 142]) eye(c, x, -200, 17, t, [0.3, o.wet ? -0.6 : 0.1]);
  oval(c, o.mouth ? '#ff8fa8' : '#6b5870', 134, -160, 15, 6 + 12 * (o.mouth ?? 0), 7);
  if (o.ring) for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(0, -62, 150, 46, 0, (i / 6) * TAU, ((i + 1) / 6) * TAU); c.lineWidth = 58; c.strokeStyle = '#0d0a14'; c.stroke(); c.lineWidth = 38; c.strokeStyle = i % 2 ? '#e0483c' : '#fff8ea'; c.stroke(); }
};
/** Our own duck, with a paper hat. */
const duck = (t: number, o: { arm?: number; mouth?: number } = {}) => (c: Ctx2) => {
  for (const x of [-26, 26]) (bone(c, '#ff9d1e', 12, [x, -70], [x, -14]), oval(c, '#ff9d1e', x + 16, -10, 34, 12, 9));
  shape(c, '#ffe27a', () => { c.moveTo(-96, -196); c.quadraticCurveTo(-128, -118, -60, -72); c.quadraticCurveTo(20, -44, 66, -96); c.quadraticCurveTo(92, -150, 44, -216); c.closePath(); });
  shape(c, '#ffe27a', () => { c.moveTo(-90, -190); c.quadraticCurveTo(-152, -204, -146, -156); c.quadraticCurveTo(-120, -130, -90, -140); c.closePath(); });
  oval(c, '#ffe27a', 24, -274, 72, 74);
  shape(c, '#ff9d1e', () => { c.moveTo(70, -274); c.quadraticCurveTo(150, -290, 152, -254 - 14 * (o.mouth ?? 0)); c.quadraticCurveTo(110, -246, 72, -250); c.closePath(); }, 10);
  shape(c, '#e07f10', () => { c.moveTo(70, -250); c.quadraticCurveTo(108, -236, 138, -240 + 22 * (o.mouth ?? 0)); c.quadraticCurveTo(100, -220, 70, -232); c.closePath(); }, 9);
  for (const x of [22, 64]) eye(c, x, -296, 21, t, [0.4, 0.2]);
  shape(c, '#ffffff', () => { c.moveTo(-60, -326); c.lineTo(22, -410); c.lineTo(104, -330); c.quadraticCurveTo(20, -350, -60, -326); c.closePath(); });
  const a = o.arm ?? 0;
  shape(c, '#ffd34a', () => { c.moveTo(-40, -190); c.quadraticCurveTo(20, -200, 92, -150 - 40 * a); c.quadraticCurveTo(40, -110, -36, -130); c.closePath(); });
};

/** Ten thousand small things in one go. */
function many(to: Object3D, n: number, r: number, m: MeshStandardMaterial | MeshBasicMaterial) {
  const q = new InstancedMesh(new SphereGeometry(r, 10, 8), m, n);
  q.frustumCulled = false;
  q.castShadow = true;
  to.add(q);
  const o = new Object3D();
  return { q, set(f: (i: number) => At | null, size = 1) { for (let i = 0; i < n; i++) { const p = f(i); o.scale.setScalar(p ? size : 1e-4); if (p) o.position.set(...p); o.updateMatrix(); q.setMatrixAt(i, o.matrix); } q.instanceMatrix.needsUpdate = true; } };
}
const hose = (c: Ctx2) => { bone(c, '#e8b93a', 20, [-60, 26], [40, -14]); bone(c, '#8c94a3', 26, [34, -12], [64, -24]); };

// ============ The ship full of plastic balls ============
export const balls = (): Act => tale(['#c9a46a', 'earth'], (s) => {
  const rnd = random(11);
  const water = sea(s.part('sea'), '#1f86c9');
  const stone = mat('#b9b2a4', 'stone');
  const quay = s.part('quay');
  box(quay, 40, 0.7, 7, stone, [0, 0, 4.2]);
  box(quay, 40, 0.16, 0.5, mat('#e8dfcb', 'stone'), [0, 0.66, 0.9]);
  for (const x of [-3.4, 3.1]) (pole(quay, 0.2, 0.5, mat('#2b2a33', undefined, 0.5, 0.4), [x, 0.8, 1.3]), pole(quay, 0.3, 0.12, mat('#2b2a33', undefined, 0.5, 0.4), [x, 1.28, 1.3]));
  // The town on the far shore.
  const town = s.part('sea');
  for (let i = 0; i < 16; i++) box(town, 2.6 + rnd() * 2, 2 + rnd() * 4.5, 2, mat(['#f3dcae', '#fff1d6', '#e8c48c'][i % 3], 'plaster'), [-30 + i * 4, 0, -40 - (i % 3) * 3]);
  for (const x of [-9, 13]) (pole(town, 0.55, 9, mat('#fff1d6', 'plaster'), [x, 0, -38]), put(town, new SphereGeometry(0.95, 20, 14), mat('#2fa8a0', undefined, 0.4), [x, 9.5, -38]));

  // ---- the freighter, in two halves that can break ----
  const ship = s.part('ship');
  const [black, red, white] = [mat('#2a3040', undefined, 0.6), mat('#b8402f', undefined, 0.7), mat('#f7f2e6', undefined, 0.6)];
  const hull = (to: Object3D, pts: [number, number][], m: typeof black, d: number) => {
    const q = new Shape(); pts.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.closePath();
    const g = new ExtrudeGeometry(q, { depth: d, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.24, bevelSegments: 3 }); g.translate(0, 0, -d / 2); return put(to, g, m, [0, 0, 0]);
  };
  const [back, front] = [new G3(), new G3()]; ship.add(back, front);
  hull(back, [[-5, -0.6], [0, -0.6], [0, 0.5], [-5.3, 0.5]], red, 2.1); hull(back, [[-5.3, 0.55], [0, 0.55], [0, 1.7], [-5.6, 1.7]], black, 2.2);
  hull(front, [[0, -0.6], [4.4, -0.6], [5, 0.5], [0, 0.5]], red, 2.1); hull(front, [[0, 0.55], [5.1, 0.55], [5.9, 2.1], [4.4, 1.7], [0, 1.7]], black, 2.2);
  box(back, 2.6, 1.3, 2, white, [-3.7, 1.8, 0]); box(back, 1.9, 0.9, 1.7, white, [-3.8, 3.1, 0]);
  for (let i = 0; i < 5; i++) box(back, 0.3, 0.3, 0.06, mat('#2f6fc0', undefined, 0.2), [-4.7 + i * 0.5, 2.3, 1.02], false);
  pole(back, 0.42, 1.5, mat('#e8902f', undefined, 0.6), [-3.9, 4, 0]); pole(back, 0.44, 0.35, black, [-3.9, 5, 0]);
  for (const [g, x] of [[back, -1.2], [front, 1.5], [front, 3.4]] as const) (box(g, 1.3, 0.3, 1.5, mat('#8d5a34', 'plank'), [x, 1.8, 0]));
  for (const [g, x] of [[back, -0.2], [front, 2.5]] as const) (pole(g, 0.08, 3.2, white, [x, 1.8, 0]), box(g, 1.6, 0.08, 0.08, white, [x, 4.2, 0]));
  const lie = (up: number, roll = 1.25, x = 0.2, z = -5.2) => { ship.scale.setScalar(0.56); ship.position.set(x, up, z); ship.rotation.set(roll, 0, 0.05); back.rotation.z = front.rotation.z = 0; };
  /** On its side in the harbour. */
  const sunk = (t = 0, shake = 0) => lie(0.12 + 0.03 * Math.sin(t * 2) + shake * 0.09 * Math.sin(t * 33), 1.22 + shake * 0.03 * Math.sin(t * 27));

  // ---- balls ----
  const foam = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#cfe4ff', emissiveIntensity: 0.25 });
  const jet = many(s.part('jet'), 260, 0.075, foam);
  const shoot = (t: number, from: At, to: At, high = 2.3, on = 1) => jet.set((i) => {
    const u = (t * 0.95 + i / 260) % 1; if (i / 260 > on) return null; const w = Math.sin(i * 12.9) * 0.16 * u; const v = Math.sin(i * 7.7) * 0.16 * u;
    return [mix(from[0], to[0], u) + w, mix(from[1], to[1], u) + high * 4 * u * (1 - u) + v, mix(from[2], to[2], u) + w];
  });
  const sack = s.part('sack');
  put(sack, new SphereGeometry(0.75, 22, 16), mat('#f1e4c4', 'earth'), [0, 0.55, 0]).scale.set(1, 1.05, 0.85);
  const heap = many(sack, 90, 0.11, foam); heap.set((i) => { const a = i * 2.4; const r = 0.62 * Math.sqrt(i / 90); return [Math.cos(a) * r, 1.16 + 0.34 * (1 - i / 90) + (i % 3) * 0.04, Math.sin(a) * r * 0.85]; });
  const tube = (pts: At[], r: number, to: Object3D) => put(to, new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), 60, r, 10), mat('#e8b93a', undefined, 0.5), [0, 0, 0]);
  const pipe = s.part('pipe');
  tube([[-3.6, 0.85, 2.2], [-3.1, 0.95, 1.6], [-1.7, 1.6, 0.2], [-0.4, 0.9, -2.6], [0, 0.75, -4]], 0.13, pipe);
  box(pipe, 1.5, 1.1, 1.1, mat('#d8443c', undefined, 0.5), [-3.5, 0.7, 2.5]);

  // ---- the crane ----
  const crane = s.part('crane');
  const yellow = mat('#ffc21a', undefined, 0.5);
  box(crane, 1.6, 0.7, 1.6, mat('#3a3f4c'), [3.7, 0.7, 0.8]); box(crane, 1.2, 1.3, 1.2, yellow, [3.7, 1.4, 0.8]);
  const boom = box(crane, 0.34, 7.4, 0.34, yellow, [3.4, 2, 0.4]); boom.geometry.translate(0, 3.7, 0); boom.position.y = 2;
  const cable = pole(crane, 0.05, 1, mat('#17131d'), [0, 0, 0]);
  const pull = (u: number) => { boom.rotation.set(-0.62, 0, 0.42 - 0.05 * u); const top = new Vector3(0, 7.4, 0).applyEuler(boom.rotation).add(boom.position); cable.position.set(top.x, (top.y + 1) / 2, top.z); cable.scale.y = top.y - 1; };

  // ---- inside the ship, cut open ----
  const cut = s.part('cut');
  put(cut, new PlaneGeometry(40, 30), new MeshBasicMaterial({ map: canvas(64, 512, (c) => { const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#59c2f0'); g.addColorStop(0.5, '#1f7fc0'); g.addColorStop(1, '#0b3a70'); c.fillStyle = g; c.fillRect(0, 0, 64, 512); }), fog: false }), [0, 5, -4], false);
  box(cut, 30, 0.6, 9, mat('#c9a46a', 'earth'), [0, -0.5, 0]);
  const hold = new G3(); cut.add(hold);
  for (const [w, h, x, y] of [[5, 0.3, 0, 0.2], [0.3, 4, -2.5, 0.2], [0.3, 4, 2.5, 0.2], [2.1, 0.3, -1.5, 4.1], [2.1, 0.3, 1.5, 4.1]] as const) box(hold, w, h, 2.2, y > 4 ? mat('#2a3040', undefined, 0.6) : red, [x, y, 0]);
  box(hold, 4.8, 3.8, 0.1, mat('#5b2a26', 'plank'), [0, 0.4, -1.1]);
  const pump = pole(hold, 0.24, 5, mat('#e8b93a', undefined, 0.5), [0, 3.2, 0]); pump.castShadow = false;
  const spots: At[] = [];
  for (let y = 0; y < 13; y++) for (let x = 0; x < 19; x++) for (let z = 0; z < 3; z++) spots.push([-2.16 + x * 0.24 + (y % 2) * 0.1 + (rnd() - 0.5) * 0.05, 3.94 - y * 0.235, -0.75 + z * 0.55 + (rnd() - 0.5) * 0.2]);
  const packed = many(hold, spots.length, 0.13, foam);
  /** Every ball leaves the hose low in the ship, and floats up until it hits the deck. */
  const fill = (u: number, t: number) => packed.set((i) => {
    const born = (i / spots.length) * 0.86; if (u < born) return null;
    const v = clamp((u - born) / 0.12); const p = spots[i];
    return [mix(0.04 * Math.sin(i), p[0], ramp(v, 0.1, 1)), mix(0.75, p[1], v) + 0.015 * Math.sin(t * 9 + i), mix(0, p[2], v)];
  });
  const up = new Shape(); ([[-0.2, 0], [0.2, 0], [0.2, 0.8], [0.52, 0.8], [0, 1.5], [-0.52, 0.8], [-0.2, 0.8]] as const).forEach(([x, y], i) => (i ? up.lineTo(x, y) : up.moveTo(x, y)));
  const arrows = [-1.6, 1.6].map((x) => put(cut, new ExtrudeGeometry(up, { depth: 0.2, bevelEnabled: false }), new MeshBasicMaterial({ color: '#ffd23c', fog: false }), [x, 4.7, 0.6], false));

  const bubbles = many(s.part('bubbles'), 120, 0.16, new MeshStandardMaterial({ color: '#e9f8ff', roughness: 0.2 }));
  const boil = (t: number, on: number) => bubbles.set((i) => { const u = (t * 1.7 + i * 0.618) % 1; return i / 120 > on ? null : [-4 + ((i * 0.377) % 1) * 8.4, 0.05 + 0.5 * Math.sin(u * Math.PI) * (0.4 + (i % 4) * 0.35), -6 + ((i * 0.713) % 1) * 3.4]; });
  // ---- sheep ----
  const flock = s.part('flock');
  const wool = [0, 1].map(() => new Card(flock, [-180, -300, 380, 320], 0.8));
  const herd = Array.from({ length: 9 }, (_, i) => wool[i % 2].copy(flock));
  wool.forEach((c) => (c.mesh.visible = false));
  // ---- indoors ----
  const kitchen = s.part('kitchen');
  room(kitchen, '#8fd0c4', ['#e8d6b4', 'tile'], '#fff8ea');
  box(kitchen, 3.4, 1.05, 1, mat('#fff8ea', 'plank'), [1.1, 0, -1.2]); box(kitchen, 1.2, 0.08, 0.8, mat('#b9c4d0', undefined, 0.3, 0.6), [1, 1.05, -1.2]);
  pole(kitchen, 0.07, 0.7, mat('#c9d2dc', undefined, 0.2, 0.8), [1, 1.1, -1.55]); box(kitchen, 0.12, 0.12, 0.6, mat('#c9d2dc', undefined, 0.2, 0.8), [1, 1.75, -1.3]);
  const drip = pole(kitchen, 0.055, 0.62, mat('#b9a06a', undefined, 0.3), [1, 1.15, -1.02]);
  const office = s.part('office');
  room(office, '#7c8fb8', ['#8d6a4a', 'plank']);
  box(office, 3.6, 1.05, 1.1, mat('#6d4526', 'plank'), [0.2, 0, -0.2]); box(office, 3.9, 0.1, 1.3, mat('#8a5a34', 'plank'), [0.2, 1.05, -0.2]);
  framed(office, 1.9, 1.1, (c) => { c.fillStyle = '#fff8ea'; c.fillRect(0, 0, 400, 232); c.fillStyle = '#17131d'; c.font = '800 74px Arial'; c.textAlign = 'center'; c.fillText('PATENTS', 200, 142); }, [0, 4.4, -4.3]);
  for (let i = 0; i < 6; i++) box(office, 0.8, 0.09, 0.6, mat(i % 2 ? '#fff8ea' : '#f1e0b8'), [1.5, 1.15 + i * 0.09, -0.2]);
  const comic = s.part('comic');
  box(comic, 30, 0.1, 30, mat('#8d5a34', 'plank'), [0, -0.05, 0]); box(comic, 30, 20, 0.2, mat('#7c8fb8', 'plaster'), [0, 0, -4]);
  paint(comic, 5.2, 7.4, (c) => {
    c.scale(2.5, 2.5); c.fillStyle = '#fff6dc'; c.fillRect(0, 0, 400, 569);
    for (const [x, y, w, h, col] of [[14, 60, 372, 330, '#8fd8f7'], [14, 402, 180, 152, '#ffd98a'], [206, 402, 180, 152, '#ffb3a0']] as const) { c.fillStyle = col; c.fillRect(x, y, w, h); c.lineWidth = 6; c.strokeStyle = '#0d0a14'; c.strokeRect(x, y, w, h); }
    c.fillStyle = '#2b8fd6'; c.fillRect(17, 280, 366, 107);
    c.fillStyle = '#e0483c'; c.font = '900 40px Arial'; c.fillText('DUCK COMICS', 62, 45);
    c.fillStyle = '#0d0a14'; c.font = '900 52px Arial'; c.fillText('POP!', 40, 496); c.fillText('UP!', 246, 496);
  }, [0, 3.5, 0], 1000);

  const him = (p: Half = {}): Half => ({ kit: 'scholar', n: 0, scarf: true, mood: 'smug', ...p });
  const boss = (p: Half = {}): Half => ({ kit: 'skipper', mood: 'angry', ...p });
  const pumping = (t: number): Half => him({ mood: 'happy', lean: -0.06 + 0.02 * Math.sin(t * 34), hands: [[52, 26], [84, 4 + 3 * Math.sin(t * 40)]], hold: hose });
  const folk = (i: number, p: Half): Half & { kit: Pose2['kit'] } => ({ kit: (['worker', 'sailor', 'persian'] as const)[i % 3], n: i, ...p });
  const START: [number, At, At] = [0, [0.35, 4.3, 9.6], [0.05, 1.55, 0]];
  const wet = (t: number, rough = 0.1) => water.wave(t, rough);
  const pumpShot = (t: number) => { wet(t); sunk(t); shoot(t, [-0.55, 2, 1.7], [0.35, 0.6, -4.9], 1.5); };

  return {
    balls_pump: {
      show: ['sea', 'quay', 'ship', 'jet', 'sack'], whip: 'out',
      cam: [START, [0.45, [0.6, 4.6, 10.2], [0.05, 1.6, -0.6]], [1, [0.9, 5, 11], [0.05, 1.5, -1]]],
      go: (t) => { pumpShot(t); sack.position.set(-1.95, 0.7, 2.2); },
      cast: (t) => [{ ...pumping(t), at: [-0.85, 0.7, 1.9] }, { ...boss({ mood: 'shock', mouth: 0.7, hands: [[-90, -40], [96, -44]] }), at: [1.05, 0.7, 2.1], left: true, say: t > 0.35 ? 'BALLS?!' : undefined }],
    },
    balls_sink: {
      show: ['sea', 'ship', 'flock'], whip: 'both', hits: [[1.5, [0.4, 0.3, -3.4], 1.5]],
      cam: [[0, [-1.4, 3, 11], [0, 1.7, -5]], [1, [0.6, 3.2, 9.6], [0.1, 0.9, -3]]],
      go: (t, k) => {
        const d = ramp(k, 0.12, 0.5); wet(t, 0.1 + 0.1 * d); lie(mix(0.35, 0.05, d), mix(0.03 * Math.sin(t * 2), 1.22, d));
        wool.forEach((c, i) => c.draw(sheep(t + i, { ring: k > 0.36, mouth: 0.5 + 0.5 * Math.sin(t * 9 + i * 2), wet: true })));
        herd.forEach((m, i) => { const sea1 = k > 0.36; m.visible = !sea1 ? i < 7 : true; if (sea1) { const u = ramp(k, 0.36 + i * 0.02, 0.5 + i * 0.02); m.position.set(-1.9 + (i % 5) * 0.95 + (i > 4 ? 0.4 : 0), mix(1.9, 0.06 + 0.07 * Math.sin(t * 3 + i), u) + 1.4 * Math.sin(u * Math.PI), i > 4 ? -0.6 : -2.2); } else m.position.set(-0.95 + i * 0.46, 1.28 - d * 0.9, -4.5 + d); m.scale.setScalar(sea1 ? 0.8 : 0.4); turnTo(m, s.cam); });
      },
    },
    balls_tap: {
      show: ['kitchen'], whip: 'both',
      cam: [[0, [0.8, 2.4, 7.2], [0.3, 1.6, -0.8]], [1, [0.2, 2.1, 8], [0.1, 1.5, -0.6]]],
      go: (t) => { drip.scale.x = drip.scale.z = 1 + 0.2 * Math.sin(t * 30); },
      cast: (t, k) => [
        { kit: 'lady', n: 0, mood: k > 0.4 ? 'shock' : 'happy', look: [0.5, 0.3], hands: [[-40, 60], [96, -30]], hold: (c) => { shape(c, 'rgb(220 240 255 / 0.75)', () => c.roundRect(-32, -78, 64, 92, 8), 10); shape(c, '#c9b98a', () => c.roundRect(-26, -46, 52, 54, 6), 0); for (const x of [-12, 4, 14]) oval(c, '#fffdf6', x, -48 - Math.abs(x) * 0.4, 14, 12, 5); }, at: [-0.55, 0, 0.3], size: 1.12, say: k > 0.45 ? 'Why is it\nfluffy?!' : undefined },
      ],
    },
    balls_crane: {
      show: ['sea', 'quay', 'ship', 'crane'], whip: 'both',
      cam: [[0, [-1.2, 5, 13.4], [0.4, 2.9, -1]], [0.55, [-0.6, 5.2, 13.4], [0.3, 2.8, -2]], [1, [0.2, 4.4, 10.8], [0.1, 1.7, -3]]],
      go: (t, k) => {
        const b = ramp(k, 0.6, 0.72); wet(t, 0.1 + 0.1 * b); lie(mix(0.1, 0.7, ramp(k, 0.1, 0.55)), 1.0, 0.2, -4); pull(1);
        back.rotation.z = -0.42 * b; front.rotation.z = 0.42 * b; boom.position.y = 2 + (k < 0.6 ? 0.03 * Math.sin(t * 40) : 0); cable.visible = b < 0.3;
      },
      cast: (t, k) => [{ ...boss({ mood: k > 0.62 ? 'shock' : 'angry', mouth: talk(t), hands: [[-40, 40], [120, k > 0.62 ? -60 : -90]] }), at: [-0.95, 0.7, 2.2], say: k < 0.5 ? 'PULL!' : k > 0.66 ? 'Not like\nthat.' : undefined }],
    },
    balls_case: {
      show: ['sea', 'quay', 'ship', 'sack'], whip: 'both',
      cam: [[0, [-0.6, 4, 9.8], [-0.1, 1.8, 0.6]], [0.5, [-0.3, 3.8, 9.2], [-0.05, 1.7, 1]], [1, [-0.3, 4, 7.6], [-0.05, 1.65, 1.6]]],
      go: (t, k) => { wet(t); sunk(t); sack.scale.setScalar(0.72); sack.position.set(mix(-3.6, 0.02, ramp(k, 0, 0.4)), 0.7 + (k < 0.4 ? 0.05 * Math.abs(Math.sin(t * 9)) : 0), 2.3); heap.q.visible = k > 0.5; },
      cast: (t, k) => [{ ...him(k < 0.4 ? { ...stroll(t, 0, 1.6), hands: [[30, 40], [70, 30]] } : { mood: 'smug', hands: [[-40, 40], [96, 30]] }), at: [mix(-4.8, -0.92, ramp(k, 0, 0.4)), 0.7, 2] }, { ...boss({ mood: k > 0.55 ? 'bored' : 'calm', look: [0.7, 0.5] }), at: [0.98, 0.7, 1.9], left: true, say: k > 0.62 ? 'And the\ncrane?' : undefined }],
    },
    balls_rage: {
      show: ['sea', 'quay', 'ship', 'sack'], whip: 'both',
      cam: [[0, [0.4, 2.7, 7], [0.25, 2.2, 1.8]], [1, [0.2, 2.6, 5], [0.3, 2.3, 1.8]]],
      go: (t) => { wet(t); sunk(t); sack.scale.setScalar(0.72); sack.position.set(-1.7, 0.7, 1.4); heap.q.visible = true; },
      cast: (t, k) => [{ ...boss(rage(t, 0.05, k)), at: [0.45, 0.7, 1.9], left: true, size: 1.06, say: k > 0.15 ? 'My ship sank\nand you bring\na BALL PIT?!' : undefined }, { ...him({ mood: 'calm', look: [0.7, -0.1] }), at: [-0.95, 0.7, 1.6] }],
    },
    balls_days: {
      show: ['sea', 'quay', 'ship', 'jet', 'pipe'], whip: 'both', night: (k) => Math.floor(k * 6) % 2 === 1,
      cam: [[0, [-1, 5.4, 12], [0, 1.4, -0.6]], [1, [0.9, 5.2, 12.4], [0, 1.4, -0.6]]],
      go: (t) => { wet(t); sunk(t); jet.set(() => null); },
      crowd: (t) => ({ n: 6, at: (i) => [-0.05 + (i % 3) * 0.72 + (i > 2 ? 0.3 : 0), 0.7, 3 - Math.floor(i / 3) * 0.85], left: (i) => i % 3 > 0, pose: (i) => folk(i, laugh(t, i)) }),
      cast: (t) => [{ ...him({ mood: 'strain', hands: [[52, 26], [84, 4 + 4 * Math.sin(t * 40)]], hold: hose }), at: [-1.2, 0.7, 2.4] }],
    },
    balls_cut: {
      show: ['cut'], whip: 'both',
      cam: [[0, [-0.6, 2.6, 12.6], [0, 2.4, 0]], [0.5, [0.2, 3, 14.4], [0, 2.9, 0]], [1, [0.4, 3.2, 15.4], [0, 3.2, 0]]],
      go: (t, k) => { fill(0.12 + 0.95 * k, t); const u = ramp(k, 0.55, 0.75); arrows.forEach((m) => (m.scale.setScalar(u + 1e-3), (m.position.y = 4.7 + 0.25 * Math.abs(Math.sin(t * 6))))); hold.position.y = 0.12 * ramp(k, 0.75, 1) + (k > 0.7 ? 0.03 * Math.sin(t * 30) : 0); hold.rotation.z = 0.02 * Math.sin(t * 2); },
    },
    balls_shake: {
      show: ['sea', 'quay', 'ship', 'bubbles'], whip: 'both',
      cam: [[0, [-0.3, 4.2, 10], [0.1, 1.6, 0]], [1, [0.2, 4, 9], [0.1, 1.4, -0.6]]],
      go: (t, k) => { wet(t, 0.08 + 0.2 * k); sunk(t, k); boil(t, 0.03 + ramp(k, 0.3, 1)); },
      cast: (t, k) => [{ ...boss({ mood: k > 0.35 ? 'shock' : 'bored', bare: false, look: [0.6, 0.2], lean: 0.03 * Math.sin(t * 40) * k, hands: [[-30, 70], [70, -10]], hold: (c) => { shape(c, '#fff8ea', () => c.roundRect(-26, -50, 52, 52, 8), 10); for (let i = 0; i < 3; i++) oval(c, '#8a5a34', -16 + i * 16, -64 - Math.abs(Math.sin(t * 20 + i)) * 40 * k, 8, 11, 6); } }), at: [-0.85, 0.7, 2.2], say: k > 0.5 ? 'Uhm...' : undefined }],
    },
    balls_rise: {
      show: ['sea', 'quay', 'ship', 'bubbles'], whip: 'both', hits: [[1.15, [0.2, 0.4, -3.4], 2.2]],
      cam: [[0, [0.2, 3.4, 10.4], [0.1, 1.5, -3]], [1, [-0.8, 5.2, 13.6], [0.1, 1.9, -4]]],
      go: (t, k) => { const u = ramp(k, 0.08, 0.5); const over = Math.sin(u * Math.PI) * 0.7; wet(t, 0.32 - 0.16 * k); lie(mix(0.12, 0.4, u) + over + 0.05 * Math.sin(t * 3), mix(1.22, 0, ramp(k, 0.05, 0.42)) - 0.12 * Math.sin(t * 5) * (1 - k)); boil(t, 1 - ramp(k, 0.5, 0.9)); },
      crowd: (t, k) => ({ n: 9, at: (i) => [-2.6 + i * 0.66, 0.7 + (k > 0.3 ? 0.18 * Math.abs(Math.sin(t * 8 + i)) : 0), 1.6 + (i % 2) * 0.8], pose: (i) => folk(i, cheer(t, i)), size: 0.76 }),
    },
    balls_hug: {
      show: ['sea', 'quay', 'ship'], whip: 'both',
      cam: [[0, [0.6, 2.7, 8.4], [0, 2, 1]], [1, [0.1, 2.5, 6.8], [0, 2, 1.5]]],
      go: (t) => { wet(t); lie(0.4 + 0.05 * Math.sin(t * 2), 0.02 * Math.sin(t * 2)); },
      cast: (t, k) => [{ ...boss({ mood: 'happy', mouth: talk(t), lean: 0.2, hands: [[74, -10], [96, -22]] }), at: [-0.62, 0.7 + 0.08 * Math.abs(Math.sin(t * 9)), 2.05], say: k > 0.2 ? 'I always\nbelieved you!' : undefined }, { ...him({ mood: 'strain', lean: -0.08, hands: [[-60, 20], [54, 30]] }), at: [0.38, 0.7 + 0.08 * Math.abs(Math.sin(t * 9)), 1.9], left: true }],
    },
    balls_patent: {
      show: ['office'], whip: 'both', hits: [[2.05, [0.1, 1.2, 0.5], 1.2]],
      cam: [[0, [0.5, 2.9, 9.4], [0, 2.2, -0.6]], [1, [-0.1, 2.5, 7.6], [0, 1.8, -0.4]]],
      cast: (t, k) => [{ kit: 'thinker', n: 1, mood: 'bored', mouth: 0, hands: [[-30, 60], [96, t > 1.75 && t < 2.05 ? -80 : t < 1.75 ? -30 : 30]], hold: (c) => { shape(c, '#6d4526', () => c.roundRect(-14, -60, 28, 50, 8), 9); shape(c, '#d8443c', () => c.roundRect(-34, -14, 68, 26, 5), 9); }, at: [-0.4, 0.35, -0.95], say: t > 2.05 ? 'NO.' : undefined }, { ...him({ mood: t > 2.05 ? 'shock' : 'happy', look: [0.6, 0], hands: [[-40, 60], [90, -10]] }), at: [1.3, 0, 1.1], left: true, size: 0.98 }],
    },
    balls_duck: {
      show: ['comic'], whip: 'both',
      cam: [[0, [0.6, 4.4, 13.4], [0, 3.6, 0]], [0.45, [0.1, 4.2, 9.4], [0, 4, 0]], [1, [-0.1, 4.2, 8.4], [0, 4.1, 0]]],
      cast: (t, k) => [
        { at: [-0.95, 3.35, 0.12], size: 0.98, draw: duck(t, { arm: 0.5 + 0.5 * Math.sin(t * 14), mouth: 0.4 + 0.4 * Math.sin(t * 9) }), tall: 1.9, say: k > 0.4 ? 'Quack.' : undefined },
        { at: [1.05, 3.2 + 0.35 * ramp(k, 0.3, 0.8) + 0.04 * Math.sin(t * 4), 0.1], tilt: 0.3 * (1 - ramp(k, 0.3, 0.8)), draw: (c) => { shape(c, '#fff8ea', () => { c.moveTo(-190, -90); c.lineTo(190, -90); c.quadraticCurveTo(150, 10, 90, 10); c.lineTo(-130, 10); c.closePath(); }); shape(c, '#e0483c', () => c.rect(-90, -150, 120, 58)); for (let i = 0; i < 22; i++) oval(c, '#ffffff', -170 + (i % 11) * 34, -104 - (i > 10 ? 24 : 0), 17, 17, 7); } },
        { at: [0.02, 4.15, 0.16], draw: (c) => { for (let i = 0; i < 7; i++) { const u = (t * 1.3 + i / 7) % 1; oval(c, '#ffffff', -90 + u * 260, -30 - 150 * u * (1 - u) * 2 + u * 60, 17, 17, 7); } } },
      ],
    },
    balls_end: {
      show: ['sea', 'quay', 'ship', 'jet', 'sack'], whip: 'in',
      cam: [[0, [-0.6, 4.6, 10.6], [0, 1.6, 0]], [0.8, [0.1, 4.4, 9.8], [0.05, 1.55, 0]], [1, START[1], START[2]]],
      go: (t) => { pumpShot(t); sack.position.set(-1.95, 0.7, 2.2); },
      cast: (t, k) => [{ ...pumping(t), at: [-0.85, 0.7, 1.9] }, { at: [1, 0.7, 2], left: true, size: 0.98, draw: duck(t, { arm: 0.5 + 0.5 * Math.sin(t * 14), mouth: k > 0.55 ? talk(t) : 0 }), tall: 1.95, say: k > 0.5 && k < 0.95 ? 'I want\nmy money.' : undefined }],
    },
  } satisfies Record<string, Shot>;
});

// ============ The hotel that went up with everybody inside ============
export const hotels = (): Act => tale(['#8d6a48', 'earth'], (s) => {
  const [brick, cream, glass, iron, wood] = [mat('#b8583c', 'brick'), mat('#fff0d0', 'plaster'), mat('#ffe39a', undefined, 0.3), mat('#4a5264', undefined, 0.4, 0.6), mat('#8a5a34', 'plank')];
  const H = 8.6;
  // ---- the hotel; its floor is at 0 of its own group ----
  const hotel = s.part('hotel');
  const body = new G3(); hotel.add(body);
  box(body, 6.4, H, 4.4, brick, [0, 0, -2.2]);
  box(body, 6.8, 0.5, 4.8, cream, [0, H, -2.2]); box(body, 6.6, 0.3, 4.6, cream, [0, 1.95, -2.2]);
  const dark = mat('#3a4a66', undefined, 0.25, 0.2);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { if (y === 0 && x === 2) continue; const [px, py] = [-2.4 + x * 1.2, 0.55 + y * 1.62]; box(body, 0.74, 1.06, 0.12, cream, [px, py - 0.06, 0.02], false); box(body, 0.58, 0.88, 0.1, (x * 3 + y) % 4 === 1 ? dark : glass, [px, py + 0.02, 0.06], false); box(body, 0.9, 0.1, 0.22, cream, [px, py - 0.12, 0.08]); }
  box(body, 1.1, 1.75, 0.14, mat('#2f7a5a', 'plank'), [0, 0, 0.04]); box(body, 1.5, 0.16, 0.9, mat('#d8443c'), [0, 1.86, 0.4]);
  paint(body, 3.6, 0.72, (c) => { c.fillStyle = '#17324a'; c.fillRect(0, 0, 800, 160); c.fillStyle = '#ffd23c'; c.font = '900 118px Georgia, serif'; c.textAlign = 'center'; c.fillText('HOTEL', 400, 122); }, [0, 2.62, 0.3], 800);
  box(body, 1.2, 0.46, 0.5, cream, [1.2, 3.2, 0.3]); box(body, 1.34, 0.1, 0.6, wood, [1.2, 3.66, 0.3]);
  const cracks = paint(body, 3, 5, (c) => { c.strokeStyle = '#1a1018'; c.lineWidth = 13; for (const pts of [[[200, 0], [150, 120], [230, 230], [120, 390], [190, 500], [140, 666]], [[230, 230], [330, 320], [300, 430]], [[120, 390], [30, 450]]]) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } }, [0.3, 5, 0.16]);
  cracks.visible = false;
  const up = (y: number, tilt = 0) => { body.position.set(0, y, 0); body.rotation.z = tilt; cracks.visible = false; };
  // ---- the pit with screws ----
  const pit = s.part('pit');
  box(pit, 7.4, 0.5, 5, mat('#4f3826', 'earth'), [0, -0.48, -2.2]);
  const screws: { g: G3; rod: Mesh; bar: Mesh }[] = [];
  for (let i = 0; i < 9; i++) for (const z of [0, -1.8]) {
    const g = new G3(); g.position.set(-2.9 + i * 0.725, 0, z - 0.25);
    box(g, 0.5, 0.16, 0.5, wood, [0, 0, 0]); pole(g, 0.17, 0.2, iron, [0, 0.16, 0]);
    const rod = pole(g, 0.085, 1, mat('#aab4c4', undefined, 0.3, 0.8), [0, 0, 0]); rod.geometry.translate(0, 0.5, 0); rod.position.y = 0.2;
    const bar = box(g, 0.75, 0.07, 0.07, iron, [0, 0.42, 0]); pit.add(g); screws.push({ g, rod, bar });
  }
  const beam = box(pit, 6.6, 0.26, 0.5, wood, [0, 0, -0.2]);
  const jack = (y: number, t: number, turn = 1) => { screws.forEach(({ rod, bar }, i) => { rod.scale.y = Math.max(0.05, y - 0.42); bar.rotation.y = turn * (Math.sin(t * 5) * 0.7 + i * 0.4); }); beam.position.y = y - 0.13; };
  // ---- the street ----
  const street = s.part('street');
  const HOMES = [[-6.6, 6.4, '#e9b872'], [-11.4, 5, '#8fb0c4'], [6.6, 5.6, '#cf8f7a'], [11.4, 7, '#d9cfa8']] as const;
  const homes = HOMES.map(([x, h, col], n) => { const g = new G3(); box(g, 4.2, h, 4, mat(col, n % 2 ? 'brick' : 'plank'), [0, 0, 0]); box(g, 4.5, 0.4, 4.3, cream, [0, h, 0]); for (let y = 0; y < 3; y++) for (let q = 0; q < 3; q++) box(g, 0.6, 0.9, 0.1, y + q === 2 ? dark : glass, [-1.3 + q * 1.3, 0.7 + y * 1.6, 2.03], false); g.position.set(x, 0, -2.6); street.add(g); return g; });
  for (let i = 0; i < 7; i++) box(street, 5, 4 + (i % 3) * 1.4, 3, mat(['#c9a27a', '#a8b8b0', '#d8b48a'][i % 3], 'brick'), [-21 + i * 7, 0, -13]);
  const puddle = new MeshStandardMaterial({ color: '#5a4028', roughness: 0.15 });
  const mud = s.part('mud');
  for (const [x, z, r] of [[-1.2, 2.2, 1.3], [1.4, 1.2, 1], [0.6, 3.6, 0.9], [-3, 0.6, 1.1], [3.4, 3, 1.2]]) put(mud, new SphereGeometry(r, 28, 10), puddle, [x, 0, z], false).scale.y = 0.04;
  // The new street, a slab with a stone wall, and pipes inside.
  const slab = s.part('slab');
  const road = new G3(); slab.add(road);
  box(road, 40, 1.8, 7, mat('#a08a70', 'stone'), [0, -1.8, 0]); box(road, 40, 0.1, 7, mat('#c9bfae', 'cobble'), [0, 0, 0]); box(road, 40, 0.18, 0.4, cream, [0, 0.02, -3.4]);
  const sewer = s.part('sewer');
  const tube = pole(sewer, 0.55, 14, mat('#6f8a8f', undefined, 0.5, 0.3), [0, 0, 0]); tube.rotation.z = Math.PI / 2; tube.position.set(0, 0.55, 2.2);
  const steps = s.part('steps');
  const treads = Array.from({ length: 6 }, (_, i) => box(steps, 1.7, 1, 0.34, cream, [0, 0, 0.5 + (5 - i) * 0.3]));
  /** A stair up to this height; the steps are the same, only higher. */
  const climb = (y: number) => treads.forEach((m, i) => { const h = (y * (i + 1)) / 6; m.scale.y = Math.max(0.02, h); m.position.y = h / 2; });
  const ladder = s.part('ladder');
  for (const x of [-0.3, 0.3]) box(ladder, 0.09, 3, 0.09, wood, [x, 0, 0]); for (let i = 0; i < 7; i++) box(ladder, 0.6, 0.08, 0.08, wood, [0, 0.25 + i * 0.4, 0]);
  // ---- the dining room ----
  const dining = s.part('dining');
  room(dining, '#a83a4a', ['#6d4526', 'plank']);
  for (const x of [-1.15, 1.35]) (pole(dining, 0.95, 0.09, mat('#fffaf0'), [x, 1.02, 0.1], 0.95, 40), pole(dining, 0.92, 0.5, mat('#fffaf0'), [x, 0.55, 0.1], 0.95, 40), pole(dining, 0.1, 1, wood, [x, 0, 0.1]));
  for (const x of [-1.15, 1.35]) (pole(dining, 0.3, 0.1, mat('#ffffff', undefined, 0.3), [x, 1.11, 0.4], 0.4, 28), pole(dining, 0.33, 0.02, mat('#f0a02c', undefined, 0.2), [x, 1.2, 0.4], 0.33, 28));
  const lampG = new G3(); lampG.position.set(0.1, 7.2, -1.2); dining.add(lampG); pole(lampG, 0.03, 2.4, iron, [0, -2.4, 0]); put(lampG, new TorusGeometry(0.8, 0.06, 10, 32), mat('#e8b93a', undefined, 0.3, 0.6), [0, -2.5, 0]).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) put(lampG, new SphereGeometry(0.13, 12, 10), new MeshBasicMaterial({ color: '#fff3c0' }), [0.8 * Math.cos(i), -2.32, 0.8 * Math.sin(i)], false);
  framed(dining, 2, 1.3, (c) => { c.fillStyle = '#9fd4ea'; c.fillRect(0, 0, 400, 260); c.fillStyle = '#6faa55'; c.beginPath(); c.ellipse(120, 280, 220, 110, 0, 0, TAU); c.fill(); c.fillStyle = '#e9f6ff'; c.beginPath(); c.moveTo(210, 210); c.lineTo(300, 60); c.lineTo(390, 210); c.fill(); }, [-1.6, 4.2, -4.3]);
  tree(s.part('street'), [-3.9, 0, 3.4], 3.4);

  const hero = (p: Half = {}): Half => gent(2, '#2f7ac0', { scarf: true, mood: 'smug', ...p });
  const owner = (p: Half = {}): Half => gent(0, '#6a2f4f', { mood: 'angry', ...p });
  const guest = (p: Half = {}): Half => gent(1, '#5f7a4a', { mood: 'calm', ...p });
  const COATS = ['#c8603a', '#3f7fc4', '#8a6a4a', '#5f9a4a', '#a8863a'];
  const man = (i: number, p: Half): Half & { kit: Pose2['kit'] } => ({ kit: 'gent', n: 3 + 4 * i, coat: COATS[i % 5], ...p });
  const whistle = (c: Ctx2) => { shape(c, '#d9dee6', () => { c.moveTo(-34, -10); c.lineTo(8, -14); c.arc(18, 4, 20, -1.6, 2.6); c.lineTo(-34, 4); c.closePath(); }, 9); };
  /** Men at the screws in front of the hotel. */
  const crew = (t: number, n = 9, z = 0.75) => ({ n, at: (i: number): At => [-3 + i * 0.75, -0.02, z], left: () => false, pose: (i: number) => man(i, lever(t)), size: 0.74 });
  const START: [number, At, At] = [0, [0.9, 1.7, 11.2], [0.1, 3.05, 0]];

  return {
    hotel_up: {
      show: ['hotel', 'pit', 'street'], whip: 'out',
      cam: [START, [0.5, [0.5, 1.8, 11.8], [0.1, 3.4, 0]], [1, [-0.6, 2.4, 13], [0, 4, 0]]],
      go: (t, k) => { const y = mix(0.7, 1.5, k) + 0.02 * Math.sin(t * 20); up(y); jack(y, t); },
      crowd: (t) => crew(t),
      cast: (t, k) => [{ ...guest({ mood: 'happy', mouth: 0.5, hands: [[-60, 30], [104, -80 + 16 * Math.sin(t * 9)]] }), at: [1.2, mix(0.7, 1.5, k) + 3.3, 0.2], size: 0.66 }],
    },
    hotel_mud: {
      show: ['street', 'mud', 'hotel'], whip: 'both',
      cam: [[0, [-1.2, 3.4, 10], [-0.1, 1.1, 1]], [1, [0.6, 2.9, 9], [0.1, 1, 1.4]]],
      go: () => up(0),
      cast: (t, k) => [{ ...owner({ mood: 'shock', mouth: 0.6, hands: [[-100, -40 + 10 * Math.sin(t * 12)], [110, -44]] }), at: [-0.85, mix(-0.1, -0.66, ramp(k, 0, 0.7)), 2.2], say: k > 0.35 ? 'My shoes!' : undefined }, { kit: 'lady', n: 1, ...stroll(t, 0, 0.8), mood: 'angry', at: [1.1, -0.24, 1.2], left: true }, { ...man(3, { mood: 'happy', mouth: 0.5 }), at: [0.75, -1.05, 3.5], size: 0.95 }],
    },
    hotel_street: {
      show: ['street', 'hotel', 'slab', 'sewer'], whip: 'both', hits: [[1.7, [0, 1.8, 2], 1.3]],
      cam: [[0, [1.6, 3.4, 12], [0, 1.5, 0]], [1, [-0.8, 5.2, 12.4], [0, 1.9, 0]]],
      go: (t, k) => { up(0); road.position.set(0, mix(-0.4, 1.8, ramp(k, 0.25, 0.62)), 4.8); tube.visible = k < 0.55; },
      crowd: (t, k) => ({ n: 5, at: (i) => [-2.4 + i * 1.2, mix(-0.4, 1.8, ramp(k, 0.25, 0.62)) + 0.1, 3 + (i % 2) * 0.8], pose: (i) => man(i, k > 0.6 ? cheer(t, i) : { mood: 'strain', ...stroll(t, i, 1) }) }),
    },
    hotel_hole: {
      show: ['street', 'hotel', 'slab', 'ladder'], whip: 'both',
      cam: [[0, [0.7, 9, 8.4], [0, 1.2, 0.9]], [1, [0.2, 7.6, 6.6], [0, 1, 0.9]]],
      go: (t) => { up(0); road.position.set(0, 1.8, 6); ladder.position.set(0.95, 0, 1.75); ladder.rotation.x = -0.12; },
      cast: (t, k) => [{ ...guest({ mood: 'bored', look: [0.2, -0.9], hands: [[-40, 60], [70, 60]], hold: (c) => { shape(c, '#8a5a34', () => c.roundRect(-42, 0, 84, 66, 8)); } }), at: [-0.5, 0, 0.9], size: 0.9, say: k > 0.3 ? 'Is this the\nbasement?' : undefined }],
    },
    hotel_rage: {
      show: ['street', 'hotel'], whip: 'both',
      cam: [[0, [-0.7, 2.6, 8.6], [0, 1.9, 1]], [1, [0.4, 2.4, 5.8], [0.35, 1.85, 1.6]]],
      go: () => up(0),
      cast: (t, k) => [{ ...man(0, { mood: 'calm', hands: [[-40, 60], [90, -30]], hold: (c) => { bone(c, '#8a5a34', 12, [0, 60], [0, -100]); shape(c, '#4a5264', () => c.roundRect(-62, -136, 124, 56, 8)); } }), at: [-1.05, 0, 1.7], say: k < 0.36 ? 'Smash it.' : undefined }, { ...owner(rage(t, 0.34, k)), at: [0.55, 0, 1.8], left: true, size: 1.04, say: k > 0.42 ? 'SMASH\nMY HOTEL?!' : undefined }],
    },
    hotel_hero: {
      show: ['street', 'hotel'], whip: 'both',
      cam: [[0, [0.8, 2.5, 8.8], [0, 1.7, 1]], [1, [-0.2, 2.2, 6.8], [-0.1, 1.7, 1.4]]],
      go: () => up(0),
      cast: (t, k) => [{ ...hero(k < 0.3 ? stroll(t, 0, 1.6) : { mouth: talk(t), hands: [[-40, 44], [92, -40]] }), at: [mix(-3.2, -0.75, ramp(k, 0, 0.32)), 0, 1.8], say: k > 0.55 ? 'Shhh. They\'re\nsleeping.' : undefined }, { ...owner({ mood: 'bored', look: [0.6, 0], rage: 0.4 * (1 - k) }), at: [1, 0, 1.6], left: true }],
    },
    hotel_screws: {
      show: ['street', 'hotel', 'pit'], whip: 'both',
      cam: [[0, [-3.2, 0.95, 4.6], [-1.4, 0.55, -0.2]], [1, [2.4, 1.1, 5.4], [0.9, 0.7, -0.2]]],
      go: (t, k) => { up(1.05); jack(1.05, t, 0.3); screws.forEach(({ g }, i) => { const u = ramp(k, i * 0.035, i * 0.035 + 0.16); g.position.y = 3 * (1 - u); g.visible = u > 0; }); },
      cast: (t, k) => [{ ...hero({ mood: 'happy', mouth: talk(t), hands: [[-40, 44], [104, -20]] }), at: [mix(-1.6, 1.7, k), 0, 1.2], size: 0.62 }],
    },
    hotel_turn: {
      show: ['street', 'hotel', 'pit'], whip: 'both',
      cam: [[0, [0.3, 1.6, 6.6], [0, 1.1, 0.4]], [0.4, [0.3, 1.9, 8.6], [0, 1.4, 0]], [1, [0, 2.6, 11.4], [0, 2.4, 0]]],
      go: (t, k) => { const y = 1 + 0.35 * ramp(k, 0.35, 1); screws.forEach(({ g }) => ((g.position.y = 0), (g.visible = true))); up(y); jack(y, t, k > 0.35 ? 1 : 0); },
      crowd: (t, k) => ({ ...crew(k > 0.35 ? t : 0, 9, 0.7), size: 0.8 }),
      cast: (t, k) => [{ ...hero({ mood: 'happy', mouth: 0, hands: [[-54, 20], [66, -62]], hold: whistle }), at: [0.2, 0, 2.7], size: 0.95, say: k > 0.3 && k < 0.7 ? 'TWEET!' : undefined }],
    },
    hotel_tilt: {
      show: ['street', 'hotel', 'pit'], whip: 'both', hits: [[1.5, [1.4, 1.2, 0.6], 1.3]],
      cam: [[0, [0.6, 2.2, 10.6], [0, 2.6, 0]], [1, [1, 2.4, 11.6], [0.1, 3.2, 0]]],
      go: (t, k) => { const u = ramp(k, 0.2, 0.5); up(1.1 + 0.25 * u, 0.1 * u + 0.006 * Math.sin(t * 30)); cracks.visible = t > 1.5; jack(1.1, t); },
      crowd: (t) => ({ ...crew(t, 8), pose: (i) => man(i, { mood: 'shock', mouth: 0.8, hands: [[-100, -60], [110, -64]] }) }),
      cast: (t, k) => [{ ...man(8, k < 0.45 ? { ...lever(t * 4), mood: 'happy' } : { mood: 'shock', look: [-0.4, -0.7], hands: [[-60, 20], [60, 20]] }), at: [2, 0, 1.6], left: true, say: k > 0.5 ? 'Oops.' : undefined }],
    },
    hotel_soup: {
      show: ['dining'], whip: 'both',
      cam: [[0, [-0.6, 3.2, 12], [0.1, 2, -0.2]], [1, [0.3, 2.7, 10.2], [0.1, 1.8, 0]]],
      go: (t) => { lampG.rotation.z = 0.05 * Math.sin(t * 2.2); },
      cast: (t, k) => [
        { ...guest({ mood: 'happy', hands: [[-20, 50], [80, 8 - 34 * Math.max(0, Math.sin(t * 4))]], hold: (c) => { bone(c, '#d9dee6', 7, [0, 0], [44, 14]); oval(c, '#eef2f7', 56, 18, 18, 11, 7); } }), at: [-1.45, 0, -0.85] },
        { kit: 'lady', n: 1, mood: 'happy', mouth: k > 0.3 ? talk(t) : 0, hands: [[-40, 60], [70, 10]], at: [1.45, 0, -0.9], left: true, say: k > 0.35 ? 'So quiet\nhere.' : undefined },
      ],
    },
    hotel_steps: {
      show: ['street', 'hotel', 'steps'], whip: 'both',
      cam: [[0, [2.6, 2.6, 9.6], [0, 1.7, 0.6]], [1, [2.2, 2.8, 9.2], [0, 2, 0.6]]],
      go: (_, k) => { const y = [0.5, 1.1, 1.8][Math.min(2, Math.floor(k * 3))]; up(y); climb(y); },
      cast: (t, k) => { const [d, u] = [Math.min(2, Math.floor(k * 3)), (k * 3) % 1]; const y = [0.5, 1.1, 1.8][d]; return [{ ...guest(d < 2 ? { ...stroll(t, 0, 1.6), mood: d ? 'strain' : 'calm' } : { mood: 'strain', lean: 0.34, hands: [[70, -30], [104, -50]], feet: [[-40, 0], [46, -44]] }), at: [0, y * ramp(u, 0.1, 0.9), mix(2.6, 0.75, ramp(u, 0, 0.9))], size: 0.8, say: d === 2 ? 'Am I\nshrinking?' : undefined }]; },
    },
    hotel_window: {
      show: ['street', 'hotel', 'steps'], whip: 'both',
      cam: [[0, [-0.6, 2.4, 7.4], [-1, 1.5, 0.6]], [1, [-1.8, 1.6, 8.4], [-1.1, 2.4, 0.4]]],
      go: (_, k) => { const y = k < 0.4 ? 0 : 1.83; up(y); climb(Math.max(0.05, y)); },
      cast: (t, k) => [{ ...guest(k < 0.4 ? { mood: 'happy', look: [0.6, -0.1], hands: [[-40, 60], [70, 60]] } : { mood: 'shock', look: [0.4, -0.9], hands: [[-60, 20], [90, -96]] }), at: [-1.9, 0, 0.95], say: k > 0.55 ? 'I drank\nONE beer.' : undefined }],
    },
    hotel_city: {
      show: ['street', 'hotel'], whip: 'both',
      cam: [[0, [-7, 5, 24], [-3.4, 3.6, -2]], [1, [3, 8, 31], [0, 4.2, -2]]],
      go: (t, k) => { up(1.8); homes.forEach((g, i) => (g.position.y = 1.9 * ramp(k, 0.1 + i * 0.14, 0.32 + i * 0.14))); },
      crowd: (t) => ({ n: 30, at: (i, a) => [-7 + i * 0.48, 0, 2 + a * 3], pose: (i) => man(i, cheer(t, i)) }),
      cast: (t) => [{ ...hero({ mood: 'happy', mouth: 0.6, hands: [[-54, 20], [110, -90]] }), at: [0, 0, 8], size: 1.5 }],
    },
    hotel_end: {
      show: ['street', 'hotel', 'pit'], whip: 'in',
      cam: [[0, [0.6, 3.6, 8.8], [0.5, 4.2, 0]], [0.42, [0.8, 2.6, 9.4], [0.3, 3.2, 0.2]], [0.62, [0.8, 1.5, 8.6], [0.1, 1.5, 0.3]], [0.86, [0.8, 1.6, 9.8], [0.1, 2.2, 0.2]], [1, START[1], START[2]]],
      go: (t, k) => { homes.forEach((g) => (g.position.y = 0)); const y = mix(1.3, 0.7, ramp(k, 0.8, 1)); up(y); jack(y, t); },
      crowd: (t, k) => ({ ...crew(t), pose: (i) => man(i, k > 0.42 && k < 0.85 ? { mood: 'happy', mouth: 0.6, hands: [[-40, 60], [104, -90 + 14 * Math.sin(t * 9 + i)]] } : lever(t)) }),
      cast: (t, k) => [{ ...guest({ mood: k > 0.36 ? 'shock' : 'bored', look: [0.2, 0.9], lean: 0.2, hands: [[-60, 40], [70, 40]] }), at: [1.2, mix(1.3, 0.7, ramp(k, 0.8, 1)) + 3.3, 0.2], size: 0.66 }, { ...man(1, { mood: 'happy', mouth: talk(t), hands: [[-40, 60], [110, -90]] }), at: [-0.7, 0, 1.7], size: 0.8, say: k > 0.42 && k < 0.92 ? 'Good\nmorning!' : undefined }],
    },
  } satisfies Record<string, Shot>;
});
