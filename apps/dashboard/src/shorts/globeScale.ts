import { CylinderGeometry, CircleGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, Vector3 } from 'three';
import { block, clamp, flash, frame, label, pop, rnd, shot, stuff, tex, World, W, type C2, type Fable, type V } from './fable';
import { confetti, counter, countries, DAY, nameAt, nr, plate, title, YELLOW } from './globe';

export interface Place { ground: string; light: string; shade: string; hills: string[] }
const DESERT: Place = { ground: '#e8c48f', light: '255 240 210', shade: '150 100 50', hills: ['#c98f5c', '#b97c50', '#d8a26c'] };
export const ISLE: Place = { ground: '#1f8fc4', light: '190 240 255', shade: '8 60 120', hills: ['#2f9e63', '#237d4f', '#46b574'] };
export const ALPS: Place = { ground: '#6fb650', light: '220 250 160', shade: '40 100 40', hills: ['#e9f1f8', '#b9cadb', '#d3e0ec'] };
/** The place with the golden scale; every film of the series uses the same scale, the land round it can differ. */
export function stage(w: World, at: Place = DESERT) {
  const floor = new Mesh(new CircleGeometry(90, 64), new MeshStandardMaterial({ roughness: 0.5, metalness: 0.05, map: tex(512, 512, (c) => { c.fillStyle = at.ground; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgb(${rnd(i) > 0.5 ? at.light : at.shade} / ${rnd(i + 7) * 0.1})`; c.fillRect(rnd(i + 1000) * 512, rnd(i + 2000) * 512, 4, 2); } }, 26, 26) }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  w.scene.add(floor);
  // Far hills, so the sky has an edge.
  for (let i = 0; i < 16; i++) { const h = new Mesh(new CylinderGeometry(0, 7 + rnd(i) * 9, 5 + rnd(i + 4) * 8, 5), stuff(at.hills[i % 3], 1)); h.position.set(-62 + i * 8.4, 1.5, -46 - rnd(i + 9) * 16); h.rotation.y = i; w.scene.add(h); }

  const gold = new MeshStandardMaterial({ color: '#e9b03c', roughness: 0.26, metalness: 0.75 });
  const dark = new MeshStandardMaterial({ color: '#7a4a1e', roughness: 0.5, metalness: 0.2 });
  const H0 = 7.6, ARM = 3.25, DROP = 4.5, R = 2.15;
  block(w.scene, [3.4, 0.5, 2.4], [0, 0.25, -0.6], dark);
  const post = new Mesh(new CylinderGeometry(0.2, 0.42, H0, 24), gold);
  post.position.set(0, H0 / 2, -0.6);
  post.castShadow = true;
  w.scene.add(post);
  const beam = new Group();
  beam.position.set(0, H0, -0.6);
  const bar = new Mesh(new CylinderGeometry(0.15, 0.15, ARM * 2, 20), gold);
  bar.rotation.z = Math.PI / 2;
  bar.castShadow = true;
  const knob = new Mesh(new TorusGeometry(0.42, 0.13, 16, 32), gold);
  beam.add(bar, knob);
  w.scene.add(beam);
  const chain = new MeshStandardMaterial({ color: '#c98f2a', roughness: 0.35, metalness: 0.7 });
  const pan = () => {
    const g = new Group();
    const dish = new Mesh(new CylinderGeometry(R, R * 0.82, 0.24, 56), gold);
    dish.castShadow = dish.receiveShadow = true;
    const lip = new Mesh(new TorusGeometry(R, 0.1, 12, 64), gold);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.12;
    g.add(dish, lip);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2 + Math.PI;
      const foot = new Vector3(Math.cos(a) * R, 0.1, Math.sin(a) * R);
      const top = new Vector3(0, DROP, 0);
      const c = new Mesh(new CylinderGeometry(0.035, 0.035, foot.distanceTo(top), 8), chain);
      c.position.copy(foot).lerp(top, 0.5);
      c.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), top.clone().sub(foot).normalize());
      g.add(c);
    }
    w.scene.add(g);
    return g;
  };
  const [left, right] = [pan(), pan()];
  /** Tilts the scale; above zero the left side is down. */
  const lean = (tilt: number, t: number) => {
    beam.rotation.z = tilt;
    for (const [g, s] of [[left, -1], [right, 1]] as const) { g.position.set(s * ARM * Math.cos(tilt), H0 + s * ARM * Math.sin(tilt) - DROP, -0.6); g.rotation.z = -Math.sin(t * 2.1 + s) * 0.012; }
  };
  return { lean, left, right, R };
}

/** India against everybody else, on one big scale. People: World Bank 2024. The 157th country tips it. */
export function scale(): Fable {
  const w = new World();
  const all = countries().sort((a, b) => a.pop - b.pop);
  const india = all.find((l) => l.id === 'in')!;
  let sum = 0;
  const pile: { l: (typeof all)[0]; sum: number }[] = [];
  for (const l of all) { sum += l.pop; pile.push({ l, sum }); if (sum > india.pop) break; }
  const N = pile.length;
  // When every country falls; the last one waits.
  const at = (i: number) => i === 0 ? 2.75 : i < 50 ? 5 + ((i - 1) / 49) * 2.7 : i < 100 ? 8.3 + ((i - 50) / 50) * 2.9 : i < 141 ? 12 + ((i - 100) / 41) * 1.7 : i < N - 1 ? 13.8 + ((i - 141) / (N - 143)) * 3.6 : 22;
  const TIP = at(N - 1) + 0.55;

  const { lean, left, right, R } = stage(w);
  const big = plate(india, { thick: 0.17, rim: '#fff4dc' });
  big.scale.setScalar(2.75);
  left.add(big);
  const heap = pile.map(({ l }, i) => {
    const m = plate(l, { thick: 0.16, rim: i % 2 ? '#fff4dc' : '#f0dcb4' });
    // Bigger people, bigger plate, but the small ones stay visible.
    const s = 0.28 + 0.85 * (l.pop / 38e6) ** 0.42;
    m.scale.setScalar(s);
    // A heap: rings that get smaller towards the top.
    const u = i / N;
    const a = i * 2.39996;
    const r = Math.sqrt(rnd(i + 21)) * (R - 0.35) * (1 - u * 0.55);
    const rest = new Vector3(Math.cos(a) * r, 0.24 + u * 2.7 + (1 - r / R) * u * 0.9 + s * 0.1, Math.sin(a) * r);
    if (i === 0) { rest.set(0, 0.42, 0.7); m.scale.setScalar(0.75); }
    m.userData.rest = rest;
    m.userData.turn = [-Math.PI / 2 + 0.55 + (rnd(i + 5) - 0.5) * 0.7, (rnd(i + 6) - 0.5) * 0.8, (rnd(i + 7) - 0.5) * 1.6];
    right.add(m);
    return m;
  });

  const beats = Array.from({ length: 11 }, (_, i): [number, string, number] => [at(2 + i * 4) + 0.4, 'pop', 0.4]);
  const cues: Fable['cues'] = [[0.25, 'thud', 1.2], [2.6, 'whoosh', 0.6], [at(0) + 0.42, 'pop', 0.7], ...beats, ...Array.from({ length: 12 }, (_, i): [number, string, number] => [at(52 + i * 4) + 0.4, 'pop', 0.45]), ...Array.from({ length: 9 }, (_, i): [number, string, number] => [at(102 + i * 4) + 0.4, 'pop', 0.5]), ...Array.from({ length: 15 }, (_, i): [number, string, number] => [at(141 + i) + 0.42, 'thud', 0.35]), [17.6, 'hit', 0.6], [19.6, 'rise', 0.8], [at(N - 1) - 0.4, 'whoosh'], [TIP, 'thud', 1.3], [TIP + 0.35, 'give'], [28.4, 'end']];
  return {
    dur: 30.5, lift: TIP + 0.3, cues, fun: true, capY: 1540,
    draw(t: number, c: C2) {
      const count = pile.filter((_, i) => t >= at(i) + 0.42).length;
      const total = count ? pile[count - 1].sum : 0;
      const share = total / india.pop;
      // India keeps the scale down until the very last country.
      let tilt = t < 0.28 ? 0 : 0.3 * pop(t, 0.28, 0.9) * (1 - clamp(share) ** 5 * 0.985);
      if (t > TIP) { const u = t - TIP; tilt = 0.004 - 0.33 * (1 - Math.exp(-3.4 * u) * Math.cos(7.5 * u)); }
      else if (t > 18) tilt += Math.sin(t * 9) * 0.0035;
      lean(tilt, t);
      const drop = clamp(t / 0.28);
      w.cast.begin();
      w.cast.end();
      big.position.set(0, 1.95 + (1 - drop * drop) * 2.4, 0.15);
      big.rotation.set(-0.16, 0.1 + Math.sin(t * 0.8) * 0.04, 0);
      heap.forEach((m, i) => {
        const u = (t - at(i)) / 0.42;
        m.visible = u > 0;
        if (!m.visible) return;
        const k = clamp(u);
        const [rx, ry, rz] = m.userData.turn as V;
        const land_ = u > 1 ? Math.exp(-(u - 1) * 3) * Math.abs(Math.sin((u - 1) * 5)) * 0.16 : 0;
        m.position.copy(m.userData.rest as Vector3);
        m.position.y += (1 - k * k) * 8 + land_;
        m.rotation.set(rx + (1 - k) * 5 * (rnd(i) - 0.5), ry + (1 - k) * 4, rz);
      });

      const rp = right.position;
      const lp = left.position;
      if (t < 2.6) shot(w.cam, t / 2.6, [-0.4, 5.8, 13.2], [-1.4, 5.3, 11], [-1.9, 4.6, 0], [-2.5, 4.5, 0], 42, t > 0.28 && t < 0.6 ? 0.09 : 0, t);
      else if (t < 5) shot(w.cam, (t - 2.6) / 2.4, [5.6, 9.3, 8.4], [5, 8.2, 5.6], [rp.x, rp.y + 0.9, -0.3], [rp.x, rp.y + 0.7, 0], 36);
      else if (t < 11.8) shot(w.cam, (t - 5) / 6.8, [0.6, 7.6, 23.5], [0.2, 7, 21], [0, 4.1, 0], [0, 4, 0], 41);
      else if (t < 17.4) shot(w.cam, (t - 11.8) / 5.6, [6.6, 9.4, 10.6], [5.8, 8, 9.4], [rp.x, rp.y + 1.5, -0.6], [rp.x, rp.y + 2, -0.6], 40);
      else if (t < 21.6) shot(w.cam, (t - 17.4) / 4.2, [0, 6.6, 22.5], [0, 6.3, 20.2], [0, 4.1, 0], [0, 4, 0], 41);
      else if (t < TIP) shot(w.cam, (t - 21.6) / (TIP - 21.6), [6.2, 10.6, 11.6], [6, 10, 11], [rp.x, rp.y + 3.4, -0.6], [rp.x, rp.y + 2.6, -0.6], 44);
      else if (t > 27.4) { const a = 0.75 - (t - 27.4) * 0.22; shot(w.cam, 1, [0, 0, 0], [rp.x + Math.sin(a) * 10.4, rp.y + 5.4, Math.cos(a) * 10.4], [0, 0, 0], [rp.x, rp.y + 1.7, -0.6], 42); }
      else shot(w.cam, (t - TIP) / 5, [0.8, 6.4, 22.5], [0, 6.6, 20.6], [0, 4.1, 0], [0, 4.1, 0], 41, t < TIP + 0.35 ? 0.14 : 0, t);
      w.light(DAY, DAY, 0, [0, 4, 0], [7, 15, 10]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      const name = (p: Vector3, s: string, px: number, col?: string) => { const q = w.spot(p); if (q.seen) nameAt(c, q.x, q.y, s, px, col); };
      title(c, t, 2.6, 'INDIA VS', 'THE WORLD', 290);
      if (t < 2.6) name(new Vector3(lp.x, lp.y - 0.7, 1), '1.45 BILLION', 84, YELLOW);
      if (t >= 2.6 && t < 5) { counter(c, count ? '1' : '0', count ? 'COUNTRY' : 'COUNTRIES', 270); if (t > at(0) + 0.42) name(new Vector3(rp.x, rp.y + 1.5, -0.6), 'VATICAN: 882', 70, YELLOW); }
      if (t >= 5) {
        const close = t > 27.4;
        const done = t > TIP;
        const bump = done ? 1 + 0.25 * (1 - pop(t, TIP, TIP + 0.5)) : 1;
        counter(c, String(count), count === 1 ? 'COUNTRY' : 'COUNTRIES', 260, done ? YELLOW : '#ffffff', W / 2, 150 * bump);
        if (!close) { name(new Vector3(lp.x, lp.y - 0.75, 1), 'INDIA', 56); name(new Vector3(lp.x, lp.y - 1.25, 1), nr(india.pop), 40, '#ffe9a8'); }
        if (t < 11.8 || (t >= 17.4 && t < 21.6) || (done && !close)) { name(new Vector3(rp.x, rp.y - 0.75, 1), 'EVERYONE ELSE', 44); name(new Vector3(rp.x, rp.y - 1.25, 1), nr(total), 40, done ? '#8dffb0' : '#ffe9a8'); }
      }
      // The names of the big ones while they fall.
      for (let i = 141; i < N; i++) { const u = t - at(i); if (u > 0.05 && u < (i === N - 1 ? 1.6 : 0.62)) name(heap[i].getWorldPosition(new Vector3()).add(new Vector3(0, 0.55, 0.3)), pile[i].l.name.toUpperCase(), i === N - 1 ? 96 : 58, i === N - 1 ? YELLOW : '#ffffff'); }
      if (t > 18.6 && t < 21.4) label(c, `${nr(india.pop - total)} SHORT`, W / 2, 505, 66 * (0.7 + 0.3 * pop(t, 18.6, 18.9)), '#ff6b6b');
      confetti(c, t, TIP + 0.3, rnd);
      flash(c, 0.5 - (t - TIP) * 3 > 0 && t > TIP ? 0.5 - (t - TIP) * 3 : 0);
    },
  };
}
