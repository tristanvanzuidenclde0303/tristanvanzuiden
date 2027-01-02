import { Group as G3, MeshBasicMaterial, SphereGeometry } from 'three';
import { clamp, mix, ramp, talk, TAU, type Act } from './film3d';
import { walk, type Ctx2, type Pose2 } from './people';
import { box, mat, pole, put, type At } from './stage3d';
import { bits, cheer, cypress, dance, fall, framed, hills, near, paint, panic, pillar, point, room, sea, sneak, stroll, tale, town, type Shot } from './tale3d';

type Draw = CanvasRenderingContext2D | Ctx2;
const oval = (c: Draw, col: string, x: number, y: number, a: number, b: number, line = 0) => {
  c.beginPath(); c.ellipse(x, y, a, b, 0, 0, TAU); c.fillStyle = col; c.fill();
  if (line) { c.lineWidth = line; c.strokeStyle = '#0d0a14'; c.stroke(); }
};
/** Our own small version of the famous smile, on 400 by 560. */
export const lisa = (c: Draw) => {
  c.fillStyle = '#8fa36a'; c.fillRect(0, 0, 400, 560);
  c.fillStyle = '#c9b46a'; c.fillRect(0, 0, 400, 200);
  oval(c, '#5e7a55', 60, 250, 130, 60); oval(c, '#54704f', 350, 270, 130, 80);
  oval(c, '#2d1d18', 200, 230, 118, 160); oval(c, '#33241c', 200, 520, 190, 190);
  oval(c, '#e6b680', 200, 400, 74, 60); oval(c, '#efc48e', 200, 215, 82, 112);
  c.lineWidth = 9; c.strokeStyle = '#2d1d18'; c.lineCap = 'round';
  for (const x of [166, 234]) { oval(c, '#fff', x, 200, 19, 11); oval(c, '#2d1d18', x + 5, 200, 9, 10); }
  c.beginPath(); c.moveTo(200, 214); c.lineTo(194, 248); c.lineTo(206, 250); c.lineWidth = 5; c.stroke();
  c.beginPath(); c.arc(200, 250, 38, 0.24 * Math.PI, 0.76 * Math.PI); c.lineWidth = 7; c.stroke();
  oval(c, '#e6b680', 170, 500, 70, 24); oval(c, '#e6b680', 236, 512, 70, 22);
};
const held = (w: number, h: number, draw: (c: Draw) => void) => (c: Ctx2) => {
  c.save(); c.translate(-w * 0.86, -h * 0.12); c.scale(w / 400, w / 400);
  c.fillStyle = '#0d0a14'; c.fillRect(-34, -34, 468, (h / w) * 400 + 68); c.fillStyle = '#d9a532'; c.fillRect(-20, -20, 440, (h / w) * 400 + 40);
  c.beginPath(); c.rect(0, 0, 400, (h / w) * 400); c.clip(); draw(c); c.restore();
};

