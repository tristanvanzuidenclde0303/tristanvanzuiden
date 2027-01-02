import { CylinderGeometry, Group as G3, MeshBasicMaterial, MeshStandardMaterial, type Object3D, SphereGeometry, TorusGeometry } from 'three';
import { cam, thing } from './dogs1';
import { mix, ramp, talk, TAU, type Act } from './film3d';
import { gent, laugh, rage } from './hits1';
import { person, type Ctx2, type Pose2 } from './people';
import { box, mat, pole, put, type At } from './stage3d';
import { bits, cheer, fall, framed, gable, hills, paint, panic, room, stroll, tale, town, tree, type Shot, type Who } from './tale3d';
import { bone, eye, oval, shape } from './tales2';

type Half = Partial<Pose2>;
const words = (c: CanvasRenderingContext2D, txt: string, x: number, y: number, px: number, col = '#17131d') => { c.fillStyle = col; c.font = `900 ${px}px "Sora Variable", Sora, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, y); };

// ============ The car that breaks on purpose ============
type EggMood = 'happy' | 'shock' | 'calm';
/** An egg with a face and a seat belt. */
const egg = (c: Ctx2, t: number, mood: EggMood, belt = true) => {
  shape(c, '#fff3e0', () => { c.moveTo(0, -196); c.bezierCurveTo(62, -196, 84, -96, 80, -66); c.bezierCurveTo(74, 14, -74, 14, -80, -66); c.bezierCurveTo(-84, -96, -62, -196, 0, -196); });
  if (belt) bone(c, '#33405e', 13, [-62, -122], [66, -36]);
  const r = mood === 'shock' ? 24 : 19;
  for (const x of [-16, 38]) eye(c, x, -128, r, t, [0.4, 0]);
  if (mood === 'shock') oval(c, '#7a2230', 14, -84, 15, 19, 7);
  else shape(c, '#7a2230', () => { c.moveTo(-10, -96); c.quadraticCurveTo(14, mood === 'happy' ? -54 : -80, 38, -96); c.closePath(); }, 7);
};
const auto = (to: Object3D, col: string, strong = false) => {
  const g = new G3(); to.add(g);
  const [paintwork, chrome, dark, seat] = [mat(col, undefined, strong ? 0.4 : 0.3, strong ? 0.55 : 0.15), mat('#e6ebf2', undefined, 0.22, 0.7), mat('#1d1a26'), mat('#f0dcb4')];
  const glass = new MeshStandardMaterial({ color: '#cfeefc', transparent: true, opacity: 0.1, roughness: 0.1, depthWrite: false });
  const wheel = (x: number, z: number) => { const w = new G3(); for (const [r, d, m] of [[0.42, 0.26, dark], [0.24, 0.29, chrome], [0.09, 0.33, mat(col)]] as const) put(w, new CylinderGeometry(r, r, d, 28), m, [0, 0, 0]).rotation.x = Math.PI / 2; w.position.set(x, 0.42, z); g.add(w); return w; };
  const back = [wheel(-0.95, -0.78), wheel(-0.95, 0.78)];
  const front = [wheel(1.32, -0.78), wheel(1.32, 0.78)];
  // The middle: floor, two sides, roof on four posts, open enough to look inside.
  box(g, 1.75, 0.2, 1.6, paintwork, [0, 0.42, 0]); box(g, 1.75, 0.55, 0.1, paintwork, [0, 0.5, -0.78]); box(g, 0.32, 0.55, 0.1, paintwork, [-0.72, 0.5, 0.78]);
  box(g, 0.1, 0.55, 1.6, paintwork, [0.83, 0.5, 0]); box(g, 0.7, 0.62, 1.64, paintwork, [-1.2, 0.44, 0]);
  box(g, 1.72, 0.14, 1.62, paintwork, [-0.04, 1.86, 0]); box(g, 1.5, 0.1, 1.4, paintwork, [-0.04, 1.98, 0]);
  for (const x of [-0.82, 0.76]) for (const z of [-0.74, 0.74]) box(g, 0.1, 0.86, 0.1, chrome, [x, 1.03, z]);
  for (const z of [-0.76, 0.76]) { const fin = box(g, 0.75, 0.2, 0.1, paintwork, [-1.2, 1.04, z]); fin.rotation.z = -0.16; put(g, new SphereGeometry(0.09, 14, 10), new MeshBasicMaterial({ color: '#ff5a4a' }), [-1.58, 0.95, z], false); }
  box(g, 0.14, 0.16, 1.74, chrome, [-1.6, 0.44, 0]);
  box(g, 0.2, 0.9, 1.2, seat, [-0.62, 0.62, 0]); box(g, 0.75, 0.2, 1.2, seat, [-0.3, 0.58, 0]);
  box(g, 0.02, 0.78, 1.42, glass, [0.79, 1.05, 0], false); box(g, 1.5, 0.78, 0.02, glass, [0, 1.05, -0.76], false);
  const door = new G3(); door.position.set(0.78, 0, 0.8); g.add(door);
  box(door, 1.32, 0.56, 0.1, paintwork, [-0.67, 0.5, 0]); box(door, 1.3, 0.78, 0.02, glass, [-0.67, 1.06, 0], false); box(door, 0.24, 0.06, 0.06, chrome, [-1.12, 0.86, 0.08]);
  // The nose: three plates that can fold like paper.
  const plates = [0, 1, 2].map(() => { const q = new G3(); box(q, 0.5, 0.5, 1.6, paintwork, [0.23, 0.46, 0]); box(q, 0.47, 0.04, 0.12, chrome, [0.23, 0.96, 0]); g.add(q); return q; });
  const nose = new G3(); g.add(nose);
  box(nose, 0.1, 0.46, 1.5, chrome, [0.05, 0.48, 0]); for (let i = 0; i < 5; i++) box(nose, 0.04, 0.05, 0.8, dark, [0.11, 0.55 + i * 0.075, 0], false);
  box(nose, 0.16, 0.17, 1.8, chrome, [0.12, 0.34, 0]);
  const lights = [-0.58, 0.58].map((z) => { put(nose, new TorusGeometry(0.19, 0.05, 10, 24), chrome, [0.12, 0.78, z]).rotation.y = Math.PI / 2; const l = put(nose, new SphereGeometry(0.17, 18, 12), new MeshBasicMaterial({ color: '#fff3b0' }), [0.09, 0.78, z], false); l.scale.x = 0.6; return l; });
  if (strong) for (let i = 0; i < 4; i++) for (const z of [-0.84, 0.84]) for (const q of [-1.42, 0.98]) put(g, new SphereGeometry(0.05, 10, 8), chrome, [q + i * 0.32 - (q < 0 ? 0 : 0), 0.86, z]);
  // The egg that did not make it.
  const mess = new G3(); g.add(mess);
  const [yolk, white] = [mat('#ffb81c', undefined, 0.25), mat('#fffdf2', undefined, 0.25)];
  for (let i = 0; i < 15; i++) { const b = put(mess, new SphereGeometry(0.1 + (i % 4) * 0.045, 16, 12), i % 3 ? yolk : white, [0.74, 1.15 + ((i * 0.37) % 1) * 0.62, -0.6 + ((i * 0.618) % 1) * 1.2], false); b.scale.x = 0.25; if (i % 4 === 0) box(mess, 0.03, 0.3 + (i % 3) * 0.12, 0.06, yolk, [0.72, 0.9, b.position.z], false); }
  for (let i = 0; i < 6; i++) put(mess, new SphereGeometry(0.17, 16, 12), i % 2 ? yolk : white, [-0.4 + i * 0.17, 0.8, 0.1 + (i % 3) * 0.2], false).scale.y = 0.35;
  for (let i = 0; i < 5; i++) { const s = put(mess, new SphereGeometry(0.13, 12, 8, 0, 2.4, 0, 1.4), mat('#fff3e0'), [-0.35 + i * 0.2, 0.86, 0.35 - (i % 2) * 0.3]); s.rotation.set(i, i * 2, i * 0.7); }
  return { g, length: (u: number) => 0.88 + 1.38 * Math.cos(1.2 * u) + 0.2,
    pose(o: { x?: number; z?: number; y?: number; turn?: number; crush?: number; door?: number; mess?: boolean; roll?: number }) {
      const u = o.crush ?? 0;
      g.visible = true; g.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0); g.rotation.y = o.turn ?? 0;
      let [x, y] = [0.86, 0];
      plates.forEach((q, i) => { const a = 1.2 * u * (i % 2 ? -1 : 1); q.position.set(x, y, 0); q.rotation.z = a; q.rotation.x = u * 0.12 * (i - 1); q.scale.y = 1 - 0.45 * u; q.position.y += 0.34 * u; x += 0.46 * Math.cos(a); y += 0.46 * Math.sin(a) * 0.8; });
      nose.position.set(x, y * 0.5 + 0.12 * u, 0); nose.rotation.z = 0.35 * u; nose.rotation.x = 0.16 * u; lights[1].position.y = 0.78 - 0.18 * u;
      front.forEach((w, i) => { w.position.x = 1.32 - 0.34 * u; w.rotation.x = u * 0.3 * (i ? 1 : -1); w.rotation.z = -(o.roll ?? 0); }); back.forEach((w) => (w.rotation.z = -(o.roll ?? 0)));
      door.rotation.y = -1.25 * (o.door ?? 0); mess.visible = !!o.mess;
    } };
};

export const crashes = (): Act => tale(['#b9ab8c', 'earth'], (s) => {
  const WALL = 1.75;
  const [concrete, yellow, black, white] = [mat('#cfcac0', 'stone'), mat('#ffc21a'), mat('#1d1a26'), mat('#fffaf0')];
  // ---- the test yard ----
  const yard = s.part('yard');
  box(yard, 60, 0.04, 4.6, mat('#6b6f7c', 'cobble'), [-22, 0, 0], false).castShadow = false; for (let i = 0; i < 16; i++) box(yard, 0.9, 0.05, 0.12, white, [-24 + i * 1.7, 0.01, 1.5], false);
  hills(yard, '#8fb56a', '#a5c67a', -40);
  for (const [x, z, h] of [[-7, -9, 5], [-3.4, -12, 6], [6, -10, 5.4], [9, -13, 6]]) tree(yard, [x, 0, z], h);
  box(yard, 9, 3.6, 4, mat('#d9804a', 'brick'), [-2.4, 0, -10]); gable(yard, 9.8, 1.7, 4.4, mat('#5f6d80', 'plank'), [-2.4, 3.6, -10]);
  for (const x of [-4.6, -0.6]) box(yard, 2.4, 2.3, 0.1, mat('#3f5f8a', 'plank'), [x, 0, -7.96]);
  for (let i = 0; i < 9; i++) { put(yard, new CylinderGeometry(0.05, 0.2, 0.55, 16), mat('#f5732a'), [-6 + i * 0.95, 0.28, -2.6]); box(yard, 0.42, 0.05, 0.42, mat('#f5732a'), [-6 + i * 0.95, 0, -2.6]); }
  const wall = s.part('wall');
  box(wall, 1.2, 2.5, 3.6, concrete, [WALL + 0.6, 0, 0]); for (let i = 0; i < 7; i++) box(wall, 0.05, 0.3, 0.52, i % 2 ? black : yellow, [WALL - 0.01, 2.1, -1.56 + i * 0.52], false); for (let i = 0; i < 3; i++) box(wall, 0.4, 0.3, 0.06, i % 2 ? black : yellow, [WALL + 0.2 + i * 0.4, 2.1, 1.82], false);
  // ---- the hall where they are made ----
  const hall = s.part('hall');
  room(hall, '#8fa9b8', ['#c4b8a4', 'tile'], '#e0683a');
  for (const x of [-2.4, 0, 2.4]) { box(hall, 1.7, 1.6, 0.08, new MeshBasicMaterial({ color: '#d5f0fb' }) as never, [x, 3, -4.42], false); for (const q of [-0.42, 0, 0.42]) box(hall, 0.07, 1.6, 0.14, white, [x + q, 3, -4.38], false); }
  const sign = s.part('sign');
  paint(sign, 3.9, 0.95, (c) => { c.fillStyle = '#1b2f58'; c.fillRect(0, 0, 900, 220); words(c, 'SAFEST CAR?', 450, 114, 112, '#ffd23c'); }, [0, 4.1, -3.9], 900);
  const [steel, red, blue] = [auto(s.part('steel'), '#9aa6b6', true), auto(s.part('red'), '#e2432f'), auto(s.part('blue'), '#3f7fc4')];
  const plinth = s.part('plinth'); for (const x of [-0.55, 0.55]) { pole(plinth, 0.4, 0.7, mat('#8a5a34', 'plank'), [x, 0, 1.4], 0.42); pole(plinth, 0.26, 0.12, white, [x, 0.7, 1.4], 0.32); }
  const news = s.part('news');
  const sheet = paint(news, 3, 3.9, (c) => {
    c.fillStyle = '#f7f1e2'; c.fillRect(0, 0, 900, 1170); words(c, 'THE DAILY HONK', 450, 76, 78); c.fillStyle = '#17131d'; c.fillRect(40, 134, 820, 8);
    words(c, 'THE BISCUIT', 450, 236, 118); words(c, 'CAR!', 450, 362, 138, '#d8342c');
    c.fillStyle = '#d9cdb2'; c.fillRect(70, 460, 760, 400); shape(c, '#e2b06a', () => c.roundRect(200, 590, 500, 160, 60)); shape(c, '#e2b06a', () => c.roundRect(300, 500, 270, 130, 44)); for (const x of [310, 590]) (oval(c, '#17131d', x, 760, 56, 56), oval(c, '#fffaf0', x, 760, 20, 20, 0)); for (const [x, y] of [[250, 640], [400, 690], [520, 640], [640, 690], [360, 560], [480, 550]]) oval(c, '#8a5a2c', x, y, 13, 13, 0);
    c.fillStyle = '#9a9384'; for (let i = 0; i < 7; i++) for (const x of [70, 470]) c.fillRect(x, 900 + i * 34, 360 - (i % 3) * 40, 13);
  }, [0, 1.95, 1.6], 900);
  const flash = s.part('flash'); const paper = bits(flash, 40, ['#ffd23c', '#e0342c', '#3f7fc4', '#fffaf0'], 0.13);
  const street = s.part('street'); town(street);
  // How hard it is on the egg: a cage that lights up around the middle.
  const cage = s.part('cage'); const glow = new MeshBasicMaterial({ color: '#5dff9a' });
  for (const z of [-0.95, 0.95]) for (const [w, h, x, y] of [[1.9, 0.07, 0, 0.44], [1.9, 0.07, 0, 2.12], [0.07, 1.75, -0.93, 0.44], [0.07, 1.75, 0.93, 0.44]]) box(cage, w, h, 0.07, glow, [x, y, z], false);

  const him = (p: Half = {}): Half => gent(2, '#8a5a34', { scarf: true, mood: 'smug', ...p });
  const rival = (p: Half = {}): Half => gent(0, '#4a5678', { mood: 'smug', ...p });
  const boss = (p: Half = {}): Half => gent(1, '#4f7a4a', { mood: 'angry', ...p });
  const hammer = (c: Ctx2) => { bone(c, '#8a5a34', 14, [0, 60], [0, -110]); shape(c, '#5a6478', () => c.roundRect(-62, -164, 124, 68, 12)); };
  const rider = (car: { g: Object3D }, mood: EggMood, dx = 0, more: Partial<Who> = {}): Who => ({ at: [car.g.position.x - 0.12 + dx, car.g.position.y + 0.78, car.g.position.z + 0.1], draw: (c, t) => egg(c, t, mood), size: 0.95, tall: 1, ahead: 0.05, ...more });
  /** Full speed into the wall at `at`; the soft one folds, the hard one jumps back. */
  const smash = (car: ReturnType<typeof auto>, t: number, at: number, soft: boolean) => {
    const u = soft ? ramp(t, at, at + 0.28) : 0;
    const back = soft ? 0 : 0.5 * (1 - Math.exp(-Math.max(0, t - at) * 6));
    car.pose({ x: t < at ? WALL - car.length(0) - (at - t) * 9 : WALL - car.length(u) - back, crush: u, roll: t < at ? t * 18 : at * 18 });
  };
  const HIT: At = [WALL - 0.2, 1, 0.9];
  const YARD = ['yard', 'wall'];
  const fans = { n: 14, at: (i: number, a: number): At => [-3.4 + (i % 7) * 0.95 + a * 0.2, 0, -3.2 - (i > 6 ? 0.9 : 0)], pose: (i: number, t: number) => gent(i, ['#c8603a', '#3f7fc4', '#8a5fb0', '#5f9a4a', '#a8863a'][i % 5], cheer(t, i)) as Half & { kit: 'gent' } };
  const shots: Record<string, Shot> = {
    crash_hook: { show: [...YARD, 'red'], whip: 'out', hits: [[0.6, HIT, 1.5]], cam: cam([1.6, 2.7, 11.6], [0.9, 2.3, 9.8], [0.35, 1.45, 0], [0.55, 1.4, 0]), go: (t) => smash(red, t, 0.6, true),
      cast: (t) => [{ ...him({ hands: t > 1.05 ? [[-30, 70], [112, -56]] : [[-30, 70], [60, 40]], mood: t > 0.6 ? 'happy' : 'smug' }), at: [-0.5, 0, 2.3], size: 0.92, say: t > 1.05 ? 'Perfect!' : undefined }] },
    crash_race: { show: ['hall', 'sign', 'steel', 'red'], whip: 'both', cam: cam([0.3, 2.6, 10.6], [-0.1, 2.5, 9.4], [0, 1.9, 0]), go: () => (steel.pose({ x: -1.05, z: -0.6, turn: -Math.PI / 2 + 0.18 }), red.pose({ x: 1.05, z: -0.6, turn: -Math.PI / 2 - 0.18 })),
      cast: (t) => [{ ...rival({ hands: [[-30, 20], [70, 6 + 6 * Math.sin(t * 6)]] }), at: [-0.75, 0, 2.6], size: 0.95 }, { ...him({ hands: [[-30, 20], [70, 6 - 6 * Math.sin(t * 6)]] }), at: [0.75, 0, 2.6], left: true, size: 0.95 }] },
    crash_steel: { show: ['hall', 'steel'], whip: 'both', cam: cam([3.4, 1.7, 5.4], [-0.3, 2.2, 8], [1, 1.1, 0], [-0.1, 1.4, 0]), go: () => steel.pose({ x: 0, z: 0, turn: -0.35 }),
      cast: (t) => [{ ...rival({ mouth: talk(t), hands: [[-40, 60], [104, -10 + 14 * Math.abs(Math.sin(t * 8))]] }), at: [-0.7, 0, 1.9], say: 'STEEL!' }] },
    crash_hammer: { show: ['hall', 'steel'], whip: 'both', hits: [[0.75, [0.75, 1.1, 0.9], 1.1]], cam: cam([0.8, 2.3, 8], [0, 2.1, 7], [-0.05, 1.4, 0.4]), go: () => steel.pose({ x: 0.2, z: -0.3, turn: -0.75 }),
      cast: (t) => { const shake = t > 0.75 ? 0.18 * Math.sin(t * 55) * Math.exp(-(t - 0.75) * 1.4) : 0; return [{ ...rival({ mood: t > 0.75 ? 'shock' : 'strain', lean: 0.1 + shake, hands: [[60, 10], [t < 0.75 ? 60 : 116, t < 0.75 ? mix(-30, -120, ramp(t, 0, 0.5)) : 10 + 30 * shake]], hold: (c) => (c.rotate(t < 0.75 ? mix(0, 0.5, ramp(t, 0.5, 0.75)) : 1.1 + shake), hammer(c)) }), at: [-0.65, 0, 1.5], say: t > 0.8 ? 'NOT A\nSCRATCH!' : undefined }]; } },
    crash_soft: { show: ['hall', 'red'], whip: 'both', cam: cam([1.5, 2.1, 7], [0.9, 1.9, 5.6], [0.3, 1.35, 0.5], [0.5, 1.25, 0.5]), go: (_, k) => red.pose({ x: -0.4, z: -0.6, turn: -0.9, crush: 0.42 * ramp(k, 0.42, 0.6) }),
      cast: (_, k) => [{ ...him({ hands: [[-30, 70], [mix(60, 116, ramp(k, 0.25, 0.45)), mix(10, 24, k)]], lean: 0.14 * ramp(k, 0.25, 0.5) }), at: [1.2, 0, 1.15], left: true, say: k > 0.48 ? 'Boop.' : undefined }] },
    crash_dent: { show: ['hall', 'red'], whip: 'both', cam: cam([0.6, 2.1, 6.6], [0.1, 1.95, 5.2], [0, 1.5, 0.5]), go: () => red.pose({ x: -0.3, z: -1.5, turn: -1.15, crush: 0.42 }),
      cast: (t, k) => [{ ...boss(rage(t, 0.1, k)), at: [-0.6, 0, 1.2], say: k > 0.2 ? 'You built me\na BISCUIT?!' : undefined }, { ...him({ mood: 'calm', look: [0.8, 0], hands: [[-30, 60], [50, 50]] }), at: [0.8, 0, 1], left: true }] },
    crash_paper: { show: ['news', 'steel', 'yard'], whip: 'both', cam: cam([0.3, 2.2, 10], [-0.1, 2.1, 9], [0, 1.85, 0]),
      go: (t, k) => { const u = ramp(t, 0, 0.45); const first = k < 0.56; s.part('news').visible = first; sheet.scale.setScalar(0.2 + 0.8 * u); sheet.rotation.z = (1 - u) * 5 - 0.05; steel.pose({ x: 0.1, z: -0.8, turn: -1.1 }); s.part('steel').visible = !first; },
      cast: (t, k) => k < 0.56 ? [] : [{ ...rival({ mood: 'happy', hands: [[-60, 0], [104, -20]] }), at: [-0.95, 0, 1.6], say: 'Next!' }, ...[0, 1].map((i) => ({ ...gent(i + 3, ['#c8603a', '#3f7fc4'][i], laugh(t, i)), at: [0.75 + i * 0.75, 0, 1.3 - i * 0.7] as At, left: true }))] },
    crash_egg: { show: ['yard', 'plinth'], whip: 'both', cam: cam([0.3, 2.2, 7.6], [0, 2, 6.6], [0, 1.5, 0.6]),
      cast: (_, k) => [{ ...rival({}), at: [-0.8, 0, 0.2] }, { ...him({}), at: [0.8, 0, 0.2], left: true }, { at: [-0.55, 0.78, 1.5], draw: (c, q) => egg(c, q, k > 0.6 ? 'shock' : 'happy', false), size: 0.82 }, { at: [0.55, 0.78, 1.5], draw: (c, q) => egg(c, q, k > 0.6 ? 'shock' : 'happy', false), size: 0.82, left: true, tall: 1, say: k > 0.62 ? 'Wait, what?' : undefined }] },
    crash_hard: { show: [...YARD, 'steel'], whip: 'both', hits: [[0.5, HIT, 1.8]], cam: cam([1.4, 2.6, 11.4], [0.9, 2.3, 10], [0.45, 1.4, 0]), go: (t) => smash(steel, t, 0.5, false), cast: (t) => (t < 0.5 ? [rider(steel, 'shock')] : []) },
    crash_cheer: { show: [...YARD, 'steel', 'flash'], whip: 'both', cam: cam([0.8, 2.6, 9.2], [0.2, 2.4, 8.2], [-0.2, 1.5, 0]), go: (t) => (steel.pose({ x: -0.55, z: -0.4 }), fall(paper, t)), crowd: () => fans,
      cast: (t) => [{ ...rival(cheer(t)), at: [-0.4, 0, 2], say: 'I WIN!' }] },
    crash_yolk: { show: [...YARD, 'steel'], whip: 'both', cam: cam([0.4, 2.1, 7.2], [0.2, 1.9, 5.5], [0.25, 1.4, 0], [0.2, 1.35, 0]), go: (_, k) => steel.pose({ x: 0.05, z: -0.4, turn: -0.2, door: ramp(k, 0.08, 0.26), mess: true }),
      cast: (_, k) => [{ ...rival({ mood: k > 0.3 ? 'shock' : 'happy', look: [0.7, 0], lean: 0.08 }), at: [1.05, 0, 0.9], left: true, size: 0.9, say: k > 0.4 ? '...oh.' : undefined }] },
    crash_fold: { show: [...YARD, 'red'], whip: 'both', hits: [[0.55, HIT, 1.8]], cam: cam([2, 1.4, 10.6], [1.1, 1.8, 8.4], [0.4, 1.35, 0], [0.6, 1.25, 0]), go: (t) => smash(red, t, 0.55, true), cast: (t) => [rider(red, t < 0.55 ? 'shock' : 'calm', 0.12 * ramp(t, 0.55, 0.85) * (1 - ramp(t, 0.95, 1.35)))] },
    crash_alive: { show: [...YARD, 'red'], whip: 'both', cam: cam([1.3, 2.2, 8], [0.4, 2, 6.2], [0, 1.4, 0], [0, 1.4, 0]), go: (_, k) => red.pose({ x: 0, z: -0.4, turn: -0.3, crush: 1, door: ramp(k, 0.35, 0.55) }),
      cast: (t, k) => [rider(red, k > 0.5 ? 'happy' : 'calm', 0, { say: k > 0.6 ? 'AGAIN!' : undefined }), { ...boss(k < 0.5 ? { mood: 'strain', hands: [[18, -52], [56, -56]] } : { ...panic(t), mood: 'happy' }), at: [-0.85, 0, 1.3] }] },
    crash_why: { show: [...YARD, 'steel'], whip: 'both', cam: cam([1.4, 2.1, 9], [0.9, 1.9, 6.6], [0.5, 1.4, 0], [0.1, 1.4, 0]), go: (_, k) => steel.pose({ x: WALL - steel.length(0), door: 0, mess: false, roll: k }),
      cast: (_, k) => { const u = ramp(k, 0.3, 0.75); return [rider(steel, k > 0.2 ? 'shock' : 'calm', 0.44 * u, { tilt: -0.7 * u, say: k > 0.72 ? 'ME?!' : undefined })]; } },
    crash_slow: { show: [...YARD, 'red', 'cage'], whip: 'both', cam: cam([1.6, 2.1, 10.4], [1, 1.9, 8.8], [0.5, 1.35, 0], [0.6, 1.3, 0]), go: (_, k) => { const u = ramp(k, 0.05, 0.6); red.pose({ x: WALL - red.length(u), crush: u }); cage.position.x = red.g.position.x; cage.visible = k > 0.55; glow.color.set('#5dff9a').multiplyScalar(0.9 + 0.3 * Math.sin(k * 30)); },
      cast: (_, k) => [rider(red, k > 0.6 ? 'happy' : 'calm', 0.14 * ramp(k, 0.1, 0.4) * (1 - ramp(k, 0.5, 0.7)))] },
    crash_today: { show: ['street', 'blue'], whip: 'in', cam: cam([1.4, 2.2, 8.6], [0.4, 2, 7.2], [0.05, 1.4, 0]), go: () => blue.pose({ x: 0.1, z: -0.7, turn: -0.75, crush: 0.85 }),
      cast: (t, k) => [{ kit: 'you', scarf: true, mood: k > 0.4 ? 'happy' : 'shock', lean: 0.16 * ramp(k, 0.4, 0.6), hands: [[-40, 60], [104, 4 + (k > 0.5 ? 12 * Math.sin(t * 9) : 0)]], at: [-0.75, 0, 1.15], say: k > 0.5 ? 'Good car.' : undefined }] },
  };
  return shots;
});

// ============ The bus stop without a bus ============
export const stops = (): Act => tale(['#86b266', 'earth'], (s) => {
  const [white, wood, green, metal, glass] = [mat('#fffaf0'), mat('#a8703e', 'plank'), mat('#1f7a4c'), mat('#8fa0b0', undefined, 0.35, 0.5), new MeshStandardMaterial({ color: '#cfeefc', transparent: true, opacity: 0.1, roughness: 0.1, depthWrite: false })];
  const light = (hex: string) => new MeshBasicMaterial({ color: hex });
  // ---- the home where they live ----
  const house = s.part('house');
  box(house, 11, 5.6, 3, mat('#f6dca4', 'plaster'), [0, 0, -7]); gable(house, 12, 2.6, 3.6, mat('#b8503a', 'plank'), [0, 5.6, -7]);
  const panes = [-3.4, -1.7, 1.7, 3.4].flatMap((x) => [1.3, 3.8].map((y) => { box(house, 1.15, 1.35, 0.08, white, [x, y - 0.1, -5.48]); return box(house, 0.95, 1.12, 0.1, light('#ffe39a') as never, [x, y, -5.45], false); }));
  panes.push(box(house, 0.95, 1.12, 0.1, light('#ffe39a') as never, [0, 3.8, -5.45], false));
  box(house, 1.7, 2.75, 0.1, white, [0, 0, -5.48]); const leaf = new G3(); leaf.position.set(-0.68, 0, -5.38); house.add(leaf); box(leaf, 1.36, 2.55, 0.08, mat('#3f7a8a', 'plank'), [0.68, 0, 0]); put(leaf, new SphereGeometry(0.08, 12, 10), mat('#e2b13c', undefined, 0.3, 0.6), [1.2, 1.2, 0.1]);
  box(house, 1.3, 2.5, 0.04, light('#ffd98a') as never, [0, 0, -5.42], false); box(house, 2.4, 0.14, 1.2, mat('#b8503a'), [0, 2.95, -5]);
  const path = box(house, 1.5, 0.03, 5, mat('#dccbae', 'cobble'), [0, 0, -2.9]); path.castShadow = false;
  for (let i = 0; i < 12; i++) put(house, new SphereGeometry(0.3, 14, 10), mat(i % 3 ? '#5f9a4a' : '#e86a8a'), [(i < 6 ? -4.2 : 1.4) + (i % 6) * 0.55, 0.22, -5]);
  for (const [x, z, h] of [[-6.4, -5, 5], [6.6, -5.6, 5.6], [-9, -10, 7], [9.4, -11, 7]]) tree(house, [x, 0, z], h);
  // ---- the stop: a shelter, a bench, a timetable and the sign everybody knows ----
  const road = s.part('road');
  box(road, 60, 0.05, 3.4, mat('#5f6472', 'cobble'), [0, 0, 4.4], false); box(road, 60, 0.12, 0.3, mat('#d6d0c4'), [0, 0, 2.6], false); box(road, 60, 0.06, 2, mat('#cfc4b2', 'tile'), [0, 0, 1.5], false); for (let i = 0; i < 14; i++) box(road, 1.1, 0.06, 0.12, white, [-14 + i * 2.2, 0.01, 4.4], false);
  const shelter = s.part('shelter');
  for (const x of [-1.5, 1.5]) for (const z of [0.1, 1.2]) box(shelter, 0.1, 2.75, 0.1, metal, [x, 0.05, z]);
  box(shelter, 3.4, 0.14, 1.6, green, [0, 2.8, 0.65]); box(shelter, 3, 2.2, 0.03, glass, [0, 0.45, 0.08], false); box(shelter, 0.03, 2.2, 1.1, glass, [-1.5, 0.45, 0.65], false);
  for (const z of [0.35, 0.55]) box(shelter, 2.2, 0.08, 0.16, wood, [-0.2, 0.62, z]); box(shelter, 2.2, 0.16, 0.07, wood, [-0.2, 1, 0.2]); for (const x of [-1.05, 0.65]) box(shelter, 0.1, 0.62, 0.4, metal, [x, 0, 0.45]);
  const post = s.part('post');
  const mast = new G3(); mast.position.set(1.2, 0, 1.75); post.add(mast);
  pole(mast, 0.06, 3.3, metal, [0, 0, 0]);
  const disc = (c: CanvasRenderingContext2D) => { oval(c, '#1f7a4c', 200, 200, 190, 190, 0); oval(c, '#ffd23c', 200, 200, 158, 158, 0); c.fillStyle = '#1f7a4c'; for (const x of [122, 238]) c.fillRect(x, 104, 42, 192); c.fillRect(122, 180, 158, 40); };
  const plate = put(mast, new CylinderGeometry(0.62, 0.62, 0.06, 40), green, [0, 3.35, 0]); plate.rotation.x = Math.PI / 2; paint(mast, 1.2, 1.2, disc, [0, 3.35, 0.06]);
  const plan = s.part('plan');
  framed(plan, 2.5, 3, (c) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 400, 480); c.fillStyle = '#1f7a4c'; c.fillRect(0, 0, 400, 88); words(c, 'BUS TIMES', 200, 48, 48, '#ffffff'); ['MON', 'TUE', 'WED', 'THU', 'FRI'].forEach((d, i) => { words(c, d, 84, 136 + i * 70, 42); words(c, 'NEVER', 268, 136 + i * 70, 48, '#d8342c'); }); }, [0, 2.35, 0.4]);
  for (const x of [-1, 1]) pole(plan, 0.07, 1.1, metal, [x, 0, 0.35]);
  // ---- inside ----
  const den = s.part('den');
  room(den, '#e9b48a', ['#a8703e', 'plank'], '#fffaf0');
  const chair = mat('#3f8a7a', 'earth');
  for (const x of [-1.15, 1.15]) { box(den, 1.35, 0.6, 1.1, chair, [x, 0.12, -1.6]); box(den, 1.35, 1.3, 0.3, chair, [x, 0.5, -2.1]); for (const q of [-0.62, 0.62]) box(den, 0.22, 0.85, 1.1, chair, [x + q, 0.12, -1.6]); }
  for (const [x, col] of [[-1.5, '#7fb8d8'], [1.5, '#d88fa8']] as const) framed(den, 1.3, 1.1, (c) => { c.fillStyle = col; c.fillRect(0, 0, 400, 340); oval(c, '#fff3c4', 300, 90, 38, 38, 0); oval(c, '#5f9a4a', 200, 360, 260, 130, 0); }, [x, 3.7, -4.3]);
  const bed = s.part('bed');
  room(bed, '#8f9fd0', ['#a8703e', 'plank'], '#fffaf0');
  box(bed, 3, 0.55, 1.9, wood, [0, 0.1, -0.7]); box(bed, 2.9, 0.34, 1.8, white, [0, 0.62, -0.7]); box(bed, 0.2, 1.9, 2, wood, [-1.55, 0, -0.7]);
  const quilt = s.part('quilt'); box(quilt, 2.1, 0.4, 1.96, mat('#d8607a', 'earth'), [0.45, 0.7, -0.62]); for (let i = 0; i < 4; i++) box(quilt, 0.2, 0.42, 1.98, mat('#ffe0c4', 'earth'), [-0.35 + i * 0.5, 0.7, -0.61]);
  paint(bed, 1.7, 1.7, (c) => { c.fillStyle = '#1b2350'; c.fillRect(0, 0, 400, 400); oval(c, '#fff6cc', 250, 130, 56, 56, 0); oval(c, '#1b2350', 276, 116, 50, 50, 0); for (const [x, y] of [[70, 80], [130, 200], [330, 280], [90, 320]]) oval(c, '#ffffff', x, y, 6, 6, 0); }, [0.7, 3.4, -4.4]);
  const photo = s.part('photo');
  framed(photo, 2.5, 2.1, (c) => { c.fillStyle = '#a9dcf5'; c.fillRect(0, 0, 400, 336); c.fillStyle = '#7fb85a'; c.fillRect(0, 240, 400, 100); for (const [x, col, hair] of [[135, '#e0342c', '#7a4a2a'], [265, '#3f7fc4', '#c98a3c']] as const) { shape(c, col, () => c.roundRect(x - 40, 190, 80, 110, 22), 8); oval(c, hair, x, 116, 62, 60, 8); oval(c, '#f4cda8', x, 132, 54, 50, 8); for (const q of [-18, 18]) oval(c, '#17131d', x + q, 128, 6, 8, 0); c.beginPath(); c.arc(x, 142, 17, 0.2, 2.9); c.lineWidth = 6; c.strokeStyle = '#7a2230'; c.stroke(); } }, [0, 3.6, -1.8]);
  const lock = s.part('lock');
  room(lock, '#c8b49a', ['#a8703e', 'plank'], '#fffaf0');
  box(lock, 2.1, 3.7, 0.14, white, [0.5, 0, -2.6]); box(lock, 1.74, 3.4, 0.14, mat('#3f7a8a', 'plank'), [0.5, 0, -2.52]); box(lock, 13, 7.5, 0.1, mat('#c8b49a', 'plaster'), [0, 0, -2.7]);
  const shut = new G3(); shut.position.set(1.05, 1.5, -2.32); lock.add(shut); box(shut, 0.5, 0.42, 0.16, mat('#e2b13c', undefined, 0.3, 0.6), [0, -0.2, 0]); put(shut, new TorusGeometry(0.17, 0.05, 12, 24, Math.PI), metal, [0, 0.22, 0]);
  // ---- the map with the pins: they all went to the same thing ----
  const board = s.part('board');
  const PINS = [[70, 90], [330, 70], [60, 330], [345, 330], [205, 60], [200, 380]];
  const chart = (n: number) => framed(board, 3, 3.1, (c) => {
    c.fillStyle = '#e9e2cc'; c.fillRect(0, 0, 400, 413); c.strokeStyle = '#ffffff'; c.lineWidth = 17; for (const [a, b, d, e] of [[0, 130, 400, 90], [0, 300, 400, 320], [120, 0, 90, 413], [290, 0, 310, 413]]) (c.beginPath(), c.moveTo(a, b), c.lineTo(d, e), c.stroke()); c.fillStyle = '#a9d08a'; c.fillRect(150, 140, 110, 120);
    PINS.slice(0, n).forEach(([x, y]) => { c.setLineDash([15, 12]); c.beginPath(); c.moveTo(205, 205); c.quadraticCurveTo((x + 205) / 2 + 30, (y + 205) / 2 - 20, x, y); c.lineWidth = 8; c.strokeStyle = '#d8342c'; c.stroke(); c.setLineDash([]); oval(c, '#1f7a4c', x, y, 32, 32, 0); oval(c, '#ffd23c', x, y, 26, 26, 0); words(c, 'H', x, y + 2, 34, '#1f7a4c'); });
    shape(c, '#b8503a', () => (c.moveTo(165, 205), c.lineTo(205, 165), c.lineTo(245, 205), c.closePath()), 7); shape(c, '#f6dca4', () => c.rect(176, 205, 58, 42), 7);
  }, [0, 2.75, -2]);
  const charts = [0, 2, 4, 6].map(chart);
  const city = s.part('city'); town(city);
  const beams = s.part('beams');
  const beam = [-0.75, 0.85].map((x, i) => { const m = put(beams, new CylinderGeometry(0.05, 1.1, 5, 24, 1, true), new MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.1, depthWrite: false, side: 2 }), [x, 1.3, -2.4], false); m.geometry.translate(0, -2.5, 0); m.position.set(x + (i ? -0.5 : 0.5), 1.25, 0.6); return m; });
  // A snail is the fastest thing on this road.
  const snail = (c: Ctx2, t: number) => { shape(c, '#e8c88a', () => { c.moveTo(-80, 0); c.quadraticCurveTo(-60, -34, 30, -28); c.quadraticCurveTo(50, -96, 82, -78); c.quadraticCurveTo(98, -30, 72, 0); c.closePath(); }); oval(c, '#c8603a', -10, -62, 56, 54); c.beginPath(); for (let i = 0; i < 40; i++) c.lineTo(-10 + i * 1 * Math.cos(i * 0.36), -62 + i * 1 * Math.sin(i * 0.36)); c.lineWidth = 8; c.strokeStyle = '#7a3520'; c.stroke(); for (const x of [66, 88]) { bone(c, '#e8c88a', 5, [x - 4, -76], [x, -108]); eye(c, x, -114, 12, t, [0.6, 0]); } };
  const bird = (c: Ctx2, t: number) => { oval(c, '#4fa0d8', 0, -50, 42, 34); oval(c, '#fff3d8', 10, -40, 24, 20, 0); shape(c, '#ffb42c', () => (c.moveTo(38, -62), c.lineTo(66, -54), c.lineTo(38, -46), c.closePath()), 7); eye(c, 22, -62, 11, t, [0.5, 0.2]); for (const x of [-8, 12]) bone(c, '#f0a02c', 5, [x, -16], [x, 0]); };

  const nan = (p: Half = {}): Half => ({ kit: 'granny', mood: 'calm', ...p });
  const bag = (c: Ctx2) => { bone(c, '#6d3a4a', 6, [-20, 0], [0, -14], [20, 0]); shape(c, '#b8405a', () => c.roundRect(-40, 0, 80, 62, 14)); };
  const cup = (c: Ctx2) => { shape(c, '#fffaf0', () => c.roundRect(-20, -26, 46, 50, 8)); oval(c, '#7a4a2a', 3, -24, 22, 7, 5); };
  const carer = (p: Half = {}): Half => ({ kit: 'you', coat: '#2fa198', scarf: true, mood: 'happy', ...p });
  const old = (p: Half = {}): Half => gent(1, '#a8863a', { mood: 'calm', bare: false, ...p });
  const sit = (p: Half = {}): Half => ({ sink: 44, feet: [[26, 0], [62, 0]], hands: [[34, 40], [58, 42]], ...p });
  const open = (u: number) => (leaf.rotation.y = -1.5 * u);
  const lit = (night: boolean) => panes.forEach((m, i) => (m.material as unknown as MeshBasicMaterial).color.set(night ? (i % 3 ? '#4a5590' : '#ffd98a') : '#bfe4f5'));
  const STOP = ['road', 'shelter', 'post'];
  const seatAt = (x: number): At => [x, 0.12, 0.75];
  /** Somebody who looks out of a window: only what is above the sill. */
  const peek = (x: number, sill: number, p: Half, left = false): Who => ({ at: [x, sill - 0.55, -5.3], left, size: 0.66, draw: (c, t) => { c.save(); c.beginPath(); c.rect(-118, -470, 236, 299); c.clip(); person(c, { feet: [[-28, 0], [28, 0]], hands: [[-40, 60], [124, -100 + 18 * Math.sin(t * 9)]], t, mood: 'happy', wide: true, ...p } as Pose2); c.restore(); } });
  const shots: Record<string, Shot> = {
    stop_never: { show: [...STOP, 'house'], whip: 'out', cam: cam([1.2, 2.4, 9.4], [0.4, 2.1, 7.6], [0, 1.8, 0.8]), go: () => (lit(false), open(0)),
      cast: (t, k) => [{ ...nan(sit({ look: [0.9, 0], hold: bag })), at: seatAt(-0.45), say: k > 0.35 ? 'Any minute.' : undefined }, { at: [mix(-1.4, 0.5, k), 0.06, 3.2], draw: (c) => snail(c, t), size: 0.8 }] },
    stop_fake: { show: ['road', 'plan', 'house'], whip: 'both', cam: cam([-0.4, 2.3, 9], [0.1, 2.3, 7.4], [0, 2.2, 0.4]), go: () => (lit(false), open(0)), cast: () => [] },
    stop_house: { show: ['house', 'road', 'post'], whip: 'both', cam: cam([1.6, 2.4, 7], [0.2, 2.6, 5.4], [0.8, 2.6, 0], [0, 2.7, -5]), go: (_, k) => (lit(false), open(ramp(k, 0.4, 0.7))),
      cast: (_, k) => [peek(-1.7, 3.8, nan()), peek(1.7, 1.3, old(), true), ...(k > 0.45 ? [{ ...carer({}), at: [0, 0, -4.9] as At, size: 0.95 }] : [])] },
    stop_forget: { show: ['den'], whip: 'both', cam: cam([-0.4, 2.1, 6.8], [0.2, 1.9, 5.8], [0, 1.45, -1.2]),
      cast: (t, k) => [{ ...old({ ...sit({}), hands: [[-60, 20 + 14 * Math.sin(t * 5)], [84, 10 - 14 * Math.sin(t * 5)]], look: [Math.sin(t * 2.4), 0.5] }), at: [-0.8, 0.12, -0.95], say: k < 0.5 ? 'What day is it?' : undefined }, { ...nan({ ...sit({}), look: [0.3, -0.6], hands: [[30, 40], [40, -50]] }), at: [0.9, 0.12, -0.95], left: true, say: k > 0.55 ? 'Where am I?' : undefined }] },
    stop_wake: { show: ['bed', 'quilt'], night: true, whip: 'both', cam: cam([0.6, 2.4, 6], [-0.1, 2.1, 4.6], [-0.1, 1.55, -0.6]),
      cast: (t, k) => [{ ...nan({ sink: 90, feet: [[10, 0], [40, 0]], lean: mix(-0.5, 0.05, ramp(k, 0, 0.18)), mood: 'shock', mouth: talk(t), hands: [[-40, 0], [90, -20]] }), at: [-0.55, 0.62, -0.75], say: k > 0.35 ? 'My kids are\nwaiting!' : undefined }] },
    stop_sixty: { show: ['den', 'photo'], whip: 'both', cam: cam([0, 3.3, 4.6], [0, 2.4, 6.2], [0, 3.4, -1.8], [0, 2, -0.8]),
      cast: (t, k) => [{ ...gent(1, '#e0342c', { bare: true, mood: 'happy', hands: [[-40, 60], [84, -90 + 16 * Math.sin(t * 9)]] }), n: 1, at: [-0.65, 0, 0.2], say: k > 0.45 ? 'I\'m sixty, Mom.' : undefined }, { ...gent(5, '#3f7fc4', { bare: true, mood: 'happy' }), at: [0.7, 0, 0.1], left: true }] },
    stop_walk: { show: ['house'], night: true, whip: 'both', cam: cam([0.8, 2.3, 5.4], [0.2, 2, 6.4], [0, 1.6, -3]), go: () => (lit(true), open(1)),
      cast: (t, k) => [{ ...nan({ ...stroll(t, 0, 1.3), hold: bag, look: [0.6, 0] }), at: [mix(-0.1, 0.5, k), 0, mix(-4.4, 0.8, k)] }] },
    stop_search: { show: ['city', 'beams'], night: true, whip: 'both', cam: cam([0.6, 2.4, 8], [-0.3, 2.2, 6.8], [0, 1.6, 0]), go: (t) => beam.forEach((m, i) => { m.rotation.set(1.1, 0, 0); m.rotation.z = (i ? -1 : 1) * 0.6 + 0.35 * Math.sin(t * 2.4 + i * 2); }),
      cast: (t) => [{ kit: 'captain', mood: 'shock', ...stroll(t, 0, 1), hands: [[-40, 60], [78, -4]], at: [-0.75, 0, 0.4], say: 'Hello?!' }, { kit: 'captain', n: 1, mood: 'strain', ...stroll(t, 0.5, 1), hands: [[-40, 60], [78, -4]], at: [0.85, 0, 0.4], left: true }] },
    stop_lock: { show: ['lock'], night: true, whip: 'both', cam: cam([-0.3, 2.1, 4.6], [0.2, 1.9, 3.2], [0.1, 1.5, -1.8]), go: (t) => (shut.rotation.z = 0.16 * Math.sin(t * 26) * Math.max(0, Math.sin(t * 3))),
      cast: (t, k) => [{ ...nan({ mood: 'strain', lean: 0.12 + 0.04 * Math.sin(t * 20), hands: [[70, -10 + 6 * Math.sin(t * 20)], [104, -14 - 6 * Math.sin(t * 20)]], hold: undefined }), at: [-0.15, 0, -1.7], say: k > 0.3 ? 'Let me out!' : undefined }] },
    stop_map: { show: ['den', 'board'], whip: 'both', cam: cam([0.5, 2.6, 6.8], [0, 2.6, 5.6], [0, 2.3, -2], [0, 2.45, -2]), go: (_, k) => charts.forEach((m, i) => (m.visible = i === Math.min(3, Math.floor(k * 5.2)))),
      cast: (_, k) => [{ ...carer({ mood: k > 0.6 ? 'shock' : 'calm', look: [0.4, -0.7], hands: k > 0.6 ? [[-30, 70], [124, -110]] : [[-30, 70], [40, -56]] }), at: [-0.72, 0, -0.6], size: 0.85, say: k > 0.65 ? 'A bus stop!' : undefined }] },
    stop_know: { show: ['road', 'post', 'house'], whip: 'both', cam: cam([0, 1.9, 9], [0.5, 2.2, 7.8], [0.6, 2, 1.6], [0.7, 2.15, 1.6]), go: () => (lit(false), open(0), (mast.position.y = 0)),
      cast: (_, k) => [{ ...nan({ mood: k > 0.4 ? 'happy' : 'calm', look: [0.6, -0.9], nod: -0.16 * ramp(k, 0.2, 0.5), hold: bag }), at: [0, 0.06, 1.8], say: k > 0.55 ? 'I know that!' : undefined }] },
    stop_build: { show: [...STOP, 'house'], whip: 'both', hits: [[0.7, [1.2, 0.3, 1.8], 1.1]], cam: cam([0.9, 2.4, 10.4], [0.5, 2.2, 9.4], [0.35, 1.95, 0.8]), go: (t) => (lit(false), open(0), (mast.position.y = t < 0.7 ? 6 * (1 - t / 0.7) : 0.1 * Math.exp(-(t - 0.7) * 5) * Math.abs(Math.sin((t - 0.7) * 16)))),
      cast: (t) => [{ kit: 'worker', ...cheer(t), at: [-0.95, 0.06, 2], size: 0.95 }, { ...carer({ hands: [[-40, 60], [112, -50]] }), at: [0.05, 0.06, 2.1], say: t > 1 ? 'Perfect.' : undefined }] },
    stop_calm: { show: [...STOP, 'house'], whip: 'both', cam: cam([-0.3, 2, 7.2], [0, 1.85, 5.8], [-0.1, 1.6, 0.8]), go: () => (lit(false), open(0), (mast.position.y = 0)),
      cast: (t, k) => [{ ...nan(sit({ mood: k > 0.45 ? 'happy' : 'calm', hold: bag, look: [k > 0.45 ? -0.7 : 0.8, 0.1], lean: 0.02 * Math.sin(t * 2) })), at: seatAt(0.1) }, ...(k > 0.3 ? [{ at: [-0.8, 0.7 + 1.6 * (1 - ramp(k, 0.3, 0.45)), 0.8] as At, draw: (c: Ctx2) => bird(c, t), size: 0.9 }] : [])] },
    stop_coffee: { show: [...STOP, 'house'], whip: 'both', cam: cam([0.5, 2, 6.4], [0, 1.85, 4.9], [0, 1.6, 0.8]), go: () => (lit(false), open(0), (mast.position.y = 0)),
      cast: (t, k) => [{ ...carer(sit({ mood: 'happy', mouth: k < 0.7 ? talk(t) : 0, hands: [[34, 40], [100, 0]], hold: cup })), at: seatAt(-0.75), say: k > 0.12 ? 'It\'s a bit late.\nCoffee?' : undefined }, { ...nan(sit({ mood: k > 0.6 ? 'happy' : 'calm', look: [0.7, 0] })), at: seatAt(0.6), left: true }] },
    stop_back: { show: ['house', 'post', 'road'], whip: 'both', cam: cam([0.6, 2.2, 4.6], [0, 2, 3.4], [0, 1.6, -3.6]), go: () => (lit(false), open(1)),
      cast: (t, k) => [{ ...nan({ ...stroll(t, 0, 0.9), mood: 'happy', hands: [[-34, 70], [92, 24]] }), at: [-0.58, 0, mix(-1.4, -3.6, k)] }, { ...carer({ ...stroll(t, 0.5, 0.9), hands: [[-34, 70], [88, 30]] }), at: [0.58, 0, mix(-1.5, -3.7, k)], left: true }] },
    stop_end: { show: [...STOP, 'house'], night: true, whip: 'in', cam: cam([0.2, 2.4, 6.4], [0.8, 2.7, 10], [0, 2.3, -1]), go: () => (lit(true), open(1), (mast.position.y = 0)),
      cast: (t) => [{ ...nan({ mood: 'happy', hands: [[-40, 60], [70, -96 + 14 * Math.sin(t * 7)]] }), at: [-0.55, 0, -4.7] }, { ...carer({}), at: [0.6, 0, -4.8], left: true }, { at: [0.3, 0.7, 0.8], draw: (c) => bird(c, t), size: 0.9 }] },
  };
  return shots;
});
