import { BackSide, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, Fog, HemisphereLight, type Material, Mesh, MeshBasicMaterial, MirroredRepeatWrapping, Object3D, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, Vector3 } from 'three';
import { SF_HEIGHT, SF_WIDTH, type SfAct, type SfScene } from '@sbos/types';
import type { Ctx2 } from './people';
import { canvas, random, type At } from './stage3d';
import type { Film } from './stage';

/**
 * Acted scenes: one big place, a crowd, real objects and a camera that glides through. Everything follows from the time
 * alone, so a picture can be drawn again exactly the same.
 */
export const TAU = Math.PI * 2;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** 0 before a, 1 after b, smooth in between. */
export const ramp = (x: number, a: number, b: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const talk = (t: number) => Math.max(0, 0.45 + 0.4 * Math.sin(t * 17) + 0.25 * Math.sin(t * 11 + 1));

// ---- drawn people in the 3D world ----
const U = 1.78 / 400;
export class Card {
  mesh: Mesh;
  private c: Ctx2;
  private map: CanvasTexture;
  constructor(to: Object3D, private area: [number, number, number, number] = [-230, -470, 480, 510], private res = 0.8) {
    const el = document.createElement('canvas');
    [el.width, el.height] = [Math.round(area[2] * res), Math.round(area[3] * res)];
    this.c = el.getContext('2d')!;
    this.map = new CanvasTexture(el);
    this.map.colorSpace = SRGBColorSpace;
    this.map.anisotropy = 4;
    this.mesh = this.copy(to);
  }
  copy(to: Object3D): Mesh {
    const [x, y, w, h] = this.area;
    const g = new PlaneGeometry(w * U, h * U);
    g.translate((x + w / 2) * U, -(y + h / 2) * U, 0);
    const m = new Mesh(g, (this.mesh?.material as MeshBasicMaterial) ?? new MeshBasicMaterial({ map: this.map, color: new Color(1.28, 1.28, 1.28), alphaTest: 0.4, alphaToCoverage: true, side: DoubleSide, fog: false }));
    m.castShadow = true;
    to.add(m);
    return m;
  }
  /** `flip` when the card is mirrored, so light and thick lines still follow the sun, which stands on the left. */
  draw(what: (c: Ctx2) => void, flip = false) {
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 4000, 4000);
    c.scale(this.res, this.res);
    c.translate(-this.area[0], -this.area[1]);
    what(c);
    c.save();
    // Warm light on the side of the sun, warm shade on the other.
    const g = c.createLinearGradient(flip ? 120 : -120, 0, flip ? -120 : 120, 0);
    for (const [at, col] of [[0, 'rgb(255 214 140 / 0.16)'], [0.42, 'rgb(255 214 140 / 0)'], [0.55, 'rgb(74 34 40 / 0)'], [1, 'rgb(74 34 40 / 0.24)']] as const) g.addColorStop(at, col);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = g;
    c.fillRect(...this.area);
    // An outline that is heavier at the bottom right, as if drawn by hand.
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-over';
    c.shadowColor = '#0d0a14';
    c.shadowOffsetX = (flip ? -5 : 5) * this.res;
    c.shadowOffsetY = 5 * this.res;
    c.drawImage(c.canvas, 0, 0);
    c.restore();
    this.map.needsUpdate = true;
  }
}
/** Drawn people always turn to the camera. */
export const turnTo = (m: Object3D, cam: PerspectiveCamera) => {
  m.rotation.y = Math.atan2(cam.position.x - m.position.x, cam.position.z - m.position.z);
};

/** A rope between two points that move. */
export class Rope {
  mesh: Mesh;
  constructor(to: Object3D, m: Material, r = 0.045) {
    this.mesh = new Mesh(new CylinderGeometry(r, r, 1, 8), m);
    this.mesh.castShadow = true;
    to.add(this.mesh);
  }
  span(a: At, b: At) {
    const [p, q] = [new Vector3(...a), new Vector3(...b)];
    this.mesh.position.copy(p).lerp(q, 0.5);
    this.mesh.scale.y = p.distanceTo(q);
    this.mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), q.sub(p).normalize());
  }
}
/** Draws someone lying down, with the head to the left, on top of the point 0,0. */
export const lying = (c: Ctx2, draw: () => void) => {
  c.save();
  c.translate(200, -46);
  c.rotate(-Math.PI / 2);
  draw();
  c.restore();
};

