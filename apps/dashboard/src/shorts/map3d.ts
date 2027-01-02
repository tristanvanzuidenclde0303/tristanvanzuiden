import {
  Color, CylinderGeometry, DataTexture, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, ShadowMaterial,
  Shape, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, type Object3D, type Texture,
} from 'three';
import { SF_HEIGHT, SF_WIDTH, type SfArea, type SfPlace } from '@sbos/types';
import { Card, clamp, mix, ramp, TAU, world, type Act, type ActScene } from './film3d';
import { person, walk, type Ctx2 } from './people';
import type { Film } from './stage';

/**
 * The living map: satellite pictures of NASA (Blue Marble and Landsat WELD) and borders of Natural Earth, both free to
 * use. The camera stays at one distance and the map grows, so Europe and a village are equally sharp and the soldiers
 * stay visible. 1 unit is 1 degree north; a degree east is shorter (STRETCH).
 */
const STRETCH = 0.68;
const LAYERS: [string, number, number, number, number, number][] = [
  // file, west, south, east, north, from which zoom
  ['world', -180, -90, 180, 90, 0],
  ['europa', -14, 32, 34, 60, 0],
  // shortcut: sharp detail only around the Alps; another region needs its own Landsat WELD picture in public/map.
  ['alpen', 7.4, 45.2, 12.4, 48.8, 0.9],
];
const COLOR = { red: '#e23b36', blue: '#2f7dff', green: '#35b14f', yellow: '#ffcf1f' };
const CLOSE = 7;
type Spot = [number, number];
const at = (p: Pick<SfPlace, 'lat' | 'lon'>): Spot => [p.lon * STRETCH, -p.lat];

let files: { pictures: Texture[]; areas: Record<string, number[][]> } | undefined;
let loading: Promise<void> | undefined;
export const loadMap = (): Promise<void> =>
  (loading ??= Promise.all([Promise.all(LAYERS.map(([n]) => new TextureLoader().loadAsync(`/map/${n}.jpg`))), fetch('/map/areas.json').then((r) => r.json())]).then(
    ([pictures, areas]) => void (files = { pictures, areas }),
    (e) => {
      loading = undefined;
      throw e;
    },
  ));

/** How far the map may grow here before the satellite picture gets blurred. */
const sharp = ([x, z]: Spot) => {
  const inside = LAYERS.findLastIndex(([, w, s, e, n]) => x / STRETCH > w + 0.4 && x / STRETCH < e - 0.4 && -z > s + 0.4 && -z < n - 0.4);
  return [0.35, 1.3, CLOSE][inside] ?? 0.35;
};

/** The middle and the zoom with which all places are well in the picture. */
export function frameOf(spots: Spot[]): { x: number; z: number; zoom: number } {
  const [xs, zs] = [0, 1].map((n) => spots.map((s) => s[n]));
  const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)];
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2, z: (Math.max(...zs) + Math.min(...zs)) / 2, zoom: Math.min(...spots.map(sharp), 2.5 / Math.max(w, 1e-6), 3.6 / Math.max(h, 1e-6)) };
}

