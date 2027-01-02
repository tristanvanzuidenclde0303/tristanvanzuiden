import { Group as G3, SphereGeometry } from 'three';
import { clamp, mix, ramp, talk, TAU, type Act } from './film3d';
import { person, walk, type Ctx2, type Pose2 } from './people';
import { box, mat, pole, put, type At } from './stage3d';
import { bits, cheer, cypress, fall, framed, hills, near, paint, panic, pillar, point, room, sea, small, sneak, stroll, tale, town, tree, type Shot, type Who } from './tale3d';

const INK = '#0d0a14';
type C2 = Ctx2;
export const shape = (c: C2, col: string, path: () => void, lw = 11) => { c.beginPath(); path(); c.fillStyle = col; c.fill(); if (lw) { c.lineWidth = lw; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = INK; c.stroke(); } };
export const oval = (c: C2, col: string, x: number, y: number, a: number, b: number, lw = 11, turn = 0) => shape(c, col, () => c.ellipse(x, y, a, b, turn, 0, TAU), lw);
export const bone = (c: C2, col: string, w: number, ...p: [number, number][]) => { for (const [lw, s] of [[w + 20, INK], [w, col]] as const) { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineWidth = lw; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = s; c.stroke(); } };
export const eye = (c: C2, x: number, y: number, r: number, t: number, look: [number, number], lid = '') => {
  if ((t + 0.7) % 2.9 < 0.09) return bone(c, INK, 1, [x - r, y], [x + r, y]);
  oval(c, '#fff', x, y, r * 0.9, r, 7); oval(c, INK, x + look[0] * r * 0.4, y + look[1] * r * 0.4, r * 0.42, r * 0.42, 0);
  if (lid) { c.save(); c.beginPath(); c.ellipse(x, y, r * 0.9, r, 0, 0, TAU); c.clip(); shape(c, lid, () => c.rect(x - r * 2, y - r * 2, r * 4, r * 1.7), 7); c.restore(); }
};

/** A chicken, with or without feathers; feet at 0,0. */
interface Hen { t: number; bald?: boolean; look?: [number, number]; beak?: number; flap?: number; smug?: boolean }
const hen = (c: C2, { t, bald, look = [0.5, 0], beak = 0, flap = 0, smug }: Hen) => {
  const body = bald ? '#f3b9a2' : '#fffaf0';
  for (const x of [-14, 22]) { bone(c, '#f0a02c', 9, [x, -44], [x, -6]); bone(c, '#f0a02c', 7, [x - 14, -4], [x + 20, -4]); }
  if (!bald) for (const a of [-0.5, 0, 0.5]) oval(c, '#fffaf0', -72, -112 + a * 34, 40, 16, 10, 0.6 + a);
  shape(c, body, () => { c.moveTo(-64, -96); c.bezierCurveTo(-70, -30, 60, -20, 62, -92); c.quadraticCurveTo(58, -150, 62, -186); c.lineTo(8, -186); c.quadraticCurveTo(10, -130, -64, -96); });
  if (bald) for (const [x, y] of [[-30, -80], [0, -64], [28, -82], [6, -98], [34, -122], [-10, -48], [40, -52]]) oval(c, '#d98f78', x, y, 4, 4, 0);
  bone(c, bald ? '#eba78f' : '#efe5d2', bald ? 15 : 24, [-24, -92], [-46, -66 - 60 * flap], [-14, -56 - 40 * flap]);
  oval(c, body, 36, -204, 44, 42);
  shape(c, '#e0382c', () => { c.moveTo(8, -238); c.quadraticCurveTo(4, -276, 24, -262); c.quadraticCurveTo(34, -290, 46, -262); c.quadraticCurveTo(70, -276, 62, -236); c.closePath(); }, 9);
  shape(c, '#ffb42c', () => { c.moveTo(70, -214); c.lineTo(112, -200 - 6 * beak); c.lineTo(72, -194); c.closePath(); }, 9);
  if (beak > 0.1) shape(c, '#f09a1c', () => { c.moveTo(70, -196); c.lineTo(102, -184 + 14 * beak); c.lineTo(68, -182); c.closePath(); }, 8);
  oval(c, '#e0382c', 74, -170, 11, 17, 8);
  eye(c, 24, -212, 17, t, look, smug ? body : ''); eye(c, 60, -212, 17, t, look, smug ? body : '');
};
/** A tame bear that thinks it is a student. */
interface Bear { t: number; walk?: boolean; look?: [number, number]; mouth?: number; hat?: boolean; book?: boolean; smug?: boolean; chain?: boolean; arms?: [[number, number], [number, number]] }
const bear = (c: C2, { t, walk: go, look = [0.4, 0], mouth = 0, hat, book, smug, chain, arms = [[-86, -170], [96, -170]] }: Bear) => {
  const [fur, dark, pale] = ['#8a5a36', '#6d4526', '#d9a878'];
  const f = go ? walk((t * 0.9) % 1, 46, 26) : [[-46, 0], [46, 0]];
  for (const [x, y] of f) { bone(c, fur, 50, [x * 0.7, -110], [x, y - 30]); oval(c, dark, x + 10, y - 14, 42, 20); }
  bone(c, dark, 40, [-58, -286], arms[0]);
  oval(c, fur, 0, -206, 100, 128); oval(c, pale, 14, -184, 62, 88, 0);
  if (chain) { bone(c, '#c8342f', 16, [-56, -316], [0, -296], [56, -316]); oval(c, '#ffd23c', 2, -286, 15, 15, 8); }
  c.save(); c.translate(6, -388); c.rotate(0.03 * Math.sin(t * 3));
  for (const s of [-1, 1]) { oval(c, fur, s * 72, -70, 32, 32); oval(c, pale, s * 72, -68, 15, 15, 0); }
  oval(c, fur, 0, 0, 100, 90); oval(c, pale, 14, 34, 52, 40, 9);
  if (mouth > 0.15) oval(c, '#7a1a24', 16, 54, 20, 8 + 14 * mouth, 8); else { c.beginPath(); c.arc(2, 42, 14, 0.1, 2.8); c.moveTo(30, 44); c.arc(30, 42, 14, 0.3, 3); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); }
  oval(c, '#1d1522', 16, 12, 20, 14, 6);
  eye(c, -28, -22, 21, t, look, smug ? fur : ''); eye(c, 44, -22, 21, t, look, smug ? fur : '');
  if (hat) { shape(c, '#22203a', () => { c.moveTo(-52, -78); c.lineTo(56, -78); c.lineTo(56, -112); c.lineTo(-52, -112); c.closePath(); }); shape(c, '#2c2a4a', () => { c.moveTo(0, -150); c.lineTo(118, -116); c.lineTo(2, -88); c.lineTo(-112, -116); c.closePath(); }); bone(c, '#ffd23c', 6, [2, -118], [88, -108], [92, -66 + 6 * Math.sin(t * 5)]); }
  c.restore();
  if (book) { shape(c, '#c8342f', () => c.rect(-70, -206, 150, 86)); shape(c, '#fffaf0', () => { c.moveTo(-62, -212); c.quadraticCurveTo(-28, -228, 5, -208); c.quadraticCurveTo(38, -228, 72, -212); c.lineTo(72, -140); c.quadraticCurveTo(38, -154, 5, -134); c.quadraticCurveTo(-28, -154, -62, -140); c.closePath(); }, 8); bone(c, INK, 1, [5, -206], [5, -138]); }
  bone(c, fur, 42, [62, -286], arms[1]); oval(c, dark, arms[1][0], arms[1][1], 27, 25);
};
const dog = (c: C2, t: number, sad = false) => {
  bone(c, '#2b2433', 15, [-70, -80], [-104, -124 + (sad ? 60 : 20 * Math.sin(t * 16))]);
  for (const x of [-46, -24, 30, 52]) bone(c, x === -24 || x === 30 ? '#fffaf0' : '#2b2433', 17, [x, -60], [x, -8]);
  oval(c, '#fffaf0', 0, -84, 82, 44); oval(c, '#2b2433', -30, -98, 42, 26, 0);
  oval(c, '#fffaf0', 74, -150, 52, 46); oval(c, '#2b2433', 36, -148, 20, 44, 10, 0.2); oval(c, '#2b2433', 112, -152, 18, 40, 10, -0.2);
  oval(c, INK, 88, -130, 13, 9, 0); eye(c, 62, -162, 13, t, [0.4, sad ? 0.7 : -0.3]); eye(c, 94, -162, 13, t, [0.4, sad ? 0.7 : -0.3]);
};

