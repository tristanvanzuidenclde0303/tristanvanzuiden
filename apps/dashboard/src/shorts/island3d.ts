import { BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group as G3, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, QuadraticBezierCurve3, RingGeometry, CircleGeometry, Shape, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { mix, ramp, talk, TAU, type Act } from './film3d';
import { fill, line, skipperCap, type Ctx2, type Pose2 } from './people';
import { box, mat, pole, put, random, worldUv, type At } from './stage3d';
import { cheer, paint, panic, sea, stroll, tale, type Shot, type Who } from './tale3d';

/** The warship that hid as an island: Hr.Ms. Abraham Crijnssen, 1942. The ship lies along x with the bow at +x. */
const DECK = 1.42;
const leafy = (col: string) => new MeshStandardMaterial({ color: col, roughness: 0.85, side: DoubleSide });

/** The crown of a palm in one shape: jagged leaves that hang down. */
function crown(n: number, long: number, seed: number) {
  const rnd = random(seed);
  const at: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd() * 0.3;
    const l = long * (0.85 + rnd() * 0.3);
    const up = 0.5 + rnd() * 0.35;
    const row = (s: number, k: number): At[] => {
      const r = l * s * (1 - 0.14 * s);
      const y = l * (up * s - 1.05 * s * s);
      const w = l * 0.2 * Math.sin(Math.PI * Math.min(1, s * 0.86 + 0.14)) * k;
      return [-1, 0, 1].map((q) => [Math.cos(a) * r - Math.sin(a) * w * q, y - Math.abs(q) * w * 0.45, Math.sin(a) * r + Math.cos(a) * w * q]);
    };
    const N = 7;
    for (let j = 0; j < N; j++) {
      // Wide at the start of a piece and narrow at the end makes the saw edge of a palm leaf.
      const [p, q] = [row(j / N, 1.15), row((j + 1) / N, j === N - 1 ? 0 : 0.6)];
      for (const o of [0, 1]) at.push(...p[o], ...p[o + 1], ...q[o], ...q[o], ...p[o + 1], ...q[o + 1]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}

/** Drawn from where it sits; about 170 high. */
const monkey = (o: { cap?: boolean; wave?: boolean; angry?: boolean; tail?: boolean }) => (c: Ctx2, t: number) => {
  const [fur, skin] = ['#9a6238', '#f0c79a'];
  const sway = Math.sin(t * 5) * 12;
  line(c, fur, 13, o.tail ? [[-30, -20], [-80, -30], [-120, 4 + sway], [-150, 46 + sway]] : [[-28, -16], [-76, -30 + sway * 0.4], [-88, -84 + sway], [-58, -104 + sway]]);
  fill(c, fur, () => c.ellipse(-26, -8, 24, 13, 0, 0, TAU), 9);
  fill(c, fur, () => c.ellipse(28, -8, 24, 13, 0, 0, TAU), 9);
  fill(c, fur, () => c.ellipse(0, -48, 40, 48, 0, 0, TAU), 11);
  fill(c, skin, () => c.ellipse(5, -42, 23, 32, 0, 0, TAU), 0);
  const up = o.wave ? -150 + 22 * Math.sin(t * 13) : o.angry ? -112 + 12 * Math.sin(t * 20) : -34;
  line(c, fur, 13, [[28, -74], [58, (up - 74) / 2], [o.wave || o.angry ? 84 : 40, up]]);
  line(c, fur, 13, [[-28, -74], [-54, -50], [-32, -28]]);
  c.save();
  c.translate(4, -128);
  c.rotate(0.06 * Math.sin(t * 6));
  for (const x of [-54, 54]) (fill(c, fur, () => c.arc(x, -2, 21, 0, TAU), 10), fill(c, skin, () => c.arc(x, -2, 10, 0, TAU), 0));
  fill(c, fur, () => c.ellipse(0, 0, 54, 50, 0, 0, TAU), 11);
  fill(c, skin, () => (c.ellipse(-16, -4, 23, 26, 0, 0, TAU), c.ellipse(20, -4, 23, 26, 0, 0, TAU), c.ellipse(3, 22, 34, 23, 0, 0, TAU)), 0);
  const blink = t % 2.7 < 0.1;
  for (const x of [-14, 20]) (fill(c, '#fff', () => c.ellipse(x, -6, 13, blink ? 2 : 16, 0, 0, TAU), 5), blink || fill(c, '#0d0a14', () => c.arc(x + 3, -4, 6.5, 0, TAU), 0));
  if (o.angry) (line(c, '#5a3520', 3, [[-32, -34], [-4, -22]]), line(c, '#5a3520', 3, [[38, -34], [10, -22]]));
  if (o.angry || o.wave) fill(c, '#6d1626', () => c.ellipse(4, 28, 13, 6 + 8 * talk(t), 0, 0, TAU), 6);
  else (c.beginPath(), c.arc(4, 16, 15, 0.2 * Math.PI, 0.8 * Math.PI), (c.lineWidth = 6), (c.strokeStyle = '#0d0a14'), c.stroke());
  if (o.cap) (c.translate(-2, 22), c.scale(0.74, 0.74), skipperCap(c));
  c.restore();
};

export const islands = (): Act => tale(['#2196dc', undefined], (s) => {
  Object.assign(s.scene.fog!, { near: 60, far: 175 });
  const base = s.part('sea');
  const water = sea(base, '#2196dc', 0.2);
  const leaves = [leafy('#3fa34d'), leafy('#2f8a48'), leafy('#6cbb45')];
  const bark = mat('#a87848', 'plank');
  const sand = mat('#f6dca0', 'earth');
  const greens = [mat('#4c9a45', 'earth'), mat('#3a8544', 'earth'), mat('#7ab84c', 'earth')];

  // ---- plants ----
  const crowns = [crown(9, 1.45, 3), crown(8, 1.6, 8), crown(10, 1.35, 15)];
  const trunks = [0.35, -0.45, 0.7].map((b) => worldUv(new TubeGeometry(new QuadraticBezierCurve3(new Vector3(0, 0, 0), new Vector3(-b * 0.3, 1.7, 0), new Vector3(b, 3, 0)), 10, 0.115, 9), 1.2));
  const palm = (i: number) => {
    const g = new G3();
    const v = i % 3;
    put(g, trunks[v], bark, [0, 0, 0]);
    put(g, crowns[v], leaves[i % 3], [[0.35, -0.45, 0.7][v], 3, 0]);
    for (const a of [0, 2, 4]) put(g, new SphereGeometry(0.13, 10, 8), mat('#6d4526'), [[0.35, -0.45, 0.7][v] + Math.cos(a + i) * 0.16, 2.86, Math.sin(a + i) * 0.16]);
    return g;
  };
  const palms = Array.from({ length: 9 }, (_, i) => palm(i));
  const fern = (i: number) => { const g = new G3(); put(g, crowns[i % 3], leaves[(i + 1) % 3], [0, 0.18, 0]); return g; };
  const lump = new SphereGeometry(1, 16, 10);

  const foamy = new MeshBasicMaterial({ color: '#f4fdff', transparent: true, opacity: 0.85, side: DoubleSide });
  const shallow = new MeshBasicMaterial({ color: '#62d3dc', transparent: true, opacity: 0.8 });
  const disc = (to: Object3D, r: number, m: MeshBasicMaterial, y: number, inner = 0) => { const q = put(to, inner ? new RingGeometry(r * inner, r, 40) : new CircleGeometry(r, 40), m, [0, y, 0], false); q.rotation.x = -Math.PI / 2; return q; };
  const isle = (i: number) => {
    const g = new G3();
    const rnd = random(i * 17 + 5);
    disc(g, 4.5, shallow, 0.3);
    disc(g, 3.75, foamy, 0.33, 0.9);
    put(g, worldUv(new SphereGeometry(3.4, 28, 12)), sand, [0, 0, 0]).scale.y = 0.2;
    for (let j = 0; j < 5; j++) put(g, lump, greens[(i + j) % 3], [(rnd() - 0.5) * 3, 0.5, (rnd() - 0.5) * 2.6]).scale.set(0.9 + rnd() * 0.6, 0.6 + rnd() * 0.9, 0.9 + rnd() * 0.5);
    for (let j = 0; j < 5; j++) { const p = palms[(i + j) % 9].clone(); p.position.set((rnd() - 0.5) * 3.6, 0.5, (rnd() - 0.5) * 3); p.rotation.y = rnd() * 6; p.scale.setScalar(0.65 + rnd() * 0.45); g.add(p); }
    return g;
  };
  // Little white strokes, so the water is never one flat colour.
  const spark = new CylinderGeometry(1, 1, 0.02, 14);
  const rs = random(77);
  for (const [to, n, w] of [[base, 90, 46], [s.part('many'), 150, 90]] as const) for (let i = 0; i < n; i++) put(to, spark, foamy, [(rs() - 0.5) * w, 0.31, 12 - rs() * (w + 10)], false).scale.set(0.3 + rs() * 0.55, 1, 0.045);
  const protos = Array.from({ length: 5 }, (_, i) => isle(i));
  const many = s.part('many');
  const rnd = random(41);
  for (let i = 0; i < 150; i++) {
    const [x, z] = [(rnd() - 0.5) * 92, 16 - rnd() * 105];
    if (Math.abs(x) < 6.8 && z > -12 && z < 10) continue;
    const g = protos[i % 5].clone();
    g.position.set(x, 0, z);
    g.rotation.y = rnd() * 6;
    g.scale.setScalar(0.55 + rnd() * 0.75);
    many.add(g);
  }

  // ---- the ship ----
  const ship = new G3(); s.part('ship').add(ship);
  const outline = (k: number) => { const q = new Shape(); q.moveTo(-7.6 * k, -1.35 * k); q.quadraticCurveTo(-8.3 * k, 0, -7.6 * k, 1.35 * k); q.lineTo(3.5 * k, 1.6 * k); q.quadraticCurveTo(7 * k, 1.3 * k, 8.9 * k, 0); q.quadraticCurveTo(7 * k, -1.3 * k, 3.5 * k, -1.6 * k); q.closePath(); return q; };
  const layer = (k: number, h: number, y: number, m: MeshStandardMaterial) => { const g = new ExtrudeGeometry(outline(k), { depth: h, bevelEnabled: false, curveSegments: 14 }); g.rotateX(-Math.PI / 2); return put(ship, worldUv(g), m, [0, y, 0]); };
  const [steel, rocky] = [new Color('#93a3b5'), new Color('#a3947c')];
  const hull = mat('#93a3b4', 'plaster').clone();
  const grey = mat('#a9b7c6', 'plaster');
  const dark = mat('#5a6675', 'plaster');
  layer(1, 1.7, -0.4, hull); layer(1.012, 0.42, -0.1, mat('#a33a34')); layer(1.012, 0.1, 1.22, mat('#dfe6ec')); layer(0.95, 0.08, DECK - 0.09, mat('#c99559', 'plank'));
  for (const z of [-1, 1]) for (let i = 0; i < 16; i++) pole(ship, 0.03, 0.55, mat('#e8eef2'), [-7.2 + i * 0.72, 1.4, z * 1.42], 0.03, 6);
  for (const z of [-1, 1]) for (const y of [1.68, 1.95]) box(ship, 10.9, 0.035, 0.035, mat('#e8eef2'), [-1.8, y, z * 1.42]);
  for (const z of [-1, 1]) for (let i = 0; i < 7; i++) { const p = put(ship, new CylinderGeometry(0.15, 0.15, 0.06, 16), mat('#27313f'), [-6 + i * 1.5, 0.82, z * 1.56]); p.rotation.x = Math.PI / 2; }
  box(ship, 3, 1.35, 2.1, grey, [0.2, DECK, 0]); box(ship, 3.2, 0.12, 2.3, dark, [0.2, DECK + 1.35, 0]);
  box(ship, 1.9, 1.15, 1.8, grey, [0.6, DECK + 1.47, 0]); box(ship, 1.96, 0.42, 1.86, mat('#2b3a4c', undefined, 0.3), [0.6, DECK + 1.95, 0]); box(ship, 2.2, 0.12, 2.1, dark, [0.6, DECK + 2.62, 0]);
  for (const x of [-0.7, 0.1, 0.9]) { const p = put(ship, new CylinderGeometry(0.19, 0.19, 0.06, 18), mat('#ffe3a0', undefined, 0.4), [x, DECK + 0.8, 1.06]); p.rotation.x = Math.PI / 2; }
  pole(ship, 0.09, 4.6, dark, [-0.7, DECK + 1.4, 0], 0.06, 10); box(ship, 0.08, 0.08, 1.9, dark, [-0.7, DECK + 4.9, 0]);
  pole(ship, 0.52, 2.3, grey, [-2.4, DECK, 0], 0.46, 24); pole(ship, 0.5, 0.5, mat('#27313f'), [-2.4, DECK + 2.1, 0], 0.49, 24);
  box(ship, 1.7, 0.45, 0.7, mat('#f4efe2', 'plank'), [-4.2, DECK + 0.35, -0.7]); box(ship, 1.5, 0.35, 0.5, dark, [-4.2, DECK, -0.7]);
  const gun = new G3(); gun.position.set(5.9, DECK, 0); ship.add(gun);
  pole(gun, 0.55, 0.35, dark, [0, 0, 0]); box(gun, 0.9, 0.85, 1.1, grey, [-0.05, 0.35, 0]); { const b = pole(gun, 0.12, 2.1, dark, [1.2, -0.05, 0], 0.09, 14); b.rotation.z = -Math.PI / 2 + 0.16; b.position.y = 1; }
  pole(ship, 0.04, 1.9, mat('#e8eef2'), [-7.5, DECK, 0], 0.04, 8);
  const flag = paint(ship, 1.1, 0.72, (c) => { for (const [i, col] of ['#c8342f', '#ffffff', '#2450a4'].entries()) (c.fillStyle = col, c.fillRect(0, i * 88, 400, 90)); }, [-8.05, DECK + 1.5, 0]);
  (flag.material as MeshBasicMaterial).side = DoubleSide;
  const bareShip = ship.clone();
  const foam = put(ship, new RingGeometry(0.93, 1, 48), foamy, [0.3, 0.38, 0], false); foam.rotation.x = -Math.PI / 2; foam.scale.set(9.3, 2.35, 1);
  const wakes = [-1, 1].map((q) => { const m = box(ship, 13, 0.02, 0.34, foamy as never, [-9.5, 0.36, q * 2.4], false); m.rotation.y = q * 0.17; return m; });
  const smoke = Array.from({ length: 7 }, () => put(ship, new SphereGeometry(0.5, 14, 10), mat('#a9afb6', undefined, 1), [0, 0, 0], false));

  // ---- the jungle on the ship, in the order it grows, from the stern to the bow ----
  const jungle: { g: G3; size: number; at: number }[] = [];
  const plant = (g: G3, x: number, y: number, z: number, size: number) => { g.position.set(x, y, z); g.rotation.y = x * 2.3 + z; g.scale.setScalar(size); ship.add(g); jungle.push({ g, size, at: (x + 8) / 17 }); };
  const wood: [number, number, number, number][] = [[-7, 0.1, 0.2, 0.8], [-6.2, 0.1, -0.7, 1.05], [-5.4, 0.1, 0.8, 0.95], [-4.6, 0.1, -0.2, 1.2], [-3.5, 0.1, 0.9, 1.05], [-3.2, 0.1, -0.8, 1.25], [-1.7, 0.1, 0.9, 1.15], [-1.5, 1.4, -0.5, 1], [-0.5, 1.4, 0.8, 0.95], [0.5, 2.7, -0.4, 0.8], [1.3, 2.7, 0.4, 0.75], [1.7, 0.1, -0.9, 1.3], [2.2, 0.1, -0.2, 1.1], [3.4, 0.1, -0.9, 1.2], [5, 0.1, -0.8, 1.05], [6.4, 0.1, -0.3, 0.8], [7.5, 0.1, 0, 0.6]];
  wood.forEach(([x, y, z, k], i) => plant(palm(i), x, DECK + y - 0.1, z, k));
  for (const [x, y, z, k] of [[5.8, 1.15, 0.2, 0.75], [6.8, 1, 0.15, 0.55], [5.6, 0.7, 0.6, 0.6], [7.5, 1.05, 0.1, 0.45], [-0.7, 4.7, 0, 0.85], [0.6, 2.7, 0.2, 0.9], [-2.4, 2.5, 0, 0.85]]) plant(fern(Math.round(x * 3) + 60), x, DECK + y, z, k);
  const r2 = random(9);
  for (let i = 0; i < 46; i++) {
    const x = -7.6 + (i / 45) * 15.4;
    const high = Math.abs(x - 0.3) < 1.6 ? 1.35 + (i % 2) * 1.25 : 0;
    // The place where the captain stands stays open.
    const z = x > 2.3 && x < 5.4 ? -1 - r2() * 0.3 : (r2() - 0.5) * 2.4 * (x > 5 ? 0.4 : 1);
    const g = i % 3 ? fern(i) : new G3();
    if (!(i % 3)) put(g, lump, greens[i % 2], [0, 0.15, 0]).scale.set(0.85, 0.7, 0.7);
    plant(g, x, DECK + high, z, 0.55 + r2() * 0.35);
  }
  for (let i = 0; i < 64; i++) {
    const q = i % 2 ? 1 : -1;
    const x = -7.7 + (i / 63) * 15.6;
    const wide = x < 3.5 ? 1.5 : 1.5 * (1 - ((x - 3.5) / 5.4) ** 1.7);
    const g = new G3();
    put(g, worldUv(new DodecahedronGeometry(0.62, 0), 1.4), mat(['#a3947c', '#8c8070', '#b8a98c'][i % 3], 'earth'), [0, 0, 0]).scale.set(1.15, 0.7 + (i % 4) * 0.16, 0.55);
    plant(g, x, 0.35 + (i % 3) * 0.34, q * (wide + 0.02), 0.9);
  }
  /** k from 0 to 1: how far the disguise is. */
  const grow = (k: number, t = 9) => {
    for (const j of jungle) {
      const u = Math.min(1, Math.max(0, k * 1.12 - j.at) / 0.12);
      j.g.visible = u > 0;
      j.g.scale.setScalar(j.size * (u < 1 ? u * (1 + 0.9 * Math.sin(u * Math.PI)) : 1) + 1e-4);
      j.g.rotation.z = 0.025 * Math.sin(t * 2 + j.at * 20);
    }
    hull.color.copy(steel).lerp(rocky, k);
    foam.visible = true;
    flag.visible = k < 0.5;
  };
  const sail = (x: number, z: number, turn: number, t: number, speed: number, fumes = speed > 0) => {
    ship.position.set(x, 0.05 * Math.sin(t * 1.9), z);
    ship.rotation.set(0.018 * Math.sin(t * 1.5), turn, 0.01 * Math.sin(t * 1.2));
    wakes.forEach((w) => ((w.visible = speed > 0), (w.scale.x = 0.96 + 0.06 * Math.sin(t * 9))));
    smoke.forEach((p, i) => { const u = (t * 0.55 + i / 7) % 1; p.visible = fumes; p.position.set(-2.4 - u * (1.5 + speed * 2.4), DECK + 3.5 + u * 2.4, 0.2 * Math.sin(i * 2 + t)); p.scale.setScalar((0.35 + u * 1.1) * Math.min(1, (1 - u) * 5)); });
    flag.rotation.y = 0.25 * Math.sin(t * 5);
    water.wave(t, 0.09);
  };
  const bob = (t: number) => DECK + 0.05 * Math.sin(t * 1.9);

  // ---- planes ----
  const plane = () => {
    const g = new G3();
    const [olive, belly] = [mat('#7d8f55', 'plaster'), mat('#56663f', 'plaster')];
    const body = put(g, new CylinderGeometry(0.72, 0.3, 5.4, 22), olive, [-0.4, 0, 0]); body.rotation.z = -Math.PI / 2;
    const nose = put(g, new CylinderGeometry(0.6, 0.74, 0.7, 22), mat('#33302e'), [2.6, 0, 0]); nose.rotation.z = -Math.PI / 2;
    put(g, new SphereGeometry(0.26, 16, 12), mat('#e8b93a'), [3.05, 0, 0]);
    for (const q of [-1, 1]) { const w = box(g, 1.5, 0.13, 3.8, olive, [0.9, -0.36, q * 2.2]); w.rotation.x = -q * 0.07; box(g, 1.52, 0.02, 0.5, mat('#f0c33c'), [0.9, -0.08, q * 3.3], false); }
    box(g, 0.8, 0.09, 2.3, belly, [-2.8, 0.1, 0]); box(g, 0.8, 1.05, 0.1, olive, [-2.8, 0.15, 0]);
    const hole = put(g, new CylinderGeometry(0.5, 0.5, 0.06, 24), mat('#2a221c'), [0.1, 0.62, 0]); hole.scale.set(1.35, 1, 0.9);
    const glass = put(g, new CylinderGeometry(0.42, 0.55, 0.5, 20, 1, true, Math.PI * 0.12, Math.PI * 0.76), new MeshBasicMaterial({ color: '#d5f4ff', transparent: true, opacity: 0.4, side: DoubleSide }), [0.62, 0.86, 0], false); glass.rotation.y = 0;
    const prop = new G3(); prop.position.set(3, 0, 0); g.add(prop);
    box(prop, 0.06, 2.5, 0.2, mat('#5a3a20'), [0, -1.25, 0]);
    const spin = put(g, new CircleGeometry(1.3, 32), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, side: DoubleSide }), [3.02, 0, 0], false); spin.rotation.y = Math.PI / 2;
    s.part('planes').add(g);
    return (x: number, y: number, z: number, turn: number, t: number, bank = 0) => { g.visible = true; g.position.set(x, y, z); g.rotation.set(bank, turn, 0, 'YXZ'); prop.rotation.x = t * 31; };
  };
  const fleet = [plane(), plane(), plane()];
  const planes = s.part('planes');
  const noPlanes = (from = 0) => planes.children.forEach((p, i) => { if (i >= from) p.visible = false; });

  // ---- other ships and splashes for the hunt ----
  const prey = s.part('prey');
  const boats = [[-5, -34], [4.4, -44], [-1, -58]].map(([x, z], i) => { const g = bareShip; const f = i ? g.clone() : g; f.scale.setScalar(0.62); f.position.set(x, 0, z); f.rotation.y = i - 0.4; prey.add(f); return f; });
  const jets = Array.from({ length: 7 }, (_, i) => {
    const g = new G3();
    put(g, new CylinderGeometry(0.62, 0.3, 3.4, 12), mat('#eafaff'), [0, 1.7, 0], false);
    for (let j = 0; j < 11; j++) put(g, lump, mat('#f7feff'), [Math.cos(j * 2.4) * (0.35 + (j % 3) * 0.3), 3.1 + (j % 4) * 0.42, Math.sin(j * 2.4) * 0.6], false).scale.setScalar(0.34 + (j % 3) * 0.12);
    for (let j = 0; j < 8; j++) put(g, lump, mat('#f7feff'), [Math.cos(j * 0.79) * 0.9, 0.25, Math.sin(j * 0.79) * 0.9], false).scale.setScalar(0.36);
    g.position.set([-1.4, 1.8, 7, -7.4, 3.2, -4.4, 0.4][i], 0, [-27, -38, -46, -33, -52, -50, -23][i]);
    prey.add(g);
    return g;
  });

  // ---- the beach ----
  const beach = s.part('beach');
  box(beach, 34, 0.7, 13, sand, [0, 0, 1.4]); { const f = box(beach, 34, 0.06, 0.6, foamy as never, [0, 0.3, -5.3], false); f.position.y = 0.36; }
  for (const [x, z, k, i] of [[-3.7, -3.4, 1.35, 0], [3.4, -3.8, 1.5, 1], [-1.7, -4.4, 1.2, 2], [5.4, -2, 1.3, 3], [-5.6, -1.6, 1.4, 4]]) { const p = palm(i); p.position.set(x, 0.6, z); p.scale.setScalar(k); beach.add(p); }
  for (const [x, z] of [[0.6, -3.6], [1.9, -2.3], [-2.4, -1.9], [-0.6, -2.6]]) { pole(beach, 0.17, 0.45, bark, [x, 0.65, z]); put(beach, new CylinderGeometry(0.16, 0.16, 0.03, 16), mat('#f3d9a4'), [x, 1.12, z]); }
  const felled = [palm(1), palm(5)];
  felled.forEach((p) => beach.add(p));
  const toppling = palm(6); toppling.position.set(1.15, 0.6, -3.1); toppling.scale.setScalar(1.25); beach.add(toppling);

  // ---- the turtle ----
  const turtle = new G3(); s.part('turtle').add(turtle);
  put(turtle, worldUv(new SphereGeometry(0.8, 20, 12), 0.7), mat('#5f8a3f', 'cobble'), [0, 0.1, 0]).scale.set(1.15, 0.62, 0.95);
  put(turtle, new SphereGeometry(0.34, 16, 12), mat('#a7cf6a'), [1.15, 0.38, 0]);
  for (const z of [-0.17, 0.17]) { put(turtle, new SphereGeometry(0.12, 12, 10), mat('#ffffff'), [1.33, 0.56, z]); put(turtle, new SphereGeometry(0.06, 10, 8), mat('#0d0a14'), [1.43, 0.57, z]); }
  const fins = [-1, 1].map((q) => { const f = put(turtle, new SphereGeometry(0.5, 14, 8), mat('#8fbf58'), [0.45, 0.1, q * 0.95]); f.scale.set(0.5, 0.14, 1); return f; });

  // ---- Australia ----
  const coast = s.part('coast');
  for (let i = 0; i < 9; i++) { const q = put(coast, worldUv(new DodecahedronGeometry(4, 1)), mat(i % 2 ? '#d9743c' : '#c05f34', 'earth'), [(i % 2 ? 1 : -1) * (11 + (i % 3) * 3), 0.5, -8 - i * 5.5]); q.scale.set(1, 1.1 + (i % 3) * 0.25, 1.2); }
  box(coast, 8, 1, 3.4, mat('#b98b5a', 'plank'), [0, 0, 5]); for (const x of [-2.4, 2.4]) pole(coast, 0.2, 1.7, bark, [x, 0, 3.5]);
  const sign = new G3(); coast.add(sign); sign.position.set(-1.35, 2, 3.4); pole(sign, 0.07, 2.9, bark, [0, -1, 0]); box(sign, 1.5, 0.62, 0.08, mat('#fff4dc', 'plank'), [0, 1.5, 0]);
  paint(sign, 1.44, 0.56, (c) => { c.fillStyle = '#1d5b3a'; c.fillRect(0, 0, 400, 156); c.fillStyle = '#ffe05a'; c.textAlign = 'center'; c.font = '900 66px Arial'; c.fillText('AUSTRALIA', 200, 102); }, [0, 1.81, 0.05]);

  // ---- the night ----
  const night = s.part('night');
  put(night, new SphereGeometry(3, 28, 20), new MeshBasicMaterial({ color: '#fff6d0', fog: false }), [5.5, 25, -80], false);
  for (const [x, z, i, k] of [[-9, -20, 0, 1.2], [9.5, -32, 1, 1.5], [-13, -48, 2, 2], [4, -58, 3, 1.8], [14, -52, 4, 2]]) { const g = protos[i].clone(); g.position.set(x, 0, z); g.scale.setScalar(k); night.add(g); }

  // ---- people ----
  const drop = palm(0); s.part('drop').add(drop);
  const boss = (p: Partial<Pose2> = {}): Partial<Pose2> => ({ kit: 'skipper', mood: 'smug', ...p });
  const tar = (n: number, p: Partial<Pose2> = {}): Partial<Pose2> => ({ kit: 'sailor', n, ...p });
  const beast = (at: At, o: Parameters<typeof monkey>[0], more: Partial<Who> = {}): Who => ({ at, draw: monkey(o), tall: 0.95, ...more });
  const voice = (at: At, say: string): Who => ({ at, draw: () => undefined, tall: 0, say });
  const saw = (t: number, k: number): Partial<Pose2> => ({ hands: [[30, 10], [74 + 10 * Math.sin(t * 20), -6 + k]] });
  /** A pair of pilots' eyes: the plane hangs still, the world goes by. */
  const cockpit = (t: number, x = 0): [number, number, number] => [x, 17 + 0.12 * Math.sin(t * 2.3), 0.06 * Math.sin(t * 1.7)];
  const flying = (t: number, slide: number) => { const [x, y, roll] = cockpit(t); fleet[0](x, y, 0, 0, t, roll); noPlanes(1); many.position.x = -t * slide; };
  const pilot = (t: number, p: Partial<Pose2>): Who => ({ kit: 'pilot', ...p, at: [0.05, cockpit(t)[1] - 0.12, 0] });
  const map = (c: Ctx2) => { c.save(); c.rotate(-0.1); fill(c, '#fff1cf', () => c.rect(-74, -62, 148, 108), 10); for (const [x, y, r] of [[-40, -30, 13], [10, -36, 9], [38, 6, 14], [-24, 14, 11]]) fill(c, '#5aa34a', () => c.ellipse(x, y, r * 1.3, r, 0, 0, TAU), 4); c.restore(); };
  const fall = (t: number, land: number, from: number) => (t < land ? from * (1 - (t / land) ** 1.6) : 0);

  return {
    island_drop: {
      show: ['sea', 'ship', 'drop'], whip: 'out', hits: [[0.3, [3.55, DECK, 0.35], 1.25]],
      cam: [[0, [3.6, 2.6, 8.6], [3.55, 2.75, 0]], [0.24, [3.8, 2.6, 9], [3.55, 2.7, 0]], [0.62, [18, 7.6, 14], [1.4, 2.2, 0]], [1, [24, 9.4, 15], [0.4, 1.8, 0]]],
      go: (t, k) => { sail(0, 0, 0, t, 0); grow(ramp(k, 0.24, 0.92), t); drop.position.set(3.55, DECK - 0.1 + fall(t, 0.3, 1.5), 0.35); drop.scale.set(1.05, 1.05 * (1 - 0.22 * Math.exp(-Math.max(0, t - 0.3) * 9) * (t > 0.3 ? 1 : 0)), 1.05); drop.rotation.z = t > 0.3 ? 0.13 * Math.exp(-(t - 0.3) * 4) * Math.sin(t * 22) : 0; },
      cast: (t) => [
        { ...boss({ hands: [[-44, 34], [46, 34]] }), at: [2.55, bob(t), 0.6], size: 1.05 },
        { ...tar(0, t < 1.1 ? panic(t) : { mood: 'shock', hands: [[-60, 40], [70, 30]] }), at: [4.5, bob(t) + (t > 0.3 ? Math.max(0, 0.5 * Math.sin((t - 0.3) * 7)) * (t < 0.75 ? 1 : 0) : 0), 0.7], left: true, say: t > 0.42 && t < 2 ? 'SIR?!' : undefined },
      ],
    },
    island_hunt: {
      show: ['sea', 'planes', 'prey'], whip: 'in',
      cam: [[0, [0.5, 8.6, 9], [0, 5.5, -24]], [1, [-0.6, 7.2, 3], [0, 2, -34]]],
      go: (t, k) => {
        water.wave(t, 0.12); grow(0);
        fleet.forEach((f, i) => f([1.7, -2.5, 3.2][i] + 0.3 * Math.sin(t * 2 + i), mix([10.4, 9, 11.5][i], [5.5, 5, 7][i], k), mix([6, -5, -13][i], [-34, -40, -46][i], k), Math.PI / 2, t, 0.16 * Math.sin(t * 2.6 + i * 2)));
        boats.forEach((b, i) => { b.position.x = [-3.6, 3.4, -0.6][i] + Math.sin(t * 1.3 + i * 2) * 1.4; b.position.y = 0.08 * Math.sin(t * 3 + i); });
        jets.forEach((j, i) => { const u = (t * 0.9 + i * 0.37) % 1.6; j.visible = u < 1; j.scale.y = Math.sin(Math.min(1, u) * Math.PI) + 0.01; });
      },
      cast: (t, k) => k > 0.4 && k < 0.9 ? [voice([boats[0].position.x, 3.4, -34], 'NOPE!')] : [],
    },
    island_slow: {
      show: ['sea', 'ship', 'turtle'], whip: 'out',
      cam: [[0, [6.4, 3, 12.4], [4.6, 1, 0]], [1, [5.4, 2.9, 11.2], [4.5, 0.95, 0]]],
      go: (t, k) => { sail(0, 0, 0, t, 0.3); grow(0); foam.visible = false; turtle.position.set(mix(2.6, 5.7, k), 0.28 + 0.05 * Math.sin(t * 4), 3.4); turtle.rotation.set(0, -0.12, 0.06 * Math.sin(t * 5)); fins.forEach((f, i) => (f.rotation.y = (i ? -1 : 1) * (0.5 + 0.6 * Math.sin(t * 7)))); },
      cast: (t, k) => [
        { ...boss({ mood: k > 0.4 ? 'shock' : 'calm', look: [0.2, 1], hands: [[-40, 40], [60, 20]] }), at: [3.6, bob(t), 0.9] },
        { ...tar(0, { mood: 'bored', look: [0, 1], hands: [[-30, 70], [70, 46]] }), at: [4.7, bob(t), 0.9] },
        ...(k > 0.36 ? [voice([mix(2.6, 5.7, k) - 0.2, 1.25, 3.4], 'Morning.')] : []),
      ],
    },
    island_steal: {
      show: ['sea', 'beach', 'ship'], whip: 'both',
      cam: [[0, [-1.4, 3.4, 12.4], [-0.4, 2.9, -1]], [1, [0.9, 2.9, 10.6], [0.1, 2.85, 0]]],
      go: (t, k) => {
        sail(-6, -19, 0.5, t, 0); grow(0);
        felled.forEach((p, i) => { const x = mix(-1.6, 0.7, k) - i * 0.2; p.position.set(x - 1.35, 2.72 + i * 0.1 + 0.05 * Math.sin(t * 14), i ? -1.2 : 1.45); p.rotation.set(0, i ? 0.35 : 0.2, -Math.PI / 2 - 0.05); p.scale.setScalar(i ? 1 : 0.92); p.visible = i === 0 || k > 0.1; });
        toppling.rotation.z = 1.5 * ramp(t, 0.7, 1.35) ** 2 + (t > 1.35 ? 0.06 * Math.exp(-(t - 1.35) * 6) * Math.sin(t * 30) : 0);
      },
      cast: (t, k) => {
        const x = mix(-1.6, 0.7, k);
        const carry = (i: number): Partial<Pose2> => ({ ...stroll(t, i, 1.9), mood: i ? 'happy' : 'strain', hands: [[-104, -96], [116, -98]] });
        return [
          { ...tar(1, carry(0)), at: [x - 1, 0.68, 1.3] },
          { ...tar(2, carry(1)), at: [x + 0.8, 0.68, 1.3] },
          { ...tar(3, carry(1)), at: [x - 0.3, 0.68, -1.4] },
          beast([x - 0.12, 2.86 + 0.06 * Math.sin(t * 14), 1.52], { angry: true }, { say: k > 0.2 ? "HEY! That's\nmy house!" : undefined }),
        ];
      },
    },
    island_tie: {
      show: ['sea', 'ship'], whip: 'both',
      cam: [[0, [7.8, 3.3, 9.6], [4.9, 2.4, 0]], [0.3, [6.6, 3.5, 10], [4.8, 2.6, 0]], [0.36, [2, 6, 9.4], [-0.4, 4.7, 0]], [0.62, [0.4, 5.6, 9.6], [-0.7, 4.6, 0]], [0.68, [-1.4, 1.9, 11.6], [-2.5, 1.6, 1.6]], [1, [-2.2, 1.9, 10.4], [-2.55, 1.6, 1.6]]],
      go: (t, k) => {
        sail(0, 0, 0, t, 0);
        // The gun first, then the mast, then the side of the ship.
        grow(1, t);
        for (const j of jungle) {
          const rock = j.g.position.y < DECK - 0.15;
          const when = rock ? 0.68 + ((j.g.position.x + 6) / 8) * 0.24 : j.g.position.x > 2.6 ? ((j.g.position.x - 2.6) / 6) * 0.18 : 0.34 + ((j.g.position.y - DECK) / 4) * 0.2 + (j.at % 0.1) * 0.6;
          const u = Math.min(1, Math.max(0, (k - when) / 0.05));
          j.g.visible = u > 0;
          j.g.scale.setScalar(j.size * u * (u < 1 ? 1 + 0.9 * Math.sin(u * Math.PI) : 1) + 1e-4);
        }
        hull.color.copy(steel).lerp(rocky, ramp(k, 0.68, 0.95));
      },
      cast: (t, k) => k < 0.33
        ? [{ ...boss({ mood: 'happy', mouth: talk(t), hands: [[-40, 50], [126, -30 + 12 * Math.sin(t * 8)]] }), at: [3.7, bob(t), 0.85], say: 'Bigger!' }, { ...tar(1, { mood: 'strain', ...saw(t, 0) }), at: [5, bob(t), 0.8] }]
        : k < 0.65 ? [{ ...tar(2, { mood: 'shock', hands: [[-20, -90], [30, -96]], hold: twig }), at: [0.35, DECK + 2.72, 1], left: true, size: 0.95, say: 'WHY ME?' }]
          : [-3.2, -1.9].map((x, i) => ({ ...tar(i ? 0 : 3, { mood: i ? 'happy' as const : 'bored' as const, hands: [[-30, 60], [118, -4 + 34 * Math.sin(t * 8 + i)]] as Pose2['hands'], hold: brush }), at: [x, 0.42 + 0.03 * Math.sin(t * 2), 2.5] as At, left: !i, say: !i && k > 0.76 ? 'I joined\nthe NAVY...' : undefined })),
    },
    island_silly: {
      show: ['sea', 'ship'], whip: 'both',
      cam: [[0, [3.4, 3, 7.8], [3.6, 2.6, 0]], [1, [4.2, 2.9, 6.7], [3.6, 2.65, 0]]],
      go: (t) => { sail(0, 0, 0, t, 0); grow(1, t); },
      cast: (t, k) => {
        const off = k > 0.55;
        return [
          { ...boss({ mood: off ? 'shock' : 'smug', bare: off, hands: off ? [[-50, 10], [62, 4]] : [[-44, 34], [46, 34]] }), at: [3, bob(t), 0.8], size: 1.05 },
          { ...tar(0, { mood: 'bored', mouth: k < 0.5 ? talk(t) : 0, hands: [[-30, 70], [104, -34]] }), at: [4.35, bob(t), 0.75], left: true, say: k > 0.12 ? 'He lives\nhere now.' : undefined },
          beast([3.06, bob(t) + 2.02, 0.86], { cap: off }),
        ];
      },
    },
    island_above: {
      show: ['many', 'ship', 'planes'], whip: 'out',
      cam: (_, k) => k < 0.56 ? [[0, [0.6, 4, 11], [0, 1.6, 0]], [0.56, [1.5, 47, 27], [0, 0, -5]]] : [[0.56, [4.8, 20, 8], [0.5, 17.9, 0]], [1, [4.2, 19.6, 7.2], [0.4, 18, 0]]],
      go: (t, k) => {
        sail(0, 0, 0.9, t, 0, false); grow(1, t);
        if (k < 0.56) { many.position.x = 0; fleet[0](mix(-22, 14, k / 0.56), 19, -5, 0, t, 0.1); noPlanes(1); } else (flying(t, 1.6), (ship.visible = false));
        if (k < 0.56) ship.visible = true;
      },
      cast: (t, k) => k < 0.56 ? [] : [pilot(t, { mood: 'bored', mouth: talk(t), look: [0.4, 0.8], hands: [[-30, 40], [96, -10 + 10 * Math.sin(t * 9)]], say: k < 0.7 ? 'Island.' : k < 0.8 ? 'Island.\nIsland.' : 'Island.\nIsland.\nIsland.' } as Partial<Who>)],
    },
    island_rule: {
      show: ['many', 'ship', 'planes'], whip: 'in',
      cam: [[0, [6, 25, 25], [0, 1, -4]], [1, [4.6, 21, 20], [0, 1, -5]]],
      go: (t, k) => { ship.visible = true; many.position.x = 0; sail(0, mix(2, -8, k), Math.PI / 2, t, 1); grow(1, t); fleet[0](mix(-10, 1.2, ramp(k, 0, 0.6)), 9, mix(-15, -13, k), 0.2, t, 0.2); noPlanes(1); },
      cast: (_, k) => k > 0.45 ? [voice([mix(-10, 1.2, ramp(k, 0, 0.6)) + 0.4, 10.3, mix(-15, -13, k)], 'Uhm...?')] : [],
    },
    island_freeze: {
      show: ['sea', 'ship', 'planes'], whip: 'both',
      cam: [[0, [3.2, 3.2, 11], [3.7, 2.9, 0]], [0.55, [3.6, 3, 9.6], [3.7, 2.75, 0]], [1, [3.9, 2.8, 8.2], [3.75, 2.7, 0]]],
      go: (t, k) => { ship.visible = true; sail(0, 0, 0, t, 0); grow(1, t); fleet[0](mix(-12, 16, ramp(k, 0.05, 0.62)), 6.6, -4, 0, t, 0.12); noPlanes(1); },
      cast: (t, k) => {
        const late = k > 0.6;
        const itch = late ? 0.5 + 0.5 * Math.sin(t * 5) : 0;
        return [
          { ...boss({ bare: true, mood: late ? 'shock' : 'calm', look: late ? [0.8, 0] : [Math.sin(t * 1.4), -0.9], hands: late ? [[-30, 60], [110, -6]] : [[-90, -84], [100, -88]], hold: late ? undefined : twig }), at: [2.75, bob(t), 0.8], say: k > 0.78 ? 'NO!' : undefined },
          { ...tar(0, { mood: late ? 'strain' : 'calm', look: [Math.sin(t * 1.4), -0.9], nod: -0.22 * itch, mouth: late ? 0.5 * itch : 0, hands: late ? [[-30, 60], [40, 60]] : [[-84, -90], [96, -80]], hold: late ? undefined : twig }), at: [4.3, bob(t), 0.9], left: true, say: late && k < 0.78 ? 'Ah... aah...' : undefined },
          beast([4.95, bob(t) + 1.62, 0.7], { cap: true, tail: true }, { left: false, size: 0.95 }),
        ];
      },
    },
    island_night: {
      show: ['sea', 'ship', 'night'], night: true, whip: 'out',
      cam: [[0, [-1.5, 3.4, 9], [-0.5, 3.6, -22]], [1, [1.6, 4, 7], [0.8, 3.8, -24]]],
      go: (t, k) => { ship.visible = true; sail(mix(-6.5, 5.5, k), -21, 0.75, t, 0.7, false); grow(1, t); },
      cast: (_, k) => k > 0.3 ? [voice([mix(-6.5, 5.5, k) + 0.6, 7.2, -21], 'Shhhh.')] : [],
    },
    island_new: {
      show: ['many', 'planes', 'ship'], whip: 'both',
      cam: (_, k) => k < 0.42 ? [[0, [-3, 27, 24], [0, 0, -5]], [0.42, [2, 23, 20], [0, 0, -5]]] : [[0.42, [3.2, 20.6, 8.6], [0.2, 17.9, 0]], [1, [2.6, 20.4, 7.4], [0.2, 18, 0]]],
      go: (t, k) => { flying(t, 0.3); ship.visible = true; sail(0, -4, 0.9, t, 0); grow(1, t); if (k < 0.42) (many.position.x = 0, fleet[0](mix(-13, 9, k / 0.42), 12, -14, -0.1, t, 0.15)); },
      cast: (t, k) => k < 0.42 ? [] : [pilot(t, { mood: 'shock', look: [0.3, k < 0.7 ? -0.2 : 0.9], hands: [[20, -4], [100, -26]], hold: map, say: k > 0.5 ? 'Was that there\nyesterday?' : undefined } as Partial<Who>)],
    },
    island_end: {
      show: ['sea', 'ship', 'coast', 'drop'], whip: 'in', hits: [],
      cam: (_, k) => k < 0.4 ? [[0, [0.5, 6, 16.4], [0, 3, -8]], [0.4, [-0.3, 5.6, 14.8], [0, 2.9, -8]]] : [[0.4, [4.6, 3.2, 11], [3.6, 2.7, 0]], [1, [3.6, 2.6, 8.6], [3.55, 2.75, 0]]],
      go: (t, k) => {
        const far = k < 0.4;
        ship.visible = true;
        grow(1, t);
        if (far) sail(0, mix(-30, -10, k / 0.4), -Math.PI / 2, t, 0.8); else sail(0, 0, 0, t, 0);
        coast.visible = far;
        // The last picture is the first one again: a palm comes down.
        const u = ramp(k, 0.93, 1);
        drop.visible = !far && u > 0; drop.position.set(3.55, DECK - 0.1 + mix(5, 1.5, u), 0.35); drop.rotation.z = 0; drop.scale.setScalar(1.05);
      },
      crowd: (t, k) => ({ n: k < 0.4 ? 9 : 0, at: (i, a) => [((i % 5) - 2 + (a - 0.5) * 0.3) * 0.86, 1, 4.6 + Math.floor(i / 5) * 0.9], pose: (i) => ({ kit: 'digger', n: i, mood: 'shock', mouth: 0.5, hands: i % 2 ? [[-30, 74], [126, -60 + 8 * Math.sin(t * 8 + i)]] : [[-60, -60], [70, -64]] }) }),
      cast: (t, k) => k < 0.4 ? [voice([1.25, 2.75, 4.6], k > 0.1 ? "It's WAVING." : '')] : [
        { ...boss({ bare: true, ...cheer(t), mood: 'happy', mouth: talk(t), hands: [[-44, 34], [96, -100 - 16 * Math.sin(t * 11)]] }), at: [2.6, bob(t), 0.8], size: 1.05, say: k > 0.46 && k < 0.9 ? "G'day!" : undefined },
        { ...tar(0, cheer(t, 1)), at: [4.5, bob(t), 0.75], left: true },
        beast([3.6, bob(t) + 0.02, 1.1], { cap: true, wave: true }, { size: 1.15 }),
      ],
    },
  } satisfies Record<string, Shot>;
});
const brush = (c: Ctx2) => { line(c, '#c99559', 9, [[0, 0], [30, -34]]); fill(c, '#a3947c', () => c.ellipse(42, -48, 20, 13, -0.8, 0, TAU), 8); };
const twig = (c: Ctx2) => { line(c, '#7a5232', 8, [[0, 24], [6, -40]]); for (const [x, y, a] of [[-20, -30, -0.7], [30, -34, 0.7], [-16, -62, -0.4], [28, -66, 0.4], [6, -88, 0]]) (c.save(), c.translate(x, y), c.rotate(a), fill(c, '#4caf50', () => c.ellipse(0, 0, 13, 27, 0, 0, TAU), 7), c.restore()); };
