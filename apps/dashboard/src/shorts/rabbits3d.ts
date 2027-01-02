import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { SfAct } from '@sbos/types';
import { rabbit, type Rabbit } from './animals';
import { backdrop, Card, clamp, glide, mix, ramp, talk, TAU, turnTo, world, type Act, type Key } from './film3d';
import { person, walk, type Ctx2, type Pose2 } from './people';
import { box, ground, mat, pole, put, random, worldUv, type At } from './stage3d';

const INK = '#0d0a14';
const shape = (c: Ctx2, col: string, w: number, path: () => void) => (c.beginPath(), path(), (c.fillStyle = col), c.fill(), (c.lineWidth = w), (c.lineJoin = c.lineCap = 'round'), (c.strokeStyle = INK), c.stroke());
const crop = (c: Ctx2) => { for (const [w, col] of [[19, INK], [8, '#8a5a34']] as const) (c.beginPath(), c.moveTo(-8, 22), c.lineTo(34, -86), c.quadraticCurveTo(48, -124, 84, -128), (c.lineWidth = w), (c.lineCap = 'round'), (c.strokeStyle = col), c.stroke()); };
const club = (c: Ctx2) => { for (const [w, col] of [[30, INK], [17, '#a9713a']] as const) (c.beginPath(), c.moveTo(-6, 26), c.lineTo(26, -112), (c.lineWidth = w), (c.lineCap = 'round'), (c.strokeStyle = col), c.stroke()); };
const lettuce = (c: Ctx2) => { for (const [x, y, r, col] of [[-20, -16, 26, '#4c9a3c'], [22, -18, 26, '#5cae46'], [0, -34, 28, '#7cc65a'], [2, -12, 24, '#a5dc78']] as const) shape(c, col, 8, () => c.arc(x, y, r, 0, TAU)); };
const purse = (c: Ctx2) => (shape(c, '#c99a3b', 9, () => (c.moveTo(-12, -24), c.quadraticCurveTo(-44, 26, 0, 32), c.quadraticCurveTo(44, 26, 14, -24), c.closePath())), shape(c, '#ffd23c', 6, () => c.arc(0, 6, 9, 0, TAU)));
const smallHat = (c: Ctx2) => (shape(c, '#1d1a26', 10, () => (c.moveTo(-92, 6), c.quadraticCurveTo(-56, -44, -30, -62), c.quadraticCurveTo(0, -84, 34, -62), c.quadraticCurveTo(60, -44, 96, 2), c.quadraticCurveTo(0, -20, -92, 6), c.closePath())), shape(c, '#d8443c', 6, () => c.arc(28, -44, 12, 0, TAU)));

