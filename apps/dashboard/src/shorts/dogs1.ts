import { BoxGeometry, CylinderGeometry, Group as G3, MeshBasicMaterial, type Object3D, SphereGeometry, TorusGeometry } from 'three';
import { dog, type Dog } from './animals';
import { mix, ramp, talk, TAU, type Act, type Key } from './film3d';
import type { Ctx2, Pose2 } from './people';
import { box, mat, pole, put, type At } from './stage3d';
import { bits, cheer, fall, framed, gable, paint, panic, room, small, stroll, tale, tree, type Shot, type Who } from './tale3d';
import { bone, oval, shape } from './tales2';

type Half = Partial<Pose2>;
export const cam = (a: At, b: At, on: At, to: At = on): Key[] => [[0, a, on], [1, b, to]];
const you = (p: Half = {}): Half => ({ kit: 'you', scarf: true, ...p });
const post = (p: Half = {}): Half => ({ kit: 'mailman', ...p });
const pup = (at: At, p: Omit<Dog, 't'>, more: Partial<Who> = {}): Who => ({ at, draw: (c, t) => dog(c, { t, ...p }), tall: p.at === 'lie' ? 0.62 : 1.45, ahead: p.at === 'sit' ? 0.2 : 0.45, ...more });
export const thing = (at: At, draw: (c: Ctx2, t: number) => void, size = 1): Who => ({ at, draw: (c, t) => (c.translate(0, -104), draw(c, t)), size });
export const sock = (c: Ctx2, smelly = true) => {
  shape(c, '#f4f1e8', () => (c.moveTo(-22, -10), c.lineTo(24, -10), c.lineTo(22, 58), c.quadraticCurveTo(76, 62, 80, 88), c.quadraticCurveTo(74, 108, 20, 104), c.quadraticCurveTo(-26, 104, -22, 60), c.closePath()));
  bone(c, '#e0342c', 1, [-18, 12], [20, 12]);
  if (smelly) (oval(c, '#b8a878', 52, 86, 15, 9, 0), oval(c, '#b8a878', -4, 82, 9, 7, 0), oval(c, '#e8b48c', 66, 92, 9, 6, 5));
};
const stink = (c: Ctx2, t: number) => { for (let i = 0; i < 3; i++) { c.beginPath(); for (let j = 0; j < 9; j++) c.lineTo(-20 + i * 34 + 11 * Math.sin(j * 1.1 + t * 5 + i), -26 - j * 11); c.lineWidth = 11; c.lineCap = 'round'; c.strokeStyle = '#8bbf3a'; c.stroke(); } };
const car = (to: Object3D, col: string) => {
  const g = new G3(); const [b, glass, tyre] = [mat(col, undefined, 0.35, 0.2), mat('#bfe4f5', undefined, 0.2), mat('#1d1a26')];
  box(g, 3.1, 0.62, 1.4, b, [0, 0.34, 0]); box(g, 1.7, 0.6, 1.24, b, [-0.15, 0.96, 0]);
  for (const x of [-0.57, 0.27]) box(g, 0.72, 0.42, 1.28, glass, [x, 1.03, 0]);
  for (const x of [-0.95, 0.95]) for (const z of [-0.66, 0.66]) { const w = put(g, new CylinderGeometry(0.34, 0.34, 0.22, 24), tyre, [x, 0.34, z]); w.rotation.x = Math.PI / 2; const h = put(g, new CylinderGeometry(0.16, 0.16, 0.24, 16), mat('#dfe5ec', undefined, 0.3, 0.6), [x, 0.34, z]); h.rotation.x = Math.PI / 2; }
  for (const z of [-0.45, 0.45]) put(g, new SphereGeometry(0.13, 14, 10), new MeshBasicMaterial({ color: '#fff3b0' }), [1.54, 0.68, z], false);
  to.add(g); return g;
};