// ============ The man who walked off with the Mona Lisa ============
export const lisas = (): Act => tale(['#c99a63', 'plank'], (s) => {
  const hall = s.part('hall');
  room(hall, '#a8323a', ['#c98f52', 'plank']);
  const other = (hue: string) => (c: Draw) => { c.fillStyle = hue; c.fillRect(0, 0, 400, 560); oval(c, '#f4e3b0', 280, 130, 50, 50); oval(c, '#3f6a4a', 120, 520, 220, 160); oval(c, '#2f5a3f', 330, 540, 180, 130); };
  framed(hall, 1.5, 2.1, other('#5b8fc0'), [-2.9, 2.5, -4.4]);
  framed(hall, 1.5, 2.1, other('#d08a4a'), [2.9, 2.5, -4.4]);
  for (const x of [-1.6, 1.6]) { pole(hall, 0.05, 0.95, mat('#e2b13c', undefined, 0.3, 0.7), [x, 0, -3]); put(hall, new SphereGeometry(0.1, 14, 10), mat('#e2b13c', undefined, 0.3, 0.7), [x, 1, -3]); }
  const pic = framed(s.part('pic'), 1.1, 1.54, lisa, [0, 2.45, -4.4]);
  const gap = s.part('gap');
  box(gap, 1.35, 1.8, 0.03, mat('#c5545a', 'plaster'), [0, 1.55, -4.43]);
  for (const x of [-0.5, -0.17, 0.17, 0.5]) box(gap, 0.06, 0.12, 0.1, mat('#5a4a3a'), [x, 2.95, -4.38]);
  const stairs = s.part('stairs');
  room(stairs, '#d9c6a0', ['#9a9088', 'cobble'], '#a58a5a');
  const door = new G3(); stairs.add(door);
  box(stairs, 2.3, 3.4, 0.1, mat('#6d4a30', 'plank'), [0.55, 0, -1.55]);
  box(stairs, 1.9, 3.1, 0.12, new MeshBasicMaterial({ color: '#fff3c0' }), [0.55, 0, -1.5]);
  door.position.set(-0.4, 0, -1.4); box(door, 1.9, 3.1, 0.12, mat('#3f7a5a', 'plank'), [0.95, 0, 0]); put(door, new SphereGeometry(0.09, 12, 10), mat('#e2b13c', undefined, 0.3, 0.7), [1.7, 1.4, 0.12]);
  const flat = s.part('flat');
  room(flat, '#7fa58c', ['#a9764a', 'plank'], '#5a3a26');
  box(flat, 2.4, 0.5, 1.2, mat('#5a3a26', 'plank'), [2.2, 0, -2.8]); box(flat, 2.4, 0.25, 1.2, mat('#e9e0cc'), [2.2, 0.5, -2.8]);
  const trunk = s.part('trunk');
  trunk.scale.setScalar(0.78); trunk.position.z = 0.5; box(trunk, 1.5, 0.62, 0.8, mat('#8a5a30', 'plank'), [0, 0, 0.6]); for (const x of [-0.5, 0.5]) box(trunk, 0.12, 0.66, 0.84, mat('#3a2a20'), [x, 0, 0.6]);
  const lid = new G3(); trunk.add(lid); lid.position.set(0, 0.62, 0.2); box(lid, 1.56, 0.16, 0.84, mat('#a06a38', 'plank'), [0, 0, 0.4]);
  const peek = framed(trunk, 0.62, 0.86, lisa, [0, 0.6, 0.6]);
  const thief = (p: Partial<Pose2>): Partial<Pose2> => ({ kit: 'thief', ...p });
  const mona = held(190, 266, lisa);
  const guard = { kit: 'captain' as const, coat: '#33406b' };
  return {
    lisa_grab: { show: ['hall', 'pic', 'gap'], cam: [[0, [0.5, 1.7, 3.2], [0, 1.9, -4]], [0.5, [0.2, 1.7, 2.3], [0, 1.7, -3]], [1, [-0.5, 1.7, 4.4], [-0.35, 1.5, -2]]],
      go: (_, k) => { pic.visible = k < 0.42; gap.visible = !pic.visible; },
      cast: (t, k) => [k < 0.42 ? { ...thief({ mood: 'strain', hands: [[-10, -96 + 5 * Math.sin(t * 22)], [66, -98 + 5 * Math.sin(t * 22)]] }), at: [-0.12, 0.05, -3.7] } : { ...thief(sneak(t)), hands: [[40, 0], [74, -4]], hold: mona, at: [mix(-0.1, -1.05, ramp(k, 0.42, 1)), 0, mix(-3.4, -1.6, ramp(k, 0.42, 1))], left: true, look: [Math.sin(t * 6), 0] },
        { ...guard, mood: 'bored', nod: 0.2 + 0.05 * Math.sin(t * 2), at: [0.95, 0, -2.9], left: true, say: k > 0.45 ? 'Zzz...' : undefined }] },
    lisa_case: { show: ['hall', 'pic'], cam: near(3.2, 1.7, 1.7, 0, 0.4), go: () => { pic.visible = true; },
      cast: (t) => [{ ...thief({ mood: 'smug', hands: [[-30, 74], [100, -66 + 16 * Math.sin(t * 13)]], hold: (c) => { c.save(); c.rotate(-0.6); c.fillStyle = '#0d0a14'; c.fillRect(-11, -92, 22, 94); c.fillStyle = '#c3cad6'; c.fillRect(-5, -86, 10, 60); c.fillStyle = '#e0483c'; c.fillRect(-8, -36, 16, 40); c.restore(); }, look: [0.6, -0.5] }), at: [-0.7, 0, -2.4], say: 'I built this!' }] },
    lisa_door: { show: ['stairs'], cam: near(5.2, 1.6, 1.4, 0, 0.5), go: (_, k) => { door.rotation.y = -1.5 * ramp(k, 0.66, 0.85); },
      cast: (t, k) => [{ ...thief(k < 0.42 ? { mood: 'strain', hands: [[40, -10], [96, -4 + 10 * Math.sin(t * 24)]], lean: 0.1 * Math.sin(t * 24) } : { mood: k > 0.75 ? 'happy' : 'shock', mouth: 0.4, hands: [[20, 20], [48, 14]], hold: mona, look: [0.8, 0] }), at: [-0.75, 0, 0] },
        { kit: 'worker', coat: '#3f7fc4', ...(k > 0.4 && k < 0.6 ? stroll(t) : {}), mood: 'happy', at: [mix(3, 0.75, ramp(k, 0.38, 0.58)), 0, 0.2], left: true, mouth: k > 0.55 ? talk(t) : 0, ...(k > 0.6 ? point(-10) : {}), say: k > 0.5 ? 'Let me help!' : undefined }] },
    lisa_gone: { show: ['hall', 'gap'], cam: [[0, [-0.1, 1.8, 4.6], [0, 1.9, -4]], [1, [0.2, 1.8, 3.8], [0, 1.9, -4]]],
      cast: (t, k) => [{ ...guard, mood: 'calm', at: [-0.75, 0, -2.2], look: [0.8, -0.5], mouth: k > 0.3 ? talk(t) : 0, say: k > 0.25 ? 'Photo day?' : undefined }, { ...guard, n: 1, mood: 'bored', at: [0.8, 0, -2.2], left: true, look: [0.7, -0.5], hands: k > 0.55 ? [[-80, 6], [90, 4]] : [[-30, 74], [40, 74]] }] },
    lisa_crowd: { show: ['hall', 'gap'], cam: [[0, [0, 2.6, 7], [0, 1.6, -4]], [0.55, [0, 2.9, 6], [0, 1.8, -4]], [1, [0, 3, 4.6], [0, 2, -4]]],
      crowd: (t) => ({ n: 34, at: (i, a, b) => [((i % 7) - 3 + (a - 0.5) * 0.5) * 0.78, 0, -2.2 + Math.floor(i / 7) * 0.95 + b * 0.3], pose: (i) => ({ kit: (['friend', 'thief', 'scholar', 'builder'] as const)[i % 4], coat: ['#3f7fc4', '#6a4a8a', '#3f9a57', '#8a4a3a'][(i >> 1) % 4], mood: i % 2 ? 'shock' : 'calm', look: [0.4, -0.6], hands: i % 3 ? [[-30, 74], [40, 74]] : [[-30, 74], [96, -92 + 8 * Math.sin(t * 6 + i)]] }) }) },
    lisa_police: { show: ['flat', 'trunk'], cam: near(5.4, 1.5, 1.05, 0, 0.5), go: (t, k) => { peek.visible = true; peek.position.y = 0.05 + 1.02 * ramp(k, 0.55, 0.7); lid.rotation.x = -0.9 * ramp(k, 0.5, 0.65) + 0.02 * Math.sin(t * 20); },
      cast: (t, k) => [{ ...guard, at: [-1, 0, 0.2], mood: 'angry', mouth: k < 0.5 ? talk(t) : 0, hands: [[-30, 74], [84, 10]], look: [0.8, 0], say: k < 0.45 ? 'Seen her?' : undefined }, { ...thief({ mood: k > 0.55 ? 'shock' : 'smug', mouth: k > 0.45 ? talk(t) : 0, hands: [[-80, 10], [92, 6]], look: [0.8, k > 0.55 ? 0.8 : 0] }), at: [1, 0, 0.2], left: true, say: k > 0.45 ? 'Who?' : undefined }] },
    lisa_sell: { show: ['flat'], cam: near(5.2, 1.6, 1.4, 0, 0.5),
      cast: (t, k) => [{ ...thief({ mood: 'happy', mouth: k < 0.5 ? talk(t) : 0, hands: [[30, 0], [66, -4]], hold: mona }), at: [-0.8, 0, 0], say: k < 0.5 ? 'One careful\nowner!' : undefined }, { kit: 'scholar', n: 0, coat: '#6a4a8a', mood: k < 0.35 ? 'calm' : 'shock', mouth: k > 0.35 ? 0.9 : 0, hands: k > 0.35 ? [[-80, -70], [92, -74]] : [[-30, 74], [40, 74]], at: [0.85, 0, 0], left: true, say: k > 0.55 ? 'POLICE!' : undefined }] },
    lisa_end: { show: ['hall', 'pic'], cam: [[0, [0, 2, -0.8], [0, 1.75, -4.4]], [1, [0, 3, 5.4], [0, 1.9, -4.4]]], go: () => { pic.visible = true; },
      crowd: (t) => ({ n: 40, at: (i, a, b) => [((i % 8) - 3.5 + (a - 0.5) * 0.4) * 0.74, 0, -2.5 + Math.floor(i / 8) * 0.95 + b * 0.3], pose: (i) => ({ kit: (['friend', 'thief', 'scholar', 'builder'] as const)[i % 4], coat: ['#3f7fc4', '#6a4a8a', '#3f9a57', '#8a4a3a'][(i >> 1) % 4], ...cheer(t, i) }) }) },
  } satisfies Record<string, Shot>;
});

