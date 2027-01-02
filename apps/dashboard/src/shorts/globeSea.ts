import { CircleGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { clamp, frame, label, mix, pop, ramp, rnd, shot, stuff, World, W, type C2, type Fable, type Mood } from './fable';
import { countries, counter, DAY, land, nameAt, nr, plate, title, YELLOW, type Land } from './globe';

/** Every country as a tower as high as its highest mountain. The sea rises until one is left. Or two. */
const TOP: Mood = { ...DAY, top: '#03164a', low: '#3f86d8', halo: '#39506e', fog: '#5b9ada', sun: '#ffffff', power: 3.6 };
const UP = 21 / 8849;
/** The height of the sea in metres at a moment of the film. */
const LEVEL: [number, number][] = [[0, -60], [2.6, -8], [3.2, 0], [5.2, 9], [6.6, 60], [8.3, 176], [10, 420], [11, 740], [13.2, 905], [14.6, 1390], [16, 2260], [17.6, 4000], [19.4, 6050], [21, 6260], [22.6, 8300], [24, 8590], [25.2, 8640], [26.4, 8790], [30.5, 8815]];
export function sea(): Fable {
  const w = new World();
  const all = countries().sort((a, b) => b.high - a.high);
  const S = 1.5;
  const ground = new Mesh(new CircleGeometry(160, 48), stuff('#d9b98a', 1));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.1;
  ground.receiveShadow = true;
  w.scene.add(ground);
  const at = new Map<string, Vector3>();
  all.forEach((l, i) => {
    const h = Math.max(0.05, l.high * UP);
    // The highest in the middle, the low ones round them; the two winners stand next to each other in front.
    const r = i < 2 ? 0.85 : 1.42 * Math.sqrt(i + 1.4);
    const a = i < 2 ? i * Math.PI : i * 2.39996 + 0.6;
    const m = plate(l, { thick: h / S + 0.12, rim: l.high > 5000 ? '#eef2f8' : l.high > 2200 ? '#d3bfa2' : '#e3bd8a', bevel: 0.02 });
    m.scale.setScalar(S * Math.min(1, 1.75 / (S * Math.max(m.userData.w, m.userData.h))));
    m.scale.z = S;
    m.rotation.x = -Math.PI / 2;
    m.position.set(Math.cos(a) * r, h / 2 - 0.09, Math.sin(a) * r);
    at.set(l.id, new Vector3(m.position.x, h, m.position.z));
    w.scene.add(m);
  });
  const water = new Mesh(new PlaneGeometry(320, 320), new ShaderMaterial({
    transparent: true, uniforms: { t: { value: 0 }, high: { value: 0 } },
    vertexShader: 'varying vec3 p; void main(){ vec4 q=modelMatrix*vec4(position,1.); p=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }',
    fragmentShader: `varying vec3 p; uniform float t, high;
      float h(vec2 a){ float s=0.; float k=1.; for(int i=0;i<5;i++){ float f=float(i); vec2 d=vec2(cos(f*1.9+.4),sin(f*2.3+.9)); s+=sin(dot(a,d)*k*1.15+t*(1.1+f*.35)+f)*(.5/k); k*=1.75; } return s; }
      void main(){ vec2 e=vec2(.03,0.); float c=h(p.xz); vec3 n=normalize(vec3(-(h(p.xz+e.xy)-c)/e.x*.16,1.,-(h(p.xz+e.yx)-c)/e.x*.16));
        vec3 v=normalize(cameraPosition-p); float f=pow(1.-max(0.,dot(n,v)),4.);
        vec3 deep=mix(vec3(.0,.13,.33),vec3(.0,.05,.2),high); vec3 low=mix(vec3(.02,.42,.58),vec3(.02,.24,.5),high);
        vec3 col=mix(low,deep,clamp(.45-c*.55,0.,1.)); col=mix(col,vec3(.45,.75,1.),f*.8);
        float s=pow(max(0.,dot(reflect(-normalize(vec3(.42,.8,.5)),n),v)),420.); col+=vec3(1.,.95,.8)*s*.8; col+=vec3(.7,.9,1.)*smoothstep(.62,.95,c)*.07;
        gl_FragColor=vec4(col,.86+f*.12); }`,
  }));
  water.rotation.x = -Math.PI / 2;
  w.scene.add(water);

  const level = (t: number) => { let i = 1; while (i < LEVEL.length - 1 && t > LEVEL[i][0]) i++; const [a, b] = [LEVEL[i - 1], LEVEL[i]]; const k = clamp((t - a[0]) / (b[0] - a[0])); return mix(a[1], b[1], k); };
  /** The moment a country goes under. */
  const when = (l: Land) => { for (let t = 0; t < 30; t += 0.02) if (level(t) >= l.high) return t; return 99; };
  const gone = new Map(all.map((l) => [l.id, when(l)]));
  const g = (id: string) => gone.get(id)!;
  const cues: Fable['cues'] = [[0, 'rise', 0.8], [2.6, 'whoosh', 0.6], ...['mv', 'dk', 'nl', 'gb', 'au', 'us', 'in', 'pk'].flatMap((id): [number, string, number][] => [[g(id), 'whoosh', 0.7], [g(id) + 0.1, 'thud', 0.6]]), [6, 'whoosh', 0.5], [9, 'whoosh', 0.5], [18, 'rise', 0.7], [26.6, 'give'], [29, 'end']];
  const stops: { a: number; b: number; id: string; far: number; up: number }[] = [
    { a: 3.2, b: 6, id: 'mv', far: 4.2, up: 2.9 }, { a: 6, b: 9, id: 'dk', far: 4.6, up: 3.2 }, { a: 9, b: 13.4, id: 'nl', far: 5.6, up: 4 },
    { a: 13.4, b: 14.95, id: 'gb', far: 6, up: 4.4 }, { a: 14.95, b: 17, id: 'au', far: 6.6, up: 4.8 }, { a: 19.6, b: 21.6, id: 'us', far: 7, up: 5 }, { a: 23.2, b: 24.45, id: 'in', far: 7.4, up: 4.6 }, { a: 24.45, b: 25.7, id: 'pk', far: 7.4, up: 4.6 },
  ];
  return {
    dur: 30.5, lift: 26.6, cues, fun: true, capY: 1500,
    draw(t: number, c: C2) {
      w.cast.begin();
      w.cast.end();
      const m = level(t);
      const y = m * UP;
      const k = clamp(m / 8800);
      (water.material as ShaderMaterial).uniforms.t.value = t;
      (water.material as ShaderMaterial).uniforms.high.value = k;
      water.position.y = y + 0.02 * Math.sin(t * 2);
      const s = stops.find((x) => t >= x.a && t < x.b);
      if (s) {
        const p = at.get(s.id)!;
        const out = new Vector3(p.x, 0, p.z).normalize().multiplyScalar(s.far);
        const u = (t - s.a) / (s.b - s.a);
        shot(w.cam, u, [p.x + out.x + 1.4, p.y + s.up, p.z + out.z], [p.x + out.x * 0.78 + 0.5, p.y + s.up * 0.8, p.z + out.z * 0.78], [p.x, p.y - 0.25, p.z], [p.x, p.y - 0.1, p.z], 40);
      } else if (t < 3.2) shot(w.cam, t / 3.2, [-9, 37, 25], [-4, 33, 21], [0, 8.5, 0], [0, 7.5, 0], 46);
      else if (t < 19.6) shot(w.cam, (t - 17) / 2.6, [12, y + 13, 22], [7, y + 10, 17], [0, y + 1.6, 0], [0, y + 1.4, 0], 44);
      else if (t < 23.2) shot(w.cam, (t - 21.6) / 1.6, [-9, y + 9, 14], [-6, y + 7, 11], [0, y + 1, 0], [0, y + 1, 0], 42);
      else { const a = 0.35 + (t - 25.7) * 0.09; const d = mix(8.6, 6.6, ramp(t, 25.7, 28)); shot(w.cam, 1, [0, 0, 0], [Math.sin(a) * d, 21 + 4.4, Math.cos(a) * d], [0, 0, 0], [0, 20.8, 0], 40); }
      // The sun stands on the open side, so no tower throws its shadow over the country we look at.
      const p0 = s ? at.get(s.id)! : null;
      const side = p0 ? new Vector3(p0.x, 0, p0.z).normalize() : new Vector3(0.6, 0, 0.8);
      w.light(DAY, TOP, k, p0 ? [p0.x, p0.y, p0.z] : [0, Math.max(9, y), 0], [side.x * 9 + 3, 14, side.z * 9]);
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      title(c, t, 2.7, 'WHICH COUNTRY', 'DROWNS LAST?', 290);
      if (t > 2.7) counter(c, `${nr(Math.max(0, m))} M`, `${all.filter((l) => l.high > m).length} COUNTRIES LEFT`, 260, t > 26.4 ? YELLOW : '#ffffff', W / 2, 132);
      const tag = (id: string, txt: string, px = 84) => {
        const p = at.get(id)!;
        const q = w.spot(p.clone().add(new Vector3(0, 0.75, 0)));
        const dead = t > g(id);
        if (q.seen) nameAt(c, q.x, q.y, txt, px * (dead ? 1 + 0.18 * (1 - pop(t, g(id), g(id) + 0.4)) : 1), dead ? '#ff6b6b' : '#ffffff', 540);
      };
      if (s) tag(s.id, land(s.id).name.toUpperCase());
      if (s && t > g(s.id)) for (let i = 0; i < 26; i++) {
        const u = t - g(s.id) - rnd(i) * 0.5;
        if (u < 0 || u > 1.1) continue;
        const p = at.get(s.id)!;
        const q = w.spot(new Vector3(p.x + (rnd(i + 7) - 0.5) * 1.5, y + 0.04, p.z + (rnd(i + 8) - 0.5) * 1.3));
        c.strokeStyle = `rgb(255 255 255 / ${(1.1 - u) * 0.8})`;
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(q.x, q.y - u * 30, 8 + u * 34, 5 + u * 20, 0, 0, 7);
        c.stroke();
      }
      if (t >= 11.2 && t < 13.2) label(c, 'MOUNT SCENERY, CARIBBEAN', W / 2, 1345, 56, YELLOW);
      if (t >= 25.7) { tag('np', 'NEPAL', 78); tag('cn', 'CHINA', 78); if (t > 26.7) label(c, 'MOUNT EVEREST: 8,849 M', W / 2, 1360, 56 * (0.7 + 0.3 * pop(t, 26.7, 27)), YELLOW); }
    },
  };
}
