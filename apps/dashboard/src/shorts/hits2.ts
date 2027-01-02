import { CatmullRomCurve3, ExtrudeGeometry, Group as G3, Mesh, MeshBasicMaterial, type Object3D, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { Card, mix, ramp, talk, TAU, turnTo, type Act, type Key } from './film3d';
import { gent, laugh, rage } from './hits1';
import type { Ctx2, Pose2 } from './people';
import { box, canvas, mat, pole, put, type At } from './stage3d';
import { cheer, framed, paint, panic, room, sea, stroll, tale, type Shot } from './tale3d';
import { bone, eye, oval, shape } from './tales2';

type Half = Partial<Pose2>;
const COATS = ['#c8603a', '#3f7fc4', '#8a5fb0', '#5f9a4a', '#a8863a', '#33405e'];
const man = (i: number, p: Half): Half & { kit: Pose2['kit'] } => (i % 4 === 2 ? { kit: 'lady', n: i, ...p } : { kit: 'gent', n: i, coat: COATS[i % 6], ...p });
const axe = (c: Ctx2) => { bone(c, '#8a5a34', 13, [0, 50], [0, -118]); shape(c, '#c9d2dc', () => { c.moveTo(-8, -124); c.lineTo(66, -150); c.quadraticCurveTo(88, -104, 66, -62); c.lineTo(-8, -84); c.closePath(); }); };
const tube = (to: Object3D, pts: At[], r: number, m: Parameters<typeof put>[2], n = 60) => put(to, new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), n, r, 10), m, [0, 0, 0]);

