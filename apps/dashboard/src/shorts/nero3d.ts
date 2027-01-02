import { BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { SfAct } from '@sbos/types';
import { backdrop, Card, glide, lying, mix, ramp, talk, TAU, turnTo, world, type Act, type Key } from './film3d';
import { person, walk, type Ctx2, type Pose2 } from './people';
import { box, canvas, ground, mat, pole, put, random, worldUv, type At } from './stage3d';

const INK = '#0d0a14';
const shape = (c: Ctx2, col: string, w: number, path: () => void) => (c.beginPath(), path(), (c.fillStyle = col), c.fill(), (c.lineWidth = w), (c.lineJoin = c.lineCap = 'round'), (c.strokeStyle = INK), c.stroke());
const lyre = (c: Ctx2) => {
  c.save();
  c.rotate(-0.15);
  for (const [w, col] of [[27, INK], [14, '#f0c33c']] as const) (c.beginPath(), c.moveTo(-34, -84), c.quadraticCurveTo(-62, 20, 0, 34), c.quadraticCurveTo(62, 20, 34, -84), c.moveTo(-46, -66), c.lineTo(46, -66), (c.lineWidth = w), (c.lineCap = 'round'), (c.strokeStyle = col), c.stroke());
  c.beginPath();
  for (const x of [-16, 0, 16]) (c.moveTo(x, -62), c.lineTo(x * 0.7, 22));
  c.lineWidth = 4;
  c.strokeStyle = '#fff6d8';
  c.stroke();
  c.restore();
};
const baby = (c: Ctx2) => {
  shape(c, '#fffaf0', 10, () => c.ellipse(6, 4, 58, 34, -0.35, 0, TAU));
  shape(c, '#f8d8b8', 9, () => c.arc(46, -24, 29, 0, TAU));
  shape(c, '#6d1626', 6, () => c.ellipse(52, -14, 10, 9, 0, 0, TAU));
  for (const x of [38, 60]) (c.beginPath(), c.arc(x, -34, 6, Math.PI * 1.1, Math.PI * 1.9), (c.lineWidth = 5), c.stroke());
};
const spear = (c: Ctx2) => {
  for (const [w, col] of [[22, INK], [10, '#8a5a34']] as const) (c.beginPath(), c.moveTo(0, 190), c.lineTo(0, -210), (c.lineWidth = w), (c.lineCap = 'round'), (c.strokeStyle = col), c.stroke());
  shape(c, '#c3cad6', 9, () => (c.moveTo(0, -270), c.lineTo(20, -206), c.lineTo(-20, -206), c.closePath()));
};

/** Nero's concert: a theatre full of people who cannot leave, and the street behind the wall. */
export function nero(): Act {
  const w = world({ sun: '#ffeccb', power: 4.1, from: [8, 14, 10], sky: '#d5e6ff', floor: '#b98d62', fill: 1.8, fog: ['#ecdcc4', 45, 130] });
  const { scene, cam, sun, fill } = w;
  const sky = backdrop(scene);
  ground(scene, mat('#dcb98a', 'earth', 1)).scale.set(3, 1, 2);
  const marble = mat('#efe2c8', 'plaster', 0.8);
  const warm = mat('#d9b98c', 'plaster', 0.95);
  const red = mat('#b23a34', undefined, 0.9);

  // ---- inside ----
  const inside = new Group();
  scene.add(inside);
  const ROWS = 9;
  const riser = [warm, marble].map((m) => Object.assign(m.clone(), { side: DoubleSide }));
  for (let r = 0; r < ROWS; r++) {
    const R = 5.6 + r * 1.15;
    put(inside, worldUv(new CylinderGeometry(R + 1.15, R + 1.15, 0.72 * (r + 1), 64, 1, true, Math.PI / 2, Math.PI), 3), riser[r % 2], [0, 0.36 * (r + 1), 2], false);
    const seat = put(inside, new TorusGeometry(R + 0.55, 0.6, 4, 64, Math.PI), r % 2 ? warm : marble, [0, 0.72 * r - 0.02, 2]);
    seat.rotation.set(-Math.PI / 2, 0, 0);
    seat.scale.z = 0.12;
  }
  const back = 5.6 + ROWS * 1.15;
  for (let i = 0; i <= 22; i++) {
    const a = Math.PI + (i / 22) * Math.PI;
    const [x, z] = [Math.cos(a) * (back + 0.6), 2 + Math.sin(a) * (back + 0.6)];
    pole(inside, 0.3, 3.6, marble, [x, 0.72 * ROWS, z], 0.26, 14);
    box(inside, 0.9, 0.3, 0.9, marble, [x, 0.72 * ROWS + 3.6, z]);
    if (i % 3 === 1) {
      const cloth = put(inside, new PlaneGeometry(1.2, 2.4), red, [Math.cos(a) * back, 0.72 * ROWS + 2.2, 2 + Math.sin(a) * back]);
      cloth.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    }
  }
  put(inside, new CylinderGeometry(2.6, 2.8, 0.5, 48), mat('#a56a3a', 'plank'), [0, 0.25, 2.2]);
  put(inside, new CylinderGeometry(1.9, 1.9, 0.04, 48), red, [0, 0.52, 2.2], false);
  const types = Array.from({ length: 10 }, () => new Card(new Group(), [-200, -480, 420, 520], 0.62));
  const seats: { m: Mesh; r: number; i: number }[] = [];
  for (let r = 0; r < ROWS; r++) {
    const R = 6.1 + r * 1.15;
    const n = 15 + r * 3;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.06 + (0.88 * i) / (n - 1));
      const m = types[(i * 3 + r * 7) % 10].copy(inside);
      m.position.set(Math.cos(a) * R, 0.72 * r - 0.35, 2 + Math.sin(a) * R + 0.25);
      seats.push({ m, r, i });
    }
  }
  const star = new Card(scene, [-320, -560, 760, 640], 1.6);
  const notes = Array.from({ length: 7 }, (_, i) => {
    const m = new Mesh(new PlaneGeometry(0.62, 0.62), new MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, map: canvas(128, 128, (c) => {
      c.lineWidth = 13; c.strokeStyle = INK; c.fillStyle = ['#ff5a4d', '#ffd60a', '#7d3aa8'][i % 3];
      c.beginPath(); c.moveTo(50, 92); c.lineTo(50, 24); c.lineTo(98, 14); c.lineTo(98, 78); c.stroke();
      for (const [x, y] of [[36, 94], [84, 82]]) (c.beginPath(), c.ellipse(x, y, 19, 14, -0.3, 0, TAU), c.fill(), (c.lineWidth = 9), c.stroke());
    }) }));
    scene.add(m);
    return m;
  });

  // ---- outside: the wall, the gate and a cart of hay ----
  const outside = new Group();
  scene.add(outside);
  const brick = mat('#d9a36c', 'stone', 1);
  for (const s of [-1, 1]) box(outside, 15, 4.6, 0.8, brick, [s * 9.05, 0, -1.2]);
  box(outside, 3.4, 1.4, 0.8, brick, [0, 3.2, -1.2]);
  box(outside, 34, 0.35, 1.1, marble, [0, 4.6, -1.2]);
  for (let i = 0; i < 14; i++) if (Math.abs(i - 6.5) > 1) pole(outside, 0.2, 4.6, marble, [-14.3 + i * 2.2, 0, -0.75], 0.2, 14);
  const wood = mat('#7d4f2b', 'plank');
  const iron = mat('#4a4650', undefined, 0.6, 0.4);
  const doors = [-1, 1].map((s) => {
    const g = new Group();
    g.position.set(s * 1.55, 0, -0.95);
    box(g, 1.5, 3.1, 0.16, wood, [-s * 0.77, 0, 0]);
    for (const y of [0.5, 1.5, 2.5]) box(g, 1.5, 0.12, 0.2, iron, [-s * 0.77, y, 0]);
    outside.add(g);
    return g;
  });
  const bar = box(outside, 3.3, 0.28, 0.22, mat('#5a3a20', 'plank'), [0, 1.2, -0.72]);
  // Behind the wall you see the top of the theatre with banners.
  for (let i = 0; i < 9; i++) (pole(outside, 0.28, 3.2, marble, [-12 + i * 3, 4.9, -9], 0.24, 12), box(outside, 1, 0.3, 0.9, marble, [-12 + i * 3, 8.1, -9]));
  box(outside, 27, 5, 1, warm, [0, 0, -9.6]);
  box(outside, 27, 0.5, 1.3, marble, [0, 8.4, -9]);
  for (const x of [-9, -3, 3, 9]) put(outside, new PlaneGeometry(1.2, 2.2), red, [x + 1.5, 6.9, -8.6]);
  const rnd = random(5);
  for (let i = 0; i < 8; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * (6 + rnd() * 7), 1.5 + rnd() * 3 - (i % 3)];
    pole(outside, 0.14, 1, mat('#6d4a2c'), [x, 0, z], 0.1, 8);
    put(outside, new ConeGeometry(0.62, 3.6, 12), mat(i % 3 ? '#3b7440' : '#4c8a48'), [x, 2.6, z]);
  }
  const hay = new Group();
  hay.position.set(2.6, 0, 0.7);
  outside.add(hay);
  put(hay, worldUv(new SphereGeometry(1, 24, 16), 0.4), mat('#e9c454', 'earth', 1), [0, 0.3, 0]).scale.set(1.25, 0.8, 1);
  for (let i = 0; i < 90; i++) {
    const [a, h] = [rnd() * TAU, rnd()];
    const s = put(hay, new BoxGeometry(0.035, 0.5, 0.035), mat(['#f4d778', '#d9ab3a', '#fbe69a'][i % 3]), [Math.cos(a) * 1.25 * Math.cos(h * 1.4), 0.3 + 0.8 * Math.sin(h * 1.4), Math.sin(a) * Math.cos(h * 1.4)]);
    s.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
  }
  const straw = Array.from({ length: 22 }, (_, i) => put(scene, new BoxGeometry(0.03, 0.3, 0.03), mat(i % 2 ? '#f4d778' : '#d9ab3a'), [0, 0, 0]));
  // Stretchers with their bearers.
  const beds = Array.from({ length: 6 }, () => {
    const g = new Group();
    for (const z of [-0.36, 0.36]) pole(g, 0.05, 3.1, wood, [0, 0, 0], 0.05, 8).position.set(0, 0, z);
    g.children.forEach((x) => (x.rotation.z = Math.PI / 2));
    put(g, new BoxGeometry(2, 0.07, 0.74), mat('#efe6d2', 'plaster'), [0, 0.02, 0]);
    scene.add(g);
    return g;
  });
  const bearers = [0, 1].map(() => new Card(new Group(), undefined, 1.2));
  const carry = beds.map(() => bearers.map((b) => b.copy(scene)));
  const dead = [new Card(scene, [-250, -260, 560, 330], 1.9), new Card(new Group(), [-250, -260, 560, 330], 1)];
  const deadMen = beds.map((_, i) => (i ? dead[1].copy(scene) : dead[0].mesh));
  const actor = new Card(scene, [-360, -520, 780, 660], 1.7);
  const cast = [0, 1, 2].map(() => new Card(scene, [-320, -560, 760, 640], 1.3));

  let now = { act: 'nero_dead' as SfAct, dur: 4 };
  const KEYS: Partial<Record<SfAct, (t: number) => Key[]>> = {
    nero_dead: (t) => [[0, [-0.6 - t * 0.5, 1.9, 5.6], [-0.62 - t * 0.5, 1.35, 1.2]], [0.4, [0.2 - t * 0.5, 1.8, 8.4], [-0.15 - t * 0.5, 1.6, 0.6]], [1, [1.6 - t * 0.5, 2.4, 13], [0 - t * 0.45, 2.2, -0.4]]],
    nero_sing: () => [[0, [0.9, 1.6, 6.6], [0.1, 1.75, 2.2]], [0.5, [0.3, 2.0, 9.6], [0, 2.3, 1]], [1, [-1.4, 4.4, 15.5], [0, 2.7, -2]]],
    nero_gate: () => [[0, [0.6, 1.6, 9.6], [0, 1.9, -1]], [0.5, [0.3, 1.6, 10], [0, 1.8, -0.5]], [1, [-0.4, 1.5, 7.6], [-0.1, 1.5, 0]]],
    nero_baby: () => [[0, [0.4, 3.2, 2.3], [0, 1.9, -5.4]], [0.5, [0.1, 2.9, 0.4], [0, 1.95, -5.4]], [1, [-0.4, 3.0, -0.4], [0, 1.95, -5.4]]],
    nero_clap: () => [[0, [2.8, 2.2, 2.4], [-1.5, 2.8, -5]], [0.45, [-1.8, 3.4, 5.4], [0.4, 3.0, -4]], [1, [0, 6.8, 14], [0, 2.9, -3]]],
    nero_wall: () => [[0, [1.7, 2.6, 8.4], [2.0, 4.7, -1]], [0.3, [2.0, 2.2, 11.5], [2.2, 3.4, -0.6]], [0.55, [2.3, 1.8, 11], [2.4, 2.4, 0]], [1, [3.0, 1.4, 8.2], [2.5, 1.5, 0]]],
    nero_drop: () => [[0, [0.8, 2.4, 8.4], [0.1, 1.9, 1.4]], [0.45, [0.3, 2.1, 9.2], [0.2, 1.8, 1.6]], [0.62, [0, 1.6, 8.2], [0.2, 1.5, 2.2]], [1, [-0.3, 1.4, 6.9], [0.05, 1.3, 2.2]]],
    nero_line: () => [[0, [4.4, 1.6, 6.6], [2.4, 1.5, 0.4]], [0.5, [1.2, 2.2, 9.6], [0, 1.7, 0]], [1, [-1.6, 5.4, 13], [0, 1.4, 0]]],
    nero_end: () => [[0, [0.3, 1.9, 6.4], [0, 1.6, 2.2]], [0.6, [-0.2, 2.2, 8.4], [0, 1.8, 2]], [1, [-0.9, 5.6, 15.5], [0, 2.2, -2]]],
  };
  const out = (a: SfAct) => ['nero_dead', 'nero_gate', 'nero_wall', 'nero_line'].includes(a);
  return {
    scene, cam,
    look: (t) => glide(cam, KEYS[now.act]!(t), t / now.dur),
    pose(act, t, dur) {
      now = { act, dur };
      this.look(t);
      const k = t / dur;
      const o = out(act);
      inside.visible = !o;
      outside.visible = o;
      w.follow(o ? 0 : 1);
      const night = act === 'nero_end' ? 0.32 : 1;
      sun.intensity = 4.1 * night;
      fill.intensity = 1.8 * (0.4 + 0.6 * night);
      (sky.material as MeshBasicMaterial).color.setScalar(night);
      sky.position.x = cam.position.x;
      const beat = Math.max(0, Math.sin(t * 15));

      // The crowd: bored, clapping, or gone.
      const clap = act === 'nero_clap';
      types.forEach((s, i) => s.draw((c) => {
        const own = Math.max(0, Math.sin(t * 15 + (clap ? 0 : i)));
        const tired = act === 'nero_sing' || act === 'nero_drop';
        person(c, { kit: 'roman', n: i, t, coat: ['#f6efdd', '#f1d9b5', '#cfe0ea', '#f3c9b8', '#dfe8c8'][i % 5], mood: clap ? (i % 3 ? 'happy' : 'strain') : act === 'nero_baby' ? 'shock' : i % 3 === 0 ? 'strain' : 'bored', mouth: clap ? 0.4 : 0, feet: [[-26, 0], [26, 0]],
          hands: clap ? [[58 - own * 22, -34], [66 + own * 22, -30]] : i % 3 === 0 && tired ? [[-34, -58], [44, -56]] : [[-28, 60], [40, 58]], nod: tired ? 0.14 + 0.08 * Math.sin(t * 1.6 + i) : 0, look: [0, 0.4], sink: clap ? -8 * own : 0 });
      }));
      if (!o) for (const { m, r, i } of seats) {
        const heroSeat = act === 'nero_baby' && r === 1 && Math.abs(m.position.x) < 1.35;
        m.visible = act !== 'nero_end' && !heroSeat;
        m.position.y = 0.72 * r - 0.35 + (clap ? 0.14 * beat * Number(Math.floor(i / 5 + r) % 2 === Math.floor(t * 2.4) % 2) : 0);
        turnTo(m, cam);
      }

      // Nero himself.
      const sings = act === 'nero_sing' || act === 'nero_clap' || act === 'nero_drop' || act === 'nero_end';
      star.mesh.visible = sings;
      if (sings) {
        const end = act === 'nero_end';
        star.mesh.position.set(act === 'nero_drop' ? 1.15 : 0, 0.54, act === 'nero_drop' ? 0.4 : 2.2);
        turnTo(star.mesh, cam);
        const sway = Math.sin(t * 3.2);
        star.draw((c) => person(c, end
          ? { kit: 'nero', t, mood: 'strain', mouth: 0, lean: -0.1 + 0.05 * sway, sink: 46, feet: [[-60, 0], [44, 0]], hands: [[-14, -40], [122, -30 + 8 * sway]], nod: -0.22 }
          : { kit: 'nero', t, mood: 'happy', mouth: 0.65 + 0.35 * Math.sin(t * 9), lean: 0.1 * sway, feet: [[-32, 0], [32, 0]], hands: [[52, 62], [84 + 4 * Math.sin(t * 14), 56]], hold: (q) => (q.translate(-6, 4), q.scale(1.1, 1.1), lyre(q)), nod: -0.12 + 0.08 * sway }));
      }
      notes.forEach((n, i) => {
        const q = (t * 0.45 + i / 7) % 1;
        n.visible = sings && act !== 'nero_end';
        n.position.set(star.mesh.position.x + 0.5 + Math.sin(i * 2.3 + t) * (0.4 + q * 1.8), 2.2 + q * 2.6, star.mesh.position.z - 0.2 + q);
        n.rotation.z = Math.sin(t * 3 + i) * 0.3;
        n.scale.setScalar(Math.sin(q * Math.PI) * 1.15 + 0.001);
        n.quaternion.copy(cam.quaternion);
      });

      // Gate, bar and hay.
      const shut = act === 'nero_gate' ? ramp(k, 0.02, 0.14) : act === 'nero_wall' ? 1 : 0;
      doors.forEach((d, i) => (d.rotation.y = (i ? 1 : -1) * 1.75 * (1 - shut)));
      bar.visible = act === 'nero_gate' ? k > 0.17 : act === 'nero_wall';
      bar.position.y = act === 'nero_gate' ? mix(2.6, 1.34, ramp(k, 0.17, 0.25)) : 1.34;
      hay.visible = act === 'nero_wall';

      // The stretchers.
      const line = act === 'nero_line';
      const walkOut = act === 'nero_dead';
      beds.forEach((b, i) => {
        const on = (walkOut && !i) || (line && i < 6);
        b.visible = deadMen[i].visible = on;
        carry[i].forEach((m) => (m.visible = on));
        if (!on) return;
        const x = walkOut ? -0.05 - t * 0.5 : 2.2 + i * 3.7 - t * 1.25;
        const z = walkOut ? 1.2 : 1.1;
        const y = 1.05 + 0.03 * Math.sin(t * 9 + i);
        b.position.set(x, y, z);
        deadMen[i].position.set(x, y + 0.02, z + 0.12);
        deadMen[i].rotation.y = 0;
        carry[i].forEach((m, s) => (m.position.set(x + (s ? 1.45 : -1.4), 0, z - 0.02), (m.scale.x = -1), (m.rotation.y = 0)));
      });
      if (walkOut || line) {
        bearers.forEach((b, s) => b.draw((c) => person(c, { kit: 'roman', n: s + 1, coat: s ? '#cfe0ea' : '#f1d9b5', t, mood: s ? 'strain' : 'bored', lean: 0.06, feet: walk((t * 0.95 + s * 0.4) % 1, 46, 26), hands: s ? [[52, 62], [60, 66]] : [[-46, 66], [-40, 70]], look: [0.5, 0.2] })));
        const peek = walkOut ? k > 0.16 : false;
        // The first one is the hero: he plays dead badly.
        dead[0].draw((c) => lying(c, () => person(c, { kit: 'roman', n: 0, scarf: true, t: peek ? 0.9 : 0.9, mood: walkOut ? (k > 0.55 ? 'smug' : peek ? 'calm' : 'happy') : 'smug', mouth: walkOut && !peek ? 0.45 : 0, feet: [[-14, 0], [16, 0]], hands: [[30, 40], [44, 46]], look: [peek ? 0.9 * Math.sin(t * 5) : 0, 0.2] })));
        dead[1].draw((c) => lying(c, () => person(c, { kit: 'roman', n: 3, coat: '#f3c9b8', t: 0.9, mood: 'happy', mouth: 0.45, feet: [[-14, 0], [16, 0]], hands: [[30, 40], [44, 46]] })));
      }

      // The hero with the yellow scarf.
      const scarf = act === 'nero_gate' || act === 'nero_wall' || act === 'nero_drop' || act === 'nero_baby';
      actor.mesh.visible = scarf;
      if (scarf) {
        const m = actor.mesh;
        const hop = Math.abs(Math.sin(t * 8));
        m.scale.x = 1;
        if (act === 'nero_gate') {
          m.position.set(-0.15, hop * 0.1, 0.7);
          turnTo(m, cam);
          actor.draw((c) => person(c, { kit: 'roman', n: 0, scarf: true, t, mood: 'strain', feet: [[-10, 0], [14, 0]], sink: 10 + 8 * hop, lean: 0.12 * Math.sin(t * 8), hands: [[6, 104], [20, 108]] }));
        } else if (act === 'nero_wall') {
          // Over the wall, down, and into the hay beside it. Again and again.
          const q = clampLoop(t, dur);
          const x = 1.75 + 0.9 * q.go;
          const y = q.up < 1 ? mix(3.2, 4.9, q.up) : q.fall < 1 ? 4.9 + 0.7 * Math.sin(Math.min(1, q.fall * 2) * Math.PI * 0.5) - 5.2 * q.fall ** 2 : 0.35;
          m.position.set(x, y, q.up < 1 ? -1.4 : mix(-0.6, 0.9, q.fall));
          turnTo(m, cam);
          actor.draw((c) => (q.fall > 0 && q.fall < 1 && (c.translate(0, -180), c.rotate(q.fall * 2.6), c.translate(0, 180)), q.fall >= 1 && (c.translate(0, -180), c.rotate(2.7), c.translate(0, 180)),
            person(c, { kit: 'roman', n: 0, scarf: true, t, mood: q.up < 1 ? 'strain' : 'shock', mouth: 1, feet: [[-40, -20 * Math.sin(t * 14)], [36, -20 * Math.cos(t * 14)]], hands: [[-104, -50 + 24 * Math.sin(t * 16)], [116, -46 + 24 * Math.cos(t * 16)]] })));
        } else if (act === 'nero_baby') {
          m.position.set(0, 0.75, -5.35);
          turnTo(m, cam);
          m.scale.x = -1;
          actor.draw((c) => person(c, { kit: 'roman', n: 0, scarf: true, t, mood: 'shock', mouth: 0.6, feet: [[-26, 0], [26, 0]], hands: [[-90, 4], [52, 40]], look: [0.9, 0.3] }));
          m.position.x = 0.72;
        } else {
          const down = ramp(k, 0.3, 0.44);
          m.position.set(-0.3 + 0.75 * down, 0.54, 2.35);
          turnTo(m, cam);
          const wink = k > 0.72;
          actor.draw((c) => {
            if (down > 0) (c.translate(200 * down, -46 * down), c.rotate((-Math.PI / 2) * down));
            person(c, down < 0.5
              ? { kit: 'roman', n: 0, scarf: true, t, mood: 'strain', lean: -0.12 * Math.sin(t * 7), feet: [[-34 + 20 * Math.sin(t * 7), 0], [34 + 20 * Math.sin(t * 7), 0]], hands: [[20, 14], [122, -30]] }
              : { kit: 'roman', n: 0, scarf: true, t: 0.9, mood: wink ? 'smug' : 'happy', mouth: wink ? 0 : 0.5, feet: [[-14, 0], [16, 0]], hands: [[30, 40], [46, 46]], look: [0.2, 0] });
          });
        }
      }
      straw.forEach((s, i) => {
        const q = act === 'nero_wall' ? clampLoop(t, dur) : undefined;
        s.visible = !!q && q.fall >= 1 && q.rest < 0.6;
        if (!s.visible) return;
        const f = q!.rest / 0.6;
        s.position.set(2.7 + Math.cos(i * 2.4) * f * 1.7, 0.6 + Math.sin(f * Math.PI) * (0.7 + (i % 4) * 0.35), 1 + Math.sin(i * 2.4) * f);
        s.rotation.set(i + t * 6, 0, i * 2 + t * 7);
      });

      // Guards, the mother and the neighbours.
      const role = (n: number, at: At, p: Partial<Pose2>, flip = false) => {
        const m = cast[n];
        m.mesh.visible = true;
        m.mesh.position.set(...at);
        turnTo(m.mesh, cam);
        m.mesh.scale.x = flip ? -1 : 1;
        m.draw((c) => person(c, { kit: 'guard', n, t, mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [48, 20]], ...p }));
      };
      cast.forEach((c) => (c.mesh.visible = false));
      if (act === 'nero_gate') {
        role(0, [-1.55, 0, 0.1], { mood: 'angry', hold: spear, mouth: 0 });
        role(1, [1.35, 0, 0.1], { mood: k > 0.45 ? 'smug' : 'angry', hold: spear, nod: k > 0.45 ? 0.1 * Math.sin(t * 9) : 0 }, true);
      } else if (act === 'nero_wall') {
        role(0, [1.15, 0, 0.2], { mood: clampLoop(t, dur).fall > 0 ? 'shock' : 'bored', hold: spear, look: clampLoop(t, dur).fall > 0 ? [0.9, -0.2] : [-0.5, 0] });
        for (const n of [1, 2]) role(n, [2.1 + n * 0.75, 3.85 + 0.2 * Math.sin(t * 5 + n), -1.75], { kit: 'roman', n: n + 1, coat: n > 1 ? '#cfe0ea' : '#f3c9b8', mood: 'shock', look: [0, 0.9], hands: [[-60, -10], [66, -10]] });
      } else if (act === 'nero_line') {
        role(0, [-1.2, 0, -0.35], { mood: k > 0.4 ? 'shock' : 'calm', hold: spear, look: [0.9 * Math.sin(t * 2.2), 0.2], hands: [[-20, -52], [54, 20]] });
      } else if (act === 'nero_baby') {
        role(0, [-0.35, 0.75, -5.3], { kit: 'roman', n: 1, coat: '#f3c9b8', mood: k > 0.2 ? 'happy' : 'strain', hands: [[40, 26], [70, 16 + 5 * Math.sin(t * 5)]], hold: baby, look: [0.7, 0.5] });
      }
    },
  };
}
/** Climb, fall, and lie in the hay: the timing of the jump over the wall. */
function clampLoop(t: number, dur: number) {
  const k = t / dur;
  const go = ramp(k, 0.24, 0.52);
  return { up: ramp(k, 0, 0.24), go, fall: Math.min(1, Math.max(0, (k - 0.24) / 0.28)), rest: Math.max(0, t - 0.52 * dur) };
}
