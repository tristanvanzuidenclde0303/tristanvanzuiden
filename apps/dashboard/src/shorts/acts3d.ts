import { doggy } from './dogs1';
import { crashes, stops } from './smart1';
import {
  BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { dancers, lisas, vasas, xerxes, years } from './tales1';
import { balls, hotels } from './hits1';
import { ellys, lifts } from './hits2';
import { ices } from './ice3d';
import { islands } from './island3d';
import { bears, cleos, davids, platos, potatoes } from './tales2';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SfAct } from '@sbos/types';
import { backdrop, Card, clamp, glide, mix, ramp, talk, TAU, turnTo, world, type Act, type ActScene, type Key } from './film3d';
import { atlas3d } from './map3d';
import { emus } from './emu3d';
import { moai } from './moai3d';
import { nero } from './nero3d';
import { rabbits } from './rabbits3d';
import { person, walk, type Ctx2, type Pose2 } from './people';
import { pisa } from './pisa3d';
import { box, canvas, ground, mat, pole, put, random, worldUv, type At } from './stage3d';

// ---- Egypt: a statue of 58 tonnes on a sledge ----
function sledge(): Act {
  const w = world({ sun: '#fff0cf', power: 4.4, from: [9, 15, 11], sky: '#cfe8ff', floor: '#c79a5e', fill: 1.7, fog: ['#f1dcb4', 34, 120] });
  const { scene, cam } = w;
  const sky3 = backdrop(scene);
  const sand = mat('#e6bd7c', 'earth', 1);
  ground(scene, sand).scale.set(4, 1, 4);
  const rnd = random(12);
  const far = new Group();
  scene.add(far);
  for (const [x, z, s] of [[-26, -58, 13], [-8, -66, 17], [15, -60, 9]]) put(far, worldUv(new ConeGeometry(s, s * 1.15, 4), 5), mat('#d9ab6a', 'stone', 1), [x, s * 0.56, z], false).rotation.y = 0.6;
  for (let i = 0; i < 12; i++) {
    const h = put(far, worldUv(new SphereGeometry(1, 32, 16), 0.5), mat(i % 2 ? '#dcb06c' : '#e9c386', 'earth', 1), [-50 + i * 9, -0.6, -24 - rnd() * 22], false);
    h.scale.set(9 + rnd() * 6, 1.6 + rnd() * 2.2, 6);
  }
  const palms = new Group();
  scene.add(palms);
  for (let i = 0; i < 9; i++) {
    const g = new Group();
    g.position.set(-14 + i * 6.5, 0, -8 - rnd() * 7);
    const h = 4 + rnd() * 2.4;
    pole(g, 0.2, h, mat('#8a6239', 'plank'), [0, 0, 0], 0.13, 10);
    for (let k = 0; k < 9; k++) {
      const leaf = put(g, new ConeGeometry(0.3, 2.5, 5), mat(k % 2 ? '#3f8f3c' : '#5caa46'), [Math.cos((k / 9) * TAU) * 0.95, h + 0.05, Math.sin((k / 9) * TAU) * 0.95]);
      leaf.scale.z = 0.3;
      leaf.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(Math.cos((k / 9) * TAU), -0.32, Math.sin((k / 9) * TAU)).normalize());
    }
    palms.add(g);
  }
  // The sledge; its front is at x = 0 of this group.
  const load = new Group();
  scene.add(load);
  const wood = mat('#8d5a30', 'plank');
  const rope = mat('#c9a468', 'plank');
  for (const z of [-1.25, 1.25]) {
    box(load, 6.2, 0.42, 0.42, wood, [-3, 0, z]);
    const nose = put(load, new CylinderGeometry(0.42, 0.42, 0.42, 20, 1, false, 0, Math.PI / 2), wood, [0.08, 0.42, z]);
    nose.rotation.set(Math.PI / 2, 0, 0);
  }
  for (let i = 0; i < 7; i++) box(load, 0.36, 0.2, 3.1, wood, [-0.35 - i * 0.88, 0.42, 0]);
  const stone = mat('#efd3a0', 'earth', 0.85);
  const gold = mat('#e2b13c', undefined, 0.45, 0.35);
  const blue = mat('#2f6fc0', undefined, 0.7);
  const S = (dx: number, dy: number, dz: number, at: At, m = stone) => put(load, new RoundedBoxGeometry(dx, dy, dz, 4, Math.min(dx, dy, dz) * 0.28), m, [at[0], at[1] + dy / 2, at[2]]);
  S(4.2, 0.45, 2.5, [-3.2, 0.62, 0]);
  S(2.3, 1.9, 2.2, [-3.95, 1.07, 0]);
  S(0.6, 2.6, 2.2, [-4.95, 1.07, 0]);
  for (const z of [-0.55, 0.55]) {
    S(0.72, 1.75, 0.74, [-2.35, 1.07, z]);
    S(1.15, 0.3, 0.74, [-2.1, 1.07, z]);
    S(2.4, 0.72, 0.8, [-3.2, 2.72, z]);
    S(1.6, 0.36, 0.42, [-2.95, 3.42, z * 1.15]);
    S(0.52, 1.6, 0.42, [-4, 3.5, z * 2.15]);
  }
  S(1.15, 2, 1.95, [-4, 3.35, 0]);
  S(1.2, 0.26, 2.0, [-4, 4.95, 0], gold);
  put(load, new SphereGeometry(0.82, 32, 24), stone, [-3.72, 6.1, 0]).scale.set(1, 1.05, 0.95);
  const wig = put(load, new SphereGeometry(1, 32, 24, 0, TAU, 0, 1.75), blue, [-3.95, 6.15, 0]);
  wig.scale.set(0.98, 0.98, 1.12);
  for (const z of [-0.93, 0.93]) (S(0.7, 1.5, 0.4, [-3.75, 4.75, z], blue), S(0.74, 0.12, 0.44, [-3.75, 5.0, z], gold), S(0.74, 0.12, 0.44, [-3.75, 5.35, z], gold));
  S(0.3, 0.75, 0.32, [-3.1, 4.9, 0], gold);
  // A calm face, painted on a card just in front of the head.
  const look = new Mesh(new PlaneGeometry(1.45, 1.35), new MeshBasicMaterial({ transparent: true, depthWrite: false, color: new Color(1.2, 1.2, 1.2), map: canvas(512, 480, (c) => {
    c.strokeStyle = c.fillStyle = '#1b1420';
    c.lineCap = 'round';
    for (const s of [-1, 1]) {
      const x = 256 + s * 98;
      c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(x, 200, 54, 34, 0, 0, TAU); c.fill(); c.lineWidth = 15; c.stroke();
      c.fillStyle = '#1b1420';
      c.beginPath(); c.arc(x, 200, 20, 0, TAU); c.fill();
      c.lineWidth = 17; c.beginPath(); c.moveTo(x + s * 52, 204); c.lineTo(x + s * 100, 218); c.stroke();
      c.beginPath(); c.moveTo(x - 58, 132); c.quadraticCurveTo(x, 100, x + 62, 136); c.stroke();
    }
    c.lineWidth = 13;
    c.beginPath(); c.moveTo(250, 214); c.quadraticCurveTo(288, 296, 236, 298); c.stroke();
    c.lineWidth = 16;
    c.beginPath(); c.moveTo(188, 362); c.quadraticCurveTo(256, 392, 324, 356); c.stroke();
  }) }));
  look.position.set(-2.86, 6.02, 0);
  look.rotation.y = Math.PI / 2;
  load.add(look);
  // Ropes that hold the statue.
  for (const x of [-4.4, -3.4]) for (const z of [-1.32, 1.32]) {
    const r = pole(load, 0.05, 3.0, rope, [x, 0.5, z], 0.05, 8);
    r.rotation.x = -Math.sign(z) * 0.18;
  }
  // The men: four ropes with 43 men each make 172.
  const crew = new Group();
  scene.add(crew);
  const LANES = [-2.5, -0.95, 0.95, 2.5];
  const styles = Array.from({ length: 12 }, () => new Card(new Group()));
  const men: { m: Mesh; row: number; lane: number }[] = [];
  for (let row = 0; row < 43; row++) LANES.forEach((z, lane) => {
    const m = styles[(row * 5 + lane * 3) % 12].copy(crew);
    m.position.set(3.9 + row * 0.98 + (lane % 2) * 0.4, 0, z);
    men.push({ m, row, lane });
  });
  const lines = LANES.map((z) => {
    const g = new Group();
    const a = new Vector3(0, 0.62, z * 0.42);
    const b = new Vector3(3.6, 1.12, z + 0.07);
    for (const [p, q] of [[a, b], [b, new Vector3(46, 1.12, z + 0.07)]] as const) {
      const r = new Mesh(new CylinderGeometry(0.045, 0.045, p.distanceTo(q), 8), rope);
      r.position.copy(p).lerp(q, 0.5);
      r.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), q.clone().sub(p).normalize());
      r.castShadow = true;
      g.add(r);
    }
    crew.add(g);
    return g;
  });
  const pourer = new Card(scene, [-260, -500, 760, 860], 1.7);
  const boss = new Card(scene, [-300, -520, 720, 600], 1.3);
  const pile = put(scene, worldUv(new SphereGeometry(1, 40, 24), 0.7), mat('#f0c888', 'earth', 1), [0, 0, 0]);
  const wet = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({ color: '#8d6236', roughness: 0.5, transparent: true, depthWrite: false }));
  wet.rotation.x = -Math.PI / 2;
  scene.add(wet);
  const mud = put(scene, new SphereGeometry(1, 40, 20), new MeshStandardMaterial({ color: '#6b4422', roughness: 0.22 }), [0, 0, 0], false);
  const drops = Array.from({ length: 26 }, (_, i) => put(scene, new SphereGeometry(0.05 + (i % 4) * 0.03, 10, 8), new MeshStandardMaterial({ roughness: 0.4 }), [0, 0, 0]));
  let now: { act: SfAct; dur: number; x: number } = { act: 'sledge_pour', dur: 3, x: 0 };

  const jug = (tilt: number) => (c: Ctx2) => {
    c.save();
    c.rotate(tilt);
    c.beginPath();
    c.moveTo(-26, -70); c.lineTo(26, -70); c.lineTo(20, -48); c.bezierCurveTo(70, -20, 54, 62, 0, 66); c.bezierCurveTo(-54, 62, -70, -20, -20, -48); c.closePath();
    c.fillStyle = '#d4703a'; c.fill();
    c.lineWidth = 12; c.strokeStyle = '#0d0a14'; c.stroke();
    c.beginPath(); c.moveTo(-50, 0); c.lineTo(50, 0); c.lineWidth = 11; c.strokeStyle = '#2f8cff'; c.stroke();
    c.restore();
  };
  /** The arm and jug of the man on the sledge, with the water that falls on the sand. */
  const pour = (c: Ctx2, t: number, p: Partial<Pose2>, flow: number) => {
    const hand: [number, number] = [84, 8 + Math.sin(t * 2.2) * 5];
    if (flow > 0) {
      const [sx, sy] = [hand[0] + 78, -248 + hand[1] + 10];
      const end = sy + (128 - sy) * Math.min(1, flow * 1.2);
      for (const [lw, col] of [[34, '#0d0a14'], [20, '#4db4ff'], [7, '#d4f1ff']] as const) {
        c.beginPath();
        c.moveTo(sx, sy);
        for (let i = 1; i <= 14; i++) {
          const y = mix(sy, end, i / 14);
          c.lineTo(sx + 26 * Math.sqrt(i / 14) + Math.sin(i * 1.3 - t * 22) * 4, y);
        }
        c.lineWidth = lw; c.lineCap = 'round'; c.strokeStyle = col; c.stroke();
      }
      if (flow > 0.8) for (let i = 0; i < 9; i++) {
        const q = (t * 2.6 + i / 9) % 1;
        c.beginPath(); c.arc(sx + 26 + (i - 4) * 24 * q, 128 - Math.sin(q * Math.PI) * (38 + (i % 3) * 20), 9 * (1 - q * 0.6), 0, TAU);
        c.fillStyle = '#6cc4ff'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#0d0a14'; c.stroke();
      }
    }
    person(c, { kit: 'pourer', mood: 'smug', feet: [[-26, 0], [30, 0]], hands: [[62, 44 + Math.sin(t * 2.2) * 5], hand], look: [0.6, 0.8], t, hold: jug(flow > 0 ? 1.25 : 0.05), lean: 0.06 + 0.02 * Math.sin(t * 2), nod: 0.04 * Math.sin(t * 3), ...p });
  };
  const KEYS: Partial<Record<SfAct, (x: number) => Key[]>> = {
    sledge_pour: (x) => [[0, [x + 4.4, 1.0, 4.2], [x + 0.35, 1.5, 0.3]], [0.42, [x + 6.6, 1.3, 6.6], [x, 1.9, 0]], [0.6, [x + 10.5, 1.5, 12.5], [x - 1.2, 3.2, 0]], [1, [x + 11.5, 1.8, 13.6], [x - 1.2, 3.4, 0]]],
    sledge_men: (x) => [[0, [x + 4.2, 6.3, 5.4], [x - 3.8, 6.7, 0]], [0.36, [x + 7.6, 7.2, 9], [x - 3, 5.1, 0]], [0.5, [x + 22, 5.4, 12], [x + 13, 0.4, 0]], [1, [x + 48, 5.2, 9.5], [x + 24, 0.2, -0.5]]],
    sledge_dry: (x) => [[0, [x + 4.6, 1.1, 13], [x + 2.4, 1.9, 0]], [0.45, [x + 2.6, 1.0, 9.6], [x + 1.7, 1.3, 0]], [1, [x + 2.4, 0.9, 9], [x + 2, 1.25, 0]]],
    sledge_boss: (x) => [[0, [x + 2.4, 1.9, 6.6], [x + 0.3, 1.75, 0]], [0.45, [x + 2, 1.8, 7.4], [x + 0.6, 1.6, 0]], [0.55, [x + 9.4, 1.3, 9.4], [x + 5.4, 1.1, 1]], [1, [x + 6.4, 1.1, 10.4], [x + 2.6, 1.2, 0]]],
    sledge_mud: (x) => [[0, [x + 4, 2.8, 11.5], [x + 1.3, 1.6, 0]], [1, [x + 2.2, 2.0, 8.6], [x + 1.3, 1.35, 0]]],
    sledge_slide: (x) => [[0, [x + 2.4, 0.7, 7.5], [x + 1.1, 1.2, 0]], [0.35, [x + 7, 0.9, 11], [x + 0.6, 2.1, 0]], [1, [x + 12.5, 1.4, 12.5], [x - 0.6, 3.0, 0]]],
    sledge_half: (x) => [[0, [x + 25, 6.5, 13], [x + 13, 0.3, 0]], [1, [x + 19, 6.2, 12], [x + 9, 0.8, 0]]],
    sledge_end: (x) => [[0, [x + 5, 1.7, 11], [x, 2.4, 0]], [0.5, [x + 4.2, 1.8, 4.1], [x + 0.45, 1.95, 0.35]], [1, [x + 3.5, 1.75, 3.5], [x + 0.45, 1.95, 0.35]]],
  };
  /** How far the statue has come: jerks in dry sand, smooth on wet sand. */
  const slid = (act: SfAct, t: number, k: number) => {
    if (act === 'sledge_dry') return 0.9 * ramp(k, 0, 0.35) + 0.05 * Math.sin(t * 9) * (1 - ramp(k, 0.2, 0.5));
    if (act === 'sledge_boss') return 0.03 * Math.sin(t * 13);
    if (act === 'sledge_mud') return 0.05 * Math.sin(t * 6);
    if (act === 'sledge_slide') return 0.35 * t + 1.5 * t * ramp(k, 0.1, 0.5);
    if (act === 'sledge_men') return 0.5 * t;
    return 0.85 * t;
  };
  return {
    scene,
    cam,
    look(t) {
      const k = t / now.dur;
      const x = slid(now.act, t, k);
      glide(cam, KEYS[now.act]!(x), k);
    },
    pose(act, t, dur) {
      const k = t / dur;
      const x = slid(act, t, k);
      now = { act, dur, x };
      this.look(t);
      const flight = act === 'sledge_men' || act === 'sledge_half';
      w.follow(flight ? cam.position.x - 9 : x + 1);
      sky3.position.x = cam.position.x;
      far.position.x = cam.position.x * 0.85;
      palms.position.x = Math.floor(x / 60) * 60;
      load.position.x = crew.position.x = x;
      const dry = act === 'sledge_dry' ? 0.12 + 0.88 * ramp(k, 0.1, 0.85) : act === 'sledge_boss' ? 1 + 0.45 * ramp(k, 0.1, 1) : 0;
      pile.visible = dry > 0;
      pile.position.set(x + 0.25 + dry * 0.35, -0.08, 0);
      pile.scale.set(0.5 + dry * 0.85, 0.15 + dry * 1.0, 1.9);
      const wetOn = ['sledge_pour', 'sledge_men', 'sledge_slide', 'sledge_half', 'sledge_end'].includes(act);
      wet.visible = wetOn;
      wet.position.set(x - 2, 0.02, 0);
      wet.scale.set(8.4, 3.4, 1);
      (wet.material as MeshStandardMaterial).opacity = 0.75;
      const mudIn = act === 'sledge_mud' ? ramp(k, 0.12, 0.4) : 0;
      mud.visible = mudIn > 0;
      mud.position.set(x + 1.4, 0, 0);
      mud.scale.set(4.2 * mudIn, 0.12, 3.2 * mudIn);
      load.position.y = -0.34 * ramp(mudIn, 0.5, 1);
      load.rotation.z = -0.05 * ramp(mudIn, 0.5, 1);
      const stuck = act === 'sledge_dry' ? ramp(k, 0.3, 0.6) : act === 'sledge_boss' || act === 'sledge_mud' ? 1 : 0;
      const speed = act === 'sledge_slide' ? 0.9 + 1.1 * ramp(k, 0.1, 0.5) : 1;
      styles.forEach((s, i) => s.draw((c) => {
        const shake = stuck * Math.sin(t * 21 + i * 2) * 3;
        const muddy = act === 'sledge_mud' && mudIn > 0.5;
        const phase = (t * (stuck ? 0.45 : speed) + i / 12) % 1;
        const glad = act === 'sledge_slide' && k > 0.3;
        person(c, {
          kit: 'puller', n: i, t, mood: muddy ? 'shock' : glad ? 'happy' : act === 'sledge_half' ? 'happy' : 'strain', mouth: glad ? 0.8 : 0,
          lean: (glad ? 0.2 : 0.42) + stuck * 0.16 + 0.03 * Math.sin(phase * TAU * 2), sink: 10 + stuck * 16 + 5 * Math.cos(phase * TAU * 2),
          feet: stuck ? [[-86 + shake, 0], [30 + 22 * Math.sin(t * 5 + i), 0]] : walk(phase), hands: [[34 + shake, 42], [66 + shake, 30]], look: [0.7, 0.3],
        });
      }));
      const gone = act === 'sledge_half' ? ramp(k, 0.3, 0.42) : 0;
      for (const { m, row, lane } of men) {
        const leaves = lane % 2 === 1;
        m.visible = !(leaves && gone > (row % 9) / 9) && Math.abs(m.position.x + x - cam.position.x) < 60;
        m.position.y = -0.12 * mudIn * Number(row < 4) + (leaves && gone ? 0.3 * Math.sin(gone * Math.PI) : 0);
        m.rotation.y = Math.atan2(cam.position.x - x - m.position.x, cam.position.z - m.position.z);
      }
      lines.forEach((l, i) => (l.visible = !(i % 2 && gone > 0.9)));
      const onSledge = wetOn || act === 'sledge_mud';
      pourer.mesh.visible = onSledge;
      if (onSledge) {
        pourer.mesh.position.set(x - 0.1, 0.62 + load.position.y, 0.55);
        turnTo(pourer.mesh, cam);
        const end = act === 'sledge_end';
        pourer.draw((c) => pour(c, t, act === 'sledge_mud'
          ? { mood: k < 0.32 ? 'happy' : 'shock', look: [0.4, 1], mouth: k < 0.32 ? 0 : 0.9 }
          : end ? { mood: 'smug', look: k > 0.45 ? [0.1, -0.1] : [0.5, 0.8], nod: k > 0.6 ? -0.1 : 0.03 } : {}, act === 'sledge_mud' ? 1 - ramp(k, 0.36, 0.44) : end ? 1 : 1));
      }
      const bossOn = act === 'sledge_boss' || act === 'sledge_mud' || act === 'sledge_end' || act === 'sledge_dry';
      boss.mesh.visible = bossOn;
      if (bossOn) {
        const top = act === 'sledge_boss';
        boss.mesh.position.set(top ? x - 0.3 : x + 1.2, top ? 0.62 : 0, top ? 0.3 : -3.4 + (act === 'sledge_end' ? 1.4 : 0));
        turnTo(boss.mesh, cam);
        const wave = Math.sin(t * 9);
        boss.draw((c) => person(c, {
          kit: 'boss', t, mood: act === 'sledge_end' ? 'shock' : 'angry', mouth: act === 'sledge_dry' || top ? talk(t) : 0.6, feet: [[-34, 0], [34, 0]], lean: 0.1 + 0.05 * wave,
          hands: act === 'sledge_end' ? [[-40, -90], [70, -92]] : [[-58, 50], [96, -58 + 40 * wave]], look: [0.6, 0.5],
          hold: act === 'sledge_end' ? undefined : (q) => { for (const [lw, col] of [[26, '#0d0a14'], [13, '#a9713a']] as const) (q.beginPath(), q.moveTo(-20, 40), q.lineTo(56, -140), (q.lineWidth = lw), (q.lineCap = 'round'), (q.strokeStyle = col), q.stroke()); },
        }));
      }
      drops.forEach((d, i) => {
        const splash = act === 'sledge_mud';
        const roll = act === 'sledge_dry' || act === 'sledge_boss';
        d.visible = (splash && k > 0.14 && k < 0.9) || roll;
        const q = splash ? ((t - 0.14 * dur) * 1.1 + i / 26) % 1 : (t * 0.9 + i / 26) % 1;
        const a = (i * 2.4) % TAU;
        if (splash) d.position.set(x + 1.3 + Math.cos(a) * q * 2.6, Math.max(0, Math.sin(q * Math.PI)) * (1 + (i % 5) * 0.28), Math.sin(a) * q * 2.4);
        else d.position.set(x + 0.6 + dry * (0.2 + q * 1.3), dry * 0.95 * (1 - q * q) + 0.02, Math.sin(i * 5.1) * 1.5);
        (d.material as MeshStandardMaterial).color.set(splash ? '#7a4f28' : '#f3cf93');
      });
    },
  };
}

