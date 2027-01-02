import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { BRAIN_REGIONS, REGION_COLOR, buildBrain, type BrainRegion, type RegionId, type Vec3 } from './brainModel';
import type { AgentState } from '@sbos/types';
import { isMicOpen } from '../voice/activity';
import { voiceLevel } from '../voice/jarvis';
import type { BrainState } from './BrainCore';

/** What an area shows while its agents work: emerald = working, amber = waits for you, coral = error. */
type Activity = 'working' | 'waiting' | 'error';

export function regionActivity(agents: AgentState[] | undefined): Partial<Record<RegionId, Activity>> {
  const out: Partial<Record<RegionId, Activity>> = {};
  const rank: Record<Activity, number> = { working: 1, waiting: 2, error: 3 };
  for (const a of agents ?? []) {
    const act: Activity | undefined = a.status === 'working' ? 'working' : a.status === 'waiting' ? 'waiting' : a.status === 'error' ? 'error' : undefined;
    if (!act) continue;
    const region = BRAIN_REGIONS.find((r) => r.agents.includes(a.id))?.id;
    if (region && (!out[region] || rank[act] > rank[out[region]!])) out[region] = act;
  }
  return out;
}

/** Start view: mostly from the side, front to the left, as in the reference picture. */
// almost a side view, like the reference picture: the profile of the brain with its cerebellum and stem
const START = { yaw: -1.36, pitch: 0.12, zoom: 1 };
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 2.6;
const CAMERA = 4.4;

let geometry: ReturnType<typeof buildBrain> | undefined;
export const brain = () => (geometry ??= buildBrain());
/** Where a point of the brain is on your screen now, while the brain is on the page. The start screen flows into it. */
export const brainOnScreen: { place?: () => (p: Vec3) => [number, number, number, number] } = {};

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Soft round glow, drawn once and stamped for every node. */
export function sprite(color: string, size = 64): HTMLCanvasElement | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return undefined;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.18, color);
  grad.addColorStop(0.5, color.replace(/[\d.]+\)$/, '0.25)'));
  grad.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

interface View {
  yaw: number;
  pitch: number;
  zoom: number;
}

/** The next target after a zoom button: a turn that still runs keeps going to where it was heading. */
export function zoomed(view: View, target: View | null | undefined, factor: number): View {
  const from = target ?? view;
  return { yaw: from.yaw, pitch: from.pitch, zoom: clamp(from.zoom * factor, ZOOM_MIN, ZOOM_MAX) };
}

export interface BrainCanvasProps {
  state: BrainState;
  /** Counts per area key (see buildAreas); undefined while unknown. */
  counts: Record<string, number | undefined>;
  /** The agents and their status; areas glow softly while their agents work. */
  agents?: AgentState[];
  onCommand: () => void;
  onVoice: () => void;
}

/**
 * The interactive brain: drag to turn it, scroll or pinch to zoom, click an area to open it.
 * Everything you can do with the pointer can also be done with the keyboard and the area buttons.
 */