// ============ The lift and the rope ============
export const lifts = (): Act => tale(['#b99a72', 'cobble'], (s) => {
  const [wood, light, iron, rope] = [mat('#8a5a34', 'plank'), mat('#c08a54', 'plank'), mat('#4a5264', undefined, 0.4, 0.6), mat('#e0c48c', 'earth')];
  // ---- the shaft: two posts with teeth, a floor that goes up and down ----
  const shaft = s.part('shaft');
  const TOP = 7.6;
  for (const x of [-1.5, 1.5]) { box(shaft, 0.34, TOP, 0.34, wood, [x, 0, -0.6]); for (let i = 0; i < 25; i++) { const q = box(shaft, 0.24, 0.13, 0.24, iron, [x * 0.86, 0.35 + i * 0.29, -0.6]); q.rotation.z = x > 0 ? 0.5 : -0.5; } }
  box(shaft, 3.7, 0.4, 0.5, wood, [0, TOP, -0.6]); box(shaft, 4.4, 0.16, 2.4, light, [0, -0.02, -0.6]);
  const wheel = put(shaft, new TorusGeometry(0.34, 0.09, 12, 30), iron, [0, TOP - 0.1, -0.6]);
  const floor = new G3(); shaft.add(floor);
  box(floor, 2.4, 0.16, 1.7, light, [0, 0, -0.5]);
  for (const x of [-1.12, 1.12]) box(floor, 0.12, 2.7, 0.12, wood, [x, 0.1, -0.6]);
  box(floor, 2.4, 0.16, 0.2, wood, [0, 2.75, -0.6]);
  const cord = pole(shaft, 0.055, 1, rope, [0, 0, -0.6]); cord.geometry.translate(0, 0.5, 0);
  const stub = pole(shaft, 0.055, 0.9, rope, [0, TOP - 1, -0.6]);
  /** The two halves of the wagon spring; 0 is bent by the rope, 1 is open and in the teeth. */
  const spring = [-1, 1].map((q) => { const g = new G3(); g.position.set(0, 2.98, -0.6); for (let i = 0; i < 3; i++) box(g, 1.16 - i * 0.3, 0.05, 0.22, mat(i ? '#8fa0b8' : '#c9d6e8', undefined, 0.3, 0.7), [q * (0.58 - i * 0.15), i * 0.06, 0]); floor.add(g); return g; });
  const bite = (u: number) => spring.forEach((g, i) => { g.rotation.z = (i ? -1 : 1) * mix(0.75, 0.02, u); g.scale.x = mix(0.95, 1.08, u); });
  const ride = (y: number, whole = true, springy = true) => { floor.position.y = y; cord.position.y = y + 3; cord.scale.y = Math.max(0.05, TOP - y - 3); cord.visible = whole; stub.visible = !whole; wheel.rotation.z = y * 3; spring.forEach((g) => (g.visible = springy)); bite(whole ? 0 : 1); };
  const crates = s.part('crates');
  const load = [[-0.45, 0, 0.9], [0.5, 0, 0.75], [0.02, 0.86, 0.7]].map(([x, y, q], i) => { const m = box(crates, q, q, q, mat(i % 2 ? '#c89a5c' : '#a8743e', 'plank'), [0, 0, 0]); m.userData = { x, y: y + q / 2 }; return m; });
  const stack = (y: number, burst = 0) => load.forEach((m, i) => { m.position.set(m.userData.x + burst * (i - 1) * 1.1, y + 0.16 + m.userData.y + burst * (1 - burst) * 3 * (1 + i * 0.4), -0.4 + burst * 0.8); m.rotation.z = burst * (i - 1) * 1.4; });
  const shed = s.part('shed');
  room(shed, '#9a7f66', ['#7a5a40', 'plank'], '#6d4526');
  for (const x of [-3, 3]) { box(shed, 1.5, 2, 0.1, mat('#bfe4f5', undefined, 0.2), [x, 3.4, -4.4], false); box(shed, 0.1, 2, 0.14, wood, [x, 3.4, -4.36]); }
  // ---- the great show, a palace of glass and iron ----
  const hall = s.part('hall');
  const [frame, pane] = [mat('#f4f7f2', undefined, 0.5), new MeshBasicMaterial({ color: '#c9ecfb', transparent: true, opacity: 0.35, fog: false })];
  box(hall, 40, 0.06, 26, mat('#d9b48a', 'plank'), [0, -0.05, -5]);
  for (let i = 0; i < 9; i++) { const x = -12 + i * 3; pole(hall, 0.13, 9, frame, [x, 0, -9]); const a = put(hall, new TorusGeometry(1.5, 0.09, 8, 24, Math.PI), frame, [x + 1.5, 9, -9]); a.castShadow = false; for (const y of [3, 6]) box(hall, 3, 0.12, 0.12, frame, [x + 1.5, y, -9], false); box(hall, 3, 9, 0.04, pane, [x + 1.5, 0, -9.1], false); }
  for (let i = 0; i < 6; i++) { const f = new Shape(); f.moveTo(0, 0); f.lineTo(1.1, -0.35); f.lineTo(0, -0.7); const m = put(hall, new ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: false }), mat(['#d8443c', '#2f7ac0', '#ffc21a'][i % 3]), [-7 + i * 2.8, 9.2, -7.5]); m.scale.setScalar(1.3); }
  // ---- the tall house with stairs, open at the front ----
  const flat = s.part('flat');
  for (let f = 0; f < 6; f++) {
    box(flat, 5.4, 0.16, 2.6, light, [0, f * 2.3, -1.6]); box(flat, 5.4, 2.2, 0.14, mat(['#d8b25a', '#c8785a', '#7fa8a0', '#a890b8', '#8f9a78', '#9a8a7a'][f], 'plaster'), [0, f * 2.3 + 0.1, -2.9]);
    for (let i = 0; i < 8; i++) box(flat, 0.34, 0.16, 0.9, wood, [(f % 2 ? 1 : -1) * (-1.2 + i * 0.34), f * 2.3 + 0.2 + i * 0.27, -2.2]);
  }
  for (const x of [-2.7, 2.7]) box(flat, 0.2, 13.8, 2.6, mat('#a8583c', 'brick'), [x, 0, -1.6]); box(flat, 6, 0.4, 3, mat('#5a4a44', 'plank'), [0, 13.8, -1.6]);
  box(flat, 1.4, 0.5, 0.8, mat('#d8443c'), [1.4, 0.2, -1.2]); box(flat, 1.4, 0.8, 0.2, mat('#d8443c'), [1.4, 0.5, -1.55]);
  // ---- the absurd rope ----
  const giant = s.part('giant');
  const fat = [0, 1].map((q) => { const g = new G3(); const m = pole(g, 0.62, 3.6, rope, [0, q ? -3.6 : 0, 0]); for (let i = 0; i < 12; i++) { const r = put(g, new TorusGeometry(0.6, 0.1, 8, 26), mat('#b8935a', 'earth'), [0, (q ? -3.4 : 0.2) + i * 0.3, 0]); r.rotation.x = Math.PI / 2 - 0.35; } m.castShadow = true; giant.add(g); return g; });
  // ---- beds ----
  const beds = s.part('beds');
  const brass = mat('#e2b13c', undefined, 0.3, 0.6);
  for (const [x, z] of [[-2.5, -1.6], [2.5, -1.8], [-1.1, -3.4], [1.3, -3.5]]) { const g = new G3(); box(g, 1.5, 0.3, 1.9, mat('#fffaf0'), [0, 0.6, 0]); box(g, 1.52, 0.12, 1.2, mat('#4f8fc8'), [0, 0.86, 0.36]); box(g, 0.9, 0.2, 0.4, mat('#ffffff'), [0, 0.9, -0.66]); for (const q of [-0.75, 0.75]) (pole(g, 0.05, 1.7, brass, [q, 0, -0.98]), pole(g, 0.05, 1.2, brass, [q, 0, 0.98])); for (const y of [1, 1.6]) box(g, 1.5, 0.06, 0.06, brass, [0, y, -0.98]); g.position.set(x, 0, z); beds.add(g); }
  const wagon = s.part('wagon');
  box(wagon, 2.3, 0.7, 1.2, mat('#2f7a5a', 'plank'), [0, 0.9, 0]); for (const x of [-0.8, 0.8]) for (const z of [-0.65, 0.65]) { if (x > 0 && z > 0) continue; const w = put(wagon, new TorusGeometry(0.46, 0.07, 10, 28), wood, [x, 0.5, z]); for (let i = 0; i < 4; i++) { const r = box(w, 0.86, 0.05, 0.05, wood, [0, 0, 0], false); r.position.y = 0; r.rotation.z = (i * Math.PI) / 4; } }
  // ---- the city that grows ----
  const city = s.part('city');
  const towers = Array.from({ length: 22 }, (_, i) => {
    const h = 9 + ((i * 7) % 11) * 1.5; const g = new G3(); const [x, z] = [-13 + (i % 11) * 2.6, i > 10 ? -20 : -12];
    const map = canvas(128, 512, (c) => { c.fillStyle = ['#c98a5a', '#8fa8c0', '#e0c89a', '#a87a8a'][i % 4]; c.fillRect(0, 0, 128, 512); for (let y = 0; y < 21; y++) for (let q = 0; q < 5; q++) { c.fillStyle = (y * 5 + q * 3 + i) % 4 ? '#3a4f70' : '#ffe39a'; c.fillRect(8 + q * 24, 10 + y * 24, 15, 15); } });
    const m = put(g, box(new G3(), 2.2, h, 2.2, mat('#ffffff'), [0, 0, 0]).geometry, mat('#ffffff').clone(), [0, h / 2, 0]); (m.material as ReturnType<typeof mat>).map = map; const uv = m.geometry.getAttribute('uv'); const [p, nn] = [m.geometry.getAttribute('position'), m.geometry.getAttribute('normal')]; for (let j = 0; j < uv.count; j++) uv.setXY(j, (Math.abs(nn.getX(j)) > 0.5 ? p.getZ(j) : p.getX(j)) / 2.2 + 0.5, p.getY(j) / h + 0.5);
    box(g, 1.3, 1, 1.3, mat('#8a7a6a'), [0, h, 0]); if (i % 3 === 0) pole(g, 0.09, 3, frame, [0, h + 1, 0], 0.02); g.position.set(x, 0, z); g.userData = { h: h + 4 }; city.add(g); return g;
  });
  // ---- a lift of today ----
  const today = s.part('today');
  const steel = mat('#aeb8c4', undefined, 0.25, 0.75);
  box(today, 4.4, 0.1, 5, mat('#3a3f4c', 'tile'), [0, -0.05, 0]); box(today, 4.4, 6, 0.1, steel, [0, 0, -2.2]); for (const x of [-2.2, 2.2]) (box(today, 0.1, 6, 5, steel, [x, 0, 0]), box(today, 0.1, 0.12, 4, brass, [x * 0.95, 1.5, 0]));
  box(today, 4.4, 0.1, 5, new MeshBasicMaterial({ color: '#fff6dc' }) as never, [0, 6, 0], false);
  for (let i = 0; i < 8; i++) put(today, new SphereGeometry(0.11, 14, 10), new MeshBasicMaterial({ color: i === 6 ? '#ffb020' : '#ffffff' }), [1.5 + (i % 2) * 0.3, 1.7 + (i >> 1) * 0.32, -2.12], false).scale.z = 0.3;
  const sill = paint(today, 3.4, 0.6, (c) => { c.fillStyle = '#c9d2dc'; c.fillRect(0, 0, 800, 141); c.fillStyle = '#17131d'; c.font = '900 96px Arial'; c.textAlign = 'center'; c.fillText('HIS NAME', 400, 104); }, [0, 0.03, 1.75], 800); sill.rotation.x = -Math.PI / 2 + 0.25; sill.position.y = 0.12;

  const him = (p: Half = {}): Half => gent(0, '#8a4a2c', { scarf: true, mood: 'smug', ...p });
  const boss = (p: Half = {}): Half => gent(1, '#4f6a3a', { mood: 'angry', ...p });
  const nan = (p: Half = {}): Half => ({ kit: 'lady', n: 1, mood: 'strain', ...p });
  const bag = (c: Ctx2) => { bone(c, '#8a5a34', 6, [-20, 0], [0, -14], [20, 0]); shape(c, '#c8603a', () => c.roundRect(-44, 0, 88, 70, 14)); };
  const crowdAt = (z = 3.2) => (i: number, a: number): At => [-3.2 + (i % 8) * 0.92 + a * 0.2, 0, z + (i >> 3) * 0.7];
  const START: [number, At, At] = [0, [0.7, 3.2, 10.6], [0, 4.2, -0.4]];
  /** The man with the axe sits on top of the shaft. */
  const cutter = (t: number, hit: number) => ({ kit: 'gent' as const, n: 3, coat: '#5a5a64', mood: 'strain' as const, sink: 40, feet: [[-20, 0], [40, 0]] as Pose2['feet'], hands: [[40, 20], [80, t < hit ? mix(-20, -120, ramp(t, 0, hit * 0.7)) : 30]] as Pose2['hands'], hold: axe, at: [-1.05, TOP + 0.38, -0.5] as At, size: 0.72 });

  return {
    rope_cut: {
      show: ['shaft', 'hall'], whip: 'out', hits: [[0.62, [0, TOP - 0.2, -0.4], 1.1]],
      cam: [START, [0.4, [0.5, 3.4, 10.2], [0, 5.1, -0.4]], [1, [-0.4, 3.6, 11.4], [0, 4.6, -0.4]]],
      go: (t) => { const f = Math.max(0, t - 0.62); ride(3.6 - Math.min(0.32, f * f * 5), t < 0.62); },
      cast: (t) => [{ ...him(t > 0.7 ? { mood: 'smug', hands: [[-60, 20], [100, -64]] } : { mood: 'calm', mouth: talk(t), hands: [[-44, 40], [110, -96]] }), at: [0, 3.78 - (t > 0.62 ? 0.32 : 0), 0.1], size: 0.94, say: t < 0.55 ? 'CUT IT!' : undefined }, cutter(t, 0.6)],
      crowd: (t) => ({ n: 16, at: crowdAt(3), pose: (i) => man(i, t > 0.62 ? panic(t + i) : { mood: 'calm', look: [0, -0.9] }), size: 0.9 }),
    },
    rope_snap: {
      show: ['shaft', 'shed', 'crates'], whip: 'both', hits: [[1.75, [0, 0.3, 0.2], 2.2]],
      cam: [[0, [-0.6, 3, 11], [0, 3.6, -0.4]], [0.5, [0, 2.8, 11.4], [0, 2.4, -0.4]], [1, [0.3, 2.5, 11], [0, 1.7, 0]]],
      go: (t) => { const y = t < 1.2 ? 1 + 2.8 * ramp(t, 0, 1.1) : Math.max(0.1, 3.8 - 12.5 * (t - 1.2) ** 2); ride(y, t < 1.2, false); stack(y, ramp(t, 1.74, 2.2)); },
      cast: (t) => [{ ...boss(t > 1.2 ? panic(t) : { mood: 'calm', look: [0.4, -0.9] }), at: [-1.15, 0, 2.2], say: t > 1.95 ? 'Not again.' : undefined }, { ...man(3, t > 1.2 ? panic(t) : { mood: 'calm', look: [0.4, -0.9] }), at: [1.25, 0, 1.9], left: true }],
    },
    rope_stairs: {
      show: ['flat'], whip: 'both',
      cam: [[0, [0.3, 2.2, 11], [0.1, 1.9, -1.4]], [0.4, [0.3, 3.4, 11.4], [0, 3.2, -1.4]], [1, [-0.2, 11.6, 11], [0, 11.6, -1.4]]],
      cast: (t, k) => [{ ...boss({ mood: 'happy', hands: [[-40, 60], [90, -20]] }), at: [1.4, 0.4, -0.7], left: true, size: 0.8, say: k < 0.32 ? 'Lovely\ndown here.' : undefined }, { ...nan({ ...stroll(t, 0, 0.9), mood: 'strain', lean: 0.24, hold: bag }), at: [mix(-1.4, 0.5, ramp(k, 0.45, 1)), 11.7, -0.8], size: 0.86, say: k > 0.6 ? 'My knees\nare dead.' : undefined }],
    },
    rope_thick: {
      show: ['shed', 'giant'], whip: 'both', hits: [[2.05, [0, 3.6, 0], 1.7]],
      cam: [[0, [-0.6, 2.6, 9.4], [0, 2.4, 0]], [1, [0.3, 2.9, 10.8], [0, 2.7, 0]]],
      go: (t) => { const u = ramp(t, 2.05, 2.5); fat[0].position.set(0, 3.6 + 1.2 * u, -0.6); fat[1].position.set(0.2 * u, 3.6 - 0.9 * u, -0.6); fat[1].rotation.z = -0.35 * u; },
      cast: (t) => [{ ...boss(t < 2.05 ? { mood: 'happy', mouth: talk(t), hands: [[-40, 40], [116, -70]] } : { mood: 'shock', hands: [[-90, -40], [96, -50]] }), at: [-1.35, 0, 0.9], say: t < 1.9 ? 'THICKER!' : undefined }, { ...man(3, t < 2.05 ? { mood: 'strain' } : panic(t)), at: [1.4, 0, 0.8], left: true }],
    },
    rope_bed: {
      show: ['shed', 'beds'], whip: 'both',
      cam: [[0, [1.4, 3, 9.6], [0, 1.6, -0.8]], [1, [0.2, 2.4, 6.4], [0, 1.75, 0.6]]],
      cast: (t, k) => [{ ...him(k < 0.4 ? { mood: 'calm', lean: 0.1, hands: [[60, 40], [96, 30 + 20 * Math.sin(t * 9)]] } : { mood: 'smug', look: [0.3, -0.6], hands: [[-44, 60], [52, -34]] }), at: [0, 0, 1], say: k > 0.55 ? 'What if it\nMAY snap?' : undefined }],
    },
    rope_spring: {
      show: ['shed', 'shaft', 'wagon'], whip: 'both',
      cam: [[0, [-0.4, 3.4, 9.6], [0, 2.4, 0]], [0.45, [0.2, 3, 8.6], [0.1, 2.2, 0.4]], [1, [0.8, 2.6, 6.4], [0.75, 1.95, 1.4]]],
      go: (t) => { ride(0.1); s.part('wagon').position.set(-2.1, -0.12, -2.6); s.part('wagon').rotation.z = -0.12; spring.forEach((g) => (g.position.y = 2.98 + 0.05 * Math.sin(t * 22))); },
      cast: (t, k) => [{ ...him({ mood: 'happy', hands: [[70, -90], [108, -100 + 10 * Math.sin(t * 14)]], feet: [[-20, 0], [24, 0]] }), at: [-0.5, 0.95, 0.3], size: 0.86 }, { ...boss(rage(t, 0.42, k)), at: [0.95, 0, 1.7], left: true, size: 1.05, say: k > 0.5 ? 'That was\nMY wagon!' : undefined }],
    },
    rope_secret: {
      show: ['shaft', 'hall'], whip: 'both', hits: [[2.9, [1.25, 5.1, -0.3], 0.8], [2.9, [-1.25, 5.1, -0.3], 0.8]],
      cam: [[0, [-0.3, 5.4, 6.6], [0, 5.2, -0.6]], [0.5, [0.2, 5.4, 5.6], [0, 5.15, -0.6]], [1, [0, 5.2, 6.2], [0, 4.9, -0.6]]],
      go: (t) => { ride(2.1 - (t > 2.75 ? 0.16 : 0), t < 2.75); bite(ramp(t, 2.75, 2.88)); if (t < 2.75) cord.position.x = 0.012 * Math.sin(t * 30); },
    },
    rope_nobody: {
      show: ['shaft', 'shed'], whip: 'both',
      cam: [[0, [0.6, 2.8, 9.8], [0, 2, 0]], [1, [-0.2, 2.4, 8.2], [0, 1.8, 0.4]]],
      go: () => ride(0.12),
      cast: (t, k) => [{ ...him({ mood: k > 0.6 ? 'bored' : 'happy', mouth: k < 0.6 ? talk(t) : 0, hands: [[-50, 50], [104, k > 0.6 ? 40 : -40]] }), at: [0, 0.3, 0.3], size: 0.95, say: k < 0.45 ? 'Free ride?' : undefined }, { ...man(1, stroll(t, 0, 1.5)), at: [mix(-3.4, 3, k), 0, 2.4], say: k > 0.42 && k < 0.8 ? 'Nope.' : undefined }, { ...man(2, stroll(t, 0.4, 1.5)), at: [mix(3.6, -2.6, k), 0, 1.7], left: true }],
    },
    rope_show: {
      show: ['shaft', 'hall'], whip: 'both',
      cam: [[0, [-1.6, 2.2, 11], [0, 2, -0.4]], [1, [0.3, 3.4, 12.4], [0, 4.6, -0.4]]],
      go: (_, k) => ride(mix(0.1, 3.6, ramp(k, 0.15, 1))),
      crowd: (t) => ({ n: 24, at: crowdAt(2.6), pose: (i) => man(i, { mood: 'calm', look: [0, -0.9], ...(i % 3 ? {} : { hands: [[-40, 60], [110, -80]] }) }), size: 0.9 }),
      cast: (t, k) => [{ ...him({ mood: 'happy', mouth: talk(t), hands: [[-104, -20], [110, -60]] }), at: [0, 0.28 + mix(0, 3.5, ramp(k, 0.15, 1)), 0.1], size: 0.94, say: k > 0.3 && k < 0.75 ? 'Ladies and\ngentlemen!' : undefined }],
    },
    rope_axe: {
      show: ['shaft', 'hall'], whip: 'in', hits: [[1.05, [0, TOP - 0.2, -0.4], 1.6]],
      cam: [[0, [-1.6, 7.6, 7.4], [-0.3, 6.6, -0.5]], [0.6, [-0.9, 8, 5.8], [-0.3, 7.5, -0.5]], [1, [-0.4, 7.7, 6.4], [-0.1, 7, -0.5]]],
      go: (t) => ride(3.6 - (t > 1.05 ? Math.min(3.4, 9 * (t - 1.05) ** 2) : 0), t < 1.05),
      cast: (t) => [{ ...cutter(t, 1), size: 0.86, mood: t < 0.6 ? 'shock' : 'strain', say: t < 0.6 ? 'You sure?' : undefined }],
    },
    rope_fall: {
      show: ['shaft', 'hall'],
      cam: [[0, [0.6, 1.6, 9.6], [0, 1.7, 2]], [1, [-0.2, 1.8, 8.8], [0, 1.6, 2.6]]],
      go: () => ride(3.2, false),
      crowd: (t) => ({ n: 16, at: crowdAt(1.6), pose: (i) => man(i, panic(t + i * 0.3)) }),
      cast: (t) => [{ ...boss({ ...panic(t), mood: 'shock' }), at: [-0.75, 0, 3.8], say: t > 0.2 ? 'AAAAH!' : undefined }, { ...nan({ ...panic(t), hold: undefined }), at: [0.75, 0, 3.7], left: true }],
    },
    rope_stop: {
      show: ['shaft', 'hall'], hits: [[0.18, [1.25, 6, -0.3], 1.2], [0.18, [-1.25, 6, -0.3], 1.2]],
      cam: [[0, [0.4, 4.6, 8.4], [0, 4.6, -0.4]], [1, [0, 4.6, 6.8], [0, 4.5, -0.4]]],
      go: (t) => ride(3.6 - 0.32 * ramp(t, 0, 0.18) + 0.03 * Math.sin(t * 40) * Math.exp(-t * 6), false),
      cast: (t, k) => [{ ...him({ mood: 'smug', hands: [[-50, 50], [90, -60]] }), at: [0, 3.46, 0.1], size: 0.94, say: k > 0.32 ? 'All safe.' : undefined }],
    },
    rope_sky: {
      show: ['city'], whip: 'both',
      cam: [[0, [-2, 1.8, 12], [0, 3, -8]], [1, [1.6, 3.2, 16], [0, 9.4, -12]]],
      go: (_, k) => towers.forEach((g, i) => { const u = ramp(k, 0.06 + (i % 7) * 0.07, 0.36 + (i % 7) * 0.07); g.position.y = -g.userData.h * (1 - u); }),
      crowd: (t) => ({ n: 12, at: (i, a) => [-3 + i * 0.55, 0, 4 + a * 2], pose: (i) => man(i, cheer(t, i)) }),
      cast: (t, k) => [{ ...nan({ mood: 'happy', mouth: talk(t), hands: [[-80, -80], [104, -90]] }), at: [0.2, 0, 7.4], say: k > 0.3 && k < 0.8 ? 'Top floor,\nplease!' : undefined }],
    },
    rope_end: {
      show: ['today'], whip: 'in',
      cam: (_, k): Key[] => [[0, [0.4, 2.4, 9.6], [0, 1.8, 0]], [0.55, [0.2, 2.6, 7.6], [0, 1.2, 0.6]], [1, [0, 2.4, 6.2], [0, 1.2, 1]]],
      cast: (t, k) => [{ ...(k < 0.45 ? { mood: 'bored' as const, hands: [[-30, 74], [50, 10]] as Pose2['hands'] } : { mood: 'shock' as const, look: [0.2, 1] as [number, number], hands: [[-70, 20], [80, 20]] as Pose2['hands'] }), kit: 'thief', n: 1, coat: '#8a5fb0', at: [-0.6, 0, 0.1] }, { ...man(2, { mood: k > 0.5 ? 'shock' : 'calm', look: [0.1, k > 0.5 ? 1 : 0], hands: [[-30, 74], [40, 74]] }), at: [0.75, 0, -0.2], left: true, say: k > 0.72 ? 'Did you\nhear a snap?' : undefined }],
    },
  } satisfies Record<string, Shot>;
});

