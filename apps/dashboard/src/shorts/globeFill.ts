import { BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, SRGBColorSpace, Vector2 } from 'three';
import { clamp, frame, label, mix, pop, ramp, rnd, shot, stuff, World, W, type C2, type Fable } from './fable';
import { confetti, counter, DAY, flags, LANDS, land, nr, plate, title, YELLOW } from './globe';

/** Outline of Africa and Madagascar in km, on a map with true surfaces; made from the same map data as the plates. */
const AFRICA: [number, number][][] = [[[179,-4017],[441,-3941],[653,-3959],[767,-3917],[855,-3907],[971,-3841],[1201,-3651],[1361,-3433],[1463,-3353],[1523,-3175],[1513,-3091],[1537,-3049],[1755,-2959],[1799,-2919],[1835,-2697],[1771,-2471],[1879,-2355],[1959,-2309],[2079,-2191],[2349,-2055],[2431,-1955],[2463,-1869],[2443,-1743],[2461,-1409],[2379,-1303],[2349,-1207],[2363,-909],[2323,-831],[2333,-779],[2469,-523],[2587,-417],[2733,-213],[2887,-59],[3091,87],[3283,315],[3365,457],[3547,877],[3557,951],[3593,1025],[3571,1163],[3551,1185],[3517,1183],[3467,1139],[3355,1097],[3347,881],[3297,777],[3237,725],[3171,721],[3025,757],[2839,823],[2775,871],[2689,991],[2727,1087],[2737,1211],[2507,1429],[2377,1495],[2383,1561],[2313,1561],[2287,1587],[2217,1769],[2053,1927],[2009,2167],[1945,2267],[1827,2373],[1813,2475],[1633,2725],[1573,2859],[1637,2899],[1667,3081],[1583,3245],[1409,3231],[1281,3275],[1075,3193],[883,3249],[729,3263],[657,3303],[543,3315],[467,3379],[367,3399],[263,3363],[225,3331],[193,3279],[191,3169],[147,3129],[97,3121],[-43,3191],[-219,3239],[-287,3339],[-407,3387],[-561,3401],[-625,3435],[-675,3495],[-721,3487],[-751,3505],[-751,3537],[-657,3653],[-699,3745],[-647,3821],[-751,3867],[-905,3837],[-1091,3849],[-1181,3825],[-1293,3855],[-1533,3829],[-1897,3689],[-1979,3721],[-2117,3721],[-2193,3791],[-2219,3787],[-2355,3615],[-2529,3537],[-2607,3475],[-2701,3331],[-2713,3203],[-2789,3111],[-2933,3017],[-3079,2981],[-3167,2859],[-3249,2815],[-3337,2651],[-3419,2579],[-3591,2345],[-3623,2241],[-3563,2135],[-3595,2049],[-3577,1981],[-3585,1849],[-3677,1619],[-3759,1515],[-3711,1427],[-3729,1269],[-3687,1199],[-3689,1151],[-3539,1053],[-3407,877],[-3349,665],[-3267,625],[-3083,487],[-3007,395],[-2905,329],[-2799,293],[-2619,365],[-2433,389],[-2195,333],[-1967,427],[-1903,433],[-1823,479],[-1533,497],[-1489,485],[-1431,431],[-1379,315],[-1337,273],[-1287,263],[-1183,287],[-1041,289],[-901,149],[-913,17],[-949,-79],[-955,-221],[-1015,-329],[-893,-529],[-717,-703],[-651,-805],[-609,-945],[-517,-1133],[-543,-1247],[-455,-1463],[-481,-1577],[-583,-1699],[-617,-1791],[-671,-1981],[-669,-2195],[-385,-2681],[-365,-2885],[-287,-3185],[-259,-3255],[-133,-3395],[-73,-3545],[5,-3677],[27,-3759],[1,-3835],[37,-3897],[41,-3949]],[[2773,-3093],[2941,-3053],[3003,-3003],[3321,-2299],[3353,-2163],[3465,-1981],[3451,-1771],[3417,-1651],[3375,-1601],[3337,-1671],[3321,-1711],[3229,-1769],[3211,-1825],[3139,-1921],[3027,-1991],[2863,-2051],[2773,-2185],[2789,-2455],[2777,-2497],[2665,-2637],[2639,-2723],[2663,-2993],[2685,-3041]]];
/** The 54 countries together, in square km (Wikipedia). */
const AREA = 30049078;
/** `a` the country comes, `b` its last drop is in. Two colours of the flag for the stream. */
const POUR: [id: string, txt: string, a: number, b: number, c1: string, c2: string][] = [
  ['us', 'USA', 2.7, 6.2, '#c8203a', '#ffffff'], ['cn', 'CHINA', 6.7, 8.9, '#e5261f', '#ffd60a'], ['in', 'INDIA', 9.1, 11.4, '#ff9933', '#138808'],
  ['mx', 'MEXICO', 12.34, 12.95, '#0b7a4b', '#ffffff'], ['jp', 'JAPAN', 12.89, 13.42, '#ffffff', '#d3123a'], ['de', 'GERMANY', 13.38, 14.02, '#ffce00', '#dd1111'], ['gb', 'THE UK', 13.98, 14.57, '#21409a', '#d3123a'],
  ['fr', 'FRANCE', 14.53, 15.12, '#2147a8', '#ffffff'], ['es', 'SPAIN', 15.08, 15.6, '#d3123a', '#ffc400'], ['it', 'ITALY', 15.57, 16.1, '#0f9246', '#ffffff'],
  ['ar', 'ARGENTINA', 16.12, 16.95, '#74acdf', '#ffffff'], ['se', 'SWEDEN', 16.9, 17.6, '#1f6fb5', '#ffd60a'], ['gr', 'GREECE', 17.55, 19.45, '#2a6fd0', '#ffffff'],
];
const FULL = 19.5;
const K = 1 / 900;
const PX = 1024;

