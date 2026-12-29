import { CylinderGeometry, ExtrudeGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, Shape, Vector2 } from 'three';
import { clamp, frame, label, pop, rnd, shot, stuff, tex, World, W, type C2, type Fable, type V } from './fable';
import { box, confetti, countries, counter, DAY, land, nameAt, plate, title, YELLOW } from './globe';

/** A hole in the ground in the shape and the true size of Texas. Which countries fall through? Worked out outline by outline. */
const K = 1 / 100;
export function texas(): Fable {
  const w = new World();
  const tx = land('tx');
  const b0 = box(tx);
  const hole = tx.shape[0].map(([x, y]) => new Vector2((x - b0.x) * K, (y - b0.y) * K));
  const ground = new Shape([new Vector2(-70, -70), new Vector2(70, -70), new Vector2(70, 70), new Vector2(-70, 70)]);
  ground.holes.push(new Path(hole));
  const sand = tex(512, 512, (c) => { c.fillStyle = '#e39a5b'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgb(${rnd(i) > 0.5 ? '255 214 160' : '140 70 30'} / ${rnd(i + 7) * 0.13})`; c.fillRect(rnd(i + 1000) * 512, rnd(i + 2000) * 512, 5, 3); } }, 0.09, 0.09);
  const floor = new Mesh(new ExtrudeGeometry(ground, { depth: 1.1, bevelEnabled: false }), [new MeshStandardMaterial({ map: sand, roughness: 0.95 }), stuff('#b5642f', 0.9)]);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.1;
  floor.receiveShadow = floor.castShadow = true;
  w.scene.add(floor);
  // The deep: a soft glow far down, so the outline stands out.
  const deep = new Mesh(new PlaneGeometry(90, 90), new MeshBasicMaterial({ map: tex(512, 512, (c) => { const g = c.createRadialGradient(256, 256, 20, 256, 256, 250); g.addColorStop(0, '#2f6bd8'); g.addColorStop(0.35, '#163a8c'); g.addColorStop(1, '#050d2a'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); }), fog: false }));
  deep.rotation.x = -Math.PI / 2;
  deep.position.y = -34;
  w.scene.add(deep);
  // Cactus and rocks round the edge.
  for (let i = 0; i < 26; i++) {
    const a = i * 0.7 + rnd(i) * 0.4;
    const r = 11.5 + rnd(i + 3) * 14;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (z > 9 && Math.abs(x) < 9) continue;
    if (i % 3) { const m = new Mesh(new CylinderGeometry(0.3 + rnd(i) * 0.5, 0.7 + rnd(i) * 0.7, 0.5 + rnd(i + 8), 6), stuff('#b8703c', 1)); m.position.set(x, 0.25, z); m.rotation.y = i; m.castShadow = true; w.scene.add(m); continue; }
    const green = stuff('#3f8f4f', 0.8);
    for (const [dx, h, y] of [[0, 2.4, 1.2], [0.5, 0.9, 1.6], [-0.5, 0.8, 1.2]]) { const m = new Mesh(new CylinderGeometry(dx ? 0.13 : 0.22, dx ? 0.13 : 0.24, h, 10), green); m.position.set(x + dx, y, z); m.castShadow = true; w.scene.add(m); }
  }

  /** `at` is when it touches the ground; `end` when it is cleared away. */
  interface Drop { id: string; at: number; end: number; fits: boolean }
  const solo: Drop[] = [
    { id: 'tx', at: 0.55, end: 2.6, fits: true }, { id: 'pl', at: 3.3, end: 5.4, fits: true },
    { id: 'gb', at: 6.1, end: 9.1, fits: false }, { id: 'de', at: 9.8, end: 13, fits: false }, { id: 'jp', at: 13.8, end: 16.4, fits: false },
  ];
  const many = countries().filter((l) => l.fit?.[3] && l.id !== 'pl').sort((a, b) => a.S - b.S);
  const START = 17, STOP = 23.4;
  const rain: Drop[] = many.map((l, i) => ({ id: l.id, at: START + ((STOP - START) * i) / (many.length - 1), end: 99, fits: true }));
  const all = [...solo, ...rain].map((d) => {
    const l = land(d.id);
    const m = plate(l, { k: K, thick: d.id === 'tx' ? 1.05 : 0.45, rim: '#fff4dc', bevel: 0.05 });
    const b = box(l);
    const [rot, dx, dy] = l.fit ?? [0, 0, 0];
    const own = d.id === 'tx';
    const x = own ? 0 : (b.x * Math.cos(rot) - b.y * Math.sin(rot) + dx - b0.x) * K;
    const y = own ? 0 : (b.x * Math.sin(rot) + b.y * Math.cos(rot) + dy - b0.y) * K;
    w.scene.add(m);
    return { ...d, l, m, x, z: -y, rot: own ? 0 : rot };
  });
  const LID = 27.6;
  const cues: Fable['cues'] = [[0.1, 'crack'], [0.55, 'hit', 0.8], [3.3, 'whoosh'], [3.9, 'pop'], [6.1, 'thud', 1.2], [6.5, 'no'], [8.9, 'whoosh', 0.7], [9.8, 'thud', 1.2], [10.3, 'no'], [12.8, 'whoosh', 0.7], [13.8, 'thud', 1.3], [14.2, 'no'], [16.4, 'whoosh'], ...Array.from({ length: 26 }, (_, i): [number, string, number] => [START + i * 0.245, 'pop', 0.45]), [STOP + 0.5, 'give'], [LID, 'whoosh', 0.7], [LID + 0.6, 'thud', 1.2], [LID + 0.7, 'end']];
  return {
    dur: 29.5, lift: STOP + 0.5, cues, fun: true, capY: 1540,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      let through = t > 3.6 ? 1 : 0;
      for (const d of all) {
        const u = t - d.at;
        // At the end the lid comes back, exactly as in the first picture: the film runs in a circle.
        const lid = d.id === 'tx' && t > LID;
        d.m.visible = lid || (u > -0.95 && t < d.end && !(d.fits && u > 2.2));
        if (d.fits && d.id !== 'pl' && d.id !== 'tx' && u > 0.2) through++;
        if (!d.m.visible) continue;
        // Falls with real speed: from the sky to the ground, and on when it fits.
        const v = 17;
        let y = d.id === 'tx' ? -0.52 - 12 * Math.max(0, u) ** 2 : 0.25 - v * u - 9 * u * u * Math.sign(u) * (u > 0 ? 1 : 0);
        let [tx_, tz] = [0, 0];
        if (d.id === 'tx' && u < 0) y = -0.52 - 0.12 * clamp((t - 0.1) / 0.1);
        if (lid) y = -0.52 + (1 - clamp((t - LID) / 0.6) ** 2) * 16;
        if (!d.fits) {
          const leave = clamp((t - (d.end - 0.42)) / 0.42);
          const bump = u > 0 ? Math.exp(-u * 4) * Math.abs(Math.sin(u * 9)) * 1.3 : 0;
          y = (u < 0 ? 0.25 - v * u : 0.25 + bump) + leave * leave * 16;
          if (u > 0) { tx_ = Math.exp(-u * 3) * Math.sin(u * 16) * 0.13; tz = Math.exp(-u * 2.6) * Math.cos(u * 14) * 0.1; }
        }
        d.m.position.set(d.x, y, d.z);
        d.m.rotation.set(-Math.PI / 2 + tx_, tz, d.rot, 'XYZ');
        if (d.fits && d.id !== 'tx' && u > 0.25) d.m.rotation.x += (u - 0.25) * (rnd(d.at * 7) - 0.5) * 1.6;
      }
      const s = solo.find((x) => t >= x.at - 1 && t < x.end);
      const views: [number, number, V, V][] = [[0, 2.6, [3, 17, 17], [0.6, 24, 16]], [2.6, 5.4, [-3, 27, 17], [-1, 24, 16]], [5.4, 9.1, [6, 20, 18], [3, 21, 13]], [9.1, 13, [-6, 20, 18], [-2, 23, 12]], [13, 16.4, [3, 30, 19], [0, 28, 17]], [16.4, 26, [7, 25, 19], [-2, 27, 17]], [26, 30, [-2, 27, 17], [3, 17, 17]]];
      const q = views.find((x) => t < x[1])!;
      const hit = solo.find((x) => !x.fits && t > x.at && t < x.at + 0.3);
      shot(w.cam, (t - q[0]) / (q[1] - q[0]), q[2], q[3], [0, 0, 1], [0, 0, 1.2], 41, hit || (t > 0.1 && t < 0.4) ? 0.16 : 0, t);
      w.light(DAY, DAY, 0, [0, 0, 0], [9, 17, 7]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.26);

      title(c, t, 2.6, 'A HOLE THE SIZE', 'OF TEXAS', 290);
      if (s && s.id !== 'tx' && t > s.at - 0.4) {
        const l = land(s.id);
        const done = t > s.at + (s.fits ? 0.15 : 0.35);
        const share = Math.round((l.area / tx.area) * 100);
        label(c, l.name.toUpperCase(), W / 2, 250, 120, '#ffffff');
        label(c, `${share}% THE SIZE OF TEXAS`, W / 2, 345, 48, '#cfe0ff');
        if (done) label(c, s.fits ? 'FITS!' : 'STUCK!', W / 2, 1390, 150 * (0.6 + 0.4 * pop(t, s.at + (s.fits ? 0.15 : 0.35), s.at + 0.7)), s.fits ? '#8dffb0' : '#ff6b6b');
        if (s.id === 'de' && t > 10.8) nameAt(c, W / 2, 450, 'BY ONE CORNER', 62, YELLOW, 440);
      }
      if (t >= 16.6) {
        const end = t > STOP + 0.5;
        counter(c, String(through), 'COUNTRIES FALL THROUGH', 265, end ? YELLOW : '#ffffff', W / 2, 150 * (end ? 1 + 0.2 * (1 - pop(t, STOP + 0.5, STOP + 0.9)) : 1));
      }
      confetti(c, t, STOP + 0.5, rnd);
    },
  };
}
