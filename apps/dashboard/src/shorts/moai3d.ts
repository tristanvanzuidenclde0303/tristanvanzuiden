import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, MeshStandardMaterial, PlaneGeometry, SphereGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SfAct } from '@sbos/types';
import { backdrop, Card, glide, mix, ramp, Rope, talk, turnTo, world, type Act, type Key } from './film3d';
import { person, walk, type Pose2 } from './people';
import { box, ground, mat, put, random, worldUv, type At } from './stage3d';

/** Easter Island: a stone giant that rocks from side to side and walks towards us. */
export function moai(): Act {
  const w = world({ sun: '#fff0d0', power: 4.3, from: [-9, 13, 12], sky: '#cfe8ff', floor: '#7f9a4c', fill: 1.8, fog: ['#cfe6f2', 40, 135] });
  const { scene, cam } = w;
  w.follow(0);
  const sky = backdrop(scene);
  ground(scene, mat('#86b04e', 'earth', 1)).scale.set(2.2, 1, 1.5);
  const sea = put(scene, new PlaneGeometry(400, 60), new MeshStandardMaterial({ color: '#2f8fce', roughness: 0.35 }), [0, 0.02, -92], false);
  sea.rotation.x = -Math.PI / 2;
  const road = put(scene, new PlaneGeometry(4.6, 130), new MeshStandardMaterial({ color: '#cf9f68', roughness: 1, map: mat('#cf9f68', 'earth').map }), [0, 0.02, -25], false);
  road.rotation.x = -Math.PI / 2;
  const rnd = random(31);
  for (const [x, z, s, h] of [[-24, -58, 19, 13], [6, -66, 15, 8], [30, -60, 20, 10]]) put(scene, worldUv(new CylinderGeometry(s * 0.3, s, h, 40, 4), 5), mat('#7ea650', 'earth', 1), [x, h / 2 - 0.4, z], false);
  for (let i = 0; i < 60; i++) {
    const [x, z] = [(rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 16), 6 - rnd() * 40];
    if (i % 3) (put(scene, new ConeGeometry(0.2, 0.5 + rnd() * 0.4, 5), mat(i % 2 ? '#6c9a3c' : '#a8c25a'), [x, 0.25, z]));
    else put(scene, new SphereGeometry(0.2 + rnd() * 0.4, 7, 5), mat('#8f8a80', 'stone'), [x, 0.06, z]);
  }
  const stone = mat('#b3a994', 'earth', 1);
  const dark = mat('#3f3a35', undefined, 1);
  /** One statue; it faces us and stands on 0,0,0. */
  const statue = (parts: 'all' | 'head' | 'body' = 'all') => {
    const g = new Group();
    const S = (dx: number, dy: number, dz: number, [x, y, z]: At, m = stone, r = 0.3) => put(g, worldUv(new RoundedBoxGeometry(dx, dy, dz, 5, Math.min(dx, dy, dz) * r), 2.2), m, [x, y + dy / 2, z]);
    if (parts !== 'head') {
      S(2.1, 2.7, 1.4, [0, 0, 0]);
      put(g, worldUv(new SphereGeometry(1, 40, 28), 2.2), stone, [0, 1.0, 0.36]).scale.set(1.0, 1.02, 0.62);
      for (const s of [-1, 1]) (S(0.42, 2.0, 0.7, [s * 1.12, 0.45, 0.1]), (S(0.62, 0.24, 0.3, [s * 0.42, 0.5, 1.02]).rotation.z = s * 0.12));
    }
    if (parts !== 'body') {
      const y = parts === 'head' ? -2.55 : 0;
      S(1.55, 2.75, 1.25, [0, 2.55 + y, 0.08]);
      S(1.62, 0.42, 0.62, [0, 4.35 + y, 0.56]);
      S(0.4, 1.25, 0.6, [0, 3.45 + y, 0.82], stone, 0.35);
      S(0.6, 0.26, 0.42, [0, 3.38 + y, 0.88]);
      S(0.86, 0.17, 0.3, [0, 3.06 + y, 0.76]);
      S(0.8, 0.17, 0.28, [0, 2.86 + y, 0.74]);
      S(1.2, 0.42, 0.52, [0, 2.45 + y, 0.6]);
      for (const s of [-1, 1]) (S(0.5, 0.34, 0.1, [s * 0.46, 4.02 + y, 0.7], dark), S(0.24, 1.5, 0.42, [s * 0.88, 3.05 + y, -0.02]));
    }
    scene.add(g);
    return g;
  };
  const hero = statue();
  const others: [Group, At, number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    others.push([statue(), i % 3 === 1 ? [side * 1.9, 0.75, -1.4 - i * 4.6] : [side * 2.1, 1.0, -6.2 - i * 4.6], side * 0.28, i % 3 === 1 ? -1 : 1]);
  }
  for (const [g, at, turn, i] of others) (g.position.set(...at), g.rotation.set((i * Math.PI) / 2, 0, turn));
  const rope = mat('#d9b878', 'plank');
  const ropes = [0, 1, 2].map(() => new Rope(scene, rope, 0.05));
  const loop = put(hero, new CylinderGeometry(0.92, 0.92, 0.17, 28), rope, [0, 4.93, 0.1]);
  loop.scale.z = 0.82;
  const crew = Array.from({ length: 6 }, () => new Card(new Group(), undefined, 1.1));
  const team = Array.from({ length: 60 }, (_, i) => crew[i % 6].copy(scene));
  const boy = new Card(scene, [-300, -520, 720, 600], 1.6);
  const pro = [new Card(scene, [-300, -500, 660, 560], 1.6), new Card(scene, [-300, -500, 660, 560], 1.5)];
  // The logs of the experts, and the fridge.
  const cart = new Group();
  scene.add(cart);
  const plank = mat('#8d5a30', 'plank');
  for (const z of [-0.9, 0.9]) box(cart, 6.2, 0.26, 0.3, plank, [0, 0.42, z]);
  for (let i = 0; i < 5; i++) box(cart, 0.3, 0.16, 2.5, plank, [-2.6 + i * 1.3, 0.66, 0]);
  const logs = Array.from({ length: 7 }, (_, i) => {
    const l = put(scene, new CylinderGeometry(0.21, 0.21, 3.4, 14), mat(i % 2 ? '#a9713a' : '#8a5a34', 'plank'), [0, 0.21, 0]);
    l.rotation.x = Math.PI / 2;
    return l;
  });
  const long = new Rope(scene, rope, 0.05);
  const fridge = new Group();
  scene.add(fridge);
  const white = new MeshStandardMaterial({ color: '#f2f6f8', roughness: 0.3 });
  put(fridge, new RoundedBoxGeometry(1.25, 2.5, 1.1, 5, 0.12), white, [0, 1.27, 0]);
  put(fridge, new BoxGeometry(1.27, 0.03, 1.12), mat('#7e8a94'), [0, 1.72, 0]);
  for (const [y, h] of [[1.25, 0.7], [2.05, 0.34]]) put(fridge, new RoundedBoxGeometry(0.07, h, 0.1, 3, 0.03), mat('#8d99a6', undefined, 0.3, 0.6), [-0.45, y, 0.6]);
  put(fridge, new BoxGeometry(0.2, 0.2, 0.02), mat('#ff5a4d'), [0.25, 2.1, 0.56]);
  put(fridge, new BoxGeometry(0.26, 0.2, 0.02), mat('#ffd60a'), [0.2, 1.35, 0.56]);
  // The arrow that shows where it wants to fall.
  const arrow = new Group();
  const green = new MeshStandardMaterial({ color: '#ffd60a', emissive: '#ffb300', emissiveIntensity: 0.9 });
  put(arrow, new CylinderGeometry(0.13, 0.13, 1.7, 14), green, [0, 0, 0.85], false).rotation.x = Math.PI / 2;
  put(arrow, new ConeGeometry(0.4, 0.8, 20), green, [0, 0, 2], false).rotation.x = Math.PI / 2;
  scene.add(arrow);

  let now = { act: 'moai_walk' as SfAct, dur: 4 };
  const BEAT = 3.6;
  /** Rocks on one edge, swings the other side forward, and lands: that is one step. */
  const step = (g: Group, t: number, z: number, big = 1, half = 1.05) => {
    const a = Math.sin(t * BEAT);
    const tilt = 0.12 * big * Math.sign(a) * Math.abs(a) ** 0.8;
    g.rotation.set(0.05 * big, 0.26 * big * Math.cos(t * BEAT), -tilt);
    g.position.set(0.18 * big * Math.sin(t * BEAT), Math.abs(Math.sin(tilt)) * half, z);
  };
  const headAt = (side: number): At => {
    const p = hero.localToWorld(loop.position.clone().set(side * 0.9, 4.93, 0.1));
    return [p.x, p.y, p.z];
  };
  const speed = (act: SfAct) => (act === 'moai_go' ? 0.95 : act === 'moai_walk' ? 0.8 : act === 'moai_end' ? 0.75 : 0);
  const KEYS: Partial<Record<SfAct, (z: number) => Key[]>> = {
    moai_walk: (z) => [[0, [1.5, 0.75, z + 9.4], [0, 3.9, z]], [0.3, [-1.6, 0.8, z + 11], [0.1, 3.7, z]], [1, [-2.6, 1.5, z + 12.8], [0.1, 3.3, z]]],
    moai_laugh: () => [[0, [1.2, 1.4, 7.8], [0, 1.9, 0.6]], [0.5, [0.2, 1.3, 8.8], [0, 2.2, 0.3]], [1, [-0.6, 1.1, 10.2], [0, 2.7, 0]]],
    moai_drag: () => [[0, [11, 4.2, 12], [5.5, 0.9, 0]], [0.45, [5.4, 2.4, 11.5], [2.4, 1.0, 0]], [0.56, [4.2, 1.1, 8.6], [2.0, 0.9, 0.6]], [1, [3.6, 1.8, 12.5], [2.3, 1.2, 0]]],
    moai_fallen: () => [[0, [0.6, 1.7, 5.4], [-0.3, 1.1, -2]], [0.5, [0.2, 3.4, 6.6], [0, 0.6, -5]], [1, [0, 7.4, 9.5], [0, 0, -7]]],
    moai_belly: () => [[0, [-3.4, 1.4, 10], [0.2, 2.2, 0.6]], [0.32, [-12, 1.6, 4], [0, 2.5, 0.9]], [1, [-13.6, 2.0, 2.4], [0, 2.6, 0.9]]],
    moai_ropes: () => [[0, [5.6, 6.4, 15], [0, 2.2, 0]], [0.5, [0, 3.4, 18.5], [0, 2.3, 0]], [1, [-2.6, 1.4, 18.5], [0, 2.6, 0]]],
    moai_go: (z) => [[0, [-2.8, 0.9, z + 15.5], [0, 2.7, z]], [0.5, [2.6, 0.8, z + 16.5], [0, 2.7, z]], [1, [3.8, 3.8, z + 20], [0, 2.3, z]]],
    moai_fridge: () => [[0, [1.6, 1.5, 6.2], [0, 1.4, 0]], [1, [-1.4, 1.3, 6.9], [0, 1.45, 0]]],
    moai_end: () => [[0, [-0.3, 1.5, 5.2], [-0.75, 1.55, 0.6]], [0.45, [0.2, 1.5, 7.4], [0, 2.0, 0]], [1, [0.4, 2.2, 12.5], [0.5, 2.4, 2]]],
  };
  const zOf = (act: SfAct, t: number, dur: number) => (act === 'moai_end' ? mix(-9, 3.2, t / dur) : speed(act) * t - 3);
  return {
    scene, cam,
    look: (t) => glide(cam, KEYS[now.act]!(zOf(now.act, t, now.dur)), t / now.dur),
    pose(act, t, dur) {
      now = { act, dur };
      this.look(t);
      const k = t / dur;
      const z = zOf(act, t, dur);
      sky.position.set(cam.position.x, sky.position.y, 0);
      const walks = act === 'moai_walk' || act === 'moai_go' || act === 'moai_end';
      hero.visible = act !== 'moai_fallen' && act !== 'moai_fridge';
      loop.visible = act === 'moai_ropes' || act === 'moai_go';
      hero.scale.setScalar(1);
      if (walks) step(hero, t, z);
      else if (act === 'moai_drag') {
        const stuck = ramp(k, 0.4, 0.52);
        const x = mix(-1.6, 0, ramp(k, 0, 0.5)) + stuck * 0.03 * Math.sin(t * 24);
        hero.scale.setScalar(0.92);
        hero.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
        hero.position.set(x - 2.4, 1.5, 0);
        hero.rotation.y = 0;
      } else {
        const lean = act === 'moai_belly' ? 0.13 * ramp(k, 0.4, 0.62) + 0.025 * Math.sin(t * 5) * ramp(k, 0.62, 0.7) : 0;
        const first = act === 'moai_ropes' ? ramp(k, 0.42, 0.5) : 0;
        hero.rotation.set(lean, 0, 0);
        hero.position.set(0, 0, act === 'moai_laugh' ? -0.9 : 0);
        if (first) step(hero, t, 0, 0.55 * first);
      }
      hero.updateMatrixWorld();
      others.forEach(([g]) => (g.visible = act === 'moai_fallen'));
      arrow.visible = act === 'moai_belly' && k > 0.45;
      arrow.position.set(-1, 3.6, 0.95 + 0.18 * Math.sin(t * 7));
      arrow.rotation.x = 0.22;
      arrow.scale.setScalar(0.3 + 0.32 * ramp(k, 0.45, 0.55));
      cart.visible = act === 'moai_drag';
      logs.forEach((l, i) => {
        l.visible = act === 'moai_drag';
        const jam = ramp(k, 0.42, 0.54);
        l.position.set(-2.9 + i * 0.95 + 0.4 * ramp(k, 0, 0.45), 0.21 + jam * (i === 5 ? 0.35 : i === 6 ? 0.1 : 0), i === 6 ? jam * 0.6 : 0);
        l.rotation.set(Math.PI / 2, 0, jam * (i === 5 ? 0.7 : i === 6 ? -0.55 : i === 4 ? 0.3 : 0));
      });
      if (cart.visible) cart.position.x = hero.position.x + 2.4;
      fridge.visible = act === 'moai_fridge';
      if (fridge.visible) step(fridge, t, 0.3 * t - 0.6, 0.95, 0.6);

      // Eighteen people: six left, six right, six behind. With the logs there are sixty.
      const rig = act === 'moai_ropes' || act === 'moai_go';
      const drag = act === 'moai_drag';
      const heave = Math.sin(t * BEAT);
      const jammed = drag && k > 0.46;
      crew.forEach((s, i) => s.draw((c) => {
        const pull = drag ? 0.4 + 0.08 * Math.sin(t * 5 + i) : 0.5 + 0.5 * heave;
        const p: Pose2 = drag
          ? { kit: 'islander', n: i, t, mood: 'strain', lean: 0.4, sink: 14 + (jammed ? 12 : 0), feet: jammed ? [[-80 + 4 * Math.sin(t * 20 + i), 0], [34, 0]] : walk((t * 0.8 + i / 6) % 1), hands: [[34, 42], [66, 30]] }
          : { kit: 'islander', n: i, t, mood: i % 3 ? 'happy' : 'strain', mouth: 0.4 + 0.5 * Math.max(0, heave), lean: -0.12 - 0.3 * (i < 3 ? pull : 1 - pull), sink: 8 + 10 * (i < 3 ? pull : 1 - pull), feet: [[-38, 0], [44, 0]], hands: [[62, 26], [84, 18]], look: [0.6, -0.5] };
        person(c, p);
      }));
      const spots: At[][] = [[], [], []];
      team.forEach((m, i) => {
        m.visible = rig ? i < 18 : drag;
        if (!m.visible) return;
        if (drag) {
          m.position.set(3.6 + Math.floor(i / 2) * 0.62 + hero.position.x + 2.4, 0, i % 2 ? 0.55 : -0.55);
          m.scale.x = 1;
          m.rotation.y = 0;
          return;
        }
        const g = Math.floor(i / 6);
        const n = i % 6;
        const come = act === 'moai_ropes' ? 1 - ramp(k, 0.02 + g * 0.1, 0.24 + g * 0.1) : 0;
        const base = act === 'moai_go' ? z : 0;
        const at: At = g < 2 ? [(g ? 1 : -1) * (1.95 + n * 0.3 + come * 7), 0, base + 1.9 + n * 0.5] : [-0.5 + (n % 2) * 1.0, 0, base - 2.6 - n * 0.55 - come * 7];
        m.position.set(...at);
        m.position.y = come > 0 && come < 1 ? Math.abs(Math.sin(t * 12 + i)) * 0.12 : 0;
        // The left and the right team pull in turn.
        m.geometry = crew[g === 1 ? 3 + (n % 3) : n % 3].mesh.geometry;
        m.material = crew[g === 1 ? 3 + (n % 3) : n % 3].mesh.material;
        m.scale.x = g === 1 ? -1 : 1;
        turnTo(m, cam);
        spots[g].push(at);
      });
      ropes.forEach((r, g) => {
        r.mesh.visible = rig && (act === 'moai_go' || k > 0.24 + g * 0.1);
        if (!r.mesh.visible) return;
        const [a, b] = [spots[g][0], spots[g][5]];
        r.span(g < 2 ? headAt(g ? 1 : -1) : headAt(0), g < 2 ? [mix(a[0], b[0], 0.75), 1.0, mix(a[2], b[2], 0.75)] : [0, 1.0, b[2]]);
      });
      long.mesh.visible = drag;
      if (drag) long.span([hero.position.x + 5.4, 0.7, 0], [hero.position.x + 27, 1.15, 0]);

      // The islander who knew it all along, with the yellow scarf.
      const kid = act !== 'moai_drag' && act !== 'moai_ropes' && act !== 'moai_go' && act !== 'moai_belly';
      boy.mesh.visible = kid;
      if (kid) {
        const home: Partial<Record<SfAct, At>> = { moai_walk: [1.3, 0, z + 2.3], moai_laugh: [1.25, 0, 1.0], moai_fallen: [0.5, 0, -1.2], moai_fridge: [-1.1, 0, 0.3 * t - 0.35], moai_end: [1.6, 0, 1.4] };
        boy.mesh.position.set(...home[act]!);
        turnTo(boy.mesh, cam);
        boy.mesh.scale.x = act === 'moai_walk' || act === 'moai_laugh' || act === 'moai_end' ? -1 : 1;
        const rock = Math.sin(t * BEAT);
        const poses: Partial<Record<SfAct, Partial<Pose2>>> = {
          moai_walk: { mood: 'smug', mouth: k > 0.4 ? talk(t) : 0, feet: walk((t * 0.9) % 1, 44, 26), hands: [[Math.sin(t * 5) * 30, 72], [118, -30 + 6 * Math.sin(t * 8)]], look: [0.4, -0.5] },
          moai_laugh: { mood: 'bored', hands: [[-30, 74], [34, 70]], look: [0.9, 0], nod: 0.03 },
          moai_fallen: { mood: 'smug', hands: [[-84, 0], [92, -8]], look: [0, 0], nod: 0.04 * Math.sin(t * 4) },
          moai_fridge: { mood: 'strain', lean: 0.3 + 0.1 * rock, sink: 14 + 8 * rock, feet: [[-70 + 14 * rock, 0], [24 + 14 * rock, 0]], hands: [[66, -26 + 14 * rock], [92, 10 + 14 * rock]] },
          moai_end: { mood: 'happy', mouth: k > 0.5 ? 0.8 : 0, hands: k > 0.5 ? [[-104, -58 + 14 * Math.sin(t * 10)], [118, -54 + 14 * Math.sin(t * 10 + 1)]] : [[-30, 74], [118, -36]], look: [0.6, -0.3] },
        };
        boy.draw((c) => person(c, { kit: 'islander', n: 0, scarf: true, t, mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]], ...poses[act] }));
      }
      const wise = act === 'moai_laugh' || act === 'moai_belly' || act === 'moai_end' || act === 'moai_drag' || act === 'moai_fallen';
      pro.forEach((p, i) => {
        p.mesh.visible = wise && !(i && (act === 'moai_end' || act === 'moai_drag' || act === 'moai_fallen' || act === 'moai_belly'));
        if (!p.mesh.visible) return;
        const at: At = act === 'moai_laugh' ? [i ? -0.2 : -1.35, 0, i ? 0.3 : 0.9] : act === 'moai_belly' ? [-0.2, 0, 2.7] : act === 'moai_end' ? [-0.85, 0, 1.3] : act === 'moai_fallen' ? [-0.75, 0, -0.9] : [1.25, 0, 2.2];
        p.mesh.position.set(...at);
        turnTo(p.mesh, cam);
        const ha = Math.sin(t * 13 + i);
        p.mesh.scale.x = act === 'moai_belly' ? -1 : act === 'moai_end' || act === 'moai_drag' ? -1 : 1;
        const q: Partial<Record<SfAct, Partial<Pose2>>> = {
          moai_laugh: { mood: 'happy', mouth: 0.75 + 0.25 * ha, lean: 0.1 + 0.08 * ha, hands: i ? [[30, 44], [44, 40]] : [[24, 40], [110, -20 + 8 * ha]], nod: 0.08 * ha },
          moai_belly: { mood: k > 0.6 ? 'shock' : 'calm', mouth: k > 0.6 ? 0.8 : talk(t), hands: [[-30, 74], [96, -24]], look: [0.6, -0.5] },
          moai_drag: { mood: jammed ? 'shock' : 'smug', mouth: jammed ? 0.7 : talk(t), hands: jammed ? [[-104, -60], [118, -54]] : [[-30, 74], [96, -36 + 26 * Math.sin(t * 6)]] },
          moai_fallen: { mood: 'calm', hands: [[-30, 74], [52, -76]], look: [0.5, 0.6], nod: 0.05 * Math.sin(t * 3) },
          moai_end: k < 0.62 ? { mood: 'angry', mouth: talk(t), hands: [[-30, 60], [70, -20 + 26 * Math.sin(t * 9)]], nod: 0.1 * Math.sin(t * 9) } : { mood: 'shock', mouth: 1, hands: [[-104, -60], [118, -54]], look: [0, -0.6] },
        };
        p.draw((c) => person(c, { kit: 'scholar', n: i, t: t + i, mood: 'calm', feet: [[-28, 0], [28, 0]], hands: [[-30, 74], [40, 74]], ...q[act] }));
      });
    },
  };
}