// ============ The town that could not stop dancing ============
export const dancers = (): Act => tale(['#b9a78c', 'cobble'], (s) => {
  const t0 = s.part('town'); town(t0);
  const stage = s.part('stage');
  box(stage, 7, 0.7, 3.6, mat('#a9713f', 'plank'), [0, 0, -4.6]);
  for (let i = 0; i < 9; i++) paint(stage, 0.5, 0.5, (c) => { c.fillStyle = ['#e0483c', '#ffd23c', '#3f7fc4'][i % 3]; c.beginPath(); c.moveTo(0, 0); c.lineTo(400, 0); c.lineTo(200, 400); c.fill(); }, [-2.8 + i * 0.7, 3.6 - 0.35 * Math.sin((i / 8) * Math.PI), -3]);
  for (const x of [-3.1, 3.1]) pole(stage, 0.08, 4, mat('#6b4a2c', 'plank'), [x, 0, -3]);
  const church = s.part('church'); room(church, '#8f8aa0', ['#a49c94', 'marble'], '#d9b45a');
  for (const x of [-2.6, 2.6]) pillar(church, [x, 0, -3.4], 5, '#c9c2b8');
  paint(church, 2.2, 3.6, (c) => { const cs = ['#e0483c', '#ffd23c', '#3f7fc4', '#3f9a57', '#8a4ac0']; for (let y = 0; y < 12; y++) for (let x = 0; x < 6; x++) { c.fillStyle = cs[(x * 3 + y * 2) % 5]; c.fillRect(x * 67, y * 55, 62, 50); } }, [0, 3, -4.4]);
  const folk = ['lady', 'builder', 'friend', 'lady', 'builder', 'scholar', 'lady', 'friend'] as const;
  const coats = ['#c8452f', '#3f7fc4', '#3f9a57', '#c98a2c', '#8a4ac0', '#6d5640', '#2f9a9a', '#b5486a'];
  const her = (p: Partial<Pose2>) => ({ kit: 'lady' as const, ...p });
  const lute = (c: Ctx2) => { c.save(); c.rotate(-0.9); c.fillStyle = '#0d0a14'; c.fillRect(-9, -130, 18, 120); oval(c, '#c98a3c', 0, 10, 38, 48, 9); oval(c, '#3a2418', 0, 4, 12, 12); c.restore(); };
  const drumm = (c: Ctx2) => { oval(c, '#e0483c', -20, 34, 48, 40, 9); oval(c, '#f4ead2', -20, 18, 46, 18, 8); };
  const redshoe = (c: Ctx2, x: number) => { c.save(); c.translate(x, 0); oval(c, '#e0281c', 0, 0, 34, 18, 9); oval(c, '#e0281c', -18, -14, 16, 18, 8); c.restore(); };
  const mob = (n: number, t: number, z = -1.5, w = 0.95, dn = dance) => ({ n, at: (i: number, a: number, b: number): At => [((i % 9) - 4 + (a - 0.5) * 0.7) * w, 0, z - Math.floor(i / 9) * 1.15 - b * 0.5], pose: (i: number) => ({ kit: folk[i], coat: coats[i], ...dn(t, i), mood: (['strain', 'shock', 'happy', 'strain'] as const)[i % 4] }) });
  return {
    dance_start: { show: ['town'], cam: [[0, [0.5, 1.2, 4], [0, 1.1, 0]], [0.5, [-0.6, 1.6, 5.6], [0, 1.3, 0]], [1, [0.5, 1.8, 6.4], [0, 1.4, 0]]],
      cast: (t, k) => [{ ...her({ ...dance(t), mood: k > 0.45 ? 'shock' : 'happy', mouth: 0.6 }), at: [0, 0, 0.4], left: Math.sin(t * 3) < 0, say: k > 0.5 ? 'I can’t stop!' : undefined }, { kit: 'builder', mood: 'bored', at: [-1.5, 0, -2], look: [0.8, 0] }, { kit: 'scholar', n: 1, mood: 'calm', at: [1.6, 0, -2.2], left: true, look: [0.8, 0] }] },
    dance_days: { show: ['town'], night: true, cam: near(5.4, 1.5, 1.2, 0, 0.7), cast: (t) => [{ ...her({ ...dance(t), mood: 'strain' }), at: [0.5, 0, 0.4] }, { kit: 'friend', lie: true, mood: 'bored', at: [-0.55, 0, -0.9], say: 'Zzz...' }] },
    dance_join: { show: ['town'], cam: [[0, [0, 1.7, 6], [0, 1.3, 0]], [1, [0, 5.2, 9.5], [0, 0.8, -3]]], cast: (t) => [{ ...her({ ...dance(t), mood: 'strain' }), at: [0, 0, 1] }], crowd: (t, k) => mob(Math.floor(3 + 60 * ramp(k, 0.1, 0.9)), t, -0.3, 0.85) },
    dance_cure: { show: ['town'], cam: near(5.4, 1.6, 1.4, 0, 0.4), cast: (t, k) => [{ kit: 'scholar', n: 1, mood: k > 0.55 ? 'smug' : 'calm', mouth: talk(t), ...point(k > 0.55 ? -96 : -20), at: [-0.8, 0, 0.3], say: k > 0.5 ? 'More dancing!' : 'Hot blood.' }, { ...her({ ...dance(t, 2), mood: k > 0.6 ? 'shock' : 'strain' }), at: [0.85, 0, 0], left: true }] },
    dance_stage: { show: ['town', 'stage'], cam: [[0, [-1.4, 2.2, 1.6], [-0.9, 1.9, -4.5]], [0.5, [0.3, 2.6, 4], [0, 1.6, -4]], [1, [0.5, 3.2, 6.4], [0, 1.3, -3.5]]],
      cast: (t) => [{ kit: 'friend', ...dance(t * 0.6), mood: 'happy', hands: [[40, 10], [54, 34 + 12 * Math.sin(t * 16)]], hold: lute, at: [-1.6, 0.7, -4.2] }, { kit: 'builder', mood: 'happy', hands: [[70, -10 + 24 * Math.sin(t * 16)], [60, 30]], hold: drumm, at: [0, 0.7, -4.4] }, { kit: 'friend', n: 1, coat: '#8a4ac0', mood: 'happy', hands: [[40, 10], [54, 34 - 12 * Math.sin(t * 16)]], hold: lute, at: [1.6, 0.7, -4.2], left: true }], crowd: (t) => mob(18, t, -0.7, 0.8) },
    dance_worse: { show: ['town', 'stage'], cam: [[0, [-3, 6.5, 6], [0, 0.4, -3]], [1, [3, 4.4, 6.5], [0, 0.8, -3]]], crowd: (t) => mob(90, t * 1.25, 1.8, 0.85), cast: (t) => [{ kit: 'scholar', n: 1, ...panic(t), at: [0, 0.75, -4], say: 'Oops.' }] },
    dance_ban: { show: ['town', 'stage'], cam: near(6, 1.9, 1.4, 0, 0.6), cast: (t, k) => [{ kit: 'dandy', mood: 'angry', mouth: k < 0.6 ? 1 : 0, ...point(-90), at: [-0.7, 0, 0.9], say: k < 0.62 ? 'NO MUSIC!' : '...' }], crowd: (t) => mob(36, t, -0.9, 0.8) },
    dance_shoes: { show: ['church'], cam: [[0, [0, 1.3, 5], [0, 1.1, 0.4]], [0.45, [0.2, 1.6, 6.2], [0, 1.2, 0]], [1, [-0.2, 1.7, 6.6], [0, 1.3, 0]]],
      cast: (t, k) => [{ kit: 'scholar', coat: '#fff8ea', mood: 'calm', hands: [[40, 24], [70, 10]], hold: k < 0.5 ? (c) => { redshoe(c, -4); redshoe(c, 52); } : undefined, at: [-0.85, 0, 0.3] }, { ...her(k < 0.6 ? { ...dance(t * mix(1, 0.4, k)), mood: 'strain' } : { mood: 'happy', hands: [[20, 30], [40, 30]] }), at: [0.7, 0, 0.3], left: true }, ...(k > 0.5 ? [{ at: [0.7, 0.05, 0.45] as At, draw: (c: Ctx2) => { redshoe(c, -30); redshoe(c, 34); } }] : [])] },
    dance_end: { show: ['town'], cam: [[0, [0.3, 1.5, 5.4], [0, 1.3, 0]], [0.5, [0.1, 0.6, 2.3], [0.08, 0.28, 0.3]], [1, [-0.3, 1.5, 5.6], [0, 1.25, 0]]],
      cast: (t, k) => [{ kit: 'friend', scarf: true, ...(k > 0.62 ? { ...dance(t, 1), mood: 'shock' as const, mouth: 0.8 } : { mood: k > 0.35 ? ('shock' as const) : ('calm' as const), feet: [[-28, 0], [34, -Math.max(0, 26 * Math.sin(t * 13))]] as Pose2['feet'], look: [0.2, k > 0.3 ? 0.9 : 0] as [number, number] }), at: [0, 0, 0.3], say: k > 0.65 ? 'Oh no.' : undefined }] },
  } satisfies Record<string, Shot>;
});