// ============ Why your dog does that: one house, one dog, one you ============
export const doggy = (): Act => tale(['#7fb05a', 'earth'], (s) => {
  const [wood, white, brass] = [mat('#8a5a34', 'plank'), mat('#fffaf0'), mat('#e2b13c', undefined, 0.3, 0.6)];
  const garden = (c: CanvasRenderingContext2D) => { c.fillStyle = '#a9dcf5'; c.fillRect(0, 0, 400, 400); c.fillStyle = '#ffffff'; for (const [x, y] of [[90, 80], [130, 70], [300, 120]]) (c.beginPath(), c.arc(x, y, 30, 0, TAU), c.fill()); c.fillStyle = '#7fb85a'; c.fillRect(0, 270, 400, 140); c.fillStyle = '#4f8f46'; for (const x of [40, 200, 350]) (c.beginPath(), c.arc(x, 250, 52, 0, TAU), c.fill()); };
  const window3 = (to: Object3D, x: number, y: number, z: number, w: number, h: number) => { paint(to, w, h, garden, [x, y, z]); for (const q of [-w / 2, 0, w / 2]) box(to, 0.12, h + 0.2, 0.12, white, [x + q, y - h / 2 - 0.1, z + 0.04]); for (const q of [-h / 2, 0, h / 2]) box(to, w + 0.2, 0.12, 0.12, white, [x, y + q - 0.06, z + 0.04]); box(to, w + 0.5, 0.14, 0.4, white, [x, y - h / 2 - 0.2, z + 0.16]); };
  // ---- the living room ----
  const home = s.part('home');
  room(home, '#7fbdb6', ['#b9804e', 'plank'], '#fffaf0');
  const rug = put(home, new CylinderGeometry(2.1, 2.1, 0.05, 48), mat('#e8663c', 'earth'), [0, 0.04, 0]); rug.scale.z = 0.62;
  const rug2 = put(home, new CylinderGeometry(1.7, 1.7, 0.055, 48), mat('#ffe3b0', 'earth'), [0, 0.045, 0]); rug2.scale.z = 0.62;
  const view = s.part('view'); window3(view, -0.5, 3, -4.38, 2.6, 2.3);
  const sofa = s.part('sofa');
  const cloth = mat('#e0a83a', 'earth');
  box(sofa, 3.6, 0.62, 1.3, cloth, [-0.3, 0.16, -3.1]); box(sofa, 3.6, 0.95, 0.4, cloth, [-0.3, 0.6, -3.7]); for (const x of [-2.15, 1.55]) box(sofa, 0.4, 1.05, 1.36, cloth, [x, 0.12, -3.1]); box(sofa, 0.7, 0.62, 0.24, mat('#3f7fc4'), [1, 0.78, -3.2]).rotation.z = 0.2;
  // ---- the front door from the inside ----
  const hall = s.part('hall');
  box(hall, 2, 3.5, 0.16, white, [0.7, 0, -4.42]);
  const glow = box(hall, 1.62, 3.2, 0.05, new MeshBasicMaterial({ color: '#fff3c4' }) as never, [0.7, 0.05, -4.32], false);
  const leaf = new G3(); leaf.position.set(1.5, 0, -4.28); hall.add(leaf);
  box(leaf, 1.6, 3.2, 0.12, mat('#c8452f', 'plank'), [-0.8, 0.05, 0]); put(leaf, new SphereGeometry(0.1, 16, 12), brass, [-1.4, 1.55, 0.12]); box(leaf, 0.6, 0.12, 0.05, brass, [-0.8, 1.1, 0.07]);
  const mat3 = box(hall, 1.7, 0.05, 0.9, mat('#6d5640', 'earth'), [0.7, 0.05, -3.4]); mat3.castShadow = false;
  const swing = (u: number) => { leaf.rotation.y = 1.7 * u; (glow.material as MeshBasicMaterial).color.setScalar(1).lerp((glow.material as MeshBasicMaterial).color.clone().set('#ffe08a'), 0.7); };
  // ---- clock ----
  const clock = s.part('clock');
  const dial = framed(clock, 1.5, 1.5, (c) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 400, 400); c.fillStyle = '#17131d'; for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; c.beginPath(); c.arc(200 + 155 * Math.cos(a), 200 + 155 * Math.sin(a), i % 3 ? 9 : 17, 0, TAU); c.fill(); } }, [-1.05, 3.4, -4.3]);
  const hands = [0.36, 0.56].map((h, i) => { const g = new G3(); box(g, 0.08 - i * 0.02, h, 0.05, mat(i ? '#e0342c' : '#17131d'), [0, 0, 0.12], false); dial.add(g); return g; });
  const time = (h: number) => (hands.forEach((g, i) => (g.rotation.z = -(i ? h * TAU : (h / 12) * TAU))));
  // ---- the smell of you: golden dots that float ----
  const smell = s.part('smell');
  const dots = Array.from({ length: 60 }, (_, i) => put(smell, new SphereGeometry(0.1, 12, 9), new MeshBasicMaterial({ color: i % 3 ? '#ffd23c' : '#ff9d5c', transparent: true, opacity: 0.8 }), [0, 0, 0], false));
  const scent = (t: number, u: number, x = 0, z = -1, w = 4.2) => dots.forEach((d, i) => { d.visible = i / 60 < u; d.position.set(x + (((i * 0.618) % 1) - 0.5) * w + 0.16 * Math.sin(t * 1.4 + i), 0.3 + ((i * 0.37 + t * 0.05) % 1) * 3.4, z - 1.2 + ((i * 0.29) % 1) * 1.4); d.scale.setScalar(0.6 + 0.5 * Math.sin(t * 2 + i) ** 2 + u * 0.4); });
  // ---- things in the room ----
  const toys = s.part('toys');
  for (let i = 0; i < 13; i++) { const [x, z] = [-1.7 + ((i * 0.618) % 1) * 3.4, -1.9 + ((i * 0.37) % 1) * 1.3]; const col = ['#e0342c', '#3f7fc4', '#ffd23c', '#5fb06a', '#a86fd0'][i % 5]; if (i % 3 === 0) put(toys, new SphereGeometry(0.24, 20, 14), mat(col), [x, 0.26, z]); else if (i % 3 === 1) { box(toys, 0.5, 0.15, 0.15, mat('#fff6e0'), [x, 0.08, z]); for (const q of [-0.26, 0.26]) for (const r of [-0.09, 0.09]) put(toys, new SphereGeometry(0.12, 12, 9), mat('#fff6e0'), [x + q, 0.16, z + r]); } else { const o = put(toys, new TorusGeometry(0.2, 0.08, 12, 26), mat(col), [x, 0.1, z]); o.rotation.x = Math.PI / 2; } }
  const basket = s.part('basket');
  const wicker = mat('#c99a5c', 'plank');
  const tub = put(basket, new CylinderGeometry(0.75, 0.6, 1, 28, 1, true), wicker, [0.75, 0.55, -0.6]); (tub.material as ReturnType<typeof mat>).side = 2;
  for (const y of [0.2, 0.6, 1.04]) { const o = put(basket, new TorusGeometry(0.64 + y * 0.1, 0.06, 10, 36), wood, [0.75, y, -0.6]); o.rotation.x = Math.PI / 2; }
  for (let i = 0; i < 9; i++) put(basket, new SphereGeometry(0.26, 14, 10), mat(['#fffaf0', '#3f7fc4', '#e8663c', '#8fbf6a', '#d8d2e8'][i % 5], 'earth'), [0.75 + 0.36 * Math.cos(i * 2.4), 0.95 + (i % 3) * 0.1, -0.6 + 0.34 * Math.sin(i * 2.4)]);
  const bowl = s.part('bowl');
  put(bowl, new CylinderGeometry(0.4, 0.52, 0.28, 30), mat('#3f7fc4'), [-0.75, 0.16, -0.2]); for (let i = 0; i < 16; i++) put(bowl, new SphereGeometry(0.09, 10, 8), mat('#8a5228'), [-0.75 + 0.27 * Math.cos(i * 2.4) * ((i % 3) / 2.2), 0.33 + (i % 4) * 0.035, -0.2 + 0.27 * Math.sin(i * 2.4) * ((i % 3) / 2.2)]);
  const lamp = s.part('lamp');
  pole(lamp, 0.05, 2.6, brass, [-1.95, 0, -2.4]); pole(lamp, 0.55, 0.6, new MeshBasicMaterial({ color: '#ffe0a0' }) as never, [-1.95, 2.5, -2.4], 0.34);
  const party = s.part('party');
  const paper = bits(party, 46, ['#ffd23c', '#e0342c', '#3f7fc4', '#5fb06a', '#fffaf0'], 0.13);
  small(1.15, 0.5, [0, 0.25, 0], '#ffd23c', party); small(1.5, 0.24, [0, 0.12, 0], '#e2b13c', party);
  // ---- scores and signs ----
  const board = s.part('board');
  box(board, 4.1, 3, 0.2, mat('#1b2f58', 'plank'), [0, 2.1, -2.6]); for (const x of [-1.5, 1.5]) pole(board, 0.1, 2.2, wood, [x, 0, -2.7]);
  const label = (txt: string, x: number, y: number, w: number, col: string, px = 500) => paint(board, w, 0.62, (c) => { c.clearRect(0, 0, 999, 999); c.fillStyle = col; c.font = '900 ' + px * 0.155 + 'px "Sora Variable", Sora, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, px / 2, (px * 0.62) / w / 2); }, [x, y, -2.47], px);
  label('YOUR DOG', 0, 4.62, 3, '#ffd23c'); label('MAILMAN', 0, 3.32, 3, '#ffffff'); 
  const wins = [1, 58, 412, 1096, 2000].map((n) => { const m = label(n.toLocaleString('en-US'), 0, 3.98, 2.4, '#7dff9a', 330); m.scale.setScalar(1.25); return m; }); label('0', 0, 2.64, 2.4, '#ff7a6a', 330).scale.setScalar(1.25);
  const sunday = s.part('sunday');
  framed(sunday, 1.5, 1.7, (c) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 400, 460); c.fillStyle = '#e0342c'; c.fillRect(0, 0, 400, 130); c.fillStyle = '#ffffff'; c.font = '900 74px Arial'; c.textAlign = 'center'; c.fillText('SUNDAY', 200, 92); c.fillStyle = '#17131d'; c.font = '900 210px Arial'; c.fillText('7', 200, 360); }, [1.6, 3, -4.2]);
  // ---- the lab ----
  const lab = s.part('lab');
  room(lab, '#dfeaf2', ['#c9d6e0', 'tile'], '#8fb0c8');
  const mri = s.part('mri');
  const ring = put(mri, new TorusGeometry(1.15, 0.46, 22, 48), mat('#ffffff', undefined, 0.3), [0, 1.55, -1.5]); ring.scale.z = 2.2;
  put(mri, new TorusGeometry(0.76, 0.05, 10, 44), new MeshBasicMaterial({ color: '#3fd0ff' }), [0, 1.55, -0.45], false);
  box(mri, 1.3, 0.16, 3.4, mat('#8fb0c8'), [0, 0.72, -0.4]); box(mri, 0.6, 0.72, 1.6, white, [0, 0, 0.1]);
  const screen = s.part('screen');
  box(screen, 3.7, 3.7, 0.16, mat('#17131d'), [0, 1.95, -2.6]);
  box(screen, 2.4, 0.85, 1.2, white, [0, 0, 0]);
  const scan = (hot: number) => paint(screen, 3.4, 3.4, (c) => { c.fillStyle = '#0c1c36'; c.fillRect(0, 0, 600, 600); c.strokeStyle = '#2f6fa8'; c.lineWidth = 2; for (let i = 0; i < 12; i++) (c.beginPath(), c.moveTo(i * 50, 0), c.lineTo(i * 50, 600), c.moveTo(0, i * 50), c.lineTo(600, i * 50), c.stroke()); c.fillStyle = '#b9a8c8'; for (const [x, y, r] of [[210, 260, 105], [300, 220, 120], [395, 265, 105], [300, 330, 125], [430, 370, 60]]) (c.beginPath(), c.arc(x, y, r, 0, TAU), c.fill()); c.strokeStyle = '#7a6890'; c.lineWidth = 11; for (let i = 0; i < 5; i++) (c.beginPath(), c.arc(190 + i * 55, 250 + (i % 2) * 60, 42, 0.4, 3.6), c.stroke()); const g = c.createRadialGradient(310, 300, 4, 310, 300, 40 + 120 * hot); g.addColorStop(0, '#fff6a0'); g.addColorStop(0.4, '#ffb020'); g.addColorStop(1, 'rgba(255,90,20,0)'); c.fillStyle = g; c.fillRect(0, 0, 600, 600); }, [0, 3.8, -2.5], 600);
  const scans = [scan(0.1), scan(0.25), scan(1)];
  // ---- the street ----
  const street = s.part('street');
  box(street, 7, 5, 3, mat('#ffe3b0', 'plaster'), [0, 0, -5.6]); gable(street, 7.8, 2.6, 3.4, mat('#a8503a', 'plank'), [0, 5, -5.6]);
  paint(street, 2.2, 1.8, (c) => { c.fillStyle = '#4d6f86'; c.fillRect(0, 0, 400, 400); c.fillStyle = '#e8a03c'; for (const x of [0, 340]) c.fillRect(x, 0, 60, 400); }, [-0.95, 2.15, -4.02]);
  for (const x of [-2.1, 0.2]) box(street, 0.14, 2, 0.16, white, [x, 1.15, -4]); for (const y of [1.12, 3.06]) box(street, 2.7, 0.15, 0.4, white, [-0.95, y, -3.98]);
  box(street, 1.5, 2.9, 0.12, white, [1.25, 0, -4.08]); box(street, 1.24, 2.7, 0.12, mat('#c8452f', 'plank'), [1.25, 0, -4]); put(street, new SphereGeometry(0.08, 14, 10), brass, [1.7, 1.3, -3.9]); box(street, 0.5, 0.1, 0.05, brass, [1.25, 1.1, -3.92]);
  const path = box(street, 1.5, 0.03, 9, mat('#d8c8b0', 'cobble'), [1.25, 0, 0.4]); path.castShadow = false;
  for (let i = 0; i < 14; i++) { const x = -5.2 + i * 0.42; if (x > 0.3) continue; box(street, 0.2, 0.9, 0.08, white, [x, 0, 0.1]); put(street, new BoxGeometry(0.15, 0.15, 0.08), white, [x, 0.9, 0.1]).rotation.z = Math.PI / 4; }
  box(street, 5.4, 0.1, 0.05, white, [-2.5, 0.55, 0.05]);
  for (const [x, z, h] of [[-4.4, -2.5, 4], [4.4, -3, 4.6], [-7, -8, 6], [7, -9, 6]]) tree(street, [x, 0, z], h);
  for (let i = 0; i < 7; i++) put(street, new SphereGeometry(0.34, 14, 10), mat(i % 2 ? '#5f9a4a' : '#e8663c'), [-3.1 + i * 0.5, 0.26, -3.6]);
  const road = s.part('road');
  box(road, 60, 0.04, 4.4, mat('#5a5f6e', 'cobble'), [0, 0.01, 3.1], false); for (let i = 0; i < 14; i++) box(road, 1.2, 0.05, 0.14, white, [-14 + i * 2.3, 0.02, 3.1], false);
  const cars = [car(road, '#3f7fc4'), car(road, '#8a8f9c'), car(road, '#e0342c')];
  const drive = (i: number, x: number, z = 3.1) => { cars.forEach((q, j) => (q.visible = j === i)); cars[i].position.set(x, 0, z); };

  // The letters fly out of his bag.
  const letters = s.part('letters');
  const mail = bits(letters, 14, ['#fffaf0', '#ffe9b8', '#d9ecff'], 0.24);
  const fling = (t: number) => mail.forEach((p, i) => { const u = Math.max(0, t - 0.1 - (i % 4) * 0.05); const a = (i / 14) * TAU; p.visible = u > 0; p.position.set(0.8 + Math.cos(a) * 1.5 * (1 - Math.exp(-u * 2.6)), Math.max(0.12, 1.3 + (2.6 + (i % 3) * 0.7) * u - 2.3 * u * u), -1.6 + Math.sin(a) * 0.7 * Math.min(1, u * 2)); p.rotation.set(u * 5 + i, u * 4, u * 6 + i); });

  const IN: string[] = ['home', 'view', 'sofa'];
  const DOOR = ['home', 'hall', 'clock'];
  const FRONT = ['street', 'road'];
  /** The dog behind the glass of the front window. */
  const atWindow = (p: Omit<Dog, 't'>, more: Partial<Who> = {}): Who => pup([-1, 1.26, -3.9], { at: 'sit', ...p }, { size: 0.95, tall: 1.4, ...more });
  const onSofa = (p: Omit<Dog, 't'>, more: Partial<Who> = {}): Who => pup([-0.55, 0.78, -2.9], p, more);
  const shots: Record<string, Shot> = {
    // ---- why he hates the mailman ----
    dog_bark: { show: [...FRONT, 'letters'], whip: 'out', hits: [[0.12, [-0.35, 2.75, -3.6], 0.8], [1.1, [-0.35, 2.75, -3.6], 0.8]], cam: cam([0.35, 2.2, 6], [0.05, 2.1, 4.6], [0.1, 1.75, -3], [-0.05, 1.8, -3.4]), go: (t) => (drive(0, 30), fling(t)),
      cast: (t) => [atWindow({ bark: true, feel: 'angry', wag: 0.4, ears: 0.3 * Math.abs(Math.sin(t * 6.5)) }, { at: [-1 + 0.1 * Math.abs(Math.sin(t * 6.5)), 1.26 + 0.16 * Math.abs(Math.sin(t * 6.5)), -3.9], say: 'WOOF! WOOF!' }), { ...post(panic(t)), at: [0.8, 0.22 * Math.max(0, Math.sin(Math.min(t, 0.45) * 7)), -1.9], left: true }] },
    dog_annoyed: { show: IN, whip: 'both', cam: cam([0.4, 2.3, 6.4], [-0.2, 2.1, 5.2], [-0.3, 1.6, -2.4]),
      cast: (t) => [{ ...onSofa({ bark: true, feel: 'angry' }), at: [-1.15, 0.78, -2.9] }, { ...you({ mood: 'strain', hands: [[-88, -118], [96, -118]], lean: 0.05 * Math.sin(t * 9) }), at: [0.75, 0, -1.7], left: true, say: 'It\'s the MAIL!' }] },
    dog_eyes: { show: IN, whip: 'both', cam: cam([-0.4, 2.1, 3], [0, 2, 0.35], [-0.35, 1.8, -2.9], [-0.05, 1.98, -2.9]), cast: (_, k) => [onSofa({ feel: k > 0.5 ? 'shock' : 'calm', look: [0.7, 0], ears: 0.3 * ramp(k, 0.4, 0.55) })] },
    dog_stranger: { show: FRONT, night: true, whip: 'both', cam: cam([-0.3, 0.7, 5.2], [0.1, 0.5, 4.4], [0.9, 2, -1]), go: () => drive(0, 30),
      cast: (t, k) => [{ ...post({ ...stroll(t, 0, 0.8), mood: 'smug', look: [0.5, 0] }), at: [1.1, 0, mix(-3, -0.3, k)], left: true, size: 1.45, say: k > 0.35 ? 'Heh heh.' : undefined }] },
    dog_leaves: { show: FRONT, whip: 'both', cam: cam([0.1, 2.2, 5.8], [0.5, 2.1, 6.8], [0, 1.7, -2.6]), go: () => drive(0, 30),
      cast: (t, k) => [atWindow({ bark: k < 0.6, feel: k < 0.6 ? 'angry' : 'smug' }, { say: k < 0.45 ? 'WOOF!' : k > 0.68 ? 'Ha.' : undefined }), { ...post({ ...stroll(t, 0, 1.6), mood: 'calm' }), at: [mix(0.9, 2.9, ramp(k, 0.25, 1)), 0, mix(-2, 0.6, ramp(k, 0.25, 1))], left: k < 0.25 }] },
    dog_won: { show: ['home', 'view', 'party'], whip: 'both', hits: [[0.5, [0.1, 2, 0.2], 1.1]], cam: cam([-0.7, 1.7, 6.2], [0.5, 1.9, 5.2], [0, 1.5, 0]), go: (t) => fall(paper, t),
      cast: (t) => [pup([0, 0.5, 0], { at: 'sit', feel: 'happy', medal: true, wag: 1.6 }, { say: t > 0.6 ? 'I SAVED US!' : undefined, size: 1.05 })] },
    dog_again: { show: FRONT, whip: 'both', cam: cam([0.3, 2.2, 6.4], [0.2, 2.1, 5.8], [0, 1.7, -2.6]), go: () => drive(0, 30),
      cast: (t, k) => { const u = (k * 2 + 0.3) % 1; const away = u > 0.5; return [atWindow({ bark: u > 0.3 && u < 0.75, feel: 'angry' }, { say: u > 0.3 && u < 0.75 ? 'WOOF!' : undefined }), { ...post({ ...stroll(t, 0, 2.6), mood: away ? 'shock' : 'calm' }), at: [away ? mix(0.95, 3, (u - 0.5) * 2) : mix(3, 0.95, u * 2), 0, away ? mix(-2, 0.4, (u - 0.5) * 2) : mix(0.4, -2, u * 2)], left: !away }]; } },
    dog_score: { show: ['home', 'board', 'party'], whip: 'both', cam: cam([0.5, 2.6, 7.6], [-0.1, 2.6, 6.6], [0, 2.1, -1.5]), go: (t, k) => (fall(paper, t, true, 5, -1.4), wins.forEach((m, i) => (m.visible = i === Math.min(4, Math.floor(k * 7))))),
      cast: () => [pup([-0.1, 0.5, 0], { at: 'sit', feel: 'smug', medal: true })] },
    dog_truth: { show: FRONT, whip: 'both', cam: cam([0.2, 2, 4.8], [0.7, 1.9, 3.9], [0.9, 1.65, -0.6]), go: () => drive(0, 30),
      cast: (t, k) => [{ ...post({ mood: 'calm', mouth: talk(t), hands: [[-92, 6], [100, 4]], lean: -0.05 }), at: [1, 0, -0.6], left: true, say: k > 0.15 ? 'I have 300\nmore houses.' : undefined }] },
    dog_sunday: { show: [...IN, 'sunday'], whip: 'both', cam: cam([0.9, 2.4, 6.4], [0.6, 2.3, 5.4], [0.45, 1.9, -3]),
      cast: (_, k) => { const right = Math.floor(k * 4) % 2 === 1; return [onSofa({ feel: 'calm', at: 'sit', look: [0.9, 0], wag: 0.2, tilt: right ? 0.12 : -0.05 }, { left: !right, say: k > 0.55 ? 'Too quiet...' : undefined })]; } },
    dog_guard: { show: [...DOOR, 'lamp'], night: true, whip: 'both', cam: cam([-0.5, 1.9, 4.6], [0.3, 1.2, 2.6], [0.5, 1.4, -3], [0.65, 0.7, -3]), go: () => (swing(0), time(2)),
      cast: (_, k) => [pup([0.35, 0.06, -3], { at: 'lie', feel: 'calm', wag: 0, look: [k > 0.5 ? 0.9 : -0.4, 0] })] },
    dog_hug: { show: [...IN, 'lamp'], whip: 'both', cam: cam([0.4, 1.8, 5.2], [-0.1, 1.7, 4.2], [-0.12, 1.25, -0.6]),
      cast: (t) => [{ ...you({ mood: 'happy', sink: 96, feet: [[-44, 0], [36, 0]], lean: 0.24, hands: [[70, 30], [112, -6 + 9 * Math.sin(t * 8)]] }), at: [-0.75, 0, -0.75] }, pup([0.45, 0, -0.5], { at: 'sit', feel: 'happy', wag: 1.7 }, { left: true, size: 0.95 })] },
    dog_ready: { show: IN, whip: 'in', cam: cam([-0.6, 2.2, 5], [-0.3, 2.1, 2.8], [-0.3, 1.8, -2.9]), cast: (_, k) => [onSofa({ at: 'sit', feel: k > 0.55 ? 'shock' : 'calm', ears: 0.35 * ramp(k, 0.5, 0.58), medal: true, look: [0.8, 0] }, { say: k > 0.62 ? '...HIM.' : undefined })] },
    // ---- why he steals your sock ----
    dog_sock: { show: [...IN, 'toys'], whip: 'out', cam: cam([-0.4, 1.8, 5.2], [0.2, 1.7, 4.7], [0, 1.2, 0]),
      cast: (t, k) => [pup([mix(-1.1, -0.3, k), 0, 0.5], { run: t * 1.3, feel: 'smug', look: [-0.7, 0], hold: (c) => sock(c) }), { ...you({ mood: 'shock', hands: [[-90, -20], [100, -40]] }), at: [-0.7, 0, -1.9], say: k > 0.4 ? 'HEY!' : undefined }] },
    dog_stink: { show: IN, whip: 'both', cam: cam([-0.2, 1.8, 6], [0.2, 1.7, 5], [0, 1.05, 0]),
      cast: (_, k) => [thing([-0.75, 0.05, 0.7], (c) => sock(c, false), 1.5), thing([0.4, 0.05, 0.7], (c, q) => (stink(c, q), sock(c)), 1.5), pup([-0.05, 0, -0.9], { at: 'sit', feel: k > 0.45 ? 'happy' : 'calm', look: [k > 0.45 ? 0.9 : -0.9, 0.5] }, { left: k < 0.45 })] },
    dog_newtoy: { show: IN, whip: 'both', cam: cam([0.3, 1.9, 6.2], [-0.1, 1.8, 5.4], [-0.05, 1.35, 0]),
      cast: (t, k) => [{ ...you({ mood: k < 0.6 ? 'happy' : 'bored', hands: [[-30, 60], [104, 10]], hold: (c) => { oval(c, '#ffd23c', 30, 0, 40, 40); oval(c, '#e0342c', 30, 0, 14, 38, 7); } }), at: [-0.85, 0, -0.6], say: k < 0.45 ? 'New toy!' : 'Really?' }, pup([k < 0.5 ? 0.75 : mix(0.75, 2.4, ramp(k, 0.5, 1)), 0, 0.2], { run: k > 0.5 ? t * 1.6 : undefined, feel: k > 0.5 ? 'smug' : 'calm', hold: k > 0.5 ? (c) => sock(c) : undefined }, { left: k < 0.5 })] },
    dog_nose: { show: ['home', 'view', 'smell'], whip: 'both', cam: cam([0, 1.7, 4.2], [0.3, 1.5, 2.9], [0.05, 1.2, 0]), go: (t) => scent(t, 1, 0.3, -0.5, 3.4),
      cast: (t) => [pup([-0.1, 0, 0], { at: 'sit', feel: 'happy', tilt: -0.14 + 0.05 * Math.sin(t * 12), wag: 0.7 })] },
    dog_scan: { show: ['lab', 'mri'], whip: 'both', cam: cam([0.5, 2.3, 6.6], [0, 2, 5.6], [-0.2, 1.45, -0.6]),
      cast: (t) => [pup([-0.12, 0.88, 0.5], { at: 'lie', feel: 'calm', wag: 0.5 }, { size: 0.72, say: 'Is this\nthe vet?' }), { ...you({ kit: 'gent', n: 2, scarf: false, coat: '#fffaf0', mood: 'calm', look: [0.4, 0.4], hands: [[-40, 40], [92, -10 + 8 * Math.sin(t * 6)]] }), at: [-1.15, 0, -0.5] }] },
    dog_brain: { show: ['lab', 'screen'], whip: 'both', cam: cam([-0.3, 2.7, 6.6], [0.2, 2.7, 6], [0, 2.65, -2]), go: (_, k) => scans.forEach((m, i) => (m.visible = i === (k < 0.4 ? 0 : 1))),
      cast: (t, k) => [k < 0.3 ? { ...post({ mood: 'happy' }), at: [-0.1, 0.85, 0], say: 'Stranger' } : k < 0.55 ? pup([-0.1, 0.85, 0], { feel: 'happy', coat: ['#e9e2d6', '#6d6a78'] }, { say: 'Other dog' }) : { ...you({ mood: 'happy', mouth: talk(t), hands: [[-40, 60], [92, -60 + 14 * Math.sin(t * 12)]] }), at: [-0.1, 0.85, 0], say: 'HIS HUMAN' }] },
    dog_glow: { show: ['lab', 'screen'], whip: 'both', hits: [[0.7, [0, 3.8, -2.4], 1.6]], cam: cam([0.1, 3.4, 4.6], [0, 3.6, 3], [0, 3.7, -2.5]), go: (t) => { scans.forEach((m, i) => (m.visible = i === (t < 0.7 ? 1 : 2))); scans[2].scale.setScalar(1 + 0.02 * Math.sin(t * 9)); } },
    dog_leave: { show: DOOR, whip: 'both', cam: cam([-0.3, 1.9, 4.8], [0, 1.8, 4], [0.1, 1.5, -3.2]), go: (_, k) => (swing(1 - ramp(k, 0.45, 0.62)), time(8)),
      cast: (t, k) => [pup([-0.7, 0, -2.4], { at: 'sit', feel: k > 0.5 ? 'sad' : 'calm', wag: k > 0.5 ? 0 : 0.8, look: [0.8, 0] }), ...(k < 0.52 ? [{ ...you({ ...stroll(t, 0, 0.9), mood: 'happy', hands: [[-40, 70], [70, -90 + 14 * Math.sin(t * 12)]] }), at: [mix(0.4, 0.9, k * 2), 0, -3.6] as At, say: k < 0.4 ? 'Bye, buddy!' : undefined }] : [])] },
    dog_search: { show: IN, whip: 'both', cam: cam([0.7, 2.9, 7.4], [0, 2.4, 6.4], [0, 1.2, -1]), cast: (t, k) => [pup([mix(-1.3, 1.1, k), 0, 0], { run: t * 0.8, feel: 'sad', wag: 0, look: [0.6, 0] })] },
    dog_basket: { show: ['home', 'view', 'basket'], whip: 'both', cam: cam([-0.4, 2, 5.6], [0.1, 1.8, 5], [-0.05, 1.3, -0.2]),
      cast: (t, k) => [pup([k > 0.74 ? -0.4 : -0.6, 0, 0.45], { feel: k > 0.74 ? 'happy' : 'calm', tilt: k > 0.74 ? -0.1 : 0.4 + 0.12 * Math.sin(t * 16), hold: k > 0.74 ? (c) => sock(c) : undefined, wag: k > 0.74 ? 1.6 : 0.5 }), ...(k < 0.74 ? [0, 1].map((i) => { const u = (t * 0.9 + i * 0.5) % 1; return thing([mix(0.6, -1.3, u), 1 + 5 * u * (1 - u), 0.6], (c) => (c.rotate(u * 7), sock(c, false)), 0.9); }) : [])] },
    dog_chin: { show: IN, whip: 'both', cam: cam([-0.4, 2, 4.8], [0.25, 1, 2.6], [0, 0.8, 0], [0.2, 0.5, 0]), cast: () => [thing([0.32, 0.05, 0.3], (c) => (c.translate(0, 72), c.rotate(-1.5), sock(c)), 0.95), pup([-0.35, 0.05, 0.1], { at: 'lie', feel: 'sad', wag: 0 })] },
    dog_key: { show: DOOR, whip: 'both', cam: cam([-0.5, 1.5, 3.8], [-0.1, 1.8, 4.8], [0.05, 0.75, -3], [0.05, 1.15, -3]), go: (_, k) => (swing(ramp(k, 0.3, 0.45)), time(5.5)),
      cast: (t, k) => [pup([mix(-0.9, -0.35, ramp(k, 0.5, 0.75)), 0, -2], k < 0.35 ? { at: 'lie', feel: 'shock', wag: 0, ears: 0.4 } : { feel: 'happy', wag: 2, run: t * 1.6 }), thing([-0.45, 0.02, -1.6], (c) => (c.translate(0, 72), c.rotate(-1.4), sock(c)), 0.8), ...(k > 0.36 ? [{ ...you(cheer(t)), at: [0.75, 0, -3.6] as At, left: true, say: 'I\'m home!' }] : [])] },
    dog_got: { show: [...IN, 'lamp'], whip: 'both', cam: cam([-0.5, 1.9, 5], [0.1, 1.6, 3.6], [0, 1.2, -0.5]),
      cast: (t) => [{ ...you({ mood: 'happy', mouth: 0.6, sink: 96, lean: 0.2, feet: [[-44, 0], [36, 0]], hands: [[84, 0], [108, -30]] }), at: [-0.65, 0, -0.7] }, pup([0.3, 0.05 + 0.1 * Math.abs(Math.sin(t * 6)), -0.4], { at: 'sit', feel: 'happy', wag: 2 }, { left: true })] },
    dog_missing: { show: IN, whip: 'in', cam: cam([0.4, 2.1, 6.2], [0, 1.9, 5.4], [0.05, 1.35, 0]),
      cast: (_, k) => [{ ...you({ mood: k > 0.5 ? 'happy' : 'bored', look: [k > 0.5 ? 0.9 : 0, 0.3], hands: [[-40, 60], [84, -40]], hold: (c) => sock(c, false) }), at: [-0.75, 0, 0], say: k < 0.5 ? 'Where is\nthe other one?' : undefined }, pup([0.85, 0, -1.2], { at: 'sit', feel: 'smug', look: [-0.9, 0], hold: (c) => sock(c) }, { left: true, size: 0.85 })] },
    // ---- how he knows you are almost home ----
    dog_door: { show: DOOR, whip: 'out', hits: [[0.45, [0.05, 0.2, -2.4], 1]], cam: cam([-0.9, 1.7, 4.6], [-0.2, 1.7, 3.2], [0, 1.1, -3]), go: () => (swing(0), time(5.3)),
      cast: (t, k) => [t < 0.45 ? pup([mix(-2.2, -0.2, t / 0.45), 0.1, -2.6], { run: t * 3.4, feel: 'shock', ears: 0.7, look: [0.9, 0] }) : pup([-0.2, 0, -2.6], { at: 'sit', feel: k > 0.55 ? 'smug' : 'shock', look: [0.9, 0], ears: 0.2, wag: 1.6 }, { say: k > 0.5 ? 'Any minute.' : undefined })] },
    dog_clock: { show: DOOR, whip: 'both', cam: cam([-0.4, 2.2, 3.6], [-0.7, 2.4, 2.4], [-0.6, 1.55, -3]), go: (t) => (swing(0), time(5.3 + t * 0.02)),
      cast: (_, k) => [pup([-0.95, 0, -2.6], { at: 'sit', look: [0.1, -0.9], tilt: k > 0.4 ? -0.3 : 0.1 }, { say: k > 0.4 ? '???' : undefined })] },
    dog_full: { show: [...DOOR, 'smell'], whip: 'both', cam: cam([0.4, 2.3, 5.4], [0, 2.1, 4.4], [0.1, 1.6, -2.4]), go: (t) => (swing(0), time(8), scent(t, 1, 0, -2.2, 3.6)),
      cast: (t) => [{ ...you({ mood: 'happy', hands: [[-40, 60], [70, -50]], hold: (c) => { shape(c, '#fffaf0', () => c.roundRect(-20, -26, 46, 50, 8)); oval(c, '#7a4a2a', 3, -24, 22, 7, 5); } }), at: [0.55, 0, -2.6], left: true }, pup([-0.8, 0, -2], { at: 'sit', feel: 'happy', tilt: -0.12 + 0.05 * Math.sin(t * 11) })] },
    dog_fade: { show: [...DOOR, 'smell'], whip: 'both', cam: cam([-0.2, 2.4, 5], [0.2, 2.2, 4.2], [0, 1.15, -2.6]), go: (t, k) => (swing(0), time(mix(8, 16, k)), scent(t, mix(0.9, 0.2, k), 0, -2.2, 3.6)), cast: () => [pup([-0.35, 0, -2.4], { at: 'lie', feel: 'sad', wag: 0.2 })] },
    dog_tell: { show: [...DOOR, 'smell'], whip: 'both', cam: cam([0.2, 1.6, 2.6], [0.1, 1.5, 1], [-0.1, 1.35, -2.4]), go: (t) => (swing(0), time(17.2), scent(t, 0.16, 0.2, -2.6, 1.8)),
      cast: (t, k) => [pup([-0.45, 0, -2.4], { at: 'sit', feel: k > 0.55 ? 'happy' : 'calm', tilt: -0.12 + 0.05 * Math.sin(t * 12), ears: 0.25 * ramp(k, 0.5, 0.6) }, { say: k > 0.6 ? 'IT\'S TIME!' : undefined })] },
    dog_cars: { show: FRONT, whip: 'both', cam: cam([0, 2.4, 9], [-0.2, 2.3, 8.2], [-0.3, 1.5, -1]), go: (_, k) => { const i = k < 0.5 ? 0 : 1; drive(i, mix(-3.6, 3.4, (k * 2) % 1)); },
      cast: (_, k) => [atWindow({ ears: 0.2, look: [mix(-0.9, 0.9, (k * 2) % 1), 0], wag: 0.2 }, { say: (k * 2) % 1 > 0.4 ? 'Nope.' : undefined })] },
    dog_yours: { show: FRONT, whip: 'both', hits: [[1.1, [-1, 2.6, -3.7], 0.8]], cam: cam([0, 2.3, 8.4], [-0.1, 2.2, 7.4], [-0.2, 1.5, -1], [-0.1, 1.7, -2]), go: (_, k) => drive(2, mix(-7, 0.9, ramp(k, 0, 0.8))),
      cast: (t) => [atWindow({ ears: t > 1.1 ? 0.5 : 0.1, feel: t > 1.1 ? 'happy' : 'calm', wag: 2, bark: t > 1.4 }, { say: t > 1.2 ? 'THAT ONE!' : undefined })] },
    dog_late: { show: [...DOOR, 'smell', 'lamp'], night: true, whip: 'both', cam: cam([-0.4, 2.3, 4.8], [0, 1.9, 3.6], [-0.2, 1.7, -3]), go: (t) => (swing(0), time(19.5), scent(t, 0.05, 0, -2.6, 1.6)), cast: () => [pup([-0.3, 0, -2.6], { at: 'sit', feel: 'sad', wag: 0, look: [0.8, 0] })] },
    dog_bowl: { show: ['home', 'bowl'], night: true, whip: 'both', cam: cam([-0.4, 1.9, 4.6], [0, 1.7, 4.9], [-0.1, 1, -0.4]), cast: (_, k) => [pup([0.35, 0, -0.6], { at: 'sit', feel: 'sad', wag: 0, look: [k < 0.5 ? 0.9 : -0.8, k < 0.5 ? 0.6 : 0] }, { left: k < 0.5 })] },
    dog_past: { show: FRONT, night: true, whip: 'both', cam: cam([-0.3, 2.3, 8.2], [-0.7, 2.1, 6], [-0.4, 1.6, -2]), go: (_, k) => drive(k < 0.5 ? 0 : 1, mix(-3.6, 3.4, (k * 2) % 1)), cast: (_, k) => [atWindow({ feel: 'sad', wag: 0, look: [mix(-0.9, 0.9, (k * 2) % 1), 0] })] },
    dog_down: { show: [...DOOR, 'lamp'], night: true, whip: 'both', cam: cam([0, 2.6, 4.2], [0.35, 1, 0.8], [0.3, 1, -3], [0.5, 0.45, -3.2]), go: () => (swing(0), time(20)), cast: () => [pup([0.3, 0.06, -3.3], { at: 'lie', feel: 'sad', wag: 0 })] },
    dog_stop: { show: [...DOOR, 'lamp'], night: true, whip: 'both', cam: cam([0.3, 1, 1.4], [0.3, 0.9, 0.3], [0.45, 0.6, -3.2]), go: (_, k) => (swing(0.05 * ramp(k, 0.6, 0.7)), time(20.5)), cast: (_, k) => [pup([0.3, 0.06, -3.3], { at: 'lie', feel: k > 0.5 ? 'shock' : 'sad', wag: k > 0.7 ? 1 : 0, ears: 0.5 * ramp(k, 0.48, 0.55), look: [0.9, -0.2] })] },
    dog_home: { show: DOOR, night: true, whip: 'both', cam: cam([-0.7, 1.7, 3.4], [0, 1.7, 2.6], [0.2, 1.3, -3]), go: () => (swing(1), time(20.5)),
      cast: (t) => [{ ...you({ mood: 'happy', mouth: 0.7, sink: 60, lean: 0.16, hands: [[70, 0], [104, -30]] }), at: [0.85, 0, -3.4], left: true, say: 'Hey, buddy!' }, pup([-0.45, 0.24 * Math.abs(Math.sin(t * 7)), -2.7], { feel: 'happy', wag: 2.2, tilt: -0.2 })] },
    dog_time: { show: DOOR, whip: 'in', cam: cam([0.2, 1.7, 2.8], [-0.4, 1.9, 4.8], [0, 1.25, -2.8]), go: (t) => (swing(0), time(mix(8, 17, (t / 4) % 1))), cast: (_, k) => [pup([-0.2, 0, -2.6], { at: 'sit', look: [0.9, 0], feel: k > 0.7 ? 'happy' : 'calm', ears: 0.2 })] },
  };
  return shots;
});