// ============ The man who won an argument with a chicken ============
export const platos = (): Act => tale(['#dcc79c', 'earth'], (s) => {
  const school = s.part('school');
  box(school, 11, 0.24, 7, mat('#f2e8d4', 'marble'), [0, -0.12, -2.6]);
  for (let i = 0; i < 6; i++) pillar(school, [-4.5 + i * 1.8, 0.1, -5.6], 4.4);
  box(school, 11, 0.8, 1.4, mat('#f4ecdc', 'plaster'), [0, 4.9, -5.6]); box(school, 11.2, 0.24, 1.6, mat('#c8553f'), [0, 5.7, -5.6]);
  for (const [x, z, h] of [[-6.4, -6, 3.4], [6.6, -5, 3.8], [-8, -11, 4.2], [7.6, -12, 4]]) tree(school, [x, 0, z], h, '#7f9a5a');
  for (const x of [-4, 0, 4]) cypress(school, [x * 2.4, 0, -14], 6);
  hills(school, '#9ab56c', '#c0b878', -46);
  const jar = s.part('jar'); const pot = put(jar, new SphereGeometry(1.15, 30, 20), mat('#c8703c', 'plaster'), [-0.9, 1.05, -1.2]); pot.scale.set(1.25, 0.95, 0.95);
  const lip = small(0.78, 0.24, [0.42, 1.05, -1], '#a85a2c', jar); lip.rotation.z = Math.PI / 2; const dark = small(0.62, 0.26, [0.45, 1.05, -1], '#2a1612', jar); dark.rotation.z = Math.PI / 2;
  const down = bits(s.part('down'), 50, ['#fffaf0', '#f4ead2'], 0.15);
  const P = (p: Partial<Pose2>) => ({ kit: 'thinker' as const, n: 1, ...p });
  const D = (p: Partial<Pose2>) => ({ kit: 'thinker' as const, n: 2, coat: '#b08d57', ...p });
  const H = (at: At, h: Partial<Hen>, size = 1.15, left = false): Who => ({ at, size, left, draw: (c, t) => hen(c, { t, ...h }) });
  const pupils = (t: number, p: (t: number, i: number) => Partial<Pose2>, z = -2.2) => ({ n: 24, at: (i: number, a: number, b: number): At => [((i % 8) - 3.5 + (a - 0.5) * 0.3) * 0.86, 0.1, z - Math.floor(i / 8) * 0.95 - b * 0.2], pose: (i: number) => ({ kit: 'roman' as const, coat: ['#fffaf0', '#cfe0f0', '#f4d9b0', '#dce8c8'][i % 4], ...p(t, i) }) });
  const clap = (t: number, i: number): Partial<Pose2> => ({ mood: 'happy', mouth: 0.4, hands: [[40 + 14 * Math.sin(t * 17 + i), -20], [72 - 14 * Math.sin(t * 17 + i), -20]] });
  const stun = (_: number, i: number): Partial<Pose2> => ({ mood: 'shock', look: [i % 2 ? 0.6 : -0.6, 0.6] });
  const lift = (t: number): Pose2['hands'] => [[40, -92], [76, -96 + 4 * Math.sin(t * 9)]];
  return {
    plato_human: { show: ['school'], cam: [[0, [0.2, 2.2, 3.4], [-0.1, 2.2, 0]], [0.4, [0.3, 1.9, 5.4], [0, 1.6, 0]], [1, [-0.4, 1.8, 6.2], [0, 1.5, 0]]], crowd: (t) => pupils(t, stun),
      cast: (t) => [{ ...D({ mood: 'smug', mouth: talk(t), hands: lift(t), wide: false }), at: [-0.55, 0.1, 0.3] }, H([-0.2, 1.62, 0.45], { bald: true, flap: Math.abs(Math.sin(t * 12)), beak: Math.abs(Math.sin(t * 9)) }, 1), { ...P({ mood: 'shock', mouth: 0.7, hands: [[-70, -40], [84, -44]] }), at: [1.05, 0.1, -0.1], left: true }] },
    plato_says: { show: ['school'], cam: near(5.6, 1.7, 1.45, 0, 0.5), crowd: (t) => pupils(t, (_, i) => ({ mood: 'calm', look: [i % 2 ? 0.4 : -0.4, 0] })), cast: (t, k) => [{ ...P({ mood: 'smug', mouth: talk(t), ...point(-96) }), at: [0, 0.1, 0.2], size: 1.08, say: k < 0.5 ? 'A human has two legs...' : '...and no feathers.' }] },
    plato_clap: { show: ['school'], cam: [[0, [-1.4, 1.7, 3.6], [-0.4, 1.4, -2]], [1, [1.4, 2.2, 5], [0.3, 1.3, -2]]], crowd: (t) => pupils(t, clap, -0.8), cast: (t) => [{ ...P({ mood: 'smug', lean: 0.2 + 0.12 * Math.sin(t * 4), hands: [[-60, 40], [70, 10]] }), at: [0, 0.1, 0.4] }] },
    plato_jar: { show: ['school', 'jar'], cam: near(5, 1.4, 1.1, 0.2, 0.5), cast: (t, k) => [{ ...D({ mood: k > 0.55 ? 'smug' : 'bored', sink: 60, feet: [[10, 0], [80, 0]], hands: [[40, 40], [k > 0.5 ? 52 : 70, k > 0.5 ? -60 : 40]], look: [Math.sin(t * 3), -0.3] }), at: [0.65, 0, -0.5], say: k > 0.5 ? 'Two legs, huh?' : undefined }] },
    plato_pluck: { show: ['school', 'jar', 'down'], cam: near(4.6, 1.4, 1.1, 0.2, 0.4), go: (t) => fall(down, t * 1.6, true, 2.6, 0.6), cast: (t, k) => [{ ...D({ mood: 'smug', sink: 50, feet: [[-60, 0], [40, 0]], hands: [[60, 60], [96, 40 + 30 * Math.sin(t * 20)]] }), at: [-0.35, 0, 0.2] }, H([0.65, 0.25, 0.4], { bald: k > 0.45, look: [-0.6, 0.2], beak: Math.abs(Math.sin(t * 11)), flap: Math.abs(Math.sin(t * 13)) }, 1.15)] },
    plato_behold: { show: ['school'], cam: [[0, [0, 1.6, 7], [0, 1.6, 0]], [0.5, [0, 1.8, 6], [0, 1.8, 0]], [1, [0, 1.8, 5.6], [0, 1.85, 0]]], crowd: (t) => pupils(t, stun, -1.8), cast: (t, k) => { const x = mix(-2.6, -0.2, ramp(k, 0, 0.3)); return [{ ...D({ ...(k < 0.3 ? { feet: walk((t * 1.6) % 1) } : {}), mood: 'happy', mouth: talk(t), hands: lift(t), wide: false }), at: [x, 0.1, 0.4] }, { ...H([x + 0.35, 1.55, 0.55], { bald: true, flap: Math.abs(Math.sin(t * 9)) }, 0.95), tall: 1.4, say: k > 0.35 ? 'BEHOLD! A HUMAN!' : undefined }]; } },
    plato_stare: { show: ['school'], cam: [[0, [0.2, 1.5, 5.8], [0, 1.2, 0]], [1, [-0.1, 1.3, 4.6], [0, 1.1, 0]]], crowd: (t) => pupils(t, stun, -1.6), cast: (t) => [{ ...P({ mood: 'shock', look: [0.6, 0.8] }), at: [-0.6, 0.1, 0] }, H([0.62, 0.1, 0.4], { bald: true, look: [-0.8, -0.6], smug: true }, 1.3, true)] },
    plato_nails: { show: ['school'], cam: near(5, 1.7, 1.4, 0, 0.5), crowd: (t) => pupils(t, (_, i) => ({ mood: 'bored', look: [i % 2 ? 0.4 : -0.4, 0] })), cast: (t, k) => [{ ...P({ mood: k < 0.4 ? 'strain' : 'angry', mouth: k > 0.35 ? talk(t) : 0, hands: [[-30, 74], [96, -70]] }), at: [-0.4, 0.1, 0.2], say: k > 0.3 ? '...with flat nails!' : 'Fine. Two legs...' }, { ...D({ mood: 'happy', mouth: 0.6, lean: -0.1 + 0.05 * Math.sin(t * 14), hands: [[10, 30], [30, 30]] }), at: [0.95, 0.1, 0], left: true }] },
    plato_end: { show: ['school', 'jar'], cam: [[0, [0.2, 1.5, 5.6], [0.1, 1, 0]], [1, [0.2, 1.2, 4.6], [0.1, 0.85, 0.2]]], cast: (t, k) => [{ ...D({ mood: 'happy', sink: 60, feet: [[10, 0], [80, 0]], hands: [[40, 40], [80, 20]], look: [0.6, 0.6] }), at: [-0.65, 0, 0.5] }, H([0.65, 0, 0.5], { bald: true, look: [0.2, k > 0.3 ? 1 : 0], beak: k > 0.7 ? Math.abs(Math.sin(t * 9)) : 0 }, 1.25)] },
  } satisfies Record<string, Shot>;
});

