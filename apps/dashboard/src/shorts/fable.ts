import { ACESFilmicToneMapping, AmbientLight, BackSide, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, Fog, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, PCFSoftShadowMap, PerspectiveCamera, PointLight, Quaternion, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * Stories without a voice: round 3D figures, real light, big crowds, and almost no words. Everything follows from the
 * time alone, so a film is drawn picture by picture and comes out the same every time.
 */
export const W = 1080;
export const H = 1920;
export const TAU = Math.PI * 2;
export type V = [number, number, number];
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ramp = (x: number, a: number, b: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const mixV = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** Goes a little too far and comes back, like a spring. */
export const pop = (x: number, a: number, b: number) => { const k = clamp((x - a) / (b - a)); return k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
export const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export type Face = 'calm' | 'sad' | 'happy' | 'scared' | 'angry' | 'shut' | 'cry' | 'cold' | 'glad' | 'smug';
const FACES: Face[] = ['calm', 'sad', 'happy', 'scared', 'angry', 'shut', 'cry', 'cold', 'glad', 'smug'];
const drawFace = (f: Face) => {
  const el = document.createElement('canvas');
  el.width = el.height = 512;
  const c = el.getContext('2d')!;
  c.scale(2, 2);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = '#0b0913';
  const arc = (x: number, y: number, r: number, a: number, b: number, w = 9) => { c.beginPath(); c.arc(x, y, r, a * Math.PI, b * Math.PI); c.lineWidth = w; c.stroke(); };
  const stroke = (pts: number[][], w = 9) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineWidth = w; c.stroke(); };
  for (const s of [-1, 1]) {
    const x = 128 + s * 42;
    if (f === 'shut' || f === 'glad') arc(x, f === 'glad' ? 122 : 106, 19, f === 'glad' ? 1.12 : 0.12, f === 'glad' ? 1.88 : 0.88);
    else {
      const [rx, ry] = f === 'scared' ? [23, 31] : f === 'cold' || f === 'smug' ? [15, 19] : [19, 27];
      if (f === 'scared') { c.fillStyle = '#e9ecf6'; c.beginPath(); c.ellipse(x, 112, rx + 5, ry + 5, 0, 0, TAU); c.fill(); c.lineWidth = 7; c.stroke(); c.fillStyle = '#0b0913'; c.beginPath(); c.arc(x, 112, 12, 0, TAU); c.fill(); }
      else { c.beginPath(); c.ellipse(x, 114, rx, ry, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 6, 104, 7, 0, TAU); c.fill(); if (f === 'cry' || f === 'sad') { c.beginPath(); c.arc(x - 6, 124, 5, 0, TAU); c.fill(); } c.fillStyle = '#0b0913'; }
      if (f === 'cold' || f === 'smug') stroke([[x - 24, 96], [x + 24, 96]], 10);
    }
    if (f === 'sad' || f === 'cry' || f === 'scared') stroke([[x - s * 18, 54], [x + s * 20, 76]], 9);
    if (f === 'angry') stroke([[x - s * 20, 88], [x + s * 22, 66]], 11);
    if (f === 'cry') { c.fillStyle = '#59c1ff'; c.beginPath(); c.ellipse(x + s * 10, 164, 8, 15, 0, 0, TAU); c.fill(); c.fillStyle = '#0b0913'; }
  }
  if (f === 'happy' || f === 'glad') { c.beginPath(); c.arc(128, 158, 27, 0, Math.PI); c.closePath(); c.fill(); c.fillStyle = '#ff7d8c'; c.beginPath(); c.ellipse(128, 178, 14, 7, 0, 0, TAU); c.fill(); }
  else if (f === 'sad' || f === 'cry') arc(128, 190, 19, 1.2, 1.8);
  else if (f === 'scared') { c.beginPath(); c.ellipse(128, 176, 13, 17, 0, 0, TAU); c.fill(); }
  else if (f === 'angry') arc(128, 190, 24, 1.2, 1.8, 10);
  else if (f === 'smug') arc(136, 154, 24, 0.1, 0.62);
  else if (f === 'cold') stroke([[110, 170], [146, 170]]);
  else if (f === 'calm') arc(128, 160, 14, 0.15, 0.85, 8);
  const map = new CanvasTexture(el);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};

export interface Pose {
  at: V;
  /** Which way it looks, in radians; 0 is towards the camera side (+z). */
  turn?: number;
  size?: number;
  /** A child has a bigger head. */
  child?: number;
  col: string;
  /** Above 1 the figure gives light. */
  glow?: number;
  face?: Face;
  lean?: number;
  side?: number;
  sink?: number;
  /** Left and right foot from the middle of the ground: sideways, up, forwards. */
  feet?: [V, V];
  /** Left and right hand from the shoulder. */
  hands?: [V, V];
  /** Turn, nod and tilt of the head. */
  head?: V;
  scarf?: string;
  hat?: string;
  cane?: boolean;
  beard?: string;
  hair?: string;
  skirt?: string;
  t?: number;
}
const UP = new Vector3(0, 1, 0);
const HANDS: [V, V] = [[-0.07, -0.58, 0.04], [0.07, -0.58, 0.04]];
const FEET: [V, V] = [[-0.09, 0, 0], [0.09, 0, 0]];
/** Feet, hands and height for someone who walks; phase 1 is two steps. */
export const walk = (phase: number, big = 1): Pick<Pose, 'feet' | 'hands' | 'sink'> => {
  const leg = (o: number, x: number): V => { const a = (phase + o) * TAU; return [x, Math.max(0, -Math.sin(a)) * 0.17 * big, Math.cos(a) * 0.3 * big]; };
  const arm = (o: number, x: number): V => { const a = Math.cos((phase + o) * TAU); return [x, -0.54 + Math.abs(a) * 0.05, -a * 0.28 * big]; };
  return { feet: [leg(0, -0.07), leg(0.5, 0.07)], hands: [arm(0, -0.08), arm(0.5, 0.08)], sink: 0.035 * big + 0.03 * Math.cos(phase * 2 * TAU) * big };
};
/** Running: longer steps, bent arms. */
export const run = (phase: number): Pick<Pose, 'feet' | 'hands' | 'sink' | 'lean'> => {
  const w = walk(phase, 1.75);
  const arm = (o: number, x: number): V => { const a = Math.cos((phase + o) * TAU); return [x, -0.28 + a * 0.08, 0.16 - a * 0.3]; };
  return { feet: w.feet, hands: [arm(0, -0.1), arm(0.5, 0.1)], sink: 0.06 + 0.05 * Math.cos(phase * 2 * TAU), lean: 0.3 };
};

/** Draws every figure and prop out of two shapes, so hundreds of people cost only a few drawing calls. */
export class Cast {
  private parts: Record<'c' | 's', { solid: InstancedMesh; ink: InstancedMesh; n: number }>;
  private faces = {} as Record<Face, InstancedMesh>;
  /** Every head of this picture, so words can hide behind somebody. */
  skulls: { p: Vector3; r: number }[] = [];
  private m = new Matrix4();
  private q = new Quaternion();
  private k = new Color();
  constructor(to: Object3D, max = 9000) {
    const make = (geo: CylinderGeometry | SphereGeometry) => {
      const solid = new InstancedMesh(geo, new MeshStandardMaterial({ roughness: 0.55, metalness: 0 }), max);
      const ink = new InstancedMesh(geo, new MeshBasicMaterial({ color: '#07060d', side: BackSide }), max);
      for (const x of [solid, ink]) { x.instanceMatrix.setUsage(DynamicDrawUsage); x.frustumCulled = false; to.add(x); }
      solid.setColorAt(0, this.k);
      solid.castShadow = solid.receiveShadow = true;
      return { solid, ink, n: 0 };
    };
    this.parts = { c: make(new CylinderGeometry(1, 1, 1, 14, 1)), s: make(new SphereGeometry(1, 22, 16)) };
    const patch = new SphereGeometry(1.012, 20, 20, Math.PI / 2 - 0.92, 1.84, Math.PI / 2 - 0.92, 1.84);
    for (const f of FACES) {
      const x = new InstancedMesh(patch, new MeshBasicMaterial({ map: drawFace(f), transparent: true, depthWrite: false, toneMapped: false }), 500);
      x.frustumCulled = false;
      x.renderOrder = 2;
      to.add(x);
      this.faces[f] = x;
    }
  }
  begin() { this.skulls = []; for (const p of Object.values(this.parts)) p.n = 0; for (const f of FACES) this.faces[f].count = 0; }
  end() {
    for (const p of Object.values(this.parts)) { p.solid.count = p.ink.count = p.n; p.solid.instanceMatrix.needsUpdate = p.ink.instanceMatrix.needsUpdate = true; p.solid.instanceColor!.needsUpdate = true; }
    for (const f of FACES) this.faces[f].instanceMatrix.needsUpdate = true;
  }
  private put(kind: 'c' | 's', at: Vector3, q: Quaternion, size: Vector3, col: string, glow: number, ink: number) {
    const p = this.parts[kind];
    const i = p.n++;
    p.solid.setMatrixAt(i, this.m.compose(at, q, size));
    p.solid.setColorAt(i, this.k.set(col).multiplyScalar(glow));
    const o = size.clone().addScalar(ink);
    if (kind === 'c') o.y = size.y;
    if (!ink) o.setScalar(0);
    p.ink.setMatrixAt(i, this.m.compose(at, q, o));
  }
  /** A round bar between two points. */
  seg(a: Vector3, b: Vector3, r: number, col: string, glow = 1, ink = 0.018) {
    const d = b.clone().sub(a);
    const l = Math.max(1e-5, d.length());
    this.q.setFromUnitVectors(UP, d.divideScalar(l));
    this.put('c', a.clone().lerp(b, 0.5), this.q, new Vector3(r, l, r), col, glow, ink);
  }
  ball(p: Vector3, r: number | V, col: string, glow = 1, ink = 0.018, q = new Quaternion()) {
    this.put('s', p, q, typeof r === 'number' ? new Vector3(r, r, r) : new Vector3(...r), col, glow, ink);
  }
  limb(a: Vector3, mid: Vector3, b: Vector3, r: number, col: string, glow: number, ink: number) {
    this.seg(a, mid, r, col, glow, ink); this.seg(mid, b, r, col, glow, ink); this.ball(mid, r, col, glow, ink); this.ball(b, r * 1.25, col, glow, ink); this.ball(a, r, col, glow, ink);
  }
  /** Places a person and gives back the points of the head and hands. */
  person(p: Pose) {
    const { size = 1, child = 0, col, glow = 1, sink = 0, lean = 0, side = 0, feet = FEET, hands = HANDS, head = [0, 0, 0], t = 0 } = p;
    const s = size * mix(1, 0.62, child);
    const ink = 0.02 * mix(1, 0.85, child);
    const turn = new Quaternion().setFromAxisAngle(UP, p.turn ?? 0);
    const base = new Vector3(...p.at);
    const to = (v: Vector3) => v.multiplyScalar(s).applyQuaternion(turn).add(base);
    const hip = new Vector3(0, 0.84 - sink, 0);
    const dir = new Vector3(Math.sin(side), Math.cos(lean) * Math.cos(side), Math.sin(lean)).normalize();
    const chest = hip.clone().addScaledVector(dir, 0.55);
    const r = mix(0.25, 0.34, child);
    const skull = chest.clone().addScaledVector(dir, r + 0.02);
    const joint = (a: Vector3, b: Vector3, bone: number, pole: V) => {
      const d = b.clone().sub(a);
      const l = d.length();
      if (l > bone * 1.998) { b.copy(a).addScaledVector(d, (bone * 1.998) / l); d.copy(b).sub(a); }
      const h = Math.sqrt(Math.max(0, bone * bone - d.lengthSq() / 4));
      const o = new Vector3(...pole);
      o.addScaledVector(d, -o.dot(d) / Math.max(1e-6, d.lengthSq())).normalize();
      return a.clone().addScaledVector(d, 0.5).addScaledVector(o, h);
    };
    const palms: Vector3[] = [];
    for (const i of [0, 1]) {
      const x = i ? 1 : -1;
      const a = hip.clone().add(new Vector3(x * 0.055, 0, 0));
      const f = new Vector3(feet[i][0], feet[i][1] + 0.05, feet[i][2]);
      const knee = joint(a, f, 0.42, [x * 0.12, 0, 1]);
      const toe = f.clone().add(new Vector3(0, -0.012, 0.1));
      this.limb(to(a), to(knee), to(f.clone()), 0.058 * s, col, glow, ink * s);
      this.seg(to(f.clone()), to(toe.clone()), 0.056 * s, col, glow, ink * s);
      this.ball(to(toe), 0.056 * s, col, glow, ink * s);
      const sh = chest.clone().addScaledVector(dir, -0.07).add(new Vector3(x * 0.1, 0, 0));
      const hand = sh.clone().add(new Vector3(...hands[i]));
      const elbow = joint(sh, hand, 0.31, [x * 0.45, -0.25, -1]);
      this.limb(to(sh), to(elbow), to(hand), 0.05 * s, col, glow, ink * s);
      palms.push(hand);
    }
    const [hw, cw] = [to(hip.clone()), to(chest.clone())];
    this.seg(hw, cw, 0.1 * s, col, glow, ink * s);
    this.ball(hw, 0.1 * s, col, glow, ink * s);
    this.ball(cw, 0.1 * s, col, glow, ink * s);
    if (p.skirt) for (let i = 0; i < 5; i++) this.ball(to(new Vector3(0, 0.95 - sink - i * 0.07, 0)), [(0.11 + i * 0.03) * s, 0.11 * s, (0.11 + i * 0.03) * s], p.skirt, glow, i === 4 ? ink * s : 0);
    const hq = turn.clone().multiply(new Quaternion().setFromAxisAngle(UP, head[0])).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), head[1] + lean * 0.4)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), head[2]));
    const top = to(skull.clone());
    const R = r * s;
    this.skulls.push({ p: top, r: R });
    this.ball(top, R, col, glow, ink * 1.25 * s, hq);
    const on = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(R).applyQuaternion(hq).add(top);
    if (p.face) { const f = this.faces[p.face]; if (f.count < 500) f.setMatrixAt(f.count++, this.m.compose(top, hq, new Vector3(R, R, R))); }
    if (p.hair) for (let i = 0; i < 7; i++) { const a = -1.5 + i * 0.5; this.ball(on(Math.sin(a) * 0.72, 0.66 + Math.cos(a) * 0.14, -0.3), R * 0.42, p.hair, 1, ink * s * 0.6); }
    if (p.beard) for (const [x, y, z, q] of [[-0.42, -0.6, 0.62, 0.26], [0, -0.78, 0.66, 0.34], [0.42, -0.6, 0.62, 0.26], [0, -1.05, 0.6, 0.24]]) this.ball(on(x, y, z), R * q, p.beard, glow, ink * s * 0.6);
    if (p.hat) { this.seg(on(0, 0.72, 0), on(0, 1.75, 0), R * 0.72, p.hat, 1, ink * s); this.ball(on(0, 0.74, 0), [R * 1.2, R * 0.09, R * 1.2], p.hat, 1, ink * s, hq); this.seg(on(0, 0.82, 0), on(0, 1.04, 0), R * 0.755, '#ffc62e', 1.2, 0); this.ball(on(0, 1.75, 0), [R * 0.72, R * 0.04, R * 0.72], p.hat, 1, ink * s, hq); }
    if (p.scarf) {
      const n = chest.clone().addScaledVector(dir, 0.035);
      this.ball(to(n.clone()), [0.17 * s, 0.075 * s, 0.17 * s], p.scarf, 1.15, ink * s, turn);
      let a = to(n.clone().add(new Vector3(0.05, -0.01, -0.12)));
      for (let i = 0; i < 5; i++) { const b = a.clone().add(new Vector3(0.03 + 0.05 * Math.sin(t * 5 + i), -0.055 + 0.045 * Math.sin(t * 7 - i * 0.9), -0.1).multiplyScalar(s).applyQuaternion(turn)); this.seg(a, b, 0.05 * s, p.scarf, 1.15, ink * s); this.ball(b, 0.05 * s, p.scarf, 1.15, ink * s); a = b; }
    }
    const hw2 = palms.map((v) => to(v.clone())) as [Vector3, Vector3];
    if (p.cane) { const g = hw2[1]; const f = new Vector3(g.x, base.y, g.z).add(new Vector3(0, 0, 0.12 * s).applyQuaternion(turn)); this.seg(g.clone().add(new Vector3(0, 0.05, 0)), f, 0.026 * s, '#8a5a34', 1, ink * s); }
    return { head: top, r: R, hands: hw2, over: top.clone().add(new Vector3(0, R * 1.35, 0)) };
  }
}