/** Africa as a glass tank. Countries melt and run in; the level is right to the square kilometre. */
export function fillafrica(): Fable {
  const w = new World();
  const floor = new Mesh(new CircleGeometry(90, 64), stuff('#e7b877', 0.7));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -5.05;
  floor.receiveShadow = true;
  w.scene.add(floor);
  for (let i = 0; i < 14; i++) { const h = new Mesh(new CylinderGeometry(0, 8 + rnd(i) * 8, 5 + rnd(i + 4) * 7, 5), stuff(['#c98f5c', '#b97c50', '#d8a26c'][i % 3], 1)); h.position.set(-58 + i * 9, -3, -46 - rnd(i + 9) * 16); w.scene.add(h); }

  const pts = AFRICA.flat();
  const [x0, x1, y0, y1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const size = Math.max(x1 - x0, y1 - y0);
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const tank = new Group();
  w.scene.add(tank);
  const outline = AFRICA.map((r) => r.map(([x, y]) => new Vector2((x - mx) * K, (y - my) * K)));
  const shapes = outline.map((r) => new Shape(r));
  const gold = new MeshStandardMaterial({ color: '#e9b03c', roughness: 0.28, metalness: 0.7, side: 2 });
  const rear = new Mesh(new ExtrudeGeometry(shapes, { depth: 0.12, bevelEnabled: false }), new MeshStandardMaterial({ color: '#123057', roughness: 0.5 }));
  rear.position.z = -0.62;
  rear.castShadow = rear.receiveShadow = true;
  tank.add(rear);
  // The rim: a wall that follows the coast.
  for (const r of outline) {
    const pos: number[] = [];
    r.forEach((p, i) => { const q = r[(i + 1) % r.length]; for (const [v, z] of [[p, -0.6], [q, -0.6], [q, 0.5], [p, -0.6], [q, 0.5], [p, 0.5]] as const) pos.push(v.x, v.y, z); });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new Mesh(g, gold);
    m.castShadow = true;
    tank.add(m);
    for (const [i, p] of r.entries()) { const q = r[(i + 1) % r.length]; const len = p.distanceTo(q); const e = new Mesh(new CylinderGeometry(0.055, 0.055, len + 0.05, 7), gold); e.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, 0.5); e.rotation.z = Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 2; tank.add(e); }
  }
  // The fluid is a drawing that is laid in the tank, just behind the rim.
  const can = document.createElement('canvas');
  can.width = can.height = PX;
  const d = can.getContext('2d')!;
  const at = ([x, y]: [number, number]) => [((x - mx) / size + 0.5) * PX, (0.5 - (y - my) / size) * PX];
  const coast = new Path2D();
  for (const r of AFRICA) { r.forEach((p, i) => { const [x, y] = at(p); if (i) coast.lineTo(x, y); else coast.moveTo(x, y); }); coast.closePath(); }
  d.fill(coast);
  const seen = d.getImageData(0, 0, PX, PX).data;
  // How much land lies below every line, so a surface becomes a level.
  const below: number[] = new Array(PX + 1).fill(0);
  for (let y = PX - 1; y >= 0; y--) { let n = 0; for (let x = 0; x < PX; x++) n += seen[(y * PX + x) * 4 + 3] / 255; below[y] = below[y + 1] + n; }
  const level = (share: number) => { const want = Math.min(1, share) * below[0]; let [a, b] = [0, PX]; while (b - a > 1) { const m = (a + b) >> 1; if (below[m] >= want) a = m; else b = m; } return a + (below[a] - want) / Math.max(1, below[a] - below[a + 1]); };
  const skin = new CanvasTexture(can);
  skin.colorSpace = SRGBColorSpace;
  skin.anisotropy = 8;
  const g = new ShapeGeometry(shapes);
  const p = g.getAttribute('position');
  g.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [p.getX(i) / K / size + 0.5, p.getY(i) / K / size + 0.5]).flat(), 2));
  const fluid = new Mesh(g, new MeshStandardMaterial({ map: skin, transparent: true, roughness: 0.22, metalness: 0.02 }));
  fluid.position.z = 0.3;
  fluid.receiveShadow = true;
  tank.add(fluid);

  const pours = POUR.map(([id, txt, a, b, c1, c2]) => {
    const l = land(id);
    const m = plate(l, { k: K, thick: 0.22, rim: '#fff4dc' });
    w.scene.add(m);
    return { id, txt, a, b, l, m, cols: [c1, c2].map((x) => stuff(x, 0.25)), n: LANDS.indexOf(l) };
  });
  const stream = [0, 1].map(() => { const m = new Mesh(new CylinderGeometry(1, 1, 1, 14), pours[0].cols[0]); m.castShadow = true; w.scene.add(m); return m; });
  const drops = Array.from({ length: 16 }, () => { const m = new Mesh(new BoxGeometry(0.13, 0.13, 0.13), pours[0].cols[0]); w.scene.add(m); return m; });
  const img = flags().image as HTMLImageElement;
  const [cw, ch] = [img.width / 14, img.height / 14];

  const cues: Fable['cues'] = [[0.1, 'whoosh', 0.7], ...pours.flatMap((x): [number, string, number][] => [[x.a, 'whoosh', x.b - x.a > 1 ? 0.9 : 0.5], [x.a + (x.b - x.a) * 0.45, 'pop', 0.7]]), [6.2, 'no', 0.5], [11.5, 'no', 0.5], [18.2, 'rise', 0.7], [FULL, 'thud', 1.2], [FULL + 0.3, 'give'], [24.1, 'thud', 1.3], [25, 'end']];
  return {
    dur: 25.7, lift: FULL + 0.3, cues, fun: true, capY: 1560,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      const tops: number[] = [];
      let sum = 0;
      let now: (typeof pours)[0] | undefined;
      for (const x of pours) {
        const k = clamp((t - x.a - (x.b - x.a) * 0.3) / ((x.b - x.a) * 0.7));
        sum += x.l.area * k * (2 - k);
        tops.push(level(sum / AREA));
        if (t >= x.a && t < x.b) now = x;
      }
      // Draw from the last country down to the first; each one covers what lies under its own surface.
      d.clearRect(0, 0, PX, PX);
      for (let i = pours.length - 1; i >= 0; i--) {
        const x = pours[i];
        const low = i ? tops[i - 1] : PX;
        const h = low - tops[i];
        if (h < 0.4) continue;
        const busy = x === now ? 9 : 3.2;
        d.save();
        d.beginPath();
        d.moveTo(0, PX);
        for (let u = 0; u <= PX; u += 16) d.lineTo(u, tops[i] + (Math.sin(u / 47 + t * 5 + i) + Math.sin(u / 23 - t * 4)) * busy * 0.5);
        d.lineTo(PX, PX);
        d.clip();
        const th = Math.max(h + 14, 34);
        const tw = (th * cw) / ch;
        for (let u = PX * 0.56 - tw / 2 - Math.ceil((PX * 0.56) / tw) * tw; u < PX; u += tw) d.drawImage(img, (x.n % 14) * cw + 5, Math.floor(x.n / 14) * ch + 5, cw - 10, ch - 10, u, tops[i] - 7, tw + 1, th);
        d.lineWidth = 7;
        d.strokeStyle = 'rgb(255 255 255 / 0.6)';
        d.beginPath();
        for (let u = 0; u <= PX; u += 16) { const y = tops[i] + 4 + (Math.sin(u / 47 + t * 5 + i) + Math.sin(u / 23 - t * 4)) * busy * 0.5; if (u) d.lineTo(u, y); else d.moveTo(u, y); }
        d.stroke();
        d.restore();
      }
      skin.needsUpdate = true;
      // At the end Africa first looks as small as on many maps, and then grows to what it is.
      const grow = t < 22.8 ? 1 : t < 24.1 ? mix(1, 0.42, ramp(t, 22.8, 23.3)) : mix(0.42, 1.06, pop(t, 24.1, 24.5));
      tank.scale.setScalar(grow);
      tank.rotation.y = Math.sin(t * 0.5) * 0.12;
      tank.position.y = -0.4;

      const H = 5.7;
      pours.forEach((x, i) => {
        const u = (t - x.a) / (x.b - x.a);
        const wait = i < 3 && t < 2.7;
        x.m.visible = wait || (u > 0 && u < 1);
        const melt = clamp((u - 0.3) / 0.7);
        const s = wait ? 0.5 : Math.max(0.02, 1 - melt) ** 0.6 * (x.b - x.a < 1.1 ? 1.5 : 1);
        x.m.scale.setScalar(s);
        x.m.position.set(wait ? (i - 1) * 2.7 : Math.sin(t * 30) * 0.03 * melt, wait ? 5.25 + Math.sin(t * 3 + i) * 0.12 : H + 0.2 + (i < 3 ? 0 : (1 - pop(u, 0, 0.25)) * 5), 1);
        if (i < 3 && !wait && u > 0) { const q = ramp(u, 0, 0.16); x.m.position.x += (1 - q) * (i - 1) * 2.7 + (t > 6 ? (1 - q) * 7 : 0); }
        x.m.rotation.set(-0.15 - melt * 0.5, Math.sin(t * 1.5) * 0.15, melt * 0.35);
      });
      const u = now ? (t - now.a) / (now.b - now.a) : 0;
      const run = now && u > 0.26 && u < 0.98;
      const top = (tops.reduce((a, b) => Math.min(a, b), PX));
      const yFluid = (0.5 - top / PX) * size * K - 0.4;
      stream.forEach((m, i) => {
        m.visible = !!run;
        if (!run) return;
        m.material = now!.cols[i];
        const end = mix(H, yFluid, clamp((u - 0.26) / 0.1));
        const thick = (now!.l.area > 2e6 ? 0.34 : 0.2) * (1 + Math.sin(t * 22 + i) * 0.12);
        m.scale.set(thick, Math.max(0.1, H - end), thick);
        m.position.set((i ? 0.2 : -0.2) + Math.sin(t * 9 + i * 3) * 0.06, (H + end) / 2, 0.62 + i * 0.1);
      });
      drops.forEach((m, i) => {
        m.visible = !!run && u > 0.36;
        if (!m.visible) return;
        m.material = now!.cols[i % 2];
        const v = (t * 2.2 + rnd(i)) % 1;
        m.position.set((rnd(i + 40) - 0.5) * 4.4 * v, yFluid + 0.1 + v * 2.4 * rnd(i + 9) * 2 - v * v * 3.4, 0.7 + rnd(i + 3) * 0.6);
        m.scale.setScalar(1.3 - v);
      });

      const shake = (t > FULL && t < FULL + 0.3) || (t > 24.1 && t < 24.4) ? 0.12 : 0;
      if (t < 2.7) shot(w.cam, t / 2.7, [1.6, 1.9, 28.4], [0, 1.7, 27.4], [0, 1.5, 0], [0, 1.5, 0], 38, 0, t);
      else if (t < 12.3) shot(w.cam, (t - 2.7) / 9.6, [-1.8, 2, 27.6], [1.8, 1.8, 26.6], [0, 1.6, 0], [0, 1.6, 0], 38, 0, t);
      else if (t < 20) shot(w.cam, (t - 12.3) / 7.7, [2.4, 3.6, 25.4], [-1.6, 3.2, 24.2], [0, 1.9, 0], [0, 1.9, 0], 38, shake, t);
      else shot(w.cam, (t - 20) / 5.7, [0, 0.6, 24.6], [0, 0.4, 23.4], [0, 0.6, 0], [0, 0.4, 0], 38, shake, t);
      w.light(DAY, DAY, 0, [0, 1, 0], [7, 13, 15]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.26);

      title(c, t, 2.6, 'HOW MANY COUNTRIES', 'FIT IN AFRICA?', 215);
      const n = pours.filter((x) => t >= x.b - 0.1).length;
      if (t >= 2.7 && t < 22.8) {
        const done = t > FULL;
        counter(c, `${Math.round((sum / AREA) * 100)}% FULL`, done ? '13 COUNTRIES INSIDE AFRICA' : now ? `${now.txt}: ${nr(now.l.area)} KM²` : `${n} ${n === 1 ? 'COUNTRY' : 'COUNTRIES'} INSIDE`, 230, done ? YELLOW : '#ffffff', W / 2, 120 * (done ? 1 + 0.2 * (1 - pop(t, FULL, FULL + 0.4)) : 1));
      }
      if (t >= 22.8) { const big = t > 24.1; label(c, big ? 'REAL AFRICA' : 'AFRICA ON MANY MAPS', W / 2, 260, (big ? 126 : 82) * (0.7 + 0.3 * pop(t, big ? 24.1 : 22.8, big ? 24.5 : 23.1)), big ? YELLOW : '#ffffff'); }
      confetti(c, t, FULL + 0.1, rnd);
    },
  };
}
