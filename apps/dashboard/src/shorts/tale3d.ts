import { BufferAttribute, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, type Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, Shape, SphereGeometry, Vector3, Group as G3 } from 'three';
import type { SfAct } from '@sbos/types';
import { backdrop, Card, glide, lying, TAU, turnTo, world, type Act, type Key } from './film3d';
import { person, walk, type Ctx2, type Kit, type Pose2 } from './people';
import { box, canvas, ground, mat, pole, put, random, worldUv, type At } from './stage3d';

/**
 * One engine for short stories: a place, a few people who really do something, a crowd, day or night and speech
 * bubbles. A story only says who stands where at which moment; everything follows from the time alone.
 */
export interface Who extends Partial<Pose2> { at: At; /** Something else than a person, such as an animal. */ draw?: (c: Ctx2, t: number) => void; left?: boolean; size?: number; lie?: boolean; say?: string; /** How high the words start, for a crown or an animal. */ tall?: number; /** And how far beside the feet, for an animal with its head in front. */ ahead?: number; tilt?: number }
export interface Crowd { n: number; at: (i: number, a: number, b: number) => At | null; pose: (i: number, t: number) => Partial<Pose2> & { kit: Kit }; left?: (i: number) => boolean; size?: number }
export interface Shot { cam: Key[] | ((t: number, k: number) => Key[]); show?: string[]; /** Or for a part of the shot. */ night?: boolean | ((k: number) => boolean); cast?: (t: number, k: number) => Who[]; crowd?: (t: number, k: number) => Crowd; go?: (t: number, k: number) => void; fov?: number;
  /** The camera swings in from the shot before, out to the next one, or both. */
  whip?: 'in' | 'out' | 'both';
  /** Something lands: when, where, how big. Gives a comic star, dust and a jolt of the camera. */
  hits?: [number, At, number][] }
export type Stage = ReturnType<typeof makeStage>;
const INK = '#0d0a14';
const WHIP = 0.2;
const TALL: Partial<Record<Kit, number>> = { king: 2.24, guard: 2.16, caesar: 1.98, cavalier: 2, soldier: 2.05, captain: 2.05, napoleon: 2.1, worker: 2, skipper: 2.12, sailor: 2.1, pilot: 1.98, persian: 2.08, gent: 2.3, you: 2, mailman: 2.08 };

/** Low and from the side, so everything throws a long shadow across the picture. */
const LOW: At = [-12, 9, 5];
const SUN = '#ffe2b0';
/** Throws a shadow, is never seen. */
const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function makeStage(floor: [string, Parameters<typeof mat>[1]]) {
  const w = world({ sun: SUN, power: 5.4, from: LOW, sky: '#cbdaf2', floor: '#c4946a', fill: 1.65, fog: ['#dfeefa', 40, 125] });
  const sky = backdrop(w.scene);
  const land = ground(w.scene, mat(floor[0], floor[1], 1));
  land.scale.set(3, 1, 3);
  const groups = new Map<string, Group>();
  /** A part of the set that is only there when a shot asks for it. */
  const part = (name: string) => {
    if (!groups.has(name)) { const g = new G3(); w.scene.add(g); groups.set(name, g); }
    return groups.get(name)!;
  };
  // A tree outside the picture that breaks up the empty ground in front.
  const leaves = new G3();
  for (let i = 0; i < 34; i++) put(leaves, new SphereGeometry(0.14 + (i % 4) * 0.09, 10, 8), unseen, [((i * 0.618) % 1) * 8 - 4, 0.5 * Math.sin(i * 2.3), ((i * 0.37) % 1) * 2.6]);
  leaves.position.set(LOW[0] * 0.75, LOW[1] * 0.75, LOW[2] * 0.75 + 2.9);
  w.scene.add(leaves);
  return { ...w, sky, land, groups, part, leaves };
}

