import { CapsuleGeometry, CircleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { clamp, flash, frame, label, mix, pop, ramp, rnd, shot, stuff, World, W, type C2, type Fable, type V } from './fable';
import { air, box, confetti, counter, DAY, earth, land, nameAt, onBall, over, plate, SPACE, stars, title, YELLOW } from './globe';

/** Does everyone on earth fit in one small country? Four people on every square metre; 8.3 billion people (2026), areas from Wikipedia. */
const PEOPLE = 8.3e9;
const DENSE = 4e6;
/** `a` the country comes up, `full` the last one has landed. */
const STEPS = [
  { id: 'va', txt: 'VATICAN CITY', km: 0.49, a: -0.6, full: 5.2 },
  { id: 'sm', txt: 'SAN MARINO', km: 61, a: 6.4, full: 9 },
  { id: 'mt', txt: 'MALTA', km: 316, a: 10, full: 12.2 },
  { id: 'sg', txt: 'SINGAPORE', km: 744, a: 13, full: 15.2 },
  { id: 'lu', txt: 'LUXEMBOURG', km: 2586, a: 16.4, full: 20.4 },
];
const EMPTY = 22.4;
const YOU = 26;
const Z = 3.9;
const T = 0.13;
const SIZE = 0.05;
const COLS = ['#ff5a5f', '#ffb703', '#3ddc97', '#4cc9f0', '#b388ff', '#ff8fab', '#f1f5ff', '#ff7b2e'];
const says = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} BILLION` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MILLION`;