// ============ The king who punished the sea ============
const lash = (t: number) => (c: Ctx2) => {
  c.beginPath(); c.moveTo(0, 0);
  const a = Math.sin(t * 9);
  c.bezierCurveTo(60, -90 * a - 30, 130, 60 * a, 210, 90 + 70 * a);
  c.lineWidth = 17; c.lineCap = 'round'; c.strokeStyle = '#0d0a14'; c.stroke(); c.lineWidth = 7; c.strokeStyle = '#8a5a34'; c.stroke();
};
export const xerxes = (): Act => tale(['#e3c48c', 'earth'], (s) => {
  const base = s.part('coast');
  const water = sea(base, '#2391d8', 0.22); water.m.position.z = -31;
  hills(base, '#8fae62', '#b7b06c', -58);
  const wild = { power: 0.12 };
  const bridge = s.part('bridge'); const boats: G3[] = [];
  const deck: G3[] = [];
  for (let i = 0; i < 22; i++) {
    const g = new G3(); const z = -2.2 - i * 1.5;
    box(g, 3.4, 0.42, 0.95, mat(i % 2 ? '#8a4f2c' : '#a5612f', 'plank'), [0, 0, 0]);
    for (const x of [-1.85, 1.85]) { const e = box(g, 1, 0.34, 0.8, mat('#6d3c22', 'plank'), [x, 0.12, 0]); e.rotation.z = x > 0 ? 0.65 : -0.65; }
    g.position.set(0, 0, z); bridge.add(g); boats.push(g);
    const d = new G3(); box(d, 1.9, 0.14, 1.5, mat('#d9b27a', 'plank'), [0, 0, 0]); d.position.set(0, 0.55, z); bridge.add(d); deck.push(d);
  }
  const tent = s.part('throne');
  box(tent, 1.6, 0.5, 1.4, mat('#c8452f', 'plaster'), [0, 0, -0.5]); box(tent, 1.2, 2.5, 0.2, mat('#e2b13c', 'plank', 0.4, 0.4), [0, 0.5, -1]);
  const splash = Array.from({ length: 14 }, () => put(base, new SphereGeometry(0.055, 10, 8), mat('#bfe6fb'), [0, 0, 0], false));
  const go = (rough: number, broken = 0, hits = false, tint = '#2391d8') => (t: number) => {
    wild.power = rough; water.wave(t, rough); (water.m.material as unknown as { color: { set(c: string): void } }).color.set(tint);
    boats.forEach((g, i) => { const w = water.at(0, g.position.z, t, rough); g.position.y = w - 0.1 - 0; g.position.x = broken * Math.sin(i * 2.4) * 2.6; g.rotation.set(broken * Math.sin(t * 2 + i), broken * i, broken * 0.5 * Math.sin(t * 2.4 + i * 1.3)); });
    deck.forEach((g, i) => { g.position.y = 0.55 + water.at(0, g.position.z, t, rough) * 0.6 + broken * Math.sin(t * 2 + i) * 0.5; g.position.x = broken * Math.cos(i * 1.9) * 3; g.rotation.set(broken * i, broken * i * 2, broken * Math.sin(t + i)); });
    splash.forEach((p, i) => { const q = (t * 2.2 + i * 0.29) % 1; p.visible = hits; p.position.set(((i % 5) - 2) * 0.7 + (q - 0.5) * 0.6, 0.25 + 3 * q * (1 - q), -1.6); });
  };
  const K = (p: Partial<Pose2>) => ({ kit: 'king' as const, ...p });
  const troops = (i: number) => ({ kit: 'guard' as const, coat: ['#3f7fc4', '#c98a2c', '#8a4ac0', '#3f9a57'][i % 4] });
  return {
    xerxes_whip: { show: ['coast'], cam: [[0, [0.3, 1.7, 5.6], [0, 1.6, -1]], [0.5, [-0.3, 1.8, 6.6], [0, 1.75, -1]], [1, [0.3, 1.9, 7], [0, 1.75, -1]]], go: go(0.2, 0, true),
      cast: (t) => [{ ...K({ mood: 'angry', mouth: talk(t), ...point(-6) }), at: [-0.85, 0, 0.5], size: 1.1, say: 'BAD SEA!' }, { ...troops(0), mood: 'strain', lean: 0.2 * Math.sin(t * 9), hands: [[-20, 40], [80, -60 + 70 * Math.sin(t * 9)]], hold: lash(t), at: [0.55, 0, -0.5] }] },
    xerxes_army: { show: ['coast'], cam: [[0, [-1, 3.8, 8], [0, 1, -1]], [1, [1.2, 5.6, 9], [0, 0.6, -3.4]]], go: go(0.12), cast: (t) => [{ ...K({ mood: 'smug', ...point(-20) }), at: [0, 0, -0.5], say: 'Greece! Mine!', mouth: talk(t) }], crowd: () => ({ n: 80, at: (i, a, b) => [((i % 10) - 4.5) * 0.85 + (i % 10 < 5 ? -0.7 : 0.7) + a * 0.2, 0, 4 - Math.floor(i / 10) * 0.85 + b * 0.1], pose: (i) => ({ ...troops(i), mood: 'calm' }), left: () => false }) },
    xerxes_bridge: { show: ['coast', 'bridge'], cam: [[0, [2.6, 1.7, 3], [0, 0.6, -4]], [1, [3.4, 4, 5], [0, 0.4, -9]]], go: (t) => { go(0.1)(t); }, cast: (t) => [{ kit: 'builder', ...cheer(t), at: [-0.4, 0.68, -3.4] }, { kit: 'builder', n: 1, mood: 'strain', lean: 0.2, hands: [[40, 20], [80, 10 + 40 * Math.sin(t * 12)]], at: [0.6, 0.68, -5] }] },
    xerxes_storm: { show: ['coast', 'bridge'], night: true, cam: (t) => [[0, [0.12 * Math.sin(t * 31), 1.9, 4.4], [0, 0.8, -6]], [1, [0.3, 2.6, 5.4], [0, 0.5, -7]]], go: (t) => go(0.75, ramp(t, 0.4, 1.5), true, '#1d5f9e')(t), cast: (t) => [{ kit: 'builder', ...panic(t), at: [-0.4, 0, 0.8], say: 'Uh-oh.' }] },
    xerxes_lash: { show: ['coast'], cam: [[0, [-3.4, 1.5, 2.2], [0, 0.9, -1]], [1, [2.8, 2.1, 4.6], [0, 0.9, -1]]], go: go(0.2, 0, true), cast: (t) => [-1.7, -0.55, 0.6, 1.75].map((x, i) => ({ ...troops(i), n: i, mood: (['strain', 'angry', 'bored', 'strain'] as const)[i], lean: 0.2 * Math.sin(t * 9 + i), hands: [[-20, 40], [80, -60 + 70 * Math.sin(t * 9 + i)]] as Pose2['hands'], hold: lash(t + i / 9), at: [x, 0, -0.7] as At })) },
    xerxes_chains: { show: ['coast'], cam: near(5.8, 1.8, 1.75, 0, 0.5), go: go(0.16),
      cast: (t, k) => [{ ...K({ mood: 'smug', mouth: talk(t), ...point(-30) }), at: [-0.9, 0, 0.3], say: 'You’re under\narrest!' }, { ...troops(1), mood: 'bored', hands: [[-30, 74], k < 0.4 ? [70, -90] : [110, 10]], at: [0.6, 0, -0.2] }, { at: [mix(0.9, 1.1, k), 1.2 + 3 * clamp(k * 1.4) * (1 - clamp(k * 1.4)) - 1.3 * clamp(k * 1.4), mix(0, -3, clamp(k * 1.4))], draw: (c) => { c.lineWidth = 17; for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(-110 + i * 44, -60 + 12 * Math.sin(t * 8 + i), 27, 17, 0, 0, TAU); c.lineWidth = 20; c.strokeStyle = '#0d0a14'; c.stroke(); c.lineWidth = 9; c.strokeStyle = '#c3cad6'; c.stroke(); } } }] },
    xerxes_ships: { show: ['coast', 'bridge'], cam: [[0, [-2, 2, 2], [0, 0.8, -5]], [1, [-3.6, 6.5, 6], [0, 0, -13]]], go: (t) => go(0.1)(t), cast: (t) => [{ kit: 'builder', mood: 'strain', hands: [[60, 10], [90, 10 + 16 * Math.sin(t * 12)]], lean: 0.2, at: [-0.5, 0.68, -3.4], say: 'Tighter!' }] },
    xerxes_cross: { show: ['coast', 'bridge'], cam: [[0, [0.9, 2, 3.4], [0, 1, -5]], [1, [2.6, 3.8, 3.6], [0, 0.8, -7]]], go: (t) => go(0.1)(t), cast: (t) => [{ ...K({ ...stroll(t), mood: 'smug' }), at: [0, 0.68, mix(-4.4, -2.8, clamp(t / 5))] }], crowd: (t) => ({ n: 60, at: (i, a) => [(i % 3 - 1) * 0.6 + a * 0.1, 0.62, -6 - Math.floor(i / 3) * 1.25 + (t * 0.6) % 1.25], pose: (i) => ({ ...troops(i), ...stroll(t, i), mood: 'calm' }), left: () => false }) },
    xerxes_end: { show: ['coast', 'bridge'], cam: near(5.8, 1.9, 1.6, 0, 0.5), go: (t) => go(0.16, 1)(t), cast: (t, k) => [{ ...K({ mood: k < 0.4 ? 'shock' : 'angry', mouth: k < 0.4 ? 0.8 : 0, hands: k < 0.4 ? [[-90, -60], [100, -64]] : [[-30, 74], [40, 74]], nod: k > 0.4 ? 0.12 : 0 }), at: [0, 0, 0.4], size: 1.1, say: k > 0.45 ? 'Not again.' : undefined }] },
  } satisfies Record<string, Shot>;
});