export function tale(floor: [string, Parameters<typeof mat>[1]], build: (s: Stage) => Record<string, Shot>): Act {
  const s = makeStage(floor);
  const shots = build(s);
  const lamp = new PointLight('#ffb45c', 0, 16, 1.6);
  lamp.position.set(0.4, 2.8, 2.4);
  s.scene.add(lamp);
  const cards = Array.from({ length: 5 }, () => new Card(s.scene, [-330, -640, 760, 720], 1.5));
  const looks = Array.from({ length: 8 }, () => new Card(new G3(), [-230, -540, 480, 580], 0.8));
  const rnd = random(77);
  const people = Array.from({ length: 90 }, (_, i) => ({ m: looks[i % 8].copy(s.scene), a: rnd(), b: rnd(), s: 0.92 + rnd() * 0.16 }));
  let say: { text: string; x: number; y: number; pop: number }[] = [];
  const since = new Map<string, number>();
  let now = { act: '', dur: 4 };
  let time = 0;
  const puff = new MeshBasicMaterial({ color: '#f3e2c0' });
  const dust = Array.from({ length: 18 }, () => put(s.scene, new SphereGeometry(0.3, 12, 9), puff, [0, 0, 0], false));
  const fog = { day: new Color('#dfeefa'), dark: new Color('#1b2350') };
  return {
    scene: s.scene, cam: s.cam,
    look(t) {
      const q = shots[now.act];
      glide(s.cam, typeof q.cam === 'function' ? q.cam(t, t / now.dur) : q.cam, t / now.dur, q.fov);
      // Always to the right, so the end of one shot and the start of the next feel like one move.
      if (q.whip && q.whip !== 'out') s.cam.rotateY(0.8 * Math.max(0, 1 - t / WHIP) ** 2);
      if (q.whip && q.whip !== 'in') s.cam.rotateY(-0.8 * Math.max(0, 1 - (now.dur - t) / WHIP) ** 2);
      for (const [at, , size] of q.hits ?? []) if (t > at) s.cam.position.y += 0.13 * size * Math.exp(-(t - at) * 8) * Math.cos((t - at) * 30);
      s.cam.updateMatrixWorld();
    },
    pose(act: SfAct, t: number, dur: number) {
      now = { act, dur };
      time = t;
      const q = shots[act];
      const k = t / dur;
      const dark = typeof q.night === 'function' ? q.night(k) : q.night;
      this.look(t);
      s.groups.forEach((g, name) => (g.visible = !!q.show?.includes(name)));
      s.sky.position.set(s.cam.position.x, s.sky.position.y, 0);
      s.sun.color.set(dark ? '#8ea6ff' : SUN);
      s.leaves.visible = !dark && ![...s.groups.values()].some((g) => g.visible && g.userData.room);
      s.leaves.rotation.z = 0.03 * Math.sin(t * 1.3);
      s.sun.intensity = dark ? 1.7 : 5.4;
      s.fill.intensity = dark ? 0.75 : 1.65;
      lamp.intensity = dark ? 26 : 0;
      (s.sky.material as MeshBasicMaterial).color.set(dark ? '#27306b' : '#ffffff');
      s.scene.fog!.color.copy(dark ? fog.dark : fog.day);
      s.follow(0);
      q.go?.(t, k);
      const hit = q.hits?.findLast(([at]) => t >= at && t < at + 0.7);
      dust.forEach((d, i) => {
        d.visible = !!hit;
        if (!hit) return;
        const [a, u, e] = [(i / dust.length) * TAU, (t - hit[0]) / 0.7, hit[2]];
        const r = (0.3 + 1.5 * (1 - (1 - u) ** 3)) * e;
        d.position.set(hit[1][0] + Math.cos(a) * r, hit[1][1] + (0.12 + 0.5 * u * (1 + (i % 3) * 0.4)) * e, hit[1][2] + Math.sin(a) * r * 0.6);
        d.scale.setScalar(e * (0.35 + 0.9 * u) * (1 - u) * (0.7 + (i % 4) * 0.22));
      });
      const cast = q.cast?.(t, k) ?? [];
      say = [];
      cards.forEach((c, i) => {
        const p = cast[i];
        c.mesh.visible = !!p;
        if (!p) return;
        const { at, left, size = 1, lie, say: text, tall, ahead = 0, tilt = 0, draw, ...pose } = p;
        c.mesh.position.set(...at);
        c.mesh.rotation.set(0, 0, 0);
        turnTo(c.mesh, s.cam);
        c.mesh.rotation.z = tilt;
        c.mesh.scale.set(left ? -size : size, size, 1);
        (c.mesh.material as MeshBasicMaterial).color.setScalar(dark ? 0.86 : 1.24);
        const full = { flip: left, mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]], t: t + i, wide: true, ...pose } as Pose2;
        c.draw((x) => (draw ? draw(x, t) : lie ? lying(x, () => person(x, full)) : person(x, full)), left);
        const key = `${act}${i}${text}`;
        if (text) {
          if (!since.has(key) || since.get(key)! > t) since.set(key, t);
          const head = new Vector3(at[0] + ahead * size * (left ? -1 : 1), at[1] + (lie ? 0.7 : (tall ?? TALL[pose.kit ?? 'friend'] ?? 1.88)) * size, at[2]).project(s.cam);
          say.push({ text, x: (head.x + 1) * 540, y: (1 - head.y) * 960, pop: Math.min(1, (t - since.get(key)!) * 7 + 0.35) });
        } else for (const old of since.keys()) if (old.startsWith(`${act}${i}`)) since.delete(old);
      });
      const crowd = q.crowd?.(t, k);
      if (crowd) looks.forEach((c, i) => (c.draw((x) => person(x, { mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]], t: t + i * 0.37, n: i, wide: true, ...crowd.pose(i, t) } as Pose2)), (c.mesh.material as MeshBasicMaterial).color.setScalar(dark ? 0.8 : 1.28)));
      people.forEach((f, i) => {
        const at = crowd && i < crowd.n ? crowd.at(i, f.a, f.b) : null;
        f.m.visible = !!at;
        if (!at) return;
        const size = f.s * (crowd!.size ?? 1);
        f.m.position.set(...at);
        turnTo(f.m, s.cam);
        f.m.scale.set((crowd!.left ? crowd!.left(i) : i % 2) ? -size : size, size, 1);
      });
    },
    over(c) {
      for (const [at, spot, size] of shots[now.act].hits ?? []) {
        const u = (time - at) / 0.26;
        if (u < 0 || u > 1) continue;
        const v = new Vector3(...spot).project(s.cam);
        bang(c, (v.x + 1) * 540, (1 - v.y) * 960, size * 210 * (0.55 + 0.6 * u), at);
      }
      if (shots[now.act].whip && shots[now.act].whip !== 'in' && now.dur - time < WHIP) return;
      for (const b of say) bubble(c, b.text, b.x, b.y, b.pop);
    },
  };
}

