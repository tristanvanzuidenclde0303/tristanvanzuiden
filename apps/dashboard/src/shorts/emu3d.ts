import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry, TorusGeometry } from 'three';
import type { SfAct } from '@sbos/types';
import { emu, type Emu } from './animals';
import { backdrop, Card, clamp, glide, mix, ramp, talk, TAU, turnTo, world, type Act, type Key } from './film3d';
import { person, walk, type Ctx2, type Pose2 } from './people';
import { box, ground, mat, pole, put, random, worldUv, type At } from './stage3d';

const INK = '#0d0a14';
const shape = (c: Ctx2, col: string, w: number, path: () => void) => (c.beginPath(), path(), (c.fillStyle = col), c.fill(), (c.lineWidth = w), (c.lineJoin = c.lineCap = 'round'), (c.strokeStyle = INK), c.stroke());
const glasses = (c: Ctx2) => { for (const x of [-20, 20]) (shape(c, '#3a3f4c', 9, () => c.roundRect(x - 17, -30, 34, 46, 8)), shape(c, '#8fd2f7', 6, () => c.arc(x, -26, 12, 0, TAU))); };
const letter = (c: Ctx2) => { shape(c, '#fffdf4', 9, () => c.rect(-32, -62, 64, 78)); c.lineWidth = 6; for (const y of [-44, -28, -12]) (c.beginPath(), c.moveTo(-18, y), c.lineTo(18, y), c.stroke()); };
const hatOff = (c: Ctx2) => (shape(c, '#b89860', 10, () => (c.moveTo(-52, 0), c.bezierCurveTo(-56, -76, 50, -76, 54, 0), c.lineTo(96, 10), c.quadraticCurveTo(0, -16, -92, 8), c.closePath())), shape(c, '#6d4f2c', 0.1, () => c.rect(-50, -14, 102, 10)));

