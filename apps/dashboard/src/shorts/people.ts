/**
 * Figures that can do things: arms and legs with elbows and knees that reach for a point, so a hand really holds the
 * rope. Drawn from the feet at 0,0; a grown man is 400 high. Our own design: round head, thick line, thin limbs.
 */
export type Ctx2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Kit = 'puller' | 'pourer' | 'boss' | 'scholar' | 'soldier' | 'captain' | 'friend' | 'islander' | 'roman' | 'nero' | 'guard' | 'builder' | 'worker' | 'napoleon' | 'digger' | 'queen' | 'king' | 'thinker' | 'caesar' | 'lady' | 'dandy' | 'cavalier' | 'thief' | 'david' | 'skipper' | 'sailor' | 'pilot' | 'persian' | 'gent' | 'you' | 'mailman' | 'granny';
export type Mood2 = 'calm' | 'strain' | 'smug' | 'shock' | 'happy' | 'bored' | 'angry';
type P = [number, number];
export interface Pose2 {
  kit: Kit;
  mood: Mood2;
  /** Radians, forwards is positive. */
  lean?: number;
  /** How far the hips sink. */
  sink?: number;
  feet: [P, P];
  /** Seen from the shoulder. The first arm is behind the body. */
  hands: [P, P];
  look?: P;
  mouth?: number;
  nod?: number;
  t?: number;
  /** Drawn in the front hand. */
  hold?: (c: Ctx2) => void;
  /** Gives every man of a crowd his own hair and skin. */
  n?: number;
  /** Another colour for the coat, for the armies on a map. */
  coat?: string;
  /** The hero of the story wears the yellow scarf of the channel. */
  scarf?: boolean;
  /** A raised arm goes out beside the head and never over the face. */
  wide?: boolean;
  /** So angry that the face turns purple and steam comes out, 0 to 1. */
  rage?: number;
  /** The figure is mirrored: the sun then stands on its other side. */
  flip?: boolean;
  /** The hat is gone. */
  bare?: boolean;
}
const INK = '#0d0a14';
const LINE = 13;
const TAU = Math.PI * 2;

export const fill = (c: Ctx2, col: string, path: () => void, line = LINE) => {
  c.beginPath();
  path();
  c.fillStyle = col;
  c.fill();
  if (!line) return;
  c.lineWidth = line;
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = INK;
  c.stroke();
};
export const line = (c: Ctx2, col: string, w: number, pts: P[]) => {
  for (const [lw, s] of [[w + LINE * 1.7, INK], [w, col]] as const) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineWidth = lw;
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = s;
    c.stroke();
  }
};
/** The elbow or knee between two points for two bones of the same length. */
export function joint([ax, ay]: P, [bx, by]: P, bone: number, side: number): P {
  const dx = bx - ax || 1e-6;
  const dy = by - ay;
  const d = Math.min(Math.hypot(dx, dy), bone * 1.999);
  const h = Math.sqrt(bone * bone - (d * d) / 4) * side;
  const l = Math.hypot(dx, dy);
  return [ax + (dx / l) * (d / 2) - (dy / l) * h, ay + (dy / l) * (d / 2) + (dx / l) * h];
}
/** Both feet of someone who walks; phase 1 is two steps. */
export const walk = (phase: number, stride = 62, lift = 30): [P, P] =>
  [0, 0.5].map((o) => {
    const a = (phase + o) * TAU;
    return [Math.cos(a) * stride, -Math.max(0, -Math.sin(a)) * lift] as P;
  }) as [P, P];

const SKINS = { nile: ['#c78550', '#b87443', '#d3935c', '#a96a3c'], alps: ['#f4cda8', '#eebf95', '#f8d8b8', '#e6b48a'] };
const LOOKS: Record<Kit, { skin: string[]; body: string; trim: string; arm?: string; leg?: string; shoe?: string }> = {
  puller: { skin: SKINS.nile, body: '#f3ead6', trim: '#cdbb95' },
  pourer: { skin: SKINS.nile, body: '#fffaf0', trim: '#2f8cff' },
  boss: { skin: SKINS.nile, body: '#fffaf0', trim: '#e8b93a' },
  scholar: { skin: SKINS.alps, body: '#6d5640', trim: '#f4efe2', arm: '#6d5640', leg: '#4a3a2c', shoe: '#241a14' },
  soldier: { skin: SKINS.alps, body: '#3d5f9e', trim: '#d8443c', arm: '#3d5f9e', leg: '#77808f', shoe: '#1c1822' },
  captain: { skin: SKINS.alps, body: '#2c4680', trim: '#f0c33c', arm: '#2c4680', leg: '#e9e4d8', shoe: '#1c1822' },
  islander: { skin: SKINS.nile, body: '#c8452f', trim: '#f4d35e' },
  roman: { skin: SKINS.alps, body: '#f6efdd', trim: '#c9503c', arm: '#f6efdd' },
  nero: { skin: SKINS.alps, body: '#7d3aa8', trim: '#f0c33c', arm: '#7d3aa8', leg: '#5e2a80', shoe: '#e2b13c' },
  guard: { skin: SKINS.alps, body: '#b9c0cc', trim: '#c8342f', arm: '#c8342f', shoe: '#5a3a20' },
  builder: { skin: SKINS.alps, body: '#a8683a', trim: '#e9d9b4', arm: '#e9d9b4', leg: '#5f6b52', shoe: '#3a281c' },
  worker: { skin: SKINS.alps, body: '#f5892a', trim: '#f4f4ee', arm: '#3d5f9e', leg: '#3d5f9e', shoe: '#40281a' },
  napoleon: { skin: SKINS.alps, body: '#2c4680', trim: '#fff8ea', arm: '#2c4680', leg: '#fff8ea', shoe: '#1c1822' },
  digger: { skin: SKINS.alps, body: '#b08d57', trim: '#7a5c34', arm: '#b08d57', leg: '#a07e4a', shoe: '#40281a' },
  queen: { skin: SKINS.nile, body: '#fffaf0', trim: '#f0c33c', arm: '#c78550', leg: '#fffaf0', shoe: '#e2b13c' },
  king: { skin: SKINS.nile, body: '#7a2f8f', trim: '#f0c33c', arm: '#7a2f8f', leg: '#e2b13c', shoe: '#5a3a20' },
  thinker: { skin: SKINS.alps, body: '#f6efdd', trim: '#3f7fc4', arm: '#f4cda8' },
  caesar: { skin: SKINS.alps, body: '#fffaf0', trim: '#c8342f', arm: '#fffaf0', shoe: '#8a5a34' },
  lady: { skin: SKINS.alps, body: '#c8452f', trim: '#fffaf0', arm: '#c8452f', leg: '#fffaf0', shoe: '#40281a' },
  dandy: { skin: SKINS.alps, body: '#3f7fc4', trim: '#fff8ea', arm: '#3f7fc4', leg: '#fff8ea', shoe: '#1c1822' },
  cavalier: { skin: SKINS.alps, body: '#2f5d8a', trim: '#f0c33c', arm: '#2f5d8a', leg: '#8a5a34', shoe: '#40281a' },
  thief: { skin: SKINS.alps, body: '#f4f1e8', trim: '#d8d2c2', arm: '#f4f1e8', leg: '#4a4f5c', shoe: '#1c1822' },
  david: { skin: ['#e9e6df'], body: '#e9e6df', trim: '#cfcac0', arm: '#e9e6df', leg: '#e9e6df', shoe: '#e9e6df' },
  skipper: { skin: SKINS.alps, body: '#fffaf0', trim: '#f0c33c', arm: '#fffaf0', leg: '#f1ece0', shoe: '#1c1822' },
  sailor: { skin: SKINS.alps, body: '#2f5fa8', trim: '#fffaf0', arm: '#2f5fa8', leg: '#fffaf0', shoe: '#1c1822' },
  pilot: { skin: SKINS.alps, body: '#7d5735', trim: '#f0dcb4', arm: '#7d5735', leg: '#5f6b52', shoe: '#2a1c14' },
  persian: { skin: SKINS.nile, body: '#23958f', trim: '#fff4dc', arm: '#23958f', leg: '#fff4dc', shoe: '#8a4a2c' },
  gent: { skin: SKINS.alps, body: '#33405e', trim: '#fff8ea', arm: '#33405e', leg: '#4a4f5c', shoe: '#1c1822' },
  you: { skin: SKINS.alps, body: '#e8663c', trim: '#fff6e0', arm: '#e8663c', leg: '#3f5f95', shoe: '#fff6e8' },
  mailman: { skin: SKINS.alps, body: '#4a86cf', trim: '#ffd23c', arm: '#4a86cf', leg: '#27406e', shoe: '#1c1822' },
  granny: { skin: SKINS.alps, body: '#8a5fb0', trim: '#f3d9ea', arm: '#8a5fb0', leg: '#f0dcc8', shoe: '#6d3a4a' },
  friend: { skin: SKINS.alps, body: '#3f9a57', trim: '#fff6e0', arm: '#fff6e0', leg: '#8a5a34', shoe: '#40281a' },
};