/** The yellow star of a comic, for one short moment. */
function bang(c: Ctx2, x: number, y: number, r: number, turn: number) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (const [size, col] of [[1, '#ffc21a'], [0.6, '#fff8d8']] as const) {
    c.beginPath();
    for (let i = 0; i < 22; i++) c.lineTo(Math.cos((i / 22) * TAU) * r * size * (i % 2 ? 0.56 : 1 + 0.18 * Math.sin(i * 5)), Math.sin((i / 22) * TAU) * r * size * (i % 2 ? 0.56 : 1 + 0.18 * Math.sin(i * 5)));
    c.closePath();
    c.fillStyle = col;
    if (size === 1) (c.lineWidth = 14, c.lineJoin = 'round', c.strokeStyle = INK, c.stroke());
    c.fill();
  }
  c.restore();
}

function bubble(c: Ctx2, text: string, x: number, y: number, pop: number) {
  const lines = text.split('\n');
  c.save();
  c.font = '800 62px "Sora Variable", Sora, sans-serif';
  const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 72;
  const h = lines.length * 70 + 48;
  const bx = Math.min(1020 - w, Math.max(60, x - w / 2));
  const by = Math.max(470, y - h - 58);
  const tip = Math.min(bx + w - 60, Math.max(bx + 60, x));
  c.translate(tip, by + h);
  c.scale(pop, pop);
  c.translate(-tip, -by - h);
  c.beginPath();
  c.roundRect(bx, by, w, h, 40);
  c.moveTo(tip - 26, by + h - 4);
  c.lineTo(x, Math.max(by + h + 26, y - 12));
  c.lineTo(tip + 26, by + h - 4);
  c.lineWidth = 20;
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = '#fff';
  c.fill();
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((l, i) => c.fillText(l, bx + w / 2, by + 24 + 35 + i * 70));
  c.restore();
}

