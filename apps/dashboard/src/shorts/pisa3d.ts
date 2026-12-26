import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { SfAct } from '@sbos/types';
import { backdrop, Card, glide, mix, ramp, talk, TAU, turnTo, world, type Act, type Key } from './film3d';
import { person, walk, type Ctx2, type Pose2 } from './people';
import { box, canvas, mat, pole, put, random, worldUv, type At } from './stage3d';

const INK = '#0d0a14';
const stick = (c: Ctx2, col: string, w: number, ...p: [number, number][]) => { for (const [lw, s] of [[w + 11, INK], [w, col]] as const) (c.beginPath(), p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))), (c.lineWidth = lw), (c.lineJoin = c.lineCap = 'round'), (c.strokeStyle = s), c.stroke()); };
const camera = (c: Ctx2) => { c.lineWidth = 9; c.strokeStyle = INK; for (const [col, f] of [['#3a3f4c', () => c.roundRect(-36, -26, 72, 50, 9)], ['#8fd2f7', () => c.arc(0, 0, 16, 0, TAU)]] as const) (c.beginPath(), f(), (c.fillStyle = col), c.fill(), c.stroke()); };

/** The tower of Pisa with the ground cut open in front of it, so you see what happens underneath. */
export function pisa(): Act {
  const w = world({ sun: '#fff1d2', power: 4.2, from: [-10, 15, 12], sky: '#d2e8ff', floor: '#bdb389', fill: 1.75, fog: ['#d3e8f4', 45, 140] });
  const { scene, cam } = w;
  w.follow(0);
  const sky = backdrop(scene);
  // The lawn stops at the cut; below it you see the layers.
  const CUT = 2.5;
  put(scene, worldUv(new BoxGeometry(160, 0.1, 80)), mat('#7fbf4d', 'earth', 1), [0, -0.05, CUT - 40], false);
  const layers = canvas(2048, 1024, (c) => {
    const rnd = random(17);
    const bands: [number, string][] = [[0, '#8a5a34'], [70, '#e0b66e'], [330, '#8d8272'], [640, '#6f675c'], [1024, '#000']];
    for (let i = 0; i < 4; i++) {
      c.fillStyle = bands[i][1];
      c.beginPath();
      c.moveTo(0, 1024);
      for (let x = 0; x <= 2048; x += 32) c.lineTo(x, bands[i][0] + (i ? 14 * Math.sin(x * 0.006 + i * 2) + 7 * Math.sin(x * 0.021 + i) : 0));
      c.lineTo(2048, 1024);
      c.fill();
    }
    for (let i = 0; i < 1500; i++) {
      const y = 80 + rnd() * 920;
      c.fillStyle = `rgb(${y < 330 ? '120 80 30' : '40 36 32'} / ${0.1 + rnd() * 0.2})`;
      c.beginPath();
      c.ellipse(rnd() * 2048, y, 3 + rnd() * 9, 2 + rnd() * 5, 0, 0, TAU);
      c.fill();
    }
  });
  const soil = new Mesh(new PlaneGeometry(36, 18), new MeshStandardMaterial({ map: layers, roughness: 1 }));
  soil.position.set(0, -9, CUT + 0.006);
  soil.receiveShadow = true;
  scene.add(soil);
  const plaza = put(scene, new CylinderGeometry(3.3, 3.3, 0.06, 60), mat('#e8dcc2', 'stone'), [0, 0.02, -0.9], false);
  // The cathedral behind, and trees.
  const white = mat('#f3ecdc', 'plaster', 0.8);
  const tile = mat('#c9764a', 'plank', 0.95);
  box(scene, 17, 6, 8, white, [-12, 0, -21]);
  const roof = put(scene, new CylinderGeometry(4.7, 4.7, 17.4, 3, 1), tile, [-12, 7.4, -21]);
  roof.rotation.set(0, 0, Math.PI / 2);
  roof.scale.set(0.72, 1, 1);
  put(scene, new SphereGeometry(3, 32, 20, 0, TAU, 0, Math.PI / 2), mat('#b9c4c4'), [-15, 8.4, -21]);
  for (let i = 0; i < 9; i++) box(scene, 0.8, 2.6, 0.1, mat('#8f8878'), [-19 + i * 1.75, 1.2, -16.95]);
  const rnd = random(9);
  for (let i = 0; i < 16; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * (7 + rnd() * 16) + (i % 2 ? 4 : 0), -14 - rnd() * 18];
    pole(scene, 0.2, 2.2, mat('#6d4a2c'), [x, 0, z], 0.15, 8);
    put(scene, new SphereGeometry(1.7 + rnd(), 14, 10), mat(i % 3 ? '#4d8f45' : '#63a552'), [x, 3.4, z]).scale.y = 0.8;
  }

  // ---- the tower: eight floors that can bend ----
  const R = 1.5;
  const H = 1.12;
  const arches = canvas(1024, 256, (c) => {
    c.fillStyle = '#f7f0e0';
    c.fillRect(0, 0, 1024, 256);
    c.fillStyle = '#d9cdb4';
    c.fillRect(0, 0, 1024, 20);
    for (let i = 0; i < 16; i++) {
      const x = i * 64 + 32;
      c.fillStyle = '#7f745f';
      c.beginPath();
      c.moveTo(x - 21, 240); c.lineTo(x - 21, 96); c.arc(x, 96, 21, Math.PI, 0); c.lineTo(x + 21, 240);
      c.fill();
      c.lineWidth = 6; c.strokeStyle = '#c9bb9c'; c.beginPath(); c.arc(x, 96, 26, Math.PI, 0); c.stroke();
      c.fillStyle = '#fffaf0'; c.fillRect(x + 23, 92, 18, 150);
      c.fillStyle = '#d9cdb4'; c.fillRect(x + 19, 82, 26, 13);
    }
    c.fillStyle = '#e9dfc9';
    c.fillRect(0, 238, 1024, 18);
  });
  const skin = new MeshStandardMaterial({ map: arches, roughness: 0.85 });
  const cream = mat('#f4ead4', undefined, 0.8);
  const tower = new Group();
  scene.add(tower);
  const floors: Group[] = [];
  let up: Group = tower;
  for (let i = 0; i < 8; i++) {
    const g = new Group();
    g.position.y = i ? H : 0;
    const r = i === 7 ? R * 0.76 : i === 0 ? R * 1.03 : R;
    put(g, new CylinderGeometry(r, r, H, 48, 1), [skin, cream, cream] as unknown as MeshStandardMaterial, [0, H / 2, 0]);
    put(g, new TorusGeometry(r + 0.03, 0.075, 10, 48), cream, [0, H, 0]).rotation.x = Math.PI / 2;
    up.add(g);
    floors.push(g);
    up = g;
  }
  // What stands in the ground, seen in the cut.
  const foot = box(tower, R * 2.15, 0.95, 0.12, mat('#c9bda4', 'stone'), [0, -0.98, 0]);
  const flag = new Group();
  floors[7].add(flag);
  pole(flag, 0.04, 1.2, mat('#e8e2d2'), [0, H, 0], 0.04, 8);
  const cloth = put(flag, new PlaneGeometry(0.8, 0.5, 10, 1), new MeshStandardMaterial({ color: '#d8342c', side: DoubleSide }), [0.42, H + 0.95, 0]);

  // Things people try.
  const lead = Array.from({ length: 60 }, (_, i) => {
    const m = put(scene, new BoxGeometry(0.82, 0.27, 0.42), mat(i % 3 ? '#69707f' : '#7d8596', undefined, 0.45, 0.5), [0, 0, 0]);
    return m;
  });
  const grey = new MeshStandardMaterial({ color: '#a7adb4', roughness: 0.6 });
  const blobs = Array.from({ length: 26 }, (_, i) => put(scene, new SphereGeometry(0.34 + (i % 4) * 0.09, 18, 12), grey, [0, 0, 0], false));
  const pipes = Array.from({ length: 5 }, () => {
    const g = new Group();
    put(g, new CylinderGeometry(0.09, 0.09, 7.4, 14), mat('#f08a24', undefined, 0.5, 0.3), [0, 0, 0]);
    put(g, new CylinderGeometry(0.05, 0.15, 0.5, 10), mat('#cfd6df', undefined, 0.3, 0.7), [0, -3.8, 0]);
    for (let i = 0; i < 9; i++) (put(g, new TorusGeometry(0.13, 0.03, 6, 16), mat('#cfd6df', undefined, 0.3, 0.7), [0, -3.6 + i * 0.4, 0]).rotation.x = Math.PI / 2 - 0.35);
    scene.add(g);
    return g;
  });
  const holes = pipes.map(() => put(scene, new SphereGeometry(0.26, 18, 12), new MeshStandardMaterial({ color: '#2c2017', roughness: 1 }), [0, 0, 0], false));
  const dirt = Array.from({ length: 24 }, (_, i) => put(scene, new SphereGeometry(0.07 + (i % 3) * 0.04, 8, 6), mat(i % 2 ? '#e0b66e' : '#8d8272', 'earth'), [0, 0, 0]));
  const heap = put(scene, worldUv(new SphereGeometry(1, 28, 16), 0.6), mat('#c99a5a', 'earth', 1), [-5.0, 0, 0.6]);
  const fence = new Group();
  scene.add(fence);
  for (let i = 0; i < 9; i++) (pole(fence, 0.06, 1.0, mat(i % 2 ? '#fff' : '#d8342c'), [-3.6 + i * 0.9, 0, 1.6], 0.06, 10), i < 8 && box(fence, 0.9, 0.16, 0.03, mat(i % 2 ? '#ffd60a' : '#d8342c'), [-3.15 + i * 0.9, 0.72, 1.6]));
  const scaffold = new Group();
  scene.add(scaffold);
  for (const x of [-2.3, 2.3]) for (const z of [-1.4, 1.2]) pole(scaffold, 0.07, 9.5, mat('#a9713a', 'plank'), [x, 0, z], 0.07, 8);
  for (let y = 1; y < 9; y += 1.15) for (const x of [-2.15, 2.15]) box(scaffold, 0.8, 0.08, 2.9, mat('#b98046', 'plank'), [x, y, -0.1]);
  const bird = new Card(scene, [-120, -150, 260, 180], 1.6);
  const people = Array.from({ length: 7 }, () => new Card(scene, [-330, -540, 760, 620], 1.25));
  const crowd = Array.from({ length: 6 }, () => new Card(new Group(), undefined, 0.8));
  const many = Array.from({ length: 26 }, (_, i) => crowd[i % 6].copy(scene));

  let now = { act: 'pisa_lean' as SfAct, dur: 4 };
  const KEYS: Partial<Record<SfAct, Key[]>> = {
    pisa_lean: [[0, [-1.6, 1.0, 11.5], [0.6, 2.7, 0]], [0.32, [-1, 1.2, 16.5], [0.5, 4.1, 0]], [1, [1.4, 1.4, 17.5], [0.7, 4.1, 0]]],
    pisa_sink: [[0, [-2.2, 2.6, 14], [0, 1.6, 0.5]], [0.45, [0.8, 1.6, 14], [0.2, 0.9, 1]], [1, [1.9, 0.6, 12.4], [0.7, 0.4, 1]]],
    pisa_taller: [[0, [2.8, 3.4, 13], [0.3, 3.4, 0]], [0.5, [0.6, 5.2, 15], [0.4, 4.7, 0]], [1, [-1.4, 3, 18.5], [0.6, 4.0, 0]]],
    pisa_concrete: [[0, [-2, 1.7, 11.5], [-1.0, 1.2, 1]], [0.42, [-0.7, 0.2, 12.4], [-0.4, -0.1, 1]], [0.62, [0.4, 1.2, 17], [0.5, 3.1, 0]], [1, [1.4, 1.6, 18.5], [0.8, 3.7, 0]]],
    pisa_closed: [[0, [0, 11, 11], [1.4, 8.9, 0]], [0.35, [0.6, 9.4, 9], [1.4, 8.8, 0]], [0.5, [0.4, 1.6, 11], [0.1, 1.9, 1]], [1, [-0.6, 1.5, 9.8], [0.1, 1.7, 1]]],
    pisa_lead: [[0, [-4.6, 1.9, 13], [-1.5, 1.9, 0]], [0.5, [-3.2, 2.4, 14.5], [-1.1, 2.2, 0]], [1, [-1.2, 1.6, 17.5], [0, 3.6, 0]]],
    pisa_drill: [[0, [-4.2, 2.6, 15], [-1.8, 1.2, 0.6]], [0.42, [-2.6, 0.3, 9.8], [-1.5, -0.8, 1]], [1, [-1.6, -0.5, 8.4], [-1.0, -1.1, 1]]],
    pisa_back: [[0, [-1.6, -0.2, 10], [-0.6, 0.1, 1]], [0.4, [0, 1.2, 18], [0.2, 2.9, 0]], [1, [0.8, 2.6, 21], [0.1, 3.2, 0]]],
    pisa_photo: [[0, [-0.6, 1.3, 9.5], [-0.2, 2.7, 0]], [0.45, [0, 1.4, 17], [0, 3.0, 0]], [1, [0.3, 1.3, 15.5], [0, 2.7, 0]]],
  };
  return {
    scene, cam,
    look: (t) => glide(cam, KEYS[now.act]!, t / now.dur),
    pose(act, t, dur) {
      now = { act, dur };
      this.look(t);
      const k = t / dur;
      sky.position.x = cam.position.x;
      const shake = (a: number, b: number) => Math.sin(t * 42) * 0.006 * ramp(k, a, a + 0.02) * (1 - ramp(k, b, b + 0.08));

      // How far it leans, how many floors there are and how bent it is. Drawn larger than in real life.
      let lean = 0.17;
      let bend = 0.017;
      let built = 8;
      if (act === 'pisa_lean') lean = 0.1 + 0.13 * ramp(k, 0.24, 0.42) + shake(0.2, 0.5);
      if (act === 'pisa_sink') [lean, bend, built] = [0.1 * ramp(k, 0.38, 0.72) + shake(0.36, 0.7), 0, 3];
      if (act === 'pisa_taller') [lean, bend, built] = [0.1 + 0.08 * ramp(k, 0.66, 0.84) + shake(0.64, 0.86), 0.017, 3 + 5 * ramp(k, 0.02, 0.56)];
      if (act === 'pisa_concrete') lean = 0.15 + 0.08 * ramp(k, 0.6, 0.72) + shake(0.56, 0.76);
      if (act === 'pisa_closed') lean = 0.215 + 0.004 * Math.sin(t * 2.4);
      if (act === 'pisa_lead') lean = 0.215 - 0.012 * ramp(k, 0.5, 0.85);
      if (act === 'pisa_drill') lean = 0.2 - 0.02 * ramp(k, 0.5, 1);
      if (act === 'pisa_back') lean = mix(0.18, 0.11, ramp(k, 0.12, 0.8)) + shake(0.12, 0.7) * 0.5;
      // In the last picture it stands straight for a moment, and the photo is ruined.
      const straight = act === 'pisa_photo' ? ramp(k, 0.44, 0.52) : 0;
      if (act === 'pisa_photo') [lean, bend] = [mix(0.13, 0, straight), 0.017 * (1 - straight)];
      tower.rotation.z = -lean;
      tower.position.set(0, -lean * 1.4, 0);
      foot.position.z = CUT + 0.03;
      floors.forEach((f, i) => {
        f.rotation.z = i > 2 ? bend : 0;
        const on = Math.min(1, Math.max(0, built - i));
        f.visible = on > 0;
        f.position.y = (i ? H : 0) + (on < 1 ? 2.6 * (1 - on) : 0);
      });
      flag.visible = built >= 8 && act !== 'pisa_taller';
      const v = cloth.geometry.getAttribute('position');
      for (let i = 0; i < v.count; i++) v.setZ(i, 0.09 * (v.getX(i) + 0.4) * Math.sin(v.getX(i) * 7 - t * 9));
      v.needsUpdate = true;
      plaza.visible = act !== 'pisa_sink' && act !== 'pisa_taller';
      scaffold.visible = act === 'pisa_taller';
      fence.visible = act === 'pisa_closed';

      const pump = act === 'pisa_concrete' ? ramp(k, 0.12, 0.55) : 0;
      blobs.forEach((b, i) => {
        const on = Math.min(1, Math.max(0, pump * 30 - i));
        b.visible = on > 0;
        b.scale.setScalar(on * (1 + 0.05 * Math.sin(t * 6 + i)));
        b.position.set(-1.6 + ((i * 7) % 13) * 0.27, -1.25 - ((i * 5) % 7) * 0.17, CUT + 0.02);
      });
      const load = act === 'pisa_lead' ? k / 0.62 : act === 'pisa_drill' ? 1 : 0;
      lead.forEach((l, i) => {
        const q = Math.min(1, Math.max(0, load * 62 - i));
        l.visible = q > 0;
        const [layer, spot] = [Math.floor(i / 12), i % 12];
        l.position.set(-1.98 - Math.floor(spot / 4) * 0.86 + (layer % 2) * 0.08, 0.16 + layer * 0.29 + (1 - q) ** 2 * 5, -1.1 + (spot % 4) * 0.5);
        l.rotation.z = (1 - q) * 0.5;
      });
      const drill = act === 'pisa_drill' ? ramp(k, 0.04, 0.5) : act === 'pisa_back' ? 1 - ramp(k, 0.3, 0.5) : 0;
      pipes.forEach((p, i) => {
        p.visible = drill > 0 && act !== 'pisa_back';
        const far = 1 - drill;
        const a = 0.95;
        const tip: At = [-1.45 + i * 0.32, -1.55 - (i % 2) * 0.3, CUT + 0.12];
        const back = 3.9 + far * 3.4;
        p.rotation.z = a;
        p.position.set(tip[0] - Math.sin(a) * back, tip[1] + Math.cos(a) * back, tip[2]);
        p.children.forEach((x, j) => j > 1 && (x.rotation.z = t * 14));
        const h = holes[i];
        h.visible = (act === 'pisa_drill' && drill > 0.95) || act === 'pisa_back';
        h.position.set(tip[0], tip[1], CUT);
        h.scale.set(1.2 * (act === 'pisa_back' ? 1 - 0.75 * ramp(k, 0.1, 0.7) : ramp(k, 0.5, 0.8)), 0.9 * (act === 'pisa_back' ? 1 - ramp(k, 0.1, 0.7) : ramp(k, 0.5, 0.8)) + 0.001, 0.2);
      });
      heap.visible = act === 'pisa_drill' || act === 'pisa_back';
      heap.scale.set(0.5 + 0.7 * (act === 'pisa_drill' ? k : 1), 0.3 + 0.7 * (act === 'pisa_drill' ? k : 1), 0.8);
      dirt.forEach((d, i) => {
        const q = (t * 0.8 + i / 24) % 1;
        const splash = act === 'pisa_sink' && k > 0.4 && k < 0.85;
        d.visible = (act === 'pisa_drill' && k > 0.42) || splash;
        if (splash) d.position.set(1.6 + Math.cos(i * 2.4) * q * 1.3, Math.sin(q * Math.PI) * 0.9, 1.9 + Math.sin(i) * 0.5);
        else d.position.set(mix(-1.4, -5, q), mix(-1.5, 1.2, q) + 0.14, CUT + 0.3);
      });

      // ---- people ----
      people.forEach((p) => (p.mesh.visible = false));
      let n = 0;
      const man = (at: At, p: Partial<Pose2>, flip = false) => {
        const m = people[n++];
        m.mesh.visible = true;
        m.mesh.position.set(...at);
        turnTo(m.mesh, cam);
        m.mesh.scale.x = flip ? -1 : 1;
        m.draw((c) => person(c, { kit: 'worker', n, t: t + n * 0.7, mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]], ...p }));
      };
      const flee = (from: number, x: number, z: number, p: Partial<Pose2>) => { const go = Math.max(0, t - from * dur); man([x + go * 2.6, 0, z], go ? { ...p, mood: 'shock', mouth: 0.9, feet: walk((t * 1.9) % 1, 74, 44), hands: [[-104, -60], [118, -54]], lean: 0.14 } : p); };
      if (act === 'pisa_lean') {
        const push = Math.sin(t * 12) * 5;
        flee(0.3, 1.95, 1.0, { kit: 'worker', scarf: true, mood: 'strain', lean: -0.2, feet: [[-20, 0], [60, 0]], hands: [[-50 + push, -14], [-60 + push, 8]] });
        flee(0.33, 3.0, 1.6, { kit: 'builder', mood: 'angry', mouth: talk(t), hands: [[-30, 60], [-90, -40 + push * 3]] });
        flee(0.36, -2.6, 1.3, { kit: 'captain', coat: '#4a4f58', mood: 'smug', hands: [[-30, 74], [92, -50 + push]] });
      } else if (act === 'pisa_sink') {
        const late = k > 0.4;
        man([-2.3, 0, 1.2], late ? { kit: 'builder', scarf: true, mood: 'shock', mouth: 0.9, hands: [[-104, -60], [118, -54]] } : { kit: 'builder', scarf: true, mood: 'happy', hands: [[40, 20], [82, -6 + 24 * Math.sin(t * 9)]], hold: (c) => stick(c, '#a9713a', 13, [0, 20], [16, -60]) });
        man([2.4, late ? -0.12 * ramp(k, 0.4, 0.7) : 0, 1.5], late ? { kit: 'builder', n: 2, mood: 'shock', mouth: 0.8, feet: [[-28 + 4 * Math.sin(t * 20), 0], [30, 0]], hands: [[-80, -30], [90, -34]] } : { kit: 'builder', n: 2, mood: 'calm', feet: walk(t % 1, 40, 22), hands: [[44, -10], [70, -14]] }, true);
      } else if (act === 'pisa_taller') {
        const oh = k > 0.66;
        man([-2.6, 0, 1.6], { kit: 'builder', scarf: true, mood: oh ? 'shock' : 'smug', mouth: oh ? 0.9 : talk(t), hands: oh ? [[-104, -60], [118, -54]] : [[-30, 74], [118, -44 + 10 * Math.sin(t * 6)]], look: [0.4, -0.6] });
        for (const [i, x] of [[1, -2.15], [2, 2.15]]) man([x, 3.3 + i * 1.15 + 0.04, 0.9], { kit: 'builder', n: i + 1, mood: oh ? 'shock' : 'strain', hands: [[40, 10], [74, -10 + 26 * Math.sin(t * 9 + i)]], hold: (c) => stick(c, '#a9713a', 13, [0, 20], [16, -60]) }, x > 0);
      } else if (act === 'pisa_concrete') {
        const oh = k > 0.6;
        man([-2.75, 0, 1.6], { kit: 'captain', coat: '#4a4f58', mood: oh ? 'shock' : 'smug', mouth: oh ? 0.9 : talk(t), hands: oh ? [[-104, -60], [118, -54]] : [[-52, 56], [92, -46 + 30 * Math.sin(t * 6)]], lean: oh ? -0.1 : -0.05 });
        man([-1.6, 0, 2.1], { kit: 'worker', scarf: true, mood: oh ? 'shock' : 'strain', lean: 0.2, hands: [[50, 40], [80, 46]], hold: oh ? undefined : (c) => stick(c, '#7e8894', 26, [-150, 60 + 6 * Math.sin(t * 20)], [-40, 20], [44, 34], [70, 116]) });
      } else if (act === 'pisa_closed') {
        const bite = 6 * Math.sin(t * 16);
        man([-1.1, 0, 2.0], { mood: 'shock', hands: [[20, -44 + bite], [44, -46 - bite]], look: [0.7, -0.8] });
        man([0.15, 0, 2.2], { scarf: true, mood: 'strain', hands: [[-34, -58], [48, -58]] });
        man([1.35, 0, 2.0], { kit: 'scholar', mood: 'shock', hands: [[-30, 74], [96, -54]], look: [0.4, -0.9] }, true);
      } else if (act === 'pisa_lead') {
        man([-3.1, 0, 2.0], { mood: 'happy', n: 2, hands: [[-30, 74], [116, -46 + 26 * Math.sin(t * 7)]], look: [0.6, -0.6] });
        man([1.8, 0, 1.7], { kit: 'friend', mood: k > 0.55 ? 'bored' : 'calm', hands: k > 0.55 ? [[-88, -6], [92, -8]] : [[-30, 74], [40, 74]], look: [-0.2, 0] }, true);
      } else if (act === 'pisa_drill') {
        man([-3.9, 0, 1.9], { scarf: true, mood: 'strain', lean: 0.12, hands: [[50, 30 + 4 * Math.sin(t * 30)], [78, 26 + 4 * Math.sin(t * 30)]] });
        man([1.7, 0, 1.7], { kit: 'scholar', mood: 'shock', hands: [[-104, -60], [118, -54]] }, true);
      } else if (act === 'pisa_photo') {
        const oops = straight > 0.5;
        // Pretends to hold the tower; when it stands straight he pushes thin air.
        man([1.95, 0, 2.4], { kit: 'friend', mood: oops ? 'shock' : 'happy', mouth: oops ? 0.5 : 0, lean: oops ? 0.02 : 0.16, feet: [[-54, 0], [34, 0]], hands: [[104, -14], [118, 12]], look: oops ? [-0.4, 0] : [0.5, -0.2] }, true);
        man([-1.9, 0, 3.2], { kit: 'scholar', n: 1, mood: oops ? 'bored' : 'happy', hands: oops ? [[-30, 74], [60, 40]] : [[52, -50], [70, -52]], hold: camera });
      }
      bird.mesh.visible = act === 'pisa_closed' && k < 0.55;
      if (bird.mesh.visible) {
        const land = ramp(k, 0.04, 0.24);
        const top = floors[7].localToWorld(flag.position.clone().set(0.72, H + 0.1, 0.5));
        bird.mesh.position.set(top.x + (1 - land) * 2.2, top.y + (1 - land) * 1.8, top.z + 0.4);
        turnTo(bird.mesh, cam);
        bird.mesh.scale.setScalar(1.8);
        bird.draw((c) => {
          const flap = land < 1 ? Math.sin(t * 30) : 0;
          c.lineWidth = 9; c.strokeStyle = INK; c.lineJoin = 'round';
          const part = (col: string, f: () => void) => (c.beginPath(), f(), (c.fillStyle = col), c.fill(), c.stroke());
          part('#f08a24', () => (c.rect(-12, -22, 7, 20), c.rect(8, -22, 7, 20)));
          part('#aeb9cc', () => c.ellipse(0, -52, 52, 34, -0.15, 0, TAU));
          part('#8b97ae', () => (flap ? (c.moveTo(-30, -62), c.lineTo(-8, -62 - 60 * flap), c.lineTo(28, -56), c.closePath()) : c.ellipse(-12, -54, 34, 18, -0.1, 0, TAU)));
          part('#5fa79a', () => c.ellipse(46, -88, 25, 25, 0, 0, TAU));
          part('#f0b400', () => (c.moveTo(68, -92), c.lineTo(92, -84), c.lineTo(68, -78), c.closePath()));
          part('#fff', () => c.arc(52, -94, 9, 0, TAU));
          part(INK, () => c.arc(54, -93, 3, 0, TAU));
        });
      }
      const party = act === 'pisa_back';
      many.forEach((m, i) => {
        m.visible = party || (act === 'pisa_photo' && i % 2 === 0);
        if (!m.visible) return;
        m.position.set((i % 2 ? 1 : -1) * (2.3 + Math.floor(i / 2) * 0.62), party && k > 0.35 ? Math.max(0, Math.sin(t * 9 + i)) * 0.22 : 0, party ? 1.9 - (i % 3) * 0.7 : -3.5 - (i % 4) * 0.8);
        turnTo(m, cam);
      });
      if (party || act === 'pisa_photo') crowd.forEach((s, i) => s.draw((c) => person(c, { kit: i % 3 === 1 ? 'worker' : i % 3 ? 'scholar' : 'friend', n: i, t, mood: 'happy', mouth: party && k > 0.35 ? 0.85 : 0, feet: [[-28, 0], [28, 0]], hands: party && k > 0.35 ? [[-104, -58 + 14 * Math.sin(t * 11 + i)], [118, -54 + 14 * Math.sin(t * 12 + i)]] : [[-30, 74], [40, 74]] })));
    },
  };
}