function face(c: Ctx2, p: Pose2) {
  const { mood, look = [0, 0], t = 0 } = p;
  const blink = (t + 0.6 + (p.n ?? 0) * 0.7) % 3.1 < 0.1;
  for (const s of [-1, 1]) {
    const x = 26 + s * 33;
    if (blink || mood === 'strain' || (mood === 'happy' && (p.mouth ?? 0) > 0.4)) {
      c.beginPath();
      if (mood === 'strain') (c.moveTo(x - 17, -14 - s * 0), c.lineTo(x + 13 * -s, -3), c.moveTo(x - 17 * -s, 8), c.lineTo(x + 13 * -s, -3));
      else c.arc(x, 4, 18, Math.PI * 1.12, Math.PI * 1.88);
      c.lineWidth = 9;
      c.lineCap = 'round';
      c.strokeStyle = INK;
      c.stroke();
      continue;
    }
    const big = mood === 'shock' ? 1.25 : 1;
    fill(c, '#fff', () => c.ellipse(x, -4, 25 * big, 29 * big, 0, 0, TAU), 8);
    fill(c, INK, () => c.arc(x + 5 + look[0] * 11, -2 + look[1] * 12, mood === 'shock' ? 7 : 11, 0, TAU), 0);
    if (mood === 'bored' || mood === 'smug') {
      c.save();
      c.beginPath();
      c.ellipse(x, -4, 25, 29, 0, 0, TAU);
      c.clip();
      fill(c, LOOKS[p.kit].skin[0], () => c.rect(x - 30, -40, 60, mood === 'bored' ? 38 : 30), 7);
      c.restore();
    }
  }
  // Brows carry most of the feeling.
  const brow = { calm: [0, -44], strain: [0.42, -30], smug: [-0.12, -42], shock: [-0.3, -62], happy: [-0.18, -50], bored: [0, -40], angry: [0.45, -34] }[mood];
  for (const s of [-1, 1]) {
    c.save();
    c.translate(26 + s * 33, brow[1] - (mood === 'smug' && s > 0 ? 12 : 0));
    c.rotate(brow[0] * -s);
    // A wedge, heavy above the nose.
    fill(c, INK, () => (c.moveTo(s * 22, -1), c.lineTo(-s * 21, -8), c.lineTo(-s * 21, 8), c.closePath()), 5);
    c.restore();
  }
  const open = p.mouth ?? 0;
  c.lineWidth = 9;
  if (open > 0.12 || mood === 'shock') fill(c, '#6d1626', () => c.ellipse(30, 50, 14 + 9 * open, 6 + 20 * Math.max(open, mood === 'shock' ? 0.8 : 0), 0, 0, TAU), 8);
  else if (mood === 'strain') (fill(c, '#fff', () => c.roundRect(6, 38, 48, 20, 6), 8), c.beginPath(), c.moveTo(22, 39), c.lineTo(22, 57), c.moveTo(38, 39), c.lineTo(38, 57), (c.lineWidth = 4), c.stroke());
  else {
    c.beginPath();
    if (mood === 'happy' || mood === 'smug') c.arc(28, 32, 24, 0.15 * Math.PI, (mood === 'smug' ? 0.62 : 0.85) * Math.PI);
    else if (mood === 'angry') c.arc(28, 66, 20, Math.PI * 1.15, Math.PI * 1.85);
    else (c.moveTo(12, 48), c.lineTo(46, 48));
    c.strokeStyle = INK;
    c.stroke();
  }
}

