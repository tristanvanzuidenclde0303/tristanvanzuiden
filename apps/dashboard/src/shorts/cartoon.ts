import { SF_HEIGHT, SF_WIDTH, type SfAction, type SfExpression, type SfFigure, type SfProp, type SfRole, type SfScene, type SfSetting, type StyleBible } from '@sbos/types';

/**
 * The ChronoMischief look, drawn from scratch with shapes: dark stage, one yellow spotlight, round-headed figures
 * with big eyes and a yellow scarf. No photos, no downloads, no real faces.
 */
type Ctx = CanvasRenderingContext2D;

// The Style Bible sets these at the start of every picture.
let YELLOW = '#ffd60a';
let INK = '#0a0910';
let ACCENT = '#2f8cff';
let LINE = 9;
const FAR = '#201d33';
const MID = '#2d2947';
const NEAR = '#3d385e';
const SKIN = '#f3c9a2';
const GROUND = 1300;
const TAU = Math.PI * 2;

function shape(c: Ctx, fill: string, path: () => void, line = LINE) {
  c.beginPath();
  path();
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.lineJoin = 'round';
    c.stroke();
  }
}
const poly = (c: Ctx, pts: number[]) => {
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
};
const oval = (c: Ctx, x: number, y: number, rx: number, ry = rx, rot = 0) => c.ellipse(x, y, rx, ry, rot, 0, TAU);
const flat = (c: Ctx, fill: string, path: () => void) => shape(c, fill, path, 0);
/** The main colour, partly see-through. */
const glowOf = (alpha: number) => `${YELLOW}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;

function limb(c: Ctx, color: string, width: number, pts: number[]) {
  for (const [w, col] of [[width + LINE * 1.55, INK], [width, color]] as const) {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
    else c.lineTo(pts[2], pts[3]);
    c.lineWidth = w;
    c.strokeStyle = col;
    c.lineCap = 'round';
    c.stroke();
  }
}

// ---- stage ----
const windowGlow = (c: Ctx, x: number, y: number, w = 34, h = 56) => flat(c, glowOf(0.75), () => c.roundRect(x - w / 2, y - h, w, h, [w / 2, w / 2, 3, 3]));
const tower = (c: Ctx, x: number, w: number, h: number, col: string) =>
  flat(c, col, () => {
    c.rect(x - w / 2, GROUND - h, w, h);
    for (let i = 0; i < 4; i++) c.rect(x - w / 2 - 12 + (i * (w + 24)) / 4, GROUND - h - 44, (w + 24) / 7, 46);
  });
const house = (c: Ctx, x: number, w: number, h: number, col: string) => {
  flat(c, col, () => c.rect(x - w / 2, GROUND - h, w, h));
  flat(c, MID, () => poly(c, [x - w / 2 - 26, GROUND - h, x, GROUND - h - w * 0.62, x + w / 2 + 26, GROUND - h]));
  windowGlow(c, x, GROUND - h * 0.35, 46, 60);
};
const column = (c: Ctx, x: number, col = MID) => {
  flat(c, col, () => {
    c.rect(x - 38, 560, 76, GROUND - 560);
    c.rect(x - 60, 520, 120, 44);
    c.rect(x - 60, GROUND - 40, 120, 40);
  });
};
const tree = (c: Ctx, x: number, s: number, col: string) => {
  flat(c, INK, () => c.rect(x - 14 * s, GROUND - 190 * s, 28 * s, 190 * s));
  flat(c, col, () => {
    for (let i = 0; i < 3; i++) poly(c, [x - (150 - i * 34) * s, GROUND - (140 + i * 130) * s, x, GROUND - (380 + i * 130) * s, x + (150 - i * 34) * s, GROUND - (140 + i * 130) * s]);
  });
};
const flame = (c: Ctx, x: number, y: number, t: number, s = 1) => {
  const f = 1 + 0.12 * Math.sin(t * 19 + x);
  flat(c, '#ff9f1c', () => oval(c, x, y - 26 * s * f, 20 * s, 40 * s * f));
  flat(c, YELLOW, () => oval(c, x, y - 18 * s, 11 * s, 24 * s * f));
};

const SETTINGS: Record<SfSetting, (c: Ctx, t: number) => void> = {
  castle: (c) => {
    tower(c, 170, 230, 720, FAR);
    tower(c, 910, 230, 640, FAR);
    tower(c, 540, 560, 440, MID);
    windowGlow(c, 170, 820);
    windowGlow(c, 910, 880);
  },
  throne_room: (c) => {
    [110, 970].forEach((x) => column(c, x));
    flat(c, '#4b2450', () => poly(c, [300, 470, 780, 470, 730, GROUND, 350, GROUND]));
    flat(c, NEAR, () => c.roundRect(390, 620, 300, 690, [150, 150, 0, 0]));
    flat(c, YELLOW, () => [390, 540, 690].forEach((x) => oval(c, x, x === 540 ? 606 : 750, 22)));
  },
  village: (c) => {
    house(c, 150, 270, 330, FAR);
    house(c, 930, 290, 390, FAR);
    house(c, 560, 250, 240, FAR);
  },
  church: (c) => {
    flat(c, FAR, () => poly(c, [250, GROUND, 250, 700, 540, 420, 830, 700, 830, GROUND]));
    flat(c, YELLOW, () => {
      c.rect(530, 320, 20, 110);
      c.rect(500, 350, 80, 20);
    });
    flat(c, glowOf(0.6), () => oval(c, 540, 660, 66));
    windowGlow(c, 350, 1000, 60, 160);
    windowGlow(c, 730, 1000, 60, 160);
  },
  battlefield: (c, t) => {
    flat(c, FAR, () => oval(c, 250, GROUND + 40, 520, 300));
    flat(c, MID, () => oval(c, 880, GROUND + 60, 480, 250));
    [90, 230, 850, 1000].forEach((x, i) => {
      flat(c, NEAR, () => c.rect(x - 6, 740, 12, 480));
      flat(c, i % 2 ? '#b3372f' : YELLOW, () => poly(c, [x + 6, 746, x + 130 + 12 * Math.sin(t * 6 + i), 790, x + 6, 838]));
    });
  },
  market: (c) => {
    [210, 870].forEach((x) => {
      flat(c, FAR, () => c.rect(x - 170, 820, 340, 480));
      for (let i = 0; i < 6; i++) flat(c, i % 2 ? YELLOW : '#b3372f', () => c.roundRect(x - 190 + i * 64, 760, 64, 100, [0, 0, 32, 32]));
      flat(c, NEAR, () => c.rect(x - 190, 1110, 380, 40));
    });
  },
  courtroom: (c) => {
    [90, 990].forEach((x) => column(c, x, FAR));
    flat(c, '#4a3020', () => c.rect(250, 930, 580, 380));
    flat(c, '#5d3d28', () => c.rect(220, 890, 640, 54));
    flat(c, YELLOW, () => {
      c.rect(534, 640, 12, 190);
      c.rect(430, 650, 220, 12);
    });
    [430, 650].forEach((x) => flat(c, YELLOW, () => c.arc(x, 740, 52, 0, Math.PI)));
  },
  dungeon: (c, t) => {
    for (let y = 0; y < 9; y++) for (let x = 0; x < 5; x++) flat(c, (x + y) % 3 ? '#1a1829' : FAR, () => c.roundRect(x * 240 - (y % 2) * 120, 440 + y * 98, 226, 86, 8));
    flat(c, INK, () => c.roundRect(410, 560, 260, 230, [130, 130, 0, 0]));
    [470, 540, 610].forEach((x) => flat(c, NEAR, () => c.rect(x - 8, 560, 16, 230)));
    [130, 950].forEach((x) => {
      flat(c, '#6b4a2f', () => c.rect(x - 10, 760, 20, 110));
      flame(c, x, 760, t, 1.3);
    });
  },
  tavern: (c) => {
    flat(c, '#2b1d18', () => c.rect(0, 480, SF_WIDTH, GROUND - 480));
    [60, 540, 1020].forEach((x) => flat(c, '#46301f', () => c.rect(x - 28, 480, 56, GROUND - 480)));
    [220, 380, 700, 860].forEach((x) => flat(c, '#6b4a2f', () => oval(c, x, 800, 66)));
    flat(c, '#5d3d28', () => c.rect(120, 880, 840, 30));
    windowGlow(c, 300, 700, 90, 110);
    windowGlow(c, 780, 700, 90, 110);
  },
  street: (c) => {
    [100, 330, 760, 1000].forEach((x, i) => {
      const h = [640, 520, 580, 700][i];
      flat(c, i % 2 ? MID : FAR, () => c.rect(x - 120, GROUND - h, 236, h));
      flat(c, NEAR, () => poly(c, [x - 130, GROUND - h, x, GROUND - h - 130, x + 126, GROUND - h]));
      [0, 1].forEach((k) => windowGlow(c, x - 50 + k * 100, GROUND - h + 190));
    });
  },
  forest: (c) => {
    [60, 300, 800, 1020].forEach((x, i) => tree(c, x, 1.3 + (i % 2) * 0.35, i % 2 ? '#1d3a34' : '#173029'));
  },
  sea: (c, t) => {
    for (let r = 0; r < 4; r++)
      flat(c, ['#15304a', '#1a3d5c', '#1f4a70', '#255884'][r], () => {
        c.moveTo(0, SF_HEIGHT);
        for (let x = 0; x <= SF_WIDTH; x += 30) c.lineTo(x, 960 + r * 90 + 20 * Math.sin(x / 80 + t * (2 + r * 0.5) + r));
        c.lineTo(SF_WIDTH, SF_HEIGHT);
      });
  },
  desert: (c) => {
    flat(c, '#4a3a22', () => oval(c, 200, GROUND + 140, 620, 320));
    flat(c, '#5c492b', () => oval(c, 940, GROUND + 160, 560, 290));
  },
  rome: (c) => {
    [130, 400, 680, 950].forEach((x) => column(c, x, FAR));
    flat(c, MID, () => {
      c.rect(40, 470, 1000, 56);
      poly(c, [20, 470, 540, 280, 1060, 470]);
    });
  },
  egypt: (c) => {
    flat(c, '#3b2f1e', () => poly(c, [-80, GROUND, 330, 640, 740, GROUND]));
    flat(c, '#5c492b', () => poly(c, [330, 640, 740, GROUND, 430, GROUND]));
    flat(c, '#2c2418', () => poly(c, [560, GROUND, 860, 820, 1160, GROUND]));
  },
  laboratory: (c, t) => {
    [600, 780].forEach((y) => flat(c, '#46301f', () => c.rect(60, y, 960, 24)));
    [120, 210, 300, 420, 690, 780, 930].forEach((x, i) => flat(c, ['#b3372f', '#2f6db3', YELLOW, '#3d8f6a'][i % 4], () => c.roundRect(x - 28, 600 - 90 - (i % 3) * 16, 52, 90 + (i % 3) * 16, 4)));
    [160, 330, 760, 900].forEach((x, i) => flat(c, ['#3d8f6a', YELLOW, '#8f5cd6', '#2fa3b3'][i], () => oval(c, x, 742, 36, 38)));
    flame(c, 540, 780, t, 1);
  },
};

// ---- figures ----
interface Pose {
  x: number;
  y: number;
  rot: number;
  /** Arm angles: 0 hangs down, π points up. */
  left: number;
  right: number;
  step: number;
  stretch: number;
  mouth: number;
}

function poseOf(action: SfAction, t: number): Pose {
  const s = (hz: number, phase = 0) => Math.sin(TAU * hz * t + phase);
  const p: Pose = { x: 0, y: 0, rot: 0.015 * s(0.6), left: 0.35, right: 0.35, step: 0, stretch: 1 + 0.012 * s(1.1), mouth: 0 };
  switch (action) {
    case 'talk':
      return { ...p, right: 1.5 + 0.35 * s(1.4), left: 0.6 + 0.2 * s(0.9), mouth: 0.5 + 0.5 * s(3.2), rot: 0.03 * s(1.2) };
    case 'walk':
      return { ...p, x: -70 + Math.min(140, t * 60), y: -Math.abs(s(1.4)) * 14, step: s(1.4) * 46, left: 0.4 + 0.4 * s(1.4), right: 0.4 - 0.4 * s(1.4), rot: 0.04 * s(1.4) };
    case 'run':
      return { ...p, x: -90 + Math.min(180, t * 90), y: -Math.abs(s(2.6)) * 34, step: s(2.6) * 80, left: 1.1 + 0.7 * s(2.6), right: 1.1 - 0.7 * s(2.6), rot: 0.13 };
    case 'jump': {
      const h = Math.abs(s(0.9));
      return { ...p, y: -h * 120, left: 1.4 + h, right: 1.4 + h, stretch: 0.94 + h * 0.1 };
    }
    case 'point':
      return { ...p, right: 1.72 + 0.08 * s(3), rot: 0.05, mouth: 0.4 + 0.4 * s(2.4) };
    case 'wave':
      return { ...p, right: 2.6 + 0.4 * s(2.2) };
    case 'panic':
      return { ...p, x: 26 * s(1.7), y: -Math.abs(s(3.4)) * 22, left: 2.6 + 0.5 * s(3.4), right: 2.6 - 0.5 * s(3.4), step: 40 * s(3.4), rot: 0.06 * s(3.4), mouth: 0.8 };
    case 'dance':
      return { ...p, x: 34 * s(1), y: -Math.abs(s(2)) * 30, left: 1.7 + 0.9 * s(1), right: 1.7 - 0.9 * s(1), rot: 0.12 * s(1), step: 30 * s(1) };
    case 'fall':
      return { ...p, y: -170 + Math.min(150, t * t * 190), rot: 0.35 * s(0.8), left: 2.3 + 0.5 * s(3), right: 2.3 + 0.5 * s(3, 1.5), step: 60 * s(2.4), mouth: 1 };
    case 'think':
      return { ...p, right: 2.45, rot: 0.06 + 0.02 * s(0.7) };
    case 'fight':
      return { ...p, x: 20 * s(2), right: 1.7 + 0.9 * s(2), left: 1 + 0.3 * s(2, 1), rot: 0.08 * s(2), step: 26 };
    case 'laugh':
      return { ...p, y: -Math.abs(s(3)) * 14, rot: -0.09 + 0.03 * s(3), left: 0.9, right: 0.9, mouth: 0.6 + 0.4 * s(3), stretch: 1 + 0.03 * s(3) };
    default:
      return p;
  }
}

interface Look {
  body: string;
  trim: string;
  skin?: string;
}
const LOOKS: Record<SfRole, Look> = {
  narrator: { body: '#2f6db3', trim: '#1d4576' },
  king: { body: '#a32c3f', trim: '#f4f1e8' },
  queen: { body: '#7a3c9e', trim: '#f4f1e8' },
  pope: { body: '#f4f1e8', trim: '#c9a04a' },
  knight: { body: '#8d97ab', trim: '#5d667a' },
  monk: { body: '#7a5233', trim: '#4e331e' },
  peasant: { body: '#5f8044', trim: '#8a6a3c' },
  jester: { body: '#c43d6b', trim: '#2fa3b3' },
  scholar: { body: '#35506e', trim: '#22344a' },
  merchant: { body: '#b8682c', trim: '#7a3f14' },
  soldier: { body: '#a8452f', trim: '#6b7487' },
  doctor: { body: '#3a3644', trim: '#24212c' },
  judge: { body: '#4a3f63', trim: '#f4f1e8' },
  roman: { body: '#b3372f', trim: '#c9a04a' },
  viking: { body: '#4f6b75', trim: '#8a6a3c' },
  pirate: { body: '#7d2f36', trim: '#2a2730' },
  pharaoh: { body: '#e9dfc4', trim: '#2f6db3', skin: '#c98f5e' },
  pig: { body: '#8a6a3c', trim: '#5d4526', skin: '#f2a0ac' },
  chicken: { body: '#f6f0e2', trim: '#ddd2b8', skin: '#f6f0e2' },
  cow: { body: '#7c8a5a', trim: '#4e5a34', skin: '#f3ede2' },
  horse: { body: '#4f6b75', trim: '#33474e', skin: '#a8703f' },
  dog: { body: '#a8452f', trim: '#6d2a1c', skin: '#d9a566' },
  cat: { body: '#7a3c9e', trim: '#4d2566', skin: '#f0a04b' },
  rat: { body: '#5a5366', trim: '#3a3544', skin: '#a9a3b5' },
};
const ANIMALS = new Set<SfRole>(['pig', 'chicken', 'cow', 'horse', 'dog', 'cat', 'rat']);

/** Behind the head: hair, ears, veils. Head centre is (0,0), radius 130. */
function backOfHead(c: Ctx, role: SfRole, skin: string) {
  const ears = (x: number, y: number, rx: number, ry: number, rot: number, col = skin) => [-1, 1].forEach((k) => shape(c, col, () => oval(c, x * k, y, rx, ry, rot * k)));
  if (role === 'queen') shape(c, '#c9672c', () => c.roundRect(-150, -100, 300, 290, 110));
  if (role === 'judge') shape(c, '#eceaf2', () => [-1, 1].forEach((k) => [0, 1, 2].forEach((i) => (c.moveTo(k * 128 + 40, -10 + i * 62), oval(c, k * 128, -10 + i * 62, 40)))));
  if (role === 'pharaoh') shape(c, '#2f6db3', () => poly(c, [-130, -90, 130, -90, 190, 150, 110, 150, 90, 0, -90, 0, -110, 150, -190, 150]));
  if (role === 'pig') ears(88, -106, 34, 52, 0.5);
  if (role === 'cow') ears(146, -34, 54, 28, -0.3);
  if (role === 'horse') ears(62, -140, 24, 56, 0.15);
  if (role === 'dog') ears(126, 0, 38, 92, -0.25, '#8f6231');
  if (role === 'cat') [-1, 1].forEach((k) => shape(c, skin, () => poly(c, [k * 30, -110, k * 112, -190, k * 124, -50])));
  if (role === 'rat') ears(112, -104, 62, 62, 0);
  if (role === 'chicken') shape(c, '#d8392f', () => [-46, 0, 46].forEach((x) => (c.moveTo(x + 34, -134), oval(c, x, -134, 34, 44))));
}

/** On top of the face: hats, wigs, beards, beaks. */
function frontOfHead(c: Ctx, role: SfRole) {
  const crown = () => shape(c, YELLOW, () => poly(c, [-96, -84, -112, -196, -56, -144, 0, -218, 56, -144, 112, -196, 96, -84]));
  const helmet = (col: string) => shape(c, col, () => (c.arc(0, -34, 136, Math.PI, 0), c.closePath()));
  switch (role) {
    case 'narrator':
      shape(c, '#3a2a1c', () => (c.arc(0, -30, 134, Math.PI * 1.05, -0.05 * Math.PI), c.closePath()));
      [-1, 1].forEach((k) => shape(c, '#7fd8e8', () => oval(c, k * 46, -106, 38, 34)));
      break;
    case 'king':
      shape(c, '#6b4a2f', () => (c.moveTo(-104, 46), c.quadraticCurveTo(-90, 190, 0, 178), c.quadraticCurveTo(90, 190, 104, 46), c.quadraticCurveTo(0, 116, -104, 46)));
      crown();
      break;
    case 'queen':
      crown();
      break;
    case 'pope':
      shape(c, '#f4f1e8', () => (c.moveTo(-104, -76), c.quadraticCurveTo(-120, -190, 0, -262), c.quadraticCurveTo(120, -190, 104, -76), c.quadraticCurveTo(0, -112, -104, -76)));
      flat(c, YELLOW, () => (c.rect(-11, -226, 22, 120), c.rect(-44, -190, 88, 20)));
      break;
    case 'knight':
      helmet('#aeb7c9');
      shape(c, '#8d97ab', () => c.roundRect(-140, -58, 280, 34, 14));
      shape(c, '#d8392f', () => (c.moveTo(0, -168), c.quadraticCurveTo(50, -290, 150, -214), c.quadraticCurveTo(80, -220, 30, -160), c.closePath()));
      break;
    case 'monk':
      shape(c, '#5b3c22', () => (c.moveTo(-132, 0), c.quadraticCurveTo(-140, -110, -74, -108), c.quadraticCurveTo(0, -70, 74, -108), c.quadraticCurveTo(140, -110, 132, 0), c.quadraticCurveTo(100, -66, 0, -62), c.quadraticCurveTo(-100, -66, -132, 0)));
      break;
    case 'peasant':
      shape(c, '#d9b45a', () => oval(c, 0, -84, 188, 30));
      shape(c, '#d9b45a', () => c.roundRect(-84, -182, 168, 104, 48));
      break;
    case 'jester':
      [-1, 1].forEach((k) => {
        shape(c, k < 0 ? '#c43d6b' : '#2fa3b3', () => (c.moveTo(0, -76), c.lineTo(k * 128, -62), c.quadraticCurveTo(k * 190, -200, k * 216, -92), c.quadraticCurveTo(k * 160, -250, 0, -190), c.closePath()));
        shape(c, YELLOW, () => oval(c, k * 216, -82, 22));
      });
      break;
    case 'scholar':
      shape(c, '#22344a', () => poly(c, [-170, -128, 0, -190, 170, -128, 0, -72]));
      [-1, 1].forEach((k) => {
        c.beginPath();
        oval(c, k * 50, -8, 52);
        c.lineWidth = 11;
        c.strokeStyle = YELLOW;
        c.stroke();
      });
      break;
    case 'merchant':
      shape(c, '#7a3f14', () => oval(c, 12, -116, 152, 56, -0.12));
      shape(c, YELLOW, () => oval(c, 96, -136, 18));
      break;
    case 'soldier':
      helmet('#8d97ab');
      shape(c, '#6b7487', () => oval(c, 0, -44, 184, 26));
      break;
    case 'doctor':
      shape(c, '#24212c', () => (oval(c, 0, -100, 186, 28), c.moveTo(90, -110), c.rect(-90, -214, 180, 110)));
      shape(c, '#e8dcc0', () => (c.moveTo(-52, 14), c.quadraticCurveTo(20, 20, 16, 168), c.quadraticCurveTo(70, 90, 52, 14), c.closePath()));
      break;
    case 'judge':
      shape(c, '#eceaf2', () => (c.moveTo(-138, 20), c.quadraticCurveTo(-150, -170, 0, -166), c.quadraticCurveTo(150, -170, 138, 20), c.quadraticCurveTo(104, -76, 0, -78), c.quadraticCurveTo(-104, -76, -138, 20)));
      break;
    case 'roman':
      helmet('#c9a04a');
      shape(c, '#d8392f', () => (c.arc(0, -120, 116, Math.PI * 1.08, -0.08 * Math.PI), c.arc(0, -120, 62, -0.08 * Math.PI, Math.PI * 1.08, true), c.closePath()));
      break;
    case 'viking':
      shape(c, '#d98a3a', () => (c.moveTo(-122, 30), c.quadraticCurveTo(-96, 220, 0, 230), c.quadraticCurveTo(96, 220, 122, 30), c.quadraticCurveTo(0, 110, -122, 30)));
      shape(c, '#8d97ab', () => (c.moveTo(-136, -40), c.quadraticCurveTo(-110, -170, 0, -216), c.quadraticCurveTo(110, -170, 136, -40), c.closePath()));
      break;
    case 'pirate':
      shape(c, '#2a2730', () => (c.moveTo(-186, -70), c.quadraticCurveTo(0, -270, 186, -70), c.quadraticCurveTo(0, -120, -186, -70)));
      shape(c, '#2a2730', () => oval(c, 50, -8, 48, 44));
      break;
    case 'pharaoh':
      shape(c, YELLOW, () => c.roundRect(-132, -112, 264, 42, 14));
      shape(c, '#2f6db3', () => c.roundRect(-20, 118, 40, 86, 14));
      break;
    case 'pig':
      shape(c, '#e07f90', () => oval(c, 0, 40, 58, 42));
      flat(c, INK, () => (oval(c, -20, 40, 10, 14), c.moveTo(30, 40), oval(c, 20, 40, 10, 14)));
      break;
    case 'chicken':
      shape(c, '#ff9f1c', () => poly(c, [-44, 30, 44, 30, 0, 84]));
      shape(c, '#d8392f', () => oval(c, 0, 104, 20, 32));
      break;
    case 'cow':
      [-1, 1].forEach((k) => shape(c, '#e8dcc0', () => (c.moveTo(k * 56, -112), c.quadraticCurveTo(k * 130, -140, k * 112, -206), c.quadraticCurveTo(k * 70, -160, k * 24, -124), c.closePath())));
      break;
    case 'horse':
      shape(c, '#3a2a1c', () => (c.moveTo(-40, -120), c.quadraticCurveTo(10, -200, 46, -118), c.quadraticCurveTo(30, -40, 0, -56), c.closePath()));
      break;
    case 'dog':
      shape(c, INK, () => oval(c, 0, 30, 30, 22));
      break;
    case 'cat':
    case 'rat':
      shape(c, '#e07f90', () => oval(c, 0, 30, 18, 13));
      c.lineWidth = 6;
      c.strokeStyle = INK;
      c.beginPath();
      [-1, 1].forEach((k) => [-10, 14].forEach((d) => (c.moveTo(k * 40, 40), c.lineTo(k * 140, 40 + d))));
      c.stroke();
      break;
  }
}

function face(c: Ctx, mood: SfExpression, mouth: number, t: number, role: SfRole) {
  const blink = t % 2.6 > 2.5;
  const wide = mood === 'shocked' || mood === 'scared';
  const eyeY = -8;
  [-1, 1].forEach((k) => {
    if (role === 'pirate' && k > 0) return;
    const x = k * 50;
    if (blink) {
      c.beginPath();
      c.moveTo(x - 30, eyeY);
      c.lineTo(x + 30, eyeY);
      c.lineWidth = 11;
      c.strokeStyle = INK;
      c.stroke();
    } else if (mood === 'dizzy') {
      c.beginPath();
      [-1, 1].forEach((d) => (c.moveTo(x - 24, eyeY - 24 * d), c.lineTo(x + 24, eyeY + 24 * d)));
      c.lineWidth = 13;
      c.strokeStyle = INK;
      c.stroke();
    } else {
      shape(c, '#fff', () => oval(c, x, eyeY, wide ? 46 : 38, wide ? 54 : 44), 8);
      const look = mood === 'smug' ? 14 : mood === 'confused' ? k * 9 : 8 * Math.sin(t * 1.3);
      flat(c, INK, () => oval(c, x + look, eyeY + (mood === 'sad' ? 12 : 2), wide ? 12 : 18, wide ? 14 : 22));
      flat(c, '#fff', () => oval(c, x + look + 6, eyeY - 7, 5));
      if (mood === 'smug') shape(c, 'rgb(10 9 16 / 0.45)', () => (c.arc(x, eyeY, 38, Math.PI, 0), c.closePath()), 6);
    }
    // Brows do most of the acting.
    const tilt = { happy: -6, shocked: -10, angry: 24, smug: k > 0 ? -16 : 10, confused: k > 0 ? -22 : 12, scared: -20, sad: -24, dizzy: 0 }[mood];
    const lift = wide ? -78 : -62;
    c.beginPath();
    c.moveTo(x - k * 34, eyeY + lift + tilt);
    c.lineTo(x + k * 34, eyeY + lift - tilt);
    c.lineWidth = 15;
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.stroke();
  });
  if (role === 'chicken' || role === 'doctor') return;
  const y = ANIMALS.has(role) ? 92 : 66;
  const open = Math.max(mouth, wide ? 0.75 : 0);
  if (open > 0.25) {
    shape(c, '#5a1420', () => oval(c, 0, y, wide ? 28 : 40, 10 + open * 30), 8);
    flat(c, '#ff7b89', () => oval(c, 0, y + 6 + open * 14, 20, 6 + open * 8));
    return;
  }
  c.beginPath();
  if (mood === 'happy') c.arc(0, y - 26, 48, 0.2 * Math.PI, 0.8 * Math.PI);
  else if (mood === 'smug') (c.moveTo(-34, y + 6), c.quadraticCurveTo(16, y + 26, 50, y - 16));
  else if (mood === 'confused') (c.moveTo(-40, y + 6), c.quadraticCurveTo(-14, y - 18, 4, y + 6), c.quadraticCurveTo(22, y + 26, 42, y));
  else if (mood === 'dizzy') (c.moveTo(-40, y), [1, 2, 3, 4].forEach((i) => c.lineTo(-40 + i * 20, y + (i % 2 ? 12 : -8))));
  else c.arc(0, y + 40, 46, 1.2 * Math.PI, 1.8 * Math.PI);
  c.lineWidth = 11;
  c.lineCap = 'round';
  c.strokeStyle = INK;
  c.stroke();
}

/** Held in the hand at (0,0). */
function prop(c: Ctx, p: SfProp, t: number) {
  switch (p) {
    case 'bucket':
      c.beginPath();
      c.arc(0, 26, 58, Math.PI, 0);
      c.lineWidth = 9;
      c.strokeStyle = '#c9ced8';
      c.stroke();
      shape(c, '#a8703f', () => poly(c, [-64, 26, 64, 26, 48, 138, -48, 138]));
      flat(c, '#c9ced8', () => (poly(c, [-61, 48, 61, 48, 59, 62, -59, 62]), poly(c, [-52, 108, 52, 108, 50, 122, -50, 122])));
      break;
    case 'sword':
      shape(c, '#dfe5ef', () => poly(c, [-13, -20, -13, -210, 0, -244, 13, -210, 13, -20]));
      shape(c, YELLOW, () => c.roundRect(-46, -26, 92, 20, 8));
      break;
    case 'scroll':
      shape(c, '#f4e8c8', () => c.roundRect(-46, -90, 92, 150, 8));
      flat(c, '#8a7a58', () => [0, 1, 2, 3].forEach((i) => c.rect(-30, -64 + i * 28, 60, 7)));
      break;
    case 'coin':
      shape(c, YELLOW, () => oval(c, 0, -28, Math.abs(40 * Math.cos(t * 4)) + 5, 40));
      break;
    case 'book':
      shape(c, '#7d2f36', () => c.roundRect(-60, -84, 120, 104, 8));
      flat(c, '#f4e8c8', () => c.rect(-50, -76, 46, 88));
      flat(c, '#f4e8c8', () => c.rect(4, -76, 46, 88));
      break;
    case 'torch':
      shape(c, '#6b4a2f', () => c.roundRect(-13, -80, 26, 140, 8));
      flame(c, 0, -78, t, 1.7);
      break;
    case 'mug':
      shape(c, '#a8703f', () => c.roundRect(-40, -62, 80, 90, 8));
      flat(c, '#fff', () => [-24, 0, 24].forEach((x) => (c.moveTo(x + 20, -64), oval(c, x, -64, 20))));
      break;
    case 'bread':
      shape(c, '#c98a45', () => oval(c, 0, -14, 78, 36, -0.4));
      break;
  }
}

function figure(c: Ctx, f: SfFigure, x: number, size: number, flip: boolean, t: number) {
  const look = LOOKS[f.role];
  const skin = look.skin ?? SKIN;
  const p = poseOf(f.action, t);
  const robe = ['king', 'queen', 'pope', 'monk', 'judge', 'scholar', 'doctor', 'pharaoh'].includes(f.role);
  c.save();
  c.translate(x, GROUND + 6);
  c.scale(size, size);
  flat(c, 'rgb(0 0 0 / 0.4)', () => oval(c, p.x, 6, 150 - Math.min(60, -p.y * 0.3), 20));
  if (flip) c.scale(-1, 1);
  c.translate(p.x, p.y);
  c.translate(0, -250);
  c.rotate(p.rot);
  c.translate(0, 250);
  c.scale(2 - p.stretch, p.stretch);

  const legs = f.role === 'chicken' ? '#ff9f1c' : look.trim;
  [-1, 1].forEach((k) => {
    const foot = k * 52 + p.step * k;
    const lift = Math.max(0, p.step * k) * 0.35;
    limb(c, legs, 36, [k * 44, -140, foot, -20 - lift]);
    shape(c, f.role === 'chicken' ? '#ff9f1c' : '#2a2018', () => oval(c, foot + 14, -14 - lift, 46, 22));
  });
  const arm = (k: number, a: number) => {
    const sx = k * 96;
    const sy = -300;
    const hx = sx + k * Math.sin(a) * 150;
    const hy = sy + Math.cos(a) * 150;
    limb(c, look.body, 40, [sx, sy, sx + k * (Math.sin(a) * 60 + 30), sy + Math.cos(a) * 60 + 20, hx, hy]);
    return [hx, hy] as const;
  };
  arm(-1, p.left);
  // Body
  shape(c, look.body, () => {
    c.moveTo(-88, -340);
    c.quadraticCurveTo(0, -374, 88, -340);
    c.quadraticCurveTo(robe ? 150 : 132, -200, robe ? 142 : 104, robe ? -56 : -112);
    c.quadraticCurveTo(0, robe ? -30 : -84, robe ? -142 : -104, robe ? -56 : -112);
    c.quadraticCurveTo(robe ? -150 : -132, -200, -88, -340);
  });
  if (['king', 'queen', 'pope', 'judge'].includes(f.role)) flat(c, look.trim, () => c.roundRect(-24, -338, 48, 286, 10));
  else if (f.role !== 'chicken') flat(c, look.trim, () => c.rect(robe ? -132 : -116, -186, robe ? 264 : 232, 28));
  if (f.role === 'roman' || f.role === 'knight') flat(c, look.trim, () => c.roundRect(-60, -320, 120, 100, 20));

  // Head
  c.save();
  c.translate(0, -452);
  c.rotate(p.rot * 0.8);
  backOfHead(c, f.role, skin);
  shape(c, skin, () => oval(c, 0, 0, 132, 128));
  if (f.role === 'horse' || f.role === 'cow') shape(c, f.role === 'cow' ? '#f0b4ae' : '#8f5c31', () => oval(c, 0, 76, 88, 56));
  face(c, f.expression, p.mouth, t, f.role);
  frontOfHead(c, f.role);
  c.restore();

  // The yellow scarf every ChronoMischief figure wears.
  shape(c, YELLOW, () => c.roundRect(-92, -350, 184, 44, 22));
  shape(c, YELLOW, () => poly(c, [-70, -318, -22, -318, -34 + 10 * Math.sin(t * 5), -224, -84 + 10 * Math.sin(t * 5), -234]));

  const [hx, hy] = arm(1, p.right);
  c.save();
  c.translate(hx, hy);
  if (f.prop !== 'none') prop(c, f.prop, t);
  shape(c, f.role === 'chicken' ? look.body : skin, () => oval(c, 0, 0, 27));
  c.restore();
  c.restore();
}

// ---- one picture ----
function camera(c: Ctx, scene: SfScene, t: number, dur: number) {
  const k = Math.min(1, t / Math.max(0.1, dur));
  // A short punch-in at the start of each scene keeps the cuts lively.
  const punch = 0.05 * Math.max(0, 1 - t / 0.25);
  const zoom = { static: 1.02, zoom_in: 1.02 + 0.16 * k, zoom_out: 1.18 - 0.16 * k, pan_left: 1.1, pan_right: 1.1, shake: 1.06 }[scene.camera] + punch;
  const jolt = scene.camera === 'shake' ? 13 * Math.max(0.25, 1 - t / 1.2) : 0;
  const dx = scene.camera === 'pan_left' ? 28 - 56 * k : scene.camera === 'pan_right' ? -28 + 56 * k : jolt * Math.sin(t * 47);
  c.translate(SF_WIDTH / 2 + dx, 960 + jolt * Math.cos(t * 39));
  c.scale(zoom, zoom);
  c.translate(-SF_WIDTH / 2, -960);
}

const FONT = '"Sora Variable", "Helvetica Neue", Arial, sans-serif';

/** Largest size at which the text fits the width. */
export function fitFont(c: Pick<Ctx, 'font' | 'measureText'>, text: string, max: number, px: number): number {
  for (let s = px; s > 40; s -= 4) {
    c.font = `800 ${s}px ${FONT}`;
    if (c.measureText(text).width <= max) return s;
  }
  return 40;
}

function headline(c: Ctx, text: string, t: number) {
  if (!text) return;
  const pop = t < 0.17 ? 0.7 + t * 2.1 : 1 + 0.06 * Math.max(0, 1 - (t - 0.17) / 0.2);
  c.save();
  c.translate(SF_WIDTH / 2, 330);
  c.scale(pop, pop);
  c.rotate(-0.025);
  const px = fitFont(c, text, 860, 118);
  c.font = `800 ${px}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const w = c.measureText(text).width + px * 0.7;
  flat(c, ACCENT, () => c.roundRect(-w / 2 + 14, -px * 0.75 + 16, w, px * 1.5, px * 0.28));
  flat(c, YELLOW, () => c.roundRect(-w / 2, -px * 0.75, w, px * 1.5, px * 0.28));
  c.fillStyle = INK;
  c.fillText(text, 0, px * 0.05);
  c.restore();
}