/** A slow push in on what matters. */
export const near = (z = 6.4, y = 1.7, ty = 1.35, x = 0, turn = 0.4): Key[] => [[0, [x - turn * 0.6, y + 0.1, z * 1.1 + 0.9], [x, ty, 0]], [1, [x + turn * 0.6, y - 0.05, z * 1.1 + 0.2], [x, ty, 0]]];
// ---- what people do ----
type P2 = Partial<Pose2>;
const s15 = (t: number) => Math.sin(t * 15);
export const cheer = (t: number, i = 0): P2 => ({ mood: 'happy', mouth: 0.7, hands: [[-70, -98 + 14 * s15(t + i)], [82, -100 - 14 * s15(t + i)]] });
export const panic = (t: number): P2 => ({ mood: 'shock', mouth: 0.9, hands: [[-112, -84 + 16 * s15(t)], [124, -88 - 16 * s15(t)]] });
export const stroll = (t: number, i = 0, speed = 1): P2 => ({ feet: walk((t * speed + i * 0.37) % 1), hands: [[-40 + 24 * Math.sin(t * speed * TAU), 70], [40 - 24 * Math.sin(t * speed * TAU), 70]], lean: 0.06 });
export const dance = (t: number, i = 0): P2 => {
  const b = Math.sin(t * 9 + i * 1.7);
  return { lean: 0.16 * b, sink: 10 + 10 * Math.abs(b), nod: -0.12 * b, feet: [[-44 - 26 * Math.max(0, b), -34 * Math.max(0, b)], [44 + 26 * Math.max(0, -b), -34 * Math.max(0, -b)]], hands: [[-112, -40 - 50 * b], [124, -40 + 50 * b]] };
};
export const sneak = (t: number): P2 => ({ mood: 'smug', lean: 0.24, sink: 24, feet: walk((t * 1.1) % 1, 54, 40), hands: [[30, -14], [66, -20 + 8 * Math.sin(t * 9)]] });
export const point = (y = -40): P2 => ({ hands: [[-30, 74], [126, y]] });

