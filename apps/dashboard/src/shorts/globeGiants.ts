import { Vector3, type Mesh } from 'three';
import { clamp, flash, frame, label, pop, rnd, shot, W, World, type C2, type Fable, type V } from './fable';
import { confetti, counter, countries, DAY, land, nameAt, nr, plate, title, YELLOW, type Land } from './globe';
import { stage } from './globeScale';

const GREEN = '#8dffb0';
const RED = '#ff6b6b';
const people = (l: Land[]) => l.reduce((n, x) => n + x.pop, 0);
/** A swing that dies out after a hit: starts at `from`, ends at `to`. */
const swing = (u: number, from: number, to: number, hard = 3.2) => u < 0 ? from : to + (from - to) * Math.exp(-hard * u) * Math.cos(7 * u);
/** Falls on its place, with one small bounce. */
const fall = (m: Mesh, t: number, at: number, p: V, turn: V, high = 8) => {
  const u = (t - at) / 0.42;
  m.visible = u > 0;
  const k = clamp(u);
  m.position.set(p[0], p[1] + (1 - k * k) * high + (u > 1 ? Math.exp(-(u - 1) * 3) * Math.abs(Math.sin((u - 1) * 5)) * 0.16 : 0), p[2]);
  m.rotation.set(turn[0], turn[1] + (1 - k) * 2.5, turn[2]);
};
const near = (l: number, r: number) => l + (r - l) / 2;

