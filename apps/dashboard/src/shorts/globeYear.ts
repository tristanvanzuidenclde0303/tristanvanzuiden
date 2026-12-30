import { Color, Mesh, MeshStandardMaterial } from 'three';
import { clamp, frame, label, mix, pop, ramp, rnd, shot, World, W, type C2, type Fable } from './fable';
import { air, counter, countries, earth, land, nameAt, onBall, over, patch, SPACE, stars, title, YELLOW } from './globe';

/** The new year travels round the earth in 26 hours; every country lights up at its own first midnight. */
const R = 3;
/** Hours ahead of London on the first of January, for the first part of the country on this map. */
const ZONES: [number, string][] = [
  [14, 'ki'], [13, 'nz ws to'], [12, 'fj mh nr tv ru'], [11, 'au sb vu fm pg'], [9, 'jp kr kp pw tl id'], [8, 'cn ph sg my bn mn'], [7, 'vn th la kh'], [6.5, 'mm'],
  [6, 'bd bt kg'], [5.75, 'np'], [5.5, 'in lk'], [5, 'pk mv uz tj tm kz'], [4.5, 'af'], [4, 'ae om am az ge mu sc'], [3.5, 'ir'], [3, 'tr sa iq kw qa bh ye jo sy by ke et er dj so tz ug mg km'],
  [2, 'fi ee lv lt ua ro bg gr cy md eg ly sd ss il ps lb za zm zw bw mw mz na ls sz rw bi cd'],
  [1, 'fr de nl be lu ch at it es pl cz sk hu si hr ba rs me al mk dk no se mt mc sm va ad li xk dz tn ma ng ne td cm ga gq cg cf ao bj'], [0, 'gb ie pt is gh ci sn ml gm gw gn sl lr bf tg mr st'],
  [-1, 'cv'], [-2, 'br'], [-3, 'ar uy py sr cl'], [-3.5, 'ca'], [-4, 've bo gy do tt bb lc vc gd dm ag kn'], [-5, 'us co pe ec pa jm ht cu bs mx'], [-6, 'gt sv hn ni cr bz'],
];
const FRANCE: [string, number, number][] = [['WALLIS', -176.2, -13.3], ['NEW CALEDONIA', 165.6, -21.3], ['KERGUELEN', 69.3, -49.3], ['REUNION', 55.5, -21.1], ['MAYOTTE', 45.2, -12.8], ['PARIS', 2.35, 48.85], ['GUIANA', -53.1, 4], ['MARTINIQUE', -61, 14.6], ['CLIPPERTON', -109.2, 10.3], ['GAMBIER', -135, -23.1], ['MARQUESAS', -139.6, -9.4], ['TAHITI', -149.5, -17.6]];
/** Film time, hours since the first midnight, and where the camera looks. */
const KEYS: [number, number, number, number, number][] = [[0, 0, -8, 34, 12.6], [2.6, 0, -112, 14, 12], [3.3, 0, -157, 2, 9], [5.3, 0, -157, 2, 8.2], [6.4, 1, -188, -36, 8.6], [8, 1, -188, -36, 8.2], [8.9, 3, -211, -30, 8.4], [10, 3.1, -211, -30, 8.4], [10.8, 5, -222, 33, 8.4], [12, 5.2, -222, 34, 8.2], [13.2, 8.24, -278, 24, 8], [14.4, 8.26, -278, 24, 7.6], [14.8, 8.5, -278, 23, 7.8], [16.4, 8.6, -280, 23, 8], [17.6, 14, -358, 46, 9], [19.4, 14.2, -360, 48, 9], [20.4, 19, -434, 40, 9], [22.4, 19.2, -436, 40, 9], [24, 26, -536, 4, 8.6], [26.7, 26, -536, 1, 7.2], [27.2, 26, -536, 2, 11.6], [29.6, 26, -722, 24, 11.6], [32, 26, -869, 4, 11.6], [40, 26, -905, 8, 12.4]];
export function year(): Fable {
  const w = new World();
  const ball = earth(R);
  const ground = (ball.children[0] as Mesh).material as MeshStandardMaterial;
  ground.color.set('#a9b8ea');
  ground.emissive.set('#5f7fe0');
  ground.emissiveMap = ground.map;
  ground.emissiveIntensity = 0.9;
  w.scene.add(ball, air(R));
  stars(w.scene);
  const zone = new Map(ZONES.flatMap(([z, ids]) => ids.split(' ').map((id): [string, number] => [id, z])));
  const all = countries();
  const lost = all.filter((l) => !zone.has(l.id));
  if (lost.length) throw new Error(`Geen tijdzone voor ${lost.map((l) => l.id).join(' ')}`);
  const lit = all.map((l) => {
    const m = patch(l, R * 1.006);
    const mat = m.material as MeshStandardMaterial;
    mat.emissive = new Color('#ffffff');
    mat.emissiveMap = mat.map;
    w.scene.add(m);
    return { l, m, h: 14 - zone.get(l.id)! };
  });
  const key = (t: number) => { let i = 1; while (i < KEYS.length - 1 && t > KEYS[i][0]) i++; const [a, b] = [KEYS[i - 1], KEYS[i]]; const u = clamp((t - a[0]) / (b[0] - a[0])); const k = u * u * (3 - 2 * u); return a.map((x, j) => mix(x, b[j], j === 0 ? u : k)); };
  /** The moment in the film at which it is `h` hours after the first midnight. */
  const when = (h: number) => { if (h === 0) return 3; for (let t = 5.3; t < 26; t += 0.02) if (key(t)[1] >= h - 1e-6) return t; return 25; };
  const at = new Map([...new Set(lit.map((x) => x.h))].map((h) => [h, when(h)]));
  const FR = FRANCE.map((_, i) => 27.4 + i * 0.4);
  const spots: [number, number, number, number][] = [[-157, 1.9, 3, 5], [174.8, -36.8, at.get(1)!, 4], [151.2, -33.9, at.get(3)!, 4], [139.7, 35.7, at.get(5)!, 4], [85.3, 27.7, at.get(8.25)!, 3], [77.2, 28.6, at.get(8.5)!, 5], [0, 51.5, at.get(14)!, 5], [-74, 40.7, at.get(19)!, 6], ...FRANCE.map(([, a, b], i): [number, number, number, number] => [a, b, FR[i], 2])];
  const cues: Fable['cues'] = [[0, 'rise', 0.8], ...spots.slice(0, 8).flatMap(([, , t]): [number, string, number][] => [[t - 0.35, 'whoosh', 0.5], [t, 'thud', 0.7], [t + 0.25, 'pop', 0.7]]), [22.6, 'whoosh', 0.8], [24.4, 'no', 0.6], [26.6, 'whoosh'], ...FR.map((t): [number, string, number] => [t, 'pop', 0.9]), [FR[11] + 0.2, 'give'], [34, 'end']];
  return {
    dur: 35, lift: FR[11] + 0.2, cues, fun: true, capY: 1500,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      const [, h, lon, lat, d] = key(t);
      const fr = t > 26.8;
      shot(w.cam, 1, [0, 0, 0], over(lon, lat, d), [0, 0, 0], [0, 0, 0], 40);
      for (const x of lit) {
        // At the start the whole earth is lit for a moment, so the first picture is full of flags.
        const on = t < 2.7 ? 1 - ramp(t, 2.1, 2.6) : fr ? (x.l.id === 'fr' ? 1 : 1 - ramp(t, 26.8, 27.3)) : ramp(t, at.get(x.h)!, at.get(x.h)! + 0.25);
        x.m.visible = on > 0.01;
        x.m.material.opacity = on;
        x.m.material.emissiveIntensity = 0.32 + (t < 2.7 || fr ? 0 : 0.7 * Math.exp(-Math.max(0, t - at.get(x.h)!) * 3));
      }
      const e = w.cam.position;
      w.light(SPACE, SPACE, 0, [0, 0, 0], [e.x + e.z * 0.4, e.y + 4, e.z - e.x * 0.4]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.3);

      // Fireworks above the places where it is midnight now.
      c.save();
      c.globalCompositeOperation = 'lighter';
      const burst = (a: number, b: number, from: number, n: number, seed: number, big = 1) => {
        for (let j = 0; j < n; j++) {
          const u = (t - from - j * 0.24) / 1.05;
          if (u < 0 || u > 1) continue;
          const q = w.spot(onBall(a + (rnd(seed + j) - 0.5) * 16, b + (rnd(seed + j + 50) - 0.5) * 14 + 5, R * 1.12));
          if (!q.seen || onBall(a, b).dot(w.cam.position) < 3.2) continue;
          const hue = ['255 214 10', '255 90 95', '76 201 240', '61 220 151', '255 140 66'][(seed + j) % 5];
          const size = (130 + rnd(seed + j + 90) * 90) * big * (1 - (1 - u) ** 3);
          for (let i = 0; i < 26; i++) {
            const g = (i / 26) * Math.PI * 2 + j;
            const r = size * (i % 2 ? 1 : 0.62);
            const [x, y] = [q.x + Math.cos(g) * r, q.y + Math.sin(g) * r + 60 * u * u];
            c.strokeStyle = `rgb(${hue} / ${(1 - u) * 0.95})`;
            c.lineWidth = 11 * (1 - u) + 2;
            c.beginPath();
            c.moveTo(q.x + Math.cos(g) * r * 0.72, q.y + Math.sin(g) * r * 0.72 + 50 * u * u);
            c.lineTo(x, y);
            c.stroke();
          }
        }
      };
      if (t < 2) { burst(-4, 47, 0, 4, 3, 1.4); burst(-30, 20, 0.15, 5, 11, 1.4); burst(-80, 38, 0.8, 4, 21, 1.3); }
      spots.forEach(([a, b, from, n], i) => burst(a, b, from, n, i * 7 + 1, i > 7 ? 0.8 : 1.1));
      c.restore();

      title(c, t, 2.5, 'WHO GETS NEW YEAR', '12 TIMES?', 290);
      if (t >= 2.6 && !fr) { const m = Math.round(h * 60); counter(c, `+${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, 'HOURS AFTER THE FIRST', 270, t > 24 ? YELLOW : '#ffffff', W / 2, 138); }
      const tag = (from: number, to: number, a: number, b: number, s: string, px = 84, col = '#ffffff', dy = 150) => { if (t < from || t > to) return; const q = w.spot(onBall(a, b, R)); if (q.seen) nameAt(c, q.x, q.y - dy, s, px * (0.6 + 0.4 * pop(t, from, from + 0.25)), col, 520); };
      tag(2.9, 5.95, -157, 1.9, 'KIRIBATI', 104, YELLOW);
      tag(6.2, 8.05, 172, -34, 'NEW ZEALAND');
      tag(8.8, 10.05, 150, -30, 'SYDNEY');
      tag(10.75, 12.05, 139, 37, 'TOKYO');
      tag(13.1, 16.4, 84, 29, 'NEPAL', 84, YELLOW);
      tag(14.75, 16.4, 78, 20, 'INDIA', 96, '#ffffff', -40);
      if (t > 14.8 && t < 16.4) label(c, '15 MINUTES LATER', W / 2, 1360, 72, YELLOW);
      tag(17.5, 19.45, 0, 52, 'LONDON');
      tag(20.3, 22.45, -76, 41, 'NEW YORK');
      tag(24, 26.8, -176.5, 0.2, 'BAKER ISLAND', 92, YELLOW);
      if (t > 23.9 && t < 26.8) { const q = w.spot(onBall(-176.5, 0.2, R)); for (const [k, col] of [[1.35, 'rgb(140 220 255 / 0.55)'], [1, '#f3dfae'], [0.62, '#8fb06a']] as [number, string][]) { c.fillStyle = col; c.beginPath(); c.ellipse(q.x, q.y + 20, (92 + (k > 1 ? 7 * Math.sin(t * 3) : 0)) * k, 50 * k, -0.15, 0, 7); c.fill(); } label(c, 'PEOPLE: 0', W / 2, 1360, 92 * (0.7 + 0.3 * pop(t, 24.4, 24.7)), '#ff6b6b'); }
      if (fr) {
        const n = FR.filter((x) => t >= x).length;
        counter(c, `${n}×`, 'NEW YEAR IN FRANCE', 270, n === 12 ? YELLOW : '#ffffff', W / 2, 165);
        // One little flag for every time, so the end can be counted.
        const tri = (x: number, y: number, k: number) => {
          for (const [j, col] of ['#2456d6', '#ffffff', '#ef4135'].entries()) { c.fillStyle = col; c.fillRect(x - k * 1.5 + j * k, y - k, k + 0.5, k * 2); }
          c.strokeStyle = '#ffffff';
          c.lineWidth = 5;
          c.strokeRect(x - k * 1.5, y - k, k * 3, k * 2);
        };
        for (let i = 0; i < n; i++) tri(W / 2 + (i - 5.5) * 78, 530, 20 * (0.5 + 0.5 * pop(t, FR[i], FR[i] + 0.25)));
        FRANCE.forEach(([s, a, b], i) => {
          if (t < FR[i]) return;
          const v = onBall(a, b);
          const q = w.spot(v.clone().multiplyScalar(R * 1.01));
          if (v.dot(w.cam.position) < 3.1) return;
          const k = 30 * (0.4 + 0.6 * pop(t, FR[i], FR[i] + 0.25));
          tri(q.x, q.y, k);
          if (t < FR[i] + 0.75) nameAt(c, q.x, q.y - 76, s, 58, YELLOW, 620);
        });
      }
    },
  };
}