// ============ The ship that sailed for twenty minutes ============
export const vasas = (): Act => tale(['#b59a76', 'plank'], (s) => {
  const port = s.part('port');
  const water = sea(port, '#2b7fae', 0.2); water.m.position.z = -31.5;
  hills(port, '#5f8a58', '#7da06a', -60);
  for (let i = 0; i < 9; i++) { const x = -20 + i * 5; box(port, 3.6, 3 + (i % 3), 2, mat(['#c8553f', '#e6b45a', '#f0dcb4', '#8a9ab0'][i % 4], 'plaster'), [x, -0.4, -38]); }
  const ship = new G3(); s.part('ship').add(ship);
  const wood = mat('#9a5a2c', 'plank'); const gold = mat('#e8b93a', undefined, 0.35, 0.5); const red = mat('#c8452f', 'plank');
  box(ship, 7.6, 1.5, 2, wood, [0, -0.7, 0]); box(ship, 7.8, 0.2, 2.1, gold, [0, 0.8, 0]); box(ship, 7.7, 0.7, 1.96, red, [0, 1, 0]); box(ship, 7.8, 0.12, 2.06, gold, [0, 1.7, 0]);
  box(ship, 2.2, 1.9, 1.9, red, [-2.9, 1.7, 0]); box(ship, 2.4, 0.16, 2.06, gold, [-2.9, 3.6, 0]); box(ship, 1.2, 0.8, 1.8, red, [3.2, 1.7, 0]);
  const spar = pole(ship, 0.09, 3, gold, [4.4, 1.2, 0]); spar.rotation.z = -1.1;
  for (let i = 0; i < 9; i++) for (const y of [0.1, 1.05]) { box(ship, 0.42, 0.42, 0.06, mat('#2a1a14'), [-3.2 + i * 0.8, y, 1.03]); const g = pole(ship, 0.1, 0.6, mat('#d9a53a', undefined, 0.35, 0.6), [-3.2 + i * 0.8, y + 0.21, 1.2]); g.rotation.x = Math.PI / 2; g.position.y = y + 0.21; }
  for (const [x, h] of [[-2.2, 5.4], [0.3, 6.6], [2.6, 5.4]]) { pole(ship, 0.1, h, mat('#6d4526', 'plank'), [x, 1.7, 0]); for (const [y, w] of [[2.6, 1.9], [4.6, 1.4]]) { const sail = box(ship, w, 1.5, 0.08, mat('#fff4dc', 'plaster'), [x, y + h * 0.08, 0.2]); sail.rotation.y = 0.15; } paint(ship, 0.9, 0.5, (c) => { c.fillStyle = '#2f6fc0'; c.fillRect(0, 0, 400, 222); c.fillStyle = '#ffd23c'; c.fillRect(110, 0, 50, 222); c.fillRect(0, 86, 400, 50); }, [x + 0.5, h + 1.9, 0]); }
  const deck = s.part('deck'); const tilt = new G3(); deck.add(tilt);
  box(tilt, 9, 0.2, 3.4, mat('#c48a52', 'plank'), [0, -0.2, 0]); for (const z of [-1.7]) { box(tilt, 9, 0.12, 0.16, gold, [0, 1, z]); for (let i = 0; i < 14; i++) box(tilt, 0.12, 1, 0.12, red, [-4.2 + i * 0.65, 0, z]); } pole(tilt, 0.24, 7, mat('#6d4526', 'plank'), [0, 0, -1.2]);
  const hall = s.part('hall'); room(hall, '#33405c', ['#5a5f6c', 'marble'], '#8a93a8');
  const court = s.part('court'); room(court, '#4a6a9a', ['#d9c8a8', 'marble']); paint(court, 2, 2.6, (c) => { c.fillStyle = '#2f6fc0'; c.fillRect(0, 0, 400, 520); c.fillStyle = '#ffd23c'; for (const [x, y] of [[120, 140], [280, 140], [200, 320]]) { c.beginPath(); c.moveTo(x - 50, y + 40); c.lineTo(x - 56, y - 40); c.lineTo(x - 22, y); c.lineTo(x, y - 54); c.lineTo(x + 22, y); c.lineTo(x + 56, y - 40); c.lineTo(x + 50, y + 40); c.fill(); } }, [0, 3, -4.4]);
  const put2 = (x: number, y: number, z: number, roll: number, size = 1) => { ship.position.set(x, y + (size === 1 ? 0.55 : 0), z); ship.rotation.set(roll, 0, 0.02); ship.scale.setScalar(size); };
  const sail = (from: number, to: number, down = 0) => (t: number, k: number) => { water.wave(t, 0.12); put2(mix(from, to, k), 0.1 + 0.06 * Math.sin(t * 2) - down * 5.6 * ramp(k, 0.4, 1), -11, 0.05 * Math.sin(t * 1.6) + down * 0.75 * ramp(k, 0.12, 0.6)); };
  const cap = (n: number, p: Partial<Pose2>) => ({ kit: 'cavalier' as const, n, ...p });
  const quay = (t: number, happy: boolean) => ({ n: 26, at: (i: number, a: number, b: number): At => [((i % 9) - 4 + (a - 0.5) * 0.4) * 0.8, 0, 0.6 + Math.floor(i / 9) * 0.9 + b * 0.2], pose: (i: number) => ({ kit: (['lady', 'builder', 'cavalier', 'friend'] as const)[i % 4], coat: ['#c8452f', '#3f7fc4', '#8a4ac0', '#3f9a57'][(i >> 1) % 4], ...(happy ? cheer(t, i) : panic(t + i)) }) });
  return {
    vasa_sink: { show: ['port', 'ship'], cam: [[0, [0.3, 3.4, 5.6], [0, 1.9, -11]], [1, [-0.3, 3.9, 7], [0, 1.4, -11]]], go: (t, k) => { water.wave(t, 0.16); put2(0, 0.1 - 5 * ramp(k, 0.2, 1), -11, 0.28 + 0.5 * ramp(k, 0, 0.7)); }, crowd: (t) => quay(t, false) },
    vasa_king: { show: ['court'], cam: near(5.2, 1.7, 1.4, 0, 0.4), cast: (t, k) => [cap(2, { mood: 'angry', mouth: talk(t), ...point(k > 0.5 ? -80 : -20) }), cap(1, { mood: 'shock', hands: [[30, 10], [60, 6]] })].map((p, i) => ({ ...p, coat: i ? undefined : '#7a2f3a', at: [i ? 0.85 : -0.8, 0, 0] as At, left: !!i, size: i ? 0.98 : 1.1, say: i ? undefined : k > 0.5 ? 'And hurry up!' : 'BIGGER!' })) },
    vasa_guns: { show: ['port', 'ship'], cam: [[0, [-3, 1.2, -5.2], [-2.4, 0.8, -11]], [1, [2.6, 1.8, -3.8], [1.4, 1, -11]]], go: (t) => { water.wave(t, 0.1); put2(0, 0.1, -11, 0.02 * Math.sin(t * 2)); } },
    vasa_test: { show: ['port', 'deck'], cam: near(7.4, 2.3, 1.2, 0, 0.2), go: (t) => { water.wave(t, 0.2); deck.position.set(0, 0.45, -1.4); tilt.rotation.z = -0.2 * Math.sin(t * 2.3 - 0.7); },
      crowd: (t) => { const x = 1.5 * Math.sin(t * 2.3); const right = Math.cos(t * 2.3) > 0; return { n: 30, size: 0.92, at: (i, a, b) => { const px = x + ((i % 6) - 2.5) * 0.45 + (a - 0.5) * 0.2; return [px, 0.45 - 0.2 * Math.sin(t * 2.3 - 0.7) * px, -2.6 + Math.floor(i / 6) * 0.5 + b * 0.1]; }, pose: (i) => ({ kit: 'builder', coat: ['#3f7fc4', '#a8683a', '#3f9a57', '#c8452f'][i % 4], ...stroll(t, i, 2.4), lean: 0.24, mood: (['strain', 'happy', 'shock'] as const)[i % 3] }), left: () => !right }; },
      cast: (t, k) => k > 0.6 ? [cap(1, { ...panic(t) })].map((p) => ({ ...p, at: [0, 0.2, 1.3] as At, say: 'STOP! STOP!' })) : [] },
    vasa_tell: { show: ['court'], cam: near(5.4, 1.6, 1.4, 0, 0.5), cast: (t, k) => [-1, 0, 1].map((x, i) => ({ ...cap(i ? 1 : 0, { coat: ['#2f5d8a', '#6a4a8a', '#3f7a4a'][i], mood: 'bored', look: [Math.sin(t * 2 + i), -0.7], hands: [[-20, 70], [30, 70]], nod: 0.05 * Math.sin(t * 3 + i) }), at: [x * 0.95, 0, i === 1 ? 0.5 : 0] as At, say: k > 0.35 && i === 1 ? 'You tell him.' : undefined })) },
    vasa_sail: { show: ['port', 'ship'], cam: [[0, [-0.4, 3.4, 6], [-0.5, 1.8, -10]], [1, [0.4, 3.7, 6.8], [0.4, 2, -11]]], go: sail(-3, 1.4), crowd: (t) => quay(t, true) },
    vasa_down: { show: ['port', 'ship'], cam: [[0, [1.5, 1.4, -0.6], [0, 1.8, -11]], [1, [-1.4, 2.4, 1.4], [0, 0.8, -11]]], go: sail(-0.6, 0.6, 1) },
    vasa_blame: { show: ['court'], cam: near(5.6, 1.7, 1.4, 0, 0.5), cast: (t) => [-1, 0, 1].map((x, i) => ({ ...cap(i ? 1 : 0, { coat: ['#2f5d8a', '#6a4a8a', '#3f7a4a'][i], mood: 'angry', mouth: talk(t + i), hands: [[-124, -20 + 8 * Math.sin(t * 9 + i)], [126, -24 - 8 * Math.sin(t * 9 + i)]] }), at: [x * 0.98, 0, i === 1 ? 0.4 : 0] as At, left: i === 2, say: i === 1 ? 'HIM!' : undefined })) },
    vasa_end: { show: ['hall', 'ship'], cam: [[0, [-1, 2.2, 6], [0, 1.7, -3]], [1, [1.2, 2.4, 7], [0, 1.9, -3]]], go: () => put2(0, 0.7, -2.9, 0, 0.55), crowd: (t) => ({ n: 21, at: (i, a, b) => [((i % 7) - 3 + (a - 0.5) * 0.4) * 0.75, 0, -0.4 + Math.floor(i / 7) * 0.9 + b * 0.2], pose: (i) => ({ kit: (['worker', 'friend', 'scholar', 'thief'] as const)[i % 4], coat: ['#e0483c', '#3f7fc4', '#ffd23c', '#3f9a57'][(i >> 1) % 4], ...(i % 2 ? cheer(t, i) : { mood: 'happy' as const, hands: [[30, -60], [60, -64]] as Pose2['hands'] }) }) }) },
  } satisfies Record<string, Shot>;
});