function hat(c: Ctx2, p: Pose2, front: boolean) {
  const { kit, n = 0 } = p;
  if (!front) {
    if (kit === 'islander') fill(c, '#1d1522', () => c.arc(-46, -94, 27, 0, TAU));
    if (kit === 'queen') fill(c, '#17131d', () => (c.moveTo(-96, -40), c.quadraticCurveTo(-118, 40, -104, 98), c.lineTo(96, 98), c.quadraticCurveTo(112, 30, 90, -40), c.closePath()));
    if (kit === 'dandy') (fill(c, '#f1eee8', () => c.ellipse(-84, 62, 26, 46, 0.2, 0, TAU)), line(c, '#17131d', 9, [[-104, 30], [-66, 40]]));
    if (kit === 'cavalier') fill(c, p.n ? '#8a5a34' : '#c98a3c', () => (c.moveTo(-94, -30), c.quadraticCurveTo(-130, 50, -84, 96), c.lineTo(10, 90), c.lineTo(40, -40), c.closePath()));
    if (kit === 'boss') fill(c, '#e8b93a', () => (c.moveTo(-92, -40), c.quadraticCurveTo(-128, 60, -112, 108), c.lineTo(30, 100), c.lineTo(60, -60), c.closePath()));
    if ((kit === 'puller' && n % 3) || kit === 'pourer') fill(c, '#1d1522', () => (c.moveTo(-90, -20), c.quadraticCurveTo(-116, 40, -88, 74), c.lineTo(-20, 80), c.lineTo(10, -40), c.closePath()));
    return;
  }
  if (kit === 'puller' || kit === 'pourer') {
    fill(c, '#1d1522', () => (c.moveTo(-92, 14), c.bezierCurveTo(-120, -118, 60, -138, 88, -40), c.quadraticCurveTo(20, -66, -42, -52), c.quadraticCurveTo(-64, -20, -66, 26), c.closePath()));
    if (kit === 'pourer' || n % 3 === 1) line(c, kit === 'pourer' ? '#2f8cff' : '#f3ead6', 13, [[-88, -34], [-20, -60], [84, -46]]);
  }
  if (kit === 'boss') {
    fill(c, '#f2cc55', () => (c.moveTo(-96, 6), c.bezierCurveTo(-116, -128, 70, -140, 92, -36), c.quadraticCurveTo(0, -60, -58, -40), c.lineTo(-70, 60), c.lineTo(-108, 100), c.closePath()));
    for (const [a, b, d, e] of [[-94, -24, -62, -22], [-98, 14, -66, 14], [-104, 54, -70, 46], [-60, -96, -40, -52], [-6, -112, 4, -60], [46, -98, 50, -54]]) (c.beginPath(), c.moveTo(a, b), c.lineTo(d, e), (c.lineWidth = 13), (c.strokeStyle = '#2f6fc0'), c.stroke());
    fill(c, '#e8b93a', () => c.ellipse(90, -52, 9, 20, 0.2, 0, TAU), 7);
  }
  if (kit === 'islander') {
    fill(c, '#1d1522', () => (c.moveTo(-94, 10), c.bezierCurveTo(-116, -112, 60, -128, 86, -38), c.quadraticCurveTo(10, -78, -52, -46), c.quadraticCurveTo(-70, -16, -72, 20), c.closePath()));
    line(c, ['#f4d35e', '#fffaf0', '#4fb0a5'][n % 3], 12, [[-90, -26], [-14, -58], [84, -44]]);
  }
  if (kit === 'roman' || kit === 'nero') {
    const hair = kit === 'nero' ? '#c8622c' : ['#4a2f20', '#2b2028', '#a9682f', '#7a7278'][n % 4];
    fill(c, hair, () => (c.moveTo(-94, 24), c.bezierCurveTo(-124, -110, 50, -140, 90, -44), c.quadraticCurveTo(60, -74, 38, -56), c.quadraticCurveTo(16, -78, -8, -54), c.quadraticCurveTo(-34, -70, -52, -40), c.quadraticCurveTo(-66, -14, -68, 28), c.closePath()));
    if (kit === 'nero') {
      fill(c, hair, () => (c.moveTo(-66, 26), c.quadraticCurveTo(-40, 92, 26, 100), c.quadraticCurveTo(86, 92, 86, 38), c.quadraticCurveTo(60, 74, 28, 74), c.quadraticCurveTo(-20, 72, -66, 26)), 9);
      for (let i = 0; i < 7; i++) (c.save(), c.translate(-88 + i * 29, -44 - Math.sin((i / 6) * Math.PI) * 34), c.rotate(-0.9 + i * 0.3), fill(c, '#ffd23c', () => c.ellipse(0, 0, 10, 22, 0, 0, TAU), 7), c.restore());
    }
  }
  if (kit === 'guard') {
    fill(c, '#c8342f', () => (c.moveTo(-104, -30), c.bezierCurveTo(-130, -190, 60, -210, 96, -96), c.quadraticCurveTo(20, -140, -56, -86), c.closePath()));
    fill(c, '#c3cad6', () => (c.moveTo(-98, 44), c.bezierCurveTo(-116, -130, 74, -140, 94, -34), c.lineTo(-20, -44), c.lineTo(-44, 0), c.lineTo(-34, 74), c.lineTo(-70, 70), c.closePath()));
  }
  if (kit === 'builder') fill(c, n % 2 ? '#e9d9b4' : '#8d5136', () => (c.moveTo(-96, 20), c.bezierCurveTo(-116, -126, 74, -136, 92, -34), c.quadraticCurveTo(0, -56, -66, -28), c.lineTo(-70, 34), c.closePath()));
  if (kit === 'worker') {
    fill(c, n % 3 === 2 ? '#ffffff' : '#ffd02e', () => (c.moveTo(-90, -36), c.bezierCurveTo(-92, -146, 88, -146, 90, -42), c.lineTo(126, -30), c.quadraticCurveTo(20, -50, -94, -26), c.closePath()));
    line(c, n % 3 === 2 ? '#dfe4ea' : '#f0b400', 9, [[-6, -118], [2, -52]]);
  }
  if (kit === 'scholar') {
    if (n % 2) fill(c, '#e9ddbf', () => (c.moveTo(-98, -30), c.bezierCurveTo(-100, -140, 90, -140, 92, -34), c.lineTo(124, -24), c.lineTo(-122, -20), c.closePath()));
    else (fill(c, '#d9d4cc', () => (c.moveTo(-92, 30), c.bezierCurveTo(-124, -60, -70, -96, -30, -78), c.quadraticCurveTo(-60, -30, -60, 24), c.closePath())), line(c, '#d9d4cc', 12, [[8, 34], [28, 30], [50, 34]]));
    for (const x of [-7, 59]) (c.beginPath(), c.arc(x, -4, 32, 0, TAU), (c.lineWidth = 7), (c.strokeStyle = '#c99a3b'), c.stroke());
  }
  if (kit === 'soldier' || kit === 'captain') {
    const col = p.coat ?? LOOKS[kit].body;
    fill(c, col, () => (c.moveTo(-84, -38), c.lineTo(-66, -122), c.quadraticCurveTo(10, -140, 72, -116), c.lineTo(84, -42), c.closePath()));
    fill(c, LOOKS[kit].trim, () => (c.moveTo(-86, -50), c.lineTo(86, -56), c.lineTo(88, -34), c.lineTo(-88, -28), c.closePath()), 8);
    fill(c, '#17131d', () => (c.moveTo(20, -38), c.quadraticCurveTo(100, -48, 126, -16), c.quadraticCurveTo(70, -28, 20, -22), c.closePath()), 8);
    if (kit === 'captain' || n % 3 === 0) fill(c, kit === 'captain' ? '#5a3a20' : ['#8a5a2c', '#2b2028', '#c98a3c'][n % 3], () => (c.moveTo(28, 32), c.quadraticCurveTo(-12, 26, -18, 46), c.quadraticCurveTo(8, 44, 28, 42), c.quadraticCurveTo(50, 44, 74, 46), c.quadraticCurveTo(68, 26, 28, 32)), 6);
  }
  if (kit === 'napoleon') {
    // The famous hat, worn sideways. The marshal is grey and wears his the other way round.
    fill(c, n ? '#c9c6c2' : '#3a281e', () => (c.moveTo(-92, 26), c.bezierCurveTo(-112, -50, -40, -96, 60, -70), c.quadraticCurveTo(26, -48, 14, -34), c.quadraticCurveTo(-20, -60, -50, -34), c.quadraticCurveTo(-66, -6, -66, 28), c.closePath()));
    fill(c, '#1d1a26', () => (c.moveTo(-134, -46), c.quadraticCurveTo(-96, -92, -62, -124), c.quadraticCurveTo(0, -176, 66, -124), c.quadraticCurveTo(100, -92, 138, -50), c.quadraticCurveTo(0, -82, -134, -46), c.closePath()));
    if (n) line(c, '#e8b93a', 8, [[-112, -62], [0, -92], [114, -64]]);
    fill(c, '#d8443c', () => c.arc(52, -106, 17, 0, TAU), 7);
    fill(c, '#fff', () => c.arc(52, -106, 8, 0, TAU), 0);
  }
  if (kit === 'digger' && p.bare) fill(c, n ? '#8a5a34' : '#b5713a', () => (c.moveTo(-88, 0), c.bezierCurveTo(-104, -120, 76, -132, 82, -34), c.lineTo(48, -60), c.lineTo(20, -36), c.lineTo(-14, -62), c.lineTo(-44, -30), c.lineTo(-60, 6), c.closePath()));
  else if (kit === 'digger') {
    fill(c, '#b89860', () => (c.moveTo(-70, -46), c.bezierCurveTo(-74, -146, 66, -146, 72, -50), c.lineTo(142, -36), c.quadraticCurveTo(10, -78, -96, -44), c.quadraticCurveTo(-132, -84, -118, -128), c.quadraticCurveTo(-100, -76, -70, -58), c.closePath()));
    line(c, '#6d4f2c', 13, [[-66, -58], [0, -74], [70, -60]]);
  }
  const cap = (col: string) => fill(c, col, () => (c.moveTo(-94, 24), c.bezierCurveTo(-124, -112, 54, -138, 90, -40), c.quadraticCurveTo(56, -72, 34, -54), c.quadraticCurveTo(4, -76, -24, -50), c.quadraticCurveTo(-58, -46, -66, 28), c.closePath()));
  const beard = (col: string, long: number) => fill(c, col, () => (c.moveTo(-68, 22), c.quadraticCurveTo(-52, 70 + long * 0.4, 22, 92 + long), c.quadraticCurveTo(84, 78 + long * 0.5, 90, 28), c.quadraticCurveTo(66, 40, 58, 32), c.quadraticCurveTo(28, 20, -2, 34), c.quadraticCurveTo(-40, 44, -68, 22)), 9);
  if (kit === 'queen') {
    fill(c, '#17131d', () => (c.moveTo(-98, 66), c.bezierCurveTo(-124, -116, 74, -140, 94, -30), c.quadraticCurveTo(0, -46, -52, -36), c.lineTo(-60, 70), c.closePath()));
    line(c, '#f0c33c', 14, [[-94, -40], [-10, -64], [88, -46]]);
    fill(c, '#f0c33c', () => (c.moveTo(50, -56), c.quadraticCurveTo(40, -104, 66, -110), c.quadraticCurveTo(84, -92, 70, -54), c.closePath()), 7);
  }
  if (kit === 'king') {
    beard('#7a4a34', 40);
    for (let i = 0; i < 4; i++) (c.beginPath(), c.arc(-26 + i * 28, 82 + (i % 2) * 16, 9, 0, Math.PI * 1.5), (c.lineWidth = 5), (c.strokeStyle = '#4f2c20'), c.stroke());
    fill(c, '#7a4a34', () => (c.moveTo(-94, 30), c.quadraticCurveTo(-116, -50, -70, -60), c.lineTo(-62, 26), c.closePath()));
    fill(c, '#f0c33c', () => (c.moveTo(-90, -44), c.lineTo(-96, -150), c.lineTo(-58, -124), c.lineTo(-30, -164), c.lineTo(0, -130), c.lineTo(32, -164), c.lineTo(58, -124), c.lineTo(94, -148), c.lineTo(88, -44), c.closePath()));
    for (const [x, col] of [[-48, '#e0483c'], [2, '#38b6c9'], [50, '#e0483c']] as const) fill(c, col, () => c.arc(x, -82, 11, 0, TAU), 6);
  }
  if (kit === 'thinker') {
    const col = ['#8a5a34', '#eceae4', '#4a3a30', '#b5a48c'][n % 4];
    beard(col, n % 2 ? 30 : 8);
    if (n === 0) cap(col);
    else fill(c, col, () => (c.moveTo(-92, 30), c.bezierCurveTo(-124, -50, -76, -84, -44, -62), c.quadraticCurveTo(-64, -20, -62, 26), c.closePath()));
  }
  if (kit === 'caesar') {
    cap('#5a3a28');
    for (let i = 0; i < 7; i++) (c.save(), c.translate(-88 + i * 29, -44 - Math.sin((i / 6) * Math.PI) * 34), c.rotate(-0.9 + i * 0.3), fill(c, '#58a84c', () => c.ellipse(0, 0, 11, 23, 0, 0, TAU), 7), c.restore());
  }
  if (kit === 'lady') {
    fill(c, n % 2 ? '#b5713a' : '#5a3a28', () => (c.moveTo(-70, 20), c.quadraticCurveTo(-84, -80, 0, -84), c.quadraticCurveTo(80, -84, 86, -20), c.quadraticCurveTo(40, -60, 0, -56), c.quadraticCurveTo(-50, -40, -70, 20)));
    fill(c, '#fffaf0', () => (c.moveTo(-86, 46), c.bezierCurveTo(-134, -110, 40, -150, 82, -66), c.quadraticCurveTo(-20, -84, -58, -20), c.lineTo(-62, 40), c.closePath()));
  }
  if (kit === 'dandy') {
    fill(c, '#f1eee8', () => (c.moveTo(-92, 26), c.bezierCurveTo(-126, -130, 74, -156, 92, -40), c.quadraticCurveTo(30, -70, -48, -40), c.lineTo(-60, 30), c.closePath()));
    for (const y of [-14, 14]) fill(c, '#f1eee8', () => c.ellipse(-74, y, 24, 14, 0, 0, TAU), 8);
  }
  if (kit === 'cavalier') {
    const col = n ? '#8a5a34' : '#c98a3c';
    fill(c, col, () => (c.moveTo(6, 78), c.lineTo(28, 118), c.lineTo(50, 78), c.closePath()), 7);
    for (const s of [-1, 1]) fill(c, col, () => (c.moveTo(28, 30), c.quadraticCurveTo(28 + s * 22, 22, 28 + s * 44, 12), c.quadraticCurveTo(28 + s * 30, 42, 28, 38), c.closePath()), 6);
    if (n === 2) return fill(c, '#f0c33c', () => (c.moveTo(-86, -44), c.lineTo(-92, -140), c.lineTo(-50, -100), c.lineTo(0, -156), c.lineTo(50, -100), c.lineTo(92, -140), c.lineTo(86, -44), c.closePath()));
    fill(c, '#2b2433', () => (c.moveTo(-70, -46), c.bezierCurveTo(-70, -140, 66, -140, 70, -50), c.lineTo(150, -46), c.quadraticCurveTo(0, -84, -146, -34), c.closePath()));
    fill(c, n ? '#e0483c' : '#ffd23c', () => (c.moveTo(-50, -84), c.bezierCurveTo(-120, -190, -190, -140, -170, -84), c.quadraticCurveTo(-130, -120, -64, -66), c.closePath()), 9);
  }
  if (kit === 'thief') {
    cap('#2b2028');
    if (!n) for (const s of [-1, 1]) fill(c, '#2b2028', () => (c.moveTo(28, 26), c.bezierCurveTo(28 + s * 26, 16, 28 + s * 46, 34, 28 + s * 66, 8), c.quadraticCurveTo(28 + s * 56, 54, 28, 42), c.closePath()), 6);
  }
  if (kit === 'david') {
    for (let i = 0; i < 9; i++) fill(c, '#dcd8cf', () => c.arc(-86 + i * 21, -34 - Math.sin((i / 8) * Math.PI) * 56, 25, 0, TAU), 9);
    fill(c, '#f3f1ec', () => (c.moveTo(30, 6), c.quadraticCurveTo(92, 30, 66, 44), c.quadraticCurveTo(40, 54, 14, 40), c.closePath()), 9);
  }
  if (kit === 'skipper') {
    beard('#c8703a', 14);
    if (p.bare) cap('#c8703a');
    else {
      fill(c, '#c8703a', () => (c.moveTo(-94, 30), c.quadraticCurveTo(-112, -40, -72, -50), c.lineTo(-62, 26), c.closePath()));
      skipperCap(c);
    }
  }
  if (kit === 'sailor') {
    fill(c, ['#e2b13c', '#5a3a28', '#b5713a', '#2b2028'][n % 4], () => (c.moveTo(-92, 26), c.bezierCurveTo(-112, -50, -60, -84, 20, -70), c.lineTo(80, -40), c.quadraticCurveTo(0, -56, -58, -30), c.lineTo(-64, 26), c.closePath()));
    const w = Math.sin((p.t ?? 0) * 6) * 9;
    line(c, '#1d2b52', 12, [[-84, -66], [-112, -34 + w], [-126, 6 - w]]);
    fill(c, '#fffaf0', () => c.ellipse(-2, -106, 98, 36, -0.05, 0, TAU));
    fill(c, '#1d2b52', () => (c.moveTo(-86, -92), c.quadraticCurveTo(0, -112, 84, -96), c.lineTo(82, -56), c.quadraticCurveTo(0, -74, -84, -50), c.closePath()), 9);
  }
  if (kit === 'pilot') {
    fill(c, '#8a5a34', () => (c.moveTo(-92, 62), c.bezierCurveTo(-130, -122, 66, -146, 92, -36), c.quadraticCurveTo(20, -62, -46, -42), c.quadraticCurveTo(-62, -10, -56, 66), c.closePath()));
    for (const x of [-10, 54]) (fill(c, '#d9a532', () => c.ellipse(x, -74, 33, 25, 0, 0, TAU), 9), fill(c, '#8fdcf2', () => c.ellipse(x, -74, 22, 15, 0, 0, TAU), 5));
  }
  if (kit === 'persian') {
    beard(['#8a5230', '#5a3a28', '#b9b2bd', '#8a5230'][n % 4], n % 2 ? 4 : 18);
    if (n % 3 === 2) fill(c, '#8a5a34', () => (c.moveTo(-88, -34), c.bezierCurveTo(-84, -150, 72, -150, 86, -38), c.quadraticCurveTo(0, -66, -88, -34)));
    else {
      const cloth = n ? ['#f0dcb4', '#fff4dc', '#ffd9a0'][n % 3] : '#fffaf0';
      fill(c, n ? '#c8603a' : '#2f8cff', () => c.ellipse(4, -104, 50, 34, 0, 0, TAU));
      fill(c, cloth, () => (c.moveTo(-98, -36), c.bezierCurveTo(-132, -112, -20, -138, 30, -122), c.bezierCurveTo(112, -116, 118, -62, 90, -40), c.quadraticCurveTo(0, -72, -98, -36)));
      for (const [a, b, d, e] of [[-84, -58, 24, -114], [-40, -62, 80, -98], [16, -62, 98, -72]]) (c.beginPath(), c.moveTo(a, b), c.quadraticCurveTo((a + d) / 2, (b + e) / 2 - 22, d, e), (c.lineWidth = 6), (c.strokeStyle = '#c9b48c'), c.stroke());
    }
  }
  if (kit === 'gent') {
    // 0 a top hat, 1 a bowler, 2 young and without a hat, 3 a flat cap.
    const style = p.bare ? 2 : n % 4;
    const hair = ['#4a3226', '#8d8790', '#7a4a2a', '#b5713a'][n % 4];
    if (style === 2) fill(c, hair, () => (c.moveTo(-94, 26), c.bezierCurveTo(-126, -112, 40, -150, 94, -52), c.quadraticCurveTo(40, -44, -8, -66), c.quadraticCurveTo(-50, -40, -66, 28), c.closePath()));
    else fill(c, hair, () => (c.moveTo(-92, 30), c.quadraticCurveTo(-112, -40, -72, -52), c.lineTo(-62, 28), c.closePath()));
    const felt = p.coat && style === 0 ? '#1d1a26' : ['#1d1a26', '#5a3a28', '', '#6b6f5a'][style];
    if (style === 0) {
      fill(c, felt, () => (c.moveTo(-72, -46), c.lineTo(-82, -188), c.quadraticCurveTo(0, -206, 82, -188), c.lineTo(72, -50), c.closePath()));
      fill(c, p.scarf ? '#ffd60a' : '#d8443c', () => (c.moveTo(-74, -60), c.lineTo(-76, -92), c.quadraticCurveTo(0, -108, 76, -92), c.lineTo(74, -62), c.quadraticCurveTo(0, -80, -74, -60)), 8);
      fill(c, felt, () => (c.moveTo(-124, -56), c.quadraticCurveTo(0, -84, 124, -56), c.quadraticCurveTo(0, -36, -124, -56)));
    }
    if (style === 1) (fill(c, felt, () => (c.moveTo(-82, -46), c.bezierCurveTo(-92, -160, 92, -160, 82, -48), c.closePath())), line(c, felt, 9, [[-108, -44], [0, -58], [112, -44]]));
    if (style === 3) (fill(c, felt, () => (c.moveTo(-96, -40), c.bezierCurveTo(-112, -132, 60, -142, 92, -56), c.quadraticCurveTo(0, -78, -96, -40))), fill(c, felt, () => (c.moveTo(10, -62), c.quadraticCurveTo(92, -74, 124, -38), c.quadraticCurveTo(60, -46, 8, -44), c.closePath()), 9));
    if (style < 2) fill(c, hair, () => (c.moveTo(28, 28), c.bezierCurveTo(4, 14, -24, 26, -40, 4), c.quadraticCurveTo(-32, 48, 28, 42), c.quadraticCurveTo(86, 48, 96, 4), c.bezierCurveTo(82, 26, 52, 14, 28, 28)), 6);
  }
  if (kit === 'granny') {
    fill(c, '#e9e6ee', () => c.arc(-34, -98, 36, 0, TAU));
    fill(c, '#f6f4f8', () => (c.moveTo(-90, 40), c.bezierCurveTo(-134, -116, 44, -152, 92, -34), c.quadraticCurveTo(44, -66, 4, -58), c.quadraticCurveTo(-52, -44, -64, 38), c.closePath()));
  }
  if (kit === 'you') fill(c, '#5a3726', () => (c.moveTo(-94, 26), c.bezierCurveTo(-130, -108, 30, -156, 96, -50), c.lineTo(62, -58), c.lineTo(38, -36), c.lineTo(4, -62), c.lineTo(-22, -36), c.quadraticCurveTo(-54, -34, -66, 28), c.closePath()));
  if (kit === 'mailman') {
    fill(c, '#a8622f', () => (c.moveTo(-92, 30), c.quadraticCurveTo(-112, -40, -72, -52), c.lineTo(-62, 28), c.closePath()));
    fill(c, '#2f5fa8', () => (c.moveTo(-98, -44), c.bezierCurveTo(-112, -146, 78, -150, 92, -54), c.quadraticCurveTo(0, -80, -98, -44)));
    fill(c, '#1b2f58', () => (c.moveTo(6, -66), c.quadraticCurveTo(98, -78, 136, -34), c.quadraticCurveTo(60, -46, 4, -46), c.closePath()), 9);
    fill(c, '#fffaf0', () => c.roundRect(14, -112, 46, 32, 5), 7);
    fill(c, '#a8622f', () => (c.moveTo(28, 30), c.bezierCurveTo(4, 18, -20, 26, -30, 10), c.quadraticCurveTo(-22, 48, 28, 42), c.quadraticCurveTo(80, 48, 88, 10), c.bezierCurveTo(76, 26, 52, 18, 28, 30)), 6);
  }
  if (kit === 'friend') {
    fill(c, '#f1d27a', () => (c.moveTo(-70, -46), c.bezierCurveTo(-70, -138, 66, -138, 70, -50), c.lineTo(150, -34), c.quadraticCurveTo(0, -78, -146, -26), c.closePath()));
    line(c, '#d8443c', 13, [[-68, -56], [0, -72], [68, -60]]);
    fill(c, '#2b1a14', () => (c.moveTo(28, 30), c.bezierCurveTo(0, 20, -30, 30, -44, 8), c.quadraticCurveTo(-34, 52, 28, 44), c.quadraticCurveTo(90, 52, 100, 8), c.bezierCurveTo(86, 30, 56, 20, 28, 30)), 6);
  }
}