// ---- places and things ----
export function gable(to: Object3D, w: number, h: number, d: number, m: Parameters<typeof put>[2], at: At) {
  const q = new Shape();
  q.moveTo(-w / 2, 0); q.lineTo(0, h); q.lineTo(w / 2, 0); q.closePath();
  const g = new ExtrudeGeometry(q, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return put(to, worldUv(g), m, at);
}
/** A row of half-timbered houses on both sides and at the end of a square. */
export function town(to: Object3D) {
  const beam = mat('#5b3a26', 'plank');
  const glass = mat('#ffe3a0', undefined, 0.4);
  const house = (x: number, z: number, i: number, turn: number) => {
    const g = new G3();
    const h = 3.4 + (i % 3) * 0.8;
    box(g, 2.8, h, 2.4, mat(['#fff0d6', '#f4c98a', '#e99a7c', '#cfe0c0', '#f6dca4'][i % 5], 'plaster'), [0, 0, 0]);
    gable(g, 3.3, 1.9, 2.7, mat(['#b8503a', '#8d4a3a', '#a65f36'][i % 3], 'plank'), [0, h, 0]);
    for (const y of [1.5, 2.9]) box(g, 2.86, 0.14, 0.1, beam, [0, y, 1.2]);
    for (const q of [-1.34, -0.45, 0.45, 1.34]) box(g, 0.13, h, 0.1, beam, [q, 0, 1.2]);
    for (const q of [-0.9, 0.9]) (box(g, 0.56, 0.72, 0.08, glass, [q, 1.85, 1.21]), box(g, 0.7, 0.09, 0.14, beam, [q, 1.78, 1.24]));
    box(g, 0.72, 1.3, 0.1, mat(i % 2 ? '#3f6f8a' : '#7a4a2c', 'plank'), [0, 0, 1.21]);
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    to.add(g);
  };
  for (let i = 0; i < 6; i++) (house(-5.2, 1 - i * 3, i, Math.PI / 2), house(5.2, 1 - i * 3, i + 2, -Math.PI / 2));
  for (let i = 0; i < 5; i++) house(-6 + i * 3, -17, i + 1, 0);
}
export const pillar = (to: Object3D, at: At, h = 5, col = '#f4ecdc') => {
  const m = mat(col, 'plaster');
  pole(to, 0.36, h, m, at, 0.3, 24);
  box(to, 1, 0.26, 1, m, at);
  box(to, 1, 0.3, 1, m, [at[0], at[1] + h, at[2]]);
};
/** Three walls and a floor. */
export function room(to: Object3D, wall: string, floor: [string, Parameters<typeof mat>[1]], trim = '#e2b13c') {
  box(to, 13, 0.1, 15, mat(...floor), [0, -0.04, -1.5]);
  box(to, 13, 7.5, 0.3, mat(wall, 'plaster'), [0, 0, -4.6]);
  // The low sun comes in through a big window on the left, just outside the picture.
  to.userData.room = true;
  for (const x of [-4.6, 4.6]) box(to, 0.3, 7.5, 15, mat(wall, 'plaster'), [x, 0, -1], x > 0);
  for (const [w, y, z] of [[15, 0, -1], [15, 6.4, -1]]) box(to, 0.1, y ? 3 : 0.7, w, unseen, [-4.6, y, z]);
  for (const [w, z] of [[1.5, -4], [0.16, -2.2], [1.3, -0.4], [0.16, 1.4], [3, 4.6]]) box(to, 0.1, 7, w, unseen, [-4.6, 0, z]);
  box(to, 0.1, 0.16, 15, unseen, [-4.6, 3.6, -1]);
  for (const y of [0, 4.9]) box(to, 13, 0.22, 0.12, mat(trim, undefined, 0.5, 0.2), [0, y, -4.4]);
}
export const paint = (to: Object3D, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, at: At, px = 400) => {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: canvas(px, Math.round((px * h) / w), draw), color: new Color(1.05, 1.05, 1.05), alphaTest: 0.5 }));
  m.position.set(...at);
  to.add(m);
  return m;
};
export const framed = (to: Object3D, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, at: At) => {
  const g = new G3();
  box(g, w + 0.24, h + 0.24, 0.1, mat('#d9a532', 'plank', 0.4, 0.4), [0, -h / 2 - 0.12, 0]);
  paint(g, w, h, draw, [0, 0, 0.06]);
  g.position.set(...at);
  to.add(g);
  return g;
};
/** Water that moves; `rough` makes a storm of it. */
export function sea(to: Object3D, color = '#2b8fd6', y = 0) {
  const g = new PlaneGeometry(70, 60, 76, 64);
  g.rotateX(-Math.PI / 2);
  const m = new Mesh(g, new MeshStandardMaterial({ color, roughness: 0.35, flatShading: true }));
  m.position.set(0, y, -14);
  m.receiveShadow = true;
  to.add(m);
  // A deep floor, so a low wave never shows the sand.
  box(m, 70, 0.02, 59, mat(color), [0, 0.01 - y, -0.6], false);
  const pos = g.getAttribute('position') as BufferAttribute;
  const high = (x: number, z: number, t: number, rough: number) => rough * (0.5 * Math.sin(x * 0.7 + t * 1.6) + 0.35 * Math.sin(z * 0.9 - t * 1.9) + 0.25 * Math.sin((x + z) * 1.7 + t * 2.6));
  return {
    m,
    wave(t: number, rough = 0.16) {
      for (let i = 0; i < pos.count; i++) pos.setY(i, high(pos.getX(i), pos.getZ(i) - 14, t, rough));
      pos.needsUpdate = true;
    },
    at: (x: number, z: number, t: number, rough = 0.16) => y + high(x, z, t, rough),
  };
}
export const hills = (to: Object3D, a: string, b: string, z = -46) => {
  for (let i = 0; i < 8; i++) put(to, worldUv(new SphereGeometry(1, 28, 14), 0.5), mat(i % 2 ? a : b, 'earth', 1), [-52 + i * 15, -1.5, z - (i % 3) * 5], false).scale.set(14, 5 + (i % 4) * 1.8, 8);
};
export const tree = (to: Object3D, [x, , z]: At, h: number, col = '#5f9a4a') => {
  pole(to, 0.13, h * 0.5, mat('#7a5232', 'plank'), [x, 0, z], 0.1, 8);
  for (let i = 0; i < 4; i++) put(to, new SphereGeometry(h * 0.24, 14, 10), mat(i % 2 ? col : '#7bb35a'), [x + Math.cos(i * 1.6) * h * 0.15, h * 0.6 + (i % 2) * h * 0.18, z + Math.sin(i * 1.6) * h * 0.13]);
};
export const cypress = (to: Object3D, [x, , z]: At, h: number) => put(to, new ConeGeometry(0.42, h, 12), mat('#3f7a4a'), [x, h / 2, z]);
export const bits = (to: Object3D, n: number, cols: string[], size = 0.1) => Array.from({ length: n }, (_, i) => put(to, new PlaneGeometry(size, size * 1.5), new MeshBasicMaterial({ color: cols[i % cols.length], side: 2 }), [0, 0, 0], false));
/** Confetti, feathers or snow that keeps falling. */
export const fall = (list: Mesh[], t: number, on = true, w = 5, z = 1) => list.forEach((p, i) => {
  p.visible = on;
  p.position.set(((i * 0.618) % 1 - 0.5) * w + 0.2 * Math.sin(t * 2 + i), 5.4 - ((t * 1.3 + ((i * 0.37) % 1) * 5) % 5.4), z - 1.5 + ((i * 0.29) % 1) * 2.5);
  p.rotation.set(t * 3 + i, t * 2 + i, 0);
});
export const small = (r: number, h: number, at: At, col: string, to: Object3D) => put(to, new CylinderGeometry(r, r, h, 20), mat(col), at);