export type CamKey = [at: number, from: V, to: V, fov?: number];
/** One shot: the camera moves from the first to the second place; it starts quickly and keeps drifting. */
export const shot = (cam: PerspectiveCamera, k: number, a: V, b: V, from: V, to: V, fov = 38, shake = 0, t = 0) => {
  const e = 0.75 * (1 - (1 - clamp(k)) ** 3) + 0.25 * clamp(k);
  const j = (n: number) => shake * (Math.sin(t * 47 + n * 9) * 0.6 + Math.sin(t * 31 + n * 5) * 0.4);
  cam.fov = fov;
  cam.position.set(...mixV(a, b, e)).add(new Vector3(j(1), j(2), 0));
  cam.lookAt(new Vector3(...mixV(from, to, e)).add(new Vector3(j(3), j(4), 0)));
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
};

/** The sky as a big ball with two colours and a glow behind the end of the street. */
const skyBall = () => new Mesh(new SphereGeometry(180, 32, 24), new ShaderMaterial({
  side: BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new Color() }, low: { value: new Color() }, halo: { value: new Color() }, dir: { value: new Vector3(0, 0.12, -1).normalize() } },
  vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform vec3 top,low,halo,dir; varying vec3 d; void main(){ vec3 n=normalize(d); float h=smoothstep(-.05,.7,n.y); float g=max(0.,dot(n,dir)); vec3 c=mix(low,top,h)+halo*(pow(g,9.)*.55+pow(g,90.)*.9); gl_FragColor=vec4(c,1.); }',
}));
export interface Mood { top: string; low: string; halo: string; fog: string; near: number; far: number; sun: string; power: number; fill: string; floor: string; soft: number; bloom: number }
export const NIGHT: Mood = { top: '#070b22', low: '#1c2a5c', halo: '#3f62c8', fog: '#17224c', near: 9, far: 62, sun: '#a9c0ff', power: 2.1, fill: '#5570c8', floor: '#1a1c3a', soft: 1.15, bloom: 0.55 };
export const DAWN: Mood = { top: '#4f8fe0', low: '#ffd9a0', halo: '#a8642a', fog: '#f7cf9f', near: 16, far: 95, sun: '#ffe2ae', power: 3.1, fill: '#cfe2ff', floor: '#d99a6a', soft: 1.35, bloom: 0.2 };