export type Key = [number, At, At];
/** Camera keys: when (0 to 1), where, looking at. It glides on a little between the keys, never stands still. */
export function glide(cam: PerspectiveCamera, keys: Key[], k: number, fov = 40) {
  let i = 0;
  while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[Math.min(i + 1, keys.length - 1)]];
  const q = clamp((k - a[0]) / Math.max(1e-6, b[0] - a[0]));
  const e = 0.8 * (1 - (1 - q) ** 3) + 0.2 * q;
  const at = a[1].map((v, n) => mix(v, b[1][n], e)) as At;
  const to = a[2].map((v, n) => mix(v, b[2][n], e)) as At;
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.position.set(...at);
  cam.lookAt(...to);
  cam.updateMatrixWorld();
}
interface Sunny { sun: string; power: number; from: At; sky: string; floor: string; fill: number; fog: [string, number, number] }
export function world(l: Sunny) {
  const scene = new Scene();
  const cam = new PerspectiveCamera(40, SF_WIDTH / SF_HEIGHT, 0.3, 140);
  const sun = new DirectionalLight(l.sun, l.power);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 0.5, far: 80 });
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.0004;
  const fill = new HemisphereLight(l.sky, l.floor, l.fill);
  scene.add(sun, sun.target, fill);
  scene.fog = new Fog(...l.fog);
  /** The sun walks along with what we look at, so shadows stay sharp. */
  const follow = (x: number) => {
    sun.position.set(l.from[0] + x, l.from[1], l.from[2]);
    sun.target.position.set(x, 0, 0);
  };
  return { scene, cam, sun, fill, follow };
}
/** A round summer sky with clear cartoon clouds that goes with the camera, so there is never an edge. */
export const backdrop = (to: Object3D) => {
  const rnd = random(21);
  const map = canvas(2048, 1700, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 1450);
    for (const [at, col] of [[0, '#1c7fdc'], [0.55, '#3fa6ee'], [0.85, '#8fd2f7'], [1, '#dff3fb']] as const) g.addColorStop(at, col);
    c.fillStyle = g;
    c.fillRect(0, 0, 2048, 1700);
    for (let i = 0; i < 11; i++) {
      const [x, y, s] = [150 + ((i * 397) % 1750), 860 + rnd() * 420, 0.5 + rnd() * 0.7];
      for (const [col, dy] of [['#b9dcf0', 10], ['#ffffff', 0]] as const) {
        c.fillStyle = col;
        c.beginPath();
        for (const [bx, by, r] of [[-80, 0, 30], [-40, -22, 42], [10, -36, 52], [58, -14, 38], [92, 2, 26]]) (c.moveTo(x + (bx + r) * s, y + (by + dy) * s), c.arc(x + bx * s, y + (by + dy) * s, r * s, 0, TAU));
        c.fill();
        c.fillRect(x - 84 * s, y + (dy - 2) * s, 180 * s, 30 * s);
      }
    }
  });
  map.wrapS = MirroredRepeatWrapping;
  map.repeat.set(3, 1);
  const m = new Mesh(new CylinderGeometry(100, 100, 170, 48, 1, true), new MeshBasicMaterial({ map, side: BackSide, fog: false }));
  m.position.y = 60;
  to.add(m);
  return m;
};

export type ActScene = Pick<SfScene, 'places' | 'areas'>;
export interface Act extends Film {
  /** Puts everybody in place for this moment. */
  pose(act: SfAct, t: number, dur: number, scene: ActScene): void;
  /** Names and signs, drawn flat over the picture. */
  over?(c: Ctx2): void;
}