// ============ Twenty-one elephants and a bridge ============
/** Coming towards you. Feet at 0,0. */
const elephant = (o: { t: number; n?: number; walk?: number; feel?: 'calm' | 'happy' | 'bored' | 'shock'; trunk?: number; hat?: boolean }) => (c: Ctx2) => {
  const col = ['#8f9bb0', '#a3adbf', '#7f8ba3'][(o.n ?? 0) % 3];
  const shade = '#75819a';
  const w = o.walk === undefined ? 0 : Math.sin(o.walk * TAU);
  c.save(); c.translate(0, -4 - 8 * Math.abs(w)); c.rotate(0.035 * w);
  for (const [x, up] of [[-86, 0], [86, 0]] as const) shape(c, shade, () => c.roundRect(x - 42, -150 + up, 84, 140, 24));
  oval(c, col, 0, -262, 178, 168);
  for (const [x, q] of [[-104, w], [104, -w]] as const) { const y = -30 * Math.max(0, q); shape(c, col, () => c.roundRect(x - 52, -190 + y, 104, 186, 30)); for (const f of [-28, 0, 28]) oval(c, '#fff3dc', x + f, -14 + y, 13, 11, 6); }
  const flap = 0.12 * Math.sin(o.t * 5 + (o.n ?? 0));
  for (const q of [-1, 1]) { c.save(); c.translate(q * 80, -380); c.scale(q * (1 + flap), 1); shape(c, col, () => { c.moveTo(0, -60); c.bezierCurveTo(90, -130, 176, -60, 160, 40); c.bezierCurveTo(150, 130, 60, 130, 0, 60); c.closePath(); }); shape(c, '#e6a9b4', () => { c.moveTo(18, -34); c.bezierCurveTo(80, -84, 134, -40, 122, 34); c.bezierCurveTo(110, 92, 52, 90, 18, 40); c.closePath(); }, 0); c.restore(); }
  oval(c, col, 0, -392, 112, 120);
  for (const q of [-1, 1]) shape(c, '#fffaf0', () => { c.moveTo(q * 46, -330); c.quadraticCurveTo(q * 60, -250, q * 92, -238); c.quadraticCurveTo(q * 96, -290, q * 78, -340); c.closePath(); }, 9);
  const tr = o.trunk ?? 0.1 * Math.sin(o.t * 3 + (o.n ?? 0));
  const pts: [number, number][] = [[0, -360], [30 * tr, -290], [60 * tr, mix(-220, -300, Math.max(0, tr))], [130 * tr, mix(-150, -330, Math.max(0, tr))]];
  c.lineJoin = c.lineCap = 'round';
  for (const [lw, st] of [[72, '#0d0a14'], [50, col]] as const) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineWidth = lw; c.strokeStyle = st; c.stroke(); }
  for (let i = 0; i < 3; i++) bone(c, shade, -14, [-18 + 45 * tr, -300 + i * 34 * (1 - Math.max(0, tr))], [18 + 45 * tr, -300 + i * 34 * (1 - Math.max(0, tr))]);
  const lid = o.feel === 'bored' ? shade : '';
  for (const x of [-46, 46]) eye(c, x, -412, o.feel === 'shock' ? 28 : 22, o.t, [0, 0.2], lid);
  if (o.feel === 'happy') { c.beginPath(); c.arc(0, -350, 58, 0.12 * Math.PI, 0.32 * Math.PI); c.lineWidth = 9; c.strokeStyle = '#0d0a14'; c.stroke(); }
  if (o.hat !== false) { shape(c, ['#d8443c', '#2f7ac0', '#8a5fb0'][(o.n ?? 0) % 3], () => { c.moveTo(-76, -474); c.quadraticCurveTo(0, -540, 76, -474); c.lineTo(34, -420); c.lineTo(-34, -420); c.closePath(); }); oval(c, '#ffd23c', 0, -462, 17, 17, 8); }
  c.restore();
};