export function atlas3d(): Act {
  if (!files) throw new Error('De satellietkaart is nog niet geladen.');
  const { pictures, areas } = files;
  const w = world({ sun: '#fff3da', power: 3.6, from: [-5, 11, 4], sky: '#dcebff', floor: '#8a8f7a', fill: 1.9, fog: ['#0b1c3a', 60, 130] });
  const { scene, cam } = w;
  w.follow(0);
  const map = new Group();
  scene.add(map);
  scene.background = new Color('#07142e');
  const soft = new DataTexture(new Uint8Array(64 * 64 * 4).map((_, i) => { const p = i >> 2; const e = Math.min(p % 64, 63 - (p % 64), p >> 6, 63 - (p >> 6)); return Math.min(255, e * 60); }), 64, 64);
  soft.needsUpdate = true;
  soft.magFilter = soft.minFilter = 1006;
  const sheets = LAYERS.map(([, x0, y0, x1, y1], i) => {
    pictures[i].colorSpace = SRGBColorSpace;
    pictures[i].anisotropy = 16;
    const m = new Mesh(new PlaneGeometry((x1 - x0) * STRETCH, y1 - y0), new MeshBasicMaterial({ map: pictures[i], alphaMap: i ? soft : null, transparent: i > 0, fog: false, depthWrite: !i }));
    m.material.color.setScalar(i === 2 ? 1.5 : 2.5);
    m.rotation.x = -Math.PI / 2;
    m.position.set(((x0 + x1) / 2) * STRETCH, 0, -(y0 + y1) / 2);
    m.renderOrder = i;
    map.add(m);
    return m;
  });
  const shade = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.45 }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.012;
  shade.receiveShadow = true;
  shade.renderOrder = 5;
  scene.add(shade);
  const slabs = new Map<string, Mesh>();
  const slab = ({ name, color }: SfArea) => {
    const key = `${name}|${color}`;
    if (!slabs.has(key)) {
      const shapes = (areas[name] ?? []).map((r) => {
        const s = new Shape();
        for (let i = 0; i < r.length; i += 2) s[i ? 'lineTo' : 'moveTo']((r[i] / 1000) * STRETCH, r[i + 1] / 1000);
        return s;
      });
      const g = new ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      const m = new Mesh(g, new MeshStandardMaterial({ color: COLOR[color], roughness: 0.75, transparent: true, opacity: 0.8 }));
      m.castShadow = true;
      m.renderOrder = 6;
      slabs.set(key, m);
      map.add(m);
    }
    return slabs.get(key)!;
  };
  const coats = [COLOR.blue, COLOR.red, COLOR.green];
  // Four steps of the march for every army.
  const armies = coats.map((coat) => Array.from({ length: 4 }, () => ({ coat, card: new Card(new Group(), [-170, -440, 350, 460], 0.7) })));
  const men = armies.map((a) => Array.from({ length: 84 }, (_, i) => a[i % 4].card.copy(scene)));
  const dots = new InstancedMesh(new CylinderGeometry(0.04, 0.04, 0.02, 12), new MeshBasicMaterial({ color: '#ffffff', fog: false }), 90);
  dots.frustumCulled = false;
  scene.add(dots);
  const smoke = Array.from({ length: 30 }, () => {
    const m = new Mesh(new SphereGeometry(1, 14, 10), new MeshStandardMaterial({ color: '#f4f1ea', roughness: 1 }));
    scene.add(m);
    return m;
  });
  const rifle = (c: Ctx2) => { for (const [lw, s] of [[26, '#0d0a14'], [13, '#8a5a34']] as const) (c.beginPath(), c.moveTo(-10, 60), c.lineTo(18, -140), (c.lineWidth = lw), (c.lineCap = 'round'), (c.strokeStyle = s), c.stroke()); };
  const aim = (c: Ctx2) => { for (const [lw, s] of [[26, '#0d0a14'], [13, '#8a5a34']] as const) (c.beginPath(), c.moveTo(-40, 8), c.lineTo(120, -12), (c.lineWidth = lw), (c.lineCap = 'round'), (c.strokeStyle = s), c.stroke()); };
  const [q, one, m4, v] = [new Quaternion(), new Vector3(1, 1, 1), new Matrix4(), new Vector3()];
  let view = { x: 0, z: 0, zoom: 1 };
  let labels: { at: Spot; text: string; k: number }[] = [];
  const here = ([x, z]: Spot) => new Vector3((x - view.x) * view.zoom, 0, (z - view.z) * view.zoom);
  const upright = (m: Object3D, size: number) => {
    m.quaternion.copy(cam.quaternion);
    m.scale.setScalar(size);
  };
  const film: Film['look'] = (t) => {
    const a = 0.12 * Math.sin(t * 0.35 - 0.3);
    cam.position.set(Math.sin(a) * 6.4, 7.6 - t * 0.09, Math.cos(a) * 6.4);
    cam.lookAt(0, 0.1, -0.45);
    cam.updateMatrixWorld();
  };
  return {
    scene,
    cam,
    look: film,
    pose(act, t, dur, { places = [], areas: lit = [] }: ActScene) {
      const k = t / dur;
      const spots = places.map(at);
      const fit = frameOf(spots);
      const last = spots[spots.length - 1] ?? [6.8, -47];
      const wide = { x: 6.8, z: -48.5, zoom: 0.17 };
      const goal = act === 'map_fight' ? fit : { x: last[0], z: last[1], zoom: sharp(last) };
      const zoomTo = (a: typeof wide, b: typeof wide, e: number) => {
        const zoom = a.zoom * (b.zoom / a.zoom) ** e;
        // The middle moves along with the zoom, so the goal never leaves the picture.
        const s = Math.abs(b.zoom - a.zoom) < 1e-6 ? e : (1 / a.zoom - 1 / zoom) / (1 / a.zoom - 1 / b.zoom);
        return { x: mix(a.x, b.x, s), z: mix(a.z, b.z, s), zoom };
      };
      if (act === 'map_zoom') view = zoomTo(wide, goal, ramp(k, 0.02, 0.62));
      else if (act === 'map_out') view = zoomTo(goal, wide, ramp(k, 0.3, 1) * 0.72);
      else if (act === 'map_route') view = zoomTo({ x: spots[0][0], z: spots[0][1], zoom: sharp(spots[0]) }, fit, ramp(k, 0.12, 0.7));
      else view = zoomTo({ ...fit, zoom: fit.zoom * 0.72 }, fit, ramp(k, 0, 1));
      map.scale.setScalar(view.zoom);
      map.position.set(-view.x * view.zoom, 0, -view.z * view.zoom);
      sheets.forEach((m, i) => {
        m.position.y = (i * 0.004) / view.zoom;
        if (i === 2) m.material.opacity = ramp(view.zoom, 0.7, 1.6);
        m.visible = i !== 2 || view.zoom > 0.7;
      });
      film(t);
      slabs.forEach((m) => (m.visible = false));
      lit.forEach((a, i) => {
        const m = slab(a);
        const up = act === 'map_zoom' ? ramp(k, 0.45, 0.68) : act === 'map_fight' ? ramp(k, 0.04 + i * 0.16, 0.16 + i * 0.16) : 1;
        m.visible = up > 0;
        m.scale.y = (0.02 + 0.2 * up * (1 + 0.5 * Math.sin(Math.PI * up))) / view.zoom;
        (m.material as MeshStandardMaterial).opacity = 0.78 * up;
      });
      const top = lit.length ? 0.22 : 0.02;
      const fight = act === 'map_fight';
      armies.forEach((a, side) => a.forEach(({ coat, card }, i) => card.draw((c) => {
        const phase = (t * 1.3 + i / 4) % 1;
        const shoot = fight && k > 0.45;
        person(c, { kit: 'soldier', coat, n: i + side, t, mood: shoot ? 'angry' : 'happy', feet: shoot ? [[-34, 0], [34, 0]] : walk(phase, 52, 34), sink: shoot ? 8 : 5 * Math.cos(phase * TAU * 2), lean: 0.06, hands: shoot ? [[70, 14], [50, 18]] : [[Math.sin(phase * TAU) * 46, 66], [40, 26]], hold: shoot ? aim : rifle, look: [0.6, 0] });
      })));
      for (const m of men.flat()) m.visible = false;
      for (const s of smoke) s.visible = false;
      dots.visible = false;
      labels = [];
      if (act === 'map_route' && spots.length > 1) {
        // One smooth way along all places.
        const legs = spots.length - 1;
        const way = (p: number): Vector3 => {
          const i = Math.min(legs - 1, Math.floor(p * legs));
          const e = p * legs - i;
          const [a, b] = [here(spots[i]), here(spots[i + 1])];
          const bend = Math.sin(e * Math.PI) * 0.09 * (i % 2 ? -1 : 1);
          return v.clone().lerpVectors(a, b, e).add(new Vector3((b.z - a.z) * bend, 0, (a.x - b.x) * bend));
        };
        const length = Array.from({ length: 24 }, (_, i) => way(i / 24).distanceTo(way((i + 1) / 24))).reduce((a, b) => a + b, 0) || 1;
        const front = ramp(k, 0.02, 0.97);
        dots.visible = true;
        for (let i = 0; i < 90; i++) {
          const p = i / 89;
          const s = p < front ? 1 : 0.0001;
          dots.setMatrixAt(i, m4.compose(way(p).setY(0.03), q.identity(), one.setScalar(s)));
        }
        one.setScalar(1);
        dots.instanceMatrix.needsUpdate = true;
        const right = spots[legs][0] >= spots[0][0] ? 1 : -1;
        men[0].slice(0, 80).forEach((m, i) => {
          // Two by two; whoever has not left yet waits in the country.
          const p = front - (Math.floor(i / 2) * 0.105) / length;
          m.visible = p > 0 && p <= 1;
          const spot = way(clamp(p));
          m.position.set(spot.x, p * length < 0.5 ? top * (1 - ramp(p * length, 0.2, 0.5)) + 0.03 : 0.03, spot.z + (i % 2 ? 0.1 : -0.1));
          upright(m, 0.21);
          m.scale.x *= right;
        });
      }
      if (fight) {
        const goalAt = [here(spots[0] ?? last), here(spots[1] ?? last), here(spots[2] ?? last)];
        // The first army against the second, and a third that joins from its own place.
        const pairs: [number, Vector3, Vector3][] = spots.length > 2 ? [[0, goalAt[0], goalAt[1]], [1, goalAt[1], goalAt[0]], [2, goalAt[2], goalAt[1]], [1, goalAt[1], goalAt[2]]] : [[0, goalAt[0], goalAt[1]], [1, goalAt[1], goalAt[0]]];
        const used = [0, 0, 0];
        pairs.forEach(([side, from, to], n) => {
          const dir = to.clone().sub(from);
          const across = new Vector3(-dir.z, 0, dir.x).normalize();
          const go = 0.4 * ramp(k, n > 1 ? 0.2 : 0.06, n > 1 ? 0.6 : 0.45);
          for (let i = 0; i < 15; i++) {
            const m = men[side][used[side]++];
            const [row, col] = [Math.floor(i / 5), (i % 5) - 2];
            const spot = from.clone().addScaledVector(dir, 0.04 + go).addScaledVector(dir.clone().normalize(), -row * 0.24).addScaledVector(across, col * 0.23 + (row % 2) * 0.1);
            m.visible = k > (side ? 0.12 : 0.02) + (n > 1 ? 0.16 : 0);
            m.position.set(spot.x, 0.24 + (k > 0.45 ? 0.05 * Math.max(0, Math.sin(t * 13 + i * 1.7)) : 0), spot.z);
            upright(m, 0.29);
            m.scale.x *= to.x + to.z * -0.2 >= from.x + from.z * -0.2 ? 1 : -1;
          }
        });
        if (k > 0.4) smoke.forEach((s, i) => {
          const front = i % 2 && spots.length > 2 ? goalAt[2].clone().lerp(goalAt[1], 0.5) : goalAt[0].clone().lerp(goalAt[1], 0.5);
          const life = (t * 1.6 + i * 0.37) % 1;
          s.visible = true;
          s.position.set(front.x + Math.sin(i * 7.1) * 0.55, 0.35 + life * 0.5, front.z + Math.cos(i * 4.3) * 0.28);
          s.scale.setScalar(0.17 * Math.sin(life * Math.PI) + 0.001);
        });
      }
      const show = act === 'map_zoom' ? ramp(k, 0.55, 0.7) : 1;
      places.forEach((p, i) => labels.push({ at: spots[i], text: p.name, k: act === 'map_route' ? ramp(k, i ? 0.55 : 0, i ? 0.7 : 0.01) : fight ? ramp(k, 0.08 + i * 0.16, 0.18 + i * 0.16) : act === 'map_out' ? 1 : i === places.length - 1 ? show : 0 }));
    },
    over(c) {
      for (const l of labels) {
        if (l.k <= 0) continue;
        v.copy(here(l.at)).setY(0.25).project(cam);
        const [x, y] = [(v.x * 0.5 + 0.5) * SF_WIDTH, (0.5 - v.y * 0.5) * SF_HEIGHT];
        const text = l.text.toUpperCase();
        c.save();
        let px = 78;
        c.font = `800 ${px}px "Sora Variable", sans-serif`;
        px = Math.min(px, (px * 800) / c.measureText(text).width);
        c.font = `800 ${px}px "Sora Variable", sans-serif`;
        const wide = c.measureText(text).width / 2 + 40;
        c.translate(Math.min(SF_WIDTH - wide, Math.max(wide, x)), Math.max(560, y - 150));
        c.scale(0.4 + 0.6 * l.k, 0.4 + 0.6 * l.k);
        c.globalAlpha = l.k;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        c.lineWidth = px * 0.26;
        c.strokeStyle = '#0a0910';
        c.strokeText(text, 0, 0);
        c.fillStyle = '#ffffff';
        c.fillText(text, 0, 0);
        c.restore();
      }
    },
  };
}