/** India against China, then both of them against the rest. People: World Bank 2024. */
export function china(): Fable {
  const w = new World();
  const { lean, left, right, R } = stage(w);
  const [india, chn, canada] = ['in', 'cn', 'ca'].map(land);
  const both = india.pop + chn.pop;
  const rest = countries().filter((l) => l !== india && l !== chn).sort((a, b) => b.pop - a.pop);
  const N = rest.findIndex((_, i) => people(rest.slice(0, i + 1)) > both) + 1;
  const pile = rest.slice(0, N);
  const at = (i: number) => i < 6 ? 12.5 + i * 0.72 : i === 6 ? 17.5 : i < N - 1 ? 19.7 + (i - 7) * 0.24 : 25.2;
  const TIP = at(N - 1) + 0.5;
  const [mi, mc, ma] = [india, chn, canada].map((l) => plate(l, { thick: 0.17, rim: '#fff4dc' }));
  mi.scale.setScalar(2.6); mc.scale.setScalar(2.6); ma.scale.setScalar(1.5);
  left.add(mi);
  w.scene.add(mc);
  right.add(ma);
  const heap = pile.map((l, i) => {
    const m = plate(l, { thick: 0.17, rim: i % 2 ? '#fff4dc' : '#f0dcb4' });
    m.scale.setScalar(1.75 * (l.pop / 340e6) ** 0.36);
    const u = i / N;
    const a = i * 2.39996 + 1.2;
    const r = (0.35 + 0.65 * rnd(i + 3)) * (R - 0.8) * (1 - u * 0.6);
    m.userData = { rest: [Math.cos(a) * r, 0.55 + u * 3.3, Math.sin(a) * r * 0.8], turn: [-0.75 + (rnd(i + 5) - 0.5) * 0.4, (rnd(i + 6) - 0.5) * 0.5, (rnd(i + 7) - 0.5) * 0.5] };
    right.add(m);
    return m;
  });
  const cues: Fable['cues'] = [[0.25, 'thud', 1.2], [0.5, 'thud', 1.1], [2.5, 'hit', 0.7], [5.2, 'whoosh', 0.7], [6.1, 'thud', 1], [7.5, 'hit', 0.7], [9, 'whoosh', 0.9], [10, 'thud', 1.4], ...pile.map((_, i): [number, string, number] => [at(i) + 0.42, i < 7 ? 'thud' : 'pop', i === 6 ? 1.1 : 0.6]), [22.6, 'rise', 0.8], [at(N - 1) - 0.3, 'whoosh'], [TIP, 'thud', 1.4], [TIP + 0.35, 'give'], [30.6, 'end']];
  return {
    dur: 33, lift: TIP + 0.3, cues, fun: true, capY: 1540,
    draw(t: number, c: C2) {
      const n = pile.filter((_, i) => t >= at(i) + 0.42).length;
      const sum = people(pile.slice(0, n));
      let tilt: number;
      if (t < 2.4) tilt = 0.13 * Math.sin(t * 4.6) * Math.exp(-t * 0.35);
      else if (t < 6) tilt = swing(t - 2.4, 0, 0.12);
      else if (t < 9.9) tilt = swing(t - 6, 0.12, 0.035, 1.5);
      else if (t < TIP) tilt = swing(t - 9.9, 0.035, 0.31) * (t > 12 ? 1 - (sum / both) ** 4 * 0.93 : 1);
      else tilt = swing(t - TIP, 0.02, -0.3);
      lean(tilt, t);
      const [lp, rp] = [left.position, right.position];
      const move = clamp((t - 9.05) / 0.85);
      const s = 2.25 - 0.1 * move;
      mi.scale.setScalar(s);
      mc.scale.setScalar(s);
      const d = clamp(t / 0.25);
      mi.position.set(0.15 - 0.75 * move, 1.95 + (1 - d * d) * 1.6, 0.55 * move + 0.1);
      mi.rotation.set(-0.16, 0.1 + Math.sin(t * 0.8) * 0.04, 0);
      const e = clamp((t - 0.05) / 0.42);
      const from = new Vector3(rp.x - 0.25, rp.y + 1.6 + (1 - e * e) * 2.6, rp.z + 0.1);
      const to = new Vector3(lp.x + 0.95, lp.y + 1.6, lp.z - 0.5);
      mc.position.copy(from).lerp(to, move * move * (3 - 2 * move));
      mc.position.y += Math.sin(move * Math.PI) * 3.4;
      mc.rotation.set(-0.16, -0.1 - move * Math.PI * 2, Math.sin(move * Math.PI) * 0.4);
      fall(ma, t, 5.6, [0.35, 0.95, 1.15], [-0.35, -0.1, 0.05]);
      if (t > 8.7) { const u = t - 8.7; ma.position.x += u * 9; ma.position.y += u * 5 - u * u * 7; ma.rotation.z -= u * 6; ma.visible = u < 1.4; }
      heap.forEach((m, i) => fall(m, t, at(i), m.userData.rest as V, m.userData.turn as V));

      if (t < 5) shot(w.cam, t / 5, [0, 5.8, 23.4], [0, 5.7, 22], [0, 4.6, 0], [0, 4.6, 0], 41, t > 0.25 && t < 0.75 ? 0.09 : 0, t);
      else if (t < 9) shot(w.cam, (t - 5) / 4, [4.4, 6.4, 17.5], [3.8, 6, 16.4], [2, 4.6, 0], [1.9, 4.5, 0], 43);
      else if (t < 12) shot(w.cam, (t - 9) / 3, [0, 6.4, 23], [-0.3, 5.8, 21.6], [-0.2, 4.6, 0], [-0.4, 4.4, 0], 42, t > 9.9 && t < 10.3 ? 0.12 : 0, t);
      else if (t < 17) shot(w.cam, (t - 12) / 5, [5.6, 9, 14.6], [5.2, 8, 13.4], [near(1.6, rp.x), rp.y + 1, 0], [near(2, rp.x), rp.y + 1.3, 0], 43);
      else if (t < 19.5) shot(w.cam, (t - 17) / 2.5, [5.4, 8.4, 10.6], [5, 7.6, 9.6], [rp.x, rp.y + 1.6, 0], [rp.x, rp.y + 1.7, 0], 42, t > 17.9 && t < 18.1 ? 0.08 : 0, t);
      else if (t < 24.4) shot(w.cam, (t - 19.5) / 4.9, [0, 7, 24], [0, 6.4, 22.4], [0, 4.4, 0], [0, 4.3, 0], 41);
      else if (t < TIP) shot(w.cam, (t - 24.4) / (TIP - 24.4), [5.8, 9.8, 11.4], [5.6, 9.2, 10.6], [rp.x, rp.y + 3, 0], [rp.x, rp.y + 2.4, 0], 44);
      else if (t < 30) shot(w.cam, (t - TIP) / 4.5, [0.6, 6.4, 23.6], [0, 6.4, 22.4], [0, 4.3, 0], [0, 4.3, 0], 41, t < TIP + 0.35 ? 0.14 : 0, t);
      else { const a = 0.6 - (t - 30) * 0.2; shot(w.cam, 1, [0, 0, 0], [rp.x + Math.sin(a) * 11, rp.y + 5, Math.cos(a) * 11], [0, 0, 0], [rp.x, rp.y + 1.9, -0.6], 42); }
      w.light(DAY, DAY, 0, [0, 4, 0], [7, 15, 10]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      const name = (p: Vector3, s: string, px: number, col?: string) => { const q = w.spot(p); if (q.seen) nameAt(c, q.x, q.y, s, px, col); };
      const under = (p: Vector3, a: string, b: string, col = '#ffe9a8') => { name(new Vector3(p.x, p.y - 0.75, 1), a, 56); name(new Vector3(p.x, p.y - 1.25, 1), b, 40, col); };
      title(c, t, 2.4, 'INDIA VS', 'CHINA', 300);
      if (t < 9) { under(lp, 'INDIA', nr(india.pop)); if (t < 5.6) under(rp, 'CHINA', nr(chn.pop)); else under(rp, 'CHINA + CANADA', nr(chn.pop + (t > 6 ? canada.pop : 0))); }
      if (t > 2.7 && t < 5) { label(c, `+${nr((india.pop - chn.pop) / 1e6)} MILLION`, W / 2, 330, 104 * (0.7 + 0.3 * pop(t, 2.7, 3)), YELLOW); label(c, 'INDIA WINS', W / 2, 440, 58, '#ffffff'); }
      if (t > 7.4 && t < 9) label(c, `${nr(india.pop - chn.pop - canada.pop)} SHORT`, W / 2, 360, 88 * (0.7 + 0.3 * pop(t, 7.4, 7.7)), RED);
      if (t > 10 && t < 12) label(c, '2.86 BILLION', W / 2, 330, 108 * (0.7 + 0.3 * pop(t, 10, 10.3)), YELLOW);
      if (t >= 12) {
        const done = t > TIP;
        counter(c, String(n), n === 1 ? 'COUNTRY' : 'COUNTRIES', 260, done ? YELLOW : '#ffffff', W / 2, 150 * (done ? 1 + 0.25 * (1 - pop(t, TIP, TIP + 0.5)) : 1));
      }
      if ((t > 9.9 && t < 12) || (t >= 19.5 && t < 24.4) || (t > TIP && t < 30)) under(lp, 'INDIA + CHINA', nr(both));
      if ((t >= 19.5 && t < 24.4) || (t > TIP && t < 30)) under(rp, 'THE OTHERS', nr(sum), t > TIP ? GREEN : '#ffe9a8');
      if (t > 22.6 && t < 24.3) label(c, `${nr((both - sum) / 1e6)} MILLION SHORT`, W / 2, 505, 72 * (0.7 + 0.3 * pop(t, 22.6, 22.9)), RED);
      pile.forEach((l, i) => { const u = t - at(i); if (u > 0.05 && u < (i === N - 1 ? 1.7 : i === 6 ? 1.9 : i < 6 ? 0.72 : 0.3)) name(heap[i].getWorldPosition(new Vector3()).add(new Vector3(0, 0.9, 0.3)), i === N - 1 ? 'THE UK' : l.name.toUpperCase(), i === N - 1 || i === 6 ? 96 : 66, i === N - 1 || i === 6 ? YELLOW : '#ffffff'); });
      confetti(c, t, TIP + 0.3, rnd);
      flash(c, t > TIP ? Math.max(0, 0.5 - (t - TIP) * 3) : 0);
    },
  };
}

/** The largest country on earth against one that is 116 times smaller. All plates on the same map scale. */
export function bangla(): Fable {
  const w = new World();
  const { lean, left, right } = stage(w);
  const K = 0.00064;
  const bd = land('bd');
  const ru = land('ru');
  const team = ['ca', 'au', 'ar', 'kz', 'dz'].map(land);
  const at = [6.5, 9.6, 12.5, 14.2, 17];
  const TIP = at[4] + 0.5;
  const mk = (l: Land, thick = 0.2) => plate(l, { k: K, thick, rim: '#fff4dc' });
  const mb = mk(bd, 0.26);
  const mr = mk(ru);
  right.add(mb);
  left.add(mr);
  const low = (l: Mesh) => (l.userData.h as number) / 2 + 0.14;
  const all = team.map((l) => { const m = mk(l); left.add(m); return m; });
  // Standing one behind the other, smaller ones in front.
  const spots: V[] = [[0.3, low(all[0]), -0.7], [-0.25, low(all[1]), 0.1], [1.35, low(all[2]), 0.5], [-0.4, low(all[3]), 1], [0.6, low(all[4]), 1.5]];
  const cues: Fable['cues'] = [[0.25, 'thud', 1.4], [1.5, 'whoosh', 0.7], [2.45, 'thud', 1.4], [2.8, 'give', 0.7], [5.7, 'whoosh', 0.8], ...at.slice(0, 4).map((a): [number, string, number] => [a + 0.42, 'thud', 1]), [15.4, 'rise', 0.8], [16.8, 'whoosh'], [TIP, 'thud', 1.4], [TIP + 0.35, 'give'], [22.3, 'end']];
  return {
    dur: 25, lift: TIP + 0.3, cues, fun: true, capY: 1540,
    draw(t: number, c: C2) {
      const n = at.filter((a) => t >= a + 0.42).length;
      const sum = people(team.slice(0, n));
      const HIT = 2.45;
      let tilt = t < HIT ? swing(t - 0.25, 0, 0.3) : swing(t - HIT, 0.3, -0.3);
      if (t > at[0] + 0.42) tilt = -0.3 * (1 - (sum / bd.pop) ** 3 * 0.75) + (t < TIP ? 0.03 * Math.exp(-4 * (t - at[n - 1] - 0.42)) * Math.sin((t - at[n - 1]) * 14) : 0);
      if (t > TIP) tilt = swing(t - TIP, -0.16, 0.3);
      lean(tilt, t);
      const [lp, rp] = [left.position, right.position];
      const d = clamp(t / 0.25);
      mr.position.set(0.75, low(mr) + (1 - d * d) * 2, 1.3);
      mr.rotation.set(-0.1, 0.08, 0);
      // The hit throws Russia up a little; later it leaves the pan.
      if (t > HIT) { const u = t - HIT; mr.position.y += Math.max(0, 5.4 * u - 9 * u * u); mr.rotation.z = Math.max(0, 0.6 - u) * Math.sin(u * 9) * 0.5; }
      if (t > 5.6) { const u = t - 5.6; mr.position.x -= u * 9; mr.position.y += u * 5 - u * u * 6; mr.rotation.z += u * 4; mr.visible = u < 1.3; } else mr.visible = true;
      fall(mb, t, 2.03, [0, low(mb), 0.4], [-0.1, 0, 0], 1.4);
      // Both rivals are in the first picture: Bangladesh hangs above its pan until it drops.
      mb.visible = true;
      mb.rotation.y = 0;
      all.forEach((m, i) => fall(m, t, at[i], spots[i], [-0.08, (i % 2 ? 1 : -1) * 0.06, 0]));

      if (t < HIT) shot(w.cam, t / HIT, [-0.6, 5.8, 21], [0, 5.7, 22], [-0.8, 4.7, 0], [0, 4.6, 0], 42, t > 0.25 && t < 0.6 ? 0.1 : 0, t);
      else if (t < 5.8) shot(w.cam, (t - HIT) / 3.35, [0, 5.7, 22], [0.4, 5.4, 21], [0, 4.7, 0], [0.1, 4.7, 0], 42, t < HIT + 0.35 ? 0.14 : 0, t);
      else if (t < 12.2) shot(w.cam, (t - 5.8) / 6.4, [-3.4, 6.2, 19.6], [-1.4, 5.8, 19.6], [-0.4, 4.9, 0], [-0.2, 4.8, 0], 42);
      else if (t < 16.4) shot(w.cam, (t - 12.2) / 4.2, [-1.4, 5.8, 19.6], [0.4, 5.4, 20.4], [-0.2, 4.8, 0], [0, 4.7, 0], 42);
      else if (t < TIP) shot(w.cam, (t - 16.4) / (TIP - 16.4), [-4.6, 8, 12.4], [-4.4, 7.4, 11.6], [lp.x + 0.6, lp.y + 1.6, 0], [lp.x + 0.5, lp.y + 1.3, 0], 44);
      else if (t < 21.6) shot(w.cam, (t - TIP) / 4.1, [0.6, 5.8, 22.4], [0, 5.6, 21], [0, 4.6, 0], [0, 4.6, 0], 42, t < TIP + 0.35 ? 0.14 : 0, t);
      else shot(w.cam, (t - 21.6) / 3.4, [rp.x + 0.5, rp.y + 1.3, 5], [rp.x + 0.15, rp.y + 0.9, 3.4], [rp.x, rp.y + 0.5, 0], [rp.x, rp.y + 0.5, 0], 40);
      w.light(DAY, DAY, 0, [0, 4, 0], [7, 15, 10]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      const name = (p: Vector3, s: string, px: number, col?: string) => { const q = w.spot(p); if (q.seen) nameAt(c, q.x, q.y, s, px, col); };
      const under = (p: Vector3, a: string, b: string, col = '#ffe9a8') => { name(new Vector3(p.x, p.y - 0.75, 1), a, 54); name(new Vector3(p.x, p.y - 1.25, 1), b, 40, col); };
      title(c, t, 2.4, 'RUSSIA VS', 'BANGLADESH', 300);
      if (t < 5.6) under(lp, 'RUSSIA', t > HIT ? nr(ru.pop) : '');
      else if (n && t < 21.6) under(lp, n === 1 ? 'CANADA' : `${n} GIANTS`, nr(sum), t > TIP ? GREEN : '#ffe9a8');
      if (t < 21.6) under(rp, 'BANGLADESH', t > HIT ? nr(bd.pop) : '');
      if (t > 3 && t < 5.6) { label(c, `+${nr((bd.pop - ru.pop) / 1e6)} MILLION`, W / 2, 330, 104 * (0.7 + 0.3 * pop(t, 3, 3.3)), YELLOW); label(c, `${Math.round(ru.area / bd.area)} TIMES SMALLER`, W / 2, 440, 54, '#ffffff'); }
      if (t >= 6.2 && t < 21.6) counter(c, String(n), n === 1 ? 'GIANT' : 'GIANTS', 260, t > TIP ? YELLOW : '#ffffff', W / 2, 150 * (t > TIP ? 1 + 0.25 * (1 - pop(t, TIP, TIP + 0.5)) : 1));
      if (t > 15.3 && t < 16.4) label(c, `${nr((bd.pop - sum) / 1e6)} MILLION SHORT`, W / 2, 505, 72 * (0.7 + 0.3 * pop(t, 15.3, 15.6)), RED);
      team.forEach((l, i) => { const u = t - at[i]; if (u > 0.05 && u < 1.5) name(all[i].getWorldPosition(new Vector3()).add(new Vector3(0, 0.4, 0.4)), l.name.toUpperCase(), i === 4 ? 96 : 72, i === 4 ? YELLOW : '#ffffff'); });
      if (t >= 21.6) { label(c, 'BANGLADESH', W / 2, 400, 96, YELLOW); label(c, nr(bd.pop), W / 2, 500, 64, '#ffffff'); }
      else {
        // So small that it needs an arrow.
        const q = w.spot(mb.getWorldPosition(new Vector3()).add(new Vector3(0, 0.45, 0)));
        const y = q.y - 26 - Math.abs(Math.sin(t * 4)) * 26;
        c.beginPath(); c.moveTo(q.x, y); c.lineTo(q.x - 34, y - 52); c.lineTo(q.x + 34, y - 52); c.closePath();
        c.fillStyle = YELLOW; c.strokeStyle = '#060918'; c.lineWidth = 9; c.lineJoin = 'round'; c.stroke(); c.fill();
      }
      confetti(c, t, TIP + 0.3, rnd);
      flash(c, Math.max(0, t > TIP ? 0.5 - (t - TIP) * 3 : 0, t > HIT ? 0.35 - (t - HIT) * 3 : 0));
    },
  };
}