export const ellys = (): Act => tale(['#9a8468', 'cobble'], (s) => {
  const water = sea(s.part('river'), '#2d7fb0');
  s.part('river').position.z = -20;
  const [granite, plank, steel, rust] = [mat('#c9b194', 'stone'), mat('#b98a58', 'plank'), mat('#d3deea', undefined, 0.25, 0.8), mat('#9a4a24', 'earth', 0.95)];
  // ---- the bridge: a deck to the horizon, two towers with pointed arches ----
  const bridge = s.part('bridge');
  const deck = new G3(); deck.position.y = 0.1; bridge.add(deck);
  box(deck, 7.4, 0.4, 110, plank, [0, -0.42, -40]);
  for (const x of [-3.7, 3.7]) { box(deck, 0.24, 0.5, 110, mat('#6d7a8a', undefined, 0.5, 0.4), [x, 0, -40]); box(deck, 0.1, 0.1, 110, steel, [x, 1.1, -40]); for (let i = 0; i < 24; i++) pole(deck, 0.04, 1.1, steel, [x, 0, 6 - i * 2.4]); }
  const tower = (z: number) => {
    const g = new G3(); const q = new Shape(); q.moveTo(-5.6, -8); q.lineTo(5.6, -8); q.lineTo(5.2, 15); q.lineTo(-5.2, 15); q.closePath();
    for (const x of [-2, 2]) { const h = new Shape(); h.moveTo(x - 1.45, 0); h.lineTo(x - 1.45, 7.2); h.quadraticCurveTo(x - 1.3, 9.6, x, 10.8); h.quadraticCurveTo(x + 1.3, 9.6, x + 1.45, 7.2); h.lineTo(x + 1.45, 0); h.closePath(); q.holes.push(h); }
    const e = new ExtrudeGeometry(q, { depth: 2.2, bevelEnabled: false }); const uv = e.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
    put(g, e, granite, [0, 0, 0]); box(g, 11.4, 0.7, 2.8, granite, [0, 15, 1.1]); box(g, 11, 0.4, 2.6, granite, [0, 12.6, 1.1]); g.position.z = z; bridge.add(g);
  };
  tower(-16); tower(-58);
  const curve = (x: number): At[] => [[x, 3.2, 8], [x, 8, -5], [x, 15.6, -15], [x, 8, -26], [x, 4.4, -37], [x, 8, -47], [x, 15.6, -57]];
  for (const x of [-4.1, 4.1]) { tube(bridge, curve(x), 0.17, steel, 90); const line = new CatmullRomCurve3(curve(x).map((p) => new Vector3(...p))); for (let i = 1; i < 44; i++) { const p = line.getPoint(i / 44); if (p.y > 1.2) pole(bridge, 0.025, p.y, steel, [x, 0, p.z], 0.025, 6); } }
  const flags = s.part('flags');
  for (let i = 0; i < 12; i++) { const f = new Shape(); f.moveTo(0, 0); f.lineTo(0.7, 0); f.lineTo(0.35, -0.7); const m = put(flags, new ExtrudeGeometry(f, { depth: 0.02, bevelEnabled: false }), mat(['#d8443c', '#ffc21a', '#2f7ac0'][i % 3]), [-3.6 + i * 0.62, 6.4 - Math.sin((i / 11) * Math.PI) * 0.7, 0.4]); m.castShadow = false; }
  for (const x of [-3.7, 3.7]) pole(flags, 0.09, 6.6, mat('#fff8ea'), [x, 0, 0.4]);
  // ---- the herd ----
  const herd = s.part('herd');
  const looks = [0, 1, 2].map(() => new Card(herd, [-270, -600, 540, 620], 0.9));
  looks.forEach((c) => (c.mesh.visible = false));
  const many = Array.from({ length: 21 }, (_, i) => looks[i % 3].copy(herd));
  /** Three in a row, twenty-one in all. */
  const march = (t: number, z0: number, o: { size?: number; still?: boolean; feel?: 'calm' | 'happy' | 'bored'; dance?: boolean } = {}) => {
    looks.forEach((c, i) => c.draw(elephant({ t, n: i, walk: o.still ? undefined : t * 1.1 + i * 0.33, feel: o.feel ?? 'calm', trunk: o.dance ? 0.7 + 0.3 * Math.sin(t * 9 + i) : undefined })));
    many.forEach((m, i) => { const row = Math.floor(i / 3); m.visible = true; m.position.set(((i % 3) - 1) * 2.15 + (row % 2) * 0.2, o.dance ? 0.2 * Math.abs(Math.sin(t * 7 + i)) : 0, z0 - row * 3.1 - (i % 3 === 1 ? 0 : 0.7)); m.scale.setScalar((o.size ?? 1.12) * (i % 3 === 1 ? 1.06 : 0.94)); turnTo(m, s.cam); });
  };
  // ---- wire ----
  const coil = (to: Object3D, at: At, m: typeof steel, r = 0.55) => { const g = new G3(); for (let i = 0; i < 7; i++) put(g, new TorusGeometry(r + (i % 2) * 0.07, 0.055, 8, 34), m, [0, 0, (i - 3) * 0.085]); g.position.set(...at); to.add(g); return g; };
  const yard = s.part('yard');
  for (const x of [-7, 0, 7]) { box(yard, 6.6, 4.6, 1, mat('#a8583c', 'brick'), [x, 0, -6]); for (const q of [-1.7, 1.7]) box(yard, 1.3, 1.7, 0.1, mat('#ffe39a', undefined, 0.3), [x + q, 1.8, -5.46], false); }
  paint(yard, 4.6, 0.9, (c) => { c.fillStyle = '#17324a'; c.fillRect(0, 0, 800, 157); c.fillStyle = '#ffd23c'; c.font = '900 104px Georgia, serif'; c.textAlign = 'center'; c.fillText('BEST WIRE', 400, 116); }, [0, 4.1, -5.4], 800);
  const good = coil(s.part('good'), [0, 0.75, 0], steel, 0.7);
  const bad = coil(s.part('bad'), [0, 0.75, 0], rust, 0.7);
  const piles = s.part('piles'); for (let i = 0; i < 6; i++) coil(piles, [-3 + (i % 3) * 1.1, 0.62 + Math.floor(i / 3) * 1.05, -2.6 - (i % 2) * 0.4], steel, 0.5);
  // ---- one cable, very close ----
  const close = s.part('close');
  const strands: Mesh[] = [];
  for (let i = 0; i < 37; i++) { const ring = i === 0 ? 0 : i < 7 ? 1 : i < 19 ? 2 : 3; const nr = [1, 6, 12, 18][ring]; const a = ((i - [0, 1, 7, 19][ring]) / nr) * TAU; const m = pole(close, 0.13, 9, [20, 23, 35, 10, 28].includes(i) ? rust : steel, [0, 0, 0], 0.13, 14); m.rotation.z = Math.PI / 2; m.position.set(0, 6.4 + Math.sin(a) * ring * 0.27, Math.cos(a) * ring * 0.27); strands.push(m); }
  const loose = tube(close, [[0.1, 0, 0], [0.5, 0.35, 0.3], [0.35, 0.8, 0.6], [0.9, 0.95, 0.5], [0.85, 0.6, 0.8]], 0.08, rust, 30);
  loose.position.set(-0.3, 7, 0.75);
  // ---- the drawing office ----
  const office = s.part('office');
  room(office, '#3f7a80', ['#8d6a4a', 'plank']);
  box(office, 3.8, 0.14, 1.5, plank, [0, 1.05, -0.4]); for (const x of [-1.6, 1.6]) box(office, 0.16, 1.05, 1.2, plank, [x, 0, -0.4]);
  box(office, 3.4, 1, 0.08, plank, [0, 0.05, 0.2]);
  framed(office, 3.2, 1.7, (c) => { c.fillStyle = '#1f4f8a'; c.fillRect(0, 0, 640, 340); c.strokeStyle = '#ffffff'; c.lineWidth = 7; c.beginPath(); c.moveTo(20, 230); c.lineTo(620, 230); c.moveTo(0, 180); c.quadraticCurveTo(100, 160, 180, 70); c.quadraticCurveTo(320, 280, 460, 70); c.quadraticCurveTo(540, 160, 640, 180); c.stroke(); for (const x of [180, 460]) c.strokeRect(x - 20, 60, 40, 240); for (let i = 0; i < 20; i++) { c.lineWidth = 2; c.beginPath(); c.moveTo(20 + i * 31, 230); c.lineTo(20 + i * 31, 190); c.stroke(); } }, [0, 4.6, -4.3]);
  // Six equal weights show how strong it was meant to be.
  const weights = s.part('weights');
  const kilos = Array.from({ length: 6 }, (_, i) => { const g = new G3(); const m = mat(i < 4 ? '#3fae6a' : '#d8443c', undefined, 0.5); put(g, new SphereGeometry(0.5, 24, 16), m, [0, 0.5, 0]).scale.y = 0.95; put(g, new TorusGeometry(0.2, 0.07, 10, 24), m, [0, 1.1, 0]); g.position.set(((i % 3) - 1) * 1.15, i > 2 ? 1.12 : 0, 0); weights.add(g); return g; });
  // ---- one big foot ----
  const foot = s.part('foot');
  const grey = mat('#8f9bb0', 'plaster');
  const leg = new G3(); foot.add(leg); pole(leg, 0.95, 7, grey, [0, 0.1, 0], 0.85, 40); pole(leg, 1.05, 0.55, grey, [0, 0, 0], 0.98, 40); for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; put(leg, new SphereGeometry(0.2, 18, 12), mat('#fff3dc', undefined, 0.5), [Math.sin(a) * 1.02, 0.2, Math.cos(a) * 1.02]); }
  // ---- cars of today ----
  const cars = s.part('cars');
  const rides = Array.from({ length: 14 }, (_, i) => { const g = new G3(); const m = mat(i % 4 === 1 ? '#ffc21a' : ['#d8443c', '#ffc21a', '#2f7ac0', '#f4f7f2'][i % 4], undefined, 0.35, 0.2); box(g, 1.5, 0.55, 3, m, [0, 0.3, 0]); box(g, 1.3, 0.55, 1.6, mat('#26324a', undefined, 0.15, 0.3), [0, 0.85, -0.1]); box(g, 1.2, 0.08, 1.4, m, [0, 1.4, -0.1]); for (const x of [-0.7, 0.7]) for (const z of [-1, 1]) { const w = pole(g, 0.32, 0.22, mat('#17131d'), [0, 0, 0]); w.rotation.z = Math.PI / 2; w.position.set(x, 0.32, z); } for (const x of [-0.5, 0.5]) put(g, new SphereGeometry(0.14, 12, 8), new MeshBasicMaterial({ color: '#fff8d8' }), [x, 0.6, 1.5], false); cars.add(g); return g; });

  const chief = (p: Half = {}): Half => gent(0, '#d8443c', { mood: 'happy', ...p });
  const crook = (p: Half = {}): Half => gent(1, '#4a3a5a', { mood: 'smug', ...p });
  const maker = (p: Half = {}): Half => gent(2, '#2f7ac0', { scarf: true, mood: 'calm', ...p });
  const stick = (c: Ctx2) => { bone(c, '#17131d', 8, [0, 60], [0, -96]); oval(c, '#ffd23c', 0, -106, 14, 14, 8); };
  const START: [number, At, At] = [0, [0.6, 4, 10.4], [0, 2.3, -5]];
  const calm = (t: number) => water.wave(t, 0.06);

  return {
    elly_march: {
      show: ['river', 'bridge', 'herd'], whip: 'out',
      cam: [START, [0.4, [0.4, 4.4, 11], [0, 2.5, -5.5]], [1, [-1.2, 6.2, 13], [0, 2.4, -7]]],
      go: (t) => { calm(t); march(t, mix(-0.6, 1.2, t / 4)); },
      cast: (t) => [{ ...chief({ ...stroll(t, 0, 1.4), mood: 'happy', mouth: talk(t), hands: [[-90, 10], [104, -70 + 12 * Math.sin(t * 8)]], hold: stick }), at: [1.05, 0, mix(2.6, 3.3, t / 4)], size: 0.85 }],
    },
    elly_scared: {
      show: ['river', 'bridge'], whip: 'both',
      cam: [[0, [-1.2, 2.8, 12], [0, 2.4, 0]], [1, [0.6, 2.4, 10], [0, 2, 1]]],
      go: calm,
      crowd: (t) => ({ n: 18, at: (i, a) => [-2.9 + (i % 7) * 0.95 + a * 0.2, 0, 1.6 + Math.floor(i / 7) * 0.9], pose: (i) => man(i, i % 3 ? { mood: 'shock', hands: [[-50, 20], [60, 16]], lean: -0.1 } : { mood: 'calm', look: [0.3, -0.8] }), size: 0.95 }),
      cast: (t, k) => [{ ...man(1, { mood: 'shock', hands: [[-60, 40], [104, -6]] }), at: [-0.75, 0, 5], say: k < 0.5 ? 'You first.' : undefined }, { ...man(3, { mood: 'shock', hands: [[-60, 40], [104, -6]] }), at: [0.75, 0, 5], left: true, say: k >= 0.5 ? 'No, YOU\nfirst.' : undefined }],
    },
    elly_worst: {
      show: ['close'], whip: 'both',
      cam: [[0, [-2.4, 7.6, 8.4], [-0.3, 6.6, 0]], [1, [1, 7.4, 5.6], [0.1, 6.95, 0]]],
      go: (t, k) => { loose.visible = k > 0.35; loose.rotation.z = 0.1 * Math.sin(t * 22) * Math.exp(-(k - 0.35) * 6); loose.scale.setScalar(ramp(k, 0.35, 0.42) + 1e-3); },
    },
    elly_wire: {
      show: ['yard', 'piles'], whip: 'both',
      cam: [[0, [1.2, 2.8, 10.6], [0, 2.2, 0]], [1, [0.1, 2.3, 6.8], [0.1, 1.8, 0.6]]],
      cast: (t, k) => [{ ...crook({ mouth: talk(t), hands: [[-50, 40], [70, k > 0.5 ? -14 : 30]], hold: (c) => { for (let i = 0; i < 4; i++) shape(c, '#7ac07a', () => c.roundRect(-30, -52 + i * 9, 72, 34, 4), 7); }, look: [0.8 * Math.sin(t * 3), 0] }), at: [0.2, 0, 1], say: k > 0.45 ? 'Trust me.' : undefined }],
    },
    elly_swap: {
      show: ['yard', 'good', 'bad'], whip: 'both',
      cam: [[0, [-0.4, 2.5, 10.2], [0, 1.6, 0]], [1, [0.3, 2.4, 9.6], [0.05, 1.6, 0]]],
      go: (_, k) => { const u = ramp(k, 0.4, 0.62); s.part('good').position.set(mix(0.35, 5, u), 0, 1.2); s.part('bad').position.set(mix(-5, 0.35, u), 0, 1.2); good.rotation.z = -u * 6; bad.rotation.z = -u * 6; },
      cast: (t, k) => [{ ...crook({ mood: k > 0.4 ? 'smug' : 'happy', mouth: k < 0.4 ? talk(t) : 0, hands: [[-44, 40], [96, 10]] }), at: [-1.15, 0, 0.5] }, { ...maker({ mood: k < 0.4 ? 'happy' : 'bored', bare: true, look: k < 0.4 ? [0.6, 0.5] : [-0.8, -0.3], hands: [[-40, 60], [70, k < 0.4 ? -30 : 50]] }), at: [1.25, 0, 0.6], left: k < 0.4, say: k < 0.36 ? 'Shiny!' : undefined }],
    },
    elly_late: {
      show: ['river', 'bridge'], whip: 'both',
      cam: [[0, [-0.5, 2.4, 9.2], [0.05, 1.9, 2]], [0.45, [-0.6, 2, 9.4], [0, 2.6, 0]], [1, [0.2, 1.2, 10.4], [0, 7.4, -9]]],
      go: calm,
      cast: (t, k) => [{ ...maker({ mood: 'shock', look: k > 0.35 ? [0.3, -1] : [0.6, 0.4], hands: [[-60, 20], [80, -20]], hold: (c) => { bone(c, '#9a4a24', 7, [-10, 10], [30, -30], [10, -60], [46, -84]); } }), at: [-0.55, 0, 3.4], say: k < 0.36 ? 'This is\nrubbish!' : k > 0.5 ? 'Uh oh.' : undefined }, { ...man(3, { mood: 'shock', look: [0.3, -1], hands: [[-40, 60], [110, -96]] }), at: [0.75, 0, 3], left: true }],
    },
    elly_sums: {
      show: ['office'], whip: 'both',
      cam: [[0, [0.6, 2.5, 7.4], [0, 1.95, -0.2]], [1, [-0.1, 2.3, 5.6], [0, 1.95, 0]]],
      cast: (t, k) => [{ ...maker(k < 0.45 ? rage(t, 0, k) : k < 0.7 ? { mood: 'calm', look: [0.4, 0.9], hands: [[40, 40], [80, 34 + 8 * Math.sin(t * 24)]] } : { mood: 'smug', look: [0, 0], hands: [[-40, 60], [60, -20]] }), at: [0, 0.4, -1.3], size: 1.08, say: k > 0.1 && k < 0.42 ? 'THAT CROOK!' : k > 0.74 ? 'Heh.' : undefined }],
    },
    elly_six: {
      show: ['office', 'weights'], whip: 'both', hits: [[1.95, [0, 1.6, 1.2], 1.2]],
      cam: [[0, [-0.4, 2.8, 10], [0, 2.1, 0]], [1, [0.3, 2.6, 9.4], [0, 1.9, 0.4]]],
      go: (t) => { s.part('weights').position.set(0.1, 0, 1.3); s.part('weights').scale.setScalar(0.78); kilos.forEach((g, i) => { const u = ramp(t, 0.4 + i * 0.3, 0.55 + i * 0.3); g.visible = u > 0; g.position.y = (i > 2 ? 1.12 : 0) + 3 * (1 - u); g.rotation.z = 0; g.scale.setScalar(1); }); },
      cast: (t) => [{ ...maker({ mood: 'happy', mouth: talk(t), hands: [[-40, 60], [112, -60]] }), at: [-0.75, 1.15, -0.4], size: 0.9 }],
    },
    elly_four: {
      show: ['office', 'weights'], whip: 'both', hits: [[1.25, [0.6, 1.7, 1.3], 1.1]],
      cam: [[0, [0.3, 2.6, 9.4], [0, 1.9, 0.4]], [1, [-0.1, 2.5, 9.2], [0, 1.8, 0.4]]],
      go: (t) => { s.part('weights').position.set(-0.3, 0, 1.3); s.part('weights').scale.setScalar(0.7); kilos.forEach((g, i) => { g.visible = true; const u = i > 3 ? Math.max(0, t - 0.9 - (i - 4) * 0.35) : 0; g.position.y = (i > 2 ? 1.12 : 0) + 2 * u - 5 * u * u; g.rotation.z = -u * 4; g.scale.setScalar(1); if (u > 1.1) g.visible = false; }); },
      cast: (t, k) => [{ ...maker({ mood: 'smug', hands: [[-40, 60], [104, -40]] }), at: [-0.75, 1.15, -0.4], size: 0.9 }, { ...crook({ mood: 'shock', mouth: 0.4, hands: [[-60, 10], [70, 20]] }), at: [1.15, 0, 2], left: true, size: 0.95, say: k > 0.6 ? 'Who pays?' : undefined }],
    },
    elly_circus: {
      show: ['river', 'bridge', 'flags'], whip: 'both',
      cam: [[0, [0.8, 2.8, 11.4], [0, 2.6, 0]], [1, [0, 2.4, 7.4], [0, 2.1, 1]]],
      go: calm,
      cast: (t, k) => [{ ...chief({ mouth: talk(t), hands: [[-116, -70], [124, -80]], hold: stick }), at: [0, 0.08 * Math.abs(Math.sin(t * 7)), 2], size: 1.12, say: k > 0.25 ? 'I\'ve got\nan idea!' : undefined }],
      crowd: (t) => ({ n: 10, at: (i) => (i % 2 ? [2.2 + (i >> 1) * 0.5, 0, 0.4 - (i >> 1) * 0.6] : [-2.2 - (i >> 1) * 0.5, 0, 0.4 - (i >> 1) * 0.6]), pose: (i) => man(i, { mood: 'shock', look: [0, 0] }) }),
    },
    elly_step: {
      show: ['river', 'bridge', 'foot'], whip: 'both', hits: [[1.7, [0, 0.1, 1.2], 1.8]],
      cam: [[0, [1.2, 1.4, 8.6], [0, 1.5, 0.6]], [1, [0.4, 1.1, 7.4], [0, 1.1, 0.8]]],
      go: (t) => { calm(t); leg.scale.set(0.68, 1, 0.68); leg.position.set(0.05, t < 1.7 ? 2.6 - 0.5 * ramp(t, 0, 1.3) - 2.1 * ramp(t, 1.3, 1.7) : 0, 0.6); },
      cast: (t) => [{ ...man(1, { mood: 'shock', hands: [[-20, -44], [40, -44]], look: [0.7, -0.2], lean: 0.02 * Math.sin(t * 40) }), at: [-0.92, 0, 2.2], size: 0.6 }, { ...man(3, { mood: 'shock', hands: [[-20, -44], [40, -44]], look: [0.7, -0.2], lean: 0.02 * Math.sin(t * 38) }), at: [0.98, 0, 2.2], left: true, size: 0.6 }],
    },
    elly_hold: {
      show: ['river', 'bridge', 'herd'], whip: 'both',
      cam: [[0, [0.3, 2.4, 9.4], [0, 2.4, -4]], [0.4, [0.2, 2.8, 10.4], [0, 2.8, -5]], [1, [-0.8, 6, 14.6], [0, 3, -8]]],
      go: (t, k) => { calm(t); march(t, 3.4, k < 0.34 ? { still: true, feel: 'bored' } : { dance: true, feel: 'happy' }); },
      cast: (t, k) => [{ ...chief(k < 0.34 ? { mood: 'shock', hands: [[-50, -10], [60, -10]] } : cheer(t)), at: [1.08, 0, 4.4], left: true, size: 0.66, say: k > 0.4 && k < 0.85 ? 'TA-DAAA!' : undefined }],
    },
    elly_today: {
      show: ['river', 'bridge', 'cars'], whip: 'both',
      cam: [[0, [1.6, 3.4, 10], [0, 2.4, -6]], [0.5, [0.6, 5.2, 10], [0, 3.2, -8]], [1, [-3, 6.8, 4], [-4.1, 8.4, -8]]],
      go: (t) => { calm(t); rides.forEach((g, i) => { const lane = i % 2; const u = (((i * 5.3 + (lane ? 1 : -1) * t * 9) % 62) + 62) % 62; g.position.set(lane ? 1.7 : -1.7, 0, 8 - (lane ? 62 - u : 62 - u)); g.rotation.y = lane ? 0 : Math.PI; }); },
    },
    elly_end: {
      show: ['river', 'bridge'], whip: 'in',
      cam: [[0, [-0.6, 2.4, 7.6], [0, 1.8, 2]], [0.6, [0.2, 2.2, 8.4], [0, 2.4, 0]], [1, START[1], START[2]]],
      go: calm,
      cast: (t, k) => [{ kit: 'thief', n: 1, coat: '#8a5fb0', ...(k < 0.5 ? { mood: 'happy' as const, mouth: 0.4, hands: [[-40, 60], [120, -70]] as Pose2['hands'], hold: (c: Ctx2) => shape(c, '#17131d', () => c.roundRect(-20, -60, 40, 70, 8), 8) } : { mood: 'shock' as const, look: [0.2, -1] as [number, number], hands: [[-70, 10], [84, -10]] as Pose2['hands'] }), at: [-0.55, 0, 3.4], say: k < 0.42 ? 'Nice\nbridge!' : undefined }, { kit: 'lady', n: 1, ...(k < 0.5 ? { mood: 'happy' as const } : { mood: 'shock' as const, look: [0, -1] as [number, number] }), hands: [[-30, 70], [60, 20]], at: [0.7, 0, 3.2], left: true, say: k > 0.62 && k < 0.95 ? 'Walk\nfaster.' : undefined }],
    },
  } satisfies Record<string, Shot>;
});