export class World {
  scene = new Scene();
  cam = new PerspectiveCamera(38, W / H, 0.1, 400);
  sun = new DirectionalLight('#fff', 2);
  fill = new HemisphereLight('#fff', '#000', 1);
  lamp = new PointLight('#ffc45e', 0, 9, 1.6);
  sky = skyBall();
  cast: Cast;
  bloom: UnrealBloomPass;
  /** Things that change colour with the mood, such as windows. */
  onMood: ((k: number) => void)[] = [];
  private composer: EffectComposer;
  private gl: WebGLRenderer;
  constructor() {
    this.gl = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.gl.setSize(W, H, false);
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFSoftShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    Object.assign(this.sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 });
    this.sun.shadow.normalBias = 0.03;
    this.scene.fog = new Fog('#000', 5, 60);
    this.scene.add(this.sun, this.sun.target, this.fill, this.lamp, this.sky, new AmbientLight('#fff', 0.12));
    this.cast = new Cast(this.scene);
    this.composer = new EffectComposer(this.gl);
    this.composer.renderTarget1.samples = this.composer.renderTarget2.samples = 4;
    this.composer.setSize(W, H);
    this.bloom = new UnrealBloomPass(new Vector2(W / 2, H / 2), 0.5, 0.6, 1.15);
    this.composer.addPass(new RenderPass(this.scene, this.cam));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }
  /** Light somewhere between two moods; the sun walks along with the place we look at. */
  light(a: Mood, b: Mood, k: number, look: V, from: V = [-7, 13, 7]) {
    const u = (this.sky.material as ShaderMaterial).uniforms;
    const col = (key: 'top' | 'low' | 'halo' | 'fog' | 'sun' | 'fill' | 'floor') => new Color(a[key]).lerp(new Color(b[key]), k);
    u.top.value = col('top'); u.low.value = col('low'); u.halo.value = col('halo');
    const fog = this.scene.fog as Fog;
    fog.color = col('fog'); fog.near = mix(a.near, b.near, k); fog.far = mix(a.far, b.far, k);
    this.sun.color = col('sun'); this.sun.intensity = mix(a.power, b.power, k);
    this.fill.color = col('fill'); this.fill.groundColor = col('floor'); this.fill.intensity = mix(a.soft, b.soft, k);
    this.bloom.strength = mix(a.bloom, b.bloom, k);
    this.sun.position.set(look[0] + from[0], look[1] + from[1], look[2] + from[2]);
    this.sun.target.position.set(...look);
    this.sky.position.copy(this.cam.position);
    for (const f of this.onMood) f(k);
  }
  render() { this.composer.render(); return this.gl.domElement; }
  /** Where a point in the world is on the picture, and how large one metre is there. */
  spot(p: Vector3) {
    const v = p.clone().project(this.cam);
    const d = p.distanceTo(this.cam.position);
    return { x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H, m: H / (2 * Math.tan((this.cam.fov * Math.PI) / 360) * d), d, seen: v.z < 1 && Math.abs(v.x) < 1.3 && Math.abs(v.y) < 1.2 };
  }
}