// ============ The year that would not end ============
export const years = (): Act => tale(['#d9c7a4', 'cobble'], (s) => {
  const rome = s.part('rome');
  for (const x of [-4.4, 4.4]) for (let i = 0; i < 5; i++) pillar(rome, [x, 0, 1 - i * 2.6], 4.6);
  box(rome, 11, 0.9, 5, mat('#efe4cf', 'marble'), [0, 0, -15]); for (let i = 0; i < 6; i++) pillar(rome, [-4 + i * 1.6, 0.9, -13.4], 4); box(rome, 10.4, 1, 5, mat('#f4ecdc', 'plaster'), [0, 5.4, -15]);
  for (const [x, z] of [[-7, -8], [7, -6], [-8, -14], [8, -14]]) cypress(rome, [x, 0, z], 5.4);
  hills(rome, '#8fb06a', '#a8b870', -50);
  const board = new G3(); s.part('board').add(board);
  box(board, 2.5, 3, 0.14, mat('#8a5a34', 'plank'), [0, 0.7, 0]); for (const x of [-1, 1]) box(board, 0.16, 1, 0.14, mat('#6b4428', 'plank'), [x, 0, 0]);
  const pages = [['DEC', '31'], ['EXTRA', 'MONTH 1'], ['EXTRA', 'MONTH 2'], ['EXTRA', 'MONTH 3'], ['JAN', '1'], ['JULY', '']].map(([a, b], i) => paint(board, 2.2, 2.6, (c) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 400, 473); c.fillStyle = i === 4 ? '#3f9a57' : '#d8343c'; c.fillRect(0, 0, 400, 150); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '900 92px Arial'; c.fillText(a, 200, 110); c.fillStyle = '#0d0a14'; c.font = `900 ${b.length > 3 ? 78 : 210}px Arial`; c.fillText(b, 200, b.length > 3 ? 340 : 380); if (i === 5) { oval(c, '#ffd23c', 200, 310, 90, 90); c.strokeStyle = '#ffb000'; c.lineWidth = 16; for (let r = 0; r < 10; r++) { c.beginPath(); c.moveTo(200 + 105 * Math.cos(r * 0.628), 310 + 105 * Math.sin(r * 0.628)); c.lineTo(200 + 140 * Math.cos(r * 0.628), 310 + 140 * Math.sin(r * 0.628)); c.stroke(); } } }, [0, 2.2, 0.09]));
  const page = (n: number, x = 0, z = -1.6, size = 0.74) => { board.position.set(x, 0, z); board.scale.setScalar(size); pages.forEach((p, i) => (p.visible = i === n)); };
  const party = bits(s.part('party'), 70, ['#ffd23c', '#e0483c', '#3f9ae0', '#3fae6a', '#f08ac0'], 0.13);
  const snow = bits(s.part('snow'), 80, ['#ffffff'], 0.09);
  const folk = (t: number, p: (t: number, i: number) => Partial<Pose2>, n = 40) => ({ n, at: (i: number, a: number, b: number): At => [((i % 8) - 3.5 + (a - 0.5) * 0.4) * 0.85, 0, -1.4 - Math.floor(i / 8) * 1 - b * 0.3], pose: (i: number) => ({ kit: 'roman' as const, ...p(t, i) }) });
  const C = (p: Partial<Pose2>) => ({ kit: 'caesar' as const, ...p });
  const tired = (t: number, i: number): Partial<Pose2> => ({ mood: 'bored', nod: 0.16 + 0.05 * Math.sin(t * 2 + i), lean: 0.12, hands: [[-10, 84], [34, 84]] });
  return {
    year_not: { show: ['rome', 'party', 'board'], cam: [[0, [0.3, 2, 5.4], [0, 1.6, -1]], [0.45, [0, 1.9, 6], [0, 1.5, -1]], [1, [0, 1.6, 4.6], [0, 1.5, 0]]], go: (t, k) => { page(0, 0, -1.2); fall(party, t, k < 0.55); },
      crowd: (t) => { const k = t / 4; return { ...folk(t, (q, i) => (k < 0.55 ? cheer(q, i) : { mood: 'shock', mouth: 0.6, hands: [[-60, -90], [72, -92]] }), 40), at: (i, a, b) => [(i % 2 ? 1 : -1) * (1.2 + (i % 8) * 0.24 + a * 0.2), 0, -0.4 - Math.floor(i / 8) - b * 0.3] }; },
      cast: (t, k) => k > 0.5 ? [{ ...C({ mood: 'angry', mouth: talk(t), hands: [[-30, 74], [96, -70]] }), at: [mix(-2, -0.35, ramp(k, 0.5, 0.6)), 0, 0.7], say: 'NOT YET.' }] : [] },
    year_broken: { show: ['rome', 'snow'], cam: near(5.8, 1.7, 1.4, 0, 0.5), go: (t) => fall(snow, t), cast: (t) => [{ kit: 'roman', n: 1, mood: 'shock', hands: [[-60 + 5 * Math.sin(t * 30), 20], [70 + 5 * Math.sin(t * 30), 20]], at: [-0.75, 0, 0.2], say: 'Harvest party?' }, { kit: 'roman', n: 2, mood: 'bored', hands: [[20, 20], [52, 10]], hold: (c) => { c.beginPath(); c.moveTo(-60, 0); c.quadraticCurveTo(0, 90, 60, 0); c.closePath(); c.fillStyle = '#b5713a'; c.fill(); c.lineWidth = 10; c.strokeStyle = '#0d0a14'; c.stroke(); }, at: [0.8, 0, 0], left: true }] },
    year_priests: { show: ['rome', 'board'], cam: near(5.6, 1.8, 1.6, 0, 0.4), go: () => page(1, 0, -1.6, 0.9), cast: (t, k) => [{ kit: 'thinker', n: 1, coat: '#7a2f8f', mood: 'smug', mouth: talk(t), ...point(-40), at: [-1, 0, 0], say: k < 0.5 ? 'Friend? Longer year!' : 'Enemy? Shorter!' }, { kit: 'roman', n: 3, mood: k < 0.5 ? 'happy' : 'shock', mouth: 0.5, at: [1, 0, 0], left: true, hands: k < 0.5 ? [[-70, -90], [80, -92]] : [[-90, 0], [96, 0]] }] },
    year_idea: { show: ['rome'], cam: near(4.6, 1.6, 1.45, 0, 0.3), cast: (t, k) => [{ ...C({ mood: k > 0.4 ? 'smug' : 'calm', mouth: k > 0.4 ? talk(t) : 0, hands: [[-30, 74], k > 0.4 ? [84, -86] : [44, -50]] }), at: [0, 0, 0.3], say: k > 0.4 ? 'We just don’t stop.' : undefined }] },
    year_months: { show: ['rome', 'board'], cam: near(5.4, 1.9, 1.9, 0, 0.4), go: (_, k) => { page(k < 0.3 ? 1 : k < 0.62 ? 2 : 3, 0.5, -0.8); pages.forEach((p) => p.scale.setScalar(1 + 0.12 * Math.max(0, 1 - ((k % 0.32) / 0.08)))); }, cast: (t) => [{ ...C({ mood: 'smug', hands: [[-30, 74], [110, -82 + 14 * Math.sin(t * 10)]] }), at: [-0.95, 0, 0.2] }] },
    year_long: { show: ['rome'], night: true, cam: [[0, [-0.8, 1.8, 5.8], [0, 1.2, -1]], [1, [0.7, 2.4, 6.4], [0, 1.1, -1.4]]], crowd: (t) => folk(t, tired, 48), cast: (t) => [{ kit: 'roman', n: 3, ...tired(t, 0), at: [-0.75, 0, 0.3], say: 'Is it over?' }, { kit: 'roman', lie: true, mood: 'bored', at: [0.7, 0, 0.5] }] },
    year_new: { show: ['rome', 'board', 'party'], cam: [[0, [0, 1.9, 3.4], [0, 2, -1.2]], [1, [0.4, 2.5, 6.6], [0, 1.8, -1.2]]], go: (t) => { page(4, 0, -0.6); fall(party, t); }, crowd: (t) => ({ ...folk(t, cheer, 40), at: (i, a, b) => [(i % 2 ? 1 : -1) * (1.25 + (i % 8) * 0.24 + a * 0.2), 0, 0 - Math.floor(i / 8) * 1 - b * 0.3] }) },
    year_july: { show: ['rome', 'board'], cam: near(5.4, 1.8, 1.8, 0, 0.4), go: () => page(5, 0.5, -0.8), cast: (t) => [{ ...C({ mood: 'smug', mouth: talk(t), hands: [[-30, 74], [40, 20]] }), at: [-0.95, 0, 0.2], say: 'Julius. July.' }] },
    year_end: { show: ['rome', 'party', 'board'], cam: [[0, [-0.2, 1.9, 6.2], [0, 1.5, -1]], [1, [0.1, 1.9, 5.8], [0, 1.6, -1]]], go: (t) => { page(0, 0, -1.2); fall(party, t); }, crowd: (t) => ({ ...folk(t, cheer, 40), at: (i, a, b) => [(i % 2 ? 1 : -1) * (1.2 + (i % 8) * 0.24 + a * 0.2), 0, -0.4 - Math.floor(i / 8) - b * 0.3] }), cast: (t, k) => [{ ...C({ mood: 'smug', look: [0.9, 0], hands: [[-30, 74], [40, 74]] }), at: [mix(-2.6, -0.75, ramp(k, 0.35, 0.6)), 0, 0.7], ...(k > 0.35 && k < 0.6 ? { feet: walk((t * 1.4) % 1) } : {}) }] },
  } satisfies Record<string, Shot>;
});