const MANY = 260;
/** The rabbit hunt of July 1807: a park, crates, a coach and a sea of ears. */
export function rabbits(): Act {
  const w = world({ sun: '#fff0cc', power: 4.3, from: [-8, 14, 11], sky: '#d5e8ff', floor: '#86a855', fill: 1.8, fog: ['#d6eaf4', 42, 130] });
  const { scene, cam } = w;
  const sky = backdrop(scene);
  ground(scene, mat('#83bb4c', 'earth', 1)).scale.set(2.4, 1, 2.4);
  const rnd = random(77);
  for (let i = 0; i < 9; i++) put(scene, worldUv(new SphereGeometry(1, 32, 16), 0.5), mat(i % 2 ? '#74ad46' : '#8fc257', 'earth', 1), [-46 + i * 11.5, -1, -48 - rnd() * 14], false).scale.set(12, 4 + rnd() * 3, 8);
  // The palace at the end of the lawn.
  const wall = mat('#f0dfbf', 'plaster', 0.95);
  const slate = mat('#5d6b86', 'plank', 0.8);
  const palace = new Group();
  palace.position.set(0, 0, -42);
  scene.add(palace);
  box(palace, 26, 6, 4, wall, [0, 0, 0]);
  for (const x of [-13, 0, 13]) (box(palace, 5, 8, 5, wall, [x, 0, 0]), (put(palace, new ConeGeometry(4, 3.6, 4), slate, [x, 9.8, 0]).rotation.y = Math.PI / 4));
  box(palace, 21, 1.4, 3.4, slate, [0, 6, 0]);
  for (let i = 0; i < 13; i++) for (const y of [1, 3.6]) box(palace, 0.8, 1.5, 0.1, mat('#4c6a86', undefined, 0.3), [-12 + i * 2, y, i % 6 === 0 ? 2.56 : 2.05], false);
  for (let i = 0; i < 34; i++) {
    const s = i % 2 ? 1 : -1;
    const [x, z] = [s * (6.5 + rnd() * 12), 8 - i * 1.4];
    pole(scene, 0.17, 1.6, mat('#6d4a2c', 'plank'), [x, 0, z], 0.13, 8);
    const g = mat(i % 3 ? '#3f8a3e' : '#58a344');
    for (const [dx, y, dz, r] of [[0, 2.8, 0, 1.25], [0.75, 2.4, 0.3, 0.85], [-0.75, 2.3, 0.2, 0.9]]) put(scene, new SphereGeometry(r, 18, 12), g, [x + dx, y, z + dz]);
  }
  for (let i = 0; i < 90; i++) {
    const [x, z] = [(rnd() - 0.5) * 22, 8 - rnd() * 34];
    if (i % 3) put(scene, new ConeGeometry(0.07, 0.24 + rnd() * 0.16, 5), mat(i % 2 ? '#5f9a38' : '#a3cf5e'), [x, 0.12, z], false);
    else put(scene, new SphereGeometry(0.07, 8, 6), mat(['#ff7a6b', '#ffd84a', '#ffffff'][i % 9 / 3 | 0]), [x, 0.2, z], false);
  }

  // Lunch on the grass.
  const lunch = new Group();
  scene.add(lunch);
  box(lunch, 2.6, 0.12, 1, mat('#fffaf0', 'plaster'), [0, 0.86, 0]);
  box(lunch, 2.62, 0.5, 1.02, mat('#d8443c', 'plaster'), [0, 0.38, 0]);
  for (const [x, col] of [[-0.8, '#c9742e'], [0.1, '#e2b13c'], [0.8, '#7cc65a']] as const) (put(lunch, new CylinderGeometry(0.3, 0.22, 0.08, 24), mat('#d9dee6', undefined, 0.3, 0.6), [x, 1.02, 0]), put(lunch, new SphereGeometry(0.21, 20, 14), mat(col), [x, 1.15, 0]));

  // Crates with a front that goes up.
  const wood = mat('#a9713a', 'plank');
  const dark = mat('#3a2718', 'plank');
  const crates = Array.from({ length: 9 }, (_, i) => {
    const g = new Group();
    const back = i > 4;
    g.position.set(back ? -2.7 + (i - 5) * 1.8 : -3.5 + i * 1.75, back ? 1.22 : 0, -1.6);
    scene.add(g);
    box(g, 1.66, 0.1, 1.2, wood, [0, 0, 0]);
    box(g, 1.66, 0.1, 1.2, wood, [0, 1.12, 0]);
    box(g, 1.66, 1.1, 0.08, dark, [0, 0.05, -0.56]);
    for (const s of [-1, 1]) box(g, 0.1, 1.2, 1.2, wood, [s * 0.79, 0, 0]);
    const front = new Group();
    g.add(front);
    for (let b = 0; b < 6; b++) box(front, 0.07, 1.02, 0.06, wood, [-0.62 + b * 0.25, 0.1, 0.56]);
    box(front, 1.5, 0.09, 0.08, wood, [0, 0.56, 0.58]);
    return { g, front };
  });

  // The imperial coach; it drives to the left.
  const coach = new Group();
  scene.add(coach);
  const green = mat('#2c5e4c', undefined, 0.35, 0.1);
  const gold = mat('#e2b13c', undefined, 0.35, 0.5);
  box(coach, 2.3, 1.05, 1.3, green, [0, 0.95, 0]);
  for (const x of [-1.1, -0.42, 0.42, 1.1]) for (const z of [-0.6, 0.6]) box(coach, 0.12, 1.1, 0.12, green, [x, 1.95, z]);
  box(coach, 2.5, 0.16, 1.5, gold, [0, 3.02, 0]);
  put(coach, worldUv(new SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2)), green, [0, 3.15, 0]).scale.set(1.2, 0.36, 0.72);
  box(coach, 2.34, 0.09, 1.34, gold, [0, 1.93, 0]);
  box(coach, 2.34, 0.09, 1.34, gold, [0, 0.98, 0]);
  for (const x of [-0.76, 0.76]) box(coach, 0.56, 1.0, 1.2, mat('#7c2430', 'plaster'), [x, 1.96, -0.1]);
  box(coach, 0.8, 1.0, 0.04, mat('#5a1a26', 'plaster'), [0, 1.98, -0.55]);
  put(coach, new CylinderGeometry(0.24, 0.24, 0.04, 28), gold, [0, 1.46, 0.67]).rotation.x = Math.PI / 2;
  box(coach, 0.9, 0.12, 1.1, wood, [-1.75, 1.35, 0]);
  const wheels = [[-1.35, 0.52], [1.3, 0.72]].flatMap(([x, r]) => [-0.8, 0.8].map((z) => {
    const g = new Group();
    g.position.set(x, r, z);
    put(g, new TorusGeometry(r - 0.07, 0.075, 10, 32), gold, [0, 0, 0]);
    for (let i = 0; i < 5; i++) box(g, 0.06, (r - 0.07) * 2, 0.06, gold, [0, -(r - 0.07), 0]).rotation.z = 0;
    g.children.slice(1).forEach((m, i) => { m.position.set(0, 0, 0); m.rotation.z = (i / 5) * Math.PI; });
    put(g, new CylinderGeometry(0.12, 0.12, 0.2, 14), gold, [0, 0, 0]).rotation.x = Math.PI / 2;
    coach.add(g);
    return { g, r };
  }));

  // The farm where they came from.
  const farm = new Group();
  scene.add(farm);
  box(farm, 6, 3, 3, mat('#e9c690', 'plaster'), [-2.6, 0, -5]);
  for (const s of [-1, 1]) (box(farm, 6.6, 0.24, 2.7, mat('#b1502f', 'plank'), [-2.6, 3.55, -5 + s * 1.02]).rotation.x = s * 0.72);
  box(farm, 1.3, 2.1, 0.1, wood, [-1.4, 0, -3.46]);
  box(farm, 1, 0.8, 0.1, mat('#5f86a0', undefined, 0.4), [-3.6, 1.3, -3.46]);
  for (let i = 0; i < 9; i++) (box(farm, 0.14, 1.1, 0.14, wood, [-5.6 + i * 1.6, 0, -2.2]), i < 8 && box(farm, 1.6, 0.11, 0.08, wood, [-4.8 + i * 1.6, 0.72, -2.2]), i < 8 && box(farm, 1.6, 0.11, 0.08, wood, [-4.8 + i * 1.6, 0.32, -2.2]));
  const bowl = put(scene, new CylinderGeometry(0.75, 0.55, 0.3, 32), mat('#c9d0da', undefined, 0.35, 0.55), [0, 0.15, 1.2]);
  const hollow = put(scene, new CylinderGeometry(0.66, 0.66, 0.02, 32), mat('#4f5661'), [0, 0.31, 1.2], false);

  // ---- who is there ----
  const AREA: [number, number, number, number] = [-130, -290, 280, 310];
  const sit = Array.from({ length: 6 }, () => new Card(new Group(), AREA, 0.9));
  const hopper = Array.from({ length: 8 }, () => new Card(new Group(), AREA, 0.9));
  const flood = Array.from({ length: MANY }, (_, i) => ({ m: sit[i % 6].copy(scene), a: rnd(), b: rnd(), s: 0.85 + rnd() * 0.35 }));
  const near = Array.from({ length: 5 }, () => new Card(scene, AREA, 1.7));
  const boss = new Card(scene, [-360, -560, 780, 640], 1.75);
  const aide = new Card(scene, [-320, -560, 700, 640], 1.5);
  const men = Array.from({ length: 4 }, () => new Card(new Group(), [-300, -540, 660, 600], 1.1));
  const troop = Array.from({ length: 12 }, (_, i) => men[i % 4].copy(scene));

  let now = { act: 'rabbit_run' as SfAct, dur: 4 };
  const zRun = (t: number) => -13 + t * 3.1;
  const roll = (t: number, dur: number) => -7.4 * Math.max(0, t / dur - 0.72) ** 1.5 * dur * 0.6;
  const KEYS: Partial<Record<SfAct, (t: number) => Key[]>> = {
    rabbit_run: (t) => { const z = zRun(t); return [[0, [0.5, 1.4, z + 5.2], [0.15, 1.55, z]], [0.35, [0.9, 2.3, z + 8.2], [0, 1.25, z - 1]], [1, [-0.8, 4.4, z + 10.5], [0, 0.8, z - 3]]]; },
    rabbit_party: () => [[0, [-0.6, 1.8, 6.6], [-0.3, 1.8, 0]], [0.5, [0.2, 1.8, 8.2], [0.1, 1.75, 0]], [1, [0.7, 2.1, 9.4], [0.05, 1.75, 0]]],
    rabbit_crates: () => [[0, [-2.6, 1.0, 4.2], [-1.4, 1.1, -1.6]], [0.5, [0.8, 1.5, 6.4], [0.2, 1.3, -1.6]], [1, [0.2, 3.6, 10.4], [0, 1.0, 0]]],
    rabbit_stare: () => [[0, [0.3, 1.0, 7.4], [-0.35, 1.25, 0]], [0.42, [0.2, 1.1, 8.4], [-0.15, 1.35, 0]], [1, [-0.3, 3.0, 9.6], [0, 1.1, 0]]],
    rabbit_climb: () => [[0, [0.5, 1.7, 7.4], [0, 1.6, 0]], [0.5, [0.1, 1.6, 6.8], [0, 1.6, 0.4]], [1, [-0.4, 1.5, 5.6], [0, 1.65, 0.6]]],
    rabbit_flank: () => [[0, [0.4, 2.2, 8.2], [0, 1.5, 0]], [0.4, [0.4, 9, 13], [0, 0.4, -2]], [1, [0, 11, 11], [0, 0.4, -0.6]]],
    rabbit_coach: (t) => { const x = roll(t, now.dur) * 0.75; return [[0, [2.0, 1.9, 9.6], [1.1, 1.7, 0]], [0.45, [0.5, 1.9, 9], [0.1, 1.9, 0]], [1, [x + 0.7, 2.0, 9.8], [x + 0.4, 1.8, 0]]]; },
    rabbit_farm: () => [[0, [0.9, 2.3, 7.4], [0.15, 1.4, 0.3]], [0.5, [-0.4, 2.2, 8.0], [0, 1.35, 0.2]], [1, [-0.7, 1.9, 7.0], [0, 1.25, 0.4]]],
    rabbit_end: () => [[0, [0.1, 4.6, 6.4], [0, 0.4, 1.2]], [0.4, [0.3, 1.7, 7.2], [0, 1.1, 0.6]], [1, [-0.15, 1.35, 5.6], [0, 1.15, 0.5]]],
  };
  return {
    scene, cam,
    look: (t) => glide(cam, KEYS[now.act]!(t), t / now.dur),
    pose(act, t, dur) {
      now = { act, dur };
      this.look(t);
      const k = t / dur;
      sky.position.set(cam.position.x, sky.position.y, Math.min(0, cam.position.z - 12));
      w.follow(act === 'rabbit_coach' ? roll(t, dur) : 0);
      if (act === 'rabbit_run') { w.sun.position.z += zRun(t); w.sun.target.position.z = zRun(t); }
      const inPark = act !== 'rabbit_farm';
      palace.visible = inPark;
      farm.visible = !inPark;
      lunch.visible = act === 'rabbit_party';
      lunch.position.set(0.4, 0, -1.1);
      coach.visible = act === 'rabbit_coach' || act === 'rabbit_end';
      bowl.visible = hollow.visible = act === 'rabbit_end';
      crates.forEach(({ g, front }, i) => {
        g.visible = act === 'rabbit_crates';
        front.position.y = 1.15 * ramp(k, 0.56 + (i % 5) * 0.012, 0.64 + (i % 5) * 0.012);
      });

      // ---- the rabbits ----
      const mood: Rabbit['feel'] = act === 'rabbit_stare' && k > 0.42 ? 'happy' : act === 'rabbit_end' ? 'calm' : act === 'rabbit_farm' ? 'happy' : 'calm';
      sit.forEach((s, i) => s.draw((c) => rabbit(c, { n: i, t, feel: mood, look: act === 'rabbit_end' ? [0, -0.3] : [0.3, 0], chew: act === 'rabbit_farm' })));
      hopper.forEach((s, i) => s.draw((c) => rabbit(c, { n: i, t, feel: i % 3 ? 'happy' : 'calm', hop: ((t * 2.5 + i / 8) % 1) + 0.001 })));
      const show = (i: number, at: At | null, hop: boolean, left = false) => {
        const f = flood[i];
        f.m.visible = !!at;
        if (!at) return;
        const card = hop ? hopper[i % 8] : sit[i % 6];
        f.m.geometry = card.mesh.geometry;
        f.m.material = card.mesh.material;
        f.m.position.set(...at);
        turnTo(f.m, cam);
        f.m.scale.set((left ? -1 : 1) * f.s, f.s, 1);
      };
      flood.forEach((f, i) => {
        const side = i % 2 ? 1 : -1;
        if (act === 'rabbit_run') {
          const row = Math.floor(i / 9);
          return show(i, [((i % 9) - 4 + (row % 2) * 0.5 + (f.a - 0.5) * 0.4) * 0.72, 0, zRun(t) - 1.1 - row * 0.62 - f.b * 0.3], true, i % 5 === 0);
        }
        if (act === 'rabbit_crates') {
          const home = crates[i % 9].g.position;
          const go = clamp((k - 0.6 - f.b * 0.3) / 0.34);
          if (go <= 0) return show(i, i < 27 ? [home.x - 0.45 + Math.floor(i / 9) * 0.42, home.y + 0.1, -1.55 + Math.floor(i / 9) * 0.1] : null, false, i % 2 === 0);
          const x = mix(home.x, home.x * 0.8 + (f.a - 0.5) * 3, go);
          return show(i, [x, Math.max(0, mix(home.y, 0, clamp(go * 4))), mix(-1.3, 6.5 + f.a * 2, go)], true, f.a < 0.5);
        }
        if (act === 'rabbit_stare') {
          const row = Math.floor(i / 13);
          const x = ((i % 13) - 6 + (row % 2) * 0.5 + (f.a - 0.5) * 0.4) * 0.6;
          const z = -3.2 - row * 0.75;
          const q = clamp((t - 0.42 * dur) * 3.4 / 9) ;
          return show(i, [mix(x, x * 0.45 - 0.5, q), 0, Math.min(z + q * 9 * (0.85 + f.b * 0.3), 1.2 + f.a * 0.9)], q > 0, i % 2 === 0);
        }
        if (act === 'rabbit_climb') {
          if (i > 90) return show(i, null, false);
          const a = f.a * TAU;
          const r = 0.75 + f.b * 2.4;
          // Nobody sits right in front of him.
          if (Math.abs(Math.cos(a) * r) < 0.6 && Math.sin(a) > 0) return show(i, null, false);
          return show(i, [Math.cos(a) * r, 0, Math.min(0.95 + f.b * 0.25, Math.sin(a) * r * 0.9 + 0.1)], i % 3 !== 0, Math.cos(a) > 0);
        }
        if (act === 'rabbit_flank') {
          // One heap that splits in two and closes round the men.
          const lag = Math.floor(i / 2) / (MANY / 2);
          const q = clamp((t / dur) * 1.75 - 0.22 - lag * 0.72);
          const spread = (f.a - 0.5) * 0.9;
          if (q <= 0) return show(i, [side * (0.2 + f.a * 1.6), 0, -10.5 - lag * 8], true, side > 0);
          const ang = -Math.PI / 2 + side * q * Math.PI * (1 - lag * 0.95);
          const R = 3.3 + spread - 0.9 * ramp(q, 0.75, 1);
          const near2 = ramp(q, 0, 0.3);
          return show(i, [mix(side * (0.2 + f.a * 1.6), Math.cos(ang) * R * 0.8, near2), 0, mix(-10.5 + q * 14, Math.sin(ang) * R, near2)], true, side > 0 ? Math.sin(ang) < 0 : Math.sin(ang) > 0);
        }
        if (act === 'rabbit_coach') {
          const row = Math.floor(i / 6);
          if (i > 150) return show(i, null, false);
          const x = 3.2 + row * 0.5 + f.a * 0.4 - t * 2.1;
          const wait = 1.5 + (i % 6) * 0.12 + roll(t, dur) * 0.7;
          return show(i, [Math.max(x, wait + (row % 7) * 0.42 - 1.1), 0, 1.1 + (i % 6) * 0.32], true, true);
        }
        if (act === 'rabbit_farm') {
          if (i > 44) return show(i, null, false);
          const [a, r] = [f.a * TAU, 0.8 + f.b * 1.9];
          const jump = (Math.floor(t * 1.4 + f.b * 5) + i) % 3 === 0;
          return show(i, [-0.5 + Math.cos(a) * r, 0, Math.min(1 + f.b * 0.35, 0.3 + Math.sin(a) * r * 0.75)], jump, Math.cos(a) > 0);
        }
        if (act === 'rabbit_end') {
          if (i > 150) return show(i, null, false);
          const ring = Math.floor(i / 22);
          const a = Math.PI + ((i % 22) / 21) * Math.PI;
          if (Math.abs(Math.cos(a)) * (1.35 + ring * 0.5) < 0.85 && ring < 2) return show(i, null, false);
          return show(i, [Math.cos(a) * (1.35 + ring * 0.5), 0, 1.0 + Math.sin(a) * (0.75 + ring * 0.55)], false, Math.cos(a) > 0);
        }
        show(i, null, false);
      });
      // The ones close by: on his coat, in the coach, with his hat.
      near.forEach((c) => (c.mesh.visible = false));
      const place = (i: number, at: At, r: Partial<Rabbit>, left = false, size = 1, turn = 0) => {
        const c = near[i];
        c.mesh.visible = true;
        c.mesh.position.set(...at);
        turnTo(c.mesh, cam);
        c.mesh.rotation.z = turn;
        c.mesh.scale.set(left ? -size : size, size, 1);
        c.draw((q) => rabbit(q, { n: i, t, ...r }));
      };
      const at0: At = [0, 0, 0.6];
      if (act === 'rabbit_climb') {
        const up = (n: number) => ramp(k, 0.4 + n * 0.09, 0.52 + n * 0.09);
        const shake = 0.05 * Math.sin(t * 16) * ramp(k, 0.5, 0.6);
        for (const [i, x, y, turn] of [[0, -0.42, 0.62, 0.5], [1, 0.42, 0.86, -0.45], [2, -0.3, 1.05, 0.3], [3, 0.12, 2.0, 0]] as const)
          if (up(i) > 0) place(i, [x + shake, mix(0, y, up(i)), at0[2] + 0.12 + i * 0.02], { feel: i === 3 ? 'smug' : 'happy' }, i % 2 === 1, 0.92, turn);
      }
      if (act === 'rabbit_coach') {
        const x0 = roll(t, dur);
        for (let i = 0; i < 3; i++) {
          const q = clamp((k - 0.48 - i * 0.09) / 0.11);
          const [sx, sy] = [[-0.27, 1.98], [0.5, 3.46], [0.29, 1.98]][i];
          if (q > 0) place(i, [mix(2.2, sx, q) + x0, mix(0.2, sy, ramp(q, 0, 0.8)) + 0.7 * Math.sin(q * Math.PI), q < 1 ? 1 : 0.76], { feel: q < 1 ? 'happy' : 'smug', hop: q < 1 ? 0.5 : 0, look: [0, 0] }, i !== 0, i === 1 ? 0.95 : 0.52);
        }
      }
      if (act === 'rabbit_end') place(4, [0, 0.02, 0.3], { n: 0, feel: k > 0.55 ? 'smug' : 'calm', hat: smallHat, look: [0, 0] }, false, 1.75);

      // ---- the people ----
      const hero = act !== 'rabbit_crates' && act !== 'rabbit_farm';
      boss.mesh.visible = hero;
      if (hero) {
        const m = boss.mesh;
        const x0 = roll(t, dur);
        const inCoach = act === 'rabbit_coach' && k > 0.46;
        const at: Partial<Record<SfAct, At>> = {
          rabbit_run: [0.05, 0, zRun(t)], rabbit_party: [0.62, 0, 0.5], rabbit_stare: [-0.85, 0, 1.7], rabbit_climb: at0, rabbit_flank: [0, 0, 0.2],
          rabbit_coach: inCoach ? [x0, 0.68, 0.3] : [mix(2.1, 0.15, k / 0.46), 0.5 * ramp(k, 0.38, 0.46), 1.2], rabbit_end: [4.6, 0.55, -7.2],
        };
        m.position.set(...at[act]!);
        turnTo(m, cam);
        m.scale.x = act === 'rabbit_party' || act === 'rabbit_coach' ? -1 : 1;
        if (act === 'rabbit_end') (coach.position.set(4.7, 0, -7.4));
        const flail = Math.sin(t * 15);
        const later = k > 0.42;
        const poses: Partial<Record<SfAct, Partial<Pose2>>> = {
          rabbit_run: { mood: 'shock', mouth: 0.9, lean: 0.2, feet: walk((t * 2.1) % 1, 92, 66), sink: 8 * Math.abs(flail), hands: [[-90 + 20 * flail, -40], [104, -58 + 24 * flail]], look: [-0.7, 0.2] },
          rabbit_party: { mood: 'smug', hands: [[-34, 70], [38, -10]], nod: 0.05 * Math.sin(t * 5), look: [0.7, 0] },
          rabbit_stare: later ? { mood: 'shock', mouth: 0.7, lean: -0.14, hands: [[-94, -30], [104, -40 + 12 * flail]], hold: crop, look: [0.8, 0.3] } : { mood: 'smug', hands: [[-34, 70], [92, -20 + 10 * Math.sin(t * 5)]], hold: crop, look: [0.9, 0.2] },
          rabbit_climb: later ? { mood: 'shock', mouth: 0.8, lean: 0.12 * Math.sin(t * 9), feet: [[-44, 0], [44, 0]], hands: [[-112, -40 + 24 * flail], [120, -46 - 24 * flail]], look: [0, 0.8] } : { mood: 'happy', mouth: 0.8, lean: -0.05 + 0.05 * Math.sin(t * 13), hands: [[24, 44], [52, 40]], nod: 0.09 * Math.sin(t * 13) },
          rabbit_flank: { mood: k > 0.55 ? 'shock' : 'angry', mouth: 0.6, lean: 0.1 * flail, hands: [[-80, 10], [96, -60 + 62 * Math.sin(t * 11)]], hold: crop, look: [Math.sin(t * 3), 0.4] },
          rabbit_coach: inCoach ? { mood: 'shock', mouth: 0.9, hands: [[-60, -14 + 10 * flail], [60, -20 - 10 * flail]], look: [0, 0.4], lean: 0.06 * flail } : { mood: 'shock', mouth: 0.7, lean: 0.26, feet: walk((t * 2.1) % 1, 92, 60), hands: [[-80, -20], [104, -40 + 20 * flail]], look: [-0.6, 0.1] },
          rabbit_end: { mood: 'shock', mouth: 0.4, hands: [[-40, 10], [50, 6]], look: [-0.8, 0.2] },
        };
        boss.draw((c) => {
          person(c, { kit: 'napoleon', n: 0, scarf: true, t, mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]], ...poses[act] });
          // Inside the coach you only see him through the window.
          if (inCoach || act === 'rabbit_end') { c.globalCompositeOperation = 'destination-out'; c.fillRect(-400, -196, 900, 400); c.globalCompositeOperation = 'source-over'; }
        });
      }
      if (act === 'rabbit_coach') {
        coach.position.set(roll(t, dur), 0.03 * Math.abs(Math.sin(t * 12)) * ramp(k, 0.7, 0.76), 0);
        wheels.forEach(({ g, r }) => (g.rotation.z = -roll(t, dur) / r));
      }
      // The marshal who arranged it.
      const helper = act === 'rabbit_party' || act === 'rabbit_farm' || act === 'rabbit_crates' || act === 'rabbit_climb';
      aide.mesh.visible = helper;
      if (helper) {
        const spots: Partial<Record<SfAct, At>> = { rabbit_party: [-0.85, 0, 0.7], rabbit_farm: [0.8, 0, 0.5], rabbit_crates: [0.95, 0, 0.6], rabbit_climb: [-1.3, 0, -1.3] };
        aide.mesh.position.set(...spots[act]!);
        turnTo(aide.mesh, cam);
        aide.mesh.scale.x = act === 'rabbit_farm' || act === 'rabbit_crates' ? -1 : 1;
        const open = k > 0.5;
        const poses: Partial<Record<SfAct, Partial<Pose2>>> = {
          rabbit_party: { mood: 'happy', mouth: talk(t), lean: 0.14, hands: [[-40, 60], [116, -36 + 16 * Math.sin(t * 7)]], look: [0.8, 0] },
          rabbit_farm: { mood: 'smug', mouth: talk(t) * 0.7, hands: [[-30, 74], [104, 6 + 8 * Math.sin(t * 6)]], hold: purse, look: [0.8, 0.2] },
          rabbit_crates: open ? { mood: 'happy', mouth: 0.9, hands: [[-94, -60], [110, -70]], look: [0.6, 0.3] } : { mood: 'happy', mouth: talk(t), hands: [[-30, 74], [112, -30 - 40 * ramp(k, 0.44, 0.52)]], look: [0.9, 0] },
          rabbit_climb: k < 0.45 ? { mood: 'happy', mouth: 0.9, nod: 0.1 * Math.sin(t * 13), hands: [[30, 40], [110, -10]] } : { mood: 'shock', mouth: 0.7, hands: [[34, -60], [60, -64]], look: [0.8, 0.1] },
        };
        aide.draw((c) => person(c, { kit: 'napoleon', n: 1, coat: '#8d2f3c', t: t + 1, mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]], ...poses[act] }));
      }
      // Soldiers: guests, helpers with sticks, and the farmer.
      const flank = act === 'rabbit_flank';
      const laugh = act === 'rabbit_climb' && k < 0.45;
      men.forEach((s, i) => s.draw((c) => {
        if (act === 'rabbit_farm' && !i) return person(c, { kit: 'friend', t, mood: 'happy', mouth: 0.6, lean: 0.12, hands: [[60, 60], [92, 54 + 8 * Math.sin(t * 5)]], feet: [[-28, 0], [28, 0]], hold: lettuce, look: [0.5, 0.6] });
        person(c, { kit: 'soldier', n: i, t, coat: i % 2 ? '#3d5f9e' : '#4a7ab8', feet: [[-28, 0], [28, 0]],
          ...(flank ? { mood: k > 0.5 ? 'shock' : 'angry', mouth: 0.6, lean: 0.1 * Math.sin(t * 9 + i), hands: [[-70, 10], [96, -40 + 66 * Math.sin(t * 10 + i * 2)]], hold: club, look: [0.4, 0.6] }
            : act === 'rabbit_stare' ? { mood: k > 0.42 ? 'shock' : 'bored', hands: [[-30, 74], [40, 74]], look: [0.8, 0.2] }
              : act === 'rabbit_climb' && !laugh ? { mood: 'shock', mouth: 0.7, hands: [[-90, -50], [100, -46]] }
                : { mood: 'happy', mouth: 0.6 + 0.4 * Math.sin(t * 12 + i), nod: 0.09 * Math.sin(t * 12 + i), hands: i % 2 ? [[26, 42], [50, 40]] : [[-60, -80 + 12 * Math.sin(t * 9 + i)], [90, -78 + 12 * Math.sin(t * 9)]] }) });
      }));
      troop.forEach((m, i) => {
        const at: At | null = flank ? (i < 5 ? [Math.cos((i / 5) * TAU + 0.6) * 1.35, 0, Math.sin((i / 5) * TAU + 0.6) * 1.15 + 0.1] : null)
          : act === 'rabbit_party' ? [-3.4 + i * 0.62, 0, -3 - (i % 2) * 0.7]
            : act === 'rabbit_climb' ? (i < 7 ? [-2.4 + i * 0.8, 0, -2.6 - (i % 2) * 0.6] : null)
              : act === 'rabbit_stare' ? (i < 2 ? [-1.9 - i * 0.7, 0, 0.8 - i * 0.5] : null)
                : act === 'rabbit_farm' && !i ? [-0.8, 0, 0.1] : null;
        m.visible = !!at;
        if (!at) return;
        m.position.set(...at);
        turnTo(m, cam);
        m.scale.x = act === 'rabbit_farm' ? 1 : i % 2 ? 1 : -1;
      });
    },
  };
}