const FLOCK = 150;
/** The Emu War of 1932: red earth, a wheat field, a machine gun and birds that do not care. */
export function emus(): Act {
  const w = world({ sun: '#ffe9c0', power: 4.4, from: [-9, 13, 10], sky: '#d8e8ff', floor: '#c98a52', fill: 1.8, fog: ['#f0dcc0', 40, 125] });
  const { scene, cam } = w;
  const sky = backdrop(scene);
  ground(scene, mat('#d98b4f', 'earth', 1)).scale.set(3, 1, 3);
  const rnd = random(1932);
  for (let i = 0; i < 9; i++) put(scene, worldUv(new SphereGeometry(1, 32, 16), 0.5), mat(i % 2 ? '#c9774a' : '#dc9a62', 'earth', 1), [-56 + i * 14, -1, -56 - rnd() * 14], false).scale.set(15, 3 + rnd() * 3, 8);
  // Gum trees: pale trunks with flat, loose crowns.
  for (let i = 0; i < 26; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * (8 + rnd() * 24), 2 - i * 1.7];
    const h = 2.6 + rnd() * 1.8;
    pole(scene, 0.17, h, mat('#efe2cf', 'plaster'), [x, 0, z], 0.1, 9);
    for (let b = 0; b < 4; b++) put(scene, new SphereGeometry(0.8 + rnd() * 0.4, 16, 10), mat(b % 2 ? '#7f9a56' : '#97ae66'), [x + (rnd() - 0.5) * 2, h + rnd() * 0.8, z + (rnd() - 0.5)]).scale.y = 0.55;
  }
  for (let i = 0; i < 80; i++) put(scene, new ConeGeometry(0.14 + rnd() * 0.12, 0.25 + rnd() * 0.22, 6), mat(i % 2 ? '#a8a45a' : '#c2b466'), [(rnd() - 0.5) * 30, 0.12, 9 - rnd() * 40], false);
  // The wheat: thousands of stalks in one go.
  const wheat = new Group();
  scene.add(wheat);
  const stalks = (n: number, spread: (i: number) => At, eaten = 1) => {
    const stem = new InstancedMesh(new CylinderGeometry(0.014, 0.02, 1, 5), mat('#e2b04a'), n);
    const ear = new InstancedMesh(new SphereGeometry(0.055, 7, 6), mat('#ffd35c'), n);
    const m = new Matrix4();
    for (let i = 0; i < n; i++) {
      const [x, , z] = spread(i);
      const h = (0.62 + rnd() * 0.24) * eaten;
      m.makeScale(1, h, 1).setPosition(x, h / 2, z);
      stem.setMatrixAt(i, m);
      m.makeScale(1, 2.6, 1).setPosition(x, h + 0.08, z);
      ear.setMatrixAt(i, m);
    }
    stem.receiveShadow = ear.receiveShadow = true;
    wheat.add(stem);
    if (eaten === 1) wheat.add(ear);
  };
  stalks(5200, () => { const x = (rnd() - 0.5) * 15; return [x, 0, -3.4 - rnd() * 15]; });
  stalks(1300, () => [(rnd() - 0.5) * 11, 0, 2.6 - rnd() * 6], 0.24);

  // The farm.
  const farm = new Group();
  scene.add(farm);
  const wood = mat('#a9713a', 'plank');
  box(farm, 5, 2.7, 3, mat('#c9553f', 'plank'), [-2.2, 0, -5]);
  for (const s of [-1, 1]) (box(farm, 5.5, 0.12, 2.1, mat('#b9c2c9', 'plank', 0.5, 0.3), [-2.2, 3.2, -5 + s * 0.85]).rotation.x = s * 0.6);
  box(farm, 1.5, 1.9, 0.08, mat('#fff3dc', 'plank'), [-1.6, 0, -3.46]);
  pole(farm, 0.09, 5.4, mat('#8d99a6', undefined, 0.4, 0.5), [3.4, 0, -14], 0.05, 6);
  const mill = new Group();
  mill.position.set(3.4, 5.4, -13.8);
  farm.add(mill);
  for (let i = 0; i < 8; i++) { const b = box(mill, 0.28, 1.15, 0.04, mat('#dfe6ec', undefined, 0.4, 0.3), [0, 0, 0]); const a = (i / 8) * TAU; b.position.set(Math.sin(a) * 0.72, Math.cos(a) * 0.72, 0); b.rotation.z = -a; }

  // A machine gun with a round pan on top.
  const steel = mat('#4d5663', undefined, 0.4, 0.5);
  const gun = new Group();
  scene.add(gun);
  const barrel = new Group();
  barrel.position.y = 0.86;
  gun.add(barrel);
  put(barrel, new CylinderGeometry(0.1, 0.1, 1.05, 18), steel, [0.55, 0, 0]).rotation.z = Math.PI / 2;
  put(barrel, new CylinderGeometry(0.045, 0.045, 0.3, 12), mat('#2b3038', undefined, 0.4, 0.5), [1.2, 0, 0]).rotation.z = Math.PI / 2;
  put(barrel, new CylinderGeometry(0.27, 0.27, 0.11, 28), mat('#2f353e', undefined, 0.4, 0.5), [0, 0.2, 0]);
  box(barrel, 0.42, 0.2, 0.13, steel, [-0.1, -0.1, 0]);
  box(barrel, 0.52, 0.17, 0.1, wood, [-0.52, -0.13, 0]);
  for (const a of [-0.5, 0.5, Math.PI]) { const l = pole(gun, 0.035, 1, steel, [0, 0, 0], 0.03, 8); l.position.set(Math.cos(a) * 0.28 + 0.2, 0.42, Math.sin(a) * 0.28); l.rotation.set(Math.sin(a) * -0.55, 0, Math.cos(a) * 0.55); }
  const flash = put(barrel, new ConeGeometry(0.2, 0.6, 9), new MeshBasicMaterial({ color: '#ffd23c' }), [1.62, 0, 0], false);
  flash.rotation.z = -Math.PI / 2;
  const puffs = Array.from({ length: 7 }, () => put(scene, new SphereGeometry(0.2, 16, 12), new MeshBasicMaterial({ color: '#f3efe8' }), [0, 0, 0], false));
  const bags = new Group();
  scene.add(bags);
  for (let i = 0; i < 9; i++) { const b = put(bags, new SphereGeometry(0.34, 18, 12), mat(i % 2 ? '#d8bd86' : '#c8aa72', 'plaster'), [-1.2 + (i % 5) * 0.52 + (i > 4 ? 0.26 : 0), i > 4 ? 0.42 : 0.17, 0]); b.scale.set(1, 0.58, 0.72); }

  // The truck, driving to the right.
  const truck = new Group();
  scene.add(truck);
  const green = mat('#5d7a4a', undefined, 0.5, 0.1);
  box(truck, 4.3, 0.16, 1.3, mat('#30353c'), [0, 0.55, 0]);
  box(truck, 2.5, 0.12, 1.6, wood, [-0.85, 0.74, 0]);
  for (const z of [-0.78, 0.78]) box(truck, 2.5, 0.36, 0.08, wood, [-0.85, 0.82, z]);
  box(truck, 0.95, 1.0, 1.45, green, [0.9, 0.7, 0]);
  for (const [x, z] of [[0.48, -0.66], [0.48, 0.66], [1.32, -0.66], [1.32, 0.66]]) box(truck, 0.09, 0.72, 0.09, green, [x, 1.66, z]);
  box(truck, 1.15, 0.1, 1.6, green, [0.88, 2.36, 0]);
  box(truck, 0.95, 0.62, 1.05, green, [1.8, 0.7, 0]);
  box(truck, 0.08, 0.56, 0.86, mat('#c7ced6', undefined, 0.3, 0.6), [2.3, 0.7, 0]);
  for (const z of [-0.5, 0.5]) put(truck, new SphereGeometry(0.15, 16, 12), mat('#ffe9a0', undefined, 0.3), [2.36, 1.24, z]);
  const wheels = [-1.4, 1.65].flatMap((x) => [-0.75, 0.75].map((z) => {
    const g = new Group();
    g.position.set(x, 0.44, z);
    put(g, new TorusGeometry(0.33, 0.12, 12, 28), mat('#23262c'), [0, 0, 0]);
    for (let i = 0; i < 4; i++) box(g, 0.07, 0.6, 0.06, mat('#e2b13c'), [0, 0, 0]).rotation.z = (i / 4) * Math.PI;
    g.children.slice(1).forEach((m) => (m.position.y = 0));
    truck.add(g);
    return g;
  }));
  const dust = Array.from({ length: 16 }, () => put(scene, new SphereGeometry(0.3, 14, 10), new MeshBasicMaterial({ color: '#f0c493' }), [0, 0, 0], false));

  // A bush to hide behind, and the stand for the winner.
  const bush = new Group();
  scene.add(bush);
  for (let i = 0; i < 13; i++) put(bush, new SphereGeometry(0.36, 16, 12), mat(i % 3 ? '#5f7f42' : '#789a4e'), [-1.15 + (i % 7) * 0.36, 0.22 + (i > 6 ? 0.36 : 0), (i % 2) * 0.25]);
  const stand = new Group();
  scene.add(stand);
  box(stand, 1.35, 0.55, 1.1, mat('#fffaf0', 'plaster'), [0, 0, 0]);
  box(stand, 1.37, 0.12, 1.12, mat('#e2b13c', undefined, 0.35, 0.5), [0, 0.5, 0]);
  const paper = Array.from({ length: 70 }, (_, i) => put(scene, new BoxGeometry(0.1, 0.15, 0.01), new MeshBasicMaterial({ color: ['#ff5a4d', '#ffd23c', '#54c8f0', '#7fd06a'][i % 4] }), [0, 0, 0], false));

  // ---- who is there ----
  const AREA: [number, number, number, number] = [-190, -540, 470, 575];
  const runs = Array.from({ length: 8 }, () => new Card(new Group(), AREA, 0.8));
  const stands = Array.from({ length: 6 }, () => new Card(new Group(), AREA, 0.8));
  const eats = Array.from({ length: 6 }, () => new Card(new Group(), AREA, 0.8));
  const flock = Array.from({ length: FLOCK }, (_, i) => ({ m: runs[i % 8].copy(scene), a: rnd(), b: rnd(), s: 0.86 + rnd() * 0.24 }));
  const star = new Card(scene, [-230, -640, 560, 680], 1.6);
  const men = [0, 1, 2].map(() => new Card(scene, [-330, -540, 740, 600], 1.6));

  let now = { act: 'emu_hat' as SfAct, dur: 4 };
  const V = 2.6;
  const KEYS: Partial<Record<SfAct, (t: number) => Key[]>> = {
    emu_hat: () => [[0, [-0.9, 1.4, 5.6], [-0.25, 1.35, 0]], [0.5, [0.3, 1.5, 6.6], [0.1, 1.4, 0]], [1, [0.9, 1.9, 8.8], [0.3, 1.4, 0]]],
    emu_wheat: () => [[0, [2.4, 1.0, 5.2], [0, 1.0, -4]], [0.5, [0.4, 2.0, 7.4], [0, 0.95, -3]], [1, [-0.8, 5.2, 9.5], [0, 0.6, -5]]],
    emu_ask: () => [[0, [-0.5, 1.7, 6.6], [-0.25, 1.6, 0.4]], [0.55, [0.5, 1.7, 7.6], [0.05, 1.5, 0.3]], [1, [0.9, 1.8, 8.4], [0.1, 1.45, 0.2]]],
    emu_ambush: () => [[0, [-2.0, 1.5, 7.6], [0.2, 1.25, -3]], [0.5, [-1.0, 1.9, 7.4], [0.25, 1.15, -2]], [0.68, [-0.4, 1.5, 6.4], [0.0, 1.1, 0.5]], [1, [0.4, 1.5, 6.9], [0.05, 1.1, 0.4]]],
    emu_scatter: () => [[0, [0, 3.4, 9], [0, 0.9, 0]], [0.6, [0.8, 10, 12], [0, 0.4, -0.6]], [1, [-0.4, 12, 13], [0, 0.3, -1]]],
    emu_truck: (t) => { const x = V * t; return [[0, [x + 1.6, 1.7, 11.8], [x - 0.1, 1.5, 0]], [0.5, [x + 0.9, 1.5, 11.8], [x + 0.2, 1.5, 0.3]], [1, [x + 1.9, 1.8, 11.4], [x + 1.2, 1.5, 0.3]]]; },
    emu_lookout: () => [[0, [-0.6, 1.0, 6.4], [0.1, 1.5, -0.6]], [0.5, [0.5, 1.7, 7.6], [0.1, 1.6, -0.6]], [1, [0.9, 1.6, 9.2], [0, 1.25, 0.2]]],
    emu_home: () => [[0, [0.6, 1.6, 6.6], [0, 1.3, 0]], [0.5, [-0.4, 1.9, 8.6], [0, 1.3, -0.5]], [1, [-1.0, 2.8, 10.4], [0, 1.2, -1]]],
    emu_medal: () => [[0, [0.7, 1.8, 9.2], [0.05, 1.6, 0]], [0.5, [-0.5, 1.8, 10], [0.02, 1.6, 0]], [1, [0.15, 2.0, 7.4], [0.12, 1.75, 0]]],
  };
  return {
    scene, cam,
    look: (t) => glide(cam, KEYS[now.act]!(t), t / now.dur),
    pose(act, t, dur) {
      now = { act, dur };
      this.look(t);
      const k = t / dur;
      const drive = act === 'emu_truck' ? V * t : 0;
      sky.position.set(cam.position.x, sky.position.y, 0);
      w.follow(drive);
      mill.rotation.z = -t * 2.2;
      farm.visible = act === 'emu_ask';
      wheat.visible = act === 'emu_wheat' || act === 'emu_lookout' || act === 'emu_medal';
      gun.visible = act === 'emu_hat' || act === 'emu_ambush' || act === 'emu_scatter' || act === 'emu_truck' || (act === 'emu_ask' && k > 0.55);
      bags.visible = act === 'emu_hat' || act === 'emu_ambush' || act === 'emu_scatter';
      truck.visible = act === 'emu_truck';
      bush.visible = act === 'emu_lookout';
      stand.visible = act === 'emu_medal';
      paper.forEach((p, i) => {
        p.visible = act === 'emu_medal' && k > 0.5;
        if (!p.visible) return;
        const q = t - 0.5 * dur;
        p.position.set(((i * 0.618) % 1 - 0.5) * 5, 5.2 - ((q * 1.4 + (i * 0.37) % 1 * 4) % 5.2), 0.8 + ((i * 0.29) % 1) * 1.6);
        p.rotation.set(t * 3 + i, t * 4 + i, 0);
      });

      // The gun: it fires for a moment, coughs and stops.
      const fire = act === 'emu_ambush' && k > 0.46 && k < 0.64;
      const jam = act === 'emu_ambush' && k >= 0.64;
      gun.scale.setScalar(act === 'emu_truck' ? 0.85 : 1);
      if (act === 'emu_hat') (gun.position.set(-0.35, 0, 0.75), (gun.rotation.y = 0));
      if (act === 'emu_ambush') (gun.position.set(0.05, 0, 0.9), (gun.rotation.y = 0.55));
      if (act === 'emu_scatter') (gun.position.set(-0.1, 0, 0.6), (gun.rotation.y = 2.6 * Math.sin(t * 2.2)));
      if (act === 'emu_ask') (gun.position.set(-0.05, 0.9 * (1 - ramp(k, 0.55, 0.66)), 1.5), (gun.rotation.y = 0));
      const jolt = 0.13 * Math.abs(Math.sin(t * 9)) + 0.05 * Math.sin(t * 23);
      if (act === 'emu_truck') (gun.position.set(drive - 0.55, 0.86 + jolt, 0.1), (gun.rotation.y = 0));
      barrel.position.x = fire ? 0.05 * Math.sin(t * 70) : 0;
      barrel.rotation.z = act === 'emu_truck' ? 0.5 * Math.sin(t * 9) : jam ? -0.22 * ramp(k, 0.64, 0.68) : 0;
      flash.visible = fire && Math.floor(t * 22) % 2 === 0;
      puffs.forEach((p, i) => {
        const q = jam ? clamp((k - 0.64) * dur * 0.9 - i * 0.1) : 0;
        p.visible = q > 0 && q < 1;
        const at = barrel.localToWorld(p.position.clone().set(0.1, 0.35, 0));
        p.position.set(at.x + 0.25 * Math.sin(i * 2.1), at.y + q * 1.3, at.z + 0.2 * Math.cos(i * 1.7));
        p.scale.setScalar(1.5 * Math.sin(Math.sqrt(q) * Math.PI) + 0.01);
      });
      truck.position.set(drive, jolt * 0.8, 0);
      truck.rotation.z = 0.045 * Math.sin(t * 9);
      wheels.forEach((g) => (g.rotation.z = -drive / 0.45));
      const dusty = act === 'emu_truck' || act === 'emu_scatter';
      dust.forEach((p, i) => {
        const q = (t * 1.3 + i / dust.length) % 1;
        p.visible = dusty;
        if (act === 'emu_truck') p.position.set(drive - 2.1 - q * 3.2, 0.2 + q * 0.7, -0.6 + (i % 4) * 0.5);
        else { const a = (i / dust.length) * TAU; p.position.set(Math.cos(a) * (2 + q * 5), 0.15 + q * 0.3, Math.sin(a) * (2 + q * 5)); }
        p.scale.setScalar(1.3 * Math.sin(Math.sqrt(q) * Math.PI) + 0.01);
      });

      // ---- the birds ----
      const nosy = act === 'emu_home' || act === 'emu_medal';
      runs.forEach((s, i) => s.draw((c) => emu(c, { n: i, t, feel: i % 3 ? 'smug' : 'calm', run: (t * 1.9 + i / 8) % 1, beak: i % 4 ? 0 : 0.5 })));
      stands.forEach((s, i) => s.draw((c) => emu(c, { n: i, t, feel: nosy ? (i % 2 ? 'happy' : 'smug') : 'calm', beak: act === 'emu_medal' ? Math.max(0, Math.sin(t * 9 + i * 2)) : 0, look: [0.4, 0.2] })));
      eats.forEach((s, i) => s.draw((c) => { const d = 0.5 + 0.5 * Math.sin(t * 3.2 + i * 1.1); emu(c, { n: i, t, feel: 'happy', dip: clamp(0.72 + 0.4 * d), beak: d > 0.5 ? Math.abs(Math.sin(t * 14)) : 0 }); }));
      const show = (i: number, at: At | null, kind: 'run' | 'stand' | 'eat' = 'stand', left = false) => {
        const f = flock[i];
        f.m.visible = !!at;
        if (!at) return;
        const card = kind === 'run' ? runs[i % 8] : kind === 'eat' ? eats[i % 6] : stands[i % 6];
        f.m.geometry = card.mesh.geometry;
        f.m.material = card.mesh.material;
        f.m.position.set(...at);
        turnTo(f.m, cam);
        f.m.scale.set((left ? -1 : 1) * f.s, f.s, 1);
      };
      flock.forEach((f, i) => {
        const side = i % 2 ? 1 : -1;
        if (act === 'emu_hat') return show(i, i < 46 ? [((i % 9) - 4 + (f.a - 0.5) * 0.5) * 1.15, 0, -5 - Math.floor(i / 9) * 1.5 - f.b] : null, i % 4 ? 'stand' : 'eat', i % 2 === 0);
        if (act === 'emu_wheat') return show(i, i < 72 ? [((i % 9) - 4 + (f.a - 0.5) * 0.7) * 1.35, 0, 0.4 - Math.floor(i / 9) * 1.7 - f.b] : null, i % 6 === 5 ? 'stand' : 'eat', i % 2 === 0);
        if (act === 'emu_ask') return show(i, i < 5 ? [1.6 + i * 1.1, 0, -3 - i * 0.8] : null, 'eat', i % 2 === 0);
        if (act === 'emu_ambush') {
          if (i > 90) return show(i, null);
          const row = Math.floor(i / 9);
          const flee = clamp((k - 0.5 - f.b * 0.08) / 0.3);
          const x = ((i % 9) - 4 + (f.a - 0.5) * 0.6) * 0.95;
          return show(i, [x + side * flee * 9, 0, mix(-13, -4.4, clamp(k / 0.5)) - row * 1.35], 'run', flee > 0 ? side < 0 : true);
        }
        if (act === 'emu_scatter') {
          const a = (i / FLOCK) * TAU * 7 + f.a;
          const r = 2.4 + f.b * 4 + k * (6 + f.a * 6);
          return show(i, [Math.cos(a) * r, 0, Math.sin(a) * r - 0.5], 'run', Math.cos(a) < 0);
        }
        if (act === 'emu_truck') {
          if (i > 20) return show(i, null);
          return show(i, [drive - 2.5 + (i % 10) * 0.9 + k * 4.5 + f.a, 0, i < 10 ? -2.3 - f.b : -4 - f.b * 1.5], 'run');
        }
        if (act === 'emu_lookout') return show(i, i < 34 ? [((i % 7) - 3 + (f.a - 0.5) * 0.6) * 1.3, 0, -2.6 - Math.floor(i / 7) * 1.6 - f.b] : null, 'eat', i % 2 === 0);
        if (act === 'emu_home') return show(i, i < 40 ? [((i % 8) - 3.5 + (f.a - 0.5) * 0.3) * 0.95, 0, -2.2 - Math.floor(i / 8) * 1.2 - f.b * 0.4] : null, 'stand', i % 3 === 0);
        return show(i, i < 40 ? [((i % 8) - 3.5 + (f.a - 0.5) * 0.3) * 1.0, 0, -1.9 - Math.floor(i / 8) * 1.2 - f.b * 0.4] : null, 'stand', i % 8 > 3);
      });
      // The one bird with a face you remember.
      const lead: Partial<Record<SfAct, { at: At; left?: boolean; size?: number } & Partial<Emu>>> = {
        emu_hat: (() => { const go = ramp(k, 0.62, 1); return { at: [mix(2.6, 1.15, ramp(k, 0.14, 0.34)) + go * 1.9, 0, 0.35] as At, left: k < 0.62, feel: 'smug', run: (k > 0.12 && k < 0.36) || k > 0.62 ? (t * 2) % 1 : undefined, dip: 0.34 * ramp(k, 0.38, 0.46) * (1 - ramp(k, 0.52, 0.6)) }; })(),
        emu_truck: { at: [drive + mix(-3.1, 2.9, ramp(k, 0.08, 0.95)), 0, 1.75], feel: 'smug', run: (t * 2.3) % 1, look: k > 0.4 && k < 0.8 ? [-0.8, 0.2] : [0.4, 0] },
        emu_lookout: { at: [0.15, 0, -1.1], tall: 70 * ramp(k, 0.1, 0.3), feel: k > 0.55 ? 'smug' : 'calm', look: k > 0.55 ? [-0.7, 0.7] : [0.9 * Math.sin(t * 2.6), 0], beak: k > 0.72 ? Math.abs(Math.sin(t * 12)) : 0, left: false },
        emu_medal: { at: [0.1, 0.62, 0], feel: k > 0.5 ? 'happy' : 'smug', medal: k > 0.42, tall: 30 * ramp(k, 0.45, 0.6), beak: 0 },
      };
      const L = lead[act];
      star.mesh.visible = !!L;
      if (L) {
        const { at, left, size = 1.08, ...look } = L;
        star.mesh.position.set(...at);
        turnTo(star.mesh, cam);
        star.mesh.scale.set(left ? -size : size, size, 1);
        star.draw((c) => {
          emu(c, { n: 1, t, ...look } as Emu);
          // With his hat in its beak.
          if (act === 'emu_hat' && k > 0.48) (c.save(), c.translate(210, -388 + 130 * (look.dip ?? 0)), c.rotate(0.2 + 0.12 * Math.sin(t * 9)), hatOff(c), c.restore());
        });
      }

      // ---- the people: major, gunner, farmer ----
      const heave = Math.sin(t * 15);
      const still: Partial<Pose2> = { mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]] };
      const D = (n: number, p: Partial<Pose2>): Partial<Pose2> => ({ kit: 'digger', n, ...p });
      const F = (p: Partial<Pose2>): Partial<Pose2> => ({ kit: 'friend', coat: '#4f7fae', ...p });
      const kneel: Pose2['feet'] = [[-70, 0], [30, 0]];
      type Who = [At, Partial<Pose2>, boolean?];
      const cast: Partial<Record<SfAct, Who[]>> = {
        emu_hat: [[[-0.75, 0, 0.35], D(k < 0.48 ? 0 : 0, k < 0.42 ? { mood: 'angry', hands: [[34, 24], [70, 20]], look: [0.8, 0], lean: 0.08 } : k < 0.62 ? { mood: 'calm', hands: [[34, 24], [70, 20]], look: [0.6, -0.8] } : { mood: 'shock', mouth: 0.9, hands: [[-60, -110], [70, -112]], look: [0.9, 0] })]],
        emu_wheat: [[[-0.35, 0, 2.6], F({ mood: 'shock', mouth: 0.8, lean: 0.08, hands: [[-94, -50 + 14 * heave], [108, -56 - 14 * heave]], look: [0.6, 0] })]],
        emu_ask: [[[-0.95, 0, 0.7], F({ mood: k > 0.55 ? 'happy' : 'angry', mouth: k > 0.55 ? 0.9 : talk(t), hands: k > 0.55 ? [[-90, -60 + 12 * heave], [104, -64 - 12 * heave]] : [[-30, 74], [96, -10 + 16 * Math.sin(t * 8)]], look: [0.8, 0] })],
          [[0.85, 0, 0.6], D(1, k > 0.55 ? { mood: 'smug', hands: [[-30, 74], [100, -60]], look: [0.6, 0.2], mouth: talk(t) } : { mood: 'calm', hands: [[34, 14], [58, 10]], hold: letter, look: [0.3, 0.7] }), true]],
        emu_ambush: [[[-0.75, 0, 1.0], D(0, jam ? { mood: 'shock', mouth: 0.7, sink: 26, feet: kneel, hands: [[60, 40], [96, 24 + 24 * Math.sin(t * 13)]], look: [0.8, 0.4] } : { mood: 'angry', mouth: fire ? 0.6 : 0, sink: 30, feet: kneel, lean: 0.12 + (fire ? 0.03 * Math.sin(t * 60) : 0), hands: [[60, 34], [84, 30]], look: [0.8, 0] })],
          [[-1.25, 0, -0.1], D(1, jam ? { mood: 'shock', mouth: 0.9, hands: [[-60, -100], [66, -104]], look: [0.8, 0.3] } : { mood: 'angry', mouth: k > 0.4 ? 1 : 0, hands: k > 0.4 ? [[-34, 66], [126, -46]] : [[24, -88], [58, -88]], hold: k > 0.4 ? undefined : glasses, look: [0.9, 0] })]],
        emu_scatter: [[[-0.7, 0, 0.3], D(0, { mood: 'shock', mouth: 0.8, lean: 0.1 * heave, hands: [[50, 20], [84, 16]], look: [Math.sin(t * 7), 0] }), Math.sin(t * 2.2) < 0], [[0.7, 0, -0.4], D(1, { mood: 'angry', mouth: 1, hands: [[-100, -30 + 30 * heave], [116, -40 - 30 * heave]], look: [-Math.sin(t * 7), 0] }), Math.sin(t * 2.7) > 0]],
        emu_truck: [[[drive - 1.15, 0.86 + jolt * 1.5, 0.15], D(0, { mood: 'shock', mouth: 0.7, sink: 20, feet: [[-50, 0], [40, 0]], lean: 0.12 * Math.sin(t * 9), hands: [[60, 20 + 20 * Math.sin(t * 9)], [84, 14 + 20 * Math.sin(t * 9)]], look: k > 0.4 ? [0.9, 0.5] : [-0.5, 0.4] })], [[drive + 0.85, 0.72 + jolt, 0], D(1, { mood: 'strain', mouth: 0.4, hands: [[60, 0], [70, -14]], look: [0.9, 0.2] })]],
        emu_lookout: [[[-0.7, -0.1 + 0.1 * Math.sin(t * 2), 2.1], D(0, { mood: k > 0.6 ? 'shock' : 'calm', hands: [[20, -88], [56, -88]], hold: k > 0.6 ? undefined : glasses, look: [0.8, -0.6] })], [[0.3, -0.22 - 0.1 * Math.sin(t * 2), 2.0], D(1, { mood: k > 0.6 ? 'shock' : 'smug', hands: [[-30, 74], [40, 74]], look: [0.2, -0.9] })]],
        emu_home: [[[-1.1 + k * 1.3, 0, 1.0], D(1, { mood: 'bored', lean: 0.2, nod: 0.16, feet: walk((t * 0.8) % 1, 60, 24), hands: [[-16, 84], [34, 86]], look: [0.3, 0.8] })], [[-2.0 + k * 1.3, 0, 0.7], D(0, { mood: 'bored', lean: 0.24, nod: 0.18, feet: walk((t * 0.8 + 0.4) % 1, 60, 24), hands: [[-16, 84], [34, 86]], look: [0.3, 0.8] })]],
        emu_medal: [[[-1.12, 0, 0.8], D(1, k < 0.42 ? { mood: 'bored', hands: [[-30, 74], [104, -40]], look: [0.8, -0.5] } : { mood: 'bored', hands: [[-30, 74], [50, -76]], look: [0.8, -0.6], nod: 0.04 })], [[1.3, 0, 0.6], F({ mood: k > 0.5 ? 'happy' : 'calm', mouth: k > 0.5 ? 0.7 : 0, hands: k > 0.5 ? [[40 + 14 * heave, -10], [74 - 14 * heave, -10]] : [[-30, 74], [40, 74]], look: [0.7, -0.4] }), true]],
      };
      const who = cast[act] ?? [];
      men.forEach((m, i) => {
        const p = who[i];
        m.mesh.visible = !!p;
        if (!p) return;
        m.mesh.position.set(...p[0]);
        turnTo(m.mesh, cam);
        m.mesh.scale.x = p[2] ? -1 : 1;
        // Without his hat: drawn as the bare-headed worker in the same uniform.
        const bare = act === 'emu_hat' && k > 0.48;
        m.draw((c) => person(c, { ...still, t: t + i, ...p[1], bare } as Pose2));
      });
      if (act === 'emu_lookout') bush.position.set(-0.2, 0, 2.7);
    },
  };
}
