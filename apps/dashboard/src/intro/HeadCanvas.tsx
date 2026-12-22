import { useEffect, useRef, type RefObject } from 'react';
import { brain, brainOnScreen, sprite } from '../home/BrainCanvas';
import type { Vec3 } from '../home/brainModel';
import { voiceLevel } from '../voice/jarvis';
import { buildHead, smooth, type HeadGeometry, type HeadPoint } from './headModel';

export type HeadPhase = 'asleep' | 'awake' | 'opening';

const CAMERA = 5.2;
/** The lines and points leave the head for the brain, from the top down. */
const FLOW_MS = 1850;
const LEAVE_MS = 450;
/** From the light on the left to the light on the right, in the colours of the brain. */
const COLORS = ['122,240,255', '126,204,255', '150,164,255', '182,132,255', '226,108,240'];
const LEVELS = 12;

let head: HeadGeometry | undefined;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The living head: turns with your pointer, moves its mouth with the voice, and flows into the brain when you enter. */
export function HeadCanvas({ phase, look }: { phase: HeadPhase; look: RefObject<{ x: number; y: number }> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext?.('2d');
    if (!el || !ctx) return; // no canvas: the words and the button still work
    const { nodes: brainNodes, edges: brainEdges, strands: brainStrands, stars } = brain();
    const { strands, nodes, edges, eye } = (head ??= buildHead(brainNodes.length));
    const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const goal = brainNodes.map((_, i) => i).sort((a, b) => brainNodes[b].p[1] - brainNodes[a].p[1]);
    const glow = {
      body: sprite('rgba(196,186,255,1)'),
      gold: sprite('rgba(255,181,71,1)'),
      magenta: sprite('rgba(255,79,216,1)'),
      cyan: sprite('rgba(47,230,255,1)'),
      violet: sprite('rgba(140,108,255,1)'),
      star: sprite('rgba(214,210,255,1)', 32),
    };
    const spot = (img: HTMLCanvasElement | undefined, x: number, y: number, w: number, h: number, alpha: number) => {
      if (!img || alpha < 0.01) return;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    };

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    let wake = 0;
    let talk = 0;
    let openedAt = 0;
    let [yaw, pitch] = [0, 0.2];
    const nx = new Float32Array(nodes.length);
    const ny = new Float32Array(nodes.length);
    const na = new Float32Array(nodes.length);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = still ? 0 : now / 1000;
      const phase = phaseRef.current;
      if (phase === 'opening') openedAt ||= now;
      const open = openedAt ? now - openedAt : 0;
      if (phase !== 'asleep') wake = still ? 1 : Math.min(1, wake + dt / 1.1);
      talk += (voiceLevel() - talk) * Math.min(1, dt * 22);
      const ease = Math.min(1, dt * 4);
      yaw += ((still ? 0 : look.current.x * 0.55 + Math.sin(time * 0.45) * 0.13) - yaw) * ease;
      pitch += ((still ? 0.2 : 0.2 + look.current.y * 0.26 + Math.sin(time * 0.31) * 0.03) - pitch) * ease;

      const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      const unit = Math.min(h * 0.222, w * 0.45);
      const [midX, midY] = [w / 2, h * 0.375];
      const inHead = ([x, y, z]: Vec3): [number, number, number, number] => {
        // the lower lip and the jaw drop while it speaks
        const yy = y - talk * 0.055 * smooth(-0.54, -0.57, y) * smooth(-1.5, -1.05, y) * smooth(-0.1, 0.4, z);
        const x1 = x * cy + z * sy;
        const z1 = z * cy - x * sy;
        const y2 = yy * cp - z1 * sp;
        const z2 = yy * sp + z1 * cp;
        const f = (unit * CAMERA) / (CAMERA - z2);
        return [midX + x1 * f, midY - y2 * f, z2, f];
      };
      /** How bright and which colour the skin is at a point: a cyan light left, a violet and magenta light right. */
      const shade = ({ p, n, glow: extra = 0 }: HeadPoint): [number, number] => {
        const x1 = n[0] * cy + n[2] * sy;
        const z1 = n[2] * cy - n[0] * sy;
        const y2 = n[1] * cp - z1 * sp;
        const z2 = n[1] * sp + z1 * cp;
        const rim = (1 - Math.min(1, Math.abs(z2))) ** 2;
        const left = Math.max(0, -0.86 * x1 + 0.3 * y2 + 0.3 * z2) ** 2;
        const right = Math.max(0, 0.9 * x1 - 0.08 * y2 + 0.24 * z2) ** 2;
        const top = Math.max(0, 0.8 * y2 + 0.55 * z2) ** 5;
        const seen = z2 > 0 ? 1 : 0.16;
        // the neck fades out below, and stays dark where the jaw hangs in front of it
        const neck = p[1] < -0.74 && Math.hypot(p[0], p[2] + 0.18) < 0.55 ? 0.8 * smooth(-1.58, -1.08, p[1]) * smooth(-0.8, -1.05, p[1]) : 1;
        const on = 0.2 + 0.8 * smooth(p[1] - 0.25, p[1] + 0.05, -1.7 + wake * 3.2);
        return [(0.05 + 0.75 * left + 0.65 * right + 0.3 * top + 0.4 * rim + extra) * seen * neck * on, 0.5 + 0.5 * ((right - left) / (right + left + 0.12))];
      };
      // before it wakes the head is a cloud of loose light; waking pulls it together, from the bottom up
      const loose = (y: number) => 1 - smooth(0, 0.6, wake - 0.32 * smooth(-1.6, 1.24, y));
      const flow = (order: number) => (openedAt && !still ? smooth(0, 1, (open - 120 - order * 420) / (FLOW_MS - 540)) : 0);
      const toBrain = brainOnScreen.place?.();
      // no brain on this page: the light spreads out over the screen
      const inBrain = toBrain ?? (([x, y, z]: Vec3): [number, number, number, number] => [w / 2 + (z * w) / 2, h / 2 - y * h * 0.6, x, h * 0.4]);

      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const leave = 1 - smooth(FLOW_MS - 100, FLOW_MS - 100 + LEAVE_MS, open);

      // the same stars as around the brain
      stars.forEach((st, i) => {
        const x = w / 2 + (st.p[0] / 4.4) * w * 0.62 + yaw * st.p[2] * 14;
        const y = h / 2 - (st.p[1] / 2.4) * h * 0.55 + pitch * st.p[2] * 14;
        const size = st.gold ? 6 : 4;
        spot(st.gold ? (i % 3 ? glow.gold : glow.magenta) : i % 5 ? glow.star : glow.cyan, x, y, size, size, (st.gold ? 0.5 : 0.35) * leave);
      });

      // light inside the glass
      {
        const t = flow(0.5);
        const to = inBrain([0, 0.05, 0]);
        const [x, y, r] = [mix(midX, to[0], t), mix(midY, to[1], t), mix(unit * 1.5, to[3] * 0.82, t)];
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const a = (0.35 + 0.65 * wake) * leave * (1 + talk * 0.5);
        g.addColorStop(0, `rgba(96,150,220,${0.17 * a})`);
        g.addColorStop(0.45, `rgba(92,84,220,${0.075 * a})`);
        g.addColorStop(1, 'rgba(20,10,45,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }

      // the lines, gathered by colour and brightness so that the screen draws them in a few strokes
      const paths = new Map<number, Path2D>();
      strands.forEach((line, s) => {
        const t = flow(1 - s / strands.length);
        const target = brainStrands[Math.floor(((strands.length - 1 - s) * 29) % brainStrands.length)];
        const drift = loose(-1.6 + (2.84 * s) / strands.length);
        const wave = 0.86 + 0.14 * Math.sin(time * 1.4 - s * 0.16) + talk * 0.35;
        let prev: [number, number, number, number] | undefined;
        line.forEach((pt, i) => {
          const before = line[i - 1];
          // from the jaw to the neck behind it is not one line
          if (!pt || (before && Math.abs(before.p[2] - pt.p[2]) > 0.16)) prev = undefined;
          if (!pt) return;
          const [hx, hy] = inHead(pt.p);
          let [x, y] = [hx, hy];
          let [bright, hue] = shade(pt);
          if (drift > 0) {
            x += Math.sin(s * 1.7 + i * 0.05 + time * 0.5) * drift * unit * 0.42;
            y += Math.sin(i * 0.09 + s * 2.3 + time * 0.4) * drift * unit * 0.3;
            bright *= 1 - drift * 0.55;
          }
          bright *= wave;
          if (t > 0) {
            const at = (i / (line.length - 1)) * (target.pts.length - 1);
            const k = Math.min(target.pts.length - 2, Math.floor(at));
            const a = inBrain(target.pts[k]);
            const b = inBrain(target.pts[k + 1]);
            const arc = Math.sin(t * Math.PI) * unit * 0.35;
            x = mix(hx, mix(a[0], b[0], at - k), t) + Math.sin(s * 0.5 + t * 3) * arc;
            y = mix(hy, mix(a[1], b[1], at - k), t) + Math.cos(s * 0.4 + t * 2) * arc * 0.6;
            bright = mix(bright, 0.2 * (0.6 + a[2] * 0.4), t);
            hue = mix(hue, 0.45, t);
          }
          if (prev) {
            const level = Math.round(Math.min(1, (bright + prev[2]) / 2) * LEVELS);
            if (level > 0) {
              const key = level * 10 + Math.round(((hue + prev[3]) / 2) * (COLORS.length - 1));
              let path = paths.get(key);
              if (!path) paths.set(key, (path = new Path2D()));
              path.moveTo(prev[0], prev[1]);
              path.lineTo(x, y);
            }
          }
          prev = [x, y, bright, hue];
        });
      });
      ctx.globalAlpha = leave;
      ctx.lineCap = 'round';
      for (const [key, path] of paths) {
        const level = Math.floor(key / 10) / LEVELS;
        ctx.lineWidth = 0.75 + level * 0.8;
        ctx.strokeStyle = `rgba(${COLORS[key % 10]},${level})`;
        ctx.stroke(path);
      }

      // points and the thin links between them
      nodes.forEach((n, i) => {
        const [x, y] = inHead(n.p);
        const t = flow(i / nodes.length);
        const drift = loose(n.p[1]) * unit * (0.35 + ((i * 0.618) % 1) * 1.1);
        const to = t > 0 ? inBrain(brainNodes[goal[i]].p) : undefined;
        const arc = Math.sin(t * Math.PI) * unit * 0.5;
        nx[i] = to ? mix(x, to[0], t) + Math.sin(i * 2.4) * arc : x + Math.sin(i * 2.4 + time * 0.25) * drift;
        ny[i] = to ? mix(y, to[1], t) + Math.cos(i * 1.7) * arc : y + Math.cos(i * 1.7 + time * 0.3) * drift;
        na[i] = mix(Math.max(shade(n)[0], 0.2 * loose(n.p[1])), 0.4, t);
      });
      const between = flow(0.5);
      const links = (list: [number, number][], of: (i: number) => number, alpha: number) => {
        if (alpha < 0.01) return;
        const near = new Path2D();
        for (const [a, b] of list) {
          const [i, j] = [of(a), of(b)];
          if (na[i] + na[j] < 0.12) continue;
          near.moveTo(nx[i], ny[i]);
          near.lineTo(nx[j], ny[j]);
        }
        ctx.globalAlpha = 1;
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = `rgba(128,150,255,${alpha})`;
        ctx.stroke(near);
      };
      links(edges, (i) => i, 0.13 * smooth(0.5, 1, wake) * (1 - smooth(0, 0.35, between)) * leave);
      if (between > 0.65) links(brainEdges, (i) => back[i], 0.13 * smooth(0.65, 1, between) * leave);
      nodes.forEach((_, i) => {
        const spark = i % 9 === 0;
        const beat = spark ? 0.7 + 0.3 * Math.sin(time * 2 + i) : 1;
        const size = ((spark ? 11 : 4.6) * unit) / 200;
        spot(spark ? (i % 27 === 0 ? glow.magenta : i % 18 === 0 ? glow.cyan : glow.gold) : glow.body, nx[i], ny[i], size, size, na[i] * (spark ? 2.4 : 1.15) * beat * leave);
      });

      // the eyes light up last; when you enter they flare and give their light to the lines
      const start = smooth(0.62, 1, wake) * (wake < 1 && Math.sin(now / 24) > 0.55 ? 0.3 : 1);
      const flare = openedAt ? 1 + 1.6 * Math.sin(Math.min(1, open / 420) * Math.PI) : 1;
      const lit = start * (1 - smooth(300, 620, open)) * (0.9 + 0.1 * Math.sin(time * 1.6) + talk * 0.25);
      if (lit > 0.01) {
        for (const side of [-1, 1]) {
          const ring = eye.map(([x, y, z]) => inHead([x * side, y, z]));
          const x = ring.reduce((n, p) => n + p[0], 0) / ring.length;
          const y = ring.reduce((n, p) => n + p[1], 0) / ring.length;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-side * 0.27);
          spot(glow.violet, 0, 0, unit * 0.95 * flare, unit * 0.5 * flare, 0.4 * lit);
          spot(glow.cyan, 0, 0, unit * 0.5 * flare, unit * 0.19 * flare, 0.75 * lit);
          ctx.restore();
          const shape = new Path2D();
          ring.forEach(([px, py], i) => (i ? shape.lineTo(px, py) : shape.moveTo(px, py)));
          shape.closePath();
          const g = ctx.createRadialGradient(x, y, 0, x, y, unit * 0.13);
          g.addColorStop(0, 'rgba(255,255,255,1)');
          g.addColorStop(0.45, 'rgba(190,246,255,0.95)');
          g.addColorStop(1, 'rgba(60,200,255,0.55)');
          ctx.globalAlpha = Math.min(1, lit);
          ctx.fillStyle = g;
          ctx.fill(shape);
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    const back: number[] = [];
    goal.forEach((g, i) => (back[g] = i));
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [look]);

  return <canvas ref={canvas} className="intro__head" aria-hidden="true" />;
}
