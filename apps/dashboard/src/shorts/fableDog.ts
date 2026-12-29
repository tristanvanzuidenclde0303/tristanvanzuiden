import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { block, DAWN, flash, frame, mix, mixV, NIGHT, pop, ramp, rnd, say, shot, stuff, tagsOver, tex, walk, World, type C2, type Fable, type Mood, type Pose, type Tag, type V } from './fable';

/**
 * Hachiko, a true story: professor Ueno died at work in May 1925 and his dog kept coming to Shibuya station until
 * 8 March 1935, nine years and almost ten months later. In 1934 a statue was put up there. The meeting at the end is
 * ours, and drawn as a dream.
 */
const DAY: Mood = { top: '#3f86d8', low: '#dcefff', halo: '#4a4636', fog: '#cfe3f2', near: 16, far: 80, sun: '#fff0cf', power: 3.2, fill: '#d5e6ff', floor: '#a9927a', soft: 1.35, bloom: 0.15 };
const DUSK: Mood = { ...NIGHT, top: '#23285e', low: '#c46a5a', halo: '#8a4322', fog: '#6a4a70', sun: '#ffb98a', power: 2.4, fill: '#8a86c8', soft: 1.2, bloom: 0.4 };
const SNOW: Mood = { ...NIGHT, top: '#0f1a3a', low: '#4a66a0', halo: '#40598f', fog: '#3a5286', near: 6, far: 40, soft: 1.4 };
const FUR = '#e8a862', INKY = '#120d18';
interface Dog { at: V; turn?: number; sit?: number; lie?: number; run?: number; wag?: number; nod?: number; look?: number; shut?: boolean; old?: number; snow?: number; glow?: number; bronze?: boolean }