/** Its own drawing, because a monkey steals it. */
export const skipperCap = (c: Ctx2) => {
  fill(c, '#fffaf0', () => (c.moveTo(-84, -62), c.quadraticCurveTo(-122, -116, -66, -128), c.quadraticCurveTo(10, -152, 84, -124), c.quadraticCurveTo(116, -108, 82, -66), c.closePath()));
  fill(c, '#1d2b52', () => (c.moveTo(-86, -80), c.quadraticCurveTo(0, -100, 86, -82), c.lineTo(86, -46), c.quadraticCurveTo(0, -62, -86, -42), c.closePath()), 9);
  fill(c, '#17131d', () => (c.moveTo(-6, -52), c.quadraticCurveTo(70, -58, 124, -26), c.quadraticCurveTo(70, -34, -2, -36), c.closePath()), 8);
  fill(c, '#f0c33c', () => c.arc(28, -76, 15, 0, TAU), 7);
};

const blend = (a: string, b: string, u: number) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - u) + parseInt(b.slice(i, i + 2), 16) * u)).join(' ')})`;

export function person(c: Ctx2, p: Pose2) {
  const k = p.coat ? { ...LOOKS[p.kit], body: p.coat, arm: p.coat } : LOOKS[p.kit];
  const skin = p.rage ? blend(k.skin[(p.n ?? 0) % k.skin.length], '#9a4fd0', p.rage) : k.skin[(p.n ?? 0) % k.skin.length];
  const lean = p.lean ?? 0;
  const sink = p.sink ?? 0;
  const mid = (p.feet[0][0] + p.feet[1][0]) / 2;
  const hip: P = [mid * 0.3, -128 + sink];
  const turn = ([x, y]: P): P => [hip[0] + x * Math.cos(lean) - y * Math.sin(lean), hip[1] + x * Math.sin(lean) + y * Math.cos(lean)];
  const shoulder = turn([4, -112]);
  const leg = (i: 0 | 1) => {
    const a: P = [hip[0] + (i ? 14 : -14), hip[1] - 4];
    const f: P = [p.feet[i][0], p.feet[i][1] - 10];
    const knee = joint(a, f, 68, -1);
    line(c, k.leg ?? skin, 27, [a, knee, f]);
    fill(c, k.shoe ?? skin, () => c.ellipse(f[0] + 13, f[1] + 2, 27, 14, 0, 0, TAU), 11);
  };
  const raised = (i: 0 | 1) => !!p.wide && p.hands[i][1] < -58 && !(i && p.hold);
  const arm = (i: 0 | 1) => {
    const s: P = [shoulder[0] + (i ? -6 : 14), shoulder[1] + 10];
    const [hx, hy] = p.hands[i];
    const h: P = [shoulder[0] + (raised(i) ? (i ? Math.max(hx, 124) : Math.min(hx, -112)) : hx), shoulder[1] + hy];
    const e = joint(s, h, 62, h[0] >= s[0] ? 1 : -1);
    line(c, k.arm ?? skin, 23, [s, e, h]);
    if (i && p.hold) (c.save(), c.translate(h[0], h[1]), p.hold(c), c.restore());
    fill(c, skin, () => c.arc(h[0], h[1], 17, 0, TAU), 10);
  };
  leg(0);
  arm(0);
  leg(1);
  c.save();
  c.translate(hip[0], hip[1]);
  c.rotate(lean);
  const bare = !k.arm;
  const torso = () => (c.moveTo(-44, 14), c.quadraticCurveTo(-54, -70, -34, -122), c.quadraticCurveTo(4, -142, 42, -120), c.quadraticCurveTo(56, -60, 46, 14), c.closePath());
  fill(c, bare ? skin : k.body, torso);
  c.save();
  c.beginPath();
  torso();
  c.clip();
  fill(c, 'rgb(40 10 40 / 0.2)', () => c.rect(p.flip ? -70 : 20, -150, 46, 200), 0);
  c.restore();
  if (bare) {
    fill(c, k.body, () => (c.moveTo(-50, -26), c.lineTo(52, -30), c.lineTo(66, 58), c.quadraticCurveTo(8, 76, -58, 56), c.closePath()));
    fill(c, k.trim, () => c.rect(-52, -34, 106, 17), 8);
    c.beginPath();
    for (const x of [-22, 6, 32]) (c.moveTo(x, -10), c.lineTo(x * 1.25, 52));
    c.lineWidth = 5;
    c.strokeStyle = 'rgb(60 40 30 / 0.4)';
    c.stroke();
    if (p.kit === 'boss') fill(c, '#e8b93a', () => c.ellipse(4, -116, 46, 20, 0, 0, TAU), 9);
  } else {
    if (p.kit === 'scholar') fill(c, k.trim, () => (c.moveTo(6, -128), c.lineTo(40, -122), c.lineTo(28, -62), c.closePath()), 7);
    if (p.kit === 'roman' || p.kit === 'nero') (fill(c, k.body, () => (c.moveTo(-46, -20), c.lineTo(50, -24), c.lineTo(58, 82), c.quadraticCurveTo(6, 98, -54, 80), c.closePath())), line(c, k.trim, 17, [[-28, -118], [38, -12], [44, 70]]));
    if (p.kit === 'guard') (fill(c, k.trim, () => (c.moveTo(-50, -10), c.lineTo(50, -12), c.lineTo(56, 52), c.lineTo(-54, 52), c.closePath())), line(c, '#8c94a3', 5, [[-34, -84], [42, -86]]), line(c, '#8c94a3', 5, [[-38, -52], [44, -54]]));
    if (p.kit === 'builder') (fill(c, '#6d4526', () => c.rect(-50, -30, 100, 17), 7), fill(c, k.body, () => (c.moveTo(-50, -14), c.lineTo(50, -16), c.lineTo(56, 40), c.lineTo(-54, 40), c.closePath())));
    if (['queen', 'king', 'thinker', 'caesar', 'lady', 'granny'].includes(p.kit)) {
      const [f0, f1] = [p.feet[0][0], p.feet[1][0]].sort((a, b) => a - b);
      fill(c, k.body, () => (c.moveTo(-46, -40), c.lineTo(50, -44), c.lineTo(Math.max(58, f1 * 0.7 + 26), 92 - sink), c.quadraticCurveTo(6, 108 - sink, Math.min(-54, f0 * 0.7 - 22), 92 - sink), c.closePath()));
      if (p.kit === 'lady') fill(c, k.trim, () => (c.moveTo(-14, -40), c.lineTo(44, -42), c.lineTo(48, 74 - sink), c.lineTo(-12, 78 - sink), c.closePath()), 7);
      else if (p.kit === 'granny') (fill(c, k.trim, () => c.ellipse(6, -118, 48, 20, 0, 0, TAU), 8), [-84, -54].forEach((y) => fill(c, '#fff6ff', () => c.arc(22, y, 6, 0, TAU), 0)));
      else if (p.kit === 'king' || p.kit === 'queen') (fill(c, k.trim, () => c.rect(-48, -46, 98, 18), 7), fill(c, k.trim, () => c.ellipse(4, -118, 46, 19, 0, 0, TAU), 8));
      else line(c, k.trim, 17, [[-28, -118], [38, -12], [44, 70 - sink]]);
    }
    if (p.kit === 'dandy') (fill(c, k.trim, () => (c.moveTo(4, -130), c.lineTo(42, -120), c.lineTo(38, 10), c.lineTo(12, 10), c.closePath()), 7), fill(c, '#fff', () => (c.moveTo(12, -128), c.lineTo(44, -124), c.lineTo(38, -86), c.lineTo(16, -92), c.closePath()), 6));
    if (p.kit === 'cavalier') (line(c, '#d8443c', 17, [[-32, -112], [44, -16]]), fill(c, '#fffaf0', () => c.ellipse(4, -122, 50, 18, 0, 0, TAU), 8));
    if (p.kit === 'thief') (fill(c, k.body, () => (c.moveTo(-50, -20), c.lineTo(50, -22), c.lineTo(56, 50), c.lineTo(-56, 50), c.closePath())), line(c, k.trim, 6, [[24, -112], [26, 40]]));
    if (p.kit === 'david') fill(c, '#6faa55', () => (c.moveTo(-10, -14), c.quadraticCurveTo(28, -8, 40, 8), c.quadraticCurveTo(10, 44, -8, 26), c.closePath()), 7);
    if (p.kit === 'skipper') {
      line(c, '#d9d2c0', 5, [[22, -126], [22, 10]]);
      for (const y of [-96, -66, -36]) for (const x of [6, 36]) fill(c, '#f0c33c', () => c.arc(x, y, 5.5, 0, TAU), 0);
      for (const x of [-34, 42]) fill(c, '#1d2b52', () => c.ellipse(x, -116, 21, 10, 0, 0, TAU), 7);
    }
    if (p.kit === 'sailor') (fill(c, k.trim, () => (c.moveTo(-36, -124), c.lineTo(44, -122), c.lineTo(28, -66), c.lineTo(8, -88), c.lineTo(-24, -74), c.closePath()), 7), line(c, '#d8443c', 9, [[18, -84], [22, -44]]));
    if (p.kit === 'pilot') (line(c, '#5a3a20', 7, [[22, -110], [24, 8]]), fill(c, k.trim, () => c.ellipse(4, -120, 50, 21, 0, 0, TAU), 8));
    if (p.kit === 'persian') (fill(c, k.trim, () => (c.moveTo(-4, -130), c.lineTo(40, -120), c.lineTo(20, -40), c.closePath()), 7), fill(c, '#e2b13c', () => c.rect(-50, -40, 100, 24), 8));
    if (p.kit === 'worker') for (const y of [-92, -44]) line(c, k.trim, 9, [[-40, y], [44, y - 2]]);
    if (p.kit === 'napoleon') {
      fill(c, k.trim, () => (c.moveTo(-6, -132), c.lineTo(42, -120), c.lineTo(46, 10), c.lineTo(6, 10), c.quadraticCurveTo(-10, -60, -6, -132)), 8);
      for (const x of [-34, 42]) fill(c, '#f0c33c', () => c.ellipse(x, -116, 21, 11, 0, 0, TAU), 7);
      for (const y of [-92, -62, -32]) fill(c, '#f0c33c', () => c.arc(24, y, 5, 0, TAU), 0);
    }
    if (p.kit === 'digger') (fill(c, k.trim, () => c.rect(-50, -28, 100, 17), 7), line(c, k.trim, 9, [[-32, -114], [40, -24]]), fill(c, '#c8a56a', () => c.roundRect(4, -92, 34, 28, 5), 7));
    if (p.kit === 'gent') (fill(c, k.trim, () => (c.moveTo(0, -130), c.lineTo(42, -120), c.lineTo(34, -46), c.lineTo(22, -40), c.closePath()), 7), fill(c, '#d8443c', () => (c.moveTo(14, -122), c.lineTo(36, -118), c.lineTo(28, -76), c.closePath()), 6), [-24, 2].forEach((y) => fill(c, '#f0c33c', () => c.arc(24, y, 5.5, 0, TAU), 0)));
    if (p.kit === 'you') (line(c, k.trim, 6, [[0, -116], [2, -78]]), line(c, k.trim, 6, [[30, -114], [30, -82]]), fill(c, p.coat ? 'rgb(0 0 0 / 0.16)' : '#cf5228', () => (c.moveTo(-26, 0), c.lineTo(34, -2), c.lineTo(42, 40), c.lineTo(-34, 42), c.closePath()), 7));
    if (p.kit === 'mailman') (line(c, '#8a5a34', 11, [[-34, -116], [40, 20]]), fill(c, '#a8713e', () => c.roundRect(-74, 4, 78, 62, 10), 9), fill(c, '#fffaf0', () => c.roundRect(-60, -14, 34, 26, 3), 6));
    if (p.kit === 'friend') fill(c, k.trim, () => (c.moveTo(8, -130), c.lineTo(42, -120), c.lineTo(38, 10), c.lineTo(20, 10), c.closePath()), 7);
    if (p.kit === 'soldier' || p.kit === 'captain') {
      line(c, '#f4efe2', 9, [[-30, -112], [40, -20]]);
      fill(c, '#2a2028', () => c.rect(-50, -26, 98, 16), 7);
      for (const y of [-92, -66, -44]) fill(c, '#f0c33c', () => c.arc(34, y, 5.5, 0, TAU), 0);
      if (p.kit === 'captain') for (const x of [-34, 40]) fill(c, '#f0c33c', () => c.ellipse(x, -118, 20, 10, 0, 0, TAU), 7);
    }
  }
  c.restore();
  if (raised(1)) arm(1);
  c.save();
  const neck = turn([12, -128]);
  c.translate(neck[0] + 6, neck[1] - 66);
  c.rotate(lean * 0.35 + (p.nod ?? 0));
  hat(c, p, false);
  fill(c, skin, () => c.ellipse(0, 0, 92, 88, 0, 0, TAU));
  // Round like a ball: light in the middle, warm shade towards the side away from the sun.
  const sun = p.flip ? 1 : -1;
  const ball = c.createRadialGradient(sun * 30, -26, 44, sun * 18, -14, 118);
  ball.addColorStop(0, 'rgb(120 52 34 / 0)');
  ball.addColorStop(1, 'rgb(120 52 34 / 0.34)');
  c.beginPath();
  c.ellipse(0, 0, 87, 83, 0, 0, TAU);
  c.fillStyle = ball;
  c.fill();
  fill(c, 'rgb(240 80 90 / 0.28)', () => (c.ellipse(-18, 34, 15, 9, 0, 0, TAU), c.moveTo(88, 32), c.ellipse(73, 32, 13, 9, 0, 0, TAU)), 0);
  hat(c, p, true);
  face(c, p);
  c.restore();
  // The hero always wears the yellow scarf of the channel.
  if (p.scarf || p.kit === 'pourer' || p.kit === 'friend') {
    const [x, y] = turn([8, -122]);
    line(c, '#ffd60a', 20, [[x - 40, y - 2], [x + 2, y + 10], [x + 42, y - 4]]);
    const w = Math.sin((p.t ?? 0) * 5) * 10;
    line(c, '#ffd60a', 17, [[x - 34, y + 4], [x - 62, y + 34 + w], [x - 88, y + 40 - w]]);
  }
  if (!raised(1)) arm(1);
  if ((p.rage ?? 0) > 0.5)
    for (let i = 0; i < 6; i++) {
      const q = ((p.t ?? 0) * 1.5 + i / 3) % 1;
      c.globalAlpha = 1 - q * q;
      fill(c, '#ffffff', () => c.arc(neck[0] + (i % 2 ? 1 : -1) * (106 + q * 78), neck[1] - 80 - q * 58, 13 + q * 22, 0, TAU), 7);
      c.globalAlpha = 1;
    }
  if (p.mood === 'strain' || p.mood === 'shock')
    for (let i = 0; i < 3; i++) {
      const q = ((p.t ?? 0) * 1.6 + i / 3 + (p.n ?? 0) * 0.23) % 1;
      c.globalAlpha = 1 - q;
      fill(c, '#7fd0ff', () => c.ellipse(neck[0] - 70 - q * 46, neck[1] - 110 - 40 * Math.sin(q * 3) + i * 26, 8, 12, 0.6, 0, TAU), 5);
      c.globalAlpha = 1;
    }
}