// ============ The queen in the laundry ============
export const cleos = (): Act => tale(['#d9b878', 'earth'], (s) => {
  const hall = s.part('hall');
  room(hall, '#d9a860', ['#e6d0a0', 'marble'], '#2f8c9a');
  for (const x of [-3.6, 3.6]) for (const z of [-3.6, -0.6]) { pillar(hall, [x, 0, z], 5.2, '#e9c988'); for (let i = 0; i < 5; i++) small(0.37, 0.16, [x, 0.8 + i * 0.95, z], ['#2f8c9a', '#c8452f'][i % 2], hall); }
  paint(hall, 4.6, 2.2, (c) => { c.fillStyle = '#f0dcae'; c.fillRect(0, 0, 400, 191); for (let i = 0; i < 6; i++) { c.fillStyle = ['#2f8c9a', '#c8452f', '#3a5a9a'][i % 3]; c.beginPath(); c.arc(40 + i * 64, 70, 16, 0, TAU); c.fill(); c.fillRect(28 + i * 64, 88, 24, 60); c.fillRect(50 + i * 64, 92, 22, 9); } c.fillStyle = '#e2a92c'; c.fillRect(0, 168, 400, 12); }, [0, 3.2, -4.4]);
  const seat = s.part('seat'); box(seat, 1.5, 0.6, 1.2, mat('#e2b13c', undefined, 0.35, 0.5), [0, 0, -1.6]); box(seat, 1.5, 2.6, 0.25, mat('#2f8c9a', 'plank'), [0, 0.5, -2.1]);
  const gate = s.part('gate');
  box(gate, 13, 5.4, 0.8, mat('#c99a5a', 'brick'), [0, 0, -4]); box(gate, 2.4, 3.6, 0.9, mat('#6a4526', 'plank'), [0, 0, -3.95]); for (const x of [-2.6, 2.6]) box(gate, 1.6, 6.6, 1.6, mat('#d9ab68', 'brick'), [x, 0, -3.9]);
  const bay = s.part('bay'); const water = sea(bay, '#234f9a', 0.02); water.m.position.z = -31;
  const light = new G3(); bay.add(light); box(light, 3, 6, 3, mat('#e9dcc0', 'brick'), [5, 0, -32]); box(light, 2, 4, 2, mat('#e9dcc0', 'brick'), [5, 6, -32]); put(light, new SphereGeometry(0.9, 16, 12), mat('#ffcf4a'), [5, 11, -32]);
  for (let i = 0; i < 7; i++) box(bay, 4, 2 + (i % 3), 2, mat('#d9b070', 'plaster'), [-20 + i * 5, 0, -36]);
  const boat = new G3(); bay.add(boat); box(boat, 3, 0.36, 1, mat('#8a5a30', 'plank'), [0, 0, 0]); for (const x of [-1.6, 1.6]) { const e = box(boat, 0.7, 0.36, 0.8, mat('#6d4526', 'plank'), [x, 0.14, 0]); e.rotation.z = x > 0 ? 0.5 : -0.5; }
  const Q = (p: Partial<Pose2>) => ({ kit: 'queen' as const, ...p });
  const F = (p: Partial<Pose2>) => ({ kit: 'builder' as const, n: 1, coat: '#3f8a5a', ...p });
  const B = (p: Partial<Pose2>) => ({ kit: 'boss' as const, ...p });
  const sack = (c: C2, t: number, open = 0, wiggle = 1, peep = false) => {
    c.save(); c.rotate(0.05 * wiggle * Math.sin(t * 9));
    shape(c, '#e9d6ac', () => { c.moveTo(-70, 0); c.bezierCurveTo(-120, -90, -90, -230, -34 - 40 * open, -262); c.lineTo(34 + 40 * open, -262); c.bezierCurveTo(92, -230, 118, -90, 70, 0); c.closePath(); });
    if (!open) { bone(c, '#c8452f', 13, [-40, -250], [40, -250]); shape(c, '#e9d6ac', () => { c.moveTo(-32, -258); c.lineTo(-54, -306); c.lineTo(0, -290); c.lineTo(52, -308); c.lineTo(32, -258); c.closePath(); }); }
    oval(c, '#c8452f', 0, -120, 40, 26, 0); oval(c, '#e9d6ac', 0, -120, 22, 12, 0);
    if (peep) { shape(c, INK, () => c.ellipse(4, -196, 54, 26, 0, 0, TAU), 6); eye(c, -16, -196, 17, t, [Math.sin(t * 5), 0]); eye(c, 26, -196, 17, t, [Math.sin(t * 5), 0]); }
    c.restore();
  };
  const bag = (at: At, o: { open?: number; wiggle?: number; peep?: boolean; tilt?: number; size?: number } = {}): Who => ({ at, tilt: o.tilt, size: o.size, draw: (c, t) => sack(c, t, o.open, o.wiggle ?? 1, o.peep) });
  const watch = (x: number, left = false, p: Partial<Pose2> = {}): Who => ({ kit: 'guard', coat: '#3f7fc4', at: [x, 0, -2.4], left, mood: 'angry', hands: [[-30, 74], [60, -20]], hold: (c) => { bone(c, '#8a5a34', 9, [0, 150], [0, -190]); shape(c, '#c3cad6', () => { c.moveTo(-16, -186); c.lineTo(0, -240); c.lineTo(16, -186); c.closePath(); }); }, ...p });
  return {
    cleo_bag: { show: ['gate'], night: true, cam: [[0, [0.2, 1.3, 3], [0, 1, 0]], [0.45, [-0.3, 1.6, 5], [0, 1.2, -0.6]], [1, [0.3, 1.8, 6], [0, 1.4, -1]]], cast: () => [bag([0, 0, 0.5], { peep: true, size: 1.25 }), watch(-1.35), watch(1.35, true)] },
    cleo_out: { show: ['hall', 'seat'], cam: near(5.6, 1.7, 1.3, 0, 0.5), cast: (t, k) => [{ ...B({ mood: 'angry', mouth: talk(t), sink: 46, feet: [[0, 0], [54, 0]], hands: [[-30, 60], [120, -14]] }), at: [-0.45, 0.35, -0.9], size: 0.74, say: 'MY throne!' }, { ...Q({ mood: 'angry', ...(k > 0.4 ? stroll(t, 0, 1.4) : { hands: [[-40, 60], [50, 60]] }) }), at: [mix(0.85, 1.6, ramp(k, 0.4, 1)), 0, 0], left: k < 0.4 }] },
    cleo_caesar: { show: ['hall', 'seat'], cam: near(6, 1.8, 1.35, 0, 0.5), cast: () => [{ kit: 'caesar', mood: 'smug', sink: 50, feet: [[0, 0], [56, 0]], hands: [[-40, 60], [70, 50]], at: [0, 0.35, -0.85] }, watch(-1.3, false, {}), watch(1.3, true, {})] },
    cleo_boat: { show: ['bay'], night: true, cam: near(6.4, 1.9, 1.2, 0, 0.8), go: (t) => { water.wave(t, 0.09); boat.position.set(0, 0.12 + 0.05 * Math.sin(t * 2), -1.6); }, cast: (t) => [{ ...F({ mood: 'strain', lean: 0.2 + 0.2 * Math.sin(t * 3), hands: [[50, 20], [84, 30 + 20 * Math.sin(t * 3)]], hold: (c) => { c.save(); c.rotate(0.5 + 0.3 * Math.sin(t * 3)); bone(c, '#a8713a', 10, [0, -120], [0, 130]); oval(c, '#a8713a', 0, 150, 20, 40); c.restore(); } }), at: [-0.65, 0.3, -1.6] }, { ...Q({ mood: 'smug', look: [0.8, 0] }), at: [0.7, 0.3, -1.6] }] },
    cleo_pack: { show: ['bay'], night: true, cam: near(5, 1.5, 1.1, 0, 0.4), go: (t) => { water.wave(t, 0.09); boat.position.set(0, 0.1, -3); }, cast: (t, k) => [...(k < 0.55 ? [{ ...Q({ mood: 'smug' as const, mouth: talk(t), hands: [[-60, -20], [70, -20]] as Pose2['hands'] }), at: [0.35, 0.05 - 0.9 * ramp(k, 0.22, 0.55), 0.1] as At, say: k < 0.35 ? 'Don’t drop me.' : undefined }] : []), bag([0.35, 0, 0.4], { open: 1 - ramp(k, 0.55, 0.62) > 0.5 ? 1 : 0, wiggle: k > 0.5 ? 1 : 0 }), { ...F({ mood: k > 0.6 ? 'strain' : 'calm', hands: k > 0.55 ? [[60, -20], [100, -30 + 14 * Math.sin(t * 16)]] : [[-30, 74], [40, 74]] }), at: [-0.7, 0, 0.1] }] },
    cleo_guard: { show: ['gate'], night: true, cam: near(5.8, 1.7, 1.35, 0, 0.5), cast: (t, k) => [bag([-0.72, 0.62, -0.32], { tilt: 0.5, size: 0.86, wiggle: k > 0.5 ? 2 : 0 }), { ...F({ mood: k > 0.4 ? 'shock' : 'calm', mouth: k > 0.45 ? talk(t) : 0, lean: 0.16, hands: [[-60, -30], [-20, -40]] }), at: [-0.4, 0, 0], say: k > 0.42 ? 'Uh... laundry.' : undefined }, watch(1, true, { at: [1, 0, -0.2], mouth: k < 0.4 ? talk(t) : 0, look: [0.8, 0], say: k < 0.42 ? 'What’s in there?' : undefined } as Partial<Pose2>)] },
    cleo_open: { show: ['hall'], cam: [[0, [0.2, 1.5, 5.4], [0, 1.1, 0]], [0.4, [0, 1.6, 6], [0, 1.3, 0]], [1, [-0.2, 1.7, 6.4], [0, 1.35, 0]]], cast: (t, k) => [...(k > 0.28 ? [{ ...Q({ mood: 'happy' as const, mouth: 0.6, hands: [[-80, -86], [92, -90]] as Pose2['hands'] }), at: [0.55, -0.9 + 0.9 * ramp(k, 0.28, 0.42), 0] as At, say: k > 0.42 ? 'Hi. I’m the queen.' : undefined }] : []), bag([0.55, 0, 0.35], { open: k > 0.25 ? 1 : 0, wiggle: k < 0.28 ? 2 : 0, size: k > 0.45 ? 0.62 : 1 }), { kit: 'caesar', mood: k > 0.3 ? 'shock' : 'calm', mouth: k > 0.3 ? 0.7 : 0, hands: k > 0.3 ? [[-70, -30], [80, -40]] : [[-30, 74], [40, 74]], at: [-0.8, 0, 0], look: [0.8, 0.2] }] },
    cleo_brother: { show: ['hall', 'seat'], cam: near(6, 1.8, 1.25, 0, 0.5), cast: (t, k) => [{ ...Q({ mood: 'smug', hands: [[-30, 74], [40, 74]] }), at: [0.35, 0, -0.8] }, { kit: 'caesar', mood: 'smug', at: [1.15, 0, -0.9], left: true }, { ...B({ mood: 'angry', mouth: 1, hands: k > 0.4 ? [[-90, 10 + 30 * Math.sin(t * 13)], [100, 10 - 30 * Math.sin(t * 13)]] : [[-40, -80], [50, -96]] }), at: [-0.85, 0.12 * Math.abs(Math.sin(t * 9)), 0.4], size: 0.78, say: 'NOT FAIR!' }, { at: [mix(-0.8, 0.1, ramp(k, 0.4, 0.65)), k < 0.4 ? 1.45 : Math.max(0.05, 1.4 - 9 * (k - 0.4) ** 1.2 * 1), 0.8], draw: (c) => shape(c, '#ffd23c', () => { c.moveTo(-50, 0); c.lineTo(-56, -62); c.lineTo(-24, -30); c.lineTo(0, -74); c.lineTo(24, -30); c.lineTo(56, -62); c.lineTo(50, 0); c.closePath(); }) }] },
    cleo_end: { show: ['hall', 'seat'], cam: [[0, [0.4, 1.6, 5], [0, 1.5, -1]], [1, [-0.2, 1.9, 6.8], [0, 1.3, -1]]], cast: (t, k) => [{ ...Q({ mood: 'smug', sink: 48, feet: [[0, 0], [56, 0]], hands: [[-40, 50], [74, 40]] }), at: [0, 0.35, -0.85], size: 1.05 }, { ...F({ mood: 'happy', hands: [[20, 30], [50, 30]] }), at: [1.1, 0, 0] , left: true, say: k > 0.5 ? 'Laundry’s done.' : undefined }, bag([-1.05, 0, 0.1], { open: 1, wiggle: 0, size: 0.62 })] },
  } satisfies Record<string, Shot>;
});