// ---- the painting in the tomb ----
function tomb(): Act {
  const w = world({ sun: '#ffcf8a', power: 2.6, from: [-3, 5, 8], sky: '#e8c79a', floor: '#6a4526', fill: 1.5, fog: ['#3a2416', 14, 40] });
  const { scene, cam } = w;
  w.follow(0);
  box(scene, 16, 0.1, 16, mat('#b98a52', 'earth'), [0, -0.1, 3], false);
  // An own drawing in the manner of a wall painting: rows of men, a statue, and one man with a jug.
  const wall = canvas(2048, 1400, (c) => {
    c.fillStyle = '#ecd2a0';
    c.fillRect(0, 0, 2048, 1400);
    const rnd = random(3);
    for (let i = 0; i < 900; i++) (c.fillStyle = `rgb(${120 + rnd() * 80} ${80 + rnd() * 60} 40 / 0.07)`, c.beginPath(), c.arc(rnd() * 2048, rnd() * 1400, 4 + rnd() * 40, 0, TAU), c.fill());
    for (const [y, a] of [[24, '#2c6fa8'], [52, '#c0452c'], [1330, '#c0452c'], [1358, '#2c6fa8']] as const) (c.fillStyle = a, c.fillRect(0, y, 2048, 20));
    const man = (x: number, y: number, s: number, jug = false) => {
      c.save(); c.translate(x, y); c.scale(s, s);
      c.strokeStyle = c.fillStyle = '#8c3b20'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 11;
      const l = (p: number[]) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
      if (jug) (l([-6, 0, -6, -50]), l([10, 0, 8, -50]), l([2, -50, 2, -108]), l([2, -98, 40, -84]), l([2, -92, 38, -74]));
      else (l([-34, 0, -8, -46]), l([20, 0, 8, -26, -6, -46]), l([-6, -46, 22, -102]), l([20, -96, 50, -78]), l([18, -90, 46, -70]));
      const [hx, hy] = jug ? [4, -130] : [34, -122];
      c.beginPath(); c.arc(hx, hy, 17, 0, TAU); c.fill();
      c.fillStyle = '#241a1c'; c.beginPath(); c.arc(hx - 5, hy - 5, 17, 2.4, 5.8); c.fill();
      c.fillStyle = '#fff6e0'; c.beginPath(); c.moveTo(jug ? -14 : -24, jug ? -56 : -54); c.lineTo(jug ? 18 : 8, jug ? -60 : -58); c.lineTo(jug ? 22 : 12, -26); c.lineTo(jug ? -18 : -26, -24); c.fill();
      if (jug) { c.fillStyle = '#c0452c'; c.beginPath(); c.ellipse(54, -78, 13, 19, 1.1, 0, TAU); c.fill(); c.strokeStyle = '#2c7fc0'; c.lineWidth = 8; for (const d of [0, 11, 22]) l([66 + d * 0.5, -68, 74 + d, 8]); }
      c.restore();
    };
    for (let r = 0; r < 4; r++) {
      const y = 400 + r * 290;
      c.strokeStyle = '#8c3b20'; c.lineWidth = 7; c.beginPath(); c.moveTo(800, y - 84); c.lineTo(2048, y - 84); c.stroke();
      for (let i = 0; i < 12; i++) man(910 + i * 98, y, 1.35);
      c.fillStyle = '#c99a5a'; c.fillRect(840, y + 6, 1208, 7);
    }
    c.fillStyle = '#6d4526'; c.fillRect(90, 1190, 690, 46); c.beginPath(); c.moveTo(780, 1190); c.quadraticCurveTo(850, 1180, 860, 1130); c.lineTo(836, 1236); c.lineTo(780, 1236); c.fill();
    c.fillStyle = '#fbf0d2'; c.strokeStyle = '#8c3b20'; c.lineWidth = 9;
    for (const [x, y, a, b] of [[150, 1110, 500, 80], [180, 700, 90, 410], [270, 800, 250, 310], [500, 830, 90, 280], [270, 760, 320, 90], [270, 470, 190, 300]]) (c.beginPath(), c.rect(x, y, a, b), c.fill(), c.stroke());
    c.beginPath(); c.ellipse(380, 380, 88, 96, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#2c6fa8'; c.beginPath(); c.moveTo(440, 300); c.bezierCurveTo(330, 230, 250, 300, 264, 500); c.lineTo(350, 500); c.quadraticCurveTo(330, 380, 440, 330); c.fill(); c.stroke();
    c.fillStyle = '#241a1c'; c.beginPath(); c.ellipse(424, 376, 16, 9, 0, 0, TAU); c.fill();
    man(690, 1188, 1.9, true);
  });
  const paint = new Mesh(new PlaneGeometry(9.2, 6.3), new MeshStandardMaterial({ map: wall, roughness: 1 }));
  paint.position.set(0, 3.1, -1.6);
  paint.receiveShadow = true;
  scene.add(paint);
  box(scene, 14, 9, 0.2, mat('#c79a62', 'stone'), [0, 0, -1.75], false);
  const ring = new Mesh(new TorusGeometry(0.82, 0.055, 12, 60), new MeshBasicMaterial({ color: new Color('#ffd60a').multiplyScalar(1.5) }));
  ring.position.set(-1.42, 1.62, -1.5);
  scene.add(ring);
  const two = [new Card(scene, undefined, 1.3), new Card(scene, undefined, 1.3)];
  let dur = 4;
  return {
    scene, cam,
    look: (t) => glide(cam, [[0, [2.4, 2.4, 8.2], [0.9, 2.9, -1.6]], [0.5, [0.2, 2.1, 6.6], [-0.7, 2.2, -1.6]], [1, [-0.7, 1.9, 5.5], [-1.0, 1.85, -1.6]]], t / dur),
    pose(_act, t, d) {
      dur = d;
      this.look(t);
      const k = t / d;
      ring.scale.setScalar(Math.max(0.001, ramp(k, 0.4, 0.52)) * (1 + 0.05 * Math.sin(t * 7)));
      two[0].mesh.position.set(-2.1, 0, 0.3);
      two[1].mesh.position.set(-0.05, 0, 0.5);
      two[1].mesh.scale.x = -1;
      two[0].draw((c) => person(c, { kit: 'scholar', n: 0, t, mood: 'smug', mouth: k > 0.45 ? talk(t) : 0, feet: [[-28, 0], [28, 0]], hands: [[-40, 60], k > 0.4 ? [104, -36 + 5 * Math.sin(t * 6)] : [50, 60]], look: [0.6, -0.4], lean: 0.05, nod: 0.05 * Math.sin(t * 5) }));
      two[1].draw((c) => person(c, { kit: 'scholar', n: 1, t, mood: k > 0.6 ? 'happy' : 'calm', feet: [[-28, 0], [28, 0]], hands: [[30, 40], [44, 20 + 4 * Math.sin(t * 3)]], look: [0.7, -0.4], nod: k > 0.55 ? 0.12 * Math.abs(Math.sin(t * 7)) : 0 }));
    },
  };
}

// ---- inside the sand: dry grains roll away, wet grains hold on ----
function grains(): Act {
  const w = world({ sun: '#fff0cf', power: 4.2, from: [-5, 10, 9], sky: '#d6ebff', floor: '#c79a5e', fill: 1.9, fog: ['#f1dcb4', 30, 90] });
  const { scene, cam } = w;
  w.follow(0);
  backdrop(scene);
  for (let i = 0; i < 6; i++) put(scene, new SphereGeometry(1, 32, 16), mat('#e2b877', 'earth', 1), [-26 + i * 11, -3, -28 - (i % 2) * 7], false).scale.set(13, 5, 7);
  const R = 0.27;
  const spots: [number, number, number, number][] = [];
  const rnd = random(8);
  for (let z = 0; z < 4; z++) for (let y = 0; y < 11; y++) for (let x = 0; x < 30; x++) spots.push([-7.5 + (x + (y % 2) / 2 + (z % 2) / 4) * R * 1.98, -0.2 - y * R * 1.72, 0.6 - z * R * 1.8, rnd()]);
  const sand = new InstancedMesh(new SphereGeometry(R, 20, 14), new MeshStandardMaterial({ roughness: 0.72 }), spots.length);
  sand.castShadow = sand.receiveShadow = true;
  sand.frustumCulled = false;
  const tones = ['#f2c987', '#e4b26a', '#f8daa4', '#d79f58', '#eec07a'];
  spots.forEach((_, i) => sand.setColorAt(i, new Color(tones[i % 5])));
  scene.add(sand);
  const near = spots.map((s, i) => [s, i] as const).filter(([s]) => s[2] > 0.5);
  const pairs: [number, number][] = [];
  for (const [a, i] of near) for (const [b, j] of near) if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < R * 2.15) pairs.push([i, j]);
  const water = new InstancedMesh(new CylinderGeometry(R * 0.34, R * 0.34, 1, 14), new MeshStandardMaterial({ color: '#2f9cff', roughness: 0.12, emissive: '#1168c8', emissiveIntensity: 0.7 }), pairs.length);
  water.frustumCulled = false;
  scene.add(water);
  const run = new Group();
  scene.add(run);
  const wood = mat('#8d5a30', 'plank');
  box(run, 9, 1.5, 2.6, wood, [-4.9, 0.08, -0.3]);
  const nose = put(run, new CylinderGeometry(1.5, 1.5, 2.6, 32, 1, false, 0, Math.PI / 2), wood, [-0.4, 1.58, -0.3]);
  nose.rotation.x = Math.PI / 2;
  box(run, 5, 6, 2.4, mat('#efd3a0', 'earth', 0.85), [-6.2, 1.58, -0.3]);
  const arrows = [0, 1].map(() => {
    const g = new Group();
    const m = new MeshBasicMaterial({ color: new Color('#5bd94a').multiplyScalar(1.3), fog: false });
    put(g, new BoxGeometry(1.5, 0.34, 0.2), m, [0, 0, 0], false);
    put(g, new ConeGeometry(0.46, 0.85, 4), m, [1.1, 0, 0], false).rotation.set(0, 0, -Math.PI / 2);
    scene.add(g);
    return g;
  });
  const rain = Array.from({ length: 16 }, () => put(scene, new SphereGeometry(0.17, 14, 10), water.material as MeshStandardMaterial, [0, 0, 0]));
  const [m, q, one, p0, p1, up] = [new Matrix4(), new Quaternion(), new Vector3(1, 1, 1), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
  let now = { act: 'grains_wet' as SfAct, dur: 4 };
  return {
    scene, cam,
    look(t) {
      const k = t / now.dur;
      glide(cam, now.act === 'grains_wet' ? [[0, [1.2, 1.6, 12], [0.1, 0.5, 0]], [0.45, [0.9, -0.3, 6.2], [0.9, -0.55, 0]], [1, [0.5, -0.4, 5.2], [0.8, -0.65, 0]]] : [[0, [2, 1.2, 10], [0.4, 0.4, 0]], [1, [3.4, 1.6, 12], [1.4, 0.7, 0]]], k);
    },
    pose(act, t, dur) {
      now = { act, dur };
      this.look(t);
      const k = t / dur;
      const wet = act === 'grains_wet' ? ramp(k, 0.18, 0.55) : act === 'grains_firm' ? 1 : 0;
      const push = act === 'grains_dry' ? 2.2 * ramp(k, 0, 1) : act === 'grains_firm' ? 4.6 * ramp(k, 0.12, 1) : 0.02 * Math.sin(t * 8) * (1 - wet);
      const x0 = -1.4 + push;
      run.position.x = x0;
      const heap = act === 'grains_dry' ? 0.3 + 1.9 * ramp(k, 0, 0.9) : act === 'grains_wet' ? 1.4 * (1 - ramp(k, 0, 0.2)) : 0;
      const at = spots.map(([x, y, z, r], i) => {
        const d = x - (x0 + 0.8);
        const deep = clamp(1 + (y + 0.2) / 1.6);
        const bump = heap * Math.exp(-((d - 0.7) ** 2) / 1.5) * deep;
        const loose = act === 'grains_dry' ? 0.05 * Math.sin(t * 14 + i) * deep * Number(d > -0.4 && d < 3) : 0;
        const under = d < 0.5 ? -0.32 * deep * (1 - wet) * ramp(0.5 - d, 0, 0.6) : 0;
        return [x + bump * 0.35 * (r - 0.2) + loose, y + bump + under + loose, z + bump * 0.2 * (r - 0.5)] as At;
      });
      at.forEach((a, i) => sand.setMatrixAt(i, m.compose(p0.set(...a), q.identity(), one)));
      sand.instanceMatrix.needsUpdate = true;
      pairs.forEach(([i, j], n) => {
        const on = clamp(wet * 2.2 - (-at[i][1] / 5 + (n % 7) * 0.06)) * (act === 'grains_wet' || act === 'grains_firm' ? 1 : 0);
        p0.set(...at[i]);
        p1.set(...at[j]);
        const l = p0.distanceTo(p1);
        q.setFromUnitVectors(up, p1.clone().sub(p0).normalize());
        water.setMatrixAt(n, m.compose(p0.lerp(p1, 0.5).add(new Vector3(0, 0, 0.12)), q, new Vector3(on || 0.0001, l * 0.7, on || 0.0001)));
      });
      water.instanceMatrix.needsUpdate = true;
      rain.forEach((d, i) => {
        const f = (t * 1.5 + i / 16) % 1;
        d.visible = act === 'grains_wet' && k < 0.5;
        d.position.set(0.3 + ((i * 7) % 16) * 0.21, 3.6 - 3.6 * f * f - 0.2, 0.7);
      });
      arrows[0].visible = act !== 'grains_wet';
      arrows[0].position.set(x0 - 2.6 + 0.16 * Math.sin(t * 7), 2.5, 1.5);
      arrows[1].visible = false;
    },
  };
}

// ---- the Alps, summer of 1866 ----
function goat(c: Ctx2, t: number) {
  const ink = '#0d0a14';
  const part = (col: string, path: () => void, lw = 11) => (c.beginPath(), path(), (c.fillStyle = col), c.fill(), (c.lineWidth = lw), (c.lineJoin = 'round'), (c.strokeStyle = ink), c.stroke());
  walk(t * 1.4, 22, 14).concat(walk(t * 1.4 + 0.25, 22, 14)).forEach(([x, y], i) => part('#efe8da', () => c.roundRect((i < 2 ? -62 : 42) + x - 9, -76 + y, 18, 76, 8)));
  part('#fffaf0', () => c.ellipse(-8, -108, 92, 52, 0, 0, TAU));
  part('#fffaf0', () => (c.moveTo(-96, -128), c.lineTo(-128, -160), c.lineTo(-88, -152), c.closePath()));
  c.save();
  c.translate(98, -168);
  c.rotate(0.06 * Math.sin(t * 6));
  part('#b98a52', () => (c.moveTo(-18, -30), c.quadraticCurveTo(-46, -84, -86, -64), c.quadraticCurveTo(-50, -52, 2, -26), c.closePath()));
  part('#fffaf0', () => c.ellipse(8, 0, 54, 38, 0.3, 0, TAU));
  part('#efe8da', () => (c.moveTo(20, 32), c.lineTo(26, 74), c.lineTo(42, 34), c.closePath()), 9);
  part('#fff', () => c.ellipse(8, -10, 13, 15, 0, 0, TAU), 7);
  part(ink, () => c.arc(12, -8, 5, 0, TAU), 1);
  c.beginPath(); c.moveTo(36, 16 + 5 * Math.sin(t * 16)); c.lineTo(58, 12); c.lineWidth = 7; c.stroke();
  c.restore();
}
function alps(): Act {
  const w = world({ sun: '#fff2d4', power: 4.2, from: [-8, 13, 11], sky: '#cfe6ff', floor: '#6f9a55', fill: 1.8, fog: ['#c6def2', 30, 125] });
  const { scene, cam, sun, fill } = w;
  const day = backdrop(scene);
  // Mountains: layers of folded ridges, green below, rock above, snow on top.
  const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x: number, y: number) => {
    const [a, b] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - a, y - b].map((q) => q * q * (3 - 2 * q));
    return mix(mix(hash(a, b), hash(a + 1, b), u), mix(hash(a, b + 1), hash(a + 1, b + 1), u), v);
  };
  const ridge = (x: number, y: number) => { let [h, a, f] = [0, 0.5, 1]; for (let i = 0; i < 6; i++) { h += a * (1 - Math.abs(noise(x * f, y * f) * 2 - 1)); a *= 0.48; f *= 2.1; } return h; };
  const g = new PlaneGeometry(190, 74, 300, 120).toNonIndexed();
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  const cols = new Float32Array(p.count * 3);
  const tall = (x: number, z: number) => { const d = clamp((-z - 6) / 50); return Math.max(0, ridge(x * 0.045 + 7, z * 0.06 + 3) ** 2.1 * 34 * d ** 0.8 - 1.2); };
  for (let i = 0; i < p.count; i++) { const [x, z] = [p.getX(i), p.getZ(i) - 43]; p.setY(i, tall(x, z)); p.setZ(i, z); }
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  const col = new Color();
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const jag = hash(i, 3) * 2.4;
    col.set(y + jag > 13.5 && n.getY(i) > 0.35 ? '#ffffff' : y + jag > 7 ? (hash(i, 9) > 0.5 ? '#8b93a6' : '#767e93') : hash(i, 5) > 0.5 ? '#6fae4c' : '#5f9c44');
    for (let j = 0; j < 3; j++) cols.set([col.r, col.g, col.b], (i + j) * 3);
  }
  g.setAttribute('color', new BufferAttribute(cols, 3));
  const land = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  land.receiveShadow = true;
  scene.add(land);
  ground(scene, mat('#76b04d', 'earth', 1)).scale.set(3, 1, 1);
  const road = new Mesh(new PlaneGeometry(240, 3.4), new MeshStandardMaterial({ color: '#d8b985', roughness: 1, map: mat('#d8b985', 'earth').map }));
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.015;
  road.receiveShadow = true;
  scene.add(road);
  const rnd = random(4);
  for (let i = 0; i < 46; i++) {
    const [x, z, s] = [-50 + rnd() * 110, -3.4 - rnd() * 10, 0.8 + rnd()];
    pole(scene, 0.1 * s, 0.6 * s, mat('#5c4026'), [x, 0, z], 0.08 * s, 7);
    for (let k = 0; k < 3; k++) put(scene, new ConeGeometry((0.8 - k * 0.2) * s, 1.15 * s, 9), mat(i % 2 ? '#2f6b3d' : '#3c7d45'), [x, (1 + k * 0.66) * s, z]);
  }
  for (let i = 0; i < 90; i++) put(scene, new SphereGeometry(0.06, 8, 6), mat(['#fff', '#ffd94a', '#f27aa0'][i % 3]), [-40 + rnd() * 90, 0.08, 2 + rnd() * 3.4], false);
  for (let i = 0; i < 16; i++) put(scene, new SphereGeometry(0.3 + rnd() * 0.4, 7, 5), mat('#99a0ae', 'stone'), [-40 + rnd() * 90, 0.05, rnd() < 0.5 ? -2.6 : 2.4 + rnd()]);
  // The post on the pass.
  const post = new Group();
  scene.add(post);
  box(post, 2.6, 1.9, 2, mat('#b57b45', 'plank'), [-3.1, 0, -3.2]);
  for (const s of [-1, 1]) { const r = box(post, 1.95, 0.14, 2.6, mat('#7c8494', 'plank'), [-3.1 + s * 0.75, 2.2, -3.2]); r.rotation.z = -s * 0.62; }
  box(post, 0.7, 1.35, 0.1, mat('#4b3120'), [-3.1, 0, -2.18]);
  for (let i = 0; i < 8; i++) { const r = pole(post, 0.09, 0.55, mat(i % 2 ? '#fff' : '#d8443c'), [0.85 + i * 0.55, 0.9, -0.5], 0.09, 12); r.rotation.z = Math.PI / 2; r.position.y = 1.05; }
  box(post, 0.28, 1.3, 0.28, mat('#4b3120'), [0.6, 0, -0.5]);
  pole(post, 0.05, 3.6, mat('#e8e2d2'), [-1.5, 0, -2.2], 0.05, 10);
  const flagMat = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.9, map: canvas(120, 80, (c) => { c.fillStyle = '#1f3f94'; c.fillRect(0, 0, 120, 40); c.fillStyle = '#d02a34'; c.fillRect(0, 40, 120, 40); }) });
  const cloth = () => new Mesh(new PlaneGeometry(1.3, 0.86, 14, 1), flagMat);
  const flags = [cloth(), cloth()];
  flags[0].position.set(-0.82, 3.1, -2.2);
  post.add(flags[0]);
  scene.add(flags[1]);
  const staff = pole(scene, 0.035, 2.7, mat('#a9713a'), [0, 0, 0], 0.035, 8);
  const types = Array.from({ length: 8 }, () => new Card(new Group(), undefined, 1));
  const troop = Array.from({ length: 80 }, (_, i) => types[(i * 3) % 8].copy(scene));
  const captain = new Card(scene, [-300, -500, 720, 560], 1.5);
  const friend = new Card(scene, [-300, -500, 660, 560], 1.6);
  const kid = new Card(scene, [-180, -280, 400, 300], 1.4);
  const rifle = (c: Ctx2) => { for (const [lw, s, a] of [[24, '#0d0a14', 0], [12, '#8a5a34', 0], [8, '#aeb6c4', 1]] as const) (c.beginPath(), c.moveTo(a ? 2 : -10, a ? -60 : 70), c.lineTo(20, -150), (c.lineWidth = lw), (c.lineCap = 'round'), (c.strokeStyle = s), c.stroke()); };
  const bread = (c: Ctx2) => { c.save(); c.rotate(-0.5); c.beginPath(); c.roundRect(-20, -26, 130, 46, 23); c.fillStyle = '#d8953f'; c.fill(); c.lineWidth = 11; c.strokeStyle = '#0d0a14'; c.stroke(); c.beginPath(); for (const x of [16, 44, 72]) (c.moveTo(x, -14), c.lineTo(x + 14, 8)); c.lineWidth = 7; c.strokeStyle = '#8a5522'; c.stroke(); c.restore(); };
  let now = { act: 'alps_march' as SfAct, dur: 4 };
  const KEYS: Partial<Record<SfAct, (t: number) => Key[]>> = {
    alps_march: (t) => [[0, [6.4 + t * 0.9, 1.0, 5.4], [2.4 + t * 0.9, 1.4, 0]], [0.4, [8 + t * 0.9, 1.5, 7], [1.6 + t * 0.9, 1.7, -0.4]], [1, [9 + t * 0.9, 4.4, 11], [-1.6 + t * 0.9, 1.5, -0.6]]],
    alps_wait: () => [[0, [2.6, 1.3, 9.6], [0, 1.9, -0.5]], [1, [0.6, 1.5, 7.6], [0, 1.6, -0.5]]],
    alps_goat: () => [[0, [1.2, 1.1, 5.2], [0.45, 1.3, 0]], [0.4, [0.7, 1.15, 6], [0.5, 1.2, 0]], [1, [0.7, 1.05, 6.8], [0.75, 1.15, 0]]],
    alps_count: () => [[0, [-2.6, 1.5, 5], [-3.4, 1.5, 0]], [0.74, [1.6, 1.45, 4.7], [1.0, 1.5, 0]], [0.88, [3.7, 1.55, 3.9], [3.55, 1.6, 0]], [1, [3.9, 1.6, 3.5], [3.6, 1.62, 0]]],
    alps_who: () => [[0, [0.7, 1.5, 4.6], [0, 1.45, 0]], [1, [-0.4, 1.5, 4.0], [0, 1.45, 0]]],
    alps_home: () => [[0, [0.4, 1.4, 4.6], [0, 1.5, 0]], [0.5, [0, 2.2, 8.4], [0, 1.9, -0.6]], [1, [-0.8, 3.2, 10.6], [0, 2.3, -1]]],
  };
  return {
    scene, cam,
    look: (t) => glide(cam, KEYS[now.act]!(t), t / now.dur),
    pose(act, t, dur) {
      now = { act, dur };
      this.look(t);
      const k = t / dur;
      w.follow(act === 'alps_march' ? t * 0.9 : 0);
      day.position.x = cam.position.x;
      post.visible = act === 'alps_wait' || act === 'alps_goat';
      // Days fly by while nothing happens.
      const fast = act === 'alps_wait' ? (k * 3) % 1 : -1;
      const light = fast < 0 ? 1 : 0.16 + 0.84 * Math.max(0, Math.sin(fast * Math.PI));
      sun.intensity = 4.2 * light;
      fill.intensity = 0.7 + 1.1 * light;
      sun.position.x = fast < 0 ? sun.position.x : mix(-15, 15, fast);
      (day.material as MeshBasicMaterial).color.setScalar(0.18 + 0.82 * light);
      const dim = 0.5 + 0.78 * light;
      for (const x of [...types, captain, friend, kid]) (x.mesh.material as MeshBasicMaterial).color.setRGB(dim, dim, 0.12 + dim * 0.92);
      types.forEach((s, i) => s.draw((c) => {
        const phase = (t * 1.15 + (i % 2) * 0.5) % 1;
        const cheer = act === 'alps_home';
        const other = act === 'alps_count' && k > 0.84;
        const bored = act === 'alps_wait' || act === 'alps_goat';
        person(c, act === 'alps_march'
          ? { kit: 'soldier', n: i, t, mood: i % 3 ? 'happy' : 'calm', feet: walk(phase, 52, 34), sink: 4 * Math.cos(phase * TAU * 2), lean: 0.05, hands: [[Math.sin(phase * TAU) * 46, 70], [38, 26]], hold: rifle, look: [0.6, 0] }
          : cheer ? { kit: 'soldier', n: i, t, mood: 'happy', mouth: 0.8, feet: [[-26, -Math.max(0, Math.sin(t * 9 + i)) * 26], [26, -Math.max(0, Math.sin(t * 9 + i)) * 26]], sink: -Math.max(0, Math.sin(t * 9 + i)) * 26, hands: [[-52, -92 + 14 * Math.sin(t * 11 + i)], [60, -96 + 14 * Math.sin(t * 12 + i)]] }
          : { kit: 'soldier', n: i, t, mood: other ? 'shock' : bored ? 'bored' : 'calm', feet: [[-24, 0], [24, 0]], hands: [[-30, 78], [40, 30 + (bored ? 12 : 0)]], hold: rifle, nod: bored ? 0.12 + 0.08 * Math.sin(t * 1.3 + i) : 0, look: other ? [1, 0] : act === 'alps_count' ? [-0.4, 0] : [0.3, 0.2], mouth: other ? 0.6 : 0 });
      }));
      troop.forEach((m, i) => {
        m.scale.x = 1;
        if (act === 'alps_march') m.position.set(0.6 - Math.floor(i / 2) * 0.92 + t * 0.9, 0, i % 2 ? 0.42 : -0.5);
        else if (act === 'alps_count') m.position.set(2.45 - (i % 22) * 0.86, 0, -0.75 * Math.floor(i / 22));
        else if (act === 'alps_home') m.position.set((i % 2 ? 1 : -1) * (1.05 + Math.floor((i % 12) / 2) * 0.88), 0, -0.2 - Math.floor(i / 12) * 0.8);
        else m.position.set([-1.25, 1.35, -0.35][i] ?? 0, 0, [0.1, 0.3, -1.3][i] ?? 0);
        m.visible = act === 'alps_who' ? false : act === 'alps_wait' || act === 'alps_goat' ? i < 3 && !(act === 'alps_goat' && i < 2) : act === 'alps_home' ? i < 48 : true;
        turnTo(m, cam);
      });
      staff.visible = flags[1].visible = act === 'alps_march' || act === 'alps_home';
      const fx = act === 'alps_march' ? 3.15 + t * 0.9 : -0.9;
      staff.position.set(fx, 1.9, act === 'alps_march' ? 0.1 : -0.5);
      flags[1].position.set(fx - 0.66, 2.8, staff.position.z);
      flags.forEach((f, s) => {
        const v = f.geometry.getAttribute('position');
        for (let i = 0; i < v.count; i++) { const q = s ? 0.65 - v.getX(i) : v.getX(i) + 0.65; v.setZ(i, 0.13 * q * Math.sin(q * 5 - t * 8)); }
        v.needsUpdate = true;
      });
      const showCap = ['alps_march', 'alps_count', 'alps_goat', 'alps_home'].includes(act);
      captain.mesh.visible = showCap;
      if (showCap) {
        const going = act === 'alps_count' ? mix(-3.5, 1.45, ramp(k, 0, 0.74)) : 0;
        captain.mesh.position.set(act === 'alps_march' ? 3.0 + t * 0.9 : act === 'alps_count' ? going : act === 'alps_home' ? -0.95 : 0.1, 0, act === 'alps_count' ? 1.0 : act === 'alps_home' ? 0.5 : 0.1);
        turnTo(captain.mesh, cam);
        const beat = (t * 2.4) % 1;
        captain.draw((c) => person(c, act === 'alps_march'
          ? { kit: 'captain', t, mood: 'smug', feet: walk((t * 1.15) % 1, 56, 40), lean: -0.04, hands: [[24, 34], [40, 34]], look: [0.6, -0.1], sink: 4 * Math.cos(t * 1.15 * TAU * 2) }
          : act === 'alps_count' ? { kit: 'captain', t, mood: k > 0.8 ? 'shock' : 'calm', mouth: k > 0.8 ? 0.9 : talk(t), feet: k < 0.74 ? walk((t * 1.5) % 1, 44, 24) : [[-28, 0], [28, 0]], hands: [[-30, 74], k > 0.8 ? [100, -30] : [92, -22 + 26 * Math.sin(beat * TAU)]], look: [0.9, 0], lean: k > 0.8 ? -0.12 : 0.05 }
          : act === 'alps_goat' ? { kit: 'captain', t, mood: k < 0.45 ? 'angry' : 'bored', feet: [[-28, 0], [30, 0]], hands: k < 0.45 ? [[66, -36], [86, -40]] : [[-30, 76], [40, 76]], look: [0.9, k < 0.45 ? 0 : 0.6],
              hold: k < 0.45 ? (q) => { q.save(); q.rotate(-0.1); for (const [x, a, h, s] of [[-26, 62, 34, '#c99a3b'], [36, 58, 26, '#8a5a34'], [92, 42, 38, '#c99a3b']] as const) (q.beginPath(), q.rect(x, -h / 2 - 12, a, h), (q.fillStyle = s), q.fill(), (q.lineWidth = 10), (q.strokeStyle = '#0d0a14'), q.stroke()); q.restore(); } : undefined }
          : { kit: 'captain', t, mood: 'happy', mouth: 0.8, feet: [[-28, 0], [28, 0]], hands: [[-60, -80 + 10 * Math.sin(t * 10)], [92, 6]], look: [0.5, 0] }));
      }
      const guest = act === 'alps_count' || act === 'alps_who' || act === 'alps_home';
      friend.mesh.visible = guest;
      if (guest) {
        friend.mesh.position.set(act === 'alps_count' ? 3.55 : 0, act === 'alps_home' ? Math.max(0, Math.sin(t * 7)) * 0.12 : 0, act === 'alps_home' ? 0.6 : 0.1);
        turnTo(friend.mesh, cam);
        const officer = act === 'alps_who' && k > 0.51 && k < 0.84;
        const shrug = act === 'alps_who' && k >= 0.84;
        friend.draw((c) => person(c, { kit: officer ? 'captain' : 'friend', t, mood: 'happy', mouth: shrug ? 0 : 0.75, feet: [[-30, 0], [30, 0]], nod: 0.07 * Math.sin(t * 6), look: [0, 0],
          hands: officer ? [[-34, 72], [52, -84]] : shrug ? [[-92, 6], [100, 4]] : [[-74, -74 + 30 * Math.sin(t * 12)], [62, 34]], hold: officer || shrug ? undefined : bread }));
      }
      kid.mesh.visible = act === 'alps_goat';
      if (kid.mesh.visible) {
        kid.mesh.position.set(mix(4.6, 1.45, ramp(k, 0.3, 0.72)), 0, 0.75);
        turnTo(kid.mesh, cam);
        kid.mesh.scale.x = -1;
        kid.draw((c) => goat(c, k < 0.75 ? t : t * 0.05));
      }
    },
  };
}

const MAKERS: [string, () => Act][] = [['sledge', sledge], ['tomb', tomb], ['grains', grains], ['alps', alps], ['map', atlas3d], ['moai', moai], ['nero', nero], ['pisa', pisa], ['rabbit', rabbits], ['emu', emus],
  ['lisa', lisas], ['dance', dancers], ['xerxes', xerxes], ['vasa', vasas], ['year', years], ['plato', platos], ['cleo', cleos], ['david', davids], ['potato', potatoes], ['bear', bears], ['island', islands], ['ice', ices], ['balls', balls], ['hotel', hotels], ['rope', lifts], ['elly', ellys], ['dog', doggy], ['crash', crashes], ['stop', stops]];
const made = new Map<string, Act>();
/** The world of an act, posed for this moment. */
export function actAt(act: SfAct, t: number, dur: number, scene: ActScene): Act {
  const [name, make] = MAKERS.find(([n]) => act.startsWith(`${n}_`))!;
  if (!made.has(name)) made.set(name, make());
  const w = made.get(name)!;
  w.pose(act, t, dur, scene);
  return w;
}
