import { Vector3 } from 'three';
import { city, DAWN, flash, frame, mix, mixV, NIGHT, pop, ramp, rnd, run, say, shot, tagsOver, walk, World, type C2, type Fable, type Pose, type Tag, type V } from './fable';

/**
 * Everybody has the time that is left above the head. A child has thirty seconds, and that clock really runs along with
 * the film. Nobody stops, until someone does who has almost nothing left.
 */
const BLUE = '#8fd0ff', RED = '#ff3b3b', GOLD = '#ffd60a', KID = '#fff3d6';
const TINTS = ['#ff8f6b', '#6bc7ff', '#8fe08a', '#ffcf5a', '#c79bff', '#ff9ec4', '#6fe0d0'];
const GIVE = 26.2;
const two = (n: number) => String(n).padStart(2, '0');

export function timer(): Fable {
  const w = new World();
  city(w);
  const g = w.cast;
  const cues: Fable['cues'] = [
    [0, 'hit'], ...Array.from({ length: 26 }, (_, i): [number, string, number] => [i + 0.2, 'tick', i > 19 ? 1 : 0.55]),
    [2.4, 'whoosh'], [5, 'whoosh'], [7, 'no'], [8.2, 'whoosh'], [10, 'no'], [11.2, 'whoosh'], [13.5, 'no'], [14.6, 'thud'], [15.6, 'whoosh'],
    [20, 'whoosh'], [22.7, 'warm'], [GIVE, 'give'], [28.6, 'whoosh'], [29.6, 'give', 0.6], [30.7, 'give', 0.7], [31.5, 'give', 0.8], [32.2, 'rise'], [35, 'whoosh'], [37.6, 'end'],
  ];
  return {
    dur: 40.5, lift: GIVE, cues,
    draw(t: number, c: C2) {
      const tags: Tag[] = [];
      const left = Math.max(0, 30 - t - (t > 20 ? (t - 20) * 0.4 : 0));
      const beat = 1 + 0.12 * Math.max(0, 1 - ((t - 0.2) % 1) * 4);
      const day = ramp(t, 31.8, 34.5);
      const kidTag = (p: Vector3, big = 1) => tags.push({ p, txt: `00:${two(Math.ceil(left))}`, col: RED, big: big * beat });
      const kid = (p: Partial<Pose> & { at: V }) => g.person({ col: KID, glow: 1.5, child: 1, scarf: GOLD, t, ...p });
      /** The stream of people who do not look; `gap` keeps the middle free. */
      const crowd = (n: number, z0: number, gap: number, o: { still?: number; tint?: number; face?: Pose['face']; look?: V } = {}) => {
        for (let i = 0; i < n; i++) {
          const s = i % 2 ? 1 : -1;
          const x = s * (gap + rnd(i) * (4.3 - gap));
          const back = rnd(i + 50) > 0.62;
          const v = (1 + rnd(i + 9) * 0.5) * (back ? -1 : 1) * (1 - (o.still ?? 0));
          const at: V = [x, 0, z0 - ((((rnd(i + 200) * 34 - (o.still ? 20 : t) * v) % 34) + 34) % 34)];
          const tint = clampTint(o.tint ?? 0, i);
          const turn = o.look ? mix(back ? Math.PI : 0, Math.atan2(o.look[0] - at[0], o.look[2] - at[2]), o.still ?? 1) : back ? Math.PI : 0;
          const q = g.person({ at, turn, size: 0.92 + rnd(i + 3) * 0.2, col: tint > 0 ? TINTS[i % 7] : ['#8d94b4', '#7c83a6', '#9aa0bd'][i % 3], glow: tint > 0 ? 1 + tint * 0.15 : 0.85, face: o.face && tint > 0 ? 'happy' : back ? undefined : o.face ?? 'cold', skirt: i % 3 === 0 ? (tint > 0 ? TINTS[(i + 2) % 7] : '#6f7598') : undefined, ...(o.still ? {} : walk(t * Math.abs(v) * 0.82 + rnd(i + 70), 1)), ...(tint > 0 ? { hands: [[-0.42, 0.42 + 0.08 * Math.sin(t * 9 + i), 0.02], [0.42, 0.42 + 0.08 * Math.cos(t * 8 + i), 0.02]] as [V, V] } : {}) });
          tags.push({ p: q.over, txt: `${12 + Math.floor(rnd(i + 31) * 62)} YEARS`, col: BLUE });
        }
      };
      const clampTint = (k: number, i: number) => ramp(k, rnd(i + 5) * 0.7, rnd(i + 5) * 0.7 + 0.3);
      g.begin();
      w.lamp.intensity = 0;
      let look: V = [0, 0, 0];

      if (t < 2.4) {
        // The child looks up at his own clock.
        const k = t / 2.4;
        crowd(46, -1.2, 0.75);
        const q = kid({ at: [0, 0, 0], face: 'scared', head: [0, mix(-0.32, 0.05, ramp(t, 0.7, 1.1)), 0], hands: [[-0.16, -0.32, 0.2], [0.16, -0.32, 0.2]] });
        kidTag(q.over, 1.55);
        shot(w.cam, k, [0.5, 1.12, 3.3], [0, 1.05, 2.5], [0, 1.18, 0], [0, 1.14, 0], 40);
      } else if (t < 5) {
        // One red clock in a sea of blue ones.
        const k = (t - 2.4) / 2.6;
        crowd(150, 4, 0.55);
        const q = kid({ at: [0, 0, -1.5 - k * 1.6], turn: Math.PI, ...run(t * 1.6) });
        kidTag(q.over, 1.7);
        look = [0, 0, -4];
        shot(w.cam, k, [0, 4.4, 5.5], [0, 7.4, 7], [0, 0.9, -3], [0, 0.4, -5], 42);
      } else if (t < 11.2) {
        // Two people who could easily help.
        const [i, a] = t < 8.2 ? [0, 5] : [1, 8.2];
        const u = t - a;
        const x = i ? 1 : -1;
        crowd(40, -2.6, 0.9);
        const no = ramp(u, 1.7, 2.1);
        const man = g.person({ at: [x * 0.62 + x * no * (u - 1.9) * 0.55, 0, 0], turn: -x * mix(1.15, i ? -0.9 : -1.3, no), col: i ? '#a7a0c4' : '#8d94b4', size: 1.08, face: no > 0.5 ? 'cold' : 'calm', skirt: i ? '#6f6a94' : undefined, head: [0, mix(0.35, 0, no), no > 0.4 && no < 1 ? 0 : 0.12 * Math.sin(u * 16) * ramp(u, 1.1, 1.3) * (1 - no)], ...(no > 0.6 ? walk(u * 0.9) : { hands: [[-0.05, -0.32, 0.24], [0.05, -0.32, 0.24]] as [V, V] }) });
        const q = kid({ at: [-x * 0.36, 0, 0.15], turn: x * 1.0, face: no > 0.4 ? 'sad' : 'scared', head: [-x * 0.35, -0.12, 0], hands: no > 0.6 ? undefined : [[-0.1, 0.05 + 0.03 * Math.sin(u * 9), 0.5], [0.1, 0.05 + 0.03 * Math.sin(u * 9), 0.5]] });
        kidTag(q.over, 1.25);
        tags.push({ p: man.over, txt: i ? '58 YEARS' : '71 YEARS', col: BLUE, big: 1.5 });
        shot(w.cam, u / 3.2, [x * 0.7, 1.45, 4.7], [x * 0.25, 1.35, 4.1], [x * 0.1, 1.3, 0], [x * 0.05, 1.25, 0], 40);
      } else if (t < 15.6) {
        // The man with more than he can ever use.
        const u = t - 11.2;
        const push = ramp(u, 2.5, 2.75);
        crowd(34, -4, 1.6);
        for (const s of [-1, 1]) g.person({ at: [s * 1.35, 0, -1.6], col: '#3a3f63', size: 1.2, face: 'angry', hands: [[0.12, -0.3, 0.22], [-0.12, -0.3, 0.22]] });
        const man = g.person({ at: [0.45, 0, -0.5], turn: -0.45, col: '#e6bd5c', glow: 1.6, size: 1.25, hat: '#15152b', face: push > 0 ? 'angry' : 'smug', lean: -0.08 + push * 0.35, hands: [[mix(-0.1, 0.02, push), mix(-0.3, -0.18, push), mix(0.1, 0.55, push)], [0.16, -0.34, 0.05]], head: [0, 0.22, 0.03 * Math.sin(u * 13) * (1 - push)] });
        const f = ramp(u, 2.6, 3.1);
        const q = kid({ at: [-0.45 - f * 0.05, 0, 0.55 + f * 0.3], turn: mix(2.5, 1.9, f), face: f > 0.4 ? 'cry' : 'scared', sink: f * 0.7, lean: -f * 0.5, feet: [[-0.12, f * 0.05, f * 0.5], [0.12, f * 0.05, f * 0.42]], hands: f > 0.2 ? [[-0.22, -0.4, -0.25], [0.22, -0.4, -0.25]] : [[-0.1, 0.12, 0.48], [0.1, 0.12, 0.48]], head: [0, -0.35 * (1 - f), 0] });
        kidTag(q.over, 1.25);
        tags.push({ p: man.over.clone().add(new Vector3(0, 0.5, 0)), txt: '250 YEARS', col: GOLD, big: 1.9 });
        shot(w.cam, u / 4.4, [-1.0, 0.85, 5.6], [-0.6, 0.8, 5.0], [0, 1.4, 0], [0, 1.3, 0.1], 44, push * (1 - ramp(u, 2.9, 3.6)) * 0.05, t);
      } else if (t < 20) {
        // He gives up, and everybody walks around him.
        const u = t - 15.6;
        crowd(130, 3.2, 0.72);
        const q = kid({ at: [0, 0, 0], face: u > 2.6 ? 'shut' : 'cry', sink: 0.62, lean: 0.35, feet: [[-0.13, 0, 0.42], [0.13, 0, 0.42]], hands: [[0.05, -0.3, 0.36], [-0.05, -0.3, 0.36]], head: [0, 0.25, 0], glow: mix(1.5, 0.8, ramp(t, 16, 20)) });
        kidTag(q.over, 1.7);
        shot(w.cam, u / 4.4, [0, 4.2, 3.9], [0, 1.9, 3.5], [0, 0.4, -0.4], [0, 0.55, 0], 42);
      } else if (t < 28.6) {
        // The oldest man of the street has one day left. He stops.
        const u = t - 20;
        const near = ramp(u, 0, 2.1);
        const down = ramp(u, 2.7, 3.7);
        const gift = ramp(t, 24.4, GIVE);
        const hug = ramp(t, 27, 27.7);
        crowd(44, -2.2, 1.0, t > GIVE + 0.4 ? { still: 1, look: [0, 0, 0], face: 'calm' } : {});
        const old = g.person({ at: [mix(2.7, 0.72, near) - hug * 0.2, 0, mix(-0.9, 0, near)], turn: -1.15, col: '#e4dccb', glow: mix(1, 1.1, gift), size: 0.94, beard: '#ffffff', cane: down < 0.3, face: t > GIVE ? 'glad' : u > 3.9 ? 'calm' : 'sad', ...(near < 1 ? walk(u * 0.75, 0.6) : {}), sink: down * 0.42, lean: 0.3 + hug * 0.1, feet: near < 1 ? walk(u * 0.75, 0.6).feet : [[-0.1, 0, 0.25 * down], [0.1, 0, -0.3 * down]], head: [0.4 * down, u > 3.9 && u < 4.5 ? -0.5 : 0, 0], hands: hug > 0 ? [[0.02, -0.12, 0.42], [-0.02, -0.12, 0.42]] : [[-0.06, mix(-0.5, -0.16, ramp(u, 3.7, 4.4)), mix(0.1, 0.42, gift)], [0.06, mix(-0.4, -0.16, ramp(u, 3.7, 4.4)), mix(0.24, 0.42, gift)]] });
        const up = ramp(t, 26.3, 26.9);
        const q = kid({ at: [-0.3 + hug * 0.16, 0, 0], turn: mix(0.2, 1.4, ramp(u, 2.6, 3.4)), face: t > GIVE + 0.1 ? (hug > 0.5 ? 'glad' : 'happy') : u > 2.6 ? 'sad' : 'shut', sink: 0.62 * (1 - up), lean: mix(0.35, 0.1, up), feet: [[-0.11, 0, 0.42 * (1 - up)], [0.11, 0, 0.42 * (1 - up)]], hands: hug > 0 ? [[0.02, 0.05, 0.42], [-0.02, 0.05, 0.42]] : u > 4.3 ? [[-0.05, -0.12, 0.4], [0.05, -0.12, 0.4]] : [[0.05, -0.3, 0.36], [-0.05, -0.3, 0.36]], head: [-0.5 * ramp(u, 2.6, 3.4), u > 2.8 ? -0.08 : 0.25, 0], glow: t > GIVE ? 1 : 0.8 });
        const orb = old.hands[0].clone().lerp(old.hands[1], 0.5).lerp(q.hands[0].clone().lerp(q.hands[1], 0.5), ramp(t, 25.2, GIVE)).add(new Vector3(0, 0.12, 0));
        if (u > 4.2 && t < GIVE + 0.5) { const s = 0.09 * pop(u, 4.2, 4.6) * (1 + 0.12 * Math.sin(t * 20)) * (1 + ramp(t, GIVE, GIVE + 0.5) * 2.2); g.ball(orb, s, GOLD, 7, 0); }
        w.lamp.position.copy(orb).add(new Vector3(0, 0.3, 1.3));
        w.lamp.intensity = 2.2 * ramp(u, 4.2, 5) + 1.8 * ramp(t, GIVE, GIVE + 0.4);
        if (t < GIVE) kidTag(q.over, 1.7);
        else tags.push({ p: q.over, txt: '12 HOURS', col: GOLD, big: 1.7 * (1 + 0.5 * (1 - ramp(t, GIVE, GIVE + 0.5))) });
        if (near > 0.3) tags.push({ p: old.over, txt: t < GIVE ? '1 DAY' : '12 HOURS', col: t < GIVE ? '#ffa04d' : GOLD, big: 1.7 });
        const c2 = ramp(u, 3.4, 5);
        shot(w.cam, u / 8.6, mixV([0.4, 1.2, 4.6], [0.2, 1.05, 3.9], c2), mixV([0.3, 1.0, 3.9], [0.2, 1.0, 3.5], c2), mixV([0.2, 0.95, 0], [0.22, 0.98, 0], c2), mixV([0.2, 0.9, 0], [0.22, 0.96, 0], c2), 40, 0.05 * (1 - ramp(t, GIVE, GIVE + 0.5)) * (t > GIVE ? 1 : 0), t);
      } else if (t < 35) {
        // It spreads: whoever gives gets more back.
        const u = t - 28.6;
        crowd(120, 1.8, 1.05, { still: 1, look: [0, 0, 0], face: 'calm', tint: ramp(t, 30.4, 33.6) });
        for (let i = 0; i < 46; i++) { const a = 29 + rnd(i + 400) * 4; const k = ramp(t, a, a + 0.9); if (k > 0 && k < 1) { const s = i % 2 ? 1 : -1; const p = mixV([s * (1.1 + rnd(i) * 3), 1.1, 1 - rnd(i + 8) * 9], [s * (1.1 + rnd(i + 90) * 3), 1.1, 1 - rnd(i + 70) * 9], k); g.ball(new Vector3(p[0], p[1] + Math.sin(k * Math.PI) * 1.5, p[2]), 0.08, GOLD, 6, 0); } }
        const girl = ramp(u, 0.1, 1);
        const gave = ramp(u, 1, 1.8);
        const q3 = g.person({ at: [mix(-2, -1.0, girl), 0, 0.25], turn: 1.4, child: 0.8, col: '#ff9ec4', glow: 1.15, skirt: '#ff6f9f', face: 'happy', ...(girl < 1 ? walk(u * 1.3) : { hands: [[-0.05, -0.1, mix(0.2, 0.45, gave)], [0.05, -0.1, mix(0.2, 0.45, gave)]] as [V, V] }) });
        if (gave > 0 && gave < 1) g.ball(q3.hands[0].clone().lerp(new Vector3(0.3, 1.1, 0), gave), 0.09, GOLD, 7, 0);
        const old = g.person({ at: [0.42, 0, 0], turn: -0.35, col: '#e4dccb', glow: mix(1.1, 0.85, day), size: 0.94, beard: '#ffffff', face: u > 2 ? 'glad' : 'calm', hands: u > 2.4 ? [[-0.44, 0.36 + 0.05 * Math.sin(t * 8), 0], [0.44, 0.4 + 0.05 * Math.cos(t * 8), 0]] : undefined, lean: 0.14 });
        const jump = u > 2.2 ? Math.abs(Math.sin((u - 2.2) * 5)) * 0.24 : 0;
        const q = kid({ at: [-0.22, jump, 0.1], turn: 0.2, face: 'glad', glow: mix(1.3, 0.95, day), hands: u > 2.2 ? [[-0.46, 0.36, 0], [0.46, 0.36, 0]] : [[-0.07, -0.5, 0.1], [0.16, -0.05, 0.12]] });
        const n = Math.floor(mix(0, 63, ramp(u, 1.7, 5)));
        const txt = n < 1 ? '12 HOURS' : `${n} YEARS`;
        tags.push({ p: q.over, txt, col: GOLD, big: 1.35 }, { p: old.over, txt, col: GOLD, big: 1.35 });
        const c2 = ramp(u, 1.8, 4.2);
        shot(w.cam, u / 6.4, mixV([0, 1.25, 4.4], [0, 2.4, 6.4], c2), mixV([0, 1.25, 4.4], [0, 3.6, 8.2], c2), [0, 1.2, 0], mixV([0, 1.1, 0], [0, 1.0, -3], c2), 41);
      } else if (t < 37.6) {
        // The rich man still has every year. And nobody.
        const u = t - 35;
        const man = g.person({ at: [0, 0, 1.6], turn: 0.1, col: '#8f8a86', glow: 0.8, size: 1.12, hat: '#15152b', face: 'sad', head: [mix(0, 0.5, ramp(u, 0.9, 1.5)), 0.1, 0], hands: [[-0.08, -0.56, 0.02], [0.08, -0.56, 0.02]] });
        for (let i = 0; i < 40; i++) { const a = i * 2.4; const r = 1.2 + Math.sqrt(i) * 0.5; g.person({ at: [-1.2 + Math.sin(a) * r * 0.8, Math.abs(Math.sin(t * 5 + i)) * 0.12, -9 + Math.cos(a) * r], turn: Math.PI + a, col: TINTS[i % 7], glow: 1.1, face: 'glad', hands: [[-0.42, 0.42, 0], [0.42, 0.42, 0]] }); }
        tags.push({ p: man.over.clone().add(new Vector3(0, 0.46, 0)), txt: '250 YEARS', col: '#b9b3a4', big: 1.7 });
        shot(w.cam, u / 2.6, [0.9, 1.5, 5.6], [0.6, 1.5, 6.4], [0.1, 1.5, 0], [0, 1.6, 0], 40);
      } else {
        // The two of them, and the question.
        const u = t - 37.6;
        crowd(70, -2.4, 1.0, { still: 1, look: [0, 0, 6], face: 'happy', tint: 1 });
        g.person({ at: [0.32, 0, 0], turn: -0.25, col: '#e4dccb', glow: mix(1.1, 0.85, day), size: 0.94, beard: '#ffffff', face: 'glad', hands: [[-0.26, -0.34, 0.16], [0.14, -0.5, 0.05]], lean: 0.1 });
        kid({ at: [-0.2, 0, 0.12], turn: 0.15, face: 'happy', glow: mix(1.3, 0.95, day), head: [0, 0, 0.12], hands: [[-0.1, -0.5, 0.05], [0.18, -0.12, 0.05]] });
        shot(w.cam, u / 2.9, [0, 1.25, 4.4], [0, 1.2, 3.6], [0, 1.45, 0], [0, 1.4, 0], 40);
      }
      g.end();
      w.light(NIGHT, DAWN, day, look, day > 0.5 ? [-7, 10, 8] : [-6, 13, 6]);
      c.drawImage(w.render(), 0, 0);

      tagsOver(c, w, tags);
      frame(c, mix(0.62, 0.22, day));
      say(c, t, 0, 2.35, ['HE HAS', '30 SECONDS LEFT'], 300, 100);
      say(c, t, 2.6, 4.9, ['NOBODY STOPS'], 300, 100);
      say(c, t, 37.8, 41, ['WHO WOULD YOU', 'GIVE YOURS TO?'], 330, 104);
      flash(c, 0.85 * (1 - ramp(t, GIVE, GIVE + 0.35)) * (t >= GIVE ? 1 : 0));
      if (left < 6 && t < GIVE) flash(c, 0.9 * (beat - 1), '255 30 30');
    },
  };
}