// ============ The nose job ============
export const davids = (): Act => tale(['#c9b08a', 'cobble'], (s) => {
  const shop = s.part('shop'); room(shop, '#d9b98a', ['#b98f5e', 'plank'], '#8a5a34');
  for (const [x, h, w] of [[-3.4, 1.3, 1], [3.5, 0.9, 1.2], [3.1, 1.6, 0.7]]) box(shop, w, h, 0.9, mat('#eeeae0', 'plaster'), [x, 0, -3.4]);
  paint(shop, 1.5, 2, (c) => { c.fillStyle = '#8fc8ea'; c.fillRect(0, 0, 400, 533); c.fillStyle = '#c8553f'; c.beginPath(); c.arc(200, 420, 120, Math.PI, TAU); c.fill(); c.fillStyle = '#f0dcb4'; c.fillRect(80, 420, 240, 120); c.fillStyle = '#fff'; c.fillRect(186, 262, 28, 50); c.strokeStyle = '#6b4428'; c.lineWidth = 26; c.strokeRect(0, 0, 400, 533); }, [-2.6, 3.2, -4.4]);
  const block = s.part('block'); box(block, 1.8, 4.6, 1.5, mat('#f4f1ea', 'plaster'), [0, 0, -1.6]); box(block, 0.7, 0.9, 0.3, mat('#c9c3b6', 'plaster'), [0.3, 2.2, -0.9]);
  const base = s.part('base'); box(base, 2, 0.8, 1.6, mat('#cfc7b8', 'marble'), [0, 0, -2]);
  const rack = s.part('rack'); for (const x of [-1.5, 1.5]) for (const z of [-1.1]) pole(rack, 0.07, 5, mat('#8a5a34', 'plank'), [x, 0, z]); box(rack, 3.4, 0.14, 0.8, mat('#b07a44', 'plank'), [0, 3.15, -1.0]);
  for (let i = 0; i < 9; i++) box(rack, 0.5, 0.06, 0.08, mat('#8a5a34', 'plank'), [1.5, 0.3 + i * 0.34, -0.9]);
  const dust = bits(s.part('dust'), 40, ['#ffffff', '#fffdf6'], 0.032);
  const big = (at: At, size = 2.35, t = 0): Who => ({ at, size, draw: (c) => person(c, { kit: 'david', mood: 'calm', feet: [[-34, 0], [34, 0]], hands: [[-40, 80], [64, 40]], look: [0.7, 0], t: 1 + t * 0 }) });
  const M = (p: Partial<Pose2>) => ({ kit: 'thief' as const, coat: '#6d7f9a', ...p });
  const S = (p: Partial<Pose2>) => ({ kit: 'scholar' as const, n: 0, coat: '#b8323a', ...p });
  const tools = (t: number): Partial<Pose2> => ({ hands: [[86, -34], [58 + 14 * Math.sin(t * 13), -44]], hold: (c) => { c.save(); c.rotate(-0.4); bone(c, '#8a5a34', 9, [0, 14], [0, -40]); shape(c, '#8a8f9a', () => c.rect(-26, -70, 52, 32)); c.restore(); } });
  const fist = (c: C2) => { oval(c, '#fffdf8', 0, -14, 24, 16, 8); for (let i = 0; i < 4; i++) oval(c, '#fffdf8', -10 + i * 8, 24 + i * 11, 4, 4, 0); };
  return {
    david_nose: { show: ['shop', 'base'], cam: [[0, [0.3, 3.8, 1.8], [0, 4.1, -2]], [0.42, [0.2, 2.6, 5.2], [0, 2.5, -2]], [1, [-0.3, 2, 7.2], [0, 2.1, -1.6]]], cast: (t, k) => [big([0, 0.8, -2]), { ...S({ mood: 'angry', mouth: talk(t), ...point(-96), look: [0.6, -0.9] }), at: [-0.85, 0, 1], say: k > 0.35 ? 'Nose. Too big.' : undefined }, { ...M({ mood: 'shock' }), at: [0.95, 0, 0.9], left: true }] },
    david_block: { show: ['shop', 'block'], cam: near(7, 2.2, 1.9, 0, 0.6), cast: (t) => [{ ...M({ mood: 'strain', ...tools(t) }), at: [-1.1, 0, 0] }, { ...S({ mood: 'bored', hands: [[-80, 6], [90, 4]] }), at: [1.2, 0, 0.3], left: true, say: 'That old rock?' }] },
    david_size: { show: ['shop', 'base'], cam: [[0, [-1.4, 0.8, 4.6], [0, 1.6, -2]], [1, [0.8, 1.6, 6.4], [0, 2.5, -2]]], cast: () => [big([0, 0.8, -2]), { ...S({ mood: 'calm', look: [0.4, -1], nod: -0.2 }), at: [-0.8, 0, 0.3] }, { ...M({ mood: 'smug', hands: [[-30, 74], [40, 74]] }), at: [0.95, 0, 0.3], left: true }] },
    david_dust: { show: ['shop', 'dust'], cam: [[0, [0.2, 1.5, 4.4], [0, 1.3, 0]], [0.5, [0.4, 1.2, 3], [0.2, 1.1, 0]], [1, [0.3, 1.5, 4], [0, 1.4, 0]]], go: (_, k) => dust.forEach((p) => (p.visible = k > 2)), cast: (t, k) => [{ ...M(k < 0.45 ? { mood: 'strain', lean: 0.5, sink: 34, hands: [[-10, 70], [70, 96]], hold: k > 0.3 ? fist : undefined } : { mood: 'smug', hands: [[-30, 74], [66, 12]], hold: fist, look: [Math.sin(t * 4), 0] }), at: [0, 0, 0], say: k > 0.55 ? 'Sure, boss.' : undefined }] },
    david_climb: { show: ['shop', 'base', 'rack'], cam: [[0, [2.6, 1.4, 5], [0.6, 1.6, -1.4]], [1, [1.8, 3.4, 4.4], [0.4, 3.3, -1.6]]], cast: (t, k) => [big([0, 0.8, -2]), { ...M({ mood: 'smug', hands: [[50, -60 + 26 * Math.sin(t * 8)], [66, -60 - 26 * Math.sin(t * 8)]], feet: [[-10, -20 - 20 * Math.sin(t * 8)], [26, -20 + 20 * Math.sin(t * 8)]] }), at: [1.1, mix(0.2, 3.1, k), -0.7] }, { ...S({ mood: 'calm', look: [0.5, -1], nod: -0.2 }), at: [-0.9, 0, 0.4] }] },
    david_tap: { show: ['shop', 'base', 'rack', 'dust'], cam: [[0, [-0.2, 4.7, 3.4], [0.2, 4.3, -1.8]], [1, [0.3, 4.4, 4.2], [0.2, 4.1, -1.8]]], go: (t) => { fall(dust, t * 1.4, true, 0.8, -0.1); }, cast: (t) => [big([-0.2, 0.8, -2]), { ...M({ mood: 'smug', ...tools(t), look: [0.6, 0.6] }), at: [0.98, 3.28, -0.9], left: true, size: 0.92, say: 'Tap. Tap. Tap.' }] },
    david_ask: { show: ['shop', 'base', 'rack'], cam: near(7.2, 2.4, 2.75, 0, 0.5), cast: (t, k) => [big([0, 0.8, -2]), { ...M({ mood: 'smug', look: [0.4, 0.9] }), at: [0.95, 3.28, -0.9], left: true, size: 0.9, mouth: k < 0.4 ? talk(t) : 0, say: k < 0.42 ? 'And now?' : undefined }, { ...S({ ...(k > 0.42 ? cheer(t) : { mood: 'calm' as const }), look: [0.5, -1] }), at: [-0.75, 0, 0.8], say: k > 0.42 ? 'PERFECT!' : undefined }] },
    david_end: { show: ['shop', 'base'], cam: [[0, [0, 2, 6.4], [0, 2, -1.6]], [0.55, [0.2, 3.4, 2.6], [0, 4, -2]], [1, [0.1, 4, 1.7], [0, 4.15, -2]]], cast: (t) => [big([0, 0.8, -2]), { ...M({ mood: 'smug', hands: [[40 + 12 * Math.sin(t * 14), 0], [66 - 12 * Math.sin(t * 14), 0]] }), at: [0.95, 0, 0.6], left: true }, { ...S({ mood: 'happy', look: [0.5, -0.9] }), at: [-0.95, 0, 0.5] }] },
  } satisfies Record<string, Shot>;
});