export function dog(): Fable {
  const w = new World();
  const g = w.cast;
  const S = w.scene;
  // The station: a long wall with a tiled roof, one door with warm light and a clock.
  const ground = block(S, [120, 0.2, 120], [0, -0.1, 0], new MeshStandardMaterial({ roughness: 0.85, map: tex(512, 512, (c) => { c.fillStyle = '#c4b49c'; c.fillRect(0, 0, 512, 512); c.strokeStyle = 'rgb(80 60 60 / 0.35)'; c.lineWidth = 5; for (const v of [0, 256]) { c.strokeRect(v, 0, 256, 256); c.strokeRect(v - 128, 256, 256, 256); } }, 50, 50) }), false);
  const white = block(S, [120, 0.06, 120], [0, 0.0, 0], stuff('#e8f0ff', 0.95), false);
  const [plaster, wood, roof] = [stuff('#e6d6ba'), stuff('#6a4030'), stuff('#3d4a68', 0.6)];
  for (const s of [-1, 1]) {
    block(S, [8, 4.2, 1], [s * 5.4, 2.1, -4.5], plaster);
    for (let i = 0; i < 5; i++) block(S, [0.2, 4.2, 0.12], [s * (1.5 + i * 1.8), 2.1, -3.95], wood);
    block(S, [8, 0.24, 0.16], [s * 5.4, 1.1, -3.94], wood);
  }
  block(S, [2.9, 1.1, 1], [0, 3.65, -4.5], plaster);
  const eave = block(S, [19.5, 0.3, 4.2], [0, 4.4, -3.8], roof);
  eave.rotation.x = 0.22;
  for (let i = 0; i < 32; i++) { const b = new Mesh(new CylinderGeometry(0.09, 0.09, 4.1, 8), roof); b.rotation.x = Math.PI / 2 + 0.22; b.position.set(-9.3 + i * 0.6, 4.6, -3.8); b.castShadow = true; S.add(b); }
  const glow = new MeshBasicMaterial({ color: '#ffcf86' });
  const door = new Mesh(new PlaneGeometry(2.9, 3.2), glow);
  door.position.set(0, 1.6, -4.6);
  S.add(door);
  const sign = new Mesh(new PlaneGeometry(2.7, 0.62), new MeshBasicMaterial({ map: tex(540, 124, (c) => { c.fillStyle = '#2b2440'; c.fillRect(0, 0, 540, 124); c.fillStyle = '#ffeecb'; c.font = '800 66px Sora, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SHIBUYA', 270, 66); }) }));
  sign.position.set(0, 3.55, -3.92);
  S.add(sign);
  const clock = new Group();
  clock.position.set(0, 5.6, -3.4);
  S.add(clock);
  const rim = new Mesh(new CylinderGeometry(0.72, 0.72, 0.3, 32), wood);
  rim.rotation.x = Math.PI / 2;
  const dial = new Mesh(new CylinderGeometry(0.6, 0.6, 0.34, 32), new MeshBasicMaterial({ color: '#fff3d8' }));
  dial.rotation.x = Math.PI / 2;
  const hand = (l: number, z: number) => { const o = new Group(); const m = block(clock, [0.07, l, 0.03], [0, l / 2, z], new MeshBasicMaterial({ color: '#241c30' }), false); o.add(m); clock.add(o); return o; };
  const [hour, minute] = [hand(0.32, 0.2), hand(0.48, 0.22)];
  clock.add(rim, dial);
  // Cherry trees on both sides.
  const bark = stuff('#5a3b34');
  for (const s of [-1, 1]) for (const z of [-1.4, 4]) { const b = new Mesh(new CylinderGeometry(0.13, 0.22, 3.2, 10), bark); b.position.set(s * 4.6, 1.6, z); b.rotation.z = s * 0.08; b.castShadow = true; S.add(b); }

  /** An akita: a thick coat, ears that stand up and a tail that curls over the back. */
  const akita = (d: Dog) => {
    const { sit = 0, lie = 0, wag = 0, nod = 0, look = 0, old = 0, snow = 0, glow: l = 1 } = d;
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), d.turn ?? 0);
    const to = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(turn).add(new Vector3(...d.at));
    const low = Math.max(sit, lie);
    const fur = d.bronze ? '#7d6242' : old > 0.5 ? '#e0b98c' : FUR;
    const CREAM = d.bronze ? '#957852' : '#fff0d8';
    const RED = d.bronze ? '#6c5438' : '#e8332f';
    const bounce = d.run === undefined ? 0 : Math.abs(Math.sin(d.run * Math.PI * 2)) * 0.09;
    const back = to(0, mix(0.52, 0.27, low) - lie * 0.05 + bounce, mix(-0.24, -0.13, sit * (1 - lie)));
    const chest = to(0, mix(0.55, mix(0.58, 0.25, lie), low) + bounce, 0.2 - sit * 0.05);
    g.ball(back, [0.2, 0.21, 0.24], fur, l, 0.02, turn);
    g.seg(back, chest, 0.185, fur, l, 0.02);
    g.ball(chest, [0.2, 0.23, 0.21], fur, l, 0.02, turn);
    g.ball(to(0, mix(0.5, mix(0.5, 0.2, lie), low) + bounce, 0.3 - sit * 0.03), [0.13, 0.18, 0.12], CREAM, l, 0, turn);
    for (const x of [-0.1, 0.1]) {
      const a = d.run === undefined ? 0 : Math.sin(d.run * Math.PI * 2 + (x > 0 ? 0.5 : 0)) * 0.24;
      const front = to(x, lie ? 0.07 : 0.06, 0.22 + a + lie * 0.28);
      g.seg(chest, front, 0.062, CREAM, l, 0.018);
      g.ball(front.clone().add(new Vector3(0, 0, 0.04).applyQuaternion(turn)), [0.075, 0.055, 0.1], CREAM, l, 0.018, turn);
      const hind = to(x * 1.35, 0.06, -0.27 - a + low * 0.16);
      g.seg(back, hind, 0.07, fur, l, 0.018);
      g.ball(hind.clone().add(new Vector3(0, 0, 0.04).applyQuaternion(turn)), [0.075, 0.055, 0.1], CREAM, l, 0.018, turn);
    }
    for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.75; const s = Math.sin(wag) * 0.05 * i; g.ball(to(s, mix(0.76, 0.42, low) + bounce + Math.sin(a) * 0.13, -0.46 + Math.cos(a) * 0.13), 0.085 - i * 0.004, i > 3 ? CREAM : fur, l, 0.018); }
    const hy = mix(0.92, mix(0.95, 0.36, lie), low) - nod * 0.12 + bounce;
    const hq = turn.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), look)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), nod));
    const head = to(0, hy, 0.36 + lie * 0.12);
    const on = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(hq).add(head);
    g.ball(head, [0.225, 0.2, 0.2], fur, l, 0.022, hq);
    for (const s of [-1, 1]) {
      g.seg(on(s * 0.12, 0.13, -0.02), on(s * 0.155, 0.29, 0), 0.052, fur, l, 0.018);
      g.ball(on(s * 0.158, 0.3, 0), 0.05, fur, l, 0.018);
      g.ball(on(s * 0.11, -0.07, 0.09), [0.11, 0.1, 0.12], old > 0.5 ? '#ffffff' : CREAM, l, 0, hq);
      if (d.shut) g.seg(on(s * 0.06, 0.035, 0.19), on(s * 0.13, 0.03, 0.175), 0.011, INKY, 1, 0);
      else { g.ball(on(s * 0.088, 0.045, 0.175), [0.034, 0.042, 0.025], INKY, 1, 0, hq); g.ball(on(s * 0.088 + 0.012, 0.062, 0.198), 0.011, '#ffffff', 1.1, 0); }
      g.ball(on(s * 0.085, 0.12, 0.155), [0.03, 0.016, 0.02], CREAM, l, 0, hq);
    }
    g.ball(on(0, -0.05, 0.2), [0.085, 0.07, 0.1], old > 0.5 ? '#ffffff' : CREAM, l, 0.014, hq);
    g.ball(on(0, -0.015, 0.295), [0.036, 0.028, 0.024], INKY, 1, 0, hq);
    g.seg(to(-0.1, hy - 0.2, 0.28 + lie * 0.12), to(0.1, hy - 0.2, 0.28 + lie * 0.12), 0.075, RED, 1, 0.012);
    if (snow > 0) { g.ball(on(0, 0.19, -0.02), [0.13, 0.05 * snow, 0.12], '#ffffff', 1, 0.008, hq); g.ball(back.clone().add(new Vector3(0, 0.19, 0)), [0.16, 0.06 * snow, 0.2], '#ffffff', 1, 0.008, turn); g.ball(chest.clone().add(new Vector3(0, 0.18, -0.12)), [0.13, 0.05 * snow, 0.14], '#ffffff', 1, 0.008, turn); }
    return { head, over: head.clone().add(new Vector3(0, 0.5, 0)), nose: on(0, 0, 0.3) };
  };
  const master = (p: Partial<Pose> & { at: V }) => g.person({ col: '#e4e9f8', glow: 1.05, size: 1.02, hat: '#2a2436', hair: '#8b8796', scarf: '#3f5fb0', face: 'happy', ...p });
  const folk = (t: number, n: number, seed: number, out = 1) => {
    for (let i = 0; i < n; i++) {
      const r = rnd(i + seed);
      const k = (((t * 0.22 + rnd(i * 3 + seed)) % 1) + 1) % 1;
      const x = (i % 2 ? 1 : -1) * (0.75 + r * 2.2) * ramp(k, 0, 0.45);
      const z = mix(-4.4, 7, k);
      g.person({ at: [x, 0, out > 0 ? z : 2.6 - z], turn: out > 0 ? 0 : Math.PI, col: ['#8a93b0', '#a58f9a', '#7f9a98', '#9a90b5', '#b09a86'][i % 5], size: 0.94 + r * 0.16, face: 'cold', hat: i % 3 === 1 ? '#3a3448' : undefined, skirt: i % 3 === 2 ? '#8a6a86' : undefined, ...walk(t * 1.15 + r) });
    }
  };
  const petals = (t: number, kind: 'pink' | 'leaf' | 'snow' | 'gold', n: number) => { for (let i = 0; i < n; i++) { const v = kind === 'snow' ? 1.1 : kind === 'gold' ? -0.5 : 0.7; const y = (((rnd(i + 5) * 6 - t * v * (0.7 + rnd(i))) % 6) + 6) % 6; const p = new Vector3(-4 + rnd(i + 90) * 8 + Math.sin(t * 1.2 + i) * 0.35, y, -3 + rnd(i + 190) * 6); const s = 0.022 + rnd(i + 7) * 0.02; g.ball(p, [s * 1.6, s * (kind === 'snow' || kind === 'gold' ? 1.6 : 0.6), s * 1.4], { pink: '#ffb6cf', leaf: '#ff8a3a', snow: '#ffffff', gold: '#ffd35e' }[kind], kind === 'gold' ? 4 : 1.1, 0); } };
  const crowns = (kind: 'pink' | 'leaf' | 'bare' | 'green') => { if (kind === 'bare') return; const col = { pink: ['#ffb6cf', '#ff9dc0'], leaf: ['#ff9a45', '#f0702c'], green: ['#7cc46a', '#5fae5a'] }[kind]; for (const s of [-1, 1]) for (const z of [-1.4, 4]) for (let i = 0; i < 7; i++) g.ball(new Vector3(s * 4.6 + Math.sin(i * 2.1) * 0.8, 3.6 + rnd(i + z) * 1.1, z + Math.cos(i * 2.1) * 0.7), 0.75 + rnd(i) * 0.25, col[i % 2], 1, 0.02); };
  const cues: Fable['cues'] = [[0, 'hit', 0.6], [2.2, 'whoosh'], [4.4, 'pop'], [5.6, 'whoosh'], [8.6, 'thud', 0.7], [11, 'no', 0.6], [12.4, 'whoosh', 0.7], [14.2, 'whoosh', 0.7], [16, 'whoosh', 0.7], [17.8, 'whoosh', 0.7], [19.6, 'whoosh', 0.7], [24.4, 'warm', 0.8], [27.4, 'warm'], [29.2, 'give'], [31.2, 'rise', 0.7], [35, 'end']];

  return {
    dur: 37.4, lift: 29.2, cues,
    draw(t: number, c: C2) {
      const tags: Tag[] = [];
      let [a, b, k]: [Mood, Mood, number] = [DAY, DAY, 0];
      const look: V = [0, 0, 0];
      let from: V = [-7, 12, 8];
      let hours = 5;
      white.visible = false;
      ground.visible = true;
      g.begin();
      w.lamp.intensity = 0;
      if (t < 2.2) {
        // First the question: a dog alone in the snow, while everybody walks past.
        [a, b] = [SNOW, SNOW];
        white.visible = true;
        folk(t + 3, 12, 11);
        petals(t, 'snow', 170);
        akita({ at: [0, 0, 1.6], sit: 1, look: 0.25 * Math.sin(t * 1.6), nod: 0.05, snow: 1, glow: 1.15 });
          shot(w.cam, t / 2.2, [0.6, 1.1, 6.4], [0.2, 1.0, 5.0], [0, 1.15, 1.6], [0, 1.05, 1.6], 40);
      } else if (t < 5.6) {
        // How it began: every day he fetches his master.
        const u = t - 2.2;
        hours = 5;
        crowns('pink');
        petals(t, 'pink', 80);
        const meet = ramp(u, 0.2, 1.4);
        const m = master({ at: [0, 0, mix(-3.6, 0.15, meet)], ...(meet < 1 ? walk(u * 1.4) : { sink: 0.3 * ramp(u, 1.5, 2), feet: [[-0.1, 0, 0.22], [0.1, 0, -0.2]] as [V, V], lean: 0.45 * ramp(u, 1.5, 2), hands: [[0.02, -0.34, 0.42], [-0.02, -0.4 + 0.05 * Math.sin(u * 14), 0.48]] as [V, V] }), face: 'glad' });
        akita({ at: [0.1, 0, mix(2.9, 0.95, ramp(u, 0, 1.4))], turn: Math.PI + mix(0, -0.7, ramp(u, 1.3, 1.7)), run: u < 1.4 ? u * 2.4 : undefined, wag: t * 26, nod: -0.25, sit: ramp(u, 1.5, 1.8) });
        if (u > 1.5) tags.push({ p: m.over, txt: 'EVERY DAY, 5 PM', col: '#ffffff', big: 0.9 });
        shot(w.cam, u / 3.4, [1.7, 1.2, 6.6], [1.4, 1.05, 4.8], [0, 1.15, 0.4], [0.05, 0.9, 0.4], 40);
      } else if (t < 8.6) {
        // The last morning.
        const u = t - 5.6;
        hours = 8;
        from = [7, 9, 8];
        crowns('green');
        akita({ at: [-0.1, 0, 1.9], turn: Math.PI, sit: 1, wag: t * 14 });
        master({ at: [0.15, 0, mix(0.9, -4.7, ramp(u, 0.7, 3.1))], turn: u < 0.8 ? 0.1 : Math.PI, ...(u > 0.7 ? walk(u * 1.4) : { hands: [[-0.07, -0.56, 0], [0.34, 0.34 + 0.06 * Math.sin(u * 16), 0]] as [V, V] }), face: 'happy' });
        shot(w.cam, u / 3, [-1.1, 1.15, 6.6], [-0.8, 1.2, 6.2], [0, 1.15, 0.6], [0, 1.15, 0.2], 42);
      } else if (t < 12.4) {
        // Five o'clock. Everybody comes out, except him.
        const u = t - 8.6;
        [a, b, k] = [DAY, DUSK, ramp(u, 0.4, 3.4)];
        hours = 5 + u * 0.9;
        crowns('green');
        if (u < 2.6) folk(t, 14, 31);
        akita({ at: [0, 0, 1.7], turn: Math.PI + 0.5, sit: 1, look: u < 2.4 ? Math.sin(u * 4) * 0.6 : 0.3, wag: u < 1.6 ? t * 20 : 0, nod: ramp(u, 2.5, 3.2) * 0.3 });
        shot(w.cam, u / 3.8, [1.7, 1.45, 7.0], [1.0, 1.1, 5.6], [0.2, 1.3, 1], [0.15, 0.95, 1.5], 42);
      } else if (t < 21.8) {
        // The years go by; only the season and his coat change.
        const i = Math.min(4, Math.floor((t - 12.4) / 1.8));
        const u = t - 12.4 - i * 1.8;
        const kind = (['leaf', 'snow', 'pink', 'leaf', 'snow'] as const)[i];
        [a, b, k] = kind === 'snow' ? [SNOW, SNOW, 0] : [DAY, DUSK, i === 3 ? 0.8 : 0.35];
        white.visible = kind === 'snow';
        crowns(kind === 'snow' ? 'bare' : kind);
        petals(t, kind, kind === 'snow' ? 150 : 80);
        if (i < 4 && i !== 1) folk(t, 9, 50 + i * 9);
        const d = akita({ at: [i === 3 ? -0.35 : 0, 0, 1.6], sit: i > 3 ? 0.4 : 1, lie: i > 3 ? 1 : 0, look: 0.35 * Math.sin(u * 2 + i), nod: 0.06 + i * 0.05, old: i > 2 ? 1 : 0, snow: kind === 'snow' ? 1 : 0, glow: 1.08 });
        // Somebody brings him food: people started to look after him.
        if (i === 3) { g.person({ at: [0.68, 0, 1.6], turn: -0.9, child: 0.9, col: '#ff9ec4', skirt: '#d85f8a', face: 'happy', sink: 0.2, lean: 0.4, hands: [[0, -0.36, 0.36], [0, -0.36, 0.36]] }); g.ball(new Vector3(0.15, 0.06, 2.05), [0.15, 0.06, 0.15], '#5a7fd0', 1, 0.015); }
        tags.push({ p: d.over, txt: ['DAY 150', 'DAY 600', 'DAY 1,050', 'DAY 2,700', 'DAY 3,500'][i], col: '#ffd60a', big: 1.35 * (1 + 0.25 * (1 - pop(u, 0, 0.3))) });
        shot(w.cam, u / 1.8, [0.9 - i * 0.4, 1.2, 6.2], [0.7 - i * 0.35, 1.1, 5.4], [0, i > 3 ? 0.75 : 1.1, 1.6], [0, i > 3 ? 0.65 : 1.02, 1.6], 40);
      } else if (t < 29.2) {
        // One last evening. The door lights up, and there he is.
        const u = t - 21.8;
        [a, b, k] = [SNOW, { ...DAWN, bloom: 0.3 }, ramp(t, 26.4, 29.2) * 0.45];
        white.visible = true;
        petals(t, 'snow', 130);
        const up = ramp(u, 4.6, 5.3);
        const young = ramp(u, 5.4, 6.3);
        akita({ at: [0, 0, 1.6], turn: mix(0.5, Math.PI - 0.45, ramp(u, 3.8, 4.7)), sit: mix(0.4, 1, up), lie: 1 - up, shut: u > 1.3 && u < 3.9, nod: up > 0.5 ? -0.12 : 0.3, old: young > 0.5 ? 0 : 1, snow: 1 - up, glow: mix(1, 1.15, young), wag: young * t * 22 });
        if (u > 3.4) {
          const near = ramp(u, 3.4, 6.6);
          master({ at: [0, 0, mix(-4.5, -0.6, near)], ...(near < 1 ? walk(u * 1.1) : {}), glow: 1.7 });
        }
        shot(w.cam, u / 7.4, mixV([0.7, 1.0, 5.4], [1.2, 1.1, 6.4], ramp(u, 2.9, 4.6)), mixV([0.45, 0.8, 4.6], [0.9, 1.05, 5.8], ramp(u, 2.9, 4.6)), mixV([0, 0.7, 1.8], [0, 1.1, 0.8], ramp(u, 2.9, 4.6)), mixV([0, 0.6, 1.8], [0, 1.1, 0.8], ramp(u, 2.9, 4.6)), 40);
      } else if (t < 32.6) {
        // Together again.
        const u = t - 29.2;
        const jump = ramp(u, 0, 0.7);
        [a, b, k] = [SNOW, { ...DAWN, bloom: 0.4 }, 0.5 + 0.5 * ramp(u, 0, 1.5)];
        crowns('pink');
        petals(t, 'gold', 90);
        const m = master({ at: [0, 0, 0], turn: 0.25, sink: 0.36 * jump, lean: 0.3 * jump, feet: [[-0.12, 0, 0.26 * jump], [0.12, 0, -0.28 * jump]], hands: [[-0.02, -0.2, 0.42], [0.02, -0.26 + 0.05 * Math.sin(t * 13), 0.42]], face: 'glad' });
        akita({ at: [mix(0, 0.24, jump), Math.sin(jump * Math.PI) * 0.4, mix(1.6, 0.72, jump)], turn: Math.PI - 0.5, run: jump < 1 ? u * 2.6 : undefined, sit: jump, wag: t * 28, nod: -0.3, look: 0.25 });
        tags.push({ p: m.over, txt: 'GOOD BOY.', col: '#ffffff', big: 1.4 * pop(u, 0.8, 1.2) || 0.01 });
        shot(w.cam, u / 3.4, [1.2, 1.25, 5.4], [0.8, 1.15, 4.4], [0.1, 1.15, 0.2], [0.1, 1.08, 0.2], 40);
      } else {
        // Today: the statue is still there.
        const u = t - 32.6;
        crowns('pink');
        petals(t, 'pink', 70);
        const base = new Vector3(0, 0, 0.4);
        g.seg(base, base.clone().add(new Vector3(0, 0.95, 0)), 0.62, '#9a93a0', 1, 0.02);
        akita({ at: [0, 0.95, 0.4], turn: 0.25, sit: 1, bronze: true });
        for (let i = 0; i < 7; i++) g.ball(new Vector3(-0.75 + i * 0.25, 0.08, 1.15 + (i % 2) * 0.12), 0.1, ['#ff6f9f', '#ffd60a', '#ffffff', '#ff8f6b'][i % 4], 1, 0.012);
        const kids: [V, number, string][] = [[[-1.05, 0, 1.1], 0.8, '#6bc7ff'], [[1.0, 0, 1.2], -0.8, '#8fe08a'], [[1.35, 0, 0.3], -1, '#ffcf5a']];
        for (const [at, turn, col] of kids) g.person({ at, turn, child: col === '#ffcf5a' ? 0 : 0.8, col, face: 'glad', head: [0, -0.15, 0], hands: col === '#6bc7ff' ? [[-0.1, -0.5, 0.05], [0.12, 0.26, 0.4]] : undefined });
        shot(w.cam, u / 4.8, [1.4, 1.2, 8.0], [-0.2, 1.5, 6.6], [0, 1.45, 0.4], [0, 1.5, 0.4], 42);
      }
      if (white.visible && !w.lamp.intensity) { w.lamp.position.set(1.3, 1.7, 3.2); w.lamp.intensity = 7; }
      g.end();
      sign.visible = !(t < 2.2 || (t > 9.8 && t < 12.4) || (t > 22 && t < 25.2) || t > 32.6);
      hour.rotation.z = -(hours / 12) * Math.PI * 2;
      minute.rotation.z = -hours * Math.PI * 2;
      const dark = a === SNOW ? 1 - k : b === DUSK ? k : 0;
      glow.color.set('#ffcf86').multiplyScalar(t > 25 && t < 29.2 ? mix(1.1, 1.45, ramp(t, 25, 26.4)) : mix(0.55, 1.15, dark));
      w.light(a, b, k, look, from);
      c.drawImage(w.render(), 0, 0);
      tagsOver(c, w, tags.filter((x) => (x.big ?? 1) > 0.2), 128);
      frame(c, 0.4);
      say(c, t, 0, 2.15, ['WHO IS HE', 'WAITING FOR?'], 300, 112);
      say(c, t, 9.9, 12.3, ['HE NEVER', 'CAME BACK'], 300, 108);
      say(c, t, 22.4, 25, ['HE WAITED', '9 YEARS'], 300, 112);
      say(c, t, 32.8, 35, ['A TRUE STORY', 'HACHIKO, 1935'], 300, 100);
      say(c, t, 35.1, 38, ['WHO WAITS', 'FOR YOU?'], 300, 112);
      flash(c, 0.8 * (1 - ramp(t, 29.2, 29.65)) * (t >= 29.2 ? 1 : 0));
      for (const x of [2.2, 32.6]) flash(c, 0.5 * (1 - ramp(t, x, x + 0.25)) * (t >= x ? 1 : 0), '255 255 255');
    },
  };
}
