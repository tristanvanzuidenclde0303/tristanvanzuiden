import { CircleGeometry, Mesh, Quaternion, Vector3 } from 'three';
import { DAWN, flash, frame, mix, mixV, NIGHT, pop, ramp, rnd, run, say, shot, stuff, tagsOver, walk, World, type C2, type Fable, type Mood, type Pose, type Tag, type V } from './fable';

/**
 * Christmas 1914, a true story: along parts of the front British and German soldiers sang, climbed out of the trenches,
 * swapped presents and in some places kicked a ball. The two men and what they say are ours.
 */
const COLD: Mood = { ...NIGHT, top: '#0a1230', low: '#33508f', halo: '#4a66ac', fog: '#2a4278', near: 8, far: 46, power: 2.3, soft: 1.35, bloom: 0.5 };
const MORNING: Mood = { ...DAWN, top: '#6f9fd6', low: '#ffdcb4', halo: '#8a5a34', fog: '#e8d2c4', power: 2.6, fill: '#d2dcff', soft: 1.2, bloom: 0.22 };
const GOLD = '#ffd60a', MEET = 15.6;
type Side = 'tom' | 'fritz';

export function truce(): Fable {
  const w = new World();
  const g = w.cast;
  const snow = new Mesh(new CircleGeometry(130, 48), stuff('#dfe9ff', 0.95));
  snow.rotation.x = -Math.PI / 2;
  snow.receiveShadow = true;
  w.scene.add(snow);
  const cues: Fable['cues'] = [[0, 'hit'], [1.5, 'no', 0.7], [2.4, 'whoosh'], [5.8, 'warm'], [6.6, 'warm', 0.7], [9.4, 'whoosh'], [10.6, 'thud', 0.6], [11, 'no', 0.8], [13, 'whoosh', 0.7], [MEET, 'give'], [19, 'whoosh'], [19.6, 'pop'], [21, 'thud', 0.5], [22.2, 'thud', 0.5], [23.4, 'thud', 0.5], [24.6, 'give', 0.6], [26, 'whoosh'], [26.8, 'no'], [29.6, 'thud'], [31.2, 'no', 0.8], [33.4, 'warm'], [35.6, 'end']];
  return {
    dur: 39, lift: MEET, cues,
    draw(t: number, c: C2) {
      const tags: Tag[] = [];
      let [a, b, k]: [Mood, Mood, number] = [COLD, COLD, 0];
      const soldier = (side: Side, p: Partial<Pose> & { at: V }, o: { gun?: V | false; hero?: boolean; bare?: boolean } = {}) => {
        const col = side === 'tom' ? '#c9ad6e' : '#8fb0cf';
        const q = g.person({ col, glow: o.hero ? 1.5 : 1.1, t, scarf: o.hero ? (side === 'tom' ? GOLD : '#e8443a') : undefined, face: 'calm', ...p });
        const yaw = (p.turn ?? 0) + (p.head?.[0] ?? 0);
        const hq = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
        const at = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(q.r).applyQuaternion(hq).add(q.head);
        if (!o.bare) {
          if (side === 'tom') { g.ball(at(0, 0.66, -0.05), [q.r * 1.12, q.r * 0.4, q.r * 1.1], '#7d6a3a', 1.1, 0.018, hq); g.ball(at(0, 0.5, 0.72), [q.r * 0.7, q.r * 0.08, q.r * 0.5], '#5a4a28', 1, 0.016, hq); }
          else { g.ball(at(0, 0.56, -0.05), [q.r * 1.06, q.r * 0.6, q.r * 1.06], '#3a4358', 1.1, 0.018, hq); g.seg(at(0, 1.1, -0.05), at(0, 1.62, -0.05), q.r * 0.07, '#e2b13c', 1.4, 0.012); g.ball(at(0, 0.36, 0.05), [q.r * 1.2, q.r * 0.07, q.r * 1.2], '#2a3146', 1, 0.014, hq); }
        }
        if (o.gun) {
          const f = new Vector3(...o.gun).normalize();
          const m = q.hands[1].clone().lerp(q.hands[0], 0.5);
          g.seg(m.clone().addScaledVector(f, -0.34), m.clone().addScaledVector(f, 0.18), 0.045, '#7a4a2c', 1, 0.016);
          g.seg(m.clone().addScaledVector(f, 0.18), m.clone().addScaledVector(f, 0.78), 0.022, '#4a4f60', 1.1, 0.014);
        }
        return q;
      };
      const AIM: [V, V] = [[0.12, -0.02, 0.5], [-0.05, -0.04, 0.26]];
      const flakes = (n: number) => { for (let i = 0; i < n; i++) { const y = (((rnd(i + 5) * 6 - t * (0.6 + rnd(i))) % 6) + 6) % 6; g.ball(new Vector3(-4 + rnd(i + 90) * 8 + Math.sin(t + i) * 0.3, y, -7 + rnd(i + 190) * 9), 0.018 + rnd(i + 7) * 0.02, '#ffffff', 1.3, 0); } };
      /** A wall of sandbags across the picture at z. */
      const bags = (z: number, high = 3, half = 5) => { for (let r = 0; r < high; r++) for (let i = 0; i < half * 4; i++) g.ball(new Vector3(-half + (i + (r % 2) * 0.5) * 0.52, 0.12 + r * 0.22, z + rnd(i + r * 9) * 0.05), [0.3, 0.14, 0.2], ['#a8936c', '#97835f', '#b5a078'][(i + r) % 3], 0.9, 0.016); };
      const posts = (z: number) => { for (let i = 0; i < 9; i++) { const x = -4.4 + i * 1.1; if (Math.abs(x) < 1) continue; g.seg(new Vector3(x, 0, z), new Vector3(x + 0.08, 0.75, z), 0.035, '#5a4030', 1, 0.012); if (Math.abs(x + 1.1) >= 1 && i < 8) g.seg(new Vector3(x, 0.62, z), new Vector3(x + 1.1, 0.5 + rnd(i) * 0.2, z), 0.01, '#2a2c3a', 1, 0); } };
      const tree = (x: number, z: number, s = 1, lit = 1) => { g.seg(new Vector3(x, 0, z), new Vector3(x, 0.4 * s, z), 0.05 * s, '#6a4030'); for (let i = 0; i < 4; i++) g.ball(new Vector3(x, (0.45 + i * 0.27) * s, z), [(0.46 - i * 0.1) * s, 0.2 * s, (0.46 - i * 0.1) * s], '#2f8a4e', 1, 0.016); for (let i = 0; i < 14; i++) { const r = (0.44 - Math.floor(i / 4) * 0.1) * s; const o = i * 1.7; g.ball(new Vector3(x + Math.sin(o) * r, (0.47 + Math.floor(i / 4) * 0.27) * s, z + Math.cos(o) * r), 0.034 * s * (1 + 0.25 * Math.sin(t * 9 + i * 3)), '#ffc95a', 6 * lit, 0); } g.ball(new Vector3(x, 1.56 * s, z), 0.08 * s, GOLD, 6 * lit, 0); };
      const troop = (side: Side, n: number, z: number, turn: number, f: (i: number) => Partial<Pose>, gun: V | false = false, gap = 0) => { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.82 + (gap && (i < n / 2 ? -gap : gap)); soldier(side, { at: [x, 0, z + rnd(i) * 0.3], turn, size: 0.95 + rnd(i + 3) * 0.12, ...f(i) }, { gun }); } };

      g.begin();
      w.lamp.intensity = 0;
      if (t < 2.4) {
        // Two men who have never met, with an order to shoot.
        const shake = 0.012 * Math.sin(t * 40);
        flakes(130);
        posts(-2.6);
        soldier('tom', { at: [-0.78, 0, 0], turn: 1.15, face: 'scared', hands: AIM.map((h) => [h[0], h[1] + shake, h[2]]) as [V, V], head: [-0.35, 0, 0] }, { gun: [1, 0.02, 0.15], hero: true });
        soldier('fritz', { at: [0.78, 0, 0], turn: -1.15, face: 'scared', hands: AIM.map((h) => [-h[0], h[1] - shake, h[2]]) as [V, V], head: [0.35, 0, 0] }, { gun: [-1, 0.02, 0.15], hero: true });
        shot(w.cam, t / 2.4, [0, 1.45, 5.6], [0, 1.4, 4.5], [0, 1.4, 0], [0, 1.3, 0], 40);
      } else if (t < 5.8) {
        // The trench: cold, and far from home.
        const u = t - 2.4;
        flakes(150);
        bags(-1.2, 5);
        troop('tom', 5, -0.5, 0.1, (i) => ({ face: i % 2 ? 'sad' : 'shut', hands: [[0.06, -0.28, 0.26], [-0.06, -0.28, 0.26]], head: [0.1 * Math.sin(i), 0.12, 0] }));
        const q = soldier('tom', { at: [0, 0, 0.7], face: 'sad', lean: 0.12, hands: [[0.05, -0.14 + 0.012 * Math.sin(t * 34), 0.34], [-0.05, -0.14 + 0.012 * Math.cos(t * 34), 0.34]], head: [0.03 * Math.sin(t * 30), 0.12, 0] }, { hero: true });
        w.lamp.position.set(0.9, 1.2, 1.9);
        w.lamp.intensity = 3.5;
        tags.push({ p: q.over.clone().add(new Vector3(0, 0.12, 0)), txt: 'CHRISTMAS EVE, 1914', col: '#ffffff', big: 0.95 });
        shot(w.cam, u / 3.4, [0.6, 1.5, 5.0], [0.2, 1.4, 4.0], [0, 1.4, 0.4], [0, 1.3, 0.5], 40);
      } else if (t < 9.4) {
        // A small tree on the other side, and a song that both sides know.
        const u = t - 5.8;
        flakes(120);
        bags(1.5, 3);
        bags(-5.2, 3);
        posts(-2);
        for (const x of [-1.5, 0, 1.5]) tree(x, -4.8, 1.15, ramp(u, 0.1 + Math.abs(x) * 0.4, 0.5 + Math.abs(x) * 0.4));
        troop('fritz', 6, -6, 0, (i) => ({ face: Math.sin(t * 5 + i) > 0 ? 'happy' : 'calm', head: [0, 0, 0.08 * Math.sin(t * 2 + i)] }));
        const q = soldier('tom', { at: [-0.45, -0.25, 2.2], turn: Math.PI - 0.35, face: 'calm', head: [0, -0.05, 0] }, { hero: true });
        soldier('tom', { at: [0.65, -0.3, 2.3], turn: Math.PI + 0.2 });
        void q;
        tags.push({ p: new Vector3(0, 2.3, -5.4), txt: '\u266a SILENT NIGHT \u266a', col: '#ffe08a', big: 1.5 * pop(u, 0.8, 1.2) + 0.01 });
        shot(w.cam, u / 3.6, [0.2, 1.75, 6.2], [0.1, 1.7, 4.9], [0, 1.2, -2], [0, 1.25, -4], 38);
      } else if (t < 13) {
        // One man climbs out without his rifle, while everybody aims at him.
        const u = t - 9.4;
        flakes(120);
        bags(-5.2, 3);
        for (const x of [-1.8, 1.8]) tree(x, -4.8, 1.1);
        posts(-3.6);
        const go = ramp(u, 0.1, 3.6);
        const q = soldier('fritz', { at: [0, 0, mix(-4.2, -1.4, go)], face: 'scared', ...walk(u * 0.95, 0.8), hands: [[-0.34, 0.44, 0.05], [0.34, 0.44, 0.05]] }, { hero: true });
        bags(1.7, 3);
        for (const x of [-0.58, 0.58]) soldier('tom', { at: [x, -0.15, 2.3], turn: Math.PI + (x > 0 ? 0.35 : -0.35), hands: AIM }, { gun: [-x * 0.35, 0, -1] });
        if (u > 0.9) tags.push({ p: q.over.clone().add(new Vector3(0, 0.35, 0)), txt: 'DON\'T SHOOT!', col: '#ffffff', big: 1.5 });
        shot(w.cam, u / 3.6, [0, 1.75, 6.0], [0, 1.65, 5.2], [0, 1.2, -2], [0, 1.15, -2], 38);
      } else if (t < 19) {
        // The other one lays down his rifle, and they shake hands.
        const u = t - 13;
        flakes(110);
        bags(-5.4, 3);
        for (const x of [-1.9, 0, 1.9]) tree(x, -5, 1.1);
        posts(-3.8);
        const near = ramp(u, 0, 2.2);
        const grip = ramp(u, 2.2, 2.6);
        const pump = grip * 0.05 * Math.sin(t * 11);
        const glad = t > MEET;
        const tom = soldier('tom', { at: [mix(-1.35, -0.52, near), 0, mix(0.9, 0, near)], turn: mix(1.8, 1.15, near), ...(near < 1 ? walk(u * 1.1) : {}), face: glad ? 'happy' : 'calm', head: [-0.35 * near, 0, 0], ...(near >= 1 ? { hands: [[-0.06, -0.55, 0.03], [0.1, mix(-0.5, -0.2, grip) + pump, 0.45 * grip]] as [V, V] } : {}) }, { hero: true });
        const fritz = soldier('fritz', { at: [mix(1.5, 0.52, near), 0, mix(-1.4, 0, near)], turn: mix(-0.9, -1.15, near), ...(near < 1 ? walk(u * 1.1 + 0.3) : {}), face: glad ? 'happy' : 'calm', head: [0.35 * near, 0, 0], ...(near >= 1 ? { hands: [[-0.1, mix(-0.5, -0.2, grip) + pump, 0.45 * grip], [0.06, -0.55, 0.03]] as [V, V] } : {}) }, { hero: true });
        if (glad) {
          tags.push(u < 4.2 ? { p: tom.over.clone().add(new Vector3(0, 0.1, 0)), txt: 'MERRY CHRISTMAS', col: GOLD, big: 1.05 } : { p: fritz.over.clone().add(new Vector3(0, 0.2, 0)), txt: 'FROHE WEIHNACHTEN', col: '#ffb0a8', big: 1.0 });
          const come = ramp(u, 3.4, 5.6);
          for (let i = 0; i < 6; i++) soldier(i % 2 ? 'fritz' : 'tom', { at: [(i % 2 ? 1 : -1) * mix(3.4, 1.5 + (i >> 1) * 0.35, come), 0, -1.3 - (i >> 1) * 0.8], turn: (i % 2 ? -1 : 1) * 0.9, ...(come < 1 ? walk(t * 1.1 + i * 0.3) : {}), face: 'happy' });
        }
        w.lamp.position.set(0, 1.4, 1.5);
        w.lamp.intensity = 3 * ramp(t, MEET - 0.5, MEET + 0.3);
        shot(w.cam, u / 6, [0.3, 1.35, 5.6], [0, 1.4, 4.2], [0, 1.25, 0], [0, 1.4, 0], 40);
      } else if (t < 26) {
        // Football in no man's land.
        const u = t - 19;
        [a, b, k] = [COLD, MORNING, ramp(u, 0, 5) * 0.75];
        flakes(70);
        bags(-7.5, 3);
        for (const x of [-2.4, 2.4]) tree(x, -7, 1.2);
        // Two caps make a goal.
        for (const x of [-1.1, 1.1]) g.ball(new Vector3(x, 0.08, -5.2), [0.24, 0.1, 0.24], '#7d6a3a', 1, 0.018);
        const kicks = [0, 2, 3.2, 4.4, 5.6];
        const spots: V[] = [[-0.62, 0.13, 0.7], [0.72, 0.13, -0.5], [-0.8, 0.13, -1.9], [0.7, 0.13, -3.1], [-0.2, 0.3, -5.9]];
        let n = 0;
        while (n < 4 && u > kicks[n + 1]) n++;
        const f = n < 4 ? ramp(u, kicks[n + 1] - 0.75, kicks[n + 1]) : 1;
        const p = n < 4 ? mixV(spots[n], spots[n + 1], f) : spots[4];
        g.ball(new Vector3(p[0], p[1] + Math.sin(f * Math.PI) * (n === 3 ? 0.5 : 0.35) * (n < 4 ? 1 : 0), p[2]), 0.14, '#a8683a', 1.2, 0.02);
        for (let i = 0; i < 4; i++) {
          // Everybody waits at his own spot, kicks when the ball is there and then runs along.
          const m = spots[i];
          const after = ramp(u, kicks[i + 1], kicks[i + 1] + 1.6);
          const [x, z] = [m[0] * (1 + after * 0.15) + (m[0] > 0 ? 0.3 : -0.3), m[2] - after * 0.7 + 0.05];
          const won = u > 5.6;
          const kick = ramp(u, kicks[i + 1] - 0.95, kicks[i + 1] - 0.7) * (1 - ramp(u, kicks[i + 1] - 0.55, kicks[i + 1] - 0.2));
          const side: Side = i % 2 ? 'fritz' : 'tom';
          soldier(side, { at: [x, won ? Math.abs(Math.sin(t * 6 + i)) * 0.22 : 0, z], turn: won ? -x * 0.3 : Math.atan2(p[0] - x, p[2] - z), ...(won ? { hands: [[-0.42, 0.42, 0], [0.42, 0.42, 0]] as [V, V] } : kick > 0.02 ? { feet: [[-0.08, 0, -0.1], [0.08, 0.2 * kick, 0.5 * kick]] as [V, V], hands: [[-0.35, -0.3, 0.1], [0.35, -0.3, -0.1]] as [V, V], lean: -0.15 * kick } : run(t * 1.5 + i * 0.37)), face: 'glad' }, { hero: i < 2 });
        }
        if (u > 5.6) tags.push({ p: new Vector3(0, 2.4, -2), txt: 'GOAL!', col: GOLD, big: 2 * pop(u, 5.6, 5.9) + 0.01 });
        shot(w.cam, u / 7, [0.7, 2.5, 6.6], [0, 2.5, 5.4], [0, 0.9, -0.4], [0, 1.0, -1.8], 42);
      } else if (t < 29.6) {
        // Morning. A whistle, and an order.
        const u = t - 26;
        [a, b, k] = [MORNING, MORNING, 0];
        bags(-5.4, 3);
        posts(-3.8);
        const part = ramp(u, 1.5, 3.6);
        const tom = soldier('tom', { at: [mix(-0.5, -1.05, part), 0, mix(0, 1.6, part)], turn: part > 0.05 ? -0.5 : 1.0, ...(part > 0.05 ? walk(u * 0.9, 0.7) : { hands: [[-0.07, -0.5, 0.05], [0.12, -0.2, 0.42]] as [V, V] }), face: 'sad', head: [part > 0.05 ? 0.5 : -0.3, 0.05, 0] }, { hero: true });
        soldier('fritz', { at: [mix(0.5, 1.0, part), 0, mix(0, -2.6, part)], turn: part > 0.05 ? Math.PI - 0.3 : -1.0, ...(part > 0.05 ? walk(u * 0.9, 0.7) : { hands: [[-0.12, -0.2, 0.42], [0.07, -0.5, 0.05]] as [V, V] }), face: 'sad', head: [part > 0.05 ? 0.7 : 0.3, 0.05, 0] }, { hero: true });
        void tom;
        if (u > 0.7) tags.push({ p: new Vector3(0, 2.25, 0), txt: 'BACK TO THE TRENCHES!', col: '#ff5a5a', big: 1.1 });
        shot(w.cam, u / 3.6, [0, 1.4, 5.0], [0, 1.5, 5.8], [0, 1.3, 0], [0, 1.25, 0], 40);
      } else if (t < 35.6) {
        // The order is the same as before. He is not.
        const u = t - 29.6;
        [a, b, k] = [MORNING, COLD, 0.45];
        flakes(90);
        bags(1.25, 3);
        const drop = ramp(u, 2.6, 3.6);
        const officer = g.person({ at: [0.85, 0, -0.35], turn: -0.75, size: 1.12, col: '#8a7446', glow: 1.2, face: u < 3.2 ? 'angry' : 'cold', hands: u < 2.6 ? [[-0.1, 0.05, 0.5], [0.06, -0.5, 0]] : undefined, head: [0.1, 0, 0] });
        g.ball(officer.head.clone().add(new Vector3(0, officer.r * 0.66, 0)), [officer.r * 1.15, officer.r * 0.42, officer.r * 1.15], '#5f4f2a', 1, 0.018);
        const aim = 1 - drop;
        const q = soldier('tom', { at: [-0.35, 0, 0.35], turn: 0.25, face: u < 2.4 ? 'scared' : u < 3.4 ? 'cry' : 'sad', hands: [[mix(-0.05, 0.12, aim), mix(-0.5, -0.05, aim), mix(0.2, 0.5, aim)], [mix(0.05, -0.05, aim), mix(-0.46, -0.07, aim), mix(0.2, 0.26, aim)]], head: [0, drop * 0.1, 0] }, { gun: [mix(0.9, 0.15, aim), mix(-0.5, 0.02, aim), 1], hero: true });
        if (u < 2.6) tags.push({ p: officer.over.clone().add(new Vector3(0, 0.14, 0)), txt: 'SHOOT HIM!', col: '#ff5a5a', big: 1.35 });
        else if (u > 3.4) tags.push({ p: q.over.clone().add(new Vector3(0.1, 0.16, 0)), txt: 'I CAN\'T. HE\'S MY FRIEND.', col: '#ffffff', big: 1.2 });
        shot(w.cam, u / 6, [0.2, 1.45, 5.4], [-0.1, 1.4, 4.4], [0.15, 1.35, 0], [0.05, 1.35, 0], 40);
      } else {
        const u = t - 35.6;
        [a, b, k] = [COLD, MORNING, 0.7];
        flakes(90);
        for (const x of [-1.5, 1.5]) tree(x, -2, 1.2);
        for (const [side, x] of [['tom', -0.4], ['fritz', 0.4]] as const) soldier(side, { at: [x, 0, 0], turn: -x * 0.5, face: 'happy', hands: x < 0 ? [[-0.08, -0.55, 0], [0.4, 0.0, -0.05]] : [[-0.4, 0.0, -0.05], [0.08, -0.55, 0]] }, { hero: true });
        shot(w.cam, u / 3.4, [0, 1.35, 5.6], [0, 1.35, 4.7], [0, 1.6, 0], [0, 1.55, 0], 40);
      }
      g.end();
      w.light(a, b, k, [0, 0, 0], [-6, 11, 8]);
      c.drawImage(w.render(), 0, 0);
      tagsOver(c, w, tags, 116);
      frame(c, 0.45);
      say(c, t, 0, 2.3, ['ORDERED TO SHOOT.', 'HE DID THIS.'], 300, 108);
      say(c, t, 35.8, 37.6, ['A TRUE STORY', 'CHRISTMAS 1914'], 300, 104);
      say(c, t, 37.7, 40, ['WOULD YOU', 'HAVE SHOT?'], 300, 112);
      for (const [x, s] of [[MEET, 0.6], [24.6, 0.35]]) flash(c, s * (1 - ramp(t, x, x + 0.35)) * (t >= x ? 1 : 0));
    },
  };
}
