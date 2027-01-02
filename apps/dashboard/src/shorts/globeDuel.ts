import { Vector3 } from 'three';
import { clamp, flash, frame, label, pop, rnd, shot, W, World, type C2, type Fable, type V } from './fable';
import { confetti, DAY, land, nameAt, nr, plate, title, YELLOW } from './globe';
import { fall, GREEN, RED, swing } from './globeGiants';
import { ALPS, ISLE, stage, type Place } from './globeScale';

/** One country that lands on the pile. The middle number of `p` is how far its lower edge is above the pan. `from` is when it starts to hang over the pan, `off` when it is thrown away again. */
interface Drop { id: string; size: number; at: number; p: V; turn?: V; from?: number; off?: number; txt?: string; /** A tall country gets its name next to it. */ beside?: boolean }
/** `pan` looks at the pile from a place next to it, otherwise the whole scale is in the picture. */
interface View { end: number; a: V; b: V; pan?: number }
interface Duel {
  hero: string; size: number; /** The pan of the hero. */ side: -1 | 1; place?: Place; head: [string, string]; /** Name of the pile, for one country and for more. */ team: [string, string]; dur: number; tip: number; end: number;
  drops: Drop[]; /** When the scale moves, and to where; plus is the hero down. */ tilts: [number, number, number?][]; views: View[];
  words: [from: number, to: number, txt: string, px: number, col?: string, y?: number][]; cues: Fable['cues']; /** When the hero wins the first time, the names show. */ ask: string;
}
/** One country on one side, a growing pile on the other. People: World Bank 2024. */
function duel(o: Duel): Fable {
  const w = new World();
  const { lean, left, right } = stage(w, o.place);
  const [home, pile] = o.side < 0 ? [left, right] : [right, left];
  const hero = land(o.hero);
  const mk = (id: string, k: number) => { const m = plate(land(id), { thick: 0.18, rim: '#fff4dc' }); m.scale.setScalar(k); return m; };
  const mh = mk(o.hero, o.size);
  home.add(mh);
  const all = o.drops.map((d) => { const m = mk(d.id, d.size); pile.add(m); return { ...d, p: [d.p[0], d.p[1] + 0.2 + ((m.userData.h as number) * d.size * Math.cos((d.turn ?? [-0.3])[0])) / 2, d.p[2]] as V, l: land(d.id), m }; });
  /** Long words get smaller, so they stay in the picture. */
  const big = (c: C2, s: string, y: number, px: number, col: string, k: number) => { c.font = `800 ${px}px "Sora Variable", Sora, Arial`; label(c, s, W / 2, y, Math.min(px, (px * 960) / c.measureText(s).width) * k, col); };
  return {
    dur: o.dur, lift: o.tip + 0.3, cues: [[0.25, 'thud', 1.2], ...o.drops.filter((d) => d.at > 0).map((d): [number, string, number] => [d.at + 0.42, 'thud', 0.9]), ...o.drops.filter((d) => d.off).map((d): [number, string, number] => [d.off!, 'whoosh', 0.7]), [o.tip, 'thud', 1.4], [o.tip + 0.35, 'give'], [o.end + 1.2, 'end'], ...o.cues], fun: true, capY: 1540,
    draw(t: number, c: C2) {
      const on = all.filter((d) => t >= d.at + 0.42 && !(d.off && t >= d.off));
      const sum = on.reduce((n, d) => n + d.l.pop, 0);
      let tilt = 0.1 * Math.sin(t * 4) * Math.exp(-t * 0.3);
      o.tilts.forEach(([at, to, hard], i) => { if (t >= at) tilt = swing(t - at, i ? o.tilts[i - 1][1] : 0, to, hard); });
      lean(tilt * -o.side, t);
      const [hp, pp] = [home.position, pile.position];
      const d0 = clamp(t / 0.25);
      mh.position.set(0, 0.25 + o.size * 0.66 + (1 - d0 * d0) * 1.5, 0.1);
      mh.rotation.set(-0.14, 0.08 + Math.sin(t * 0.8) * 0.05, 0);
      for (const d of all) {
        const turn = d.turn ?? [-0.3, 0, 0];
        fall(d.m, t, d.at, d.p, turn);
        if (d.from !== undefined && t >= d.from && t < d.at + 0.42) {
          // Hangs over the pan first, then drops from there.
          const k = clamp((t - d.at) / 0.42);
          d.m.visible = true;
          d.m.position.set(d.p[0], d.p[1] + (1 - k * k) * 1.9 + (k ? 0 : Math.sin(t * 4 + d.p[0] * 9) * 0.09) + (d.from ? (1 - pop(t, d.from, d.from + 0.4)) * 4 : 0), d.p[2]);
          d.m.rotation.set(turn[0], turn[1] + Math.sin(t * 2.2 + d.size) * 0.22 * (1 - k), turn[2]);
        }
        if (d.off && t >= d.off) { const u = t - d.off; d.m.position.x -= u * 8 * o.side; d.m.position.y += u * 5 - u * u * 7; d.m.rotation.z += u * 6 * o.side; d.m.visible = u < 1.3; }
      }
      const i = o.views.findIndex((v) => t < v.end);
      const v = o.views[i < 0 ? o.views.length - 1 : i];
      const start = i > 0 ? o.views[i - 1].end : 0;
      const hit = all.some((d) => t > d.at + 0.42 && t < d.at + 0.62) || (t > 0.25 && t < 0.5) ? 0.08 : t > o.tip && t < o.tip + 0.4 ? 0.14 : 0;
      // Seen from the other side when the hero sits on the right.
      const eye = (p: V): V => v.pan === undefined ? [p[0] * -o.side, p[1], p[2]] : [pp.x + p[0] * -o.side, pp.y + p[1], p[2]];
      const look: V = v.pan === undefined ? [0, 4.7, 0] : [pp.x, pp.y + v.pan, 0];
      shot(w.cam, (t - start) / (v.end - start), eye(v.a), eye(v.b), look, look, 42, hit, t);
      w.light(DAY, DAY, 0, [0, 4, 0], [7, 15, 10]);
      w.cast.begin();
      w.cast.end();
      c.drawImage(w.render(), 0, 0);
      frame(c, 0.28);

      const name = (p: Vector3, s: string, px: number, col?: string) => { const q = w.spot(p); if (q.seen) nameAt(c, q.x, q.y, s, px, col); };
      const under = (p: Vector3, a: string, b: string, col = '#ffe9a8') => { name(new Vector3(p.x, p.y - 0.75, 1), a, 50); name(new Vector3(p.x, p.y - 1.25, 1), b, 40, col); };
      title(c, t, o.views[0].end, ...o.head, 300);
      if (v.pan === undefined) { under(hp, hero.name.toUpperCase(), nr(hero.pop)); if (sum) under(pp, o.team[on.length > 1 ? 1 : 0], nr(sum), sum > hero.pop ? GREEN : '#ffe9a8'); }
      // Only the newest country shows its name.
      const d = all.findLast((x) => x.txt && t >= (x.from || x.at + 0.1));
      if (d && t < d.at + (d.at > o.tip - 1 ? 9 : 1.5) && v.pan !== undefined) {
        const q = w.spot(d.m.getWorldPosition(new Vector3()).add(new Vector3(0, d.beside ? 0 : 0.55 * d.size + 0.15, 0.3)));
        const [x, y] = d.beside ? [q.x - 330, Math.max(q.y, 480)] : [q.x, Math.max(q.y, 480)];
        nameAt(c, x, y, d.txt!, 88, YELLOW, 480);
        nameAt(c, x, y - 72, nr(d.l.pop), 54, '#ffe9a8', 400);
      }
      for (const [from, to, txt, px, col, y] of o.words) if (t > from && t < to) big(c, txt, y ?? 350, px, col ?? RED, 0.7 + 0.3 * pop(t, from, from + 0.3));
      if (t > o.end) big(c, o.ask, 440, 78, YELLOW, 0.7 + 0.3 * pop(t, o.end, o.end + 0.3));
      confetti(c, t, o.tip + 0.3, rnd);
      flash(c, t > o.tip ? Math.max(0, 0.5 - (t - o.tip) * 3) : 0);
    },
  };
}
const ppl = (...ids: string[]) => ids.reduce((n, i) => n + land(i).pop, 0);
const mln = (n: number) => n > 1e9 ? `${(n / 1e9).toFixed(1)} BILLION` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MILLION`;

/** How many times the USA is one India? Four is not enough. */
export function usaindia(): Fable {
  const gap = (n: number, ...more: string[]) => ppl('in') - n * ppl('us') - ppl(...more);
  const us = (i: number, at: number, from?: number): Drop => ({ id: 'us', size: 1.5, at, from, p: [(i % 2 ? 0.16 : -0.16), i * 0.46, 1 - i * 0.3], turn: [-0.42, i % 2 ? -0.1 : 0.1, i % 2 ? 0.05 : -0.05] });
  return duel({
    hero: 'in', size: 2.3, side: -1, head: ['HOW MANY AMERICAS', 'BEAT INDIA?'], team: ['THE USA', 'TEAM USA'], dur: 26.8, tip: 20.72, end: 24.5, ask: 'WHERE ARE YOU WATCHING?',
    drops: [us(0, 3.4, 0), us(1, 8.5), us(2, 9.6), us(3, 11.8, 11.3), { id: 'de', size: 0.95, at: 15.9, off: 18.9, p: [0.2, 1.95, 0.5], txt: 'GERMANY' }, { id: 'vn', size: 1.05, at: 20.3, from: 19.2, p: [0.2, 1.95, 0.5], txt: 'VIETNAM', beside: true }],
    tilts: [[0.3, 0.31], [3.82, 0.3, 4], [8.9, 0.25], [10, 0.17], [12.2, 0.06, 2.4], [16.3, 0.022, 2.4], [18.95, 0.06], [20.72, -0.27, 2.6]],
    views: [{ end: 3.3, a: [0.2, 6, 27], b: [0.1, 5.8, 26] }, { end: 6.3, a: [3.6, 3.6, 13.5], b: [2.6, 3, 11.6], pan: 1.2 }, { end: 8.3, a: [-0.6, 6, 26.6], b: [0, 5.8, 25.8] }, { end: 10.7, a: [3.4, 4, 15], b: [2.6, 3.6, 14], pan: 1.7 }, { end: 13, a: [3.8, 5, 15.4], b: [3, 4.2, 14.2], pan: 2 }, { end: 15.8, a: [0, 5.6, 26.6], b: [0.4, 5.4, 25.8] }, { end: 17.3, a: [3.6, 5.6, 16.4], b: [3, 5, 15.6], pan: 2.9 }, { end: 18.8, a: [0.3, 5.5, 26.6], b: [0, 5.4, 26] }, { end: 20.84, a: [3.8, 6, 17], b: [3.2, 5.4, 16], pan: 3.1 }, { end: 23, a: [0.5, 6, 27], b: [0, 5.7, 26] }, { end: 24.5, a: [3.4, 4.4, 17], b: [2.2, 3.8, 15.4], pan: 2.2 }, { end: 30, a: [-0.6, 5.9, 26.8], b: [0.4, 5.7, 25.8] }],
    words: [[3.75, 6.3, '1 AMERICA', 130, YELLOW, 300], [4.2, 6.3, nr(ppl('us')), 74, '#ffffff', 420], [6.5, 8.3, `${mln(gap(1))} SHORT`, 82], [8.9, 10, '2 AMERICAS', 130, YELLOW, 300], [10, 11.3, '3 AMERICAS', 130, YELLOW, 300], [12.2, 13, '4 AMERICAS', 130, YELLOW, 300], [13.1, 15.8, `STILL ${mln(gap(4))} SHORT`, 76], [17.3, 18.8, `${mln(gap(4, 'de'))} SHORT`, 88], [21.6, 24.5, '4 AMERICAS + VIETNAM', 74, '#ffffff', 320], [22.2, 24.5, `+${mln(-gap(4, 'vn'))}`, 110, YELLOW, 430], [24.5, 30, '4 AMERICAS VS 1 INDIA', 70, '#ffffff', 330]],
    cues: [[3.1, 'whoosh', 0.6], [6.5, 'hit', 0.6], [13.1, 'hit', 0.7], [17.3, 'hit', 0.6], [19.2, 'rise', 0.8]],
  });
}

/** A viewer from Bali asked where Indonesia stands. Russia is nine times larger and has half the people. */
export function indonesia(): Fable {
  const gap = (...more: string[]) => ppl('id') - ppl('ru', ...more);
  return duel({
    hero: 'id', size: 2, side: -1, place: ISLE, head: ['INDONESIA VS', 'RUSSIA'], team: ['RUSSIA', 'TEAM RUSSIA'], dur: 25.8, tip: 18.5, end: 22.6, ask: 'WHERE ARE YOU FROM?',
    drops: [{ id: 'ru', size: 2.05, at: -1, p: [0, 0, -0.45], turn: [-0.14, -0.06, 0] }, { id: 'jp', size: 1.35, at: 8.2, p: [0.35, 0, 1], turn: [-0.35, 0, 0], txt: 'JAPAN' }, { id: 'cu', size: 1.1, at: 12.1, off: 14, p: [-0.5, 0, 1.55], turn: [-0.4, 0, 0], txt: 'CUBA' }, { id: 'cl', size: 1.15, at: 18.08, from: 14.3, p: [-0.35, 0, 1.45], turn: [-0.15, 0, 0], txt: 'CHILE', beside: true }],
    tilts: [[5.3, 0.3], [8.62, 0.1, 2.4], [12.52, 0.045, 2.4], [14.05, 0.1], [18.5, -0.27, 2.6]],
    views: [{ end: 2.9, a: [0.2, 6, 27.4], b: [0.1, 5.7, 26.4] }, { end: 5.2, a: [-1.8, 3.4, 15.5], b: [-1, 3, 14], pan: 1.3 }, { end: 7.9, a: [-0.6, 6, 27], b: [0, 5.7, 26.2] }, { end: 9.9, a: [3.2, 4, 14], b: [2.5, 3.4, 12.6], pan: 1.4 }, { end: 12, a: [0.4, 5.8, 27], b: [0, 5.6, 26.2] }, { end: 13.2, a: [3, 3.8, 12.8], b: [2.4, 3.2, 11.6], pan: 1.3 }, { end: 14.3, a: [0, 5.6, 26.6], b: [0, 5.6, 26.2] }, { end: 18.62, a: [4, 5, 17.6], b: [2.6, 4.2, 15.6], pan: 2.7 }, { end: 20.9, a: [0.5, 6, 27.4], b: [0, 5.7, 26.2] }, { end: 22.6, a: [3.4, 4.4, 17], b: [2.2, 3.8, 15.4], pan: 2 }, { end: 30, a: [-0.6, 5.9, 27], b: [0.4, 5.7, 26] }],
    words: [[3.1, 5.2, '9x BIGGER', 130, YELLOW, 300], [5.6, 7.9, 'BUT HALF THE PEOPLE', 78, YELLOW], [10, 12, `${mln(gap('jp'))} SHORT`, 90], [13.2, 14.3, `${mln(gap('jp', 'cu'))} SHORT`, 88], [15, 18, 'LONG AND THIN', 84, '#ffffff', 330], [19.4, 22.6, 'RUSSIA + 2 WIN', 92, '#ffffff', 320], [20, 22.6, `BY ${mln(-gap('jp', 'cl'))}`, 92, YELLOW, 430], [22.6, 30, '3 COUNTRIES VS 1', 84, '#ffffff', 330]],
    cues: [[3.1, 'pop', 0.8], [5.3, 'thud', 1.2], [10, 'hit', 0.6], [13.2, 'hit', 0.6], [14.3, 'whoosh', 0.7], [16, 'rise', 0.8]],
  });
}

/** Three big countries of Europe are not enough; five come 406,349 people short, and Malta has more than that. */
export function pakistan(): Fable {
  const gap = (...ids: string[]) => ppl('pk') - ppl(...ids);
  const five = ['de', 'gb', 'fr', 'nl', 'pt'];
  return duel({
    hero: 'pk', size: 2.25, side: 1, place: ALPS, head: ['HOW MUCH OF EUROPE', 'BEATS PAKISTAN?'], team: ['EUROPE', 'EUROPE'], dur: 27.4, tip: 21.62, end: 25.6, ask: 'WHERE ARE YOU FROM?',
    drops: [{ id: 'de', size: 1.3, at: 3.7, from: 0, p: [-0.95, 0, 0.3], turn: [-0.3, 0, 0.08], txt: 'GERMANY' }, { id: 'gb', size: 1.3, at: 4.7, from: 0, p: [0.95, 0, 0.1], turn: [-0.3, 0, -0.08], txt: 'THE UK' }, { id: 'fr', size: 1.25, at: 5.6, from: 0, p: [0, 0, 1.15], turn: [-0.4, 0, 0], txt: 'FRANCE' }, { id: 'nl', size: 0.85, at: 9.3, p: [-0.6, 1.15, 0.85], txt: 'NETHERLANDS' }, { id: 'pt', size: 0.85, at: 12.7, p: [0.65, 1.15, 0.8], txt: 'PORTUGAL' }, { id: 'mt', size: 0.62, at: 21.2, from: 20, p: [0, 0.75, 1.85], turn: [-0.15, 0, 0], txt: 'MALTA' }],
    tilts: [[0.3, 0.31], [4.12, 0.27], [5.12, 0.21], [6.02, 0.14], [9.72, 0.075, 2.4], [13.12, 0.015, 2.2], [21.62, -0.26, 2.6]],
    views: [{ end: 3.6, a: [0.2, 6, 26.6], b: [0.1, 5.8, 25.6] }, { end: 6.9, a: [3.2, 3.8, 14.4], b: [2.4, 3.2, 12.8], pan: 1.5 }, { end: 9.1, a: [-0.5, 6, 25], b: [0, 5.7, 24] }, { end: 10.7, a: [3, 4.2, 13.4], b: [2.4, 3.6, 12.2], pan: 1.8 }, { end: 12.5, a: [0.5, 5.8, 25], b: [0, 5.6, 24.2] }, { end: 14, a: [3.2, 4.4, 13.4], b: [2.5, 3.7, 12], pan: 1.9 }, { end: 19, a: [-1, 5.7, 25.2], b: [0.6, 5.4, 23.6] }, { end: 21.74, a: [3, 4.8, 14], b: [2, 4.2, 12], pan: 2.9 }, { end: 23.7, a: [0.5, 6, 26], b: [0, 5.7, 25] }, { end: 25.6, a: [2.8, 3.8, 13.6], b: [1.8, 3.2, 12], pan: 1.7 }, { end: 30, a: [-0.6, 5.9, 25.8], b: [0.4, 5.7, 24.8] }],
    words: [[6.95, 9.1, `${mln(gap('de', 'gb', 'fr'))} SHORT`, 88], [10.75, 12.5, `${mln(gap('de', 'gb', 'fr', 'nl'))} SHORT`, 88], [14.4, 16.4, 'SO CLOSE', 130, YELLOW], [16.4, 19, `ONLY ${nr(gap(...five))} SHORT`, 80], [22.4, 25.6, '6 COUNTRIES VS 1', 86, '#ffffff', 320], [23, 25.6, `+${nr(-gap(...five, 'mt'))} PEOPLE`, 82, YELLOW, 430], [25.6, 30, 'MALTA SAVED EUROPE', 76, '#ffffff', 330]],
    cues: [[7, 'hit', 0.7], [10.8, 'hit', 0.6], [14.4, 'pop', 0.8], [16.4, 'hit', 0.7], [18, 'rise', 0.8], [20, 'whoosh', 0.7]],
  });
}