// ============ The potato that needed soldiers ============
export const potatoes = (): Act => tale(['#7fb05a', 'earth'], (s) => {
  const field = s.part('field'); hills(field, '#7fb05a', '#96bd62', -44);
  for (const [x, z, h] of [[-7, -9, 3.6], [7.4, -8, 4], [-9, -15, 4.6], [9, -16, 4.4], [-3, -19, 4]]) tree(field, [x, 0, z], h);
  for (let r = 0; r < 6; r++) { const b = box(field, 7.4, 0.24, 0.62, mat('#7d5232', 'earth'), [0, -0.04, -2.2 - r * 1.15]); b.receiveShadow = true; for (let i = 0; i < 11; i++) { const x = -3.4 + i * 0.68; put(field, new SphereGeometry(0.24, 12, 8), mat(i % 2 ? '#4f9a3f' : '#66ad4a'), [x, 0.32, -2.2 - r * 1.15]); if ((i + r) % 2) put(field, new SphereGeometry(0.07, 8, 6), mat('#c8a0f0'), [x, 0.58, -2.05 - r * 1.15]); } }
  for (let i = 0; i < 8; i++) { pole(field, 0.06, 1, mat('#a87a4a', 'plank'), [-4.2 + i * 1.2, 0, -1.5]); } for (const y of [0.4, 0.8]) box(field, 8.6, 0.08, 0.06, mat('#a87a4a', 'plank'), [0, y, -1.5]);
  const village = s.part('town'); town(village);
  const cell = s.part('cell'); room(cell, '#7a7a88', ['#6a6470', 'cobble'], '#5a5a66'); for (let i = 0; i < 5; i++) pole(cell, 0.05, 1.3, mat('#2a2a34', undefined, 0.4, 0.6), [-0.5 + i * 0.25, 2.8, -4.35]);
  const hall = s.part('hall'); room(hall, '#3f6fa8', ['#e6d8b8', 'marble']); for (const x of [-3.2, 3.2]) pillar(hall, [x, 0, -3.8], 5, '#fff4dc'); framed(hall, 1.8, 2.3, (c) => { c.fillStyle = '#c8a24a'; c.fillRect(0, 0, 400, 520); c.fillStyle = '#fff'; c.beginPath(); c.arc(200, 210, 110, 0, TAU); c.fill(); c.fillStyle = '#f0c8a0'; c.beginPath(); c.arc(200, 230, 78, 0, TAU); c.fill(); c.fillStyle = '#c8342f'; c.fillRect(100, 330, 200, 190); c.fillStyle = '#0d0a14'; for (const x of [175, 230]) { c.beginPath(); c.arc(x, 222, 9, 0, TAU); c.fill(); } c.fillRect(186, 262, 34, 7); }, [0, 2.6, -4.4]);
  const spud = (c: C2, x = 0, y = 0, r = 1, t = 0, live = false) => { c.save(); c.translate(x, y); c.scale(r, r); shape(c, '#c99a55', () => { c.moveTo(-60, 0); c.bezierCurveTo(-74, -62, -20, -76, 14, -62); c.bezierCurveTo(74, -60, 84, 6, 44, 36); c.bezierCurveTo(0, 60, -54, 46, -60, 0); }); for (const [a, b] of [[-34, 18], [44, -26], [18, 28]]) oval(c, '#8f6633', a, b, 6, 4, 0); if (live) { eye(c, -10, -16, 17, t, [0.5 * Math.sin(t * 3), 0]); eye(c, 28, -16, 17, t, [0.5 * Math.sin(t * 3), 0]); } c.restore(); };
  const cushion = (at: At, size = 1): Who => ({ at, size, draw: (c, t) => { shape(c, '#8a5a34', () => c.rect(-60, -130, 120, 130)); shape(c, '#c8342f', () => { c.moveTo(-96, -128); c.quadraticCurveTo(0, -112, 96, -128); c.lineTo(88, -178); c.quadraticCurveTo(0, -160, -88, -178); c.closePath(); }); spud(c, 0, -214, 1.15, t, true); } });
  const X = (p: Partial<Pose2>) => ({ kit: 'dandy' as const, ...p });
  const gun = (c: C2) => { bone(c, '#8a5a34', 13, [0, 90], [0, -40]); bone(c, '#aab2c0', 7, [0, -40], [0, -190]); };
  const red = (at: At, left = false, p: Partial<Pose2> = {}): Who => ({ kit: 'soldier', coat: '#3a55a0', at, left, mood: 'angry', hands: [[-30, 74], [50, 10]], hold: gun, ...p });
  const folk = (i: number) => ({ kit: (['lady', 'friend', 'builder', 'lady'] as const)[i % 4], coat: ['#c8452f', '#8a6a3a', '#5f6b8a', '#3f8a6a'][(i >> 1) % 4] });
  const flower = (c: C2) => { for (let i = 0; i < 5; i++) oval(c, '#d0a8ff', 15 * Math.cos(i * 1.257), -30 + 15 * Math.sin(i * 1.257), 11, 11, 6); oval(c, '#ffd23c', 0, -30, 7, 7, 0); bone(c, '#4f9a3f', 5, [0, -12], [0, 20]); };
  const fries = (c: C2, t: number) => { for (let i = 0; i < 7; i++) shape(c, i % 2 ? '#ffd860' : '#ffc83a', () => c.rect(-62 + i * 18, -250 - ((i * 37) % 50) + 4 * Math.sin(t * 6 + i), 17, 150), 7); shape(c, '#e0382c', () => { c.moveTo(-78, -150); c.quadraticCurveTo(0, -116, 78, -150); c.lineTo(58, 0); c.lineTo(-58, 0); c.closePath(); }); };
  return {
    potato_guard: { show: ['field'], cam: [[0, [0.1, 1.2, 3.2], [0, 1, 0]], [0.45, [-0.2, 1.7, 6.4], [0, 1.3, 0]], [1, [0.2, 1.9, 7], [0, 1.35, 0]]], cast: (t) => [cushion([0, 0, 0.3], 1.2), red([-1, 0, -0.1]), red([1, 0, -0.1], true), { kit: 'builder', at: [-0.2 + 0.2 * Math.sin(t), 0, -3.4], mood: 'shock', look: [0.4, 0] }] },
    potato_yuck: { show: ['town'], cam: near(5.6, 1.6, 1.35, 0, 0.5), crowd: (t) => ({ n: 14, at: (i, a, b) => [((i % 7) - 3 + (a - 0.5) * 0.4) * 0.95, 0, -2 - Math.floor(i / 7) - b * 0.3], pose: (i) => ({ ...folk(i), mood: i % 2 ? 'angry' : 'bored', nod: 0.1 * Math.sin(t * 7 + i) }) }), cast: (t) => [{ ...X({ mood: 'happy', hands: [[-30, 74], [84, -20]], hold: (c) => spud(c, 10, -20, 0.8) }), at: [-0.75, 0, 0.3] }, { kit: 'lady', mood: 'shock', mouth: 0.6, hands: [[-70, -30], [84, -34]], lean: -0.14, at: [0.85, 0, 0.2], left: true, say: 'Ew! Pig food!', n: 1 + Math.floor(t * 0) }] },
    potato_prison: { show: ['cell'], cam: near(4.8, 1.5, 1.15, 0, 0.5), cast: (t, k) => [{ ...X({ coat: '#8a8f9a', mood: k < 0.4 ? 'bored' : 'happy', mouth: k > 0.4 ? Math.abs(Math.sin(t * 9)) * 0.6 : 0, sink: 50, feet: [[0, 0], [70, 0]], hands: [[40, 30], [k > 0.35 ? 70 : 84, k > 0.35 ? -8 : 30]], hold: (c) => spud(c, 10, -14, 0.75) }), at: [0, 0, 0.2], say: k > 0.5 ? 'Not bad!' : undefined }] },
    potato_plan: { show: ['field'], cam: [[0, [-0.4, 1.8, 5.6], [0, 1.2, -1]], [1, [0.8, 3.2, 6.8], [0, 0.8, -2.4]]], cast: (t, k) => [{ ...X({ mood: 'smug', mouth: talk(t), ...point(-10) }), at: [0, 0, 0.7], say: k > 0.35 ? 'Guard my potatoes!' : undefined }, red([-1.5, 0, -0.9]), red([1.5, 0, -0.9], true), red([-2.7, 0, -1]), red([2.7, 0, -1], true)] },
    potato_wonder: { show: ['field'], cam: near(5.8, 1.8, 1.3, 0, 0.6), crowd: (t) => ({ n: 21, at: (i, a, b) => [((i % 7) - 3 + (a - 0.5) * 0.4) * 0.8, 0, 1 - Math.floor(i / 7) * 0.75 + b * 0.2], pose: (i) => ({ ...folk(i), mood: i % 3 ? 'shock' : 'calm', look: [Math.sin(t * 3 + i), -0.2], nod: 0.06 * Math.sin(t * 4 + i) }) }), cast: () => [red([-1.6, 0, -1]), red([1.6, 0, -1], true), { kit: 'friend', at: [0.1, 0, 1.7], mood: 'shock', mouth: 0.3, say: 'Must be treasure!' }] },
    potato_night: { show: ['field'], night: true, cam: near(5.8, 1.7, 1.3, 0, 0.6), cast: (t, k) => [red([mix(0, 1.6, k), 0, -0.6], false, { ...stroll(t), mood: 'smug' }), red([mix(-0.9, 0.8, k), 0, -0.3], false, { ...stroll(t, 1), mood: 'happy', say: k > 0.15 && k < 0.7 ? 'Oops. Bedtime!' : undefined } as Partial<Pose2>), { kit: 'builder', mood: 'smug', look: [0.9, 0], at: [-0.85, -0.55, 1.4] }] },
    potato_steal: { show: ['field'], night: true, cam: [[0, [-0.8, 1.9, 5.6], [0, 1.1, -1]], [1, [0.8, 2.6, 6.6], [0, 1, -1.4]]], crowd: (t, k) => ({ n: 24, at: (i, a, b) => { const x = ((i * 0.618 + (t * (0.13 + a * 0.05))) % 1) * 8 - 4; return [i % 2 ? x : -x, 0, -0.5 - (i % 4) * 1.1 - b * 0.3]; }, pose: (i) => ({ ...folk(i), ...sneak(t + i * 0.2), hold: (c) => { if (k >= 0) { oval(c, '#c9a878', 6, 34, 46, 52); spud(c, 0, -20, 0.5); } } }), left: (i) => i % 2 === 0 }), cast: (t) => [{ ...X({ mood: 'happy', hands: [[40 + 12 * Math.sin(t * 13), 0], [66 - 12 * Math.sin(t * 13), 0]] }), at: [-0.6, 0, 0.8], say: 'Yes... steal them.' }] },
    potato_king: { show: ['hall'], cam: near(5, 1.6, 1.4, 0, 0.4), cast: (t) => [{ kit: 'napoleon', n: 1, coat: '#c8342f', mood: 'smug', hands: [[-30, 74], [58, 14]], hold: flower, at: [-0.7, 0, 0], ...(t < 0 ? {} : {}) }, { ...X({ mood: 'happy', lean: 0.35, hands: [[-40, 40], [60, 40]] }), at: [0.95, 0, 0.1], left: true }] },
    potato_end: { show: ['field'], cam: [[0, [0.2, 1.5, 6.4], [0, 1.15, 0]], [1, [-0.1, 1.4, 5.4], [0, 1.15, 0]]], cast: (t) => [{ at: [0.6, 0, 0.5], size: 1.25, draw: (c, q) => fries(c, q) }, { ...X({ ...cheer(t), mood: 'smug' }), at: [-0.7, 0, 0] }] },
  } satisfies Record<string, Shot>;
});