export function BrainCanvas({ state, counts, agents, onCommand, onVoice }: BrainCanvasProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hotspots = useRef<Partial<Record<RegionId, HTMLButtonElement | null>>>({});
  const view = useRef<View>({ ...START });
  const target = useRef<View | null>(null);
  const auto = useRef(!reducedMotion());
  const hover = useRef<RegionId | null>(null);
  const stateRef = useRef(state);
  const dirty = useRef(true);
  const [active, setActive] = useState<RegionId | null>(null);
  const [hovered, setHovered] = useState<RegionId | null>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const activeRef = useRef<RegionId | null>(null);

  const activity = useMemo(() => regionActivity(agents), [agents]);
  const activityRef = useRef(activity);
  stateRef.current = state;
  activeRef.current = active;
  activityRef.current = activity;
  const region = useMemo(() => BRAIN_REGIONS.find((r) => r.id === active), [active]);

  useEffect(() => {
    dirty.current = true;
  }, [state, active, hovered, activity]);

  useEffect(() => {
    if (!region) return;
    panelHeading.current?.focus();
    // Turn the brain calmly so the chosen area faces you.
    const v = view.current;
    auto.current = false;
    if (region.id === 'core') {
      target.current = { yaw: v.yaw, pitch: 0.12, zoom: 1.12 };
      return;
    }
    const [x, y, z] = region.anchor;
    let yaw = Math.atan2(-x, z);
    yaw += Math.round((v.yaw - yaw) / (Math.PI * 2)) * Math.PI * 2; // the short way round
    const pitch = clamp(Math.atan2(y, Math.hypot(x, z)) * 0.8, -0.9, 0.9);
    target.current = { yaw, pitch, zoom: 1.12 };
  }, [region]);

  // ---- drawing ----
  useEffect(() => {
    const el = canvas.current;
    const box = wrap.current;
    const ctx = el?.getContext?.('2d');
    if (!el || !box || !ctx) return; // no canvas (tests, very old browsers): the area buttons still work
    const { nodes, edges, strands, stars } = brain();
    // Neon Spectrum: transparent glass with violet light, cyan links and edges, amber and magenta synapses,
    // a white-violet core, emerald pulses where agents work, amber where they wait, coral on errors.
    const glow = {
      body: sprite('rgba(196,186,255,1)'),
      spark: sprite('rgba(255,181,71,1)'),
      magenta: sprite('rgba(255,79,216,1)'),
      violet: sprite('rgba(140,108,255,1)'),
      teal: sprite('rgba(47,230,255,1)'),
      core: sprite('rgba(238,232,255,1)'),
      gold: sprite('rgba(255,181,71,1)'),
      rose: sprite('rgba(255,111,97,1)'),
      emerald: sprite('rgba(46,229,157,1)'),
      star: sprite('rgba(214,210,255,1)', 32),
    };
    const actGlow = { working: glow.emerald, waiting: glow.gold, error: glow.rose } as const;
    // each area lights in its own colour only
    const areaGlow = Object.fromEntries(Object.entries(REGION_COLOR).map(([id, rgb]) => [id, sprite(`rgba(${rgb},1)`)])) as Record<RegionId, HTMLCanvasElement | undefined>;
    // a few faint links between nearby stars, worked out once
    const starLinks: [number, number][] = [];
    for (let i = 0; i < stars.length; i++)
      for (let j = i + 1; j < stars.length; j++) {
        const a = stars[i].p;
        const b = stars[j].p;
        if ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 < 0.28 && starLinks.length < 120) starLinks.push([i, j]);
      }
    // edges a collaboration flow can run along: inside an area, or from the core outwards
    const regionEdges = new Map<string, number[]>();
    edges.forEach(([a, b], i) => {
      const key = nodes[a].part === 'core' || nodes[b].part === 'core' ? `core>${nodes[a].part === 'core' ? nodes[b].region : nodes[a].region}` : nodes[a].region === nodes[b].region ? nodes[a].region : '';
      if (!key) return;
      if (!regionEdges.has(key)) regionEdges.set(key, []);
      regionEdges.get(key)!.push(i);
    });
    const sx = new Float32Array(nodes.length);
    const sy = new Float32Array(nodes.length);
    const sz = new Float32Array(nodes.length);
    const ss = new Float32Array(nodes.length);
    const pulses = Array.from({ length: 22 }, () => ({ e: Math.floor(Math.random() * edges.length), t: Math.random(), flow: false }));
    /** While two or more areas work, most pulses run from the core into those areas: agents working together. */
    const nextEdge = (): { e: number; flow: boolean } => {
      const working = Object.entries(activityRef.current).filter(([, a]) => a === 'working').map(([r]) => r);
      if (working.length >= 2 && Math.random() < 0.8) {
        const r = working[Math.floor(Math.random() * working.length)];
        const pool = Math.random() < 0.55 ? regionEdges.get(`core>${r}`) ?? regionEdges.get(r) : regionEdges.get(r);
        if (pool?.length) return { e: pool[Math.floor(Math.random() * pool.length)], flow: true };
      }
      return { e: Math.floor(Math.random() * edges.length), flow: false };
    };
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    /** Jarvis speaking (loudness) and you speaking (microphone open), both eased. */
    let talk = 0;
    let listen = 0;
    const still = reducedMotion();

    const resize = () => {
      const r = box.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, r.width);
      h = Math.max(1, r.height);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      dirty.current = true;
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : undefined;
    ro?.observe(box);
    resize();

    const project = (p: Vec3, cy: number, sy_: number, cp: number, sp: number, scale: number): [number, number, number, number] => {
      const x1 = p[0] * cy + p[2] * sy_;
      const z1 = -p[0] * sy_ + p[2] * cy;
      const y2 = p[1] * cp - z1 * sp;
      const z2 = p[1] * sp + z1 * cp;
      const f = scale / (CAMERA - z2);
      return [w / 2 + x1 * f, h / 2 - y2 * f, z2, f];
    };

    const fit = (v: View) => Math.min(w / (w < h ? 1.8 : 2.3), h / 2.05) * CAMERA * 1.02 * v.zoom;
    const place = () => {
      const v = view.current;
      const box = el.getBoundingClientRect();
      const turn = [Math.cos(v.yaw), Math.sin(v.yaw), Math.cos(v.pitch), Math.sin(v.pitch), fit(v)] as const;
      return (p: Vec3): [number, number, number, number] => {
        const [x, y, z, f] = project(p, ...turn);
        return [x + box.left, y + box.top, z, f];
      };
    };
    brainOnScreen.place = place;

    const frame = (now: number) => {
      // the start screen covers the brain: wait, so that one gets all the speed
      if (document.documentElement.classList.contains('intro-closed')) {
        last = now;
        raf = requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const v = view.current;
      if (target.current) {
        const t = target.current;
        const k = 1 - Math.pow(0.001, dt);
        v.yaw += (t.yaw - v.yaw) * k;
        v.pitch += (t.pitch - v.pitch) * k;
        v.zoom += (t.zoom - v.zoom) * k;
        if (Math.abs(t.yaw - v.yaw) + Math.abs(t.pitch - v.pitch) + Math.abs(t.zoom - v.zoom) < 0.002) {
          Object.assign(v, t);
          target.current = null;
        }
        dirty.current = true;
      } else if (auto.current) {
        v.yaw += dt * 0.12;
        dirty.current = true;
      }
      const busy = stateRef.current === 'busy';
      if (!still) {
        talk += (voiceLevel() - talk) * Math.min(1, dt * 16);
        listen += ((isMicOpen() ? 1 : 0) - listen) * Math.min(1, dt * 5);
        for (const p of pulses) {
          p.t += dt * (busy ? 1.6 : 0.55);
          if (p.t >= 1) {
            p.t = 0;
            Object.assign(p, nextEdge());
          }
        }
        dirty.current = true;
      }
      if (dirty.current) draw();
      raf = requestAnimationFrame(frame);
    };

    const draw = () => {
      dirty.current = false;
      const v = view.current;
      const cy = Math.cos(v.yaw);
      const sy_ = Math.sin(v.yaw);
      const cp = Math.cos(v.pitch);
      const sp = Math.sin(v.pitch);
      // the brain is about 2 long and 1.6 high with its stem: fit it to the stage
      // on a narrow (portrait) screen the width limits it: let it use nearly all of it
      // fills about 85-90% of the stage
      const scale = fit(v);
      const lit = hover.current ?? activeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      // Jarvis' voice runs through the brain as a wave from the core outwards
      const beat = performance.now() / 1000;
      const swell = ([x, y, z]: Vec3) => (talk < 0.01 ? 0 : talk * Math.max(0, Math.sin(Math.hypot(x, y - 0.06, z) * 7 - beat * 9)));
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i].p;
        const push = 1 + swell(p) * 0.07;
        const [x, y, z, f] = project([p[0] * push, p[1] * push, p[2] * push], cy, sy_, cp, sp, scale);
        sx[i] = x;
        sy[i] = y;
        sz[i] = z;
        ss[i] = f;
      }

      // stars far around the brain; they turn slower (parallax)
      {
        const pcy = Math.cos(v.yaw * 0.35);
        const psy = Math.sin(v.yaw * 0.35);
        const pts = stars.map((st) => project(st.p, pcy, psy, cp, sp, scale * 0.82));
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = 'rgba(150,130,255,0.07)';
        ctx.beginPath();
        for (const [a, b] of starLinks) {
          ctx.moveTo(pts[a][0], pts[a][1]);
          ctx.lineTo(pts[b][0], pts[b][1]);
        }
        ctx.stroke();
        for (let i = 0; i < stars.length; i++) {
          const img = stars[i].gold ? (i % 3 === 0 ? glow.magenta : glow.gold) : i % 5 === 0 ? glow.teal : glow.star;
          if (!img) continue;
          const size = (stars[i].gold ? 7 : 5) * (pts[i][3] / CAMERA / 60);
          ctx.globalAlpha = stars[i].gold ? 0.55 : 0.4;
          ctx.drawImage(img, pts[i][0] - size / 2, pts[i][1] - size / 2, size, size);
        }
        ctx.globalAlpha = 1;
      }

      // soft volumetric glow inside the glass
      {
        const [gx, gy, , gf] = project([0, 0.05, 0], cy, sy_, cp, sp, scale);
        const rad = gf * (0.82 + talk * 0.25);
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
        g.addColorStop(0, `rgba(240,234,255,${0.22 + talk * 0.4})`);
        g.addColorStop(0.22, `rgba(124,92,255,${0.12 + talk * 0.18})`);
        g.addColorStop(0.55, 'rgba(90,60,200,0.035)');
        g.addColorStop(1, 'rgba(20,10,45,0)');
        ctx.fillStyle = g;
        ctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
      }

      // gyri: curved glass lines over the cortex. Like real glass, they shine brightest at the edge of the shape
      // (where the surface turns away from you): a cyan-white rim around a violet body. The chosen area takes its colour.
      ctx.lineWidth = 1.1;
      for (const st of strands) {
        const isLit = !!lit && st.region === lit;
        const seg = 7;
        for (let k = 0; k < st.pts.length - 1; k += seg) {
          ctx.beginPath();
          let zSum = 0;
          let rim = 0;
          const wave = swell(st.pts[k]);
          const push = 1 + wave * 0.07;
          let cnt = 0;
          for (let i = k; i <= Math.min(st.pts.length - 1, k + seg); i++) {
            const pt = st.pts[i];
            const [x, y, z] = project([pt[0] * push, pt[1] * push, pt[2] * push], cy, sy_, cp, sp, scale);
            // surface normal of the hemisphere, turned like the brain: its depth part says how much it faces you
            const nx = (pt[0] - st.c[0]) / st.r[0];
            const ny = (pt[1] - st.c[1]) / st.r[1];
            const nz = (pt[2] - st.c[2]) / st.r[2];
            const nl = Math.hypot(nx, ny, nz) || 1;
            const z1 = -nx * sy_ + nz * cy;
            const facing = Math.abs((ny * sp + z1 * cp) / nl);
            rim += 1 - facing;
            zSum += z;
            cnt++;
            if (i === k) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          const depth = (zSum / cnt + 1.2) / 2.4;
          const r = Math.pow(rim / cnt, 2.2);
          if (isLit) ctx.strokeStyle = `rgba(${REGION_COLOR[st.region]},${0.3 + depth * 0.5 + r * 0.2})`;
          else if (r > 0.42) ctx.strokeStyle = `rgba(150,236,255,${0.06 + depth * 0.22 + r * 0.5 + wave * 0.3})`;
          else ctx.strokeStyle = `rgba(178,156,255,${0.04 + depth * 0.26 + r * 0.25 + wave * 0.45})`;
          ctx.stroke();
        }
      }

      // links, in three depth bands so the back of the brain fades
      ctx.lineWidth = 0.8;
      for (const band of [0, 1, 2]) {
        for (const litPass of [false, true]) {
          ctx.beginPath();
          let any = false;
          for (const [a, b] of edges) {
            const z = (sz[a] + sz[b]) / 2;
            const zb = z < -0.35 ? 0 : z < 0.35 ? 1 : 2;
            if (zb !== band) continue;
            const isLit = !!lit && nodes[a].region === lit && nodes[b].region === lit;
            if (isLit !== litPass) continue;
            ctx.moveTo(sx[a], sy[a]);
            ctx.lineTo(sx[b], sy[b]);
            any = true;
          }
          if (!any) continue;
          const alpha = [0.04, 0.09, 0.17][band];
          ctx.strokeStyle = litPass && lit ? `rgba(${REGION_COLOR[lit]},${alpha * 2.6})` : band === 2 ? `rgba(110,220,255,${alpha})` : `rgba(140,112,255,${alpha * 1.15})`;
          ctx.stroke();
        }
      }

      // nodes; an area whose agent is working breathes softly in its signal colour
      const acts = activityRef.current;
      const breath = still ? 1 : 0.78 + 0.22 * Math.sin(performance.now() / 650);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const depth = (sz[i] + 1.2) / 2.4; // 0 back … 1 front
        const isLit = !!lit && n.region === lit;
        const act = acts[n.region];
        const base = ss[i] / CAMERA / 60;
        const img = isLit ? areaGlow[n.region] : act ? actGlow[act] : n.part === 'core' ? (i % 4 === 0 ? glow.violet : glow.core) : n.spark ? (i % 3 === 0 ? glow.magenta : glow.spark) : glow.body;
        if (!img) continue;
        const size = (isLit ? 13 : n.spark ? 10 : act ? 11 : 4.6) * base * (0.5 + depth * 0.65) * (n.part === 'core' ? 1.3 : 1);
        ctx.globalAlpha = Math.max(0.06, Math.min(1, 0.12 + depth * 0.9)) * (isLit ? 1 : act ? 0.9 * breath : n.spark ? 0.8 : n.part === 'core' ? 0.85 : 0.38) * (1 + swell(n.p) * 1.6);
        ctx.drawImage(img, sx[i] - size / 2, sy[i] - size / 2, size, size);
      }

      // signals travelling along links
      if (!still) {
        const busy = stateRef.current === 'busy';
        for (const p of pulses) {
          const [a, b] = edges[p.e];
          const pg = p.flow ? glow.teal : busy ? glow.emerald : p.e % 3 === 0 ? glow.magenta : p.e % 2 ? glow.violet : glow.teal;
          if (!pg) continue;
          // a short comet: the head and two fading points behind it
          for (let k = 0; k < (p.flow ? 3 : 1); k++) {
            const t = Math.max(0, p.t - k * 0.09);
            const x = sx[a] + (sx[b] - sx[a]) * t;
            const y = sy[a] + (sy[b] - sy[a]) * t;
            const size = (p.flow ? 11 : 9) * (ss[a] / CAMERA / 60) * (1 - k * 0.25);
            ctx.globalAlpha = (p.flow ? 0.95 : busy ? 0.85 : 0.4) * (1 - k * 0.35);
            ctx.drawImage(pg, x - size / 2, y - size / 2, size, size);
          }
        }
      }
      // while you speak, light runs from the outside to the core
      if (listen > 0.02 && glow.teal) {
        const [mx, my] = project([0, 0.06, 0.06], cy, sy_, cp, sp, scale);
        for (let i = 0; i < nodes.length; i += 9) {
          if (nodes[i].part === 'core') continue;
          const t = (beat * 0.75 + ((i * 0.618) % 1)) % 1;
          const size = 9 * (ss[i] / CAMERA / 60) * (1.15 - t * 0.6);
          ctx.globalAlpha = listen * Math.sin(t * Math.PI) * 0.9;
          ctx.drawImage(glow.teal, sx[i] + (mx - sx[i]) * t * t - size / 2, sy[i] + (my - sy[i]) * t * t - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // the labels follow the brain; areas facing away are dimmed but stay clickable
      for (const r of BRAIN_REGIONS) {
        const btn = hotspots.current[r.id];
        if (!btn) continue;
        const [x, y, z] = project(r.anchor, cy, sy_, cp, sp, scale);
        btn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        btn.classList.toggle('is-behind', r.id !== 'core' && z < -0.15);
      }
    };

    raf = requestAnimationFrame(frame);

    // ---- pointer: drag to turn, pinch to zoom, click an area ----
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    const pick = (cx: number, cy_: number): RegionId | null => {
      const r = el.getBoundingClientRect();
      const x = cx - r.left;
      const y = cy_ - r.top;
      let best = -1;
      let bestD = 26 * 26;
      for (let i = 0; i < nodes.length; i++) {
        if (sz[i] < -0.6) continue; // reach the front of the glass first
        const dx = sx[i] - x;
        const dy = sy[i] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return best >= 0 ? nodes[best].region : null;
    };
    const stopAuto = () => {
      auto.current = false;
      target.current = null;
    };
    const down = (e: PointerEvent) => {
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        /* not every pointer can be captured; dragging still works inside the stage */
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        const r = pick(e.clientX, e.clientY);
        if (r !== hover.current) {
          hover.current = r;
          setHovered(r);
          el.style.cursor = r ? 'pointer' : 'grab';
          dirty.current = true;
        }
        return;
      }
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 4) stopAuto();
      const v = view.current;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) v.zoom = clamp(v.zoom * (d / pinch), ZOOM_MIN, ZOOM_MAX);
        pinch = d;
        setZoomPct(Math.round(v.zoom * 100));
      } else {
        v.yaw += dx * 0.008;
        v.pitch = clamp(v.pitch + dy * 0.006, -1.2, 1.2);
        el.style.cursor = 'grabbing';
      }
      dirty.current = true;
    };
    const up = (e: PointerEvent) => {
      const wasClick = pointers.size === 1 && moved <= 4;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = 0;
      el.style.cursor = hover.current ? 'pointer' : 'grab';
      if (wasClick) {
        const r = pick(e.clientX, e.clientY);
        if (r) setActive(r);
      }
    };
    const leave = () => {
      if (pointers.size) return;
      hover.current = null;
      setHovered(null);
      dirty.current = true;
    };
    // wheel or trackpad pinch zooms; a sideways trackpad swipe turns the brain
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      stopAuto();
      const v = view.current;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        v.yaw -= e.deltaX * 0.006;
      } else {
        const unit = e.deltaMode === 1 ? 16 : 1;
        v.zoom = clamp(v.zoom * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.012 : 0.0016)), ZOOM_MIN, ZOOM_MAX);
        setZoomPct(Math.round(v.zoom * 100));
      }
      dirty.current = true;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      if (brainOnScreen.place === place) brainOnScreen.place = undefined;
      ro?.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('wheel', wheel);
    };
  }, []);

  const zoomBy = (factor: number) => {
    auto.current = false;
    target.current = zoomed(view.current, target.current, factor);
    setZoomPct(Math.round(target.current.zoom * 100));
  };
  const reset = () => {
    const v = view.current;
    // turn back the short way
    const turns = Math.round((v.yaw - START.yaw) / (Math.PI * 2));
    v.yaw -= turns * Math.PI * 2;
    target.current = { ...START };
    auto.current = !reducedMotion();
    setZoomPct(100);
  };
  const onKey = (e: ReactKeyboardEvent) => {
    const v = view.current;
    const step = 0.18;
    let handled = true;
    auto.current = false;
    if (e.key === 'ArrowLeft') target.current = { ...v, yaw: v.yaw - step };
    else if (e.key === 'ArrowRight') target.current = { ...v, yaw: v.yaw + step };
    else if (e.key === 'ArrowUp') target.current = { ...v, pitch: clamp(v.pitch - step, -1.2, 1.2) };
    else if (e.key === 'ArrowDown') target.current = { ...v, pitch: clamp(v.pitch + step, -1.2, 1.2) };
    else if (e.key === '+' || e.key === '=') zoomBy(1.2);
    else if (e.key === '-' || e.key === '_') zoomBy(1 / 1.2);
    else if (e.key === '0') reset();
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const close = () => {
    const id = active;
    setActive(null);
    if (id) hotspots.current[id]?.focus();
  };

  return (
    <div className={`brain3d brain3d--${state}`}>
      <div
        ref={wrap}
        className="brain3d__stage"
        tabIndex={0}
        role="group"
        aria-label="Interactief brein. Pijltjestoetsen draaien, plus en min zoomen, 0 zet terug. Kies een gebied met de knoppen."
        onKeyDown={onKey}
      >
        <span className="brain3d__halo" aria-hidden="true" />
        <canvas ref={canvas} className="brain3d__canvas" aria-hidden="true" />
        <ul className="brain3d__regions" aria-label="Hersengebieden">
          {BRAIN_REGIONS.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                ref={(b) => {
                  hotspots.current[r.id] = b;
                }}
                className={`hotspot hotspot--${r.id} ${active === r.id ? 'is-open' : ''} ${hovered === r.id ? 'is-hover' : ''} ${activity[r.id] ? `hotspot--act-${activity[r.id]}` : ''}`}
                aria-label={`${r.label}${activity[r.id] === 'working' ? ', agent aan het werk' : activity[r.id] === 'waiting' ? ', wacht op jou' : activity[r.id] === 'error' ? ', fout' : ''}`}
                aria-describedby={`hint-${r.id}`}
                aria-expanded={active === r.id}
                aria-controls="brain-region-panel"
                onClick={() => setActive(active === r.id ? null : r.id)}
                onPointerEnter={() => {
                  hover.current = r.id;
                  setHovered(r.id);
                }}
                onPointerLeave={() => {
                  hover.current = null;
                  setHovered(null);
                }}
                onFocus={() => {
                  hover.current = r.id;
                  setHovered(r.id);
                }}
                onBlur={() => {
                  hover.current = null;
                  setHovered(null);
                }}
              >
                <span className="hotspot__dot" aria-hidden="true" />
                <span className="hotspot__tip">
                  <span className="hotspot__label">{r.label}</span>
                  <span id={`hint-${r.id}`} className="hotspot__hint">
                    {r.hint}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="brain3d__controls" role="group" aria-label="Brein bedienen">
        <button type="button" className="brain3d__ctl" onClick={() => zoomBy(1.25)} aria-label="Inzoomen" title="Inzoomen (+)">
          +
        </button>
        <span className="brain3d__zoom mono" aria-live="polite">
          {zoomPct}%
        </span>
        <button type="button" className="brain3d__ctl" onClick={() => zoomBy(0.8)} aria-label="Uitzoomen" title="Uitzoomen (−)">
          −
        </button>
        <button type="button" className="brain3d__ctl brain3d__ctl--wide" onClick={() => (setActive(null), reset())} title="Terug naar beginstand (0). Sleep om te draaien, scroll of knijp om te zoomen.">
          Reset
        </button>
      </div>

      {region && <RegionPanel region={region} counts={counts} agents={agents} headingRef={panelHeading} onClose={close} onCommand={onCommand} onVoice={onVoice} />}
    </div>
  );
}

/** Status and next step for one area, from the agents' real state and your own counts only. */
export function regionStatus(region: BrainRegion, agents: AgentState[] | undefined, counts: Record<string, number | undefined>): { status: string; tone: 'gold' | 'teal' | 'rose' | 'silver'; next: string } {
  const mine = (agents ?? []).filter((a) => region.agents.includes(a.id));
  const failing = mine.find((a) => a.status === 'error');
  const waiting = mine.find((a) => a.status === 'waiting');
  const working = mine.find((a) => a.status === 'working');
  const counted = region.links.filter((l) => l.count && counts[l.count] !== undefined);
  const open = counted.reduce((n, l) => n + (counts[l.count!] ?? 0), 0);
  if (failing) return { status: `${failing.name} gaf een fout`, tone: 'rose', next: 'Bekijk de taak in Task Queue en probeer opnieuw.' };
  if (waiting) return { status: `${waiting.name} wacht op jou`, tone: 'teal', next: 'Keur het verzoek goed of af in Approvals.' };
  if (working) return { status: `${working.name} is aan het werk`, tone: 'gold', next: working.activeJob ? `Bezig met: ${working.activeJob.step ?? working.activeJob.title}` : 'Volg de voortgang in Task Queue.' };
  if (!agents) return { status: 'Status laden…', tone: 'silver', next: `Open ${region.module.label} om verder te gaan.` };
  if (counted.length && open > 0) return { status: 'Rustig', tone: 'silver', next: counted.map((l) => `${counts[l.count!]} open in ${l.label}`).join(', ') + '.' };
  return { status: 'Rustig', tone: 'silver', next: region.id === 'core' ? 'Typ hieronder wat je digitale team moet doen.' : `Niets open. Begin in ${region.module.label}.` };
}

/** The task an agent of this area is doing now, from its real state only. */
function currentTask(region: BrainRegion, agents: AgentState[] | undefined): string {
  const busy = (agents ?? []).find((a) => region.agents.includes(a.id) && a.activeJob);
  if (!agents) return 'laden…';
  return busy?.activeJob ? `${busy.name}: ${busy.activeJob.title}` : 'Geen taak';
}

function RegionPanel({
  region,
  counts,
  agents,
  headingRef,
  onClose,
  onCommand,
  onVoice,
}: {
  region: BrainRegion;
  counts: Record<string, number | undefined>;
  agents?: AgentState[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  onCommand: () => void;
  onVoice: () => void;
}) {
  const st = regionStatus(region, agents, counts);
  const extra = region.links.filter((l) => l.href !== region.module.href);
  return (
    <section
      id="brain-region-panel"
      className="region-panel"
      aria-labelledby="region-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="region-panel__head">
        <h2 id="region-title" ref={headingRef} tabIndex={-1} className="region-panel__title">
          {region.label}
        </h2>
        <button type="button" className="region-panel__close" onClick={onClose} aria-label="Paneel sluiten">
          ×
        </button>
      </header>
      <p className={`region-panel__status sig-text--${st.tone}`}>
        <span className={`sig-dot sig--${st.tone}`} aria-hidden="true" /> {st.status}
      </p>
      <dl className="region-panel__facts">
        <dt>Huidige taak</dt>
        <dd>{currentTask(region, agents)}</dd>
        <dt>Volgende stap</dt>
        <dd className="region-panel__next">{st.next}</dd>
      </dl>
      <div className="region-panel__actions">
        {region.module.href.startsWith('#/') ? (
          <a className="region-panel__open" href={region.module.href} aria-label={`Open ${region.module.label}`}>
            Open module <span className="region-panel__module">· {region.module.label}</span>
          </a>
        ) : (
          <button
            type="button"
            className="region-panel__open"
            onClick={() => {
              onClose();
              onCommand();
            }}
          >
            Opdracht typen
          </button>
        )}
        {region.id === 'core' && (
          <button
            type="button"
            className="region-panel__more"
            onClick={() => {
              onClose();
              onVoice();
            }}
          >
            Praten met Jarvis
          </button>
        )}
      </div>
      {extra.filter((l) => l.href).length > 0 && (
        <ul className="region-panel__links" aria-label="Ook in dit gebied">
          {extra
            .filter((l) => l.href)
            .map((l) => (
              <li key={l.label}>
                <a className="region-panel__more" href={l.href}>
                  {l.label}
                  {l.count ? <span className="mono"> {counts[l.count] ?? '–'}</span> : null}
                </a>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
