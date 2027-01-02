import { CatmullRomCurve3, Mesh, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { clamp, frame, label, mix, pop, ramp, rnd, shot, tex, World, W, type C2, type Fable } from './fable';
import { air, counter, earth, land, nameAt, nr, onBall, over, patch, SPACE, stars, title, YELLOW } from './globe';

/** Every coast pulled straight and laid round the earth. Lengths: World Factbook, as listed on Wikipedia. */
const R = 3;
const ROUND = 40075;
interface Pull { id: string; name: string; km: number; from: [number, number]; to: [number, number]; col: string; a: number; go: number; full: number; b: number }
const PULLS: Pull[] = [
  { id: 'mc', name: 'MONACO', km: 4.1, from: [7.42, 43.73], to: [8, 43.9], col: '#ff5a5f', a: 2.6, go: 3.2, full: 3.6, b: 5.6 },
  { id: 'gb', name: 'BRITAIN', km: 12429, from: [-1.5, 52.5], to: [115.2, -8.5], col: '#ff4d6d', a: 5.6, go: 6.2, full: 8, b: 9.1 },
  { id: 'us', name: 'USA', km: 19924, from: [-97, 38.5], to: [83, 20], col: '#4cc9f0', a: 9.1, go: 9.7, full: 11.4, b: 12.5 },
  { id: 'ru', name: 'RUSSIA', km: 37653, from: [96, 62], to: [20, 45], col: '#b388ff', a: 12.5, go: 13, full: 15.2, b: 16.3 },
  { id: 'no', name: 'NORWAY', km: 83281, from: [10, 62], to: [60, 40], col: '#ff8c42', a: 16.3, go: 17, full: 20, b: 21 },
  { id: 'ca', name: 'CANADA', km: 202080, from: [-100, 60], to: [-60, 45], col: '#ffd60a', a: 21, go: 21.2, full: 25.24, b: 26.8 },
];
export function rope(): Fable {
  const w = new World();
  const globe = [earth(R), air(R)];
  w.scene.add(...globe);
  stars(w.scene);
  const made = PULLS.map((p) => {
    const [s, e] = [onBall(...p.from), onBall(...p.to)];
    const axis = s.clone().cross(e).normalize();
    const total = (p.km / ROUND) * Math.PI * 2;
    // Every round lies a little next to the one before, like thread on a spool.
    const place = (a: number, r = R * 1.018) => {
      const lap = a / (Math.PI * 2);
return s.clone().applyAxisAngle(axis, a).addScaledVector(axis, (lap - (Math.floor(p.km / ROUND) / 2) * Math.min(1, lap)) * 0.085).normalize().multiplyScalar(r);
    };
    const n = Math.max(8, Math.ceil(total / 0.03));
    const tube = new Mesh(new TubeGeometry(new CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => place((i / n) * total))), n * 2, 0.046, 8), new MeshStandardMaterial({ color: p.col, emissive: p.col, emissiveIntensity: 0.55, roughness: 0.4 }));
    const head = new Mesh(new SphereGeometry(0.075, 20, 16), new MeshStandardMaterial({ color: '#fff', emissive: p.col, emissiveIntensity: 1.6 }));
    const flag = patch(land(p.id), R * 1.006);
    w.scene.add(tube, head, flag);
    return { ...p, axis, total, place, tube, head, flag, n: tube.geometry.index!.count };
  });
  // The moon, only for the last scene; the line to it is not to scale, the share of it is.
  const moon = new Mesh(new SphereGeometry(0.82, 48, 32), new MeshStandardMaterial({ roughness: 1, map: tex(1024, 512, (c) => { c.fillStyle = '#c9ccd4'; c.fillRect(0, 0, 1024, 512); for (let i = 0; i < 240; i++) { const [x, y, r] = [rnd(i) * 1024, rnd(i + 500) * 512, 4 + rnd(i + 900) ** 3 * 46]; c.fillStyle = `rgb(${rnd(i + 3) > 0.5 ? '120 124 140' : '225 228 235'} / 0.28)`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }) }));
  const [E0, M0] = [new Vector3(0, -2.2, 0), new Vector3(0, 7.2, 0)];
  moon.position.copy(M0);
  const small = earth(1.35);
  small.position.copy(E0);
  small.rotation.y = 0.2;
  const line = new Mesh(new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => new Vector3(Math.sin(i * 0.5) * 0.05, mix(E0.y + 1.35, M0.y - 0.82, (i / 40) * (202080 / 384400)), 0))), 120, 0.07, 10), new MeshStandardMaterial({ color: YELLOW, emissive: YELLOW, emissiveIntensity: 0.6 }));
  const lineN = line.geometry.index!.count;
  w.scene.add(moon, small, line);
    const cues: Fable['cues'] = [[0, 'rise', 0.7], ...PULLS.flatMap((p): [number, string, number][] => [[p.a, 'pop', 0.8], [p.go, 'whoosh', 0.9], [p.full, 'thud', 0.8]]), [18.45, 'pop'], [19.9, 'pop'], ...[1, 2, 3, 4, 5].map((i): [number, string, number] => [21.2 + (4.04 * i) / 5.04, 'pop', 0.9]), [21.4, 'rise', 0.7], [25.24, 'give'], [27.1, 'whoosh'], [28.4, 'hit', 0.7], [30, 'end']];
  return {
    dur: 31.5, lift: 25.24, cues, fun: true, capY: 1500,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      const last = t >= 26.8;
      for (const g of globe) g.visible = !last;
      moon.visible = small.visible = line.visible = last;
      const p = made.find((x) => t >= x.a && t < x.b);
      let km = 0;
      for (const m of made) {
        const on = m === p;
        m.tube.visible = m.head.visible = on && t >= m.go && m.km > 100;
        // The race starts in the first picture: three ropes already run.
        if (t < 2.6 && ['gb', 'us', 'ca'].includes(m.id)) {
          const k = Math.min(1, ((0.12 + t * 0.3) * ROUND * 0.6) / m.km);
          m.tube.visible = m.head.visible = true;
          m.tube.geometry.setDrawRange(0, Math.floor((m.n * k) / 48) * 48);
          m.head.position.copy(m.place(m.total * k));
        }
        m.flag.visible = on || (t < 2.6 && m.id !== 'mc');
        m.flag.material.opacity = on ? ramp(t, m.a, m.a + 0.25) : 1;
        if (!on) continue;
        const u = clamp((t - m.go) / (m.full - m.go));
        // Five rounds at one speed, so the count matches the narrator.
        const k = m.id === 'ca' ? u : u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2;
        km = m.km * k;
        m.tube.geometry.setDrawRange(0, Math.floor((m.n * k) / 48) * 48);
        const a = m.total * k;
        m.head.position.copy(m.place(a));
        // The camera hangs above the end of the rope, a bit behind it and a bit to the side.
        const eye = m.place(Math.max(0, a - 0.35 * clamp(a))).normalize().addScaledVector(m.axis, 0.32 * clamp(a) * (m.id === 'ca' || m.id === 'no' ? 1.25 : 1)).normalize();
        const d = m.id === 'mc' ? mix(7, 5.6, clamp((t - m.a) / 3)) : mix(m.id === 'gb' ? 8 : 9.5, 12.4, ramp(t, m.a, m.go + 0.8));
        eye.multiplyScalar(d);
        shot(w.cam, 1, [0, 0, 0], [eye.x, eye.y, eye.z], [0, 0, 0], [0, 0, 0], 38);
      }
      if (t < 2.6) shot(w.cam, t / 2.6, over(-75, 38, 13.5), over(-20, 46, 11), [0, 0, 0], [0, 0, 0], 38);
      if (last) {
        small.rotation.y = t * 0.12;
        line.geometry.setDrawRange(0, Math.floor((lineN * ramp(t, 27.1, 28.4)) / 60) * 60);
        shot(w.cam, (t - 26.8) / 4.7, [3, 1, 23], [0.8, 2.1, 25], [0, 3.7, 0], [0, 3.7, 0], 38);
      }
      const e = w.cam.position;
      w.light(SPACE, SPACE, 0, [0, 0, 0], [e.x + e.z * 0.5, e.y + 5, e.z - e.x * 0.5]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.3);

      title(c, t, 2.6, 'WHOSE COAST IS', 'THE LONGEST?', 290);
      if (p) {
        counter(c, `${nr(p.km > 100 ? km : t > p.go ? 4 : 0)} KM`, p.name, 270, t >= p.full ? YELLOW : '#ffffff', W / 2, 136);
        const laps = Math.floor(km / ROUND);
        if (p.km > ROUND && laps > 0) { const k = pop((km / ROUND) % 1, 0, 0.12); label(c, laps === 1 ? 'ONCE AROUND' : laps === 2 ? 'TWICE AROUND' : `${laps} TIMES AROUND`, W / 2, 1360, 84 * (1.25 - 0.25 * k), YELLOW); }
        if (t > p.full) { const s = { mc: 'A ONE HOUR WALK', gb: 'BRITAIN TO BALI', us: 'HALFWAY AROUND', ru: 'ALMOST ONE LAP' }[p.id]; if (s) label(c, s, W / 2, 1360, 80 * (0.7 + 0.3 * pop(t, p.full, p.full + 0.3)), YELLOW); }
        if (p.id === 'mc') { const q = w.spot(onBall(7.42, 43.73, R * 1.01)); c.strokeStyle = YELLOW; c.lineWidth = 9; c.beginPath(); c.arc(q.x, q.y, 34 + 10 * Math.sin(t * 7), 0, 7); c.stroke(); nameAt(c, q.x, q.y - 90, 'MONACO', 72); }
      }
      if (last) {
        counter(c, '202,080 KM', 'THE COAST OF CANADA', 270, YELLOW, W / 2, 120);
        const mid = w.spot(new Vector3(0, mix(E0.y + 1.35, M0.y - 0.82, 0.5), 0));
        c.strokeStyle = 'rgb(255 255 255 / 0.85)';
        c.lineWidth = 6;
        c.setLineDash([18, 14]);
        c.beginPath();
        c.moveTo(mid.x - 300, mid.y);
        c.lineTo(mid.x + 300, mid.y);
        c.stroke();
        c.setLineDash([]);
        label(c, 'HALFWAY', mid.x + 250, mid.y - 44, 44, '#ffffff');
        if (t > 28.4) label(c, '53% OF THE WAY', W / 2, 1400, 72 * (0.7 + 0.3 * pop(t, 28.4, 28.7)), YELLOW);
        const q = w.spot(M0);
        label(c, 'MOON', q.x + 230, q.y, 54, '#ffffff');
      }
    },
  };
}