/** A picture from the Asset Library behind the figures. It moves less than they do, which gives depth. */
function backdrop(c: Ctx, p: ImageBitmap, scene: SfScene, t: number, dur: number, dark: string) {
  const k = Math.min(1, t / Math.max(0.1, dur)) - 0.5;
  const scale = Math.max((SF_WIDTH * 1.24) / p.width, (SF_HEIGHT * 1.08) / p.height);
  const drift = { pan_left: 50, pan_right: -50 }[scene.camera as string] ?? 18;
  c.drawImage(p, SF_WIDTH / 2 - (p.width * scale) / 2 + drift * k, SF_HEIGHT / 2 - (p.height * scale) / 2, p.width * scale, p.height * scale);
  // Darker below, so the figures and subtitles stay readable on any picture.
  const shade = c.createLinearGradient(0, 700, 0, SF_HEIGHT);
  shade.addColorStop(0, `${dark}00`);
  shade.addColorStop(0.45, `${dark}99`);
  shade.addColorStop(1, `${dark}ee`);
  c.fillStyle = shade;
  c.fillRect(-200, 0, SF_WIDTH + 400, SF_HEIGHT + 200);
}

/** Draws one picture of a scene at time t (seconds in the scene). demo puts the DEMO DATA label in the picture itself. */
export function drawScene(c: Ctx, scene: SfScene, t: number, opts: { demo?: boolean; style?: StyleBible; picture?: ImageBitmap } = {}) {
  const look = opts.style;
  YELLOW = look?.palette.main ?? '#ffd60a';
  INK = look && look.palette.dark !== '#07070c' ? look.palette.dark : '#0a0910';
  ACCENT = look?.palette.accent ?? '#2f8cff';
  LINE = look?.lineWidth ?? 9;
  const dark = look?.palette.dark ?? '#07070c';
  const dur = scene.durationSec ?? 3;
  c.setTransform(1, 0, 0, 1, 0, 0);
  const sky = c.createLinearGradient(0, 0, 0, SF_HEIGHT);
  sky.addColorStop(0, dark);
  sky.addColorStop(0.7, '#14121f');
  sky.addColorStop(1, dark);
  c.fillStyle = sky;
  c.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  c.save();
  camera(c, scene, t, dur);
  const glow = c.createRadialGradient(540, 840, 60, 540, 840, 620);
  glow.addColorStop(0, glowOf(0.3));
  glow.addColorStop(1, glowOf(0));
  c.fillStyle = glow;
  c.fillRect(-200, 0, SF_WIDTH + 400, SF_HEIGHT);
  if (opts.picture) backdrop(c, opts.picture, scene, t, dur, dark);
  else SETTINGS[scene.setting](c, t);
  if (scene.setting !== 'sea' && !opts.picture) {
    flat(c, '#110f1a', () => c.rect(-200, GROUND - 20, SF_WIDTH + 400, SF_HEIGHT));
    flat(c, YELLOW, () => c.rect(-200, GROUND - 22, SF_WIDTH + 400, 7));
  }
  if (scene.sfx === 'sting' || scene.sfx === 'thud') {
    const a = Math.max(0, 1 - t / 0.8);
    if (a > 0) {
      c.save();
      c.translate(540, 860);
      c.rotate(t * 0.4);
      c.globalAlpha = a * 0.55;
      for (let i = 0; i < 14; i++) flat(c, YELLOW, () => (c.moveTo(Math.cos((i / 14) * TAU) * 380, Math.sin((i / 14) * TAU) * 380), c.arc(0, 0, 900, (i / 14) * TAU - 0.05, (i / 14) * TAU + 0.05), c.closePath()));
      c.restore();
    }
  }
  const cast = scene.figures.slice(0, 2);
  const two = cast.length > 1;
  cast.forEach((f, i) => {
    // Two figures never share a spot, whatever the script says.
    const side = two ? (i === 0 ? (cast[1].side === 'left' ? 1 : -1) : cast[1].side === 'left' ? -1 : 1) : { left: -0.5, center: 0, right: 0.5 }[f.side];
    figure(c, f, 540 + side * 245, two ? 1.02 : 1.14, side > 0, t + i * 0.37);
  });
  c.restore();
  headline(c, scene.text.toUpperCase(), t);
  if (opts.demo) {
    c.font = `700 34px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgb(255 255 255 / 0.75)';
    c.fillText('DEMO DATA', SF_WIDTH / 2, 190);
  }
}