export function crowd(): Fable {
  const w = new World();
  const day = new Group();
  w.scene.add(day);
  const sea = new Mesh(new CircleGeometry(120, 64), new MeshStandardMaterial({ color: '#1673c4', roughness: 0.35, metalness: 0.1 }));
  sea.rotation.x = -Math.PI / 2;
  sea.receiveShadow = true;
  day.add(sea);
  const rings = Array.from({ length: 3 }, () => { const m = new Mesh(new CircleGeometry(1, 72), new MeshStandardMaterial({ color: '#8fd4ff', transparent: true, roughness: 0.5 })); m.rotation.x = -Math.PI / 2; day.add(m); return m; });
  const stage = new Group();
  day.add(stage);

  const [body, head] = [new CapsuleGeometry(0.2, 0.36, 3, 8), new SphereGeometry(0.17, 10, 8)];
  body.translate(0, 0.38, 0);
  head.translate(0, 0.9, 0);
  const skinCol = ['#f2c9a0', '#8d5a3a', '#d9a06f', '#5b3a29', '#ffdfc0'];
  const lands = STEPS.map((s, n) => {
    const l = land(s.id);
    const k = 1 / Math.sqrt(l.S);
    const b = box(l);
    const g = new Group();
    const m = plate(l, { thick: T, rim: '#fff4dc', bevel: 0.012 });
    m.rotation.x = -Math.PI / 2;
    m.position.y = T / 2;
    g.add(m);
    stage.add(g);
    const inside = (x: number, y: number) => l.shape.some((r) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; });
    // Where people can stand: a slightly untidy grid, a step away from the edge.
    const gap = 0.0235;
    const spots: [number, number][] = [];
    for (let i = 0, y = -b.h * k / 2; y < b.h * k / 2; y += gap) for (let x = -b.w * k / 2; x < b.w * k / 2; x += gap, i++) {
      const [px, py] = [x + (rnd(i + n * 977) - 0.5) * gap * 0.6, y + (rnd(i + 5000 + n * 977) - 0.5) * gap * 0.6];
      const at = (dx: number, dy: number) => inside((px + dx) / k + b.x, (py + dy) / k + b.y);
      if (at(0.014, 0) && at(-0.014, 0) && at(0, 0.014) && at(0, -0.014)) spots.push([px, py]);
    }
    // The point that lies deepest in the country; the smaller one stands there.
    let [mid, far]: [[number, number], number] = [spots[0], -1];
    for (const p of spots.filter((_, i) => i % 5 === 0)) { let d = 9; for (const r of l.shape) for (const q of r) d = Math.min(d, Math.hypot((q[0] - b.x) * k - p[0], (q[1] - b.y) * k - p[1])); if (d > far) [mid, far] = [p, d]; }
    const dist = (p: [number, number]) => Math.hypot(p[0] - mid[0], p[1] - mid[1]);
    const row = spots.map((p, i) => ({ p, d: dist(p) + rnd(i + 31) * 0.16 })).sort((x, y) => x.d - y.d).map((x) => x.p);
    // Everybody in Luxembourg still leaves a piece of it empty.
    const use = Math.round(row.length * Math.min(1, PEOPLE / (s.km * DENSE)));
    const make = (geo: typeof body | typeof head, cols: string[]) => {
      const im = new InstancedMesh(geo, new MeshStandardMaterial({ roughness: 0.65 }), use);
      for (let i = 0; i < use; i++) im.setColorAt(i, new Color(cols[Math.floor(rnd(i + n * 311) * cols.length)]));
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      g.add(im);
      return im;
    };
    return { ...s, g, row, use, mid, L: Math.sqrt(s.km), wide: (Math.max(b.w * k, b.h * k * 0.85) / 1.12) * (s.id === 'mt' || s.id === 'va' ? 1.14 : 1), men: make(body, COLS), heads: make(head, skinCol) };
  });
  const [mat, still, one] = [new Matrix4(), new Quaternion(), new Vector3()];
  const spin = new Vector3(0, 1, 0);

  // The rest of the planet.
  const space = new Group();
  const ball = earth(3);
  const pin = new Mesh(new SphereGeometry(0.055, 20, 16), stuff(YELLOW, 0.4));
  (pin.material as MeshStandardMaterial).emissive = new Color(YELLOW);
  pin.position.copy(onBall(6.1, 49.8, 3.03));
  space.add(ball, pin, air(3));
  stars(space);
  w.scene.add(space);

  // One of them is you.
  const you = new Group();
  const gold = stuff(YELLOW, 0.35);
  gold.emissive = new Color('#7a5a00');
  you.add(new Mesh(body, gold), new Mesh(head, stuff('#ffdfc0')));
  you.traverse((o) => { o.castShadow = true; });
  lands[4].g.add(you);
  const mine = lands[4].row.findIndex((p) => Math.hypot(p[0] - lands[4].mid[0], p[1] - lands[4].mid[1] + 0.22) < 0.02);

  const cues: Fable['cues'] = [[0.05, 'whoosh', 0.7], [2.6, 'pop', 0.6], ...STEPS.flatMap((s, i): [number, string, number][] => [...(i ? [[s.a, 'whoosh', 0.8], [s.a + 0.55, 'thud', 1]] as [number, string, number][] : []), ...Array.from({ length: 7 }, (_, j): [number, string, number] => [mix(Math.max(0.3, s.a + 0.7), s.full, j / 7), 'pop', 0.32]), ...(i < 4 ? [[s.full + 0.05, 'no', 0.6]] as [number, string, number][] : [])]), [15.9, 'rise', 0.7], [20.4, 'give'], [EMPTY, 'whoosh', 0.8], [YOU, 'whoosh', 0.7], [YOU + 0.8, 'pop', 1], [28.4, 'end']];
  return {
    dur: 29, lift: 20.4, cues, fun: true, capY: 1500,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      const out = t >= EMPTY && t < YOU;
      day.visible = !out;
      space.visible = out;
      let now = 0;
      lands.forEach((x, i) => { if (t >= x.a) now = i; });
      const x = lands[now];
      const u = clamp((t - x.a) / 0.75);
      // The camera steps back exactly as far as the country is larger.
      const reach = (q: (typeof lands)[0]) => Math.log(q.L * q.wide);
      const cur = Math.exp(now ? mix(reach(lands[now - 1]), reach(x), ramp(u, 0, 1)) : reach(x));
      const f = Z / cur;
      stage.rotation.y = -0.22 + t * 0.022;
      let [ox, oz, top] = [0, 0, 0];
      for (let i = lands.length - 1; i >= 0; i--) {
        const q = lands[i];
        const s = f * q.L;
        // The old country sinks into the new one; its people go on standing among the others.
        const up = i === now ? ramp(u, 0, 0.75) : i === now - 1 ? 1 : 0;
        const sink = i === now - 1 ? ramp(t, x.a + 0.65, x.a + 1.15) * 1.7 : 0;
        q.g.visible = up > 0 && sink < 1.7 && s > 0.03;
        q.g.scale.setScalar(s);
        // The biggest one lies with its middle in the picture; smaller ones stand on its deepest point.
        q.g.position.set(ox, top - (1 - up) * T * s * 1.3 - sink * T * s, oz);
        if (up > 0) {
          top += T * s * up;
          ox += q.mid[0] * s;
          oz -= q.mid[1] * s;
          if (i > 0) { const next = lands[i - 1]; ox -= next.mid[0] * f * next.L; oz += next.mid[1] * f * next.L; }
        }
        if (!q.g.visible) continue;
        const start = i ? q.a + 0.45 : q.a;
        const first = i ? 0 : 0.12;
        let shown = 0;
        for (let j = 0; j < q.use; j++) {
          const at = start + (q.full - start - 0.3) * (first ? j / q.use : (j / q.use) ** 0.75);
          const k = clamp((t - at) / 0.38);
          if (k <= 0) break;
          shown = j + 1;
          const p = q.row[j];
          const bounce = k < 1 ? (1 - k * k) * 0.75 : Math.abs(Math.sin(t * 5 + j)) * 0.007;
          one.set(p[0], T + 0.012 + bounce, -p[1]);
          still.setFromAxisAngle(spin, j * 2.4);
          const size = SIZE * (0.85 + rnd(j + 71) * 0.3);
          mat.compose(one, still, new Vector3(size, size, size));
          if (i === 4 && j === mine) mat.makeScale(0, 0, 0);
          q.men.setMatrixAt(j, mat);
          q.heads.setMatrixAt(j, mat);
        }
        for (const im of [q.men, q.heads]) { im.count = shown; im.instanceMatrix.needsUpdate = true; }
      }
      const home = lands[4].row[mine];
      const hop = t > YOU + 0.7 ? Math.abs(Math.sin((t - YOU - 0.7) * 5.2)) * 0.05 : 0;
      you.position.set(home[0], T + 0.012 + hop, -home[1]);
      you.scale.setScalar(SIZE * (t > YOU ? 1.4 : 1));
      you.visible = t > lands[4].full - 0.6;
      rings.forEach((r, i) => { const v = t - x.a - 0.2 - i * 0.22; r.visible = now > 0 && v > 0 && v < 1.5; r.scale.setScalar(Z * (0.55 + v * 0.75)); r.position.y = 0.004 + i * 0.003; (r.material as MeshStandardMaterial).opacity = 0.3 * clamp(1 - v / 1.5); });

      if (out) {
        const k = (t - EMPTY) / (YOU - EMPTY);
        const lon = mix(12, -70, ramp(k, 0, 1));
        w.cam.up.set(0, 1, 0);
        shot(w.cam, 1, [0, 0, 0], over(lon, mix(42, 18, k), mix(11.5, 13, k)), [0, 0, 0], [0, 0, 0], 38);
        const e = w.cam.position;
        w.light(SPACE, SPACE, 0, [0, 0, 0], [e.x + e.z * 0.5, 6, e.z - e.x * 0.5]);
      } else if (t >= YOU) {
        const p = you.getWorldPosition(new Vector3());
        const k = (t - YOU) / 3;
        const a = 0.5 - k * 0.35;
        const d = mix(1.5, 1.15, ramp(k, 0, 0.5));
        shot(w.cam, 1, [0, 0, 0], [p.x + Math.sin(a) * d, p.y + 0.62, p.z + Math.cos(a) * d], [0, 0, 0], [p.x, p.y + 0.12, p.z], 38);
        w.light(DAY, DAY, 0, [p.x, 0, p.z], [5, 9, 7]);
      } else {
        const hit = now > 0 && t > x.a + 0.55 && t < x.a + 0.75 ? 0.08 : 0;
        const e: V = [0, mix(8.3, 9.4, clamp((t - x.a) / 6)), mix(8.6, 9.2, clamp((t - x.a) / 6))];
        const near = now ? 1 : mix(0.8, 1, ramp(t, 0, 4));
        shot(w.cam, 1, e, [e[0], e[1] * near, e[2] * near], [0, 0, 0], [0, 0.5, 0.2], 38, hit, t);
        w.light(DAY, DAY, 0, [0, 0, 0], [6, 13, 6]);
      }
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.3);

      const start = now ? x.a + 0.6 : 0;
      const before = now ? lands[now - 1].km * DENSE : 0;
      const here = Math.min(PEOPLE, x.km * DENSE);
      const count = mix(before, here, clamp((t - start) / (x.full - start)));
      title(c, t, 2.6, 'CAN EVERYONE FIT', 'IN ONE COUNTRY?', 290);
      if (t >= 2.6 && t < EMPTY) {
        const done = t > lands[4].full;
        counter(c, done ? 'EVERYONE!' : says(count), `PEOPLE IN ${x.txt}`, 250, done ? YELLOW : '#ffffff', W / 2, 104);
        // How much of humanity has a place.
        const share = count / PEOPLE;
        c.fillStyle = 'rgb(6 9 24 / 0.72)';
        c.beginPath(); c.roundRect(150, 396, 780, 40, 20); c.fill();
        c.fillStyle = done ? '#3ddc97' : YELLOW;
        c.beginPath(); c.roundRect(156, 402, Math.max(28, 768 * share), 28, 14); c.fill();
        label(c, `${share < 0.01 ? (share * 100).toFixed(2) : Math.round(share * 100)}% OF ALL PEOPLE`, W / 2, 478, 38, '#cfe0ff');
        if (t < 5) label(c, '4 PEOPLE PER M²', W / 2, 1330, 72 * (0.7 + 0.3 * pop(t, 2.7, 3)), '#ffffff');
        if (now < 4 && t > x.full) label(c, 'FULL!', W / 2, 1330, 150 * (0.6 + 0.4 * pop(t, x.full, x.full + 0.3)), '#ff4d4d');
      }
      if (out) {
        const q = w.spot(pin.getWorldPosition(new Vector3()));
        const seen = pin.position.clone().normalize().dot(w.cam.position.clone().normalize()) > 0.6;
        if (seen && q.seen) nameAt(c, q.x, q.y - 62, 'EVERYONE', 58, YELLOW, 380);
        if (t > EMPTY + 1.2) { counter(c, '0', 'PEOPLE EVERYWHERE ELSE', 270, '#ffffff', W / 2, 150 * (0.8 + 0.2 * pop(t, EMPTY + 1.2, EMPTY + 1.5))); }
      }
      if (t >= YOU) { const q = w.spot(you.getWorldPosition(new Vector3()).add(new Vector3(0, 0.27, 0))); if (t > YOU + 0.35) label(c, 'YOU', q.x, q.y - 30, 110 * (0.6 + 0.4 * pop(t, YOU + 0.35, YOU + 0.65)), YELLOW); }
      if (t > YOU + 0.5) for (const [i, z] of ["WHO'S STANDING", 'NEXT TO YOU?'].entries()) label(c, z, W / 2, 270 + i * 122, 104 * (0.7 + 0.3 * pop(t, YOU + 0.5, YOU + 0.8)), i ? YELLOW : '#ffffff');
      confetti(c, t < EMPTY ? t : 99, lands[4].full + 0.05, rnd);
      flash(c, t > EMPTY && t < EMPTY + 0.12 ? 0.5 : 0, '255 255 255');
    },
  };
}
