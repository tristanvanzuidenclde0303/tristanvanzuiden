import { BoxGeometry, type BufferGeometry, CapsuleGeometry, CircleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three';
import { block, clamp, flash, frame, label, mix, pop, ramp, rnd, shot, stuff, tex, World, W, type C2, type Fable, type V } from './fable';
import { air, box, confetti, counter, countries, DAY, earth, land, nameAt, nr, onBall, over, plate, SPACE, stars, title, YELLOW } from './globe';

const COLS = ['#ff5a5f', '#ffb703', '#3ddc97', '#4cc9f0', '#b388ff', '#ff8fab', '#f1f5ff', '#ff7b2e'];
const SKIN = ['#f2c9a0', '#8d5a3a', '#d9a06f', '#5b3a29', '#ffdfc0'];
const [PLOT, FAM, EMPTY, BACK, YOU] = [6.6, 9.5, 13.3, 16.6, 20];

/** Everybody on earth in Texas: 695,662 square km for 8.1 billion people is 86 square metres, or 924 square feet, each. */
export function alltexas(): Fable {
  const w = new World();
  const tx = land('tx');
  const PEOPLE = countries().reduce((n, l) => n + l.pop, 0);
  const SQFT = ((tx.area * 1e6) / PEOPLE) * 10.7639;
  const [state, yard, space] = [new Group(), new Group(), new Group()];
  w.scene.add(state, yard, space);

  const body = new CapsuleGeometry(0.2, 0.36, 4, 10);
  body.translate(0, 0.38, 0);
  const head = new SphereGeometry(0.17, 14, 12);
  head.translate(0, 0.9, 0);
  const crowd = (to: Group, n: number, seed: number) => {
    const [men, heads] = ([[body, COLS], [head, SKIN]] as const).map(([g, cols]) => {
      const im = new InstancedMesh<BufferGeometry, MeshStandardMaterial>(g, new MeshStandardMaterial({ roughness: 0.65 }), n);
      for (let i = 0; i < n; i++) im.setColorAt(i, new Color(cols[Math.floor(rnd(i + seed) * cols.length)]));
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      to.add(im);
      return im;
    });
    return { men, heads, n };
  };
  const [mat, quat, at, size, UP] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
  const put = (q: ReturnType<typeof crowd>, i: number, p: V, s: number, turn: number) => { mat.compose(at.set(...p), quat.setFromAxisAngle(UP, turn), size.set(s, s, s)); q.men.setMatrixAt(i, mat); q.heads.setMatrixAt(i, mat); };

  // The state, with the sea of sand round it.
  const sand = new Mesh(new CircleGeometry(110, 64), stuff('#2a86c9', 0.45));
  sand.rotation.x = -Math.PI / 2;
  sand.receiveShadow = true;
  state.add(sand);
  const K = 8.6 / 1240;
  const slab = plate(tx, { k: K, thick: 0.5, rim: '#fff4dc', bevel: 0.05 });
  slab.rotation.x = -Math.PI / 2;
  slab.position.y = 0.25;
  state.add(slab);
  const b = box(tx);
  const inside = (x: number, y: number) => tx.shape.some((r) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; });
  const spots: [number, number, number][] = [];
  const GAP = 0.2;
  for (let i = 0, y = (-b.h * K) / 2; y < (b.h * K) / 2; y += GAP) for (let x = (-b.w * K) / 2; x < (b.w * K) / 2; x += GAP, i++) {
    const [px, py] = [x + (rnd(i) - 0.5) * GAP * 0.55, y + (rnd(i + 5000) - 0.5) * GAP * 0.55];
    if ([[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]].every(([dx, dy]) => inside((px + dx) / K + b.x, (py + dy) / K + b.y))) spots.push([px, py, Math.hypot(px, py) + rnd(i + 31) * 1.5]);
  }
  spots.sort((p, q) => p[2] - q[2]);
  const all = crowd(state, spots.length, 0);

  // The plots: one unit is one metre. Each square is exactly as large as everybody's share.
  const SIDE = Math.sqrt((tx.area * 1e6) / PEOPLE);
  const grass = new Mesh(new PlaneGeometry(SIDE * 30, SIDE * 30), new MeshStandardMaterial({ roughness: 0.9, map: tex(256, 256, (c) => { c.fillStyle = '#6cb84d'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#62ac45'; c.fillRect(0, 0, 128, 128); c.fillRect(128, 128, 128, 128); c.strokeStyle = '#ffffff'; c.lineWidth = 3; for (const q of [0, 128, 256]) { c.beginPath(); c.moveTo(q, 0); c.lineTo(q, 256); c.moveTo(0, q); c.lineTo(256, q); c.stroke(); } }, 15, 15) }));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  yard.add(grass);
  const near: [number, number][] = [];
  for (let i = -7; i < 8; i++) for (let j = -9; j < 5; j++) near.push([(i + 0.5) * SIDE, (j + 0.5) * SIDE]);
  const folk = crowd(yard, near.length, 400);
  const mine = new Mesh(new PlaneGeometry(SIDE, SIDE), new MeshStandardMaterial({ color: YELLOW, transparent: true, opacity: 0.55, roughness: 0.8 }));
  mine.rotation.x = -Math.PI / 2;
  mine.position.set(SIDE / 2, 0.02, SIDE / 2);
  yard.add(mine);
  // A family of four: 343 square metres; a tennis court (23.77 x 10.97 m) is 261.
  const [cl, cb] = [23.77, 10.97];
  const grow = Math.sqrt((SIDE * SIDE * 4) / (cl * cb));
  const court = new Group();
  const lot = new Mesh(new PlaneGeometry(cb * grow, cl * grow), stuff(YELLOW, 0.8));
  const play = new Mesh(new PlaneGeometry(cb, cl), new MeshStandardMaterial({ roughness: 0.7, map: tex(461, 1000, (c) => {
    c.fillStyle = '#2f6fd0'; c.fillRect(0, 0, 461, 1000);
    const m = 1000 / cl;
    c.strokeStyle = '#ffffff'; c.lineWidth = 7;
    c.strokeRect(4, 4, 453, 992); c.strokeRect(1.37 * m, 4, 461 - 2.74 * m, 992);
    for (const y of [500 - 6.4 * m, 500 + 6.4 * m]) { c.beginPath(); c.moveTo(1.37 * m, y); c.lineTo(461 - 1.37 * m, y); c.stroke(); }
    c.beginPath(); c.moveTo(230, 500 - 6.4 * m); c.lineTo(230, 500 + 6.4 * m); c.stroke();
  }) }));
  for (const [m, y] of [[lot, 0.03], [play, 0.06]] as const) { m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; court.add(m); }
  block(court, [cb + 1, 0.95, 0.07], [0, 0.53, 0], stuff('#f4f7ff', 0.6));
  yard.add(court);
  const fam = crowd(yard, 4, 77);

  // The rest of the planet.
  const pin = new Mesh(new SphereGeometry(0.06, 20, 16), stuff(YELLOW, 0.4));
  (pin.material as MeshStandardMaterial).emissive = new Color(YELLOW);
  pin.position.copy(onBall(tx.lon, tx.lat, 3.03));
  space.add(earth(3), pin, air(3));
  stars(space);

  // You and the one next to you.
  const pair = [0, 1].map((i) => { const g = new Group(); const gold = stuff(i ? '#4cc9f0' : YELLOW, 0.4); g.add(new Mesh(body, gold), new Mesh(head, stuff(SKIN[i ? 1 : 4]))); const arm = new Mesh(new BoxGeometry(0.1, 0.42, 0.1), gold); arm.geometry.translate(0, 0.18, 0); arm.position.set(i ? -0.2 : 0.2, 0.62, 0); g.add(arm); g.userData.arm = arm; for (const s of [-1, 1]) { const eye = new Mesh(new SphereGeometry(0.03, 10, 8), stuff('#10131f', 0.3)); eye.position.set(s * 0.062, 0.93, 0.155); g.add(eye); } g.traverse((o) => { o.castShadow = true; }); yard.add(g); return g; });

  const says = (n: number) => n > 1e9 ? `${(n / 1e9).toFixed(1)} BILLION` : `${Math.round(n / 1e6)} MILLION`;
  const cues: Fable['cues'] = [[0.05, 'whoosh', 0.8], ...Array.from({ length: 16 }, (_, i): [number, string, number] => [0.4 + i * 0.3, 'pop', 0.35]), [5.4, 'give', 0.7], [PLOT, 'whoosh', 0.8], [PLOT + 0.6, 'pop', 1], [FAM, 'whoosh', 0.7], [FAM + 0.5, 'thud', 1], [EMPTY, 'whoosh', 0.8], [EMPTY + 1.4, 'hit', 0.6], [BACK, 'whoosh', 0.7], [17.5, 'no', 0.7], [18.3, 'no', 0.7], [19.1, 'no', 0.7], [YOU, 'whoosh', 0.7], [YOU + 0.6, 'pop', 1], [22, 'end']];
  return {
    dur: 22.7, lift: 5.4, cues, fun: true, capY: 1520,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      const out = t >= EMPTY && t < BACK;
      const close = (t >= PLOT && t < EMPTY) || t >= YOU;
      state.visible = !out && !close;
      yard.visible = close;
      space.visible = out;
      let shown = 0;
      if (state.visible) {
        for (let i = 0; i < all.n; i++) {
          const k = t >= BACK ? 1 : clamp((t + 0.55 - 5.5 * (i / all.n) ** 0.8) / 0.45);
          if (k <= 0) break;
          shown = i + 1;
          const [x, y] = spots[i];
          put(all, i, [x, 0.52 + (k < 1 ? (1 - k * k) * 7 : Math.abs(Math.sin(t * 5 + i)) * 0.05), -y], 0.3 * (0.85 + rnd(i + 71) * 0.3), i * 2.4);
        }
        for (const m of [all.men, all.heads]) { m.count = shown; m.instanceMatrix.needsUpdate = true; }
        state.rotation.y = -0.16 + t * 0.016;
        const k = t < BACK ? t / PLOT : (t - BACK) / (YOU - BACK);
        if (t < BACK) shot(w.cam, k, [1.2, 18, 20.4], [-0.6, 15.6, 18.6], [0, 0.4, 0.4], [0, 0.4, 0.3], 38);
        else shot(w.cam, k, [4.5, 10.5, 18.5], [2, 12.5, 19.5], [0, 1.9, 0], [0, 1.9, 0], 40, [17.5, 18.3, 19.1].some((x) => t > x && t < x + 0.2) ? 0.08 : 0, t);
        w.light(DAY, DAY, 0, [0, 0, 0], [7, 14, 8]);
      }
      const family = t >= FAM && t < EMPTY;
      court.visible = family;
      fam.men.visible = fam.heads.visible = family;
      mine.visible = close && !family;
      pair.forEach((g) => { g.visible = t >= YOU; });
      if (yard.visible) {
        near.forEach(([x, z], i) => {
          const hide = (family && Math.abs(x) < 10 && Math.abs(z) < 19) || (t >= YOU && Math.hypot(x - SIDE / 2, z - SIDE / 2) < SIDE * 1.1);
          const star = !family && Math.hypot(x - SIDE / 2, z - SIDE / 2) < 1;
          put(folk, i, [x, star ? Math.abs(Math.sin(t * 6)) * 0.35 : 0, z], hide ? 0 : 1.9, i * 2.4 * (star ? 0 : 1));
        });
        folk.men.instanceMatrix.needsUpdate = folk.heads.instanceMatrix.needsUpdate = true;
        if (family) {
          ([[-2.6, 6.5, 1.9], [2.4, 7.2, 1.75], [-2, -6, 1.2], [2.2, -5, 1.4]] as V[]).forEach(([x, z, s], i) => put(fam, i, [x + Math.sin(t * 2.4 + i * 1.7) * 1.2, Math.abs(Math.sin(t * 6 + i)) * 0.3, z], s, i < 2 ? Math.PI : 0));
          fam.men.instanceMatrix.needsUpdate = fam.heads.instanceMatrix.needsUpdate = true;
          court.scale.setScalar(0.7 + 0.3 * pop(t, FAM, FAM + 0.45));
          shot(w.cam, (t - FAM) / (EMPTY - FAM), [13, 30, 34], [6, 34, 33], [0, 0, 1], [0, 0, 1], 42);
        } else if (t < FAM) shot(w.cam, (t - PLOT) / (FAM - PLOT), [SIDE / 2 + 7, 11, SIDE + 13], [SIDE / 2 + 1, 17, SIDE + 17], [SIDE / 2, 0.8, SIDE / 2], [SIDE / 2, 0.2, SIDE / 2], 40);
        else {
          pair.forEach((g, i) => { g.position.set(SIDE / 2 + (i ? 0.95 : -0.95), Math.abs(Math.sin(t * 5.5 + i * 1.4)) * 0.3, SIDE / 2); g.scale.setScalar(1.9 * pop(t, YOU + i * 0.3, YOU + 0.4 + i * 0.3) + 0.001); g.rotation.y = i ? -0.35 : 0.35; (g.userData.arm as Mesh).rotation.z = (i ? 1 : -1) * (0.5 + Math.sin(t * 11) * 0.4); });
          shot(w.cam, (t - YOU) / 2.7, [SIDE / 2 + 2.4, 3, SIDE / 2 + 9], [SIDE / 2 + 0.6, 2.4, SIDE / 2 + 7.2], [SIDE / 2, 1.5, SIDE / 2], [SIDE / 2, 1.45, SIDE / 2], 38);
        }
        const p: V = family ? [0, 0, 0] : [SIDE / 2, 0, SIDE / 2];
        w.light(DAY, DAY, 0, p, [family ? 14 : 7, family ? 30 : 14, 12]);
      }
      if (out) {
        const k = (t - EMPTY) / (BACK - EMPTY);
        shot(w.cam, 1, [0, 0, 0], over(mix(-92, 60, ramp(k, 0.1, 1)), mix(26, 12, k), mix(14, 15.5, k)), [0, 0, 0], [0, 0, 0], 38);
        const e = w.cam.position;
        w.light(SPACE, SPACE, 0, [0, 0, 0], [e.x + e.z * 0.5, 6, e.z - e.x * 0.5]);
      }
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      title(c, t, 2.6, 'EVERYONE ON EARTH', 'MOVES TO TEXAS', 270);
      if (t >= 2.6 && t < PLOT) counter(c, t > 5.45 ? '8.1 BILLION' : says((PEOPLE * shown) / all.n), 'PEOPLE IN TEXAS', 270, t > 5.45 ? YELLOW : '#ffffff', W / 2, 124);
      if (t >= PLOT && t < FAM) counter(c, `${nr(SQFT)} SQ FT`, `${nr(SIDE * SIDE)} M² FOR EVERY PERSON`, 270, YELLOW, W / 2, 130 * (0.8 + 0.2 * pop(t, PLOT + 0.3, PLOT + 0.6)));
      if (family) { counter(c, `${nr(SQFT * 4)} SQ FT`, 'FOR A FAMILY OF FOUR', 250, YELLOW, W / 2, 122); if (t > FAM + 1.4) label(c, 'TENNIS COURT: 2,808 SQ FT', W / 2, 1400, 62 * (0.7 + 0.3 * pop(t, FAM + 1.4, FAM + 1.7)), '#ffffff'); }
      if (out) {
        const q = w.spot(pin.getWorldPosition(new Vector3()));
        if (q.seen && pin.position.clone().normalize().dot(w.cam.position.clone().normalize()) > 0.55) nameAt(c, q.x, q.y - 62, 'EVERYONE', 62, YELLOW, 420);
        if (t > EMPTY + 1.3) counter(c, '0', 'PEOPLE EVERYWHERE ELSE', 260, '#ffffff', W / 2, 150 * (0.8 + 0.2 * pop(t, EMPTY + 1.3, EMPTY + 1.6)));
      }
      if (t >= BACK && t < YOU) { label(c, 'ONE PROBLEM', W / 2, 215, 100, '#ffffff'); ['NO ROADS', 'NO SHOPS', 'NO FARMS'].forEach((s, i) => { const a = [17.5, 18.3, 19.1][i]; if (t > a) label(c, s, W / 2, 340 + i * 112, 98 * (0.6 + 0.4 * pop(t, a, a + 0.3)), '#ff6b6b'); }); }
      if (t > YOU + 0.3) for (const [i, s] of ['WHO IS YOUR', 'NEIGHBOR?'].entries()) label(c, s, W / 2, 220 + i * 122, 108 * (0.7 + 0.3 * pop(t, YOU + 0.3, YOU + 0.6)), i ? YELLOW : '#ffffff');
      if (t > YOU + 0.5) { const q = w.spot(pair[0].getWorldPosition(new Vector3()).add(new Vector3(0, 2.35, 0))); nameAt(c, q.x, q.y, 'YOU', 84, YELLOW); }
      if (t > YOU + 0.8) { const q = w.spot(pair[1].getWorldPosition(new Vector3()).add(new Vector3(0, 2.35, 0))); nameAt(c, q.x, q.y, '???', 84, '#4cc9f0'); }
      confetti(c, t < PLOT ? t : 99, 5.45, rnd);
      flash(c, [PLOT, EMPTY, BACK, YOU].some((x) => t > x && t < x + 0.1) ? 0.45 : 0, '255 255 255');
    },
  };
}