// ---- places ----
export const tex = (w: number, h: number, f: (c: CanvasRenderingContext2D) => void, rx = 1, ry = 1) => {
  const el = document.createElement('canvas');
  [el.width, el.height] = [w, h];
  f(el.getContext('2d')!);
  const m = new CanvasTexture(el);
  m.colorSpace = SRGBColorSpace;
  m.wrapS = m.wrapT = RepeatWrapping;
  m.repeat.set(rx, ry);
  m.anisotropy = 8;
  return m;
};
export const block = (to: Object3D, size: V, at: V, m: MeshStandardMaterial | MeshBasicMaterial, shadow = true) => {
  const b = new Mesh(new BoxGeometry(...size), m);
  b.position.set(...at);
  b.castShadow = shadow;
  b.receiveShadow = true;
  to.add(b);
  return b;
};
export const stuff = (color: string, roughness = 0.8, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness });
/** A long street with houses that have windows, kerbs and lamps. */
export function city(w: World) {
  const road = new Mesh(new CircleGeometry(140, 48), new MeshStandardMaterial({ roughness: 0.62, metalness: 0.15, map: tex(512, 512, (c) => { c.fillStyle = '#4a5070'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { c.fillStyle = `rgb(255 255 255 / ${rnd(i) * 0.05})`; c.fillRect(rnd(i + 1000) * 512, rnd(i + 2000) * 512, 3, 3); } c.strokeStyle = 'rgb(10 12 30 / 0.5)'; c.lineWidth = 5; for (const v of [0, 256]) { c.strokeRect(v, 0, 256, 256); c.strokeRect(v - 128, 256, 256, 256); } }, 90, 90) }));
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  w.scene.add(road);
  const walls: MeshStandardMaterial[] = [];
  for (let i = 0; i < 5; i++) {
    const lit = tex(256, 512, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 512); for (let x = 0; x < 4; x++) for (let y = 0; y < 8; y++) if (rnd(i * 77 + x * 9 + y) > 0.52) { c.fillStyle = rnd(i + x * 3 + y * 7) > 0.35 ? '#ffc766' : '#9ec4ff'; c.fillRect(16 + x * 62, 14 + y * 63, 38, 42); } });
    const map = tex(256, 512, (c) => { c.fillStyle = ['#8a93bd', '#a58fb0', '#7f9fb8', '#b59a96', '#8f8fb8'][i]; c.fillRect(0, 0, 256, 512); c.fillStyle = 'rgb(20 24 56 / 0.72)'; for (let x = 0; x < 4; x++) for (let y = 0; y < 8; y++) c.fillRect(16 + x * 62, 14 + y * 63, 38, 42); c.fillStyle = 'rgb(255 255 255 / 0.12)'; for (let y = 0; y < 8; y++) c.fillRect(0, 60 + y * 63, 256, 5); });
    walls.push(new MeshStandardMaterial({ map, emissiveMap: lit, emissive: new Color('#fff'), emissiveIntensity: 1.1, roughness: 0.85 }));
  }
  w.onMood.push((k) => { for (const m of walls) m.emissiveIntensity = mix(1.15, 0.04, k); });
  for (const s of [-1, 1]) for (let i = 0; i < 16; i++) {
    const [h, d] = [10 + rnd(i * 3 + s) * 15, 7];
    block(w.scene, [6, h, d - 0.25], [s * (9.4 + rnd(i + s * 40) * 0.9), h / 2, 14 - i * d], walls[Math.floor(rnd(i * 5 + s * 3) * 5)]);
  }
  const [iron, bulb] = [stuff('#1b1d33', 0.5, 0.4), new MeshBasicMaterial({ color: new Color('#ffcf7a').multiplyScalar(2.4) })];
  w.onMood.push((k) => bulb.color.set('#ffcf7a').multiplyScalar(mix(2.6, 0.9, k)));
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const [x, z] = [s * 5.4, 8 - i * 7 - (s > 0 ? 3.5 : 0)];
    block(w.scene, [0.14, 4.4, 0.14], [x, 2.2, z], iron);
    block(w.scene, [0.9, 0.1, 0.14], [x - s * 0.4, 4.4, z], iron);
    const b = new Mesh(new SphereGeometry(0.2, 16, 12), bulb);
    b.position.set(x - s * 0.8, 4.25, z);
    w.scene.add(b);
  }
}

