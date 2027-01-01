import { Vector3, type Mesh } from 'three';
import { clamp, flash, frame, label, pop, rnd, shot, W, World, type C2, type Fable, type V } from './fable';
import { back, box, confetti, counter, countries, DAY, DEG, land, nameAt, nr, plate, title, YELLOW, type Land } from './globe';
import { stage } from './globeScale';

export const GREEN = '#8dffb0';
export const RED = '#ff6b6b';
const people = (l: Land[]) => l.reduce((n, x) => n + x.pop, 0);
/** A swing that dies out after a hit: starts at `from`, ends at `to`. */
export const swing = (u: number, from: number, to: number, hard = 3.2) => u < 0 ? from : to + (from - to) * Math.exp(-hard * u) * Math.cos(7 * u);
/** Falls on its place, with one small bounce. */
export const fall = (m: Mesh, t: number, at: number, p: V, turn: V, high = 8) => {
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

const AFRICA = 'dz ao bj bw bf bi cv cm cf td km cg cd ci dj eg gq er sz et ga gm gh gn gw ke ls lr ly mg mw ml mr mu ma mz na ne ng rw st sn sc sl so za ss sd tz tg tn ug zm zw'.split(' ');
/** Flat map around the middle of Africa, in kilometres; surfaces stay true. */
const flat = ([lon, lat]: number[]) => {
  const [a, b, l] = [2 * DEG, lat * DEG, (lon - 18) * DEG];
  const k = 6371 * Math.sqrt(2 / (1 + Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(l)));
  return [k * Math.cos(b) * Math.sin(l), k * (Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(l))];
};

/** India against the 54 countries of Africa, heaviest first. After 33 they are 3 million short; Togo tips it. */
export function africa(): Fable {
  const w = new World();
  const { lean, left, right, R } = stage(w);
  const K = 0.00049;
  const india = land('in');
  const pile = AFRICA.map(land).sort((a, b) => b.pop - a.pop);
  const N = pile.findIndex((_, i) => people(pile.slice(0, i + 1)) > india.pop) + 1;
  const [ten, thirty, last] = [10, 30, N - 1];
  const at = (i: number) => i < 3 ? 6.55 + i * 0.75 : i < ten ? 8.75 + (i - 3) * 0.22 : i < 20 ? 11 + (i - ten) * 0.115 : i < thirty ? 12.7 + (i - 20) * 0.08 : i < last ? 14.4 + (i - thirty) * 0.65 : i === last ? 20.15 : 21.7 + (i - N) * 0.075;
  const TIP = at(last) + 0.42;
  const size = (l: Land) => plate(l, { k: K, thick: 0.2, rim: '#fff4dc' });
  const mi = size(india);
  left.add(mi);
  const all = pile.map((l, i) => {
    const m = plate(l, { thick: 0.17, rim: i % 2 ? '#fff4dc' : '#f0dcb4' });
    const b = box(l);
    const [p, q] = [flat(back(l, b.x, b.y)), flat(back(l, b.x + 60, b.y))];
    const u = Math.min(1, i / N);
    const a = i * 2.39996 + 1.2;
    const r = (0.35 + 0.65 * rnd(i + 3)) * (R - 0.75) * (1 - u * 0.6);
    m.userData = {
      map: [p[0] * K, p[1] * K], turn: Math.atan2(q[1] - p[1], q[0] - p[0]), k: Math.sqrt(l.S) * K, big: 1.6 * Math.max(0.03, l.pop / 340e6) ** 0.34,
      rest: [Math.cos(a) * r, 0.5 + u * 2.7 + Math.max(0, i - last) * 0.012, Math.sin(a) * r * 0.8], lie: [-0.75 + (rnd(i + 5) - 0.5) * 0.4, (rnd(i + 6) - 0.5) * 0.5, (rnd(i + 7) - 0.5) * 0.5],
    };
    right.add(m);
    return m;
  });
  const OFF = 5.25;
  const cues: Fable['cues'] = [[0.25, 'thud', 1.3], [2.5, 'hit', 0.7], [OFF, 'whoosh'], [OFF + 0.75, 'thud', 1.2], ...pile.slice(0, N).map((_, i): [number, string, number] => [at(i) + 0.42, i < 3 || i >= last ? 'thud' : 'pop', i < 3 ? 1 : 0.6]), [16.9, 'rise', 0.8], [at(last) - 0.3, 'whoosh'], [TIP, 'thud', 1.4], [TIP + 0.35, 'give'], [21.7, 'whoosh', 0.8], [24.7, 'end']];
  return {
    dur: 27.5, lift: TIP + 0.3, cues, fun: true, capY: 1540,
    draw(t: number, c: C2) {
      const n = pile.filter((_, i) => t >= at(i) + 0.42).length;
      const sum = people(pile.slice(0, n));
      let tilt: number;
      if (t < OFF + 0.35) tilt = 0.11 * Math.sin(t * 3.4) * Math.exp(-t * 0.3);
      else if (t < TIP) tilt = swing(t - OFF - 0.35, 0, 0.31) * (1 - (sum / india.pop) ** 4 * 0.88);
      else tilt = swing(t - TIP, 0.04, -0.3);
      // So close that the scale cannot make up its mind.
      if (t > 16.9 && t < TIP) tilt += 0.03 * Math.sin((t - 16.9) * 5);
      lean(tilt, t);
      const [lp, rp] = [left.position, right.position];
      const d = clamp(t / 0.25);
      mi.position.set(0, (mi.userData.h as number) / 2 + 0.14 + (1 - d * d) * 1.2, 0.6);
      mi.rotation.set(-0.08, Math.sin(t * 0.8) * 0.05, 0);
      const s = 1 + 0.45 * clamp((t - OFF) / 0.6);
      mi.scale.setScalar(s);
      mi.position.y += ((s - 1) * (mi.userData.h as number)) / 2;
      all.forEach((m, i) => {
        const x = m.userData as { map: number[]; turn: number; k: number; big: number; rest: V; lie: V };
        if (t < OFF + 0.9) {
          // The whole continent, still in one piece; then every country shoots up.
          const u = Math.max(0, t - OFF - rnd(i + 11) * 0.22);
          m.visible = u < 0.62;
          m.scale.set(x.k, x.k, 1.2);
          m.position.set(x.map[0] - 0.4 + u * (rnd(i + 2) - 0.5) * 5, 2.2 + x.map[1] + (1 - d * d) * 1.2 + u * 5 + u * u * 26, 1.15);
          m.rotation.set(-u * 2, u * 3 * (rnd(i + 4) - 0.5), x.turn);
        } else {
          m.scale.setScalar(x.big * (i === last ? 1.2 : 1));
          if (i !== last) return fall(m, t, at(i), x.rest, x.lie);
          // Togo hangs above the pile for a moment, then drops on top.
          fall(m, t, at(i), [0.1, 3.2, 0.9], [-0.25, 0, 0.1], 1.05);
          m.visible = t > 19.55;
          m.rotation.y = 0;
        }
      });

      if (t < 2.4) shot(w.cam, t / 2.4, [0.1, 5.7, 24], [0.2, 5.6, 23], [0.1, 4.7, 0], [0.15, 4.7, 0], 42, t > 0.25 && t < 0.6 ? 0.09 : 0, t);
      else if (t < 6.3) shot(w.cam, (t - 2.4) / 3.9, [0.2, 5.6, 23], [0.1, 5.8, 23.6], [0.15, 4.7, 0], [0.1, 4.7, 0], 42, t > OFF + 0.35 && t < OFF + 0.7 ? 0.1 : 0, t);
      else if (t < 9) shot(w.cam, (t - 6.3) / 2.7, [5.4, 9.4, 15], [5, 8.8, 13.6], [near(1.4, rp.x), rp.y + 0.8, 0], [near(1.8, rp.x), rp.y + 0.9, 0], 43);
      else if (t < 12) shot(w.cam, (t - 9) / 3, [0.4, 6.8, 23.6], [0, 6.4, 22.4], [0, 4.8, 0], [0, 4.7, 0], 41);
      else if (t < 16) shot(w.cam, (t - 12) / 4, [-2.4, 6.8, 23], [1.6, 6.6, 23], [0, 4.7, 0], [0.3, 4.6, 0], 42);
      else if (t < 19.6) shot(w.cam, (t - 16) / 3.6, [0.2, 6, 24.4], [0.2, 5.6, 23], [0.15, 4.4, 0], [0.15, 4.4, 0], 41);
      else if (t < TIP) shot(w.cam, (t - 19.6) / (TIP - 19.6), [4.4, 7.6, 11], [4.3, 7.4, 10.2], [rp.x, rp.y + 3, 0], [rp.x, rp.y + 2.9, 0], 44);
      else if (t < 24.5) shot(w.cam, (t - TIP) / (24.5 - TIP), [0.6, 6.2, 22.8], [0, 6, 21.6], [0, 4.5, 0], [0, 4.5, 0], 42, t < TIP + 0.35 ? 0.14 : 0, t);
      else shot(w.cam, (t - 24.5) / 3, [-1.2, 6, 21.6], [1, 5.8, 20.6], [0, 4.5, 0], [0, 4.5, 0], 42);
      w.light(DAY, DAY, 0, [0, 4, 0], [7, 15, 10]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      const name = (p: Vector3, a: string, px: number, col?: string) => { const q = w.spot(p); if (q.seen) nameAt(c, q.x, q.y, a, px, col); };
      const under = (p: Vector3, a: string, b: string, col = '#ffe9a8') => { name(new Vector3(p.x, p.y - 0.75, 1), a, 56); name(new Vector3(p.x, p.y - 1.25, 1), b, 40, col); };
      title(c, t, 2.4, 'INDIA VS', 'ALL OF AFRICA', 300);
      const close = (t >= 6.3 && t < 9) || (t >= 19.6 && t < TIP);
      if (!close) {
        under(lp, 'INDIA', t < 2.4 ? '' : t < OFF ? '3.3M KM²' : nr(india.pop));
        under(rp, 'AFRICA', t < 2.4 ? '' : t < OFF ? '30M KM²' : n ? nr(sum) : '', t > TIP ? GREEN : '#ffe9a8');
      }
      if (t > 2.6 && t < OFF) { label(c, '9x MORE LAND', W / 2, 330, 100 * (0.7 + 0.3 * pop(t, 2.6, 2.9)), YELLOW); if (t > 3.9) label(c, 'BUT WE COUNT PEOPLE', W / 2, 440, 58 * (0.7 + 0.3 * pop(t, 3.9, 4.2)), '#ffffff'); }
      if (t >= OFF + 0.2) counter(c, String(n), n === 1 ? 'COUNTRY' : 'COUNTRIES', 260, t > TIP ? YELLOW : '#ffffff', W / 2, 150 * (t > TIP ? 1 + 0.25 * (1 - pop(t, TIP, TIP + 0.5)) : 1));
      if (t > 17.2 && t < 19.6) label(c, `${((india.pop - sum) / 1e6).toFixed(0)} MILLION SHORT`, W / 2, 505, 80 * (0.7 + 0.3 * pop(t, 17.2, 17.5)), RED);
      if (t > 23.3 && t < 24.5) label(c, `+${nr((sum - india.pop) / 1e6)} MILLION`, W / 2, 505, 80 * (0.7 + 0.3 * pop(t, 23.3, 23.6)), GREEN);
      pile.slice(0, N).forEach((l, i) => { const u = t - at(i); const star = i === last; if (u > (star ? -0.6 : 0.05) && u < (star ? 1.6 : i < 3 ? 0.75 : i < thirty ? 0.2 : 0.3)) name(all[i].getWorldPosition(new Vector3()).add(new Vector3(0, 0.9, 0.3)), l.name.toUpperCase(), star ? 104 : i < 3 ? 76 : 60, star ? YELLOW : '#ffffff'); });
      if (t > 24.5) label(c, 'WHERE ARE YOU FROM?', W / 2, 505, 78 * (0.7 + 0.3 * pop(t, 24.5, 24.8)), YELLOW);
      confetti(c, t, TIP + 0.3, rnd);
      flash(c, t > TIP ? Math.max(0, 0.5 - (t - TIP) * 3) : 0);
    },
  };
}

/** Asked by a viewer: China and Bhutan against India. Alone it does nothing; after Canada it is exactly enough. */
export function bhutan(): Fable {
  const w = new World();
  const { lean, left, right } = stage(w);
  const [india, chn, bt, np, ca] = ['in', 'cn', 'bt', 'np', 'ca'].map(land);
  const mk = (l: Land, k: number) => { const m = plate(l, { thick: 0.18, rim: '#fff4dc' }); m.scale.setScalar(k); return m; };
  const [mi, mc, mb, mn, ma] = [mk(india, 2.25), mk(chn, 2.15), mk(bt, 0.58), mk(np, 1.25), mk(ca, 1.45)];
  left.add(mi);
  right.add(mc, mb, mn, ma);
  const gap = india.pop - chn.pop;
  const [IN, OFF, NEP, SWAP, CAN] = [6, 8.4, 8.9, 11.2, 11.9];
  const DROP = 19.6;
  const TIP = DROP + 0.42;
  const off = (m: Mesh, t: number, at: number) => { if (t < at) return; const u = t - at; m.position.x += u * 8; m.position.y += u * 5 - u * u * 7; m.rotation.z -= u * 6; m.visible = u < 1.3; };
  const cues: Fable['cues'] = [[0.25, 'thud', 1.2], [2.6, 'thud', 1.2], [4.4, 'hit', 0.7], [IN + 0.42, 'pop', 0.8], [7.3, 'hit', 0.4], [OFF, 'whoosh', 0.7], [NEP + 0.42, 'thud', 1], [10.3, 'hit', 0.6], [SWAP, 'whoosh', 0.7], [CAN + 0.42, 'thud', 1.4], [14.4, 'rise', 0.8], [15.4, 'hit', 0.7], [18.2, 'whoosh', 0.7], [DROP, 'whoosh'], [TIP, 'pop', 1.4], [TIP + 0.1, 'thud', 1.3], [TIP + 0.4, 'give'], [23.3, 'end']];
  return {
    dur: 26.4, lift: TIP + 0.3, cues, fun: true, capY: 1540,
    draw(t: number, c: C2) {
      const extra = t > TIP ? ca.pop + bt.pop : t > CAN + 0.42 ? ca.pop : t > NEP + 0.42 && t < SWAP ? np.pop : t > IN + 0.42 && t < OFF ? bt.pop : 0;
      let tilt: number;
      if (t < 2.6) tilt = 0.08 * Math.sin(t * 3.6) * Math.exp(-t * 0.25);
      else if (t < NEP + 0.42) tilt = swing(t - 2.6, 0, 0.3);
      else if (t < SWAP + 0.2) tilt = swing(t - NEP - 0.42, 0.3, 0.19);
      else if (t < CAN + 0.42) tilt = swing(t - SWAP - 0.2, 0.19, 0.3);
      else if (t < TIP) tilt = swing(t - CAN - 0.42, 0.3, 0.05, 2.2) + (t > 14.2 ? 0.018 * Math.sin((t - 14.2) * 5) : 0);
      else tilt = swing(t - TIP, 0.05, -0.29, 2.6);
      lean(tilt, t);
      const [lp, rp] = [left.position, right.position];
      const d = clamp(t / 0.25);
      mi.position.set(0.1, 1.9 + (1 - d * d) * 1.3, 0.1);
      mi.rotation.set(-0.14, 0.08 + Math.sin(t * 0.8) * 0.04, 0);
      mc.position.set(-0.1, 1.55 + (1 - d * d) * 1.3, -0.35);
      mc.rotation.set(-0.14, -0.08, 0);
      if (t < IN) {
        // In the first picture Bhutan already hangs above its pan, small and brave.
        const up = clamp((t - 2.5) / 0.5);
        mb.visible = up < 1;
        mb.position.set(0.75, 4.05 + Math.sin(t * 5) * 0.12 + up * up * 9, 1.2);
        mb.rotation.set(-0.1, Math.sin(t * 2.4) * 0.35, 0);
      } else if (t < 15) { fall(mb, t, IN, [0.75, 0.42, 1.35], [-0.2, 0, 0], 3); off(mb, t, OFF); }
      else {
        const k = clamp((t - DROP) / 0.42);
        const show = pop(t, 18.1, 18.5);
        mb.visible = t > 18.1;
        mb.position.set(0.45, 2.3 + (1 - k * k) * 1.15 + (k ? 0 : Math.sin(t * 5) * 0.07) + (1 - show) * 3, 1.25);
        mb.rotation.set(-0.12, Math.sin(t * 2.4) * 0.3 * (1 - k), 0);
      }
      fall(mn, t, NEP, [0.1, 0.75, 1.3], [-0.2, -0.05, 0.1]);
      off(mn, t, SWAP);
      fall(ma, t, CAN, [0.45, 1.15, 0.95], [-0.24, -0.1, 0.03]);

      if (t < 2.4) shot(w.cam, t / 2.4, [0.1, 5.9, 25.4], [0.1, 5.8, 24.6], [0.1, 4.9, 0], [0.1, 4.9, 0], 42, t > 0.25 && t < 0.6 ? 0.09 : 0, t);
      else if (t < 4.05) shot(w.cam, (t - 2.4) / 1.65, [0.1, 6, 25.2], [0, 5.8, 24.2], [0, 4.7, 0], [0, 4.7, 0], 42, t > 2.6 && t < 2.95 ? 0.1 : 0, t);
      else if (t < 5.7) shot(w.cam, (t - 4.05) / 1.65, [1.4, 5.4, 15.4], [2.6, 5.6, 13.4], [rp.x - 0.3, rp.y + 1.2, 0], [rp.x - 0.1, rp.y + 1.3, 0], 43);
      else if (t < 8.4) shot(w.cam, (t - 5.7) / 2.7, [5.2, 8.6, 12.6], [4.6, 7.8, 10.8], [rp.x, rp.y + 1.3, 0], [rp.x, rp.y + 1.1, 0.4], 42);
      else if (t < 10) shot(w.cam, (t - 8.4) / 1.6, [4.2, 7, 14.6], [3.8, 6.4, 12.8], [rp.x, rp.y + 1.5, 0], [rp.x, rp.y + 1.4, 0.3], 43);
      else if (t < 11.4) shot(w.cam, (t - 10) / 1.4, [0.8, 6.2, 25], [0.4, 6, 24.4], [0.1, 4.7, 0], [0.1, 4.6, 0], 42);
      else if (t < 14.2) shot(w.cam, (t - 11.4) / 2.8, [4.8, 7.4, 15.4], [4, 6.6, 14.2], [rp.x - 0.8, rp.y + 1.7, 0], [rp.x - 0.7, rp.y + 1.6, 0], 43, t > CAN + 0.42 && t < CAN + 0.75 ? 0.12 : 0, t);
      else if (t < 17.8) shot(w.cam, (t - 14.2) / 3.6, [-1.2, 5.6, 25.4], [0.4, 5.4, 24.2], [0, 4.6, 0], [0, 4.5, 0], 42);
      else if (t < TIP + 0.12) shot(w.cam, (t - 17.8) / (TIP + 0.12 - 17.8), [3.9, 7, 14], [3.6, 6.6, 12.4], [rp.x, rp.y + 2.45, 0], [rp.x, rp.y + 2.3, 0.4], 44);
      else if (t < 23.2) shot(w.cam, (t - TIP) / (23.2 - TIP), [0.5, 6, 25.4], [0, 5.8, 24.4], [0, 4.6, 0], [0, 4.6, 0], 42, t < TIP + 0.5 ? 0.14 : 0, t);
      else if (t < 24.7) shot(w.cam, (t - 23.2) / 1.5, [3.4, 6, 11.4], [3.1, 5.6, 10.2], [rp.x, rp.y + 1.7, 0], [rp.x, rp.y + 1.7, 0], 43);
      else shot(w.cam, (t - 24.7) / 1.7, [-0.8, 5.8, 25], [0.6, 5.7, 24.2], [0, 4.6, 0], [0, 4.6, 0], 42);
      w.light(DAY, DAY, 0, [0, 4, 0], [7, 15, 10]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      const name = (p: Vector3, s: string, px: number, col?: string) => { const q = w.spot(p); if (q.seen) nameAt(c, q.x, q.y, s, px, col); };
      const under = (p: Vector3, a: string, b: string, col = '#ffe9a8') => { name(new Vector3(p.x, p.y - 0.75, 1), a, 50); name(new Vector3(p.x, p.y - 1.25, 1), b, 40, col); };
      title(c, t, 2.4, 'INDIA VS CHINA', '+ TINY BHUTAN?', 300);
      const close = (t >= 4.05 && t < 8.4) || (t >= 8.4 && t < 10) || (t >= 11.4 && t < 14.2) || (t >= 17.8 && t < TIP + 0.12) || (t >= 23.2 && t < 24.7);
      if (!close) {
        under(lp, 'INDIA', nr(india.pop));
        under(rp, t < 2.6 ? 'CHINA' : t > TIP ? 'CHINA + 2' : t > CAN ? 'CHINA + CANADA' : t > NEP && t < SWAP ? 'CHINA + NEPAL' : 'CHINA', nr(chn.pop + extra), t > TIP ? GREEN : '#ffe9a8');
      }
      const short = (from: number, to: number, s: string, px = 96) => { if (t > from && t < to) label(c, s, W / 2, 360, px * (0.7 + 0.3 * pop(t, from, from + 0.3)), RED); };
      short(4.2, 5.7, `${Math.round(gap / 1e6)} MILLION SHORT`, 88);
      short(7, 8.4, `STILL ${Math.round((gap - bt.pop) / 1e6)} MILLION SHORT`, 72);
      short(10.1, 11.4, `${Math.round((gap - np.pop) / 1e6)} MILLION SHORT`, 88);
      short(15.2, 17.8, `ONLY ${nr(gap - ca.pop)} SHORT`, 80);
      if (t > TIP + 0.9 && t < 23.2) { label(c, `+${nr(ca.pop + bt.pop - gap)}`, W / 2, 330, 150 * (0.7 + 0.3 * pop(t, TIP + 0.9, TIP + 1.2)), YELLOW); label(c, 'PEOPLE', W / 2, 450, 62, '#ffffff'); }
      if (t >= 23.2) { label(c, '3 COUNTRIES VS 1 INDIA', W / 2, 330, 72 * (0.7 + 0.3 * pop(t, 23.2, 23.5)), '#ffffff'); if (t > 24.7) label(c, 'WHERE ARE YOU FROM?', W / 2, 440, 78 * (0.7 + 0.3 * pop(t, 24.7, 25)), YELLOW); }
      const over = (m: Mesh, s: string, px: number, up: number, col = '#ffffff', sub = '') => { const p = m.getWorldPosition(new Vector3()).add(new Vector3(0, up, 0.3)); const q = w.spot(p); if (!q.seen) return; const y = Math.max(q.y, 510 + (sub ? px * 0.82 : 0)); nameAt(c, q.x, y, s, px, col); if (sub) nameAt(c, q.x, y - px * 0.82, sub, px * 0.6, '#ffe9a8'); };
      if (t < 2.45) over(mb, 'BHUTAN', 64, 0.7, YELLOW);
      if (t > IN + 0.1 && t < OFF) over(mb, 'BHUTAN', 84, 0.62, YELLOW, nr(bt.pop));
      if (t > NEP + 0.3 && t < 10) over(mn, 'NEPAL', 100, 0.75, YELLOW, nr(np.pop));
      if (t > CAN + 0.1 && t < 14.2) over(ma, 'CANADA', 100, 1.5, YELLOW, nr(ca.pop));
      if (t > 18.3 && t < TIP + 0.1) over(mb, 'BHUTAN', 96, 0.72, YELLOW, nr(bt.pop));
      confetti(c, t, TIP + 0.3, rnd);
      flash(c, t > TIP ? Math.max(0, 0.5 - (t - TIP) * 3) : 0);
    },
  };
}
