import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, SphereGeometry, type Texture, Vector3 } from 'three';
import { clamp, frame, label, mix, pop, ramp, rnd, shot, tex, World, W, type C2, type Fable, type V } from './fable';
import { confetti, counter, flagUv, flags, land, nr, plate, SPACE, stars, title, YELLOW } from './globe';

/** How much of Pluto can one country cover? Pluto: 4 x pi x 1188.3 km squared = 17.74 million square km (NASA). */
const R = 3;
const PLUTO = 17.744e6;
interface Try { id: string; txt: string; area: number; a: number; hit: number; full: number; b: number }
const TRIES: Try[] = [
  { id: 'us', txt: 'USA', area: 9833517, a: 5.4, hit: 6.2, full: 7.6, b: 9.2 },
  { id: 'ca', txt: 'CANADA', area: 9984670, a: 9.2, hit: 9.9, full: 11.2, b: 12.8 },
  { id: 'ru', txt: 'RUSSIA', area: 17098246, a: 12.8, hit: 13.8, full: 17, b: 40 },
];
const TEXAS = 24.4;
export function pluto(): Fable {
  const w = new World();
  stars(w.scene);
  const wob = (x: number, y: number, s: number) => Math.sin(x * s + 1.3) * Math.cos(y * s * 1.7 + 0.4) + Math.sin((x + y) * s * 2.1) * 0.5;
  // Our own drawing of Pluto: tan ground, dark belt, the pale heart, craters.
  const skin = tex(2048, 1024, (c) => {
    c.fillStyle = '#c9a27c';
    c.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 2600; i++) { const [x, y] = [rnd(i) * 2048, rnd(i + 3000) * 1024]; c.fillStyle = `rgb(${wob(x / 260, y / 260, 2) > 0 ? '236 208 176' : '120 76 52'} / 0.09)`; c.beginPath(); c.arc(x, y, 12 + rnd(i + 5) * 70, 0, 7); c.fill(); }
    for (let i = 0; i < 260; i++) { const x = i * 8; if (x > 900 && x < 1250) continue; c.fillStyle = 'rgb(74 38 28 / 0.35)'; c.beginPath(); c.arc(x, 590 + wob(x / 200, 2, 2) * 46, 36 + rnd(i) * 50, 0, 7); c.fill(); }
    c.fillStyle = '#f7ead8';
    c.beginPath(); c.moveTo(1080, 720); c.bezierCurveTo(820, 560, 850, 330, 1010, 350); c.bezierCurveTo(1060, 356, 1080, 400, 1086, 430); c.bezierCurveTo(1110, 370, 1190, 330, 1260, 390); c.bezierCurveTo(1350, 480, 1230, 610, 1080, 720); c.fill();
    for (let i = 0; i < 320; i++) { const [x, y, r] = [rnd(i + 41) * 2048, rnd(i + 77) * 1024, 3 + rnd(i + 13) ** 3 * 22]; c.strokeStyle = 'rgb(80 50 36 / 0.35)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }
  }) as Texture;
  const ball = new Mesh(new SphereGeometry(R, 128, 96), new MeshStandardMaterial({ map: skin, roughness: 0.95 }));
  ball.receiveShadow = true;
  // The heart looks at the camera at the start.
  ball.rotation.y = -Math.PI / 2 - 0.35;
  w.scene.add(ball);

  /** A country spread out like dough: a cap with a wavy edge, measured so the covered part is right. */
  const cap = (id: string, r: number) => {
    const m = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ map: flags(), color: '#c8c8c8', roughness: 0.5, side: 2 }));
    m.castShadow = m.receiveShadow = true;
    w.scene.add(m);
    const [N, M] = [60, 120];
    const idx: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const [a, b] = [i * (M + 1) + j, (i + 1) * (M + 1) + j]; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    return (share: number, middle: Vector3, up: Vector3, wave = 0.1) => {
      m.visible = share > 0.0005;
      if (!m.visible) return m;
      const edge = Math.acos(1 - 2 * Math.min(0.9999, share));
      const side = up.clone().cross(middle).normalize();
      const top = middle.clone().cross(side).normalize();
      const [p, f, n]: [number[], number[], number[]] = [[], [], []];
      for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
        const a = (j / M) * Math.PI * 2;
        const rim = edge * (1 + wave * (Math.sin(a * 5 + 1) * 0.5 + Math.sin(a * 9 + 2) * 0.3 + Math.sin(a * 14) * 0.2) * Math.min(1, (Math.PI - edge) * 1.1));
        const th = rim * (i / N);
        const lift = i === N ? -0.03 : i === N - 1 ? 0.01 : 0.045;
        const d = middle.clone().multiplyScalar(Math.cos(th)).addScaledVector(side, Math.sin(th) * Math.cos(a)).addScaledVector(top, Math.sin(th) * Math.sin(a));
        n.push(d.x, d.y, d.z);
        p.push(d.x * (r + lift), d.y * (r + lift), d.z * (r + lift));
        const q = Math.sin(th / 2) / Math.sin(Math.max(0.2, edge) / 2);
        f.push(Math.cos(a) * q * 0.5, Math.sin(a) * q * 0.5, 0);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(f, 3));
      flagUv(g, land(id), 1.03, 1.03);
      g.setAttribute('position', new Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new Float32BufferAttribute(n, 3));
      g.setIndex(idx);
      m.geometry.dispose();
      m.geometry = g;
      return m;
    };
  };
  const front = new Vector3(0, 0.12, 1).normalize();
  const rear = front.clone().negate();
  const up = new Vector3(0, 1, 0);
  const tries = TRIES.map((x) => { const fly = plate(land(x.id), { thick: 0.14, rim: '#fff4dc' }); w.scene.add(fly); return { ...x, fly, cap: cap(x.id, R) }; });
  const plug = plate(land('tx'), { thick: 0.12, rim: '#fff4dc' });
  w.scene.add(plug);
  const patchTx = cap('tx', R + 0.05);

  const cues: Fable['cues'] = [[0, 'rise', 0.7], [2.6, 'pop'], ...TRIES.flatMap((x): [number, string, number][] => [[x.a + 0.1, 'whoosh', 0.8], [x.hit, 'thud', 1.1]]), [8, 'no', 0.6], [11.6, 'no', 0.6], [17, 'pop'], [18.8, 'whoosh', 0.6], [20.4, 'hit', 0.6], [23.2, 'whoosh'], [TEXAS, 'thud', 1.2], [TEXAS + 0.3, 'give'], [28.8, 'end']];
  return {
    dur: 30.5, lift: TEXAS + 0.3, cues, fun: true, capY: 1500,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      // The camera walks round to the back to find the hole.
      const turn = ramp(t, 17.6, 20.2) * Math.PI;
      const drift = Math.sin(t * 0.35) * 0.12;
      const d = t < 2.6 ? mix(15, 12.4, t / 2.6) : t < 5.4 ? mix(12.4, 13.4, (t - 2.6) / 2.8) : t < 20.2 ? 13.2 : mix(13.2, 11.6, ramp(t, 20.2, 24));
      const hit = [...TRIES.map((x) => x.hit), TEXAS].some((x) => t > x && t < x + 0.25);
      const eye: V = [Math.sin(turn + drift) * d, 1.5 - turn * 0.75, Math.cos(turn + drift) * d];
      shot(w.cam, 1, eye, eye, [0, 0, 0], [0, -0.15, 0], 38, hit ? 0.1 : 0, t);
      let share = 0;
      let now: (typeof tries)[0] | undefined;
      for (const [i, x] of tries.entries()) {
        const on = t >= x.a && t < x.b;
        const u = clamp((t - x.a) / (x.hit - x.a));
        x.fly.visible = on && t < x.hit + 0.12;
        const from = new Vector3(2.6, 3.6, 7.4);
        x.fly.position.copy(from.lerp(front.clone().multiplyScalar(R + 0.1), u * u));
        x.fly.scale.setScalar(mix(1.7, 2.6, u));
        x.fly.rotation.set((1 - u) * 0.5 - 0.12, Math.sin((1 - u) * 5) * 0.5, (1 - u) * 0.4);
        // The three candidates wait in front of Pluto in the first picture.
        if (t < 3.1) {
          x.fly.visible = true;
          x.fly.position.set((i - 1) * 1.1, -1.25 - 5 * ramp(t, 2.5, 3.1) + Math.sin(t * 3 + i) * 0.05, 4.4);
          x.fly.scale.setScalar(0.62);
          x.fly.rotation.set(-0.1, Math.sin(t * 2 + i) * 0.15, 0);
        }
        const k = clamp((t - x.hit) / (x.full - x.hit));
        const s = on ? (x.area / PLUTO) * (1 - (1 - k) ** 2.4) : 0;
        x.cap(s, front, up, x.id === 'ru' ? 0.05 : 0.1);
        if (on) { now = x; share = s; }
      }
      const u = clamp((t - 23.2) / (TEXAS - 23.2));
      plug.visible = t >= 20.6 && t < TEXAS + 0.1;
      const wait = new Vector3(1.1, 1.5 + Math.sin(t * 2) * 0.08, -5.6);
      plug.position.copy(t < 23.2 ? wait.clone().add(new Vector3(6 * (1 - pop(t, 20.6, 21.3)), 0, 0)) : wait.lerp(rear.clone().multiplyScalar(R + 0.12), u * u));
      plug.scale.setScalar(1.35);
      plug.rotation.set(0.1, Math.PI + Math.sin(t * 1.4) * 0.2 * (1 - u), 0);
      patchTx(t > TEXAS ? 0.05 * pop(t, TEXAS, TEXAS + 0.35) : 0, rear, up, 0.02);
      const e = w.cam.position;
      w.light(SPACE, SPACE, 0, [0, 0, 0], [e.x + e.z * 0.45, 5.5, e.z - e.x * 0.45]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.3);

      title(c, t, 2.6, 'CAN ONE COUNTRY', 'COVER PLUTO?', 290);
      if (t >= 2.6 && t < 5.4) counter(c, '17.7 MILLION KM²', 'THE WHOLE SURFACE OF PLUTO', 290, '#ffffff', W / 2, 92);
      if (now) {
        const pct = t > TEXAS ? 100 : share * 100;
        counter(c, `${Math.round(pct)}%`, t > TEXAS ? 'COVERED!' : `${now.txt}: ${nr(now.area)} KM²`, 270, t > TEXAS ? YELLOW : '#ffffff', W / 2, 170);
      }
      if (t > 20.5 && t < 23.3) label(c, 'ONE HOLE LEFT', W / 2, 1370, 82 * (0.7 + 0.3 * pop(t, 20.5, 20.8)), '#ff6b6b');
      if (t > TEXAS + 0.2) label(c, 'THANKS, TEXAS', W / 2, 1370, 92 * (0.7 + 0.3 * pop(t, TEXAS + 0.2, TEXAS + 0.5)), YELLOW);
      confetti(c, t, TEXAS + 0.2, rnd);
    },
  };
}