// ============ The student with the bear ============
export const bears = (): Act => tale(['#8fb56a', 'earth'], (s) => {
  const yard = s.part('yard');
  const wall = mat('#d9b98a', 'brick'); const roof = mat('#6d5a6a', 'plank'); const glass = mat('#9fd0ea', undefined, 0.3);
  for (const [x, z, turn] of [[0, -12, 0], [-7.6, -5, Math.PI / 2], [7.6, -5, -Math.PI / 2]] as const) { const g = new G3(); box(g, 15, 5, 2, wall, [0, 0, 0]); box(g, 15.2, 0.8, 2.2, roof, [0, 5, 0]); for (let i = 0; i < 8; i++) for (const y of [1, 3]) box(g, 0.8, 1.3, 0.1, glass, [-6.1 + i * 1.75, y, 1.02]); for (let i = 0; i < 12; i++) box(g, 0.7, 0.5, 0.3, wall, [-7 + i * 1.27, 5.8, 1]); g.position.set(x, 0, z); g.rotation.y = turn; yard.add(g); }
  for (const x of [-1.7, 1.7]) { box(yard, 1.3, 7.6, 1.6, wall, [x, 0, -10.4]); pole(yard, 0.8, 1.6, roof, [x, 7.6, -10.4], 0.02, 6); } box(yard, 2.2, 3.4, 0.2, mat('#5a3a26', 'plank'), [0, 0, -10.8]);
  box(yard, 2.6, 0.06, 13, mat('#d9c8a4', 'cobble'), [0, 0, -4]);
  const hall = s.part('hall'); room(hall, '#6a4632', ['#b08a5a', 'plank']); for (let i = 0; i < 4; i++) for (let y = 0; y < 4; y++) for (let b = 0; b < 9; b++) box(hall, 0.13, 0.62 + ((b * 7) % 3) * 0.06, 0.3, mat(['#c8452f', '#3f6fa8', '#3f8a5a', '#d9a53a'][(b + i + y) % 4]), [-4.1 + i * 2.2 + b * 0.17, 0.5 + y * 1.05, -4.2]);
  for (let y = 0; y < 5; y++) box(hall, 9.4, 0.1, 0.5, mat('#4a2f20', 'plank'), [0, 0.4 + y * 1.05, -4.2]);
  const desk = s.part('desk'); box(desk, 2.8, 0.14, 1, mat('#8a5a34', 'plank'), [0, 0.95, 0.9]); for (const x of [-1.2, 1.2]) box(desk, 0.16, 0.95, 0.8, mat('#6d4526', 'plank'), [x, 0, 0.9]); box(desk, 2.5, 0.8, 0.08, mat('#7a4c2c', 'plank'), [0, 0.12, 1.2]);
  const B = (p: Partial<Pose2>) => ({ kit: 'thief' as const, n: 1, coat: '#33406b', scarf: true, ...p });
  const Pf = (n: number, p: Partial<Pose2>) => ({ kit: 'scholar' as const, n, coat: n % 2 ? '#3a3448' : '#5a2f3a', ...p });
  const A = (at: At, b: Partial<Bear> = {}, left = false, size = 1.05): Who => ({ at, left, size, draw: (c, t) => bear(c, { t, chain: true, ...b }) });
  const lead = (c: C2) => { c.setLineDash([12, 9]); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(70, 60, 190, -10); c.lineWidth = 9; c.strokeStyle = '#4a4f5c'; c.stroke(); c.setLineDash([]); };
  const book = (c: C2) => { shape(c, '#c8342f', () => c.rect(-56, -44, 112, 74)); shape(c, '#fffaf0', () => { c.moveTo(-48, -50); c.quadraticCurveTo(-22, -62, 0, -46); c.quadraticCurveTo(22, -62, 48, -50); c.lineTo(48, 18); c.quadraticCurveTo(22, 6, 0, 22); c.quadraticCurveTo(-22, 6, -48, 18); c.closePath(); }, 7); };
  return {
    bear_in: { show: ['yard'], cam: [[0, [0.4, 1.9, 4.2], [0.35, 1.6, 0]], [0.45, [0, 1.8, 6.2], [0, 1.5, 0]], [1, [-0.2, 1.8, 6.6], [0, 1.5, 0]]], cast: (t, k) => [A([0.7, 0, 0.1], { mouth: k < 0.3 ? Math.abs(Math.sin(t * 8)) : 0, look: [-0.5, 0] }, false, 1.12), { ...B({ mood: 'smug', mouth: k > 0.5 ? talk(t) : 0, hands: [[-30, 74], [70, 20]] }), at: [-0.5, 0, 0.5], say: k > 0.5 ? 'It’s not a dog.' : undefined }, { ...Pf(1, { ...panic(t) }), at: [-0.35, 0, -2.6] }] },
    bear_dog: { show: ['yard'], cam: near(5.4, 1.5, 1.2, 0, 0.5), cast: (t, k) => [{ ...B({ mood: k > 0.5 ? 'angry' : 'happy' }), at: [-0.95, 0, 0] }, { at: [-0.05, 0, 0.5], size: 1.1, draw: (c, q) => dog(c, q, k > 0.5) }, { ...Pf(1, { mood: 'angry', mouth: talk(t), ...point(10) }), at: [1.1, 0, 0], left: true, say: k > 0.4 ? 'NO DOGS!' : undefined }] },
    bear_rule: { show: ['hall'], cam: near(4.6, 1.6, 1.45, 0, 0.4), cast: (_, k) => [{ ...B({ mood: k > 0.55 ? 'smug' : 'calm', hands: [[30, 20], [64, 14]], hold: book, look: k > 0.55 ? [0.9, -0.2] : [0.5, 0.8] }), at: [0, 0, 0.2], say: k > 0.55 ? 'Nothing about bears...' : undefined }] },
    bear_walk: { show: ['yard'], cam: (_, k) => [[0, [mix(-1.4, 1.2, k), 1.7, 6], [mix(-1.2, 1, k), 1.3, 0]], [1, [mix(-1.4, 1.2, k), 1.7, 6], [mix(-1.2, 1, k), 1.3, 0]]], cast: (t, k) => { const x = mix(-1.2, 1, k); return [{ ...B({ ...stroll(t), mood: 'smug', hands: [[-40, 60], [64, 10]], hold: lead }), at: [x - 0.75, 0, 0] }, A([x + 0.65, 0, 0], { walk: true, smug: true }), { ...Pf(0, { mood: 'shock', mouth: 0.8 }), at: [1.3, 0, -2.6], left: true }, { ...Pf(1, { mood: 'shock', mouth: 0.8 }), at: [-1.5, 0, -2.8] }]; } },
    bear_search: { show: ['hall'], cam: near(5.2, 1.7, 1.4, 0, 0.6), cast: (t, k) => [-0.98, 0, 0.98].map((x, i) => ({ ...Pf(i, { mood: k > 0.6 ? 'shock' : 'strain', hands: [[30, 16], [62, 10 + 8 * Math.sin(t * 15 + i)]], hold: book, look: [0.5, 0.8], nod: 0.08 * Math.sin(t * 9 + i) }), at: [x, 0, i === 1 ? 0.5 : 0] as At, say: i === 1 && k > 0.55 ? 'He’s right!' : undefined })) },
    bear_ask: { show: ['yard'], cam: near(5.8, 1.8, 1.5, 0, 0.5), cast: (t, k) => [{ ...Pf(1, { mood: 'angry', mouth: k < 0.4 ? talk(t) : 0, ...point(-10) }), at: [-1.25, 0, 0], say: k < 0.42 ? 'What’s it for?' : undefined }, { ...B({ mood: 'smug', mouth: k > 0.42 ? talk(t) : 0, hands: [[-30, 74], [70, -60]] }), at: [-0.15, 0, 0.4], left: true, say: k > 0.42 ? 'He wants a job.' : undefined }, A([1.05, 0, -0.2], { look: [-0.7, 0.2] })] },
    bear_class: { show: ['hall', 'desk'], cam: [[0, [-0.5, 1.8, 6.4], [0, 1.4, 0]], [1, [0.3, 1.8, 5.6], [0, 1.5, 0]]], cast: (t) => [A([0, 0.1, 0.2], { hat: true, book: true, smug: true, look: [0.2, 0.7], arms: [[-86, -170], [84 + 5 * Math.sin(t * 6), -170]] }, false, 1.1), { ...Pf(0, { mood: 'shock', mouth: 0.5 }), at: [-1.35, 0, -1.2] }, { ...Pf(1, { mood: 'bored' }), at: [1.4, 0, -1.2], left: true }] },
    bear_end: { show: ['yard'], cam: [[0, [0.2, 1.8, 7], [0, 1.5, 0]], [1, [-0.1, 1.8, 6.2], [0, 1.55, 0]]], cast: (t, k) => [A([0.6, 0, 0], { hat: true, look: [-0.4, 0], mouth: clamp(k * 2 - 1) * Math.abs(Math.sin(t * 7)), arms: [[-86, -170], [164, -400 + 20 * Math.sin(t * 9)]] }), { ...B({ mood: 'happy', hands: [[-30, 74], [90, -40]] }), at: [-0.7, 0, 0.3] }, { ...Pf(1, { mood: 'bored', nod: 0.15 }), at: [-0.2, 0, -2.6] }] },
  } satisfies Record<string, Shot>;
});
