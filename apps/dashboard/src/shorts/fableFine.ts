import { Vector3 } from 'three';
import { city, clamp, DAWN, flash, frame, mix, mixV, NIGHT, pop, ramp, rnd, say, shot, tagsOver, walk, World, type C2, type Fable, type Pose, type Tag, type V } from './fable';

/**
 * Above everybody's head stands what they say: I'M FINE. A girl finds glasses that show what is really there. At last
 * she looks at her own reflection, and somebody asks.
 */
const SAYS = 'I\'M FINE', GOLD = '#ffd60a', TRUE = '#ff5a5a', SOFT = '#9fe3b0';
const TINTS = ['#ff8f6b', '#6bc7ff', '#8fe08a', '#ffcf5a', '#c79bff', '#ff9ec4', '#6fe0d0'];
const TURN = 29;

export function fine(): Fable {
  const w = new World();
  city(w);
  const g = w.cast;
  const cues: Fable['cues'] = [[0, 'hit', 0.7], [2.3, 'pop'], [4.3, 'warm', 0.7], [5.2, 'thud', 0.8], [7.6, 'whoosh'], [9, 'no', 0.8], [11.2, 'whoosh'], [12.6, 'no', 0.8], [14.8, 'whoosh'], [16.4, 'no'], [18.4, 'whoosh'], [22.2, 'whoosh'], [23.6, 'thud', 0.8], [26.6, 'warm'], [TURN, 'give'], [32.6, 'pop'], [33, 'pop'], [33.4, 'pop'], [33.8, 'rise', 0.7], [37, 'end']];
  return {
    dur: 40.5, lift: TURN, cues,
    draw(t: number, c: C2) {
      const tags: Tag[] = [];
      const day = ramp(t, 31.6, 34.6);
      let see = 0;
      const girl = (p: Partial<Pose> & { at: V }, specs = true) => {
        const q = g.person({ child: 0.95, col: '#fff3d6', glow: mix(1.25, 0.95, day), scarf: GOLD, hair: '#7a4a2a', t, ...p });
        if (specs) {
          // The glasses follow the head.
          const yaw = (p.turn ?? 0) + (p.head?.[0] ?? 0);
          const f = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
          const s = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
          const at = (x: number, y: number, z: number) => q.head.clone().addScaledVector(s, x * q.r).addScaledVector(f, z * q.r).add(new Vector3(0, y * q.r, 0));
          for (const x of [-0.34, 0.34]) for (let i = 0; i < 14; i++) { const [m, n] = [i, i + 1].map((v) => (v / 14) * Math.PI * 2); g.seg(at(x + Math.cos(m) * 0.27, 0.1 + Math.sin(m) * 0.27, 0.99), at(x + Math.cos(n) * 0.27, 0.1 + Math.sin(n) * 0.27, 0.99), 0.014, GOLD, 2.2, 0); }
          g.seg(at(-0.08, 0.12, 1.03), at(0.08, 0.12, 1.03), 0.013, GOLD, 2.2, 0);
        }
        return q;
      };
      const crowd = (n: number, z0: number, gap: number, still = 0, tint = 0) => {
        for (let i = 0; i < n; i++) {
          const s = i % 2 ? 1 : -1;
          const back = rnd(i + 50) > 0.55;
          const v = (0.9 + rnd(i + 9) * 0.5) * (back ? -1 : 1);
          const at: V = [s * (gap + rnd(i) * (4.3 - gap)), 0, z0 - ((((rnd(i + 200) * 34 - (still ? 20 : t) * v) % 34) + 34) % 34)];
          const on = ramp(tint, rnd(i + 5) * 0.7, rnd(i + 5) * 0.7 + 0.3);
          const pair = still && i % 4 < 2;
          const q = g.person({ at, turn: still ? (pair ? (s > 0 ? -1.4 : 1.4) : rnd(i) * 6) : back ? Math.PI : 0, size: 0.92 + rnd(i + 3) * 0.2, col: on > 0.5 ? TINTS[i % 7] : ['#8d94b4', '#7c83a6', '#9aa0bd'][i % 3], glow: on > 0.5 ? 1.05 : 0.9, face: on > 0.5 ? 'glad' : back && !still ? undefined : 'happy', skirt: i % 3 === 0 ? '#6f7598' : undefined, ...(still ? { hands: on > 0.5 ? [[0, -0.2, 0.36], [0, -0.2, 0.36]] as [V, V] : undefined } : walk(t * Math.abs(v) * 0.82 + rnd(i + 70))) });
          tags.push({ p: q.over, txt: on > 0.5 ? 'THANKS FOR ASKING' : see > 0.5 ? ['LONELY', 'SCARED', 'SO TIRED', 'MISSES HER', 'NOT OK', 'LOST', 'CRIED TODAY'][i % 7] : SAYS, col: on > 0.5 ? GOLD : see > 0.5 ? TRUE : SOFT });
        }
      };
      g.begin();
      w.lamp.intensity = 0;
      if (t < 2.3) {
        // Everybody smiles and says the same. One of them drops a tear.
        crowd(56, -1.4, 1.1);
        for (const [i, x] of [-1.15, 0, 1.15].entries()) {
          const q = g.person({ at: [x, 0, i === 1 ? 0.3 : -0.3], turn: -x * 0.2, col: ['#7c83a6', '#9aa0bd', '#8d94b4'][i], glow: 1.7, face: t > 1.2 && i === 1 ? 'cry' : 'happy', size: 1.02, head: [0, 0, 0.06 * Math.sin(t * 3 + i)] });
          tags.push({ p: q.over, txt: SAYS, col: SOFT, big: i === 1 ? 1.25 : 0.95 });
        }
        shot(w.cam, t / 2.3, [0, 1.65, 4.9], [0, 1.7, 3.2], [0, 1.6, 0], [0, 1.68, 0], 40);
      } else if (t < 5.2) {
        // A pair of glasses on the street.
        const u = t - 2.3;
        const bend = ramp(u, 0.5, 1) * (1 - ramp(u, 1.3, 1.7));
        crowd(50, -2.6, 1.0);
        const on = u > 1.7;
        const q = girl({ at: [0, 0, 0], face: on ? 'scared' : 'calm', lean: bend * 1.1, sink: bend * 0.3, hands: on && u < 2.1 ? [[-0.16, 0.36, 0.3], [0.16, 0.36, 0.3]] : [[-0.07, mix(-0.55, -0.5, bend), 0.1 + bend * 0.2], [0.07, mix(-0.55, -0.5, bend), 0.1 + bend * 0.2]] }, on);
        if (!on) { const y = u < 1 ? 0.06 : mix(0.06, 1.0, ramp(u, 1, 1.7)); for (const x of [-0.11, 0.11]) for (let i = 0; i < 14; i++) { const [m, n] = [i, i + 1].map((v) => (v / 14) * Math.PI * 2); g.seg(new Vector3(x + Math.cos(m) * 0.09, y + (u < 1 ? 0.02 : Math.sin(m) * 0.09), 0.5 + (u < 1 ? Math.sin(m) * 0.09 : 0)), new Vector3(x + Math.cos(n) * 0.09, y + (u < 1 ? 0.02 : Math.sin(n) * 0.09), 0.5 + (u < 1 ? Math.sin(n) * 0.09 : 0)), 0.016, GOLD, 5, 0); } }
        void q;
        see = ramp(u, 2, 2.1);
        shot(w.cam, u / 2.9, [0.5, 1.2, 4.2], [0, 1.15, 2.7], [0, 0.85, 0], [0, 1.05, 0], 40);
      } else if (t < 7.6) {
        // The street as it really is.
        see = 1;
        const u = t - 5.2;
        crowd(150, 4, 0.7);
        const q = girl({ at: [0, 0, -1.6], turn: Math.PI });
        void q;
        shot(w.cam, u / 2.4, [0, 2.6, 4.6], [0, 5.2, 6.4], [0, 1.1, -3], [0, 0.7, -5], 42);
      } else if (t < 18.4) {
        // Three people she meets, each with a smile and a truth.
        const i = t < 11.2 ? 0 : t < 14.8 ? 1 : 2;
        const u = t - [7.6, 11.2, 14.8][i];
        const show = ramp(u, 1.3, 1.5);
        see = 0;
        crowd(36, -3.4, 1.3);
        const x = i === 1 ? -1 : 1;
        const who: Partial<Pose>[] = [
          { col: '#7fb0ff', size: 1.02, hair: '#2a2436' },
          { col: '#ffcf5a', child: 0.7, hair: '#d8552c' },
          { col: '#ff9ec4', skirt: '#d85f8a', hair: '#f1eef6', size: 0.96 },
        ];
        const laugh = Math.sin(t * 15) * 0.05 * (1 - show);
        const m = g.person({ at: [x * 0.62, 0, 0], turn: -x * 0.55, face: show > 0.5 ? 'cry' : 'glad', lean: laugh + show * 0.12, head: [0, show * 0.15, laugh * 2], glow: 1.6, hands: show > 0.5 ? undefined : [[-0.32, 0.3 + laugh, 0.1], [0.12, -0.45, 0.1]], ...who[i] } as Pose);
        girl({ at: [-x * 0.5, 0, 0.35], turn: x * 0.75, face: show > 0.5 ? 'sad' : 'calm', hands: show > 0.5 ? [[0, -0.1, 0.3], [0, -0.1, 0.3]] : undefined });
        const over = m.over.clone().add(new Vector3(0, 0.1, 0));
        tags.push(show < 0.5 ? { p: over, txt: SAYS, col: SOFT, big: 1.3 } : { p: over, txt: ['LOST HIS JOB', 'JOKES TO HIDE IT', 'NOBODY CALLS HER'][i], col: TRUE, big: 1.05 * (1 + 0.3 * (1 - pop(u, 1.3, 1.6))) });
        shot(w.cam, u / 3.6, [-x * 0.5, 1.4, 4.5], [-x * 0.15, 1.4, 3.8], [0, 1.4, 0], [x * 0.08, 1.4, 0], 40);
      } else if (t < 22.2) {
        // Her own reflection in a puddle of light: above her it says the same.
        const u = t - 18.4;
        crowd(60, -2.6, 1.2);
        const q = girl({ at: [0, 0, 0], face: u < 1.8 ? 'happy' : 'cry', head: [0, 0.1, 0] });
        tags.push(u < 1.8 ? { p: q.over, txt: SAYS, col: SOFT, big: 1.6 } : { p: q.over, txt: 'NOBODY ASKS ME', col: TRUE, big: 1.3 * (1 + 0.3 * (1 - pop(u, 1.8, 2.1))) });
        shot(w.cam, u / 3.8, [0, 1.25, 4.4], [0, 1.2, 2.9], [0, 1.25, 0], [0, 1.22, 0], 40);
      } else if (t < 32.6) {
        // The boy who hides it with jokes comes back and asks.
        const u = t - 22.2;
        const near = ramp(u, 0.7, 2.6);
        const hug = ramp(t, TURN, TURN + 0.6);
        crowd(44, -2.4, 1.2, u > 1.2 ? 0 : 0);
        const sat = ramp(u, 0, 0.6) * (1 - ramp(t, 28, 28.8));
        const q = girl({ at: [-0.3 + hug * 0.1, 0, 0], turn: mix(0, 0.9, ramp(u, 2.6, 3.4)), sink: 0.62 * sat, lean: 0.3 * sat, feet: [[-0.11, 0, 0.42 * sat], [0.11, 0, 0.42 * sat]], hands: hug > 0 ? [[0.02, 0.0, 0.42], [-0.02, 0.0, 0.42]] : [[0.03, mix(-0.55, -0.3, sat), 0.36 * sat], [-0.03, mix(-0.55, -0.3, sat), 0.36 * sat]], face: hug > 0.4 ? 'glad' : u > 6 ? 'cry' : u > 3 ? 'sad' : 'shut', head: [-0.3 * ramp(u, 2.6, 3.4), u > 3 ? -0.1 : 0.25, 0] }, u < 4.2);
        const boy = g.person({ at: [mix(2.6, 0.55, near) - hug * 0.18, 0, mix(-0.5, 0, near)], turn: -1.05, col: '#ffcf5a', glow: 1.45, child: 0.7, hair: '#d8552c', ...(near < 1 ? walk(u * 1.2) : { sink: 0.3 * sat, hands: hug > 0 ? [[0.02, 0.02, 0.42], [-0.02, 0.02, 0.42]] : [[-0.05, -0.5, 0.1], [0.04, -0.12 , 0.44]] as [V, V], feet: [[-0.1, 0, 0.16 * sat], [0.1, 0, -0.2 * sat]] as [V, V] }), face: hug > 0.4 ? 'glad' : 'calm', head: [0.35 * near, 0, 0] });
        if (u > 3.4 && u < 6) tags.push({ p: boy.over, txt: u < 5 ? 'ARE YOU OK?' : 'REALLY?', col: '#ffffff', big: 1.15 });
        if (u > 6 && t < TURN) tags.push({ p: q.over, txt: '...NO', col: TRUE, big: 1.2 });
        if (t > TURN + 0.5) { tags.push({ p: q.over, txt: 'NOT ALONE', col: GOLD, big: 1.2 }); }
        w.lamp.position.set(0.1, 1.5, 1.4);
        w.lamp.intensity = 3 * ramp(t, 26.6, 30);
        const c2 = ramp(u, 3, 5);
        shot(w.cam, u / 10.4, mixV([0.3, 1.3, 4.7], [0.1, 1.1, 4.0], c2), mixV([0.3, 1.2, 4.4], [0.1, 1.1, 3.3], c2), mixV([0.1, 1.0, 0], [0.12, 1.05, 0], c2), mixV([0.1, 1.0, 0], [0.12, 1.08, 0], c2), 40);
      } else if (t < 37) {
        // One question goes round the whole street.
        const u = t - 32.6;
        crowd(120, 1.6, 1.25, 1, clamp(u / 3.4));
        girl({ at: [-0.32, Math.abs(Math.sin(u * 5)) * 0.12, 0], turn: 0.2, face: 'glad', hands: [[-0.46, 0.36, 0], [0.12, -0.3, 0.1]] }, false);
        g.person({ at: [0.36, Math.abs(Math.cos(u * 5)) * 0.12, 0], turn: -0.2, col: '#ffcf5a', child: 0.7, hair: '#d8552c', face: 'glad', hands: [[-0.12, -0.3, 0.1], [0.46, 0.36, 0]] });
        shot(w.cam, u / 4.4, [0, 1.25, 4.6], [0, 3.4, 7.6], [0, 1.2, 0], [0, 1.0, -3], 41);
      } else {
        // The glasses are for you now.
        const u = t - 37;
        crowd(60, -2.6, 1.2, 1, 1);
        const give = ramp(u, 0.2, 0.9);
        girl({ at: [0, 0, 0], face: 'happy', lean: 0.12 * give, hands: [[0.02, -0.1, mix(0.1, 0.5, give)], [-0.02, -0.1, mix(0.1, 0.5, give)]] }, false);
        for (const x of [-0.12, 0.12]) for (let i = 0; i < 16; i++) { const [m, n] = [i, i + 1].map((v) => (v / 16) * Math.PI * 2); const z = mix(0.3, 0.68, give); g.seg(new Vector3(x + Math.cos(m) * 0.1, 0.74 + Math.sin(m) * 0.1, z), new Vector3(x + Math.cos(n) * 0.1, 0.74 + Math.sin(n) * 0.1, z), 0.015, GOLD, 3, 0); }
        shot(w.cam, u / 3.5, [0, 1.15, 3.9], [0, 1.1, 3.1], [0, 1.2, 0], [0, 1.15, 0], 40);
      }
      g.end();
      w.light(NIGHT, DAWN, day, [0, 0, 0], day > 0.5 ? [-7, 10, 8] : [-6, 13, 6]);
      c.drawImage(w.render(), 0, 0);
      tagsOver(c, w, tags);
      frame(c, mix(0.55, 0.22, day));
      say(c, t, 0, 2.2, ['EVERYONE HERE', 'IS LYING'], 210, 108);
      say(c, t, 5.4, 7.5, ['THIS IS', 'THE TRUTH'], 300, 112);
      say(c, t, 37.2, 41, ['WHO WILL YOU', 'ASK TODAY?'], 320, 108);
      flash(c, 0.6 * (1 - ramp(t, 5.2, 5.5)) * (t >= 5.2 ? 1 : 0), '255 90 90');
      flash(c, 0.7 * (1 - ramp(t, TURN, TURN + 0.35)) * (t >= TURN ? 1 : 0));
    },
  };
}
