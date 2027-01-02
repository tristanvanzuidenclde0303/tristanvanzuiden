import { CylinderGeometry, ExtrudeGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, Shape, Vector2 } from 'three';
import { clamp, frame, label, pop, rnd, shot, stuff, tex, World, W, type C2, type Fable, type V } from './fable';
import { box, confetti, countries, counter, DAY, land, nameAt, plate, title, YELLOW } from './globe';

/** `at` is when it touches the ground; `end` when it is cleared away; `wait` is how long it hangs over the hole first. */
interface Drop { id: string; at: number; end: number; fits: boolean; wait?: number; why?: string }
interface Hole {
  id: string; fit: 'fit' | 'fitIn'; k: number; head: [string, string]; small: string;
  ground: string; light: string; shade: string; side: string; deep: [string, string, string]; trees?: boolean;
  solo: Drop[]; start: number; stop: number; lid: number; dur: number; cues: Fable['cues']; views: [number, number, V, V][];
}
/** A hole in the ground in the shape and the true size of a country. Which others fall through? Worked out outline by outline. */
function hole(o: Hole): Fable {
  const K = o.k;
  const w = new World();
  const tx = land(o.id);
  const b0 = box(tx);
  const edge = tx.shape[0].map(([x, y]) => new Vector2((x - b0.x) * K, (y - b0.y) * K));
  const ground = new Shape([new Vector2(-70, -70), new Vector2(70, -70), new Vector2(70, 70), new Vector2(-70, 70)]);
  ground.holes.push(new Path(edge));
  const sand = tex(512, 512, (c) => { c.fillStyle = o.ground; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgb(${rnd(i) > 0.5 ? o.light : o.shade} / ${rnd(i + 7) * 0.13})`; c.fillRect(rnd(i + 1000) * 512, rnd(i + 2000) * 512, 5, 3); } }, 0.09, 0.09);
  const floor = new Mesh(new ExtrudeGeometry(ground, { depth: 1.1, bevelEnabled: false }), [new MeshStandardMaterial({ map: sand, roughness: 0.95 }), stuff(o.side, 0.9)]);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.1;
  floor.receiveShadow = floor.castShadow = true;
  w.scene.add(floor);
  // The deep: a soft glow far down, so the outline stands out.
  const deep = new Mesh(new PlaneGeometry(90, 90), new MeshBasicMaterial({ map: tex(512, 512, (c) => { const g = c.createRadialGradient(256, 256, 20, 256, 256, 250); g.addColorStop(0, o.deep[0]); g.addColorStop(0.35, o.deep[1]); g.addColorStop(1, o.deep[2]); c.fillStyle = g; c.fillRect(0, 0, 512, 512); }), fog: false }));
  deep.rotation.x = -Math.PI / 2;
  deep.position.y = -34;
  w.scene.add(deep);
  // Cactus or trees, and rocks, round the edge.
  for (let i = 0; i < 26; i++) {
    const a = i * 0.7 + rnd(i) * 0.4;
    const r = 11.5 + rnd(i + 3) * 14;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (z > 9 && Math.abs(x) < 9) continue;
    if (i % 3) { const m = new Mesh(new CylinderGeometry(0.3 + rnd(i) * 0.5, 0.7 + rnd(i) * 0.7, 0.5 + rnd(i + 8), 6), stuff('#b8703c', 1)); m.position.set(x, 0.25, z); m.rotation.y = i; m.castShadow = true; w.scene.add(m); continue; }
    if (o.trees) { for (const [r1, h, y, col] of [[0.22, 0.8, 0.4, '#7a4a24'], [1.05, 1.5, 1.3, '#2f8f46'], [0.75, 1.3, 2.1, '#3ba356']] as const) { const m = new Mesh(new CylinderGeometry(y < 1 ? r1 : 0, r1, h, 9), stuff(col, 0.8)); m.position.set(x, y, z); m.castShadow = true; w.scene.add(m); } continue; }
    const green = stuff('#3f8f4f', 0.8);
    for (const [dx, h, y] of [[0, 2.4, 1.2], [0.5, 0.9, 1.6], [-0.5, 0.8, 1.2]]) { const m = new Mesh(new CylinderGeometry(dx ? 0.13 : 0.22, dx ? 0.13 : 0.24, h, 10), green); m.position.set(x + dx, y, z); m.castShadow = true; w.scene.add(m); }
  }

  const { solo, start: START, stop: STOP, lid: LID } = o;
  const many = countries().filter((l) => l[o.fit]?.[3] && !solo.some((x) => x.id === l.id)).sort((a, b) => a.S - b.S);
  const rain: Drop[] = many.map((l, i) => ({ id: l.id, at: START + ((STOP - START) * i) / (many.length - 1), end: 99, fits: true }));
  const all = [...solo, ...rain].map((d) => {
    const l = land(d.id);
    const m = plate(l, { k: K, thick: d.id === o.id ? 1.05 : 0.45, rim: '#fff4dc', bevel: 0.05 });
    const b = box(l);
    const [rot, dx, dy] = l[o.fit] ?? [0, 0, 0];
    const own = d.id === o.id;
    const x = own ? 0 : (b.x * Math.cos(rot) - b.y * Math.sin(rot) + dx - b0.x) * K;
    const y = own ? 0 : (b.x * Math.sin(rot) + b.y * Math.cos(rot) + dy - b0.y) * K;
    w.scene.add(m);
    return { ...d, l, m, x, z: -y, rot: own ? 0 : rot };
  });
  return {
    dur: o.dur, lift: STOP + 0.5, cues: o.cues, fun: true, capY: 1540,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      let through = 0;
      for (const d of all) {
        const u = t - d.at;
        // At the end the lid comes back, exactly as in the first picture: the film runs in a circle.
        const lid = d.id === o.id && t > LID;
        d.m.visible = lid || (u > -(d.wait ?? 0.95) && t < d.end && !(d.fits && u > 2.2));
        if (d.fits && d.id !== o.id && u > 0.2) through++;
        if (!d.m.visible) continue;
        // Falls with real speed: from the sky to the ground, and on when it fits.
        const v = 17;
        let y = d.id === o.id ? -0.52 - 12 * Math.max(0, u) ** 2 : 0.25 - v * u - 9 * u * u * Math.sign(u) * (u > 0 ? 1 : 0);
        let [tx_, tz] = [0, 0];
        if (d.wait && u < 0) y = Math.min(y, 3.2 + Math.sin(t * 3) * 0.12 + 14 * (1 - clamp((u + d.wait) / 0.4)) ** 2);
        if (d.id === o.id && u < 0) y = -0.52 - 0.12 * clamp((t - 0.1) / 0.1);
        if (lid) y = -0.52 + (1 - clamp((t - LID) / 0.6) ** 2) * 16;
        if (!d.fits) {
          const leave = clamp((t - (d.end - 0.42)) / 0.42);
          const bump = u > 0 ? Math.exp(-u * 4) * Math.abs(Math.sin(u * 9)) * 1.3 : 0;
          y = (u < 0 ? 0.25 - v * u : 0.25 + bump) + leave * leave * 16;
          if (u > 0) { tx_ = Math.exp(-u * 3) * Math.sin(u * 16) * 0.13; tz = Math.exp(-u * 2.6) * Math.cos(u * 14) * 0.1; }
        }
        d.m.position.set(d.x, y, d.z);
        d.m.rotation.set(-Math.PI / 2 + tx_, tz, d.rot, 'XYZ');
        if (d.fits && d.id !== o.id && u > 0.25) d.m.rotation.x += (u - 0.25) * (rnd(d.at * 7) - 0.5) * 1.6;
      }
      const s = solo.find((x) => t >= x.at - (x.wait ?? 1) && t < x.end);
      const q = o.views.find((x) => t < x[1])!;
      const hit = solo.find((x) => !x.fits && t > x.at && t < x.at + 0.3);
      shot(w.cam, (t - q[0]) / (q[1] - q[0]), q[2], q[3], [0, 0, 1], [0, 0, 1.2], 41, hit || (t > 0.1 && t < 0.4) ? 0.16 : 0, t);
      w.light(DAY, DAY, 0, [0, 0, 0], [9, 17, 7]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.26);

      title(c, t, 2.6, ...o.head, 290);
      if (s && s.id !== o.id && t > s.at - (s.wait ?? 0.9)) {
        const l = land(s.id);
        const done = t > s.at + (s.fits ? 0.15 : 0.35);
        const share = Math.round((l.area / tx.area) * 100);
        label(c, l.name.toUpperCase(), W / 2, 250, 120, '#ffffff');
        label(c, `${share}% THE SIZE OF ${o.small}`, W / 2, 345, 48, '#cfe0ff');
        if (done) label(c, s.fits ? 'FITS!' : 'STUCK!', W / 2, 1390, 150 * (0.6 + 0.4 * pop(t, s.at + (s.fits ? 0.15 : 0.35), s.at + 0.7)), s.fits ? '#8dffb0' : '#ff6b6b');
        if (s.why && t > s.at + 1) nameAt(c, W / 2, 450, s.why, 62, YELLOW, 440);
      }
      if (t >= START - 0.4) {
        const end = t > STOP + 0.5;
        counter(c, String(through), 'COUNTRIES FALL THROUGH', 265, end ? YELLOW : '#ffffff', W / 2, 150 * (end ? 1 + 0.2 * (1 - pop(t, STOP + 0.5, STOP + 0.9)) : 1));
      }
      confetti(c, t, STOP + 0.5, rnd);
    },
  };
}

const TX = { start: 17, stop: 23.4, lid: 27.6 };
export const texas = () => hole({
  ...TX, id: 'tx', fit: 'fit', k: 1 / 100, dur: 29.5, head: ['A HOLE THE SIZE', 'OF TEXAS'], small: 'TEXAS',
  ground: '#e39a5b', light: '255 214 160', shade: '140 70 30', side: '#b5642f', deep: ['#2f6bd8', '#163a8c', '#050d2a'],
  solo: [
    { id: 'tx', at: 0.55, end: 2.6, fits: true }, { id: 'pl', at: 3.3, end: 5.4, fits: true },
    { id: 'gb', at: 6.1, end: 9.1, fits: false }, { id: 'de', at: 9.8, end: 13, fits: false, why: 'BY ONE CORNER' }, { id: 'jp', at: 13.8, end: 16.4, fits: false },
  ],
  views: [[0, 2.6, [3, 17, 17], [0.6, 24, 16]], [2.6, 5.4, [-3, 27, 17], [-1, 24, 16]], [5.4, 9.1, [6, 20, 18], [3, 21, 13]], [9.1, 13, [-6, 20, 18], [-2, 23, 12]], [13, 16.4, [3, 30, 19], [0, 28, 17]], [16.4, 26, [7, 25, 19], [-2, 27, 17]], [26, 30, [-2, 27, 17], [3, 17, 17]]],
  cues: [[0.1, 'crack'], [0.55, 'hit', 0.8], [3.3, 'whoosh'], [3.9, 'pop'], [6.1, 'thud', 1.2], [6.5, 'no'], [8.9, 'whoosh', 0.7], [9.8, 'thud', 1.2], [10.3, 'no'], [12.8, 'whoosh', 0.7], [13.8, 'thud', 1.3], [14.2, 'no'], [16.4, 'whoosh'], ...Array.from({ length: 26 }, (_, i): [number, string, number] => [TX.start + i * 0.245, 'pop', 0.45]), [TX.stop + 0.5, 'give'], [TX.lid, 'whoosh', 0.7], [TX.lid + 0.6, 'thud', 1.2], [TX.lid + 0.7, 'end']],
});

/** The same trick with India, almost five times larger: 176 of the other 195 countries fall through. */
const IN = { start: 17.9, stop: 22.6, lid: 26 };
export const holeindia = () => hole({
  ...IN, id: 'in', fit: 'fitIn', k: 1 / 262, dur: 27.6, head: ['A HOLE THE SIZE', 'OF INDIA'], small: 'INDIA', trees: true,
  ground: '#74b64a', light: '220 250 150', shade: '40 100 40', side: '#7c4a25', deep: ['#ffb347', '#b53a0c', '#2b0803'],
  solo: [
    { id: 'in', at: 0.55, end: 2.6, fits: true }, { id: 'eg', at: 4.9, end: 6.4, fits: true },
    { id: 'cl', at: 6.9, end: 9.6, fits: false, why: 'TOO LONG' }, { id: 'ir', at: 10.5, end: 13.3, fits: false, why: 'BY ONE CORNER' }, { id: 'ly', at: 15.9, end: 17.6, fits: true, wait: 2.3 },
  ],
  views: [[0, 2.6, [1, 20, 19], [0.4, 25, 17]], [2.6, 6.1, [-3, 27, 17], [-1, 24, 16]], [6.1, 9.6, [6, 21, 18], [3, 23, 15]], [9.6, 13.4, [-6, 20, 18], [-2, 23, 12]], [13.4, 17.5, [5, 19, 18], [2, 25, 16]], [17.5, 24.8, [7, 25, 19], [-2, 27, 17]], [24.8, 28, [-2, 27, 17], [1, 20, 19]]],
  cues: [[0.1, 'crack'], [0.55, 'hit', 0.8], [4, 'whoosh'], [5, 'pop'], [6.9, 'thud', 1.2], [7.3, 'no'], [9.3, 'whoosh', 0.7], [10.5, 'thud', 1.2], [11, 'no'], [13, 'whoosh', 0.7], [13.7, 'whoosh', 0.6], [15.9, 'whoosh'], [16.2, 'pop', 1.1], ...Array.from({ length: 24 }, (_, i): [number, string, number] => [IN.start + i * 0.2, 'pop', 0.45]), [IN.stop + 0.5, 'give'], [IN.lid, 'whoosh', 0.7], [IN.lid + 0.6, 'thud', 1.2], [IN.lid + 0.7, 'end']],
});