// ---- words and signs over the picture ----
export type C2 = CanvasRenderingContext2D;
const FONT = '"Sora Variable", Sora, Arial';
export const label = (c: C2, txt: string, x: number, y: number, px: number, col: string, glow = 0) => {
  c.font = `800 ${px}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = px * 0.24;
  c.strokeStyle = 'rgb(6 6 16 / 0.92)';
  c.strokeText(txt, x, y);
  c.fillStyle = col;
  if (glow) { c.shadowColor = col; c.shadowBlur = glow; }
  c.fillText(txt, x, y);
  c.shadowBlur = 0;
};
/** A sentence of the story: two lines at most, large, springs in and leaves again. */
export const say = (c: C2, t: number, a: number, b: number, lines: [string, string?], y = 330, px = 104) => {
  if (t < a || t > b) return;
  const k = pop(t, a, a + 0.28);
  c.save();
  c.globalAlpha = Math.min(1, (b - t) / 0.18, (t - a) / 0.08);
  c.translate(W / 2, y);
  c.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
  lines.forEach((l, i) => { if (!l) return; c.font = `800 ${px}px ${FONT}`; label(c, l, 0, i * px * 1.14, Math.min(px, (px * 960) / c.measureText(l).width), i ? '#ffd60a' : '#ffffff'); });
  c.restore();
};
export interface Tag { p: Vector3; txt: string; col: string; big?: number }
/** Words above heads: far ones first; a small one behind a head is left out, a big one always fits in the picture. */
export const tagsOver = (c: C2, w: World, tags: Tag[], max = 118) => {
  const skulls = w.cast.skulls.map((h) => ({ ...w.spot(h.p), r: h.r }));
  const list = tags.map((x) => ({ ...x, s: w.spot(x.p) })).filter((x) => x.s.seen && x.s.d > 1).sort((a, b) => (a.big ? 1 : 0) - (b.big ? 1 : 0) || b.s.d - a.s.d);
  let last: { x: number; y: number; w: number; h: number }[] = [];
  for (const x of list) {
    let px = x.big ? Math.min(max * Math.min(1.35, x.big), Math.max(46, x.s.m * 0.17 * x.big)) : Math.min(44, x.s.m * 0.125);
    if (px < 13) continue;
    c.font = `800 ${px}px ${FONT}`;
    let half = c.measureText(x.txt).width / 2 + 14;
    if (x.big && half > W / 2 - 30) { px *= (W / 2 - 30) / half; half = W / 2 - 30; }
    let y = x.s.y - px * 0.5;
    if (!x.big && skulls.some((h) => h.seen && h.d < x.s.d - 0.3 && Math.abs(h.x - x.s.x) < h.r * h.m + half && Math.abs(h.y - y) < h.r * h.m + px * 0.6)) continue;
    const at = x.big ? Math.min(W - half - 14, Math.max(half + 14, x.s.x)) : x.s.x;
    if (x.big) for (const o of last) if (Math.abs(o.x - at) < o.w + half && Math.abs(o.y - y) < (o.h + px) * 0.56) y = o.y - (o.h + px) * 0.56;
    if (x.big) last = [...last, { x: at, y, w: half, h: px }];
    c.globalAlpha = x.big ? 1 : clamp(Math.min(0.9, 1.3 - x.s.d / 22, (x.s.d - 1.6) / 1.5));
    if (c.globalAlpha > 0.03) label(c, x.txt, at, Math.max(px, y), px, x.col, x.big ? 26 : 0);
    c.globalAlpha = 1;
  }
};
/** Darker corners, so the eye stays in the middle. */
export const frame = (c: C2, dark = 0.5) => {
  const g = c.createRadialGradient(W / 2, H * 0.48, H * 0.3, W / 2, H * 0.48, H * 0.66);
  g.addColorStop(0, 'rgb(4 4 18 / 0)');
  g.addColorStop(1, `rgb(4 4 18 / ${dark})`);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
};
export const flash = (c: C2, k: number, col = '255 246 214') => { if (k <= 0) return; c.fillStyle = `rgb(${col} / ${clamp(k)})`; c.fillRect(0, 0, W, H); };

export type Cue = [at: number, sound: string, loud?: number];
export interface Fable { dur: number; /** The moment the story turns. */ lift?: number; cues: Cue[]; /** A light, playful tune instead of the slow piano. */ fun?: boolean; /** Where the words of the narrator are on the picture. */ capY?: number; draw(t: number, c: C2): void }
