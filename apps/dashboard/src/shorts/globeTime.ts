import { BoxGeometry, type BufferGeometry, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, Quaternion, SphereGeometry, Vector3 } from 'three';
import { block, clamp, flash, frame, label, mix, mixV, pop, ramp, rnd, shot, stuff, tex, World, W, type C2, type Fable, type Mood, type V } from './fable';
import { air, back, box, confetti, counter, countries, DAY, earth, flags, land, LANDS, nameAt, nr, onBall, over, plate, SPACE, stars, title, YELLOW, type Land } from './globe';

/** A country of today against everybody who was alive long ago. People now: World Bank 2024. People then: Our World in Data, estimates. */
const THEN: Record<number, number> = { 0: 232268832, 1000: 323462624, 1300: 456248096, 1500: 503051104, 1700: 595456896, 1800: 983104755, 1880: 1414583216, 1885: 1465857041, 1900: 1627273655 };
const GREEN = '#8dffb0';
const RED = '#ff6b6b';
const mln = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(2)} BILLION` : `${Math.round(n / 1e6)} MILLION`;
/** Long words get smaller, so they stay in the picture. */
const big = (c: C2, s: string, y: number, px: number, col = '#ffffff', k = 1) => { c.font = `800 ${px}px "Sora Variable", Sora, Arial`; label(c, s, W / 2, y, Math.min(px, (px * 960) / c.measureText(s).width) * k, col); };
/** Which scene it is, and how far along. */
const scene = (at: number[], t: number) => { const i = Math.max(0, at.findLastIndex((x) => t >= x)); return [i, clamp((t - at[i]) / ((at[i + 1] ?? at[i] + 2) - at[i]))] as const; };
const inside = (l: Land, x: number, y: number) => l.shape.some((r) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; });
const [mat, quat, pos, size, UP] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];

// ---- America and the shrinking world ----
const DUSK: Mood = { ...DAY, top: '#6b4a2a', low: '#e9bd84', halo: '#8a5a2a', fog: '#dcae78', sun: '#ffdca8', fill: '#ffe2bd' };
const WOOD: Mood = { ...DAY, top: '#1b5c52', low: '#a5dcb2', halo: '#4a6a3a', fog: '#9bd0ab', fill: '#c8f0d8' };
const SAIL: Mood = { ...DAY, top: '#47257d', low: '#ff9e6b', halo: '#a84a3a', fog: '#e58d70', sun: '#ffd0a0', fill: '#d9b8ff' };
const NORTH: Mood = { ...DAY, top: '#06122e', low: '#1f7f7a', halo: '#1f9a78', fog: '#15505c', sun: '#d8f0ff', power: 3, fill: '#8fd0e0', bloom: 0.12 };

/** One figure is one million people; a disc is exactly as large as its crowd. The year runs back until the world is the smaller one. */
export function usapast(): Fable {
  const w = new World();
  const at = [0, 3.31, 6.02, 10.26, 14.3, 17.81, 21.73, 24.81];
  const YES = 20.95;
  const us = land('us').pop;
  const now = countries().reduce((n, l) => n + l.pop, 0);
  const K = 0.103;
  const R = (n: number) => K * Math.sqrt(n / 1e6);
  const ru = R(us);
  // [moment, year, people]: between two rows the year and the crowd run back.
  const steps = [[0, 2024, now], [at[2], 1900, THEN[1900]], [at[3], 1700, THEN[1700]], [at[4], 1500, THEN[1500]], [at[5], 1000, THEN[1000]]];

  // The ground is a clock that runs the wrong way.
  const dial = new Mesh(new CircleGeometry(34, 96), new MeshStandardMaterial({ roughness: 0.55, map: tex(2048, 2048, (c) => {
    c.fillStyle = '#565b6a'; c.fillRect(0, 0, 2048, 2048); c.translate(1024, 1024);
    for (const [r, l] of [[980, 20], [860, 6], [520, 5]]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.lineWidth = l; c.strokeStyle = '#ffe9a8'; c.stroke(); }
    c.fillStyle = '#ffe9a8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 110px Georgia';
    'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((s, i) => { c.save(); c.rotate((i / 12) * Math.PI * 2); c.fillText(s, 0, -690); c.restore(); });
    for (let i = 0; i < 60; i++) { c.save(); c.rotate((i / 60) * Math.PI * 2); c.fillRect(-5, -960, 10, i % 5 ? 40 : 86); c.restore(); }
  }) }));
  dial.rotation.x = -Math.PI / 2;
  dial.receiveShadow = true;
  w.scene.add(dial);
  const gold = new MeshStandardMaterial({ color: '#e9b03c', roughness: 0.3, metalness: 0.65 });
  const hands = [[22, 0.5], [14, 0.8]].map(([len, wide]) => { const g = new Group(); block(g, [wide, 0.1, len], [0, 0.1, -len / 2], gold); w.scene.add(g); return g; });

  const img = flags().image as HTMLImageElement;
  const [cw, ch] = [img.width / 14, img.height / 14];
  const n = LANDS.indexOf(land('us'));
  const disc = (map: MeshStandardMaterial) => { const m = new Mesh(new CylinderGeometry(1, 1.04, 0.3, 96), [gold, map, gold]); m.castShadow = m.receiveShadow = true; w.scene.add(m); return m; };
  const home = disc(new MeshStandardMaterial({ roughness: 0.6, map: tex(512, 512, (c) => { c.translate(256, 256); c.rotate(-Math.PI / 2); c.drawImage(img, (n % 14) * cw + 5, Math.floor(n / 14) * ch + 5, cw - 10, ch - 10, -300, -256, 600, 512); }) }));
  const rest = disc(stuff('#2b86d6', 0.6));
  home.scale.set(ru + 0.16, 1, ru + 0.16);

  const body = new CapsuleGeometry(0.2, 0.36, 2, 7);
  body.translate(0, 0.38, 0);
  const head = new SphereGeometry(0.17, 8, 6);
  head.translate(0, 0.9, 0);
  const crowd = (count: number, cols: string[], seed: number) => ([[body, cols], [head, ['#f2c9a0', '#8d5a3a', '#d9a06f', '#5b3a29', '#ffdfc0']]] as const).map(([g, set]) => {
    const im = new InstancedMesh<BufferGeometry, MeshStandardMaterial>(g, new MeshStandardMaterial({ roughness: 0.65 }), count);
    for (let i = 0; i < count; i++) im.setColorAt(i, new Color(set[Math.floor(rnd(i + seed) * set.length)]));
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    w.scene.add(im);
    return im;
  });
  const [NU, NW] = [Math.round(us / 1e6), Math.round(now / 1e6)];
  const mine = crowd(NU, ['#e0233f', '#ffffff', '#2347a8'], 3);
  const all = crowd(NW, ['#ffb703', '#3ddc97', '#ff8fab', '#b388ff', '#ff7b2e', '#f1f5ff'], 900);
  /** Everybody gets the same room, so the surface is the number. */
  const stand = (who: InstancedMesh[], i: number, o: V, lift: number, k: number) => { const [r, a] = [K * Math.sqrt(i + 0.5), i * 2.39996]; mat.compose(pos.set(o[0] + Math.cos(a) * r, o[1] + lift, o[2] + Math.sin(a) * r), quat.setFromAxisAngle(UP, (rnd(i) - 0.5) * 1.6), size.setScalar(k)); for (const m of who) m.setMatrixAt(i, mat); };

  const ship = (sail: string, stripe: string, dragon: boolean) => {
    const g = new Group();
    const wood = stuff('#7a4a22', 0.8);
    for (let i = -4; i < 5; i++) block(g, [0.32, 0.42, 0.9 - Math.abs(i) * 0.13], [i * 0.3, 0.3 + (i / 4) ** 2 * (dragon ? 0.5 : 0.3), 0], wood);
    block(g, [0.07, 2.1, 0.07], [0, 1.4, 0], wood);
    for (let i = 0; i < 5; i++) block(g, [0.05, 1.25, 0.3], [0.08, 1.75, -0.6 + i * 0.3], stuff(i % 2 ? stripe : sail, 0.9));
    if (dragon) { block(g, [0.14, 0.8, 0.14], [1.35, 1.2, 0], wood); block(g, [0.42, 0.2, 0.2], [1.48, 1.6, 0], stuff('#c8402a')); for (let i = -2; i < 3; i++) { const s = new Mesh(new CylinderGeometry(0.17, 0.17, 0.06, 20), i % 2 ? gold : stuff('#c8203a')); s.rotation.x = Math.PI / 2; s.position.set(i * 0.38, 0.5, 0.5); g.add(s); } }
    w.scene.add(g);
    return g;
  };
  const [caravel, viking] = [ship('#fff6e2', '#fff6e2', false), ship('#fff6e2', '#c8203a', true)];
  block(caravel, [0.05, 0.9, 0.16], [0.13, 1.75, 0], stuff('#c8203a'));
  block(caravel, [0.05, 0.16, 0.8], [0.14, 1.85, 0], stuff('#c8203a'));
  const plane = new Group();
  const silver = stuff('#eef3fb', 0.3, 0.2);
  const tube = new Mesh(new CapsuleGeometry(0.3, 2.6, 6, 16), silver);
  tube.rotation.z = Math.PI / 2;
  plane.add(tube);
  block(plane, [0.7, 0.07, 4], [0, 0, 0], silver);
  block(plane, [0.35, 0.8, 0.07], [-1.45, 0.5, 0], stuff('#e0233f'));
  block(plane, [0.35, 0.06, 1.3], [-1.45, 0.2, 0], silver);
  w.scene.add(plane);
  const map = plate(land('us'), { thick: 0.2, rim: '#fff4dc' });
  w.scene.add(map);

  const cues: Fable['cues'] = [[0.05, 'whoosh', 1], [0.35, 'rise', 0.9], [2.1, 'thud', 1.2], [at[1] + 0.2, 'hit', 0.7], ...at.slice(2, 6).flatMap((x): [number, string, number][] => [[x, 'whoosh', 1], [x + 0.25, 'pop', 0.4], [x + 0.4, 'pop', 0.4], [x + 0.55, 'pop', 0.4], [x + 0.75, 'thud', 0.8]]), [8.1, 'no', 0.7], [12.4, 'no', 0.7], [16.3, 'pop', 0.6], [19.4, 'rise', 0.9], [YES, 'thud', 1.3], [YES + 0.2, 'give'], [at[6], 'whoosh', 0.6], [at[7] + 0.4, 'end']];
  return {
    dur: 26.84, lift: YES + 0.2, cues, fun: true, capY: 1560,
    draw(t: number, c: C2) {
      const [s] = scene(at, t);
      const i = Math.max(0, steps.findLastIndex((x) => t >= x[0]));
      const [t0, y1, p1] = steps[i];
      const [, y0, p0] = steps[Math.max(0, i - 1)];
      const ky = ramp(t, t0, t0 + 0.75);
      // In the last step the year is there at once, but the crowd is counted until the "yes".
      const kp = i === 4 ? ramp(t, t0 + 0.2, YES) ** 0.8 : ramp(t, t0, t0 + 0.9);
      // The film opens with two equal discs, and the world swells at once.
      const grown = ramp(t, 0.15, 2.1);
      const [year, people] = [mix(y0, y1, ky), i ? mix(p0, p1, kp) : mix(us, now, grown ** 1.5)];
      const won = t > YES;
      const rw = R(people);
      const rise = won ? 0.9 * pop(t, YES, YES + 0.6) : 0;
      const oh: V = [0, 0.15 + rise, 0];
      const ow: V = [0, 0.15, -ru - 0.55 - rw];
      home.position.set(...oh);
      rest.position.set(...ow);
      rest.scale.set(rw + 0.16, 1, rw + 0.16);
      for (let j = 0; j < NU; j++) stand(mine, j, oh, 0.15 + Math.abs(Math.sin(t * (won ? 8 : 4) + j * 1.3)) * (won ? 0.2 : 0.04), 0.155);
      const gone = people / 1e6;
      const last = Math.min(NW, Math.ceil(gone * 1.12 + 30));
      for (let j = 0; j < last; j++) { const u = clamp((j - gone) / (gone * 0.12 + 30)); stand(all, j, ow, 0.15 + u * 5 + Math.abs(Math.sin(t * 4 + j)) * 0.04, 0.155 * (1 - u)); }
      for (const m of all) { m.count = last; m.instanceMatrix.needsUpdate = true; }
      for (const m of mine) m.instanceMatrix.needsUpdate = true;
      // The hands turn back, fast while the year runs.
      const spin = t * 0.25 + ramp(t, 0, 2.6) * Math.PI * 2 + steps.slice(1).reduce((q, x) => q + ramp(t, x[0], x[0] + 0.9) * Math.PI * 2, 0);
      hands[0].rotation.y = spin;
      hands[1].rotation.y = 0.9 + spin / 4;

      plane.visible = t > at[2] + 0.5 && t < 9.1;
      const fade = ramp(t, 8.1, 8.9);
      plane.position.set(mix(-7, 2.5, ramp(t, at[2] + 0.5, 8.1)) + fade * 2, 2.8 - fade * 5, ow[2] + rw * 0.85);
      plane.rotation.set(0.35, 0, -fade * 1.2);
      map.visible = s === 3 && t > at[3] + 0.9 && t < 13.6;
      const drop = clamp((t - 12.4) / 1.2);
      map.scale.setScalar(2.1 * pop(t, at[3] + 0.9, at[3] + 1.3) * (1 - drop) + 0.001);
      map.position.set(0, 3.7 - drop * 1.4, -3.4);
      map.rotation.set(-0.3, Math.sin(t * 2) * 0.2 + drop * 5, drop);
      const sail = (g: Group, on: boolean, a: number) => { g.visible = on; const r = rw + 0.95; g.position.set(ow[0] + Math.cos(a) * r, 0.1 + Math.sin(t * 3) * 0.06, ow[2] + Math.sin(a) * r); g.rotation.set(Math.sin(t * 2.6) * 0.07, -a - Math.PI / 2, 0); g.scale.setScalar(0.75); };
      sail(caravel, s === 4 && t > at[4] + 0.5, 2.75 + (t - at[4]) * 0.14);
      sail(viking, s >= 5 && t > at[5] + 0.4, 2.8 + (t - at[5]) * 0.16);

      // The camera keeps both discs in the picture.
      const wide = Math.max(rw, ru) * 2 + 1;
      const len = 2 * ru + 0.55 + 2 * rw;
      const far = Math.max(wide * 2.5, len * 1.95, 13);
      const mid = ru - len / 2;
      if (won && s >= 6 && t < at[7]) { const a = 0.55 - (t - at[6]) * 0.3; shot(w.cam, 1, [0, 0, 0], [Math.sin(a) * 12, 7.4, Math.cos(a) * 12 - 1], [0, 0, 0], [0, 0.9, -1.2], 42); }
      else { const sway = Math.sin(t * 0.55) * far * 0.1; shot(w.cam, 1, [0, 0, 0], [sway, far * 0.72, mid + far * 0.72], [0, 0, 0], [0, 0.4, mid + far * 0.03], 42, (t > 2.1 && t < 2.35) || (won && t < YES + 0.35) ? 0.1 : 0, t); }
      const moods = [DAY, DUSK, WOOD, SAIL, NORTH];
      const floor = ['#3f6fe0', '#c98a4a', '#3fa878', '#9a5ad0', '#2f62b0'];
      dial.material.color.set(floor[Math.max(0, i - 1)]).lerp(new Color(floor[i]), ky);
      w.light(moods[Math.max(0, i - 1)], moods[i], ky, [0, 0, Math.max(mid, -8)], [8, 17, 9]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      const tag = (o: V, px: number, a: string, b: string, col: string) => { const q = w.spot(new Vector3(o[0], o[1] + 0.6, o[2])); nameAt(c, q.x, q.y - px * 0.3, a, px, col, 480); nameAt(c, q.x, q.y + px * 0.65, b, px * 0.8, '#ffe9a8', 530); };
      title(c, t, at[1], 'USA TODAY VS', 'THE WHOLE WORLD', 250);
      if (t >= at[1] && t < at[7]) counter(c, i ? String(Math.round(year)) : 'TODAY', won ? 'USA BEATS THE WORLD OF THIS YEAR' : 'THE WHOLE WORLD IN THIS YEAR', 230, won ? YELLOW : '#ffffff', W / 2, 140);
      if (s !== 6) tag(oh, i ? 60 : mix(72, 46, grown), 'USA TODAY', mln(us), won ? GREEN : '#ffffff');
      const busy = (t > 8.1 && t < 9.4) || (s === 3 && t > at[3] + 0.9 && t < 13.6);
      if (s !== 6 && !(busy && s === 3)) tag([ow[0], ow[1], ow[2] - (s && !won && t > at[s] + 1.1 && s < 5 ? rw * 0.35 : 0)], i ? 60 : 76, 'THE WORLD', (i ? kp : grown) < 1 ? '???' : mln(people), '#ffffff');
      const ratio = people / us;
      if (s >= 1 && s < 5 && t > at[s] + 1.1 && !busy) big(c, s === 1 ? '24x BIGGER' : `${ratio.toFixed(1)}x BIGGER`, w.spot(new Vector3(0, 0.6, ow[2] + rw * 0.3)).y, 92, RED, 0.7 + 0.3 * pop(t, at[s] + 1.1, at[s] + 1.4));
      if (t > 8.1 && t < 9.4) big(c, 'NO AIRPLANES YET', 500, 84, '#ffffff', 0.7 + 0.3 * pop(t, 8.1, 8.4));
      if (t > 12.4 && t < 13.9) big(c, 'NO USA YET', 500, 110, '#ffffff', 0.7 + 0.3 * pop(t, 12.4, 12.7));
      if (s === 5 && !won && t > 19) big(c, 'COUNTING...', 500, 84, '#ffffff', 1 + Math.sin(t * 9) * 0.03);
      if (won && t < at[6]) big(c, 'YES!', 520, 190, YELLOW, 0.6 + 0.4 * pop(t, YES, YES + 0.3));
      if (s === 6) { const k = 0.7 + 0.3 * pop(t, at[6], at[6] + 0.3); big(c, `USA TODAY: ${mln(us)}`, 440, 72, GREEN, k); if (t > at[6] + 0.7) big(c, `WORLD IN 1000: ABOUT ${mln(THEN[1000])}`, 540, 72, '#ffffff', 0.7 + 0.3 * pop(t, at[6] + 0.7, at[6] + 1)); }
      if (s === 7) { const k = 0.7 + 0.3 * pop(t, at[7], at[7] + 0.3); big(c, 'HOW FAR BACK WOULD', 230, 84, '#ffffff', k); big(c, 'YOUR COUNTRY GO?', 340, 104, YELLOW, k); }
      confetti(c, t, YES + 0.1, rnd);
      flash(c, won ? Math.max(0, 0.5 - (t - YES) * 3) : 0);
    },
  };
}

// ---- Nigeria and the lights of the ancient world ----
/** Where the 232 million lived around the year 0, on the land of today's countries; one light is one million. */
const LIGHTS: Record<string, number> = { in: 76, cn: 58, it: 8, mx: 8, br: 6, tr: 6, fr: 5, es: 5, eg: 4, ir: 4, bd: 3, de: 3, pk: 3, af: 2, dz: 2, gr: 2, id: 2, pe: 2, sd: 2, sy: 2, at: 1, bj: 1, bg: 1, kh: 1, co: 1, cz: 1, et: 1, iq: 1, il: 1, kz: 1, lb: 1, ly: 1, ma: 1, mm: 1, np: 1, ng: 1, pg: 1, pl: 1, pt: 1, ro: 1, ru: 1, sa: 1, th: 1, tn: 1, ua: 1, gb: 1, us: 1, uz: 1, ye: 1 };
const NIGHT: Mood = { ...SPACE, power: 2.2, soft: 0.75, bloom: 0.42 };

/** Every light on the night side of the ancient earth flies to one country of today, and they fill it exactly. */
export function nigeria(): Fable {
  const w = new World();
  const at = [0, 4.89, 7.06, 10.39, 14.08, 16.13, 17.93, 21.79];
  const ng = land('ng');
  const R = 2.35;
  const C: V = [0, 2.1, 0];
  const globe = new Group();
  globe.position.set(...C);
  const ball = earth(R);
  ((ball.children[0] as Mesh).material as MeshStandardMaterial).color = new Color('#a9b8ea');
  globe.add(ball, air(R));
  w.scene.add(globe);
  stars(w.scene);
  const k = 5 / box(ng).w;
  const tray = new Group();
  const slab = plate(ng, { k, thick: 0.4, rim: '#e9b03c', bevel: 0.05 });
  tray.add(slab);
  tray.position.set(0, -2.75, 0.4);
  w.scene.add(tray);

  const from = Object.entries(LIGHTS).flatMap(([id, n]) => {
    const l = land(id);
    const b = box(l);
    const out: Vector3[] = [];
    // The best of a few places each time, so the lights do not lie on top of each other.
    for (let i = 0, j = LANDS.indexOf(l) * 1000; i < n; i++) {
      let [best, far]: [Vector3 | undefined, number] = [undefined, -1];
      for (let q = 0, tries = 0; q < 8 && tries < 400; tries++) { const [x, y] = [b.x + (rnd(j++) - 0.5) * b.w, b.y + (rnd(j++) - 0.5) * b.h]; if (!inside(l, x, y)) continue; q++; const [lon, lat] = back(l, x, y); const p = onBall(lon, lat, R + 0.035); const d = Math.min(9, ...out.map((o) => o.distanceTo(p))); if (d > far) [best, far] = [p, d]; }
      if (best) out.push(best);
    }
    return out;
  });
  const N = from.length;
  // As many places in the country as there are lights.
  const b = box(ng);
  let to: V[] = [];
  for (let gap = 0.5; to.length < N; gap *= 0.985) { to = []; for (let row = 0, y = -b.h / 2; y < b.h / 2; y += (gap * 0.87) / k, row++) for (let x = -b.w / 2 + (row % 2 ? gap / 2 / k : 0); x < b.w / 2; x += gap / k) if ([[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]].every(([dx, dy]) => inside(ng, x + dx / k + b.x, y + dy / k + b.y))) to.push([x * k, y * k, 0.33]); }
  while (to.length > N) to.splice(Math.floor(rnd(to.length) * to.length), 1);
  const lamps = new InstancedMesh(new SphereGeometry(1, 12, 10), new MeshBasicMaterial(), N);
  lamps.frustumCulled = false;
  w.scene.add(lamps);
  const order = from.map((_, i) => rnd(i + 60));

  const six = ['in', 'cn', 'us', 'id', 'pk', 'ng'].map((id) => { const m = plate(land(id), { thick: 0.2, rim: '#e9b03c' }); w.scene.add(m); return { m, l: land(id) }; });
  const stops: [number, string, string, string, number, number][] = [[7.1, 'it', 'ROME', 'ITALY: 7 MILLION', 12.5, 42], [7.86, 'eg', 'EGYPT', '4 MILLION', 31, 27], [8.5, 'in', 'INDIA', '75 MILLION', 79, 22], [9.12, 'cn', 'CHINA', '58 MILLION', 105, 34]];
  const ALL = 9.72;
  const cues: Fable['cues'] = [[0.1, 'whoosh', 0.9], ...Array.from({ length: 20 }, (_, i): [number, string, number] => [0.2 + i * 0.17, 'pop', 0.35]), [at[1], 'whoosh', 0.7], [at[1] + 0.5, 'pop', 1], ...stops.map((x): [number, string, number] => [x[0], 'thud', 0.8]), [ALL, 'whoosh', 0.7], [10.6, 'rise', 0.7], [12.1, 'hit', 0.9], [at[4], 'whoosh', 1], ...Array.from({ length: 14 }, (_, i): [number, string, number] => [at[4] + 0.65 + i * 0.095, 'pop', 0.4]), [at[5] + 0.5, 'thud', 1.3], [at[5] + 0.7, 'give'], [at[6], 'whoosh', 0.6], [at[7], 'whoosh', 0.7], ...six.map((_, i): [number, string, number] => [at[7] + 0.15 + i * 0.13, 'pop', 0.7]), [at[7] + 1.7, 'end']];
  const p = new Vector3();
  return {
    dur: 24.82, lift: at[5] + 0.6, cues, fun: true, capY: 1560,
    draw(t: number, c: C2) {
      const [s, u] = scene(at, t);
      const show = s === 7;
      globe.visible = !show;
      tray.visible = !show && (s === 0 || s >= 3);
      lamps.visible = !show;
      globe.rotation.y = s === 0 ? -2.49 + 1.1 * (1 - ramp(t, -0.6, 4.6)) : t >= ALL ? -2.49 - (t - ALL) * 0.11 : -2.49;
      globe.updateMatrixWorld();
      tray.rotation.set(-0.35, Math.sin(t * (s ? 0.9 : 2.2)) * (s ? 0.16 : 0.42), 0);
      tray.updateMatrixWorld();
      // In the country the lights stand close together, so there they are calmer.
      const calm = ramp(t, at[4] + 0.4, at[5]);
      (lamps.material as MeshBasicMaterial).color.setRGB(mix(3, 1, calm), mix(1.25, 0.5, calm), mix(0.12, 0.02, calm));
      let home = 0;
      for (let i = 0; i < N; i++) {
        // In the opening the lights rain down on the earth.
        const land0 = -1 + order[i] * 4.2;
        const down = ramp(t, land0, land0 + 0.8);
        const lit = t > land0 ? 1 : 0;
        const a = at[4] + order[i] * 1.25;
        const f = ramp(t, a, a + 0.75);
        if (f >= 1) home++;
        p.copy(from[i]).multiplyScalar(1 + (1 - down) * 1.9).applyMatrix4(globe.matrixWorld);
        if (f > 0) { const q = new Vector3(...to[i]).applyMatrix4(tray.matrixWorld); const arc = Math.sin(f * Math.PI); p.lerp(q, f).add(new Vector3((rnd(i + 5) - 0.5) * 3 * arc, 0, (1.2 + rnd(i + 8) * 2.4) * arc)); }
        const near = s === 1 || (s === 2 && t < ALL);
        mat.compose(p, quat.identity(), size.setScalar(lit * mix(near ? 0.022 : mix(0.075, 0.036, down), 0.085, f) * (1 + Math.sin(t * 5 + i * 1.7) * 0.14)));
        lamps.setMatrixAt(i, mat);
      }
      lamps.instanceMatrix.needsUpdate = true;
      six.forEach(({ m }, i) => { m.visible = show; const g = pop(t, at[7] + 0.12 + i * 0.13, at[7] + 0.45 + i * 0.13); m.scale.setScalar((i === 3 ? 1.05 : i === 2 ? 1.2 : 1.35) * g + 0.001); m.position.set(i % 2 ? 1.3 : -1.3, 1.85 - Math.floor(i / 2) * 2.25, 0); m.rotation.set(-0.15, Math.sin(t * 1.8 + i) * 0.28, 0); });

      // The camera flies from light to light.
      const look = (lon: number, lat: number, d: number) => { const e = new Vector3(...over(lon, lat, d)).applyMatrix4(globe.matrixWorld); return [e.x, e.y, e.z] as V; };
      let eye: V = [0, 0.9, 17.4];
      let aim: V = [0, 0.15, 0];
      if (s === 0) [eye, aim] = [[mix(1, -0.5, u), mix(1.1, 0.7, u), mix(18.6, 17.4, u)], [0, 0.35, 0]];
      else if (s === 1) [eye, aim] = [mixV([-0.5, 0.7, 17.4], look(78, 20, 4.4), ramp(u, 0, 0.5)), mixV([0, 0.35, 0], look(78, 23, R), ramp(u, 0, 0.45))];
      else if (s === 2 && t < ALL) { const i = Math.max(0, stops.findLastIndex((x) => t >= x[0])); const [t1, , , , lon, lat] = stops[i]; const q = stops[Math.max(0, i - 1)]; const g = ramp(t, t1, t1 + 0.28); const d = (i > 1 ? 5.4 : 4.5) - (t - t1) * 0.3; eye = look(mix(i ? q[4] : 78, lon, g), mix(i ? q[5] : 20, lat, g) - 8, d); aim = look(mix(i ? q[4] : 78, lon, g), mix(i ? q[5] : 23, lat, g), R); }
      else if (s === 2 || s === 3) { const g = ramp(t, ALL, ALL + 0.6); [eye, aim] = [mixV([0, 4, 8], [0, 2.9, 13], g), mixV(C, [0, 2.05, 0], g)]; }
      else if (s === 4) [eye, aim] = [mixV([0, 2.9, 13], [0, 0.5, 17.2], ramp(u, 0, 0.35)), mixV([0, 2.05, 0], [0, 0.15, 0], ramp(u, 0, 0.35))];
      else if (s === 5) [eye, aim] = [mixV([0, 0.5, 17.2], [0.6, -1.4, 11.4], ramp(u, 0, 0.4)), mixV([0, 0.15, 0], [0, -1.9, 0], ramp(u, 0, 0.4))];
      else if (s === 6) { const a = mix(-0.5, 0.5, u); [eye, aim] = [[Math.sin(a) * mix(11.5, 16, u), mix(-0.6, 0.6, u), Math.cos(a) * mix(11.5, 16, u)], [0, mix(-1.7, 0.1, u), 0]]; }
      else [eye, aim] = [[mix(0.5, -0.4, u), 0.3, mix(13.6, 12.9, u)], [0, -0.1, 0]];
      w.cam.fov = 42;
      w.cam.position.set(...eye);
      if (t > at[5] + 0.5 && t < at[5] + 0.8) w.cam.position.x += Math.sin(t * 60) * 0.06;
      w.cam.lookAt(...aim);
      w.cam.updateProjectionMatrix();
      w.cam.updateMatrixWorld();
      // The sun stands beside the camera, so the land we look at can be seen.
      w.light(NIGHT, { ...NIGHT, bloom: 0.1 }, calm, [0, 0, 0], [eye[0] + 5, eye[1] + 6, eye[2] + 4]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.25);

      title(c, t, at[1] - 0.1, 'NIGERIA TODAY VS', 'THE ANCIENT WORLD', 210);
      if (s === 0) { { const q = w.spot(new Vector3(0, -2.6, 0.8)); nameAt(c, q.x, q.y, 'NIGERIA TODAY', 70); } { const q = w.spot(new Vector3(0, -0.35, 2)); nameAt(c, q.x, q.y, 'EVERYBODY, 2,000 YEARS AGO', 50); } }
      if (s === 1 && t > at[1] + 0.4) { const g = 0.7 + 0.3 * pop(t, at[1] + 0.4, at[1] + 0.7); big(c, '1 LIGHT', 240, 130, YELLOW, g); big(c, '= 1 MILLION PEOPLE', 365, 80, '#ffffff', g); }
      if (s === 2 && t < ALL) { const x = stops.findLast((q) => t >= q[0]); if (x) { const g = 0.7 + 0.3 * pop(t, x[0], x[0] + 0.25); big(c, x[2], 250, 150, YELLOW, g); big(c, x[3], 375, 72, '#ffffff', g); } }
      if (t >= ALL && s <= 3) { const g = ramp(t, ALL, 12.1); counter(c, mln(THEN[0] * g), t > 12.1 ? 'EVERYBODY ON EARTH (ESTIMATE)' : '2,000 YEARS AGO', 235, t > 12.1 ? YELLOW : '#ffffff', W / 2, 122 * (t > 12.1 ? 1 + 0.15 * (1 - pop(t, 12.1, 12.5)) : 1)); }
      if (s === 4) counter(c, `${home} MILLION`, 'MOVED TO NIGERIA', 235, '#ffffff', W / 2, 122);
      if (s === 5) { const g = 0.7 + 0.3 * pop(t, at[5] + 0.1, at[5] + 0.4); big(c, 'THE WHOLE WORLD THEN', 190, 56, '#ffffff', g); big(c, `${(THEN[0] / 1e6).toFixed(1)} MILLION`, 285, 104, YELLOW, g); if (t > at[5] + 0.5) { const q = 0.7 + 0.3 * pop(t, at[5] + 0.5, at[5] + 0.8); big(c, 'NIGERIA TODAY', 405, 56, '#ffffff', q); big(c, `${(ng.pop / 1e6).toFixed(1)} MILLION`, 500, 104, GREEN, q); } }
      if (s === 6) { big(c, '1 COUNTRY TODAY', 220, 96, GREEN); big(c, '= THE WHOLE ANCIENT WORLD', 335, 74, '#ffffff'); }
      if (show) { big(c, 'ONLY 6 COUNTRIES', 190, 104, '#ffffff'); big(c, 'BEAT THE ANCIENT WORLD', 300, 74, YELLOW); six.forEach(({ m, l }, i) => { if (t > at[7] + 0.35 + i * 0.13) { const q = w.spot(new Vector3(m.position.x, m.position.y - 0.92, 0.3)); nameAt(c, q.x, q.y, l.id === 'us' ? 'USA' : l.name.toUpperCase(), 46, i === 5 ? GREEN : '#ffffff', 300); } }); }
      confetti(c, t, at[5] + 0.55, rnd);
      flash(c, t > at[5] + 0.5 ? Math.max(0, 0.45 - (t - at[5] - 0.5) * 3) : 0);
    },
  };
}

// ---- India over the towers of time ----
const EVENING: Mood = { top: '#2d4fb5', low: '#ffc58a', halo: '#b8683a', fog: '#f2b98a', near: 45, far: 170, sun: '#ffdfae', power: 3.5, fill: '#cfdcff', floor: '#c98f6a', soft: 1, bloom: 0.08 };

/** India flies as high as its people are many. Every tower is the whole world in one year, to the same scale. */
export function indiatime(): Fable {
  const w = new World();
  const at = [0, 4.31, 6.84, 8.63, 10.75, 13.86, 17.38, 20.51, 23.7];
  const HIT = 22.05;
  const india = land('in');
  const H = (n: number) => n / 1e8;
  const TIP = H(india.pop);
  const YEARS = [0, 1300, 1700, 1800, 1880, 1885];
  const SAY = ['2,000 YEARS AGO', 'YEAR 1300', 'YEAR 1700', 'YEAR 1800', 'YEAR 1880', 'YEAR 1885'];
  const GAP = 9;
  const ground = new Mesh(new CircleGeometry(150, 64), new MeshStandardMaterial({ roughness: 0.9, map: tex(512, 512, (c) => { c.fillStyle = '#7fb45a'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 2400; i++) { c.fillStyle = `rgb(${rnd(i) > 0.5 ? '210 230 120' : '50 110 50'} / ${rnd(i + 7) * 0.16})`; c.fillRect(rnd(i + 1000) * 512, rnd(i + 2000) * 512, 5, 3); } }, 30, 30) }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  w.scene.add(ground);
  block(w.scene, [200, 0.04, 5.2], [20, 0.02, 0], stuff('#dcc59a', 0.95));
  for (let i = 0; i < 26; i++) { const h = new Mesh(new ConeGeometry(7 + rnd(i) * 8, 7 + rnd(i + 4) * 10, 6), stuff(['#8a6fae', '#a07fb8', '#7a66a8'][i % 3], 1)); h.position.set(-70 + i * 8, 2, -52 - rnd(i + 9) * 22); w.scene.add(h); }
  const cloud = stuff('#fff3e4', 1);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { const m = new Mesh(new SphereGeometry(1.3 + rnd(i * 9 + j) * 1.3, 14, 10), cloud); m.position.set(-35 + i * 7 + j * 1.7, 7 + rnd(i + 70) * 15 + rnd(i * 5 + j), -22 - rnd(i + 90) * 14); m.scale.y = 0.55; w.scene.add(m); }

  // A wall of little people; every 100 million there is a golden ring.
  const walls = tex(512, 512, (c) => {
    c.fillStyle = '#26366f'; c.fillRect(0, 0, 512, 512);
    const cols = ['#ff5a5f', '#ffb703', '#3ddc97', '#4cc9f0', '#b388ff', '#ff8fab', '#f1f5ff', '#ff7b2e'];
    const skin = ['#f2c9a0', '#8d5a3a', '#d9a06f', '#5b3a29'];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { const i = y * 16 + x; c.fillStyle = cols[Math.floor(rnd(i) * 8)]; c.beginPath(); c.roundRect(x * 32 + 5, y * 64 + 25, 22, 36, 10); c.fill(); c.fillStyle = skin[Math.floor(rnd(i + 300) * 4)]; c.beginPath(); c.arc(x * 32 + 16, y * 64 + 16, 9.5, 0, 7); c.fill(); }
  });
  const gold = new MeshStandardMaterial({ color: '#f0b53c', roughness: 0.3, metalness: 0.6 });
  const WIDE = 3;
  const towers = YEARS.map((y, i) => {
    const h = H(THEN[y]);
    const g = new Group();
    const skin = walls.clone();
    skin.repeat.set(1, h / 3);
    skin.needsUpdate = true;
    const side = new MeshStandardMaterial({ map: skin, roughness: 0.75 });
    const m = new Mesh(new BoxGeometry(WIDE, h, WIDE), [side, side, gold, gold, side, side]);
    m.position.y = h / 2;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    for (let q = 1; q < h; q++) block(g, [WIDE + 0.14, 0.07, WIDE + 0.14], [0, q, 0], gold);
    block(g, [WIDE + 0.6, 0.3, WIDE + 0.6], [0, 0.15, 0], gold);
    g.position.x = i * GAP;
    w.scene.add(g);
    return { g, h, x: i * GAP };
  });
  // Something from the time itself stands next to each tower.
  const prop = (x: number, f: (g: Object3D) => void) => { const g = new Group(); f(g); g.position.set(x, 0, 2.6); w.scene.add(g); };
  const stone = stuff('#c9b48a', 0.9);
  const brick = stuff('#a8553f', 0.9);
  prop(-2.9, (g) => { const m = new Mesh(new ConeGeometry(1.7, 1.9, 4), stone); m.position.y = 0.95; m.rotation.y = 0.6; m.castShadow = true; g.add(m); });
  prop(GAP - 2.9, (g) => { const s = stuff('#a9b0bd', 0.9); block(g, [1.6, 1.1, 1], [0, 0.55, 0], s); for (const x of [-0.9, 0.9]) { const m = new Mesh(new CylinderGeometry(0.36, 0.36, 1.8, 16), s); m.position.set(x, 0.9, 0); m.castShadow = true; const r = new Mesh(new ConeGeometry(0.5, 0.8, 16), stuff('#c8203a')); r.position.set(x, 2.2, 0); g.add(m, r); } });
  for (const i of [4, 5]) prop(i * GAP - 3, (g) => { block(g, [1.8, 1, 1.1], [0, 0.5, 0], brick); for (const x of [-0.5, 0.4]) { const m = new Mesh(new CylinderGeometry(0.15, 0.22, 2, 14), brick); m.position.set(x, 1.8, 0); g.add(m); for (let q = 0; q < 3; q++) { const b = new Mesh(new SphereGeometry(0.22 + q * 0.1, 10, 8), cloud); b.position.set(x + 0.15 * q, 3 + q * 0.42, 0); g.add(b); } } });

  const SIZE = 2.5;
  const hero = plate(india, { thick: 0.16, rim: '#fff4dc' });
  hero.scale.setScalar(SIZE);
  w.scene.add(hero);
  // The plate is centred, so its southern tip hangs half its height lower; that tip is what has to clear the tower.
  const half = ((hero.userData.h as number) * SIZE) / 2;
  const bx = box(india);
  const low = india.shape.flat().reduce((a, q) => (q[1] < a[1] ? q : a));
  const side = ((low[0] - bx.x) / Math.sqrt(india.S)) * SIZE;
  const level = new Mesh(new BoxGeometry(90, 0.045, 0.045), new MeshBasicMaterial({ color: '#fff1a8', transparent: true, opacity: 0.85 }));
  level.position.set(20, TIP, 1.56);
  w.scene.add(level);
  const next = ['cn', 'us', 'ng', 'br'].map((id) => { const m = plate(land(id), { thick: 0.18, rim: '#fff4dc' }); w.scene.add(m); return m; });
  const chips = Array.from({ length: 46 }, (_, i) => { const m = new Mesh(new BoxGeometry(0.16, 0.16, 0.16), i % 2 ? gold : stuff(['#ff5a5f', '#4cc9f0', '#3ddc97'][i % 3])); w.scene.add(m); return m; });

  const edge = towers[5].x - WIDE / 2;
  /** Where the tip is along the road. */
  const along = (t: number) => {
    if (t < at[2]) return mix(-9, -4.6, t < at[1] ? 0 : ramp(t, at[1], at[2]));
    const i = Math.min(4, Math.max(0, at.findLastIndex((x) => t >= x) - 2));
    if (t >= at[7]) return mix(towers[4].x + 2.6, edge, clamp((t - at[7]) / (HIT - at[7])) ** 1.5);
    const a = i ? towers[i - 1].x + 2.6 : -4.6;
    return mix(a, towers[i].x - 1.2, ramp(t, at[i + 2], at[i + 2] + 0.55)) + 3.8 * ramp(t, at[i + 2] + 0.55, at[i + 3]);
  };
  const cues: Fable['cues'] = [[0.05, 'whoosh', 1], ...towers.map((_, i): [number, string, number] => [0.3 + i * 0.5, 'pop', 0.6]), [at[1], 'whoosh', 0.7], [at[1] + 0.6, 'pop', 0.9], ...at.slice(2, 7).flatMap((x): [number, string, number][] => [[x, 'whoosh', 0.9], [x + 0.55, 'pop', 0.8]]), [16.2, 'hit', 0.5], [18.5, 'rise', 0.8], [19.3, 'give', 0.8], [at[7], 'rise', 0.9], [HIT, 'thud', 1.5], [HIT + 0.05, 'hit', 1], [HIT + 1.1, 'thud', 1], [at[8], 'whoosh', 0.8], ...next.map((_, i): [number, string, number] => [at[8] + 0.1 + i * 0.12, 'pop', 0.8]), [at[8] + 1.1, 'end']];
  return {
    dur: 25.57, lift: 19.3, cues, fun: true, capY: 1560,
    draw(t: number, c: C2) {
      const [s, u] = scene(at, t);
      const show = s === 8;
      const x = along(Math.min(t, HIT));
      const fall = Math.max(0, t - HIT);
      const bob = s === 6 || s === 7 ? 0 : 0.05 + Math.sin(t * 3) * 0.05;
      // It starts large in front of the camera and climbs to its own height.
      const near = 1 - ramp(t, -0.3, 3.5);
      // After the blow it bounces back, turns over and lies on the road.
      hero.position.set(x - side - Math.min(fall, 1.1) * 2.6 - near * 10.5, Math.max(0.5, TIP + half + bob + fall * 5 - fall * fall * 17) - near * 5, 0.9 + Math.min(fall, 1.1) * 2.2 + near * 8);
      const flat = clamp(fall / 1.1);
      hero.rotation.set(-flat * 1.35, Math.sin(t * 1.3) * 0.1 * (1 - flat) - near * 0.9, flat * 6.1 + near * 0.15 - (fall ? 0 : 0.03 * Math.sin(t * 2)));
      hero.visible = !show;
      level.visible = !show && fall < 0.1;
      towers.forEach((q, i) => { q.g.scale.y = mix(0.25, 1, pop(t, 0.1 + i * 0.5, 0.7 + i * 0.5)); q.g.rotation.z = i === 5 && fall ? -0.05 * Math.exp(-fall * 2.5) * Math.sin(fall * 16) : 0; });
      chips.forEach((m, i) => { m.visible = fall > 0 && fall < 1.5; const [a, v] = [rnd(i) * 6.28, 1.5 + rnd(i + 50) * 4]; m.position.set(edge + Math.cos(a) * v * fall, TIP + 0.1 + (2 + rnd(i + 20) * 4) * fall - 8 * fall * fall, 1 + Math.sin(a) * v * fall); m.rotation.set(fall * 9 + i, fall * 7, 0); });
      next.forEach((m, i) => { m.visible = show; const g = pop(t, at[8] + 0.08 + i * 0.12, at[8] + 0.45 + i * 0.12); m.scale.setScalar((i === 1 ? 1.8 : 2.1) * g + 0.001); m.position.set(18 + (i % 2 ? 2.1 : -2.1), 19.9 - Math.floor(i / 2) * 3.3 + Math.sin(t * 4 + i) * 0.16, 4); m.rotation.set(-0.1, Math.sin(t * 2 + i) * 0.25, 0); });

      let eye: V;
      let aim: V;
      let fov = 42;
      if (s === 0) [eye, aim, fov] = [mixV([-33, 9, 18], [-30, 8.6, 17], u), mixV([0.6, 12.1, 0], [0.6, 12.1, 0], u), 46];
      else if (s === 1) [eye, aim] = [mixV([-30, 8.6, 17], [-3.5, 7, 17], ramp(u, 0, 0.5)), mixV([0.6, 12.1, 0], [0, 5.5, 0], ramp(u, 0, 0.5))];
      else if (s < 6) { const f = mix(at[s] ? towers[Math.max(0, s - 3)].x : 0, towers[s - 2].x, ramp(t, at[s], at[s] + 0.6)); [eye, aim] = [[f + mix(-4, 1.5, u), 11, 36.5], [f, 11.2, 0]]; }
      else if (s === 6) { const g = ramp(t, 18.35, 18.9); [eye, aim] = [mixV([towers[4].x - 3, 11, 36.5], [towers[4].x + 1.2, TIP + 0.5, 11.5], g), mixV([towers[4].x, 11.2, 0], [towers[4].x + 0.3, TIP + 0.55, 0], g)]; if (t < at[6] + 0.6) { const q = ramp(t, at[6], at[6] + 0.6); eye[0] -= (1 - q) * GAP; aim[0] -= (1 - q) * GAP; } }
      else if (t < HIT + 0.25) { const g = ramp(t, at[7], HIT); [eye, aim] = [mixV([towers[4].x + 1.2, TIP + 0.5, 11.5], [edge - 1, TIP + 0.9, 10], g), mixV([towers[4].x + 0.3, TIP + 0.55, 0], [edge + 0.5, TIP + 0.5, 0], g)]; }
      else if (!show) { const g = ramp(t, HIT + 0.25, HIT + 0.85); [eye, aim] = [mixV([edge - 1, TIP + 0.9, 10], [edge - 3, 11, 36.5], g), mixV([edge + 0.5, TIP + 0.5, 0], [edge, 10.4, 0], g)]; }
      else [eye, aim] = [[18 + mix(1, -0.6, u), 18.6, 21.5], [18, 18, 0]];
      shot(w.cam, 1, eye, eye, aim, aim, fov, fall > 0 && fall < 0.35 ? 0.22 : 0, t);
      w.light(EVENING, EVENING, 0, [aim[0], 7, 0], [9, 17, 15]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.26);

      title(c, t, at[1] - 0.1, 'INDIA TODAY VS', 'THE WORLD OF THE PAST', 180);
      const spot = (v: V) => w.spot(new Vector3(...v));
      if (s === 0) { const q = spot([hero.position.x, hero.position.y - half - 0.3, hero.position.z]); nameAt(c, q.x, q.y + 30, 'INDIA: 1.45 BILLION', 58, YELLOW); }
      if (s === 1 && t > at[1] + 0.5) { const g = 0.7 + 0.3 * pop(t, at[1] + 0.5, at[1] + 0.8); big(c, '1 TOWER =', 240, 100, '#ffffff', g); big(c, 'EVERYBODY ALIVE', 355, 104, YELLOW, g); }
      if (s >= 2 && !show) {
        const i = s - 2;
        const wins = i < 5;
        if (i < 5 || t > HIT || t > at[7]) counter(c, SAY[i], fall ? 'THE WORLD FINALLY WINS' : `THE WHOLE WORLD: ${mln(THEN[YEARS[i]])}`, 225, fall ? YELLOW : '#ffffff', W / 2, i ? 128 : 104);
        const text = ['EASY', '3x HIGHER', 'MORE THAN DOUBLE', 'STILL ABOVE IT', `ONLY ${mln(india.pop - THEN[1880])} ABOVE IT`][i];
        const a = at[s] + (i === 4 ? 1.5 : 0.75);
        if (wins && t > a) big(c, text, 402, i === 4 ? 76 : 80, GREEN, 0.7 + 0.3 * pop(t, a, a + 0.3));
        if (i === 5 && !fall) big(c, `${mln(THEN[1885] - india.pop)} TOO LOW`, 430, 88, RED, 1 + Math.sin(t * 10) * 0.03);
        if (fall) big(c, 'CRASH!', 450, 150, RED, 0.6 + 0.4 * pop(t, HIT, HIT + 0.25));
        if (i < 4) { const q = spot([towers[i].x, TIP, 1.5]); nameAt(c, 190, q.y - 88, 'INDIA', 56, YELLOW); nameAt(c, 190, q.y - 32, mln(india.pop), 42, '#ffe9a8'); }
      }
      if (show) { const g = 0.7 + 0.3 * pop(t, at[8], at[8] + 0.3); big(c, 'WHICH COUNTRY', 215, 104, '#ffffff', g); big(c, 'FLIES NEXT?', 335, 124, YELLOW, g); }
      confetti(c, fall ? 99 : t, 19.3, rnd, 90);
      flash(c, fall ? Math.max(0, 0.55 - fall * 3) : 0);
    },
  };
}
