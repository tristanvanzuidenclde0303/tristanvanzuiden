import { SF_FPS, SF_HEIGHT, SF_SETS_3D, SF_WIDTH, type SfAction, type SfExpression, type SfFigure, type SfLook, type SfProp, type SfRole, type SfScene, type SfSetting, type SfPlace, type SfSet3d, type StyleBible, type SubtitleCue, type SfCounter } from '@sbos/types';
import { COAST } from './coast';
import { theActs, theStage, type Mood, type Shot3d, type Stage } from './stage';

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
let FAR = '#2d2a4c';
let MID = '#3d3764';
let NEAR = '#524b7c';
const SKIN = '#f3c9a2';
const GROUND = 1300;
const TAU = Math.PI * 2;

/** What makes one Short look different from the next: light, paper and the build of the figures. */
interface Style {
  sky?: [string, string];
  far: [string, string, string];
  /** Everything behind the figures is mixed with this colour. */
  air?: [string, number];
  head: number;
  wide: number;
  tall: number;
  eyes: number;
  glow: number;
  ground: string;
  /** cut: layers of coloured paper with shadows. film: sharp figures, a soft background and low sun. */
  finish?: 'cut' | 'film';
  /** The figures stand in a real 3D set, when there is one for the place. */
  deep?: boolean;
}
const STYLES: Record<SfLook, Style> = {
  night: { far: ['#2d2a4c', '#3d3764', '#524b7c'], head: 1, wide: 1, tall: 1, eyes: 1, glow: 0.3, ground: '#15121f' },
  sunny: { sky: ['#3fa7ee', '#d6f1ff'], far: ['#8fb6d8', '#7aa58c', '#c79a72'], air: ['#cfeaff', 0.3], head: 1.17, wide: 1.06, tall: 0.93, eyes: 1.12, glow: 0.18, ground: '#5b7f86' },
  storybook: { sky: ['#e8cf97', '#fbeed0'], far: ['#b99b6c', '#a48354', '#8c6c44'], air: ['#e9cd94', 0.46], head: 0.9, wide: 0.84, tall: 1.1, eyes: 0.8, glow: 0.12, ground: '#8f7048' },
  paper: { sky: ['#7fb3c4', '#e6ecdf'], far: ['#5f93a3', '#e39a72', '#3f667c'], air: ['#dfe3d3', 0.24], head: 1.12, wide: 1.02, tall: 0.96, eyes: 1.06, glow: 0.1, ground: '#c58f5e', finish: 'cut' },
  film: { sky: ['#3b6fae', '#ffd09a'], far: ['#7d84ad', '#b57f6d', '#6d5a78'], air: ['#ffb77d', 0.24], head: 1.06, wide: 1, tall: 1.02, eyes: 1.04, glow: 0.34, ground: '#4c3a52', finish: 'film' },
  depth: { sky: ['#2f5f9e', '#ffd09a'], far: ['#7d84ad', '#b57f6d', '#6d5a78'], air: ['#ffb77d', 0.2], head: 1.1, wide: 0.86, tall: 1.14, eyes: 1.02, glow: 0.3, ground: '#4c3a52', finish: 'film', deep: true },
};
let STYLE = STYLES.night;
let AIR: Style['air'];
/** On while the background is cut out of paper: a shadow instead of an ink line. */
let CUT = false;
/** On in a scene with a night sky: moonlight instead of sun. */
let DARK = false;
const mixed = new Map<string, string>();
/** Background colours take on the light of the style. */
function aired(col: string): string {
  if (!AIR || !/^#[0-9a-f]{6}$/i.test(col) || col === YELLOW) return col;
  const key = `${col}${AIR[0]}${AIR[1]}`;
  let out = mixed.get(key);
  if (!out) mixed.set(key, (out = mix(col, AIR[0], AIR[1])));
  return out;
}
const mix = (a: string, b: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

function shape(c: Ctx, fill: string, path: () => void, line = LINE) {
  c.beginPath();
  path();
  c.fillStyle = aired(fill);
  if (CUT && line) {
    c.save();
    c.shadowColor = 'rgb(28 34 48 / 0.42)';
    c.shadowBlur = 16;
    c.shadowOffsetX = 7;
    c.shadowOffsetY = 9;
    c.fill();
    c.restore();
    return;
  }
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

/** A filled shape with a soft shadow on one side, so figures look round. */
function solid(c: Ctx, fill: string, path: () => void, shade: () => void) {
  shape(c, fill, path);
  c.save();
  c.beginPath();
  path();
  c.clip();
  flat(c, 'rgb(20 8 40 / 0.2)', shade);
  c.restore();
  c.beginPath();
  path();
  c.lineWidth = LINE;
  c.strokeStyle = INK;
  c.stroke();
}

function limb(c: Ctx, color: string, width: number, pts: number[]) {
  for (const [w, col] of [[width + LINE * 1.55, INK], [width, aired(color)]] as const) {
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
  prison_cell: (c) => {
    for (let y = 0; y < 12; y++) for (let x = 0; x < 6; x++) flat(c, (x * 3 + y) % 4 ? '#4b5560' : '#566270', () => c.roundRect(x * 210 - (y % 2) * 105, 400 + y * 76, 200, 66, 6));
    flat(c, '#15264f', () => c.rect(610, 520, 230, 230));
    flat(c, '#fdf6dc', () => oval(c, 760, 600, 34));
    [650, 700, 750, 800].forEach((x) => flat(c, INK, () => c.rect(x - 7, 520, 14, 230)));
    flat(c, '#8a94a0', () => (c.rect(-40, 1060, 330, 24), c.rect(250, 1060, 18, 230)));
    flat(c, '#b9b3a4', () => c.roundRect(-40, 1010, 320, 54, 14));
  },
  shore_night: (c, t) => {
    flat(c, '#15264f', () => c.rect(-200, 0, SF_WIDTH + 400, GROUND));
    flat(c, '#fdf6dc', () => oval(c, 800, 560, 56));
    flat(c, 'rgb(255 243 192 / 0.28)', () => poly(c, [205, 790, 1300, 700 + 90 * Math.sin(t * 0.7), 1300, 940 + 90 * Math.sin(t * 0.7)]));
    flat(c, '#24304a', () => (oval(c, 200, 1010, 240, 90), c.rect(180, 780, 50, 200)));
    flat(c, YELLOW, () => c.rect(176, 756, 58, 40));
    flat(c, '#1d4168', () => c.rect(-200, 1000, SF_WIDTH + 400, 300));
    flat(c, '#3a4058', () => (oval(c, 60, GROUND, 260, 120), oval(c, 1010, GROUND, 280, 150)));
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
  window: (c, t) => {
    flat(c, '#33233a', () => c.rect(-200, 0, SF_WIDTH + 400, GROUND));
    flat(c, '#271a2e', () => [0, 1, 2].forEach((i) => (c.rect(-40 + i * 100, 420, 70, 760), c.rect(850 + i * 100, 420, 70, 760))));
    flat(c, '#6b4a2f', () => c.roundRect(286, 420, 508, 700, [254, 254, 0, 0]));
    c.save();
    c.beginPath();
    c.roundRect(316, 450, 448, 640, [224, 224, 0, 0]);
    c.clip();
    flat(c, '#27507c', () => c.rect(300, 440, 480, 660));
    flat(c, '#fff3b8', () => oval(c, 655, 600, 48));
    flat(c, '#dfe9ff', () => [[380, 640], [450, 540], [560, 520], [430, 760], [700, 760]].forEach(([x, y]) => (c.moveTo(x + 5, y), oval(c, x, y, 5))));
    flat(c, '#18324f', () => [360, 470, 590, 710].forEach((x, i) => (c.rect(x - 46, 960 - (i % 2) * 50, 92, 200), poly(c, [x - 60, 960 - (i % 2) * 50, x, 870 - (i % 2) * 50, x + 60, 960 - (i % 2) * 50]))));
    c.restore();
    flat(c, '#8a6238', () => c.rect(256, 1086, 568, 44));
    [-1, 1].forEach((k) => flat(c, '#a32c3f', () => (c.moveTo(540 + k * 330, 400), c.lineTo(540 + k * 170, 400), c.quadraticCurveTo(540 + k * (240 + 16 * Math.sin(t * 2)), 760, 540 + k * (215 + 22 * Math.sin(t * 2.4)), 1140), c.lineTo(540 + k * 330, 1140), c.closePath())));
    flat(c, YELLOW, () => c.rect(190, 384, 700, 20));
  },
  falling: (c, t) => {
    flat(c, '#1d4168', () => c.rect(-200, -100, SF_WIDTH + 400, SF_HEIGHT + 300));
    const up = (every: number, speed: number, i: number) => ((((i * every - t * speed) % (every * 5)) + every * 5) % (every * 5)) - every;
    for (let i = 0; i < 5; i++) flat(c, 'rgb(190 215 245 / 0.28)', () => [0, 70, 150].forEach((d, k) => (c.moveTo(690 + ((i * 137) % 260) + d + 80, up(520, 900, i)), oval(c, 690 + ((i * 137) % 260) + d, up(520, 900, i), 80, 40 + (k % 2) * 18))));
    flat(c, '#3a3357', () => c.rect(-200, -100, 440, SF_HEIGHT + 300));
    for (let i = 0; i < 5; i++) {
      const y = up(480, 1900, i);
      flat(c, '#2b2645', () => (c.rect(-60, y, 130, 60), c.rect(90, y + 90, 130, 60), c.rect(-60, y + 290, 130, 60)));
      windowGlow(c, 130, y + 290, 70, 130);
    }
    flat(c, 'rgb(255 255 255 / 0.35)', () => {
      for (let i = 0; i < 10; i++) c.roundRect(280 + ((i * 211) % 780), up(430, 3300, i % 5) + (i > 4 ? 200 : 0), 7, 190, 4);
    });
  },
  dung_heap: (c) => {
    flat(c, '#3a3357', () => c.rect(-200, 0, SF_WIDTH + 400, GROUND));
    for (let y = 0; y < 8; y++) flat(c, '#2f2a4a', () => [-1, 0, 1, 2, 3].forEach((x) => c.roundRect(210 + x * 240 + (y % 2) * 70, 460 + y * 104, 130, 46, 8)));
    windowGlow(c, 540, 640, 110, 160);
    flat(c, INK, () => (c.rect(536, 490, 8, 150), c.rect(485, 560, 110, 8)));
    flat(c, '#4a3218', () => oval(c, 540, GROUND + 90, 640, 330));
  },
  office: (c) => {
    flat(c, '#4a3730', () => c.rect(-200, 0, SF_WIDTH + 400, GROUND));
    [560, 760].forEach((y) => flat(c, '#5d3d28', () => (c.rect(30, y, 330, 22), c.rect(720, y, 330, 22))));
    [60, 130, 200, 280, 750, 820, 900, 980].forEach((x, i) => [560, 760].forEach((y, r) => flat(c, ['#f4e8c8', '#7d2f36', '#35506e', '#c9a04a'][(i + r) % 4], () => c.roundRect(x, y - 80 - ((i * 7 + r * 11) % 30), 44, 80 + ((i * 7 + r * 11) % 30), 5))));
    flat(c, '#2b1d18', () => c.rect(392, 460, 296, 470));
    flat(c, '#2f6291', () => c.rect(410, 478, 260, 434));
    flat(c, '#fff3b8', () => oval(c, 610, 560, 34));
    flat(c, '#2b1d18', () => (c.rect(533, 478, 14, 434), c.rect(410, 690, 260, 14)));
  },
  road: (c, t) => {
    flat(c, '#fff3b8', () => oval(c, 800, 620, 66));
    const go = (every: number, n: number, speed: number, i: number) => ((((i * every - t * speed) % (every * n)) + every * n) % (every * n)) - every / 2;
    for (let i = 0; i < 4; i++) flat(c, '#1e2b46', () => oval(c, go(520, 4, 40, i), GROUND + 60, 400, 380 + (i % 2) * 90));
    for (let i = 0; i < 5; i++) tree(c, go(380, 5, 190, i), 0.9 + (i % 2) * 0.3, i % 2 ? '#1d4a40' : '#17392f');
  },
  trench: (c, t) => {
    flat(c, '#dfe9ff', () => [[160, 520], [380, 460], [640, 540], [860, 470], [980, 600]].forEach(([x, y]) => (c.moveTo(x + 5, y), oval(c, x, y, 5))));
    flat(c, '#6a4a30', () => c.rect(-200, 800, SF_WIDTH + 400, GROUND - 800));
    for (let x = -1; x < 10; x++) flat(c, x % 2 ? '#7d5a3a' : '#5d4029', () => c.rect(x * 122, 850, 112, GROUND - 850));
    for (let r = 0; r < 2; r++) for (let x = -1; x < 8; x++) shape(c, r ? '#b89f70' : '#a58c5f', () => oval(c, x * 160 + r * 80, 830 - r * 52, 88, 34), 7);
    [120, 540, 960].forEach((x) => limb(c, '#5d4029', 14, [x - 40, 760, x + 40, 640]));
    c.beginPath();
    for (let x = -200; x < 1280; x += 60) (c.moveTo(x + 24, 690), oval(c, x, 690, 24, 20));
    c.lineWidth = 5;
    c.strokeStyle = '#8d97ab';
    c.stroke();
    flat(c, 'rgb(255 255 255 / 0.75)', () => {
      for (let i = 0; i < 26; i++) {
        const x = ((i * 211 + 40 * Math.sin(t + i)) % 1160) - 40;
        const y = (i * 137 + t * 90) % 1300;
        c.moveTo(x + 6, y);
        oval(c, x, y, 6);
      }
    });
  },
  longship: (c, t) => {
    SETTINGS.sea(c, t);
    const y = 10 * Math.sin(t * 1.6);
    limb(c, '#6b4428', 30, [540, 1200 + y, 540, 380 + y]);
    for (let i = 0; i < 6; i++) flat(c, i % 2 ? '#f4f1e8' : '#b3372f', () => (c.moveTo(210 + i * 110, 450 + y), c.lineTo(320 + i * 110, 450 + y), c.quadraticCurveTo(350 + i * 110 + 14 * Math.sin(t * 2), 680 + y, 320 + i * 110, 900 + y), c.lineTo(210 + i * 110, 900 + y), c.quadraticCurveTo(240 + i * 110 + 14 * Math.sin(t * 2), 680 + y, 210 + i * 110, 450 + y)));
    limb(c, '#6b4428', 24, [190, 446 + y, 890, 446 + y]);
  },
  arena: (c, t) => {
    crowd(c, t, 4);
    flat(c, '#5d4029', () => c.rect(-200, 1080, SF_WIDTH + 400, 200));
    [130, 540, 950].forEach((x, i) => flat(c, '#b3372f', () => poly(c, [x - 40, 1080, x + 40, 1080, x + 40, 1210, x + 6 * Math.sin(t * 3 + i), 1240, x - 40, 1210])));
  },
  temple: (c) => {
    flat(c, '#2b4f78', () => oval(c, 540, GROUND + 60, 900, 420));
    [90, 315, 540, 765, 990].forEach((x) => {
      flat(c, '#d9d2c2', () => (c.rect(x - 42, 640, 84, 560), c.rect(x - 58, 606, 116, 40)));
      flat(c, '#b8b0a0', () => [-22, 4].forEach((d) => c.rect(x + d, 646, 10, 554)));
    });
    flat(c, '#ece6d8', () => (c.rect(10, 556, 1060, 54), poly(c, [-20, 556, 540, 390, 1100, 556])));
    flat(c, '#3d6a99', () => poly(c, [200, 540, 540, 432, 880, 540]));
    flat(c, '#c9c2b2', () => (c.rect(-40, 1200, 1160, 40), c.rect(-100, 1240, 1280, 60)));
  },
  pirate_ship: (c, t) => {
    SETTINGS.sea(c, t);
    const y = 8 * Math.sin(t * 1.4);
    limb(c, '#6b4428', 34, [540, 1300, 540, 330 + y]);
    flat(c, '#8e2f2f', () => (c.moveTo(170, 430 + y), c.lineTo(910, 430 + y), c.quadraticCurveTo(960 + 18 * Math.sin(t * 2), 660, 880, 900 + y), c.quadraticCurveTo(540, 850 + y, 200, 900 + y), c.quadraticCurveTo(120 + 18 * Math.sin(t * 2), 660, 170, 430 + y)));
    limb(c, '#6b4428', 24, [140, 426 + y, 940, 426 + y]);
    [[540, 360, 40, 1130], [540, 360, 1040, 1130]].forEach((p) => limb(c, '#8a6a3c', 7, p));
    shape(c, '#7a4d2b', () => c.rect(-200, 1110, SF_WIDTH + 400, 40));
    for (let x = -80; x < 1200; x += 120) shape(c, '#8a5a34', () => c.rect(x, 1140, 30, 150), 7);
  },
  island: (c, t) => {
    SETTINGS.sea(c, t);
    flat(c, '#e2c07a', () => oval(c, 540, GROUND + 60, 1000, 230));
    const palm = (x: number, k: number) => {
      limb(c, '#8a5a34', 34, [x, 1190, x + k * 20, 900, x + k * 80, 640]);
      [-2.7, -2.1, -1.5, -0.9, -0.3].forEach((a) => limb(c, '#4f9a4c', 30, [x + k * 80, 640, x + k * 80 + Math.cos(a) * 120, 560 + Math.sin(a) * 90 + 8 * Math.sin(t * 2 + a), x + k * 80 + Math.cos(a) * 210, 690 + Math.sin(a) * 60 + 14 * Math.sin(t * 2 + a)]));
    };
    palm(110, 1);
    palm(980, -1);
  },
  speaker_truck: (c, t) => {
    [40, 1040].forEach((x) => tree(c, x, 1.1, '#1d3a34'));
    const beat = 1 + 0.05 * Math.sin(t * 16);
    shape(c, '#5f7048', () => c.roundRect(700, 830, 300, 330, 30));
    shape(c, '#cfe8f5', () => c.roundRect(770, 870, 170, 130, 16));
    shape(c, '#4f5c3b', () => c.roundRect(60, 1060, 960, 110, 16));
    [230, 510].forEach((x) => {
      shape(c, '#3b4230', () => c.roundRect(x - 130, 640, 260, 420, 20));
      [770, 940].forEach((y, i) => (shape(c, '#20241a', () => oval(c, x, y, (i ? 92 : 70) * beat)), shape(c, '#8d97ab', () => oval(c, x, y, (i ? 36 : 26) * beat), 6)));
    });
    [190, 400, 860].forEach((x) => (shape(c, '#22251d', () => oval(c, x, 1190, 78)), shape(c, '#8d97ab', () => oval(c, x, 1190, 30), 6)));
    c.strokeStyle = YELLOW;
    c.lineWidth = 12;
    [0, 1, 2].forEach((i) => {
      const r = 150 + ((t * 170 + i * 110) % 330);
      c.globalAlpha = Math.max(0, 1 - r / 480);
      c.beginPath();
      c.arc(370, 780, r, Math.PI * 1.15, Math.PI * 1.85);
      c.stroke();
    });
    c.globalAlpha = 1;
  },
  tank_camp: (c, t) => {
    [60, 320, 800, 1030].forEach((x, i) => tree(c, x, 0.95 + (i % 2) * 0.25, i % 2 ? '#1d3a34' : '#173029'));
    airTank(c, 960, 1010, 0.7, t);
    airTank(c, 500, 1200, 2.15, t);
  },
  theater: (c, t) => {
    crowd(c, t, 3);
    flat(c, '#c9b48c', () => c.rect(-200, 1060, SF_WIDTH + 400, 240));
    [70, 1010].forEach((x) => {
      shape(c, '#e8dfca', () => c.rect(x - 46, 560, 92, 720));
      shape(c, '#e8dfca', () => c.rect(x - 66, 520, 132, 50));
      shape(c, '#8e2f7c', () => poly(c, [x - 90, 470, x + 90, 470, x + 70, 1000 + 12 * Math.sin(t * 2 + x), x - 70, 1000 - 12 * Math.sin(t * 2 + x)]));
    });
    shape(c, '#8e2f7c', () => c.rect(-200, 440, SF_WIDTH + 400, 70));
  },
  chariot_race: (c, t) => {
    crowd(c, t, 4);
    flat(c, '#5d4029', () => c.rect(-200, 1080, SF_WIDTH + 400, 200));
  },
  no_mans_land: (c, t) => snowField(c, t, false),
  no_mans_night: (c, t) => snowField(c, t, true),
  trench_night: (c, t) => {
    night(c);
    SETTINGS.trench(c, t);
  },
  asgard: (c, t) => {
    flat(c, '#fff3b8', () => oval(c, 540, 700, 330));
    // The rainbow bridge.
    ['#d8392f', '#f08a2c', '#f2cf3a', '#4f9a4c', '#2f6db3', '#7a3c9e'].forEach((col, i) => {
      c.beginPath();
      c.arc(-60, 1420, 760 - i * 30, -Math.PI / 2, 0);
      c.lineWidth = 31;
      c.strokeStyle = aired(col);
      c.stroke();
    });
    [[200, 520, 190], [540, 700, 250], [880, 560, 190]].forEach(([x, h, w]) => {
      shape(c, '#e0b040', () => c.rect(x - w / 2, GROUND - h, w, h), 7);
      shape(c, '#b9822a', () => poly(c, [x - w / 2 - 34, GROUND - h, x, GROUND - h - 170, x + w / 2 + 34, GROUND - h]), 7);
      shape(c, '#6b4428', () => c.roundRect(x - 34, GROUND - h + 60, 68, 130, [34, 34, 0, 0]), 6);
    });
    flat(c, '#ffffff', () => [0, 1, 2, 3, 4, 5].forEach((i) => (c.moveTo(i * 220 + 120, 1250), oval(c, i * 220 + 14 * Math.sin(t + i), 1250, 150, 62))));
  },
  giant_land: (c, t) => {
    [[120, 520, '#6f8fb0'], [900, 620, '#6f8fb0'], [500, 700, '#587796']].forEach(([x, h, col]) => {
      flat(c, col as string, () => poly(c, [+x - 420, GROUND, +x, GROUND - +h, +x + 420, GROUND]));
      flat(c, '#f3f8ff', () => poly(c, [+x - 126, GROUND - +h * 0.7, +x, GROUND - +h, +x + 126, GROUND - +h * 0.7, +x + 60, GROUND - +h * 0.64, +x + 10, GROUND - +h * 0.72, +x - 56, GROUND - +h * 0.62]));
    });
    flat(c, 'rgb(255 255 255 / 0.8)', () => {
      for (let i = 0; i < 24; i++) {
        const x = ((i * 211 + 40 * Math.sin(t + i)) % 1160) - 40;
        const y = 380 + ((i * 137 + t * 90) % 900);
        c.moveTo(x + 6, y);
        oval(c, x, y, 6);
      }
    });
  },
  goat_cart: (c, t) => SETTINGS.giant_land(c, t),
  giant_throne: (c, t) => {
    flat(c, '#27405c', () => c.rect(-200, 0, SF_WIDTH + 400, GROUND));
    [[60, 560], [230, 420], [850, 420], [1020, 560]].forEach(([x, h]) => flat(c, '#34567a', () => poly(c, [x - 90, 380, x + 90, 380, x, 380 + h * 0.6])));
    [120, 960].forEach((x) => {
      shape(c, '#5b86ab', () => c.rect(x - 50, 560, 100, GROUND - 560), 7);
      flat(c, '#2b1d18', () => c.rect(x - 9, 800, 18, 130));
      flame(c, x, 800, t, 1.8);
    });
    // A throne of ice, far too big for anyone but its owner.
    shape(c, '#9fd0ea', () => poly(c, [330, GROUND, 310, 700, 370, 560, 420, 640, 480, 460, 540, 600, 600, 460, 660, 640, 710, 560, 770, 700, 750, GROUND]), 8);
    shape(c, '#c9e8f7', () => poly(c, [410, GROUND, 400, 760, 540, 690, 680, 760, 670, GROUND]), 7);
  },
  ship_deck: (c, t) => {
    waves(c, t, 1010, '#2f7fb0');
    [150, 930].forEach((x) => {
      shape(c, '#d99a3c', () => poly(c, [x - 110, 1010, x - 130, 480, x + 90, 480, x + 110, 1010]), 8);
      flat(c, '#1d1b24', () => poly(c, [x - 134, 380, x + 86, 380, x + 91, 540, x - 128, 540]));
      for (let i = 0; i < 3; i++) flat(c, `rgb(235 235 240 / ${0.6 - i * 0.16})`, () => oval(c, x - 40 - i * 60 - 14 * Math.sin(t + i), 350 - i * 46, 60 + i * 18));
    });
    limb(c, '#f4f1e8', 14, [-200, 1060, 1280, 1060]);
    limb(c, '#f4f1e8', 9, [-200, 1150, 1280, 1150]);
    for (let x = -60; x < 1200; x += 150) limb(c, '#f4f1e8', 12, [x, 1060, x, 1290]);
    // A lifebelt on the railing.
    shape(c, '#f4f1e8', () => (oval(c, 540, 1130, 82), c.moveTo(584, 1130), c.ellipse(540, 1130, 44, 44, 0, 0, TAU, true)), 7);
    [0.4, 1.97, 3.54, 5.11].forEach((a) => limb(c, '#d8392f', 26, [540 + Math.cos(a) * 58, 1130 + Math.sin(a) * 58, 540 + Math.cos(a) * 68, 1130 + Math.sin(a) * 68]));
  },
  ship_cabin: (c, t) => {
    flat(c, '#e9dfc8', () => c.rect(-300, -100, SF_WIDTH + 600, GROUND + 100));
    for (let x = -2; x < 11; x++) flat(c, '#d8cbb0', () => c.rect(x * 122, -100, 8, GROUND + 100));
    flat(c, '#9a6a3c', () => c.rect(-300, 1010, SF_WIDTH + 600, 290));
    [250, 830].forEach((x) => {
      shape(c, '#c9a04a', () => oval(c, x, 660, 126), 8);
      c.save();
      c.beginPath();
      oval(c, x, 660, 96);
      c.clip();
      flat(c, '#8fd0f0', () => c.rect(x - 100, 560, 200, 200));
      // The sea hangs askew: the ship is going down.
      flat(c, '#2f7fb0', () => poly(c, [x - 110, 690 + 12 * Math.sin(t * 2), x + 110, 600 + 12 * Math.sin(t * 2), x + 110, 780, x - 110, 780]));
      c.restore();
    });
    shape(c, '#f4f1e8', () => c.roundRect(430, 960, 220, 60, 26), 7);
    limb(c, '#c9ced8', 14, [540, 960, 540, 890, 580, 910]);
    shape(c, '#cfe8f5', () => c.roundRect(465, 620, 150, 210, 70), 7);
  },
  ship_rammed: (c, t) => {
    const hit = 1 - Math.exp(-t * 3);
    waves(c, t, 1010, '#3f8fc0');
    liner(c, 330, 1010, 1.05, -0.02 * hit);
    // The grey warship comes in from the right and stops in the side of the liner.
    c.save();
    c.translate(1080 - 230 * hit, 1040 + 6 * Math.sin(t * 2));
    shape(c, '#8d97ab', () => (c.moveTo(-190, -130), c.lineTo(420, -130), c.lineTo(420, 60), c.lineTo(-150, 60), c.quadraticCurveTo(-215, 40, -230, 10), c.closePath()), 8);
    shape(c, '#767f92', () => (c.rect(20, -230, 170, 100), c.rect(70, -340, 46, 112)), 7);
    limb(c, '#5d667a', 24, [20, -180, -130, -205]);
    c.restore();
    shape(c, '#ffd23f', () => {
      for (let i = 0; i < 16; i++) c[i ? 'lineTo' : 'moveTo'](800 + Math.cos((i / 16) * TAU) * (i % 2 ? 56 : 116) * hit, 960 + Math.sin((i / 16) * TAU) * (i % 2 ? 56 : 116) * hit);
      c.closePath();
    }, 7);
    waves(c, t + 1, 1070, '#2f7fb0');
    limb(c, '#f4f1e8', 14, [-200, 1130, 1280, 1130]);
    for (let x = -60; x < 1200; x += 150) limb(c, '#f4f1e8', 12, [x, 1130, x, 1290]);
  },
  iceberg_night: (c, t) => {
    night(c);
    waves(c, t, 960, '#1c3a66', 8);
    shape(c, '#dff1ff', () => poly(c, [600, 1000, 640, 760, 720, 700, 770, 520, 850, 440, 930, 590, 1000, 640, 1090, 860, 1180, 1000]), 8);
    flat(c, '#a9cfe8', () => poly(c, [850, 452, 800, 700, 860, 820, 830, 1000, 1170, 1000, 1080, 860, 994, 646, 926, 596]));
    waves(c, t + 1, 1000, '#16305a', 8);
    limb(c, '#f4f1e8', 14, [-200, 1080, 1280, 1080]);
    for (let x = -60; x < 1200; x += 150) limb(c, '#f4f1e8', 12, [x, 1080, x, 1290]);
  },
  lifeboat: (c, t) => {
    waves(c, t, 980, '#3f8fc0');
    waves(c, t + 1, 1100, '#2f7fb0');
  },
  lifeboat_night: (c, t) => {
    night(c);
    liner(c, 420, 1000, 0.95, 0.16, false, true);
    waves(c, t, 980, '#1c3a66', 8);
    waves(c, t + 1, 1100, '#16305a', 8);
  },
  sinking_ship: (c, t) => {
    waves(c, t, 940, '#5aa5cf');
    for (let i = 0; i < 4; i++) flat(c, `rgb(70 66 80 / ${0.55 - i * 0.1})`, () => oval(c, 700 - i * 70 + 14 * Math.sin(t + i), 560 - i * 70, 80 + i * 24));
    liner(c, 560, 960, 1.1, 0.2, true);
    waves(c, t + 1, 1040, '#3f8fc0');
  },
  propellers: (c, t) => {
    flat(c, '#f4f1e8', () => (c.moveTo(-300, -100), c.lineTo(1400, -100), c.lineTo(1400, 420), c.quadraticCurveTo(700, 470, 560, 700), c.quadraticCurveTo(460, 860, -300, 900), c.closePath()));
    flat(c, '#3d8f6a', () => (c.moveTo(-300, 640), c.quadraticCurveTo(380, 640, 620, 380), c.lineTo(700, 380), c.quadraticCurveTo(440, 720, -300, 720), c.closePath()));
    waves(c, t, 1010, '#3f8fc0', 26);
    limb(c, '#8a6a3c', 50, [560, 700, 760, 770]);
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(790, 780);
      c.rotate(t * 5 + (i * TAU) / 3);
      shape(c, '#d99a3c', () => (c.moveTo(-26, 0), c.quadraticCurveTo(-130, -190, -20, -330), c.quadraticCurveTo(110, -230, 26, 0), c.closePath()), 8);
      c.restore();
    }
    shape(c, '#a8703f', () => oval(c, 790, 780, 56), 8);
    waves(c, t + 1, 1090, '#2f7fb0', 26);
    flat(c, 'rgb(255 255 255 / 0.8)', () => {
      for (let i = 0; i < 16; i++) {
        const a = (t * 1.3 + i / 16) % 1;
        const [x, y] = [790 + Math.cos(i * 2.4) * 330 * a, 1080 - 420 * a * (1 - a) - (i % 4) * 26];
        c.moveTo(x + 16, y);
        oval(c, x, y, 16 * (1 - a) + 4);
      }
    });
  },
  cargo_sinking: (c, t) => {
    waves(c, t, 940, '#5aa5cf');
    const down = Math.min(1, t / 3.4);
    for (let i = 0; i < 5; i++) flat(c, `rgb(70 66 80 / ${0.6 - i * 0.1})`, () => oval(c, 640 - i * 60 + 14 * Math.sin(t + i), 640 - i * 66, 70 + i * 24));
    freighter(c, 640, 900 + 420 * down * down, 1.15, 0.1 + 0.42 * down);
    waves(c, t + 1, 1040, '#3f8fc0');
  },
  raft: (c, t) => {
    waves(c, t, 960, '#5aa5cf', 10);
    canopy(c, t);
    raft(c, t);
  },
  raft_ship: (c, t) => {
    // It comes closer, turns round, and leaves.
    const near = ease(t / 1.3);
    const away = ease((t - 1.9) / 2.2);
    freighter(c, 760 + 260 * away, 960, 0.34 + 0.36 * near - 0.42 * away, 0, 1 - 2 * ease((t - 1.3) / 0.6));
    waves(c, t, 960, '#5aa5cf', 10);
    raft(c, t);
  },
  raft_fish: (c, t) => {
    waves(c, t, 960, '#5aa5cf', 10);
    limb(c, '#8a5a34', 24, [90, 1290, 90, 590]);
    limb(c, '#8a5a34', 24, [990, 1290, 990, 590]);
    limb(c, '#f4e8c8', 9, [90, 610, 540, 660, 990, 610]);
    [210, 380, 700, 870].forEach((x, i) => {
      c.save();
      c.translate(x, 730 - Math.abs(x - 540) * 0.08);
      c.rotate(-Math.PI / 2 + 0.09 * Math.sin(t * 1.6 + i));
      salmon(c, 0.72);
      c.restore();
    });
    raft(c, t);
  },
  raft_plane: (c, t) => {
    [0, 1, 2, 3, 4].forEach((i) => plane(c, 150 + i * 150 + t * 36, 470 + Math.abs(i - 2) * 46, 0.3, 0));
    // One comes down for a look, and leaves again.
    const near = ease(t / 1.1);
    const away = ease((t - 1.8) / 1.1);
    plane(c, 1400 - 560 * near + 700 * away, 470 + 290 * near - 330 * away, 0.85, 0.16 * (1 - near) - 0.3 * away * (1 - away), 2 * ease((t - 1.4) / 0.5) - 1);
    waves(c, t, 960, '#5aa5cf', 10);
    raft(c, t);
  },
  raft_sunset: (c, t) => {
    const s = c.createLinearGradient(0, 0, 0, 1000);
    s.addColorStop(0, '#5a3b7a');
    s.addColorStop(0.55, '#e8765c');
    s.addColorStop(1, '#ffc46b');
    c.fillStyle = s;
    c.fillRect(-300, -300, SF_WIDTH + 600, 1400);
    flat(c, '#fff0b8', () => oval(c, 540, 950, 330));
    waves(c, t, 960, '#8a4f7a', 10);
    raft(c, t, 40, 1040, '#5a3b6a');
  },
  raft_rescue: (c, t) => {
    limb(c, '#8a5a34', 26, [930, 1200, 930, 480]);
    solid(c, '#f4e8c8', () => (c.moveTo(912, 500), c.quadraticCurveTo(660 + 12 * Math.sin(t * 1.6), 760, 600, 1010), c.lineTo(912, 1040), c.closePath()), () => c.rect(560, 880, 400, 200));
    waves(c, t, 960, '#5aa5cf', 10);
    raft(c, t, -160, 560);
  },
  navy_office: (c, t) => {
    flat(c, '#cfdde8', () => c.rect(-300, -300, SF_WIDTH + 600, 1700));
    flat(c, '#2b4c8c', () => c.rect(-300, 1010, SF_WIDTH + 600, 300));
    flat(c, '#f4f1e8', () => c.rect(-300, 996, SF_WIDTH + 600, 16));
    // The poster hangs next to him, not behind him: this is the joke.
    c.save();
    c.translate(810, 800);
    c.rotate(0.03);
    shape(c, '#ffffff', () => c.roundRect(-215, -290, 430, 560, 16));
    // Two whole footprints: no arch at all.
    [-1, 1].forEach((k) => flat(c, '#d9a066', () => {
      c.roundRect(k * 96 - 66, -120, 132, 330, 62);
      [0, 1, 2, 3, 4].forEach((i) => (c.moveTo(k * (150 - i * 27) + 19, -156 + i * 5), oval(c, k * (150 - i * 27), -156 + i * 5, 19 - i, 24)));
    }));
    // The red cross lands on it after a moment.
    const hit = ease((t - 1.5) / 0.2);
    if (hit > 0) {
      c.scale(2 - hit, 2 - hit);
      limb(c, '#d8392f', 40, [-160, -200, 160, 200]);
      limb(c, '#d8392f', 40, [160, -200, -160, 200]);
    }
    c.restore();
  },
  feast_hall: (c, t) => {
    flat(c, '#7a4420', () => c.rect(-200, 0, SF_WIDTH + 400, GROUND));
    for (let x = -1; x < 10; x++) flat(c, x % 2 ? '#8f5226' : '#74401d', () => c.rect(x * 122, 420, 116, GROUND - 420));
    [40, 1040].forEach((x) => shape(c, '#7a4d2b', () => c.rect(x - 34, 380, 68, GROUND - 380), 7));
    shape(c, '#7a4d2b', () => poly(c, [-200, 470, 540, 330, 1280, 470, 1280, 530, 540, 390, -200, 530]), 7);
    [[190, '#b3372f'], [890, '#2f6db3']].forEach(([x, col]) => {
      shape(c, col as string, () => oval(c, +x, 640, 80), 7);
      shape(c, '#e8b92e', () => oval(c, +x, 640, 24), 6);
    });
    // A fire bowl on chains.
    [-1, 1].forEach((k) => limb(c, '#3a3644', 7, [540, 440, 540 + k * 78, 700]));
    flame(c, 510, 706, t, 1.7);
    flame(c, 572, 706, t + 0.3, 1.7);
    flame(c, 540, 706, t + 0.6, 2.6);
    shape(c, '#3a3644', () => (c.moveTo(440, 694), c.lineTo(640, 694), c.quadraticCurveTo(610, 780, 540, 780), c.quadraticCurveTo(470, 780, 440, 694)), 7);
  },
  price_sky: (c, t) => {
    SETTINGS.asgard(c, t);
    // Sun and moon hear that they are for sale.
    [[210, '#ffc928', 0], [870, '#dfe6f5', 1.3]].forEach(([x0, col, ph]) => {
      const x = +x0;
      const y = 590 + 12 * Math.sin(t * 1.6 + +ph);
      if (!ph)
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + t * 0.3;
          limb(c, '#ff9f1c', 14, [x + Math.cos(a) * 146, y + Math.sin(a) * 146, x + Math.cos(a) * 178, y + Math.sin(a) * 178]);
        }
      shape(c, col as string, () => oval(c, x, y, 122), 8);
      if (ph) flat(c, '#b9c3da', () => (oval(c, x - 66, y + 58, 22), c.moveTo(x + 88, y + 54), oval(c, x + 68, y + 54, 20), c.moveTo(x + 24, y - 88), oval(c, x + 4, y - 88, 20)));
      [-1, 1].forEach((k) => {
        shape(c, '#ffffff', () => oval(c, x + k * 40, y - 16, 28, 34), 6);
        flat(c, INK, () => oval(c, x + k * 40 + (ph ? -8 : 8), y - 10, 10, 12));
      });
      shape(c, '#5a1420', () => oval(c, x, y + 52, 20, 16 + 5 * Math.sin(t * 5 + +ph)), 6);
      c.save();
      c.translate(x, y + 84);
      c.rotate(0.16 * Math.sin(t * 2.4 + +ph) + (ph ? 0.2 : -0.2));
      limb(c, '#8a5a34', 6, [0, 0, 0, 46]);
      shape(c, '#d8392f', () => c.roundRect(-84, 44, 168, 84, 14), 7);
      c.font = `800 52px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffffff';
      c.fillText('SOLD?', 0, 88);
      c.restore();
    });
  },
  crypt: (c, t) => {
    // The old church in Myra: arches, a painted saint and little lamps.
    flat(c, '#d8b480', () => c.rect(-300, -200, SF_WIDTH + 600, GROUND + 200));
    for (let r = 0; r < 8; r++) flat(c, '#c79f69', () => { for (let x = -200 + (r % 2) * 90; x < 1300; x += 180) c.roundRect(x, 480 + r * 104, 82, 14, 6); });
    [130, 540, 950].forEach((x, i) => {
      shape(c, '#8a5a3c', () => (c.moveTo(x - 128, GROUND), c.lineTo(x - 128, 800), c.arc(x, 800, 128, Math.PI, 0), c.lineTo(x + 128, GROUND)), 9);
      flat(c, i === 1 ? '#f0c65a' : '#5b3a3a', () => (c.moveTo(x - 100, GROUND), c.lineTo(x - 100, 804), c.arc(x, 804, 100, Math.PI, 0), c.lineTo(x + 100, GROUND)));
    });
    [-20, 335, 745, 1100].forEach((x) => (shape(c, '#efe0c2', () => c.rect(x - 32, 730, 64, GROUND - 730), 8), shape(c, '#c9a04a', () => c.roundRect(x - 50, 690, 100, 44, 10), 8)));
    [335, 745].forEach((x, i) => {
      const w = 12 * Math.sin(t * 1.3 + i);
      limb(c, '#5a3b22', 7, [x, 420, x + w, 560]);
      shape(c, '#c9a04a', () => (c.moveTo(x - 46 + w, 560), c.lineTo(x + 46 + w, 560), c.quadraticCurveTo(x + w, 640, x - 46 + w, 560)), 7);
      flame(c, x + w, 560, t + i, 0.9);
    });
  },
  tomb_broken: (c, t) => SETTINGS.crypt(c, t),
  tomb_open: (c, t) => {
    SETTINGS.crypt(c, t);
    // The bones lie in sweet oil that shines.
    flat(c, 'rgb(255 240 150 / 0.34)', () => poly(c, [70, 1180, 590, 1180, 760, 560, -100, 560]));
  },
  harbor_pull: (c, t) => {
    flat(c, '#d9a566', () => (c.moveTo(-300, 1200), c.quadraticCurveTo(100, 760, 620, 1200)));
    [[70, 1020, 130, 150, '#f4e6cc'], [210, 960, 120, 160, '#eec38e'], [340, 1030, 130, 130, '#f4e6cc']].forEach(([x, y, w, h, col]) => (shape(c, col as string, () => c.rect(+x - +w / 2, +y - +h / 2, +w, +h + 90), 7), shape(c, '#c4553a', () => poly(c, [+x - +w / 2 - 14, +y - +h / 2, +x, +y - +h / 2 - 60, +x + +w / 2 + 14, +y - +h / 2]), 7)));
    waves(c, t, 1130, '#4fa6cf', 10);
    limb(c, '#6b4428', 28, [900, 1200, 900, 470]);
    sail(c, t, 900, 0);
    // The whole town came along, up to the waist in the water.
    ([['monk', 70], ['merchant', 610], ['peasant', 500]] as const).forEach(([role, x], i) => mini(c, { role, expression: i === 1 ? 'shocked' : 'angry', action: i === 2 ? 'cry' : 'panic', side: 'left', prop: 'none' }, x, 1170 - (i % 2) * 34, 0.42, t + i * 0.6, 'harbor_pull'));
    waves(c, t + 2, 1180, '#3f8fc0', 10);
  },
  ship_storm: (c, t) => {
    night(c);
    flat(c, '#33456e', () => [-60, 160, 390, 640, 880, 1120].forEach((x, i) => (c.moveTo(x + 210, 470), oval(c, x + 16 * Math.sin(t * 0.8 + i), 470 + (i % 2) * 60, 210, 120))));
    const bolt = (t * 0.55) % 1;
    if (bolt < 0.4) flat(c, `rgb(255 240 160 / ${1 - bolt / 0.4})`, () => poly(c, [190, 560, 262, 560, 214, 700, 284, 700, 130, 960, 172, 760, 112, 760]));
    waves(c, t * 1.5, 1040, '#28508a', 44);
    c.save();
    rock(c, t, 1);
    limb(c, '#6b4428', 30, [540, 1250, 540, 430]);
    sail(c, t * 2.4, 540, 1);
    c.restore();
    c.beginPath();
    for (let i = 0; i < 46; i++) {
      const y = ((i * 131 + t * 1500) % 1500) - 60;
      const x = ((i * 197) % 1300) - y * 0.16;
      c.moveTo(x, y);
      c.lineTo(x - 13, y + 74);
    }
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.strokeStyle = 'rgb(170 205 255 / 0.5)';
    c.stroke();
  },
  ship_calm: (c, t) => {
    const a = t * 0.12;
    c.save();
    c.translate(850, 540);
    c.rotate(a);
    flat(c, '#ffb52e', () => { for (let i = 0; i < 10; i++) poly(c, [Math.cos((i / 10) * TAU - 0.14) * 112, Math.sin((i / 10) * TAU - 0.14) * 112, Math.cos((i / 10) * TAU) * 176, Math.sin((i / 10) * TAU) * 176, Math.cos((i / 10) * TAU + 0.14) * 112, Math.sin((i / 10) * TAU + 0.14) * 112]); });
    c.restore();
    shape(c, '#ffd84a', () => oval(c, 850, 540, 98), 8);
    waves(c, t, 1080, '#5bb4d8', 9);
    const y = 9 * Math.sin(t * 1.4);
    limb(c, '#6b4428', 30, [540, 1250 + y, 540, 430 + y]);
    sail(c, t, 540, 0);
    for (let i = 0; i < 9; i++) shape(c, ['#d8392f', '#ffffff', '#3d8f6a'][i % 3], () => poly(c, [40 + i * 116, 690 + 46 * Math.sin((i / 8) * Math.PI) + 5 * Math.sin(t * 4 + i), 118 + i * 116, 690 + 46 * Math.sin(((i + 0.7) / 8) * Math.PI) + 5 * Math.sin(t * 4 + i), 80 + i * 116, 770 + 46 * Math.sin((i / 8) * Math.PI) + 8 * Math.sin(t * 4 + i)]), 6);
  },
  gold_church: (c, t) => {
    flat(c, '#a8d8ea', () => c.rect(-300, -300, SF_WIDTH + 600, GROUND + 300));
    [[150, 560], [930, 560]].forEach(([x, y]) => (shape(c, '#f6ead2', () => c.rect(x - 74, y, 148, GROUND - y), 9), shape(c, '#c4553a', () => poly(c, [x - 98, y, x, y - 120, x + 98, y]), 9)));
    shape(c, '#f6ead2', () => poly(c, [226, GROUND, 226, 740, 540, 520, 854, 740, 854, GROUND]), 9);
    flat(c, '#e8b92e', () => (c.rect(530, 400, 20, 120), c.rect(496, 436, 88, 20)));
    shape(c, '#7fb6d8', () => oval(c, 540, 700, 62), 9);
    // Pilgrims queue on both sides.
    ([['queen', 60], ['peasant', 190], ['knight', 890], ['monk', 1020]] as const).forEach(([role, x], i) => mini(c, { role, expression: 'happy', action: i % 2 ? 'cheer' : 'clap', side: x < 540 ? 'left' : 'right', prop: 'none' }, x, GROUND - 24, 0.5, t + i * 0.5, 'gold_church'));
  },
  two_shrines: (c, t) => {
    // Left Bari, right Venice: two cities, one saint.
    flat(c, '#f3c98b', () => c.rect(-300, -300, 840, GROUND + 300));
    flat(c, '#9fd3ea', () => c.rect(540, -300, 900, GROUND + 300));
    shape(c, '#f6ead2', () => (poly(c, [50, GROUND, 50, 800, 270, 670, 490, 800, 490, GROUND]), c.rect(40, 640, 80, GROUND - 640), c.rect(420, 640, 80, GROUND - 640)), 9);
    shape(c, '#c4553a', () => (poly(c, [26, 640, 80, 570, 134, 640]), poly(c, [406, 640, 460, 570, 514, 640])), 8);
    flat(c, '#7a4d2b', () => (c.moveTo(200, GROUND), c.lineTo(200, 940), c.arc(270, 940, 70, Math.PI, 0), c.lineTo(340, GROUND)));
    shape(c, '#f7dfd4', () => c.rect(620, 850, 380, GROUND - 850), 9);
    [690, 810, 930].forEach((x, i) => (shape(c, '#6fa6b8', () => (c.moveTo(x - 64, 852), c.bezierCurveTo(x - 92, 730 - (i === 1 ? 50 : 0), x - 20, 720 - (i === 1 ? 50 : 0), x, 660 - (i === 1 ? 50 : 0)), c.bezierCurveTo(x + 20, 720 - (i === 1 ? 50 : 0), x + 92, 730 - (i === 1 ? 50 : 0), x + 64, 852), c.closePath()), 8), flat(c, '#a2543c', () => (c.moveTo(x - 40, GROUND), c.lineTo(x - 40, 990), c.arc(x, 990, 40, Math.PI, 0), c.lineTo(x + 40, GROUND)))));
    [585, 1040].forEach((x) => { shape(c, '#ffffff', () => c.roundRect(x - 13, 800, 26, GROUND - 800, 10), 7); for (let i = 0; i < 6; i++) flat(c, '#d8392f', () => poly(c, [x - 10, 830 + i * 80, x + 10, 806 + i * 80, x + 10, 840 + i * 80, x - 10, 864 + i * 80])); });
    [['BARI', 270, '#d8392f'], ['VENICE', 810, '#2f6db3']].forEach(([name, x, col], i) => {
      c.save();
      c.translate(+x, 520);
      c.rotate(0.03 * Math.sin(t * 1.8 + i));
      const pop = Math.max(0.01, spring((t - 0.15 - i * 0.5) / 0.35));
      c.scale(pop, pop);
      shape(c, col as string, () => c.roundRect(-190, -62, 380, 124, 24), 9);
      c.font = `800 84px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffffff';
      c.fillText(name as string, 0, 6);
      c.restore();
    });
  },
  wall_build: (c, t) => {
    SETTINGS.giant_land(c, t);
    stones(c, -260, 620, 3);
    stones(c, 620, 1340, 5);
    // Scaffolding, with a rope that swings.
    [600, 760, 920].forEach((x) => limb(c, '#8a5a34', 16, [x, GROUND, x, 690]));
    [820, 1010].forEach((y) => limb(c, '#a8703f', 16, [570, y, 960, y]));
    limb(c, '#c9a25c', 8, [840, 700, 840 + 20 * Math.sin(t * 1.6), 860]);
  },
  wall_gate: (c, t) => {
    flat(c, '#fff3b8', () => oval(c, 540, 860, 300));
    [[430, 380], [650, 460]].forEach(([x, h]) => {
      shape(c, '#e0b040', () => c.rect(x - 70, GROUND - h, 140, h), 7);
      shape(c, '#b9822a', () => poly(c, [x - 96, GROUND - h, x, GROUND - h - 130, x + 96, GROUND - h]), 7);
    });
    stones(c, -260, 330, 9);
    stones(c, 750, 1340, 9);
    // The hole where a gate should be, with an arrow in case somebody missed it.
    [330, 750].forEach((x) => shape(c, '#a7b1c4', () => c.roundRect(x - 34, 640, 68, GROUND - 640, 10), 8));
    shape(c, '#a7b1c4', () => (c.moveTo(280, 660), c.quadraticCurveTo(540, 380, 800, 660), c.lineTo(716, 700), c.quadraticCurveTo(540, 510, 364, 700), c.closePath()), 8);
    const y = 690 + 22 * Math.sin(t * 5);
    shape(c, '#d8392f', () => poly(c, [512, y, 568, y, 568, y + 90, 612, y + 90, 540, y + 170, 468, y + 90, 512, y + 90]), 8);
  },
  horse_meet: (c, t) => {
    night(c);
    flat(c, '#24406a', () => [90, 420, 760, 1060].forEach((x, i) => (c.moveTo(x + 330, GROUND), oval(c, x, GROUND, 330, 260 + i * 20))));
    [[-30, 1.25], [250, 0.85], [820, 0.9], [1110, 1.3]].forEach(([x, s]) => tree(c, x, s, '#1f5a52'));
    // Moonlight picks out exactly the wrong horse.
    flat(c, 'rgb(255 243 196 / 0.24)', () => poly(c, [820, 480, 900, 480, 1080, GROUND + 60, 480, GROUND + 60]));
    for (let i = 0; i < 16; i++) flat(c, `rgb(255 236 140 / ${0.45 + 0.45 * Math.sin(t * 2.4 + i * 1.9)})`, () => oval(c, ((i * 173) % 1060) + 26 * Math.sin(t * 0.7 + i), 720 + ((i * 97) % 520) + 18 * Math.sin(t * 0.9 + i * 2), 8));
  },
  horse_chase: (c, t) => {
    night(c);
    // Three layers at three speeds: the forest flies past.
    const strip = (speed: number, gap: number, draw: (x: number, i: number) => void) => {
      const n = Math.ceil(1900 / gap);
      const first = Math.floor((t * speed) / gap);
      for (let i = first; i <= first + n; i++) draw(i * gap - t * speed - 400, i);
    };
    strip(70, 420, (x, i) => flat(c, '#2b4a7c', () => oval(c, x, GROUND, 330, 230 + (((i * 7) % 5) + 5) % 5 * 24)));
    strip(230, 260, (x, i) => tree(c, x, 0.72 + (((i * 5) % 4) + 4) % 4 * 0.09, '#27605f'));
    strip(560, 520, (x, i) => tree(c, x, 1.25 + (((i * 3) % 3) + 3) % 3 * 0.12, '#1b4a48'));
  },
  horse_chase_man: (c, t) => {
    SETTINGS.horse_chase(c, t);
    // The builder never gives up. He never gets closer either.
    c.save();
    c.translate(130 + 22 * Math.sin(t * 0.9), 985);
    c.scale(0.44, 0.44);
    c.translate(0, -GROUND);
    const air = AIR;
    AIR = undefined;
    figure(c, { role: 'builder', expression: 'shocked', action: 'panic', side: 'left', prop: 'none' }, 0, 1, false, t, 'horse_chase_man', false);
    AIR = air;
    c.restore();
  },
  // Drawn by atlas(), which knows the places.
  map: () => {},
  stable: (c, t) => {
    flat(c, '#9a6236', () => c.rect(-300, -100, SF_WIDTH + 600, GROUND + 100));
    for (let x = -2; x < 11; x++) flat(c, '#7f4d28', () => c.rect(x * 124, -100, 9, GROUND + 100));
    shape(c, '#8fd0f5', () => c.roundRect(380, 540, 320, 270, 150), 12);
    ['#d8392f', '#f2cf3a', '#4f9a4c', '#2f6db3'].forEach((col, i) => {
      c.beginPath();
      c.arc(540, 830, 190 - i * 22, 1.12 * Math.PI, 1.88 * Math.PI);
      c.lineWidth = 23;
      c.strokeStyle = aired(col);
      c.stroke();
    });
    limb(c, '#6b4428', 16, [540, 548, 540, 804]);
    [-300, 700].forEach((x) => shape(c, '#6b4428', () => c.rect(x, 960, 680, 34), 7));
    [[130, 1], [950, -1]].forEach(([x, k]) => {
      limb(c, '#3a2a1c', 9, [x, 420, x + 14 * k * Math.sin(t * 1.5), 560]);
      shape(c, YELLOW, () => c.roundRect(x - 36 + 14 * k * Math.sin(t * 1.5), 556, 72, 98, 18), 8);
      flame(c, x + 14 * k * Math.sin(t * 1.5), 640, t, 0.9);
    });
    [[60, 210], [1010, 230]].forEach(([x, w]) => {
      solid(c, '#e8bd4a', () => (c.moveTo(x - w, GROUND), c.quadraticCurveTo(x - w * 0.6, 1130, x, 1120), c.quadraticCurveTo(x + w * 0.7, 1130, x + w, GROUND), c.closePath()), () => c.rect(x - w, 1240, w * 2, 80));
      for (let i = 0; i < 9; i++) limb(c, '#fbe08a', 7, [x - w * 0.6 + i * w * 0.15, 1240 - (i % 3) * 30, x - w * 0.5 + i * w * 0.15, 1205 - (i % 3) * 30]);
    });
  },
};

/** A small extra figure in the background. */
function mini(c: Ctx, f: SfFigure, x: number, y: number, size: number, t: number, setting: SfSetting) {
  const [air, cut] = [AIR, CUT];
  AIR = undefined;
  CUT = false;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.translate(0, -GROUND);
  figure(c, f, 0, 1, false, t, setting, false);
  c.restore();
  AIR = air;
  CUT = cut;
}

/** The three-cornered sail of a trading ship around 1087; torn in a storm. */
function sail(c: Ctx, t: number, x: number, torn: number) {
  const w = 16 * Math.sin(t * 1.7);
  const edge = (k: number) => [x - 330 + 640 * k, 900 - 440 * k] as const;
  shape(c, '#f4ead2', () => (c.moveTo(...edge(0)), c.lineTo(...edge(1)), c.quadraticCurveTo(x + 250 + w, 760, x + 190 + w, 960), c.quadraticCurveTo(x - 60 + w, 1010, ...edge(0)), c.closePath()), 9);
  flat(c, '#c4553a', () => [0.24, 0.5, 0.76].forEach((k) => {
    const [a, b] = edge(k - 0.05);
    const [d, e] = edge(k + 0.05);
    const low = 962 - 30 * k;
    poly(c, [a, b + 14, d, e + 14, x - 200 + 460 * k + 26 + w * k, low, x - 200 + 460 * k - 26 + w * k, low + 4]);
  }));
  if (torn) shape(c, '#33456e', () => (poly(c, [x + 60 + w, 700, x + 104 + w, 760, x + 78 + w, 800, x + 128 + w, 880, x + 40 + w, 820, x + 56 + w, 770]), poly(c, [x - 120 + w, 860, x - 84 + w, 900, x - 110 + w, 940, x - 150 + w, 900])), 6);
  limb(c, '#6b4428', 20, [...edge(-0.03), ...edge(1.03)]);
}

/** The ship and whoever stands on it move as one. */
function rock(c: Ctx, t: number, wild: number) {
  c.translate(540, 1300);
  c.rotate(0.05 * wild * Math.sin(t * 1.9));
  c.translate(-540, -1300 + 16 * wild * Math.sin(t * 2.6));
}

function hull(c: Ctx, from: number, to: number) {
  const mid = (from + to) / 2;
  solid(c, '#9a6236', () => (c.moveTo(from, 1160), c.quadraticCurveTo(mid, 1236, to, 1160), c.quadraticCurveTo(to - 70, 1500, mid, 1520), c.quadraticCurveTo(from + 70, 1500, from, 1160)), () => c.rect(from - 20, 1390, to - from + 40, 200));
  [0, 1].forEach((i) => {
    c.beginPath();
    c.moveTo(from + 26 + i * 22, 1250 + i * 80);
    c.quadraticCurveTo(mid, 1318 + i * 80, to - 26 - i * 22, 1250 + i * 80);
    c.lineWidth = 8;
    c.strokeStyle = '#6b4428';
    c.stroke();
  });
  c.beginPath();
  c.moveTo(from, 1160);
  c.quadraticCurveTo(mid, 1236, to, 1160);
  c.lineWidth = 30;
  c.lineCap = 'round';
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = 16;
  c.strokeStyle = '#e8b92e';
  c.stroke();
}

/** The marble tomb; open has no lid, with the bones in shining oil. */
function tomb(c: Ctx, t: number, x: number, w: number, state: 'whole' | 'broken' | 'open') {
  const l = x - w / 2;
  if (state === 'open') {
    shape(c, '#e8c83a', () => c.roundRect(l + 14, 1150, w - 28, 60, 20), 8);
    flat(c, '#fff3a0', () => [0.2, 0.5, 0.8].forEach((k, i) => (c.moveTo(l + w * k + 40, 1166), oval(c, l + w * k, 1166 + 3 * Math.sin(t * 3 + i), 40, 6))));
    [[0.12, -0.5], [0.86, 0.6], [0.7, -0.2]].forEach(([k, a], i) => {
      c.save();
      c.translate(l + w * k, 1140 + 7 * Math.sin(t * 2.6 + i * 2));
      c.rotate(a + 0.12 * Math.sin(t * 2 + i));
      c.scale(0.62, 0.62);
      bone(c);
      c.restore();
    });
  }
  solid(c, '#f1ece2', () => c.roundRect(l, 1190, w, 246, 16), () => c.rect(l - 20, 1350, w + 40, 100));
  for (let i = 0; i < 4; i++) shape(c, '#ddd3c2', () => (c.moveTo(l + w * (0.09 + i * 0.22), 1410), c.lineTo(l + w * (0.09 + i * 0.22), 1290), c.arc(l + w * (0.17 + i * 0.22), 1290, w * 0.08, Math.PI, 0), c.lineTo(l + w * (0.25 + i * 0.22), 1410), c.closePath()), 6);
  if (state === 'open') {
    // Pieces of the lid lie on the floor.
    [[l - 40, 1440, 0.3], [l + w + 30, 1450, -0.4], [l + w * 0.55, 1470, 0.1]].forEach(([px, py, a]) => (c.save(), c.translate(px, py), c.rotate(a), shape(c, '#e4dccb', () => poly(c, [-60, 16, -40, -30, 24, -38, 62, 6, 20, 30]), 7), c.restore()));
    return;
  }
  // Every blow makes the lid jump.
  const hit = state === 'broken' ? Math.exp(-((t * BLOWS) % 1) * 7) : 0;
  c.save();
  c.translate(x, 1168 - hit * 24);
  c.rotate(hit * 0.03);
  shape(c, '#fbf7ee', () => poly(c, [-w / 2 - 24, 30, -w / 2 + 10, -34, w / 2 - 10, -34, w / 2 + 24, 30]), 9);
  if (state === 'broken') {
    c.beginPath();
    [[60, -34, 34, -8, 72, 10, 48, 30], [72, 10, 112, -4, 150, 26], [34, -8, -30, 6, -76, -14, -120, 28]].forEach((p) => p.forEach((v, i) => i % 2 || (i ? c.lineTo(v, p[i + 1]) : c.moveTo(v, p[i + 1]))));
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.stroke();
    for (let i = 0; i < 9; i++) {
      const k = (t * BLOWS) % 1;
      flat(c, `rgb(251 247 238 / ${1 - k})`, () => poly(c, [80 + (i - 4) * 90 * k - 18, -60 - 260 * k * (1 - k) * (2 + (i % 3)), 80 + (i - 4) * 90 * k + 18, -74 - 260 * k * (1 - k) * (2 + (i % 3)), 80 + (i - 4) * 90 * k + 6, -34 - 260 * k * (1 - k) * (2 + (i % 3))]));
    }
  }
  c.restore();
}

function bone(c: Ctx) {
  shape(c, '#fffdf4', () => {
    c.roundRect(-66, -15, 132, 30, 10);
    [[-70, -17], [-70, 17], [70, -17], [70, 17]].forEach(([x, y]) => (c.moveTo(x + 23, y), oval(c, x, y, 23)));
  }, 8);
  flat(c, '#fffdf4', () => (c.rect(-74, -11, 148, 22), [[-70, -17], [-70, 17], [70, -17], [70, 17]].forEach(([x, y]) => (c.moveTo(x + 18, y), oval(c, x, y, 18)))));
}

/** A wall of big rough blocks, wavy at the end that is not finished. */
function stones(c: Ctx, from: number, to: number, rows: number) {
  for (let r = 0; r < rows; r++) {
    const y = GROUND - 78 * (r + 1);
    for (let x = from - (r % 2) * 66, i = 0; x < to - 20; x += 132, i++)
      shape(c, ['#8d99b0', '#9faabf', '#7f8ba3'][(i * 2 + r) % 3], () => c.roundRect(Math.max(from, x), y, Math.min(132, to - x, x + 132 - from), 78, 14), 6);
  }
  flat(c, '#f3f8ff', () => c.roundRect(from, GROUND - 78 * rows - 14, to - from, 26, 13));
}

/** An ocean liner seen from the side, middle of the waterline at (0,0). White is the hospital ship. */
function liner(c: Ctx, x: number, y: number, s: number, rot = 0, white = false, lit = false) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  [-210, -90, 30, 150].forEach((f) => {
    shape(c, white ? '#e0b45a' : '#d99a3c', () => poly(c, [f - 26, -190, f - 36, -330, f + 24, -330, f + 34, -190]), 7);
    if (!white) flat(c, '#1d1b24', () => poly(c, [f - 34, -330, f - 32, -296, f + 27, -296, f + 24, -330]));
  });
  shape(c, '#f4f1e8', () => c.rect(-330, -200, 640, 56), 7);
  shape(c, '#f4f1e8', () => c.rect(-400, -146, 790, 56), 7);
  shape(c, white ? '#f4f1e8' : '#24222c', () => (c.moveTo(-520, -100), c.lineTo(520, -100), c.quadraticCurveTo(500, 0, 470, 60), c.lineTo(-460, 60), c.quadraticCurveTo(-510, 0, -520, -100)), 8);
  flat(c, white ? '#3d8f6a' : '#b3372f', () => c.rect(-478, white ? -46 : 24, 960, white ? 22 : 30));
  if (white) [-300, 0, 300].forEach((k) => flat(c, '#d8392f', () => (c.rect(k - 12, -84, 24, 78), c.rect(k - 39, -57, 78, 24))));
  for (let i = 0; i < 12; i++) flat(c, lit ? '#ffe08a' : '#4a5a78', () => (oval(c, -360 + i * 62, -118, 9), c.moveTo(-290 + i * 50, -172), oval(c, -299 + i * 50, -172, 9)));
  c.restore();
}

/** A grey cargo ship from the side, middle of the waterline at (0,0). A look of -1 sails the other way. */
function freighter(c: Ctx, x: number, y: number, s: number, rot = 0, look = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  // Never exactly flat while it turns round.
  c.scale(s * (Math.abs(look) < 0.08 ? 0.08 : look), s);
  [-330, 300].forEach((m) => limb(c, '#8a6a3c', 16, [m, -90, m, -330]));
  [-330, 300].forEach((m) => limb(c, '#8a6a3c', 10, [m, -130, m + 110, -270]));
  shape(c, '#b3372f', () => poly(c, [-46, -230, -50, -350, 30, -350, 34, -230]), 8);
  flat(c, '#1d1b24', () => c.rect(-46, -346, 74, 30));
  shape(c, '#f4f1e8', () => c.rect(-130, -240, 250, 150), 8);
  flat(c, '#4a5a78', () => [-90, -30, 30, 80].forEach((k) => c.rect(k - 16, -206, 32, 34)));
  shape(c, '#6b7487', () => (c.moveTo(-500, -130), c.lineTo(-400, -90), c.lineTo(420, -90), c.lineTo(520, -140), c.quadraticCurveTo(490, 0, 440, 70), c.lineTo(-440, 70), c.quadraticCurveTo(-490, 0, -500, -130)), 9);
  flat(c, '#b3372f', () => c.rect(-452, 26, 900, 36));
  c.restore();
}

/** A patrol plane, middle at (0,0). It flies to the right, or to the left with a look of -1. */
function plane(c: Ctx, x: number, y: number, s: number, rot: number, look = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s * (Math.abs(look) < 0.08 ? 0.08 : look), s);
  shape(c, '#3f5f86', () => poly(c, [-190, -10, -230, -120, -170, -120, -110, -20]), 9);
  shape(c, '#5a7ea8', () => (c.moveTo(-220, -14), c.quadraticCurveTo(0, -84, 170, -40), c.quadraticCurveTo(220, 0, 170, 40), c.quadraticCurveTo(0, 60, -220, 14), c.closePath()), 9);
  shape(c, '#cfe6f5', () => c.roundRect(60, -66, 84, 40, 16), 7);
  shape(c, '#3f5f86', () => poly(c, [-70, 6, 70, 6, 10, 96, -90, 96]), 9);
  flat(c, '#f4f1e8', () => oval(c, -110, 0, 24));
  flat(c, 'rgb(255 255 255 / 0.6)', () => oval(c, 204, 0, 9, 92));
  c.restore();
}

/** The wooden raft with its deck; the figures stand on it. */
function raft(c: Ctx, t: number, x0 = 40, x1 = 1040, water = '#3f8fc0') {
  waves(c, t + 1, 1190, water, 10);
  solid(c, '#c08a52', () => poly(c, [x0 + 50, 1240, x1 - 50, 1240, x1, 1370, x0, 1370]), () => c.rect(x0 - 20, 1335, x1 - x0 + 40, 60));
  for (let i = 1; i < 6; i++) limb(c, '#8a5a34', 7, [x0 + 50 + ((x1 - x0 - 100) * i) / 6, 1246, x0 + ((x1 - x0) * i) / 6, 1364]);
  shape(c, '#8a5a34', () => c.roundRect(x0 - 16, 1362, x1 - x0 + 32, 62, 26));
}

/** Four poles with a piece of canvas: shade, and a way to catch rain. */
function canopy(c: Ctx, t: number) {
  [130, 950].forEach((x) => limb(c, '#8a5a34', 24, [x, 1290, x, 560]));
  const sag = 650 + 12 * Math.sin(t * 1.5);
  solid(c, '#f4e8c8', () => (c.moveTo(80, 520), c.lineTo(1000, 520), c.lineTo(1030, 590), c.quadraticCurveTo(540, sag + 50, 50, 590), c.closePath()), () => c.rect(40, 590, 1000, 90));
}

/** Water that moves, from one height down to the bottom of the picture. */
function waves(c: Ctx, t: number, y: number, col: string, size = 18) {
  flat(c, col, () => {
    c.moveTo(-400, SF_HEIGHT + 300);
    for (let x = -400; x <= SF_WIDTH + 400; x += 30) c.lineTo(x, y + size * Math.sin(x / 85 + t * 2.2 + y));
    c.lineTo(SF_WIDTH + 400, SF_HEIGHT + 300);
  });
}

/** Lies on its side with the head to the left, middle at (0,0). */
function salmon(c: Ctx, s: number) {
  c.save();
  c.scale(s, s);
  shape(c, '#e8765c', () => poly(c, [84, 0, 150, -46, 134, 0, 150, 46]), 8);
  shape(c, '#f08d72', () => (c.moveTo(-112, 0), c.quadraticCurveTo(-20, -70, 96, 0), c.quadraticCurveTo(-20, 70, -112, 0)), 8);
  flat(c, '#f9c3b0', () => (c.moveTo(-100, 8), c.quadraticCurveTo(-20, 62, 86, 6), c.quadraticCurveTo(-20, 26, -100, 8)));
  flat(c, INK, () => oval(c, -74, -8, 8));
  c.restore();
}

/** Rows of people who watch and move a little. */
function crowd(c: Ctx, t: number, rows: number) {
  for (let r = 0; r < rows; r++) {
    flat(c, r % 2 ? '#8a6a4a' : '#a07c55', () => c.rect(-200, 560 + r * 130, SF_WIDTH + 400, 130));
    for (let i = 0; i < 13; i++) {
      const y = 640 + r * 130 - 9 * Math.abs(Math.sin(t * 5 + i * 1.7 + r));
      flat(c, ['#b3372f', '#f4f1e8', '#2f6db3', YELLOW, '#3d8f6a'][(i + r * 2) % 5], () => c.roundRect(i * 92 - 40 + (r % 2) * 40, y, 60, 60, 20));
      flat(c, ['#f3c9a2', '#c98f5e', '#8f5c31'][(i + r) % 3], () => oval(c, i * 92 - 10 + (r % 2) * 40, y - 12, 24));
    }
  }
}

/** A dark sky with a moon, also in the looks that are drawn by day. */
function night(c: Ctx) {
  DARK = true;
  const air = AIR;
  AIR = undefined;
  flat(c, '#16244a', () => c.rect(-400, -400, SF_WIDTH + 800, GROUND + 400));
  flat(c, '#ffffff', () => {
    for (let i = 0; i < 24; i++) {
      const x = (i * 197) % 1080;
      const y = 60 + ((i * 131) % 560);
      c.moveTo(x + 4, y);
      oval(c, x, y, 4);
    }
  });
  flat(c, '#fff3c4', () => oval(c, 850, 470, 62));
  AIR = air;
}

/** The field between two trenches: snow, wire, and on the far side small Christmas trees with candles. */
function snowField(c: Ctx, t: number, dark: boolean) {
  if (dark) night(c);
  flat(c, dark ? '#51648f' : '#dfe9f3', () => (oval(c, 220, GROUND + 60, 700, 300), oval(c, 900, GROUND + 60, 640, 260)));
  for (let x = -1; x < 9; x++) shape(c, dark ? '#6d6652' : '#b89f70', () => oval(c, x * 140, 1010, 80, 32), 6);
  [150, 420, 690, 960].forEach((x, i) => {
    shape(c, dark ? '#2f6a4c' : '#3d8f6a', () => poly(c, [x - 52, 985, x, 830, x + 52, 985]), 6);
    [[-22, 960], [16, 925], [0, 880]].forEach(([dx, y], k) => flat(c, YELLOW, () => oval(c, x + dx, y, 8 + 2 * Math.sin(t * 6 + i + k))));
  });
  [40, 1040].forEach((x) => limb(c, '#5d4029', 16, [x, 1290, x + 10, 1120, x - 30, 1010]));
  c.beginPath();
  for (let x = -200; x < 1280; x += 64) (c.moveTo(x + 26, 1175), oval(c, x, 1175, 26, 20));
  c.lineWidth = 5;
  c.strokeStyle = dark ? '#aab6d0' : '#7b8599';
  c.stroke();
}

/** A tank made of air: it wobbles, and a seam and a valve give it away. */
function airTank(c: Ctx, x: number, y: number, s: number, t: number) {
  c.save();
  c.translate(x, y);
  c.scale(s * (1 + 0.025 * Math.sin(t * 4 + x)), s * (1 - 0.035 * Math.sin(t * 4 + x)));
  limb(c, '#5f7048', 26, [70, -178, 262, -200]);
  shape(c, '#6f8254', () => c.roundRect(-84, -236, 176, 112, 50));
  shape(c, '#7d9160', () => c.roundRect(-180, -146, 360, 92, 44));
  shape(c, '#454f38', () => c.roundRect(-196, -74, 392, 78, 39));
  [-132, -66, 0, 66, 132].forEach((w) => shape(c, '#7d9160', () => oval(c, w, -35, 24), 6));
  shape(c, YELLOW, () => c.roundRect(-206, -118, 30, 18, 6), 6);
  c.restore();
}

/** What stands in front of the figures; it gives depth. */
const FRONTS: Partial<Record<SfSetting, (c: Ctx, t: number) => void>> = {
  dung_heap: (c, t) => {
    solid(c, '#7a5226', () => (c.moveTo(-200, GROUND), c.quadraticCurveTo(60, 1190, 260, 1200), c.quadraticCurveTo(420, 1110, 560, 1180), c.quadraticCurveTo(760, 1110, 860, 1210), c.quadraticCurveTo(1040, 1200, 1280, GROUND), c.lineTo(1280, SF_HEIGHT + 100), c.lineTo(-200, SF_HEIGHT + 100), c.lineTo(-200, GROUND), c.closePath()), () => c.rect(-300, 1330, 1700, 700));
    for (let i = 0; i < 34; i++) {
      const x = -40 + ((i * 173) % 1160);
      const y = 1262 + ((i * 97) % 560);
      limb(c, '#e2bd5c', 7, [x, y, x + 46 - ((i * 29) % 92), y - 26]);
    }
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      const x = 250 + i * 290;
      c.moveTo(x, 1170);
      c.bezierCurveTo(x + 40 * Math.sin(t * 2 + i), 1110, x - 40 * Math.sin(t * 2 + i), 1060, x + 14, 1000);
      c.lineWidth = 12;
      c.lineCap = 'round';
      c.strokeStyle = 'rgb(160 200 80 / 0.5)';
      c.stroke();
    }
    flat(c, INK, () => [0, 1, 2, 3, 4].forEach((i) => {
      const x = 540 + 380 * Math.sin(t * (1.1 + i * 0.3) + i * 2);
      const y = 1010 + 90 * Math.cos(t * (2.3 + i * 0.4) + i);
      c.moveTo(x + 9, y);
      oval(c, x, y, 9);
    }));
  },
  chariot_race: (c, t) => {
    // Ten horses, because that is the joke: far more than the chariot needs.
    for (let i = 9; i >= 0; i--) {
      const x = 1040 - (i % 5) * 92 - (i > 4 ? 40 : 0);
      const y = (i > 4 ? 1290 : 1400) - 16 * Math.abs(Math.sin(t * 9 + i));
      const col = ['#a8703f', '#f3ede2', '#6b4428'][i % 3];
      [-34, 34].forEach((d, k) => limb(c, '#4a3020', 16, [x + d, y + 30, x + d + 26 * Math.sin(t * 14 + i + k * 2), y + 100]));
      shape(c, col, () => oval(c, x, y, 74, 46), 7);
      shape(c, col, () => poly(c, [x + 34, y - 6, x + 62, y - 104, x + 126, y - 84, x + 118, y - 52, x + 86, y - 50, x + 74, y + 14]), 7);
      flat(c, INK, () => oval(c, x + 84, y - 82, 6));
    }
    solid(c, '#c9a04a', () => (c.moveTo(230, 1130), c.quadraticCurveTo(430, 1080, 610, 1130), c.lineTo(580, 1390), c.lineTo(260, 1390), c.closePath()), () => c.rect(230, 1300, 400, 100));
    shape(c, '#7a4d2b', () => oval(c, 420, 1410, 92));
    shape(c, '#e2c07a', () => oval(c, 420, 1410, 66));
    for (let k = 0; k < 4; k++) {
      const [dx, dy] = [64 * Math.cos(t * 7 + k * 0.785), 64 * Math.sin(t * 7 + k * 0.785)];
      limb(c, '#7a4d2b', 12, [420 - dx, 1410 - dy, 420 + dx, 1410 + dy]);
    }
  },
  goat_cart: (c, t) => {
    const y = 8 * Math.sin(t * 9);
    solid(c, '#8a5a34', () => (c.moveTo(40, 1150 + y), c.quadraticCurveTo(520, 1215 + y, 1000, 1150 + y), c.lineTo(950, 1390 + y), c.lineTo(90, 1390 + y), c.closePath()), () => c.rect(40, 1310 + y, 960, 100));
    [180, 360, 540].forEach((x) => shape(c, YELLOW, () => oval(c, x, 1275 + y, 24), 6));
    [190, 480].forEach((x) => {
      shape(c, '#6b4428', () => oval(c, x, 1420, 84));
      shape(c, '#d9b46c', () => oval(c, x, 1420, 58));
      for (let k = 0; k < 4; k++) {
        const [dx, dy] = [56 * Math.cos(t * 6 + k * 0.785), 56 * Math.sin(t * 6 + k * 0.785)];
        limb(c, '#6b4428', 10, [x - dx, 1420 - dy, x + dx, 1420 + dy]);
      }
    });
    [[690, 1340, '#d9cfbd'], [860, 1380, '#f6f0e2']].forEach(([gx, gy, col], i) => {
      const x = +gx;
      const h = +gy - 18 * Math.abs(Math.sin(t * 8 + i));
      [-44, 44].forEach((d, k) => limb(c, '#8a7a62', 16, [x + d, h + 30, x + d + 28 * Math.sin(t * 13 + i + k * 2), h + 112]));
      shape(c, col as string, () => oval(c, x, h, 92, 56), 7);
      // Big curled horns and a little beard: a goat, never a horse.
      shape(c, col as string, () => oval(c, x + 106, h - 66, 50, 38, 0.35), 7);
      shape(c, col as string, () => poly(c, [x + 104, h - 34, x + 132, h - 32, x + 114, h + 14]), 6);
      limb(c, '#7a6248', 15, [x + 92, h - 98, x + 60, h - 190, x + 14, h - 126]);
      flat(c, INK, () => oval(c, x + 114, h - 74, 7));
    });
  },
  crypt: (c, t) => tomb(c, t, 540, 400, 'whole'),
  tomb_broken: (c, t) => tomb(c, t, 540, 400, 'broken'),
  tomb_open: (c, t) => tomb(c, t, 330, 540, 'open'),
  harbor_pull: (c, t) => {
    // Somebody holds the oar, and does not let go.
    const pull = 24 * Math.sin(t * 5);
    limb(c, '#c9a25c', 24, [700 + pull, 1230, 196 + pull, 1096]);
    shape(c, '#c9a25c', () => (c.save(), c.translate(180 + pull, 1092), c.rotate(0.26), c.roundRect(-110, -30, 130, 60, 26), c.restore()), 8);
    hull(c, 560 + pull * 0.4, 1330 + pull * 0.4);
    waves(c, t + 1, 1236, '#3f8fc0', 14);
    waves(c, t * 1.2, 1390, '#3580b0', 14);
  },
  ship_storm: (c, t) => {
    c.save();
    rock(c, t, 1);
    hull(c, 30, 1050);
    c.restore();
    waves(c, t * 1.6 + 1, 1420, '#1f4480', 40);
  },
  ship_calm: (c, t) => {
    c.save();
    c.translate(0, 9 * Math.sin(t * 1.4));
    hull(c, 30, 1050);
    c.restore();
    waves(c, t, 1430, '#3f9cc8', 12);
  },
  gold_church: (c, t) => {
    // Coins rain down on a heap that is already too big.
    const coin = (x: number, y: number, a: number) => shape(c, '#ffd23a', () => oval(c, x, y, 34 * Math.abs(Math.cos(a)) + 5, 34), 7);
    for (let i = 0; i < 9; i++) {
      const k = (t * 0.75 + i / 9) % 1;
      coin(180 + ((i * 283) % 740), 560 + 760 * k * k, t * 6 + i);
    }
    solid(c, '#f2b92a', () => (c.moveTo(150, 1450), c.quadraticCurveTo(330, 1290, 540, 1236), c.quadraticCurveTo(750, 1290, 930, 1450), c.closePath()), () => c.rect(150, 1390, 800, 80));
    for (let i = 0; i < 26; i++) {
      const x = 215 + ((i * 137) % 650);
      const top = 1262 + 0.0011 * (x - 540) ** 2;
      coin(x, Math.min(1440, top + ((i * 53) % 150)), 0.3 * (i % 4));
    }
  },
  two_shrines: (c, t) => {
    // One present, two owners.
    c.save();
    c.translate(540, 1330 - 26 * Math.abs(Math.sin(t * 3.2)));
    c.rotate(0.05 * Math.sin(t * 6.4));
    shape(c, '#3d8f6a', () => c.roundRect(-78, -64, 156, 134, 12), 9);
    shape(c, '#4fae82', () => c.roundRect(-90, -100, 180, 48, 10), 9);
    flat(c, '#ffd84a', () => c.rect(-15, -96, 30, 162));
    shape(c, '#ffd84a', () => [-1, 1].forEach((k) => (c.moveTo(0, -100), c.quadraticCurveTo(k * 40, -170, k * 72, -132), c.quadraticCurveTo(k * 60, -98, 0, -100))), 7);
    c.restore();
  },
  horse_chase: (c, t) => {
    // Grass and dust shoot past in front of the hooves.
    for (let i = 0; i < 9; i++) {
      const x = 1400 - ((i * 211 + t * 1150) % 1800);
      shape(c, '#2f7a5e', () => poly(c, [x - 46, 1440, x - 34, 1366, x - 8, 1420, x + 6, 1340, x + 22, 1420, x + 52, 1372, x + 58, 1440]), 6);
    }
  },
  horse_chase_man: (c, t) => FRONTS.horse_chase!(c, t),
  lifeboat: (c, t) => lifeboat(c, t, '#2f7fb0'),
  lifeboat_night: (c, t) => lifeboat(c, t, '#16305a'),
  propellers: (c, t) => lifeboat(c, t, '#2f7fb0'),
  sinking_ship: (c, t) => {
    // They are in the water up to the chest.
    waves(c, t, 1130, '#2f7fb0');
    waves(c, t + 1.4, 1230, '#276f9e');
  },
  cargo_sinking: (c, t) => FRONTS.sinking_ship!(c, t),
  raft: (c, t) => waves(c, t, 1400, '#2f7fb0', 12),
  raft_ship: (c, t) => FRONTS.raft!(c, t),
  raft_fish: (c, t) => FRONTS.raft!(c, t),
  raft_plane: (c, t) => FRONTS.raft!(c, t),
  raft_sunset: (c, t) => waves(c, t, 1400, '#43305a', 12),
  raft_rescue: (c, t) => {
    solid(c, '#3d8f7a', () => (c.moveTo(560, 1110), c.quadraticCurveTo(860, 1190, 1260, 1080), c.lineTo(1260, 1450), c.lineTo(700, 1450), c.quadraticCurveTo(590, 1330, 560, 1110)), () => c.rect(540, 1330, 800, 200));
    limb(c, YELLOW, 18, [590, 1196, 860, 1246, 1260, 1170]);
    FRONTS.raft!(c, t);
  },
  feast_hall: (c) => {
    solid(c, '#a06a3a', () => c.roundRect(-60, 1232, 1200, 62, 14), () => c.rect(-60, 1268, 1200, 40));
    solid(c, '#7a4d2b', () => c.rect(-60, 1294, 1200, 150), () => c.rect(-60, 1294, 1200, 40));
    // The roast ox, horns and all.
    shape(c, '#d9dee8', () => oval(c, 540, 1238, 190, 24), 7);
    solid(c, '#a8582a', () => oval(c, 550, 1178, 136, 58), () => oval(c, 550, 1222, 150, 40));
    limb(c, '#f4ead2', 15, [668, 1160, 730, 1120]);
    shape(c, '#a8582a', () => oval(c, 410, 1162, 50, 42), 7);
    [-1, 1].forEach((k) => limb(c, '#f4ead2', 14, [410 + k * 30, 1130, 410 + k * 78, 1124, 410 + k * 70, 1080]));
    [[130, 1220], [940, 1220]].forEach(([x, y]) => {
      shape(c, '#d9dee8', () => oval(c, x, y + 18, 110, 18), 6);
      [0, 1].forEach((i) => {
        c.save();
        c.translate(x - 10 + i * 24, y - i * 24);
        salmon(c, 0.62);
        c.restore();
      });
    });
  },
  trench_night: (c, t) => FRONTS.trench!(c, t),
  trench: (c) => {
    for (let x = -1; x < 8; x++) shape(c, '#a58c5f', () => oval(c, x * 170, 1440, 100, 42));
    for (let x = -1; x < 8; x++) shape(c, '#b89f70', () => oval(c, x * 170 + 85, 1500, 100, 42));
  },
  longship: (c, t) => {
    const y = 10 * Math.sin(t * 1.6);
    solid(c, '#8a5a34', () => (c.moveTo(-40, 1190 + y), c.quadraticCurveTo(540, 1290 + y, 1120, 1190 + y), c.quadraticCurveTo(1010, 1520 + y, 540, 1530 + y), c.quadraticCurveTo(70, 1520 + y, -40, 1190 + y)), () => c.rect(-60, 1400 + y, 1240, 200));
    [130, 335, 540, 745, 950].forEach((x, i) => {
      const cy = 1290 + y + 26 - Math.abs(x - 540) * 0.08;
      shape(c, i % 2 ? '#b3372f' : '#2f6db3', () => oval(c, x, cy, 76));
      shape(c, YELLOW, () => oval(c, x, cy, 22), 7);
    });
    flat(c, '#1f4a70', () => {
      c.moveTo(-200, SF_HEIGHT + 200);
      for (let x = -200; x <= SF_WIDTH + 200; x += 30) c.lineTo(x, 1500 + 18 * Math.sin(x / 80 + t * 3));
      c.lineTo(SF_WIDTH + 200, SF_HEIGHT + 200);
    });
  },
  office: (c, t) => {
    solid(c, '#8a5a34', () => c.roundRect(60, 1150, 960, 60, 12), () => c.rect(0, 1186, 1100, 40));
    solid(c, '#6b4428', () => c.rect(110, 1210, 860, 130), () => c.rect(110, 1210, 860, 34));
    [[470, 0.05], [560, -0.08], [520, 0.02]].forEach(([x, r], i) => {
      c.save();
      c.translate(x, 1142 - i * 13);
      c.rotate(r);
      shape(c, '#f4e8c8', () => c.roundRect(-90, -9, 180, 18, 4), 6);
      c.restore();
    });
    shape(c, '#f4e8c8', () => c.roundRect(170, 1050, 44, 102, 6));
    flame(c, 192, 1046, t, 1.3);
    shape(c, '#22344a', () => c.roundRect(824, 1096, 56, 56, 10));
    shape(c, '#fff', () => (c.moveTo(850, 1100), c.quadraticCurveTo(850 + 6 * Math.sin(t * 2), 1010, 910, 970), c.quadraticCurveTo(910, 1050, 858, 1100), c.closePath()), 6);
  },
};
/** Figures stand in it. */
function lifeboat(c: Ctx, t: number, water: string) {
  const y = 9 * Math.sin(t * 1.7);
  solid(c, '#f4f1e8', () => (c.moveTo(-30, 1110 + y), c.quadraticCurveTo(540, 1240 + y, 1110, 1110 + y), c.quadraticCurveTo(1040, 1400 + y, 860, 1450 + y), c.lineTo(220, 1450 + y), c.quadraticCurveTo(40, 1400 + y, -30, 1110 + y)), () => c.rect(-60, 1330 + y, 1240, 200));
  c.beginPath();
  c.moveTo(-10, 1190 + y);
  c.quadraticCurveTo(540, 1320 + y, 1090, 1190 + y);
  c.lineWidth = 20;
  c.strokeStyle = aired('#9a6a3c');
  c.stroke();
  waves(c, t, 1410, water);
}

const AFLOAT = new Set<SfSetting>(['map', 'harbor_pull', 'ship_storm', 'ship_calm', 'sea', 'longship', 'falling', 'lifeboat', 'lifeboat_night', 'sinking_ship', 'propellers', 'cargo_sinking', 'raft', 'raft_ship', 'raft_fish', 'raft_plane', 'raft_sunset', 'raft_rescue']);
const OUTSIDE = new Set<SfSetting>(['shore_night', 'ship_deck', 'ship_rammed', 'iceberg_night', 'castle', 'village', 'battlefield', 'market', 'forest', 'desert', 'egypt', 'dung_heap', 'road', 'street', 'trench', 'arena', 'tank_camp', 'pirate_ship', 'island', 'speaker_truck', 'theater', 'chariot_race', 'no_mans_land', 'no_mans_night', 'trench_night', 'asgard', 'giant_land', 'goat_cart', 'price_sky', 'wall_build', 'wall_gate', 'horse_meet', 'horse_chase', 'horse_chase_man', 'gold_church']);
const FLOOR: Partial<Record<SfSetting, string>> = { prison_cell: '#6f757c', shore_night: '#5f6474', gold_church: '#e6cfa0', crypt: '#a8744c', tomb_broken: '#a8744c', tomb_open: '#a8744c', two_shrines: '#e6cfa0', battlefield: '#5a3b30', market: '#4a4058', dung_heap: '#4a3218', desert: '#8a6a38', egypt: '#8a6a38', forest: '#1f4a3a', road: '#3a5a3e', castle: '#2c4a4a', village: '#31503f', tavern: '#6b4428', office: '#5d3d28', window: '#6b3f38', throne_room: '#6a2a48', courtroom: '#5d4438', rome: '#6a5a68', trench: '#5d4029', arena: '#c49a5e', temple: '#b8b0a0', tank_camp: '#3f5236', pirate_ship: '#7a4d2b', island: '#d9b46c', speaker_truck: '#3f5236', theater: '#d8c49a', chariot_race: '#c49a5e', no_mans_land: '#e6eef6', no_mans_night: '#7f90b5', trench_night: '#5d4029', asgard: '#e9d9a6', giant_land: '#dfe9f3', goat_cart: '#dfe9f3', feast_hall: '#6b4428', giant_throne: '#7fa9c6', navy_office: '#8f9bb0', ship_deck: '#b98550', ship_rammed: '#b98550', iceberg_night: '#7a5a3c', ship_cabin: '#7d2f36', price_sky: '#e9d9a6', wall_build: '#dfe9f3', wall_gate: '#cfe0c0', horse_meet: '#2f6a5a', horse_chase: '#2f6a5a', horse_chase_man: '#2f6a5a', stable: '#c99a55' };
/** A little colour of its own for every kind of place. */
const TINT: Partial<Record<SfSetting, string>> = { prison_cell: '#27324a', shore_night: '#16244a', gold_church: '#3a6ea0', harbor_pull: '#3a6ea0', ship_storm: '#16244a', ship_calm: '#3a6ea0', two_shrines: '#3a6ea0', crypt: '#2b1d18', tomb_broken: '#2b1d18', tomb_open: '#2b1d18', castle: '#1b2547', throne_room: '#38173a', village: '#1c2a45', church: '#1b2150', battlefield: '#3b1f22', market: '#2c2348', courtroom: '#2d2030', street: '#1a2a48', forest: '#12302e', sea: '#15304f', desert: '#40291a', rome: '#33244a', egypt: '#40291f', laboratory: '#1b2c33', dung_heap: '#1a2a4a', road: '#1b2f55', trench: '#26364f', longship: '#1f4468', arena: '#3a6ea0', temple: '#3f78ab', tank_camp: '#22364a', pirate_ship: '#1f4468', island: '#2a5f86', speaker_truck: '#22364a', theater: '#33244a', chariot_race: '#3a6ea0', no_mans_land: '#6f94b8', no_mans_night: '#16244a', trench_night: '#16244a', asgard: '#3a6ea0', giant_land: '#2d4a70', goat_cart: '#2d4a70', feast_hall: '#2b1d18', giant_throne: '#1b2f48', ship_deck: '#2a5f86', ship_rammed: '#2a5f86', iceberg_night: '#16244a', lifeboat: '#2a5f86', lifeboat_night: '#16244a', price_sky: '#3a6ea0', wall_build: '#2d4a70', wall_gate: '#3a6ea0', horse_meet: '#16244a', horse_chase: '#16244a', horse_chase_man: '#16244a', stable: '#2b1d18', sinking_ship: '#2a5f86', propellers: '#2a5f86' };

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
  /** Smaller while flying away; 0 is gone. */
  size: number;
}

/** Extra moves the drawing adds by itself, so nobody repeats one gesture for a whole scene. */
type Move = SfAction | 'explain' | 'glance' | 'grab' | 'lean' | 'bend' | 'recoil';

/** These happen once, so both figures start them on the cut. */
const ONCE = new Set<Move>(['fall', 'thrown', 'sneak']);
const LAND = 0.5;

function poseOf(action: Move, t: number, setting: SfSetting): Pose {
  const s = (hz: number, phase = 0) => Math.sin(TAU * hz * t + phase);
  const p: Pose = { x: 0, y: 0, rot: 0.015 * s(0.6), left: 0.35, right: 0.35, step: 0, stretch: 1 + 0.02 * s(1.1), mouth: 0, size: 1 };
  if (setting === 'falling') {
    const calm = !['fall', 'panic', 'thrown'].includes(action);
    return { ...p, x: 46 * s(0.45), y: -30 + 36 * s(0.7), rot: calm ? 0.16 * s(0.5) : -0.35 + 0.55 * s(0.42), left: calm ? 2.2 + 0.15 * s(1) : 2.2 + 0.6 * s(1.7), right: calm ? 1.5 + 0.2 * s(0.9) : 2.2 + 0.6 * s(1.5, 1), step: calm ? 14 * s(0.7) : 62 * s(1.4), mouth: calm ? 0.4 + 0.4 * s(2.6) : 1 };
  }
  switch (action) {
    case 'thrown': {
      if (t < 0.45) return { ...p, y: -Math.sin((t / 0.45) * Math.PI * 0.5) * 60, stretch: 1.06, rot: -0.2 * (t / 0.45), left: 2.6 + 0.4 * s(2.4), right: 2.6 - 0.4 * s(2.4), step: 50 * s(2.4), mouth: 1 };
      const u = (t - 0.45) / 0.75;
      return { ...p, y: -60, rot: -0.2 - u * 7, left: 2.6, right: 2.4, step: 60 * s(2.4), mouth: 1, size: u >= 1 ? 0 : 1 - 0.8 * u };
    }
    case 'push':
      return { ...p, x: 34 + 44 * s(0.9), left: -1.35, right: 1.5, rot: 0.16 + 0.05 * s(0.9), step: 34, mouth: 0.5 };
    case 'bow':
      return { ...p, rot: 0.24 + 0.24 * s(0.55, -1), left: -0.7, right: 0.9, stretch: 0.98 };
    case 'sneak':
      return { ...p, x: -110 + Math.min(220, t * 70), y: 0, stretch: 0.9 + 0.03 * s(1.2), step: 40 * s(1.2), left: 1.2 + 0.2 * s(1.2), right: 1.2 - 0.2 * s(1.2), rot: 0.14 };
    case 'cry':
      return { ...p, left: 2.75, right: 2.75, rot: 0.06 * s(0.7), stretch: 0.97 + 0.025 * s(1.6), mouth: 0.75 + 0.2 * s(1.6) };
    case 'talk':
      return { ...p, right: 1.5 + 0.35 * s(0.9), left: 0.6 + 0.2 * s(0.6), mouth: speak(t), rot: 0.045 * s(0.6) };
    case 'walk':
      return { ...p, x: -70 + Math.min(140, t * 60), y: -Math.abs(s(1.4)) * 14, step: s(1.4) * 46, left: 0.4 + 0.4 * s(1.4), right: 0.4 - 0.4 * s(1.4), rot: 0.04 * s(1.4) };
    case 'run':
      return { ...p, x: -90 + Math.min(180, t * 90), y: -Math.abs(s(2.6)) * 34, step: s(2.6) * 80, left: 1.1 + 0.7 * s(2.6), right: 1.1 - 0.7 * s(2.6), rot: 0.13 };
    case 'jump': {
      const h = Math.abs(s(0.9));
      return { ...p, y: -h * 120, left: 1.4 + h, right: 1.4 + h, stretch: 0.94 + h * 0.1 };
    }
    case 'point':
      return { ...p, x: 14 + 8 * s(0.7), right: 1.72 + 0.09 * s(1.1), rot: 0.07, step: 22, mouth: speak(t) };
    case 'wave':
      return { ...p, right: 2.6 + 0.4 * s(1.5), rot: 0.05 * s(0.75) };
    case 'panic':
      return { ...p, x: 46 * s(0.7), y: -Math.abs(s(1.4)) * 26, left: 2.5 + 0.6 * s(1.4), right: 2.5 - 0.6 * s(1.4), step: 40 * s(1.4), rot: 0.08 * s(0.7), mouth: 0.8 };
    case 'dance':
      return { ...p, x: 34 * s(1), y: -Math.abs(s(2)) * 30, left: 1.7 + 0.9 * s(1), right: 1.7 - 0.9 * s(1), rot: 0.12 * s(1), step: 30 * s(1) };
    case 'fall':
      // Drops in, flattens on impact, and sits there wobbling.
      if (t < LAND) return { ...p, y: -330 * (1 - (t / LAND) ** 2), rot: 0.5 * (1 - t / LAND), left: 2.6, right: 2.6, step: 60 * s(4), stretch: 1.08, mouth: 1 };
      return { ...p, y: 16, rot: 0.1 * s(0.7), left: 0.9 + 0.1 * s(1), right: 0.9 - 0.1 * s(1), step: 78, stretch: 0.93 - 0.3 * Math.exp(-(t - LAND) * 7) * Math.cos((t - LAND) * 18), mouth: t < LAND + 0.3 ? 1 : 0 };
    case 'think':
      return { ...p, right: 2.45, rot: 0.06 + 0.02 * s(0.7) };
    case 'fight':
      return { ...p, x: 24 * s(1.2), right: 1.7 + 0.9 * s(1.2), left: 1 + 0.3 * s(1.2, 1), rot: 0.09 * s(1.2), step: 26 };
    case 'laugh':
      return { ...p, y: -Math.abs(s(1.1)) * 16, rot: -0.1 + 0.03 * s(1.1), left: 0.9, right: 0.9, mouth: 0.7 + 0.3 * s(2.2), stretch: 1 + 0.03 * s(2.2) };
    case 'clap':
      return { ...p, left: -0.36 - 0.27 * s(1.8), right: -0.36 - 0.27 * s(1.8), rot: 0.04 * s(0.9), stretch: 1 + 0.015 * s(1.8) };
    case 'shrug':
      return { ...p, left: 1.72 + 0.1 * s(0.8), right: 1.72 + 0.1 * s(0.8), rot: 0.09, stretch: 1.05 + 0.02 * s(0.8), mouth: 0.3 * speak(t) };
    case 'facepalm':
      return { ...p, right: Math.PI + 0.46, left: 0.25, rot: 0.1 + 0.05 * s(0.5), stretch: 0.97 };
    case 'cheer':
      return { ...p, y: -Math.abs(s(0.9)) * 70, left: 2.7 + 0.25 * s(1.8), right: 2.7 - 0.25 * s(1.8), stretch: 0.97 + Math.abs(s(0.9)) * 0.08, mouth: 0.9 };
    case 'sleep':
      return { ...p, rot: 0.13 + 0.03 * s(0.3), stretch: 0.96 + 0.04 * s(0.3), left: 0.15, right: 0.15, mouth: 0.26 + 0.12 * s(0.3) };
    case 'hide':
      return { ...p, left: Math.PI + 0.33, right: Math.PI + 0.33 - 0.22 * Math.max(0, s(0.45)), rot: 0.04 * s(0.45), stretch: 0.93 };
    case 'play_dead':
      // Flat on the back, as stiff as a board.
      return { ...p, x: -40, y: 180, rot: Math.PI / 2, left: 0.12, right: 0.12, stretch: 1 };
    case 'explain':
      return { ...p, left: 1.45 + 0.3 * s(0.8), right: 1.35 - 0.3 * s(0.8), rot: -0.05 + 0.04 * s(0.8), mouth: speak(t) };
    case 'glance':
      return { ...p, x: 16, rot: 0.12, left: 0.2, right: 0.7 };
    case 'grab':
      return { ...p, x: 10 * s(0.8), left: 2.75, right: 2.75, rot: 0.1 * s(0.8), stretch: 0.94, mouth: 0.9 };
    case 'lean':
      return { ...p, x: 46, right: 1.62 + 0.07 * s(1.2), left: 0.9, rot: 0.17, step: 34, mouth: speak(t) };
    case 'bend':
      return { ...p, y: -Math.abs(s(1.1)) * 8, rot: 0.24 + 0.03 * s(1.1), left: -0.45, right: -0.45, mouth: 0.8 + 0.2 * s(2.2) };
    case 'recoil':
      return { ...p, x: -34, rot: -0.15, left: 1.9, right: 1.9, stretch: 1.05, mouth: 1 };
    default:
      return p;
  }
}

/** Two rhythms through each other look like words, one looks like chewing. */
const speak = (t: number) => Math.max(0.12, 0.5 + 0.3 * Math.sin(TAU * 2.7 * t) + 0.28 * Math.sin(TAU * 1.7 * t + 1));

/** What one action turns into while the scene goes on. */
const VARY: Partial<Record<SfAction, Move[]>> = {
  idle: ['idle', 'glance'],
  talk: ['talk', 'explain', 'talk', 'lean'],
  point: ['point', 'lean'],
  panic: ['recoil', 'panic', 'grab'],
  think: ['think', 'glance'],
  laugh: ['laugh', 'bend'],
  shrug: ['shrug', 'glance'],
  cheer: ['cheer', 'clap'],
};
const BEAT = 1.7;
const ease = (k: number) => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
};
/** Goes a little too far and comes back: that makes a drawing feel alive. */
const spring = (k: number) => (k >= 1 ? 1 : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2);
const between = (a: Pose, b: Pose, k: number): Pose => Object.fromEntries(Object.keys(a).map((n) => [n, a[n as keyof Pose] + (b[n as keyof Pose] - a[n as keyof Pose]) * k])) as unknown as Pose;

/** A mallet goes up slowly and comes down fast; the stone under it breaks at the same moment. */
const BLOWS = 1.25;
const swings = (f: SfFigure) => f.prop === 'mallet' && f.action === 'fight';
const lifted = (t: number) => {
  const k = (t * BLOWS) % 1;
  return k < 0.1 ? 0 : k < 0.72 ? ease((k - 0.1) / 0.62) : 1 - ((k - 0.72) / 0.28) ** 2;
};

/** The pose at a moment: moves flow into each other instead of jumping. */
function poseAt(f: SfFigure, t: number, setting: SfSetting): Pose {
  const moves = setting === 'falling' || ONCE.has(f.action) ? undefined : VARY[f.action];
  let p: Pose;
  if (!moves) p = poseOf(f.action, t, setting);
  else {
    // Panic starts with a short jump back; the other moves take their time.
    const first = moves[0] === 'recoil' ? 0.6 : BEAT;
    const n = t < first ? 0 : 1 + Math.floor((t - first) / BEAT);
    const since = n ? t - first - (n - 1) * BEAT : t;
    const move = (i: number): Move => (moves[0] === 'recoil' ? (i ? moves[1 + ((i - 1) % (moves.length - 1))] : 'recoil') : moves[i % moves.length]);
    p = poseOf(move(n), t, setting);
    if (n && since < 0.36) p = between(poseOf(move(n - 1), t, setting), p, spring(since / 0.36));
  }
  if (swings(f)) return { ...p, x: 0, right: 1.9 + 0.95 * lifted(t), left: 0.5 + 0.7 * lifted(t), rot: 0.13 - 0.24 * lifted(t), step: 30 };
  return f.prop === 'chains' && f.action !== 'cheer' ? { ...p, left: -0.36, right: -0.36 } : p;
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
  clerk: { body: '#3b7a86', trim: '#1d434b' },
  noble: { body: '#6a3487', trim: '#d9a83c' },
  angel: { body: '#f4f1e8', trim: '#ffe48a' },
  greek: { body: '#f4f1e8', trim: '#2f6db3' },
  general: { body: '#5d6b48', trim: '#3a4230' },
  trooper: { body: '#77805a', trim: '#4a4f38' },
  pig: { body: '#8a6a3c', trim: '#5d4526', skin: '#f2a0ac' },
  caesar: { body: '#fbf8f0', trim: '#8e2f7c' },
  artist: { body: '#77805a', trim: '#4a4f38' },
  cyclist: { body: '#f4f1e8', trim: '#2b4c8c' },
  nero: { body: '#8e2f7c', trim: '#e8b92e' },
  officer: { body: '#a88a58', trim: '#6b5230' },
  german: { body: '#7f8a94', trim: '#4a525b' },
  longhair: { body: '#7f8a94', trim: '#4a525b' },
  thor: { body: '#3f6f8f', trim: '#7a4d2b' },
  bride: { body: '#fbf8f2', trim: '#e8b92e' },
  loki: { body: '#3d8f7a', trim: '#f4f1e8' },
  freyja: { body: '#c94f7c', trim: '#e8b92e' },
  giant: { body: '#6a5442', trim: '#43352a', skin: '#a9c3d6' },
  violet: { body: '#2f4a7a', trim: '#f4f1e8' },
  captain: { body: '#2b3550', trim: '#1d2438' },
  castaway: { body: '#fbf8f0', trim: '#3f6f9f' },
  trickster: { body: '#3d8f7a', trim: '#2a2230' },
  builder: { body: '#7d6a8f', trim: '#4e4060' },
  sailor: { body: '#2f8f8a', trim: '#5a3b22' },
  saint: { body: '#c62f2f', trim: '#fff8ea' },
  mare: { body: '#f6efe2', trim: '#2a2230' },
  stallion: { body: '#a35a2a', trim: '#2b1a12' },
  foal: { body: '#aab4c4', trim: '#5d667a' },
  chicken: { body: '#f6f0e2', trim: '#ddd2b8', skin: '#f6f0e2' },
  gull: { body: '#aebccb', trim: '#7f8fa3', skin: '#ffffff' },
  cow: { body: '#7c8a5a', trim: '#4e5a34', skin: '#f3ede2' },
  horse: { body: '#4f6b75', trim: '#33474e', skin: '#a8703f' },
  dog: { body: '#a8452f', trim: '#6d2a1c', skin: '#d9a566' },
  cat: { body: '#7a3c9e', trim: '#4d2566', skin: '#f0a04b' },
  rat: { body: '#5a5366', trim: '#3a3544', skin: '#a9a3b5' },
};
/** A giant towers over the others, the bride is broad for a bride. */
const BUILD: Partial<Record<SfRole, number>> = { giant: 1.17, thor: 1.06, bride: 1.06, builder: 1.05, stallion: 1.08, mare: 0.96, foal: 0.84 };
const ANIMALS = new Set<SfRole>(['pig', 'chicken', 'gull', 'cow', 'horse', 'dog', 'cat', 'rat']);

/** Something stands between two figures here, so they are smaller and further apart. */
const WIDE: Partial<Record<SfSetting, number>> = { gold_church: 0.94, crypt: 0.9, tomb_broken: 0.88, tomb_open: 0.92, harbor_pull: 0.88, two_shrines: 0.86, ship_storm: 0.94, ship_calm: 0.94 };

/** Drawn from the side, on four legs. The foal has more. */
const QUADS = new Set<SfRole>(['mare', 'stallion', 'foal']);
const BIRDS = new Set<SfRole>(['chicken', 'gull']);

/** Behind the head: hair, ears, veils. Head centre is (0,0), radius 130. */
function backOfHead(c: Ctx, role: SfRole, skin: string) {
  const ears = (x: number, y: number, rx: number, ry: number, rot: number, col = skin) => [-1, 1].forEach((k) => shape(c, col, () => oval(c, x * k, y, rx, ry, rot * k)));
  if (role === 'queen') shape(c, '#c9672c', () => c.roundRect(-150, -100, 300, 290, 110));
  if (role === 'judge') shape(c, '#eceaf2', () => [-1, 1].forEach((k) => [0, 1, 2].forEach((i) => (c.moveTo(k * 128 + 40, -10 + i * 62), oval(c, k * 128, -10 + i * 62, 40)))));
  if (role === 'pharaoh') shape(c, '#2f6db3', () => poly(c, [-130, -90, 130, -90, 190, 150, 110, 150, 90, 0, -90, 0, -110, 150, -190, 150]));
  if (role === 'longhair') shape(c, '#d9a83c', () => c.roundRect(-150, -110, 300, 260, 100));
  if (role === 'thor' || role === 'bride') shape(c, '#c4481f', () => poly(c, [-120, -70, -186, -58, -146, -10, -190, 40, -140, 66, -160, 130, -90, 120, 90, 120, 160, 130, 140, 66, 190, 40, 146, -10, 186, -58, 120, -70]));
  if (role === 'bride') shape(c, '#ffffff', () => (c.moveTo(0, -178), c.quadraticCurveTo(-190, -170, -206, 60), c.quadraticCurveTo(-216, 220, -250, 300), c.lineTo(250, 300), c.quadraticCurveTo(216, 220, 206, 60), c.quadraticCurveTo(190, -170, 0, -178)));
  if (role === 'loki' || role === 'trickster') shape(c, '#2a2230', () => c.roundRect(-150, -110, 300, 250, 90));
  if (role === 'freyja') (shape(c, '#e6bb4a', () => c.roundRect(-152, -112, 304, 240, 110)), [-1, 1].forEach((k) => [0, 1, 2, 3].forEach((i) => shape(c, '#e6bb4a', () => oval(c, k * 138, 110 + i * 46, 34 - i * 3, 30)))));
  // Thick hair: it saved her skull, she joked.
  if (role === 'violet') shape(c, '#8a4a24', () => (c.roundRect(-162, -124, 324, 258, 120), c.moveTo(66, -170), oval(c, 0, -170, 66, 54)));
  if (role === 'saint') {
    // A halo: he has been dead for a while.
    c.beginPath();
    oval(c, 0, -30, 178);
    c.lineWidth = 18;
    c.strokeStyle = '#ffd84a';
    c.stroke();
    shape(c, '#ffffff', () => c.roundRect(-150, -90, 300, 220, 90));
  }
  if (role === 'sailor') shape(c, '#3a2418', () => c.roundRect(-144, -90, 288, 170, 70));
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
    case 'clerk':
      shape(c, '#7a4a26', () => (c.moveTo(-136, 6), c.quadraticCurveTo(-150, -160, 0, -158), c.quadraticCurveTo(150, -160, 136, 6), c.quadraticCurveTo(112, -60, 30, -84), c.quadraticCurveTo(-50, -60, -110, -62), c.closePath()));
      shape(c, '#fff', () => (c.moveTo(118, -40), c.quadraticCurveTo(130, -170, 206, -226), c.quadraticCurveTo(214, -120, 136, -30), c.closePath()), 7);
      break;
    case 'noble':
      shape(c, '#2f2140', () => (oval(c, 0, -84, 196, 32), c.moveTo(-96, -90), c.quadraticCurveTo(-100, -196, 0, -196), c.quadraticCurveTo(100, -196, 96, -90), c.closePath()));
      shape(c, '#d8392f', () => (c.moveTo(60, -110), c.quadraticCurveTo(110, -270, 236, -216), c.quadraticCurveTo(170, -140, 60, -110)));
      shape(c, '#3a2418', () => (c.moveTo(-34, 98), c.lineTo(34, 98), c.lineTo(0, 176), c.closePath()));
      shape(c, '#3a2418', () => [-1, 1].forEach((k) => (c.moveTo(0, 38), c.quadraticCurveTo(k * 40, 30, k * 74, 16), c.quadraticCurveTo(k * 46, 58, 0, 48))), 6);
      break;
    case 'caesar':
      shape(c, '#4a2f1b', () => (c.moveTo(-134, -6), c.quadraticCurveTo(-146, -150, 0, -150), c.quadraticCurveTo(146, -150, 134, -6), c.quadraticCurveTo(112, -78, 60, -70), c.quadraticCurveTo(20, -96, -20, -70), c.quadraticCurveTo(-90, -92, -134, -6)));
      shape(c, '#e8b92e', () => [-1, 1].forEach((k) => [0, 1, 2, 3].forEach((i) => (c.moveTo(k * (132 - i * 30) + 28, -46 - i * 30), oval(c, k * (132 - i * 30), -46 - i * 30, 28, 13, k * (1 - i * 0.22))))), 6);
      break;
    case 'artist':
      shape(c, '#b3372f', () => (c.moveTo(-128, -78), c.quadraticCurveTo(-210, -190, -20, -196), c.quadraticCurveTo(190, -200, 126, -84), c.quadraticCurveTo(0, -112, -128, -78)));
      shape(c, '#b3372f', () => c.roundRect(-14, -218, 22, 36, 8), 7);
      shape(c, '#3a2a1c', () => [-1, 1].forEach((k) => (c.moveTo(0, 38), c.quadraticCurveTo(k * 40, 22, k * 78, 30), c.quadraticCurveTo(k * 40, 54, 0, 48))), 5);
      break;
    case 'cyclist':
      shape(c, '#3b3a44', () => (c.moveTo(-132, -66), c.quadraticCurveTo(-120, -176, 10, -170), c.quadraticCurveTo(140, -164, 134, -70), c.quadraticCurveTo(0, -112, -132, -66)));
      shape(c, '#2a2932', () => oval(c, 60, -70, 104, 20, 0.08));
      shape(c, '#5b3c22', () => [-1, 1].forEach((k) => (c.moveTo(0, 34), c.quadraticCurveTo(k * 60, 10, k * 92, 60), c.quadraticCurveTo(k * 40, 62, 0, 50))), 6);
      break;
    case 'greek':
      shape(c, '#5b3c22', () => (c.moveTo(-112, 34), c.quadraticCurveTo(-92, 176, 0, 170), c.quadraticCurveTo(92, 176, 112, 34), c.quadraticCurveTo(0, 112, -112, 34)));
      shape(c, '#5b3c22', () => (c.moveTo(-136, -10), c.quadraticCurveTo(-140, -160, 0, -156), c.quadraticCurveTo(140, -160, 136, -10), c.quadraticCurveTo(90, -84, 0, -82), c.quadraticCurveTo(-90, -84, -136, -10)));
      shape(c, '#6fae4e', () => [-1, 1].forEach((k) => [0, 1, 2].forEach((i) => (c.moveTo(k * (122 - i * 34) + 26, -70 - i * 30), oval(c, k * (122 - i * 34), -70 - i * 30, 26, 13, k * (0.9 - i * 0.2))))), 6);
      break;
    case 'general':
      shape(c, '#4c5839', () => (c.moveTo(-128, -84), c.quadraticCurveTo(-190, -196, 0, -196), c.quadraticCurveTo(190, -196, 128, -84), c.closePath()));
      shape(c, '#2a3020', () => c.roundRect(-130, -104, 260, 34, 10));
      shape(c, YELLOW, () => oval(c, 0, -138, 20), 6);
      shape(c, '#16130f', () => oval(c, 0, -66, 112, 20));
      shape(c, '#8d8478', () => [-1, 1].forEach((k) => (c.moveTo(0, 34), c.quadraticCurveTo(k * 50, 18, k * 82, 44), c.quadraticCurveTo(k * 40, 62, 0, 50))), 6);
      break;
    case 'trooper':
      shape(c, '#66704c', () => (c.moveTo(-138, -44), c.quadraticCurveTo(-140, -186, 0, -186), c.quadraticCurveTo(140, -186, 138, -44), c.quadraticCurveTo(0, -76, -138, -44)));
      shape(c, '#58613f', () => oval(c, 0, -58, 172, 22));
      break;
    case 'nero':
      // The red curls and the beard under the chin that his statues show, and a wreath he gave himself.
      shape(c, '#b5532a', () => [-112, -76, -38, 0, 38, 76, 112].forEach((x) => (c.moveTo(x + 32, -100 - (112 - Math.abs(x)) * 0.35), oval(c, x, -100 - (112 - Math.abs(x)) * 0.35, 32))));
      shape(c, '#b5532a', () => (c.moveTo(-126, 30), c.quadraticCurveTo(-96, 170, 0, 164), c.quadraticCurveTo(96, 170, 126, 30), c.quadraticCurveTo(70, 128, 0, 120), c.quadraticCurveTo(-70, 128, -126, 30)));
      shape(c, '#e8b92e', () => [-1, 1].forEach((k) => [0, 1, 2, 3].forEach((i) => (c.moveTo(k * (136 - i * 32) + 28, -62 - i * 32), oval(c, k * (136 - i * 32), -62 - i * 32, 28, 13, k * (1 - i * 0.22))))), 6);
      break;
    case 'officer':
      shape(c, '#a88a58', () => (c.moveTo(-128, -84), c.quadraticCurveTo(-176, -186, 0, -186), c.quadraticCurveTo(176, -186, 128, -84), c.closePath()));
      shape(c, '#6b5230', () => c.roundRect(-130, -104, 260, 34, 10));
      shape(c, '#3a2a1c', () => oval(c, 0, -66, 112, 18));
      shape(c, '#5b3c22', () => [-1, 1].forEach((k) => (c.moveTo(0, 34), c.quadraticCurveTo(k * 40, 20, k * 66, 42), c.quadraticCurveTo(k * 36, 58, 0, 50))), 6);
      break;
    case 'german':
      // The spiked helmet of 1914: you see at once who is who.
      shape(c, '#e8b92e', () => poly(c, [-16, -176, 0, -262, 16, -176]), 7);
      shape(c, '#3d434b', () => (c.moveTo(-138, -58), c.quadraticCurveTo(-134, -188, 0, -188), c.quadraticCurveTo(134, -188, 138, -58), c.closePath()));
      shape(c, '#e8b92e', () => oval(c, 0, -112, 30, 26), 6);
      shape(c, '#2b3036', () => oval(c, 0, -60, 150, 18));
      shape(c, '#c98a35', () => [-1, 1].forEach((k) => (c.moveTo(0, 36), c.quadraticCurveTo(k * 60, 44, k * 96, 4), c.quadraticCurveTo(k * 76, 72, 0, 54))), 6);
      break;
    case 'longhair':
      shape(c, '#d9a83c', () => (c.moveTo(-136, 10), c.quadraticCurveTo(-150, -158, 0, -156), c.quadraticCurveTo(150, -158, 136, 10), c.quadraticCurveTo(96, -70, 0, -66), c.quadraticCurveTo(-96, -70, -136, 10)));
      shape(c, '#c98a35', () => [-1, 1].forEach((k) => (c.moveTo(0, 36), c.quadraticCurveTo(k * 60, 44, k * 96, 4), c.quadraticCurveTo(k * 76, 72, 0, 54))), 6);
      break;
    case 'thor':
    case 'bride':
      // The red beard of the old poems. It stays on under the veil: that is the joke.
      shape(c, '#d9582a', () => (c.moveTo(-126, 20), c.lineTo(-136, 110), c.lineTo(-92, 130), c.lineTo(-84, 196), c.lineTo(-40, 176), c.lineTo(0, 236), c.lineTo(40, 176), c.lineTo(84, 196), c.lineTo(92, 130), c.lineTo(136, 110), c.lineTo(126, 20), c.quadraticCurveTo(84, 108, 0, 108), c.quadraticCurveTo(-84, 108, -126, 20)));
      shape(c, '#d9582a', () => [-1, 1].forEach((k) => (c.moveTo(0, 34), c.quadraticCurveTo(k * 50, 16, k * 96, 52), c.quadraticCurveTo(k * 46, 62, 0, 50))), 6);
      if (role === 'thor') {
        shape(c, '#d9582a', () => poly(c, [-134, -20, -128, -110, -84, -100, -70, -166, -26, -128, 0, -186, 30, -128, 74, -164, 86, -100, 130, -108, 134, -20, 90, -78, 0, -84, -90, -78]));
        shape(c, '#8a5a34', () => c.roundRect(-134, -88, 268, 28, 12), 7);
      } else {
        shape(c, '#ffffff', () => (c.moveTo(-138, -30), c.quadraticCurveTo(-140, -180, 0, -180), c.quadraticCurveTo(140, -180, 138, -30), c.quadraticCurveTo(80, -96, 0, -96), c.quadraticCurveTo(-80, -96, -138, -30)));
        [-104, -56, 0, 56, 104].forEach((x, i) => {
          const y = -98 - (110 - Math.abs(x)) * 0.32;
          shape(c, i % 2 ? '#ff9db5' : '#ffffff', () => [0, 1, 2, 3, 4].forEach((k) => (c.moveTo(x + Math.cos(k * 1.257) * 16 + 14, y + Math.sin(k * 1.257) * 16), oval(c, x + Math.cos(k * 1.257) * 16, y + Math.sin(k * 1.257) * 16, 14))), 5);
          flat(c, '#e8b92e', () => oval(c, x, y, 10));
        });
      }
      break;
    case 'saint':
      shape(c, '#ffffff', () => (c.moveTo(-132, 20), c.quadraticCurveTo(-150, 150, -70, 200), c.quadraticCurveTo(0, 262, 70, 200), c.quadraticCurveTo(150, 150, 132, 20), c.quadraticCurveTo(96, 112, 0, 112), c.quadraticCurveTo(-96, 112, -132, 20)));
      shape(c, '#ffffff', () => [-1, 1].forEach((k) => (c.moveTo(0, 30), c.quadraticCurveTo(k * 56, 14, k * 96, 54), c.quadraticCurveTo(k * 48, 64, 0, 48))), 6);
      shape(c, '#c62f2f', () => (c.moveTo(-116, -76), c.quadraticCurveTo(-136, -200, 0, -280), c.quadraticCurveTo(136, -200, 116, -76), c.quadraticCurveTo(0, -112, -116, -76)));
      flat(c, '#ffd84a', () => (c.rect(-12, -240, 24, 126), c.rect(-46, -202, 92, 22)));
      shape(c, '#ffffff', () => (c.moveTo(-134, -62), c.quadraticCurveTo(0, -128, 134, -62), c.lineTo(130, -98), c.quadraticCurveTo(0, -164, -130, -98), c.closePath()), 7);
      break;
    case 'sailor':
      shape(c, '#3a2418', () => (c.moveTo(-130, 24), c.quadraticCurveTo(-110, 150, 0, 154), c.quadraticCurveTo(110, 150, 130, 24), c.quadraticCurveTo(90, 108, 0, 110), c.quadraticCurveTo(-90, 108, -130, 24)));
      shape(c, '#24508a', () => (c.moveTo(-138, -56), c.quadraticCurveTo(-140, -210, 20, -204), c.quadraticCurveTo(170, -216, 196, -96), c.quadraticCurveTo(180, -60, 150, -84), c.quadraticCurveTo(140, -130, 110, -130), c.lineTo(134, -56), c.closePath()));
      shape(c, '#f4f1e8', () => c.roundRect(-146, -92, 292, 40, 20), 8);
      shape(c, YELLOW, () => oval(c, -134, 52, 15), 6);
      break;
    case 'trickster':
      shape(c, '#2a2230', () => (c.moveTo(-134, 10), c.quadraticCurveTo(-156, -160, 0, -160), c.quadraticCurveTo(156, -160, 134, 10), c.quadraticCurveTo(110, -70, 30, -90), c.quadraticCurveTo(-40, -50, -134, 10)));
      shape(c, '#2a2230', () => (c.moveTo(-6, -150), c.quadraticCurveTo(20, -226, 84, -206), c.quadraticCurveTo(50, -186, 62, -140), c.closePath()), 7);
      shape(c, '#e8b92e', () => (c.moveTo(-138, -56), c.quadraticCurveTo(0, -136, 138, -56), c.lineTo(136, -32), c.quadraticCurveTo(0, -108, -136, -32), c.closePath()), 6);
      shape(c, '#2a2230', () => (c.moveTo(-30, 104), c.lineTo(30, 104), c.lineTo(0, 176), c.closePath()), 7);
      break;
    case 'builder':
      shape(c, '#5d4a3a', () => (c.moveTo(-130, 14), c.lineTo(-124, 120), c.lineTo(-70, 176), c.lineTo(-34, 150), c.lineTo(0, 206), c.lineTo(34, 150), c.lineTo(70, 176), c.lineTo(124, 120), c.lineTo(130, 14), c.quadraticCurveTo(84, 104, 0, 104), c.quadraticCurveTo(-84, 104, -130, 14)));
      shape(c, '#5d4a3a', () => [-1, 1].forEach((k) => (c.moveTo(0, 34), c.quadraticCurveTo(k * 50, 16, k * 92, 50), c.quadraticCurveTo(k * 46, 62, 0, 50))), 6);
      shape(c, '#4e4060', () => (c.moveTo(-146, -16), c.quadraticCurveTo(-160, -196, 0, -196), c.quadraticCurveTo(160, -196, 146, -16), c.quadraticCurveTo(110, -92, 0, -92), c.quadraticCurveTo(-110, -92, -146, -16)));
      break;
    case 'loki':
      shape(c, '#2a2230', () => (c.moveTo(-134, 10), c.quadraticCurveTo(-150, -156, 0, -156), c.quadraticCurveTo(150, -156, 134, 10), c.quadraticCurveTo(110, -70, 30, -90), c.quadraticCurveTo(-40, -50, -134, 10)));
      // A maid's cap, and the pointed goatee of a man who should not be wearing one.
      shape(c, '#ffffff', () => [-88, -46, 0, 46, 88].forEach((x) => (c.moveTo(x + 34, -136 - (90 - Math.abs(x)) * 0.3), oval(c, x, -136 - (90 - Math.abs(x)) * 0.3, 34, 30))), 7);
      shape(c, '#2a2230', () => (c.moveTo(-30, 104), c.lineTo(30, 104), c.lineTo(0, 176), c.closePath()), 7);
      break;
    case 'violet':
      shape(c, '#8a4a24', () => (c.moveTo(-138, 14), c.quadraticCurveTo(-160, -158, 0, -158), c.quadraticCurveTo(160, -158, 138, 14), c.quadraticCurveTo(120, -74, 0, -100), c.quadraticCurveTo(-120, -74, -138, 14)));
      shape(c, '#ffffff', () => (c.moveTo(-104, -112), c.quadraticCurveTo(-80, -196, 0, -184), c.quadraticCurveTo(80, -196, 104, -112), c.quadraticCurveTo(0, -152, -104, -112)), 7);
      break;
    case 'captain':
      shape(c, '#e8e4da', () => (c.moveTo(-120, 30), c.quadraticCurveTo(-104, 176, 0, 178), c.quadraticCurveTo(104, 176, 120, 30), c.quadraticCurveTo(76, 112, 0, 110), c.quadraticCurveTo(-76, 112, -120, 30)));
      shape(c, '#e8e4da', () => [-1, 1].forEach((k) => (c.moveTo(0, 34), c.quadraticCurveTo(k * 46, 18, k * 82, 48), c.quadraticCurveTo(k * 40, 60, 0, 50))), 6);
      shape(c, '#ffffff', () => (c.moveTo(-128, -92), c.quadraticCurveTo(-186, -190, 0, -190), c.quadraticCurveTo(186, -190, 128, -92), c.closePath()));
      shape(c, '#1d2438', () => c.roundRect(-132, -108, 264, 40, 10));
      shape(c, '#e8b92e', () => oval(c, 0, -122, 24, 20), 6);
      shape(c, '#16130f', () => oval(c, 0, -64, 112, 18));
      break;
    case 'freyja':
      shape(c, '#e6bb4a', () => (c.moveTo(-134, 6), c.quadraticCurveTo(-150, -156, 0, -156), c.quadraticCurveTo(150, -156, 134, 6), c.quadraticCurveTo(100, -84, 0, -100), c.quadraticCurveTo(-100, -84, -134, 6)));
      shape(c, YELLOW, () => c.roundRect(-126, -104, 252, 22, 10), 6);
      shape(c, '#c94f7c', () => oval(c, 0, -94, 20), 6);
      break;
    case 'giant':
      shape(c, '#e9f2f8', () => (c.moveTo(-122, 34), c.quadraticCurveTo(-116, 130, -76, 190), c.lineTo(-48, 150), c.lineTo(-18, 214), c.lineTo(16, 156), c.lineTo(48, 204), c.lineTo(78, 146), c.quadraticCurveTo(114, 110, 122, 34), c.quadraticCurveTo(0, 178, -122, 34)));
      // Icicles for hair and a crown of bone.
      shape(c, '#e9f2f8', () => poly(c, [-136, 0, -140, -100, -60, -140, 60, -140, 140, -100, 136, 0, 104, -66, 60, -90, -60, -90, -104, -66]));
      shape(c, '#e8dcc0', () => poly(c, [-116, -104, -142, -176, -78, -140, -40, -190, 0, -142, 40, -190, 78, -140, 142, -176, 116, -104]));
      break;
    case 'angel':
      shape(c, '#f0c65a', () => (c.moveTo(-134, 10), c.quadraticCurveTo(-160, -150, 0, -150), c.quadraticCurveTo(160, -150, 134, 10), c.quadraticCurveTo(90, -76, 0, -70), c.quadraticCurveTo(-90, -76, -134, 10)));
      c.beginPath();
      oval(c, 0, -206, 92, 24);
      c.lineWidth = 18;
      c.strokeStyle = YELLOW;
      c.stroke();
      break;
    case 'pig':
      shape(c, '#e07f90', () => oval(c, 0, 40, 58, 42));
      flat(c, INK, () => (oval(c, -20, 40, 10, 14), c.moveTo(30, 40), oval(c, 20, 40, 10, 14)));
      break;
    case 'chicken':
      shape(c, '#ff9f1c', () => poly(c, [-44, 30, 44, 30, 0, 84]));
      shape(c, '#d8392f', () => oval(c, 0, 104, 20, 32));
      break;
    case 'gull':
      shape(c, '#ffb020', () => (c.moveTo(-40, 26), c.quadraticCurveTo(0, 6, 40, 26), c.quadraticCurveTo(34, 92, 0, 112), c.quadraticCurveTo(-34, 92, -40, 26)));
      flat(c, '#d8392f', () => oval(c, 0, 88, 11));
      break;
    case 'castaway':
      shape(c, '#26222c', () => (c.moveTo(-136, 4), c.quadraticCurveTo(-158, -120, -84, -146), c.lineTo(-70, -184), c.lineTo(-22, -158), c.lineTo(16, -196), c.lineTo(48, -156), c.lineTo(102, -170), c.lineTo(104, -128), c.quadraticCurveTo(154, -90, 136, 4), c.quadraticCurveTo(118, -60, 74, -78), c.lineTo(38, -56), c.lineTo(4, -88), c.lineTo(-44, -58), c.lineTo(-76, -84), c.quadraticCurveTo(-120, -56, -136, 4)));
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

function face(c: Ctx, mood: SfExpression, mouth: number, t: number, role: SfRole, toOther: boolean, laughing: boolean, shut = false) {
  if (!ANIMALS.has(role)) flat(c, 'rgb(232 96 92 / 0.32)', () => [-1, 1].forEach((k) => (c.moveTo(k * 88 + 24, 40), oval(c, k * 88, 40, 24, 16))));
  const blink = shut || (t % 2.6 > 2.48 && mood !== 'burning');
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
    } else if (laughing) {
      c.beginPath();
      c.arc(x, eyeY + 18, 32, 1.12 * Math.PI, 1.88 * Math.PI);
      c.lineWidth = 13;
      c.lineCap = 'round';
      c.strokeStyle = INK;
      c.stroke();
    } else if (mood === 'dizzy') {
      c.beginPath();
      [-1, 1].forEach((d) => (c.moveTo(x - 24, eyeY - 24 * d), c.lineTo(x + 24, eyeY + 24 * d)));
      c.lineWidth = 13;
      c.strokeStyle = INK;
      c.stroke();
    } else {
      shape(c, '#fff', () => oval(c, x, eyeY, (wide ? 46 : 38) * STYLE.eyes, (wide ? 54 : 44) * STYLE.eyes), 8);
      const look = mood === 'smug' ? 14 : mood === 'confused' ? k * 9 : toOther ? 12 + 3 * Math.sin(t * 1.3) : 8 * Math.sin(t * 1.3);
      if (mood === 'burning') {
        flat(c, '#d8261c', () => oval(c, x, eyeY, 34 * STYLE.eyes, 38 * STYLE.eyes));
        flame(c, x, eyeY + 28, t * 0.7 + k, 1);
        flame(c, x, eyeY - 34, t * 0.6 + k, 1.9);
      }
      flat(c, INK, () => oval(c, x + (mood === 'burning' ? 0 : look), eyeY + (mood === 'sad' ? 12 : 2) - LIFT, wide || mood === 'burning' ? 12 : 18, wide ? 14 : 22));
      flat(c, '#fff', () => oval(c, x + look + 6, eyeY - 7 - LIFT, 5));
      if (mood === 'smug') shape(c, 'rgb(10 9 16 / 0.45)', () => (c.arc(x, eyeY, 38, Math.PI, 0), c.closePath()), 6);
    }
    // Brows do most of the acting.
    const tilt = { happy: -6, shocked: -10, angry: 24, smug: k > 0 ? -16 : 10, confused: k > 0 ? -22 : 12, scared: -20, sad: -24, dizzy: 0, burning: 28 }[mood];
    const lift = wide ? -78 : -62;
    c.beginPath();
    c.moveTo(x - k * 34, eyeY + lift + tilt);
    c.lineTo(x + k * 34, eyeY + lift - tilt);
    c.lineWidth = 15;
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.stroke();
  });
  if (BIRDS.has(role) || role === 'doctor') return;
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

/** Upright, the glass on top. */
function flashlight(c: Ctx) {
  flat(c, 'rgb(255 236 150 / 0.55)', () => poly(c, [-34, -112, 34, -112, 78, -210, -78, -210]));
  shape(c, '#c9ced8', () => c.roundRect(-20, -70, 40, 110, 10), 8);
  shape(c, '#8d97ab', () => poly(c, [-20, -66, 20, -66, 38, -112, -38, -112]), 8);
  flat(c, '#d8392f', () => c.roundRect(-7, -48, 14, 24, 6));
}

/** Held in the hand at (0,0). */
/** How far the eyes look up. */
let LIFT = 0;
/** In a cell: soup instead of beer. */
let CELL = false;
/** Cheering with chains on means they just broke. */
let FREE = false;
const CELLS: ReadonlySet<SfSetting> = new Set(['prison_cell', 'dungeon']);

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
      if (CELL) {
        // In a cell a drink is the daily soup.
        [-26, 6, 34].forEach((x, i) => {
          const k = (t * 0.5 + i / 3) % 1;
          c.globalAlpha = 0.5 * Math.sin(k * Math.PI);
          c.beginPath();
          c.moveTo(x, -84 - k * 70);
          c.quadraticCurveTo(x + 22 * Math.sin(k * 6 + i), -106 - k * 70, x, -132 - k * 70);
          c.lineWidth = 9;
          c.strokeStyle = '#fff';
          c.stroke();
          c.globalAlpha = 1;
        });
        shape(c, '#b3271f', () => (c.moveTo(-86, -48), c.quadraticCurveTo(-74, 44, 0, 46), c.quadraticCurveTo(74, 44, 86, -48), c.closePath()), 8);
        shape(c, '#c98a3a', () => oval(c, 0, -48, 86, 24), 8);
        flat(c, '#f7efdc', () => [-36, 8, 40].forEach((x, i) => c.rect(x - 9, -56 + i * 4, 18, 13)));
        flat(c, '#4d9b4a', () => [-10, 26, -52].forEach((x, i) => (c.moveTo(x + 6, -42), oval(c, x, -42 - i * 4, 6))));
        break;
      }
      shape(c, '#a8703f', () => c.roundRect(-40, -62, 80, 90, 8));
      flat(c, '#fff', () => [-24, 0, 24].forEach((x) => (c.moveTo(x + 20, -64), oval(c, x, -64, 20))));
      break;
    case 'quill':
      shape(c, '#fff', () => (c.moveTo(0, 26), c.quadraticCurveTo(-46, -90, 44, -190), c.quadraticCurveTo(70, -80, 12, 20), c.closePath()), 7);
      break;
    case 'letter':
      shape(c, '#f4e8c8', () => c.roundRect(-74, -78, 148, 98, 8));
      c.beginPath();
      c.moveTo(-70, -74);
      c.lineTo(0, -20);
      c.lineTo(70, -74);
      c.stroke();
      shape(c, '#d8392f', () => oval(c, 0, -20, 18), 6);
      break;
    case 'bag':
      shape(c, '#a8703f', () => (c.moveTo(-26, -40), c.quadraticCurveTo(-100, 90, 0, 92), c.quadraticCurveTo(100, 90, 26, -40), c.closePath()));
      shape(c, YELLOW, () => c.roundRect(-34, -50, 68, 20, 8), 6);
      flat(c, YELLOW, () => oval(c, 0, 34, 24));
      break;
    case 'needle':
      shape(c, '#e6ebf4', () => poly(c, [-13, 30, 0, -230, 13, 30]), 7);
      shape(c, '#e6ebf4', () => (oval(c, 0, 44, 22, 34), c.moveTo(9, 44), c.ellipse(0, 44, 9, 18, 0, 0, TAU, true)), 7);
      break;
    case 'brush':
      shape(c, '#a8703f', () => c.roundRect(-11, -120, 22, 180, 8), 7);
      shape(c, '#c9ced8', () => c.rect(-19, -146, 38, 34), 7);
      shape(c, '#6fae4e', () => (c.moveTo(-22, -146), c.quadraticCurveTo(-34, -200, 0, -236), c.quadraticCurveTo(34, -200, 22, -146), c.closePath()), 7);
      break;
    case 'ball':
      shape(c, '#a8703f', () => oval(c, 0, 10, 52));
      c.beginPath();
      c.moveTo(-50, 10);
      c.lineTo(50, 10);
      c.moveTo(0, -42);
      c.quadraticCurveTo(26, 10, 0, 62);
      c.stroke();
      break;
    case 'chains':
      if (FREE) {
        // Broken: one cuff, and a bit of chain that swings.
        shape(c, '#a5653a', () => c.roundRect(-34, -34, 68, 28, 10), 7);
        c.beginPath();
        [16, 40, 64].forEach((y, i) => (c.moveTo(9 + i * 9 * Math.sin(t * 7), y), oval(c, i * 9 * Math.sin(t * 7), y, 9, 14)));
        c.lineWidth = 8;
        c.strokeStyle = '#b98a62';
        c.stroke();
        break;
      }
      // Both hands are cuffed; this one is at the right hand, the other one 90 to the left.
      [0, -90].forEach((x) => shape(c, '#8d97ab', () => c.roundRect(x - 30, -34, 60, 26, 10), 7));
      c.beginPath();
      [-22, -45, -68].forEach((x) => (c.moveTo(x + 15, -8), oval(c, x, -8, 15, 9)));
      [18, 42, 66, 90].forEach((y) => (c.moveTo(-36, y), oval(c, -45, y, 9, 14)));
      c.lineWidth = 8;
      c.strokeStyle = '#c9ced8';
      c.stroke();
      shape(c, '#3a3644', () => oval(c, -45, 142, 44));
      flat(c, '#8d97ab', () => oval(c, -58, 126, 10));
      break;
    case 'lyre':
      c.beginPath();
      [-24, -8, 8, 24].forEach((x) => (c.moveTo(x, -150), c.lineTo(x, 10)));
      c.lineWidth = 5;
      c.strokeStyle = '#f4f1e8';
      c.stroke();
      [-1, 1].forEach((k) => limb(c, YELLOW, 20, [k * 30, 30, k * 96, -60, k * 50, -190]));
      shape(c, YELLOW, () => c.roundRect(-62, -164, 124, 22, 8), 7);
      shape(c, YELLOW, () => c.roundRect(-50, 4, 100, 44, 20), 7);
      break;
    case 'scissors': {
      const a = 0.12 + 0.24 * Math.abs(Math.sin(t * 7));
      [-1, 1].forEach((k) => {
        c.save();
        c.rotate(k * a);
        shape(c, '#e6ebf4', () => poly(c, [-10, 0, 0, -170, 12, 0]), 6);
        shape(c, '#d8392f', () => (oval(c, k * 16, 40, 24, 32), c.moveTo(k * 16 + 11, 40), c.ellipse(k * 16, 40, 11, 18, 0, 0, TAU, true)), 6);
        c.restore();
      });
      break;
    }
    case 'cigar':
      limb(c, '#7a4d2b', 26, [-30, -20, 60, -50]);
      flat(c, '#ff7b2e', () => oval(c, 66, -52, 13));
      c.beginPath();
      c.moveTo(70, -70);
      c.bezierCurveTo(70 + 30 * Math.sin(t * 3), -110, 70 - 30 * Math.sin(t * 3), -150, 84, -190);
      c.lineWidth = 10;
      c.strokeStyle = 'rgb(240 240 245 / 0.7)';
      c.stroke();
      break;
    case 'hammer':
      // A short handle, as the old stories say.
      shape(c, '#7a4d2b', () => c.roundRect(-15, -120, 30, 166, 10));
      flat(c, '#d9b46c', () => [-60, -30, 0].forEach((y) => c.rect(-13, y, 26, 8)));
      shape(c, '#9aa6b8', () => poly(c, [-112, -216, 112, -216, 126, -194, 126, -132, 112, -110, -112, -110, -126, -132, -126, -194]));
      flat(c, '#c9d2de', () => c.roundRect(-104, -204, 208, 24, 8));
      c.beginPath();
      [0, 1, 2].forEach((i) => {
        const a = t * 5 + i * 2.1;
        const [x, y] = [Math.cos(a) * 150, -163 + Math.sin(a) * 90];
        c.moveTo(x, y);
        c.lineTo(x + 18, y - 22);
        c.lineTo(x + 10, y - 24);
        c.lineTo(x + 30, y - 50);
      });
      c.lineWidth = 9;
      c.lineCap = 'round';
      c.strokeStyle = '#8fe3ff';
      c.stroke();
      break;
    case 'toothbrush':
      shape(c, '#3fb6c9', () => c.roundRect(-13, -190, 26, 236, 12), 7);
      shape(c, '#ffffff', () => c.roundRect(10, -188, 44, 84, 8), 7);
      flat(c, '#9fd8e6', () => [-168, -146, -124].forEach((y) => c.rect(14, y, 36, 5)));
      break;
    case 'flashlight':
      flashlight(c);
      break;
    case 'flashlight_rod': {
      const swing = 0.22 * Math.sin(t * 2.4);
      limb(c, '#a8703f', 17, [-14, 50, 128, -250]);
      c.save();
      c.translate(128, -250);
      c.rotate(swing);
      limb(c, '#f4e8c8', 7, [0, 0, 0, 170]);
      c.translate(0, 270);
      c.scale(1.25, -1.25);
      flashlight(c);
      c.restore();
      break;
    }
    case 'fish_hook':
      // The top is still the spring it was made of.
      c.beginPath();
      c.moveTo(0, -20);
      [0, 1, 2, 3].forEach((i) => (c.lineTo(26, -36 - i * 26), c.lineTo(-26, -50 - i * 26)));
      c.lineTo(0, -150);
      c.lineTo(0, -196);
      c.bezierCurveTo(0, -270, 96, -270, 92, -190);
      c.lineTo(66, -212);
      for (const [w, col] of [[30, INK], [13, '#dfe5ef']] as const) {
        c.lineWidth = w;
        c.lineJoin = 'round';
        c.strokeStyle = col;
        c.stroke();
      }
      break;
    case 'medal':
      shape(c, '#c94f7c', () => poly(c, [-34, -150, 34, -150, 20, -62, -20, -62]), 7);
      shape(c, '#dfe5ef', () => oval(c, 0, -34, 40), 8);
      flat(c, '#8d97ab', () => (c.rect(-7, -58, 14, 48), c.rect(-24, -41, 48, 14)));
      break;
    case 'baby':
      shape(c, '#ffffff', () => oval(c, 0, -30, 58, 88, 0.2));
      shape(c, SKIN, () => oval(c, 12, -84, 42, 40), 7);
      flat(c, INK, () => (oval(c, -2, -86, 6), c.moveTo(34, -86), oval(c, 28, -86, 6)));
      shape(c, '#ff9db5', () => oval(c, 13, -66, 12, 10), 5);
      break;
    case 'mallet':
      shape(c, '#8a5a34', () => c.roundRect(-14, -190, 28, 236, 10));
      shape(c, '#c08a52', () => c.roundRect(-116, -286, 232, 122, 18));
      flat(c, '#7a4d2b', () => (c.rect(-92, -282, 20, 114), c.rect(72, -282, 20, 114)));
      break;
    case 'bone':
      c.save();
      c.translate(0, -40);
      c.rotate(-0.9);
      bone(c);
      c.restore();
      break;
    case 'fish':
      c.save();
      c.translate(0, -66);
      c.rotate(1.35);
      salmon(c, 0.95);
      c.restore();
      break;
    case 'crown':
      shape(c, '#6fae4e', () => [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => {
        const a = (i / 8) * TAU;
        c.moveTo(Math.cos(a) * 58 + 26, -50 + Math.sin(a) * 58);
        oval(c, Math.cos(a) * 58, -50 + Math.sin(a) * 58, 26, 13, a + 1.2);
      }), 6);
      break;
    case 'bread':
      shape(c, '#c98a45', () => oval(c, 0, -14, 78, 36, -0.4));
      break;
  }
}

/** The small signs around a head that make a feeling readable without sound. */
function signs(c: Ctx, f: SfFigure, t: number, flip: boolean, setting: SfSetting) {
  const loop = (hz: number, i: number) => (t * hz + i / 3) % 1;
  const sign = (s: string, col: string) => {
    const pop = Math.max(0.01, spring(t / 0.3)) * (1 + 0.05 * Math.sin(t * 3));
    c.save();
    c.translate(-186, -140);
    c.scale(flip ? -pop : pop, pop);
    c.rotate(-0.14);
    c.font = `800 150px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 26;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.strokeText(s, 0, 0);
    c.fillStyle = col;
    c.fillText(s, 0, 0);
    c.restore();
  };
  /** Letters that float up and fade: HA HA, Z Z. */
  const float = (s: string, x: number, col: string) =>
    [0, 1, 2].forEach((i) => {
      const a = loop(0.55, i);
      c.save();
      c.globalAlpha = Math.min(1, a * 5) * (1 - a);
      c.translate(x - 60 * a + 26 * Math.sin(a * 5 + i), -120 - 170 * a);
      c.scale((flip ? -1 : 1) * (0.55 + 0.5 * a), 0.55 + 0.5 * a);
      c.font = `800 96px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 18;
      c.lineJoin = 'round';
      c.strokeStyle = INK;
      c.strokeText(s, 0, 0);
      c.fillStyle = col;
      c.fillText(s, 0, 0);
      c.restore();
    });
  if (f.action === 'laugh') float('HA', -170, YELLOW);
  if (f.action === 'sleep') return float('Z', -130, '#ffffff');
  if (f.action === 'cheer' || f.action === 'dance')
    for (let i = 0; i < 12; i++) {
      const a = (t * 0.6 + i / 12) % 1;
      c.save();
      c.globalAlpha = Math.min(1, (1 - a) * 3);
      c.translate(((i * 97) % 440) - 220 + 24 * Math.sin(t * 2 + i), -330 + 460 * a);
      c.rotate(t * 2 + i);
      flat(c, [YELLOW, ACCENT, '#ff6b6b', '#6fcf7f'][i % 4], () => c.rect(-12, -7, 24, 14));
      c.restore();
    }
  const drop = (x: number, y: number, r: number) => shape(c, '#7fd0ff', () => (c.moveTo(x, y - r * 1.9), c.quadraticCurveTo(x + r * 1.3, y, x, y + r), c.quadraticCurveTo(x - r * 1.3, y, x, y - r * 1.9)), 5);
  if (f.action === 'cry' || f.expression === 'sad') [-1, 1].forEach((k, i) => drop(k * 62 + k * 40 * loop(0.9, i), 30 + 150 * loop(0.9, i), f.action === 'cry' ? 22 : 13));
  else if (f.action === 'panic' || f.expression === 'scared') [0, 1, 2].forEach((i) => drop((i - 1) * 90 + (i - 1) * 110 * loop(1.4, i), -170 - 90 * Math.sin(loop(1.4, i) * Math.PI), 17));
  else if (f.expression === 'shocked') sign('!', YELLOW);
  else if (f.expression === 'confused' || f.action === 'think') sign('?', YELLOW);
  else if (f.expression === 'angry' || f.expression === 'burning')
    [-1, 1].forEach((k) => flat(c, `rgb(255 255 255 / ${0.7 * (1 - loop(1.3, 0))})`, () => [0, 1, 2].forEach((i) => (c.moveTo(k * (160 + 80 * loop(1.3, 0) + i * 26) + 26, -30), oval(c, k * (160 + 80 * loop(1.3, 0) + i * 26), -30 - i * 16, 26)))));
  if (f.expression === 'dizzy' || (f.action === 'fall' && t > LAND && setting !== 'falling'))
    [0, 1, 2, 3].forEach((i) => {
      const a = t * 4 + (i * TAU) / 4;
      shape(c, YELLOW, () => {
        for (let k = 0; k < 10; k++) c[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 170 + Math.sin((k * TAU) / 10) * (k % 2 ? 12 : 28), -190 + Math.sin(a) * 40 - Math.cos((k * TAU) / 10) * (k % 2 ? 12 : 28));
        c.closePath();
      }, 6);
    });
}

/** Dust and speed lines, drawn on the ground around the feet. */
function motion(c: Ctx, f: SfFigure, p: Pose, t: number, setting: SfSetting) {
  if (setting === 'falling') return;
  if (f.action === 'run' || f.action === 'walk') {
    const n = f.action === 'run' ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const a = (t * 2.2 + i / n) % 1;
      flat(c, `rgb(220 210 235 / ${0.4 * (1 - a)})`, () => oval(c, p.x - 70 - a * 170, -16 - a * 46, 20 + a * 34));
    }
    if (f.action === 'run') flat(c, 'rgb(255 255 255 / 0.5)', () => [-430, -300, -170].forEach((y, i) => c.roundRect(p.x - 300 - 40 * Math.sin(t * 20 + i), y, 120, 9, 5)));
  }
  const hit = t - LAND;
  if (f.action === 'fall' && hit > 0 && hit < 0.6) for (let i = 0; i < 8; i++) flat(c, `rgb(225 215 190 / ${0.75 * (1 - hit / 0.6)})`, () => oval(c, (i - 3.5) * (50 + hit * 190), -20 - hit * 170 * (1 - Math.abs(i - 3.5) / 5), 34 + hit * 60));
}

/** Middle of a horse's head, in the units of the figure. */
const HORSE_HEAD = { x: 128, y: -452 };
const gait = (f: SfFigure, t: number) => {
  const fast = f.action === 'run';
  const rate = fast ? 2.3 : f.action === 'walk' ? 1.1 : f.action === 'push' ? 0.9 : 0;
  const a = TAU * rate * t;
  const hop = f.action === 'jump' || f.action === 'cheer' || f.action === 'dance' ? Math.abs(Math.sin(TAU * 0.95 * t)) : 0;
  return { fast, rate, a, hop, y: fast ? -34 - 34 * Math.sin(a) : -hop * 110, rot: fast ? 0.085 * Math.cos(a) : f.action === 'push' ? 0.1 + 0.02 * Math.sin(a * 2) : hop ? -0.1 * Math.cos(TAU * 0.95 * t) * hop : 0, x: fast ? 26 * Math.sin(t * 1.3) : 0 };
};

/** A horse from the side, looking right. Neck, legs, mane and tail each keep their own time. */
function horse(c: Ctx, f: SfFigure, x: number, size: number, flip: boolean, t: number, setting: SfSetting) {
  const { body, trim } = LOOKS[f.role];
  const g = gait(f, t);
  const foal = f.role === 'foal';
  const love = f.role === 'stallion' && f.expression === 'happy';
  const far = mix(body, '#1a1230', 0.32);
  const stretch = 1 + 0.12 * Math.exp(-t * 8) * Math.cos(t * 20) + 0.012 * Math.sin(t * 2.4);
  c.save();
  c.translate(x, GROUND + 6);
  c.scale(size, size);
  if (STYLE.finish !== 'cut') flat(c, 'rgb(0 0 0 / 0.36)', () => oval(c, g.x, 6, 230 + g.y * 0.5, 24));
  if (flip) c.scale(-1, 1);
  if (g.fast)
    for (let i = 0; i < 6; i++) {
      const k = (t * 2.3 + i / 6) % 1;
      flat(c, `rgb(226 214 190 / ${0.6 * (1 - k)})`, () => oval(c, -150 - k * 240, -14 - k * 70 - (i % 2) * 14, 18 + k * 42));
    }
  if (f.action === 'push') {
    // The rock, the sled and the man who does nothing.
    c.save();
    c.translate(5 * Math.sin(g.a), 4 * Math.sin(g.a * 2));
    limb(c, '#c9a25c', 13, [-300, -70, -190, -150, -40, -210]);
    limb(c, '#6b4428', 26, [-640, -22, -300, -22]);
    solid(c, '#8d99b0', () => poly(c, [-640, -40, -668, -190, -590, -330, -440, -372, -330, -290, -296, -150, -320, -40]), () => c.rect(-700, -150, 460, 130));
    limb(c, '#6b7690', 8, [-560, -250, -520, -200, -540, -140]);
    c.translate(-480, -352);
    c.scale(0.56, 0.56);
    c.translate(0, -GROUND - 6);
    figure(c, { role: 'builder', expression: 'smug', action: 'point', side: 'left', prop: 'none' }, 0, 1, false, t, setting, false);
    c.restore();
  }
  c.translate(g.x, g.y);
  c.translate(-20, -230);
  c.rotate(g.rot);
  c.translate(20, 230);
  c.scale(2 - stretch, stretch);

  const leg = (hip: number, phase: number, col: string) => {
    const s = Math.sin(g.a + phase);
    const lift = Math.max(0, Math.cos(g.a + phase));
    const tuck = g.hop * 60;
    const reach = g.fast ? 118 : g.rate ? 46 : 0;
    const fx = hip + reach * s + (hip > -20 ? tuck : -tuck) * 0.7;
    const fy = -18 - (g.fast ? 92 : g.rate ? 34 : 0) * lift - tuck * 0.5;
    // The knee points forward in front and backward behind.
    const bend = (hip > -20 ? 1 : -1) * (10 + (g.fast ? 52 : 22) * lift);
    limb(c, col, 40, [hip, -180, (hip + fx) / 2 + bend, (-180 + fy) / 2, fx, fy]);
    shape(c, '#2a2018', () => c.roundRect(fx - 27, fy - 8, 58, 28, 9), 7);
  };
  /** All eight at once, one after the other: nobody may miss them. */
  const little = (n: number, col: string) => {
    const k = n - 3.5;
    const wave = TAU * 1.3 * t - n * 0.8;
    const still = f.action === 'idle' || f.action === 'talk' ? 0.35 : 1;
    const fx = k * 56 - 24 + 20 * still * Math.sin(wave) - g.hop * k * 8;
    const fy = -18 - 46 * still * Math.max(0, Math.cos(wave));
    limb(c, col, 24, [k * 38 - 24, -170, k * 50 - 24 + 14, (-170 + fy) / 2, fx, fy]);
    shape(c, '#2a2018', () => c.roundRect(fx - 19, fy - 8, 42, 26, 9), 7);
  };
  if (foal) [1, 3, 4, 6].forEach((n) => little(n, far));
  else [-104, 78].forEach((h, i) => leg(h, (h > -20 ? 0.5 : 3.5) + i * 0.4, far));
  // Tail
  const wag = (g.fast ? 0.35 : 1) * 34 * Math.sin(t * 3.4);
  const flow = g.fast ? 1 : 0;
  shape(c, trim, () => (c.moveTo(-150, -286), c.quadraticCurveTo(-250, -330 - 20 * flow, -290 - 70 * flow, -150 - 150 * flow + wag), c.quadraticCurveTo(-230 - 40 * flow, -170 - 70 * flow + wag, -200, -70 - 170 * flow + wag * 0.6), c.quadraticCurveTo(-190, -190, -140, -226), c.closePath()));
  // Body and neck are one shape, so no line runs through the shoulder.
  const nod = 0.05 * Math.sin(t * 2.1) + (g.fast ? 0.09 * Math.sin(g.a + 0.8) : 0) + (f.action === 'push' ? 0.12 : 0);
  solid(c, body, () => {
    c.moveTo(-160, -276);
    c.quadraticCurveTo(-60, -318, 20, -292);
    c.quadraticCurveTo(66, -340, 72, -420);
    c.lineTo(178, -400);
    c.quadraticCurveTo(170, -290, 124, -210);
    c.quadraticCurveTo(80, -138, -30, -144);
    c.quadraticCurveTo(-150, -132, -176, -186);
    c.quadraticCurveTo(-190, -240, -160, -276);
  }, () => oval(c, -40, -130, 190, 50));
  if (f.role === 'mare') {
    // His green coat came along as a blanket.
    shape(c, '#3d8f7a', () => (c.moveTo(-122, -296), c.quadraticCurveTo(-50, -316, 16, -296), c.quadraticCurveTo(24, -230, 8, -172), c.quadraticCurveTo(-60, -156, -118, -174), c.quadraticCurveTo(-134, -236, -122, -296)), 8);
    flat(c, '#e8b92e', () => c.roundRect(-120, -196, 128, 13, 6));
  }
  if (foal) [0, 2, 5, 7].forEach((n) => little(n, body));
  else [-142, 100].forEach((h, i) => leg(h, (h > -20 ? 0 : 3) + i * 0.4, body));
  // The yellow scarf every ChronoMischief figure wears.
  shape(c, YELLOW, () => poly(c, [66, -352, 176, -330, 166, -284, 54, -308]), 8);
  shape(c, YELLOW, () => poly(c, [66, -310, 108, -300, 84 - 60 * flow, -214 - 40 * flow + 12 * Math.sin(t * 7), 34 - 60 * flow, -230 - 50 * flow + 12 * Math.sin(t * 7)]), 7);

  // Head: big and round, like everybody on this channel.
  c.save();
  c.translate(HORSE_HEAD.x, HORSE_HEAD.y);
  c.rotate(nod);
  const sway = 12 * Math.sin(t * 4.2);
  shape(c, trim, () => (c.moveTo(20, -128), c.quadraticCurveTo(-110, -150, -130 - 60 * flow, -40 + sway), c.quadraticCurveTo(-90, -30, -150 - 60 * flow, 60 + sway), c.quadraticCurveTo(-90, 60, -110 - 40 * flow, 140 + sway * 0.6), c.quadraticCurveTo(-40, 120, -30, 40), c.closePath()));
  [-38, 44].forEach((ex, i) => shape(c, i ? body : far, () => (c.moveTo(ex - 26, -92), c.quadraticCurveTo(ex - 22, -168, ex + 8 + 5 * Math.sin(t * 5 + i), -190), c.quadraticCurveTo(ex + 40, -150, ex + 30, -88), c.closePath()), 8));
  solid(c, body, () => oval(c, 0, -20, 112, 104), () => oval(c, -96, 10, 60, 100));
  const muzzle = mix(body, f.role === 'stallion' ? '#f3c9a2' : '#e7a9a0', 0.5);
  const talk = f.action === 'talk' || f.expression === 'shocked' || f.expression === 'scared' ? Math.max(0.25, speak(t)) : love || f.action === 'cheer' || (f.expression === 'happy' && f.action !== 'idle') ? 0.5 + 0.2 * Math.sin(t * 5) : 0;
  if (talk) shape(c, '#5a1420', () => oval(c, 72, 84, 50, 14 + 34 * talk), 8);
  shape(c, muzzle, () => oval(c, 84, 46, 84, 56, 0.08));
  flat(c, INK, () => (oval(c, 122, 28, 9, 12), c.moveTo(94, 24), oval(c, 86, 24, 8, 11)));
  if (!talk) {
    c.beginPath();
    c.moveTo(48, 70);
    c.quadraticCurveTo(90, f.expression === 'happy' || f.expression === 'smug' ? 96 : 66, 136, 58);
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.stroke();
  }
  if (love) {
    // Tongue out, brain off.
    shape(c, '#ff7b89', () => (c.moveTo(58, 98), c.lineTo(98, 96), c.quadraticCurveTo(96 - 50 * flow, 168, 66 - 60 * flow, 156 + 8 * Math.sin(t * 8)), c.closePath()), 7);
  }
  // The goatee of a man who should not be a horse.
  if (f.role === 'mare') shape(c, '#2a2230', () => (c.moveTo(64, 96), c.lineTo(116, 92), c.lineTo(80 - 16 * flow, 164), c.closePath()), 7);
  const wide = f.expression === 'shocked' || f.expression === 'scared';
  const blink = t % 2.6 > 2.48 || f.action === 'sleep';
  const heart = (hx: number, hy: number, r: number, line = 7) => shape(c, '#ff3b5c', () => (c.moveTo(hx, hy + r), c.bezierCurveTo(hx - r * 1.7, hy - r * 0.1, hx - r * 0.9, hy - r * 1.3, hx, hy - r * 0.35), c.bezierCurveTo(hx + r * 0.9, hy - r * 1.3, hx + r * 1.7, hy - r * 0.1, hx, hy + r)), line);
  [[-18, 0], [56, 1]].forEach(([ex, i]) => {
    const ey = -42;
    if (love) return heart(ex, ey, 36 + 5 * Math.sin(t * 9 + i));
    if (blink) return limb(c, INK, 4, [ex - 26, ey, ex + 26, ey]);
    shape(c, '#ffffff', () => oval(c, ex, ey, wide ? 38 : 32, wide ? 48 : 40), 8);
    flat(c, INK, () => oval(c, ex + (f.expression === 'scared' ? -12 : 10), ey + (f.expression === 'sad' ? 12 : 3), wide ? 11 : 16, wide ? 13 : 20));
    flat(c, '#ffffff', () => oval(c, ex + (f.expression === 'scared' ? -8 : 15), ey - 6, 5));
    if (f.expression === 'smug') shape(c, mix(body, '#7a5a8f', 0.45), () => (c.arc(ex, ey, 34, Math.PI, 0), c.closePath()), 6);
    // Lashes make the disguise complete.
    if (f.role === 'mare') [-1, 0, 1].forEach((k) => limb(c, INK, 1, [ex + k * 20, ey - 38, ex + k * 32, ey - 60 + Math.abs(k) * 6]));
    else if (f.expression === 'angry') limb(c, INK, 3, [ex - 28, ey - (i ? 34 : 60), ex + 28, ey - (i ? 60 : 34)]);
  });
  // Forelock
  shape(c, trim, () => (c.moveTo(-20, -126), c.quadraticCurveTo(40, -176, 66, -110), c.quadraticCurveTo(44, -96, 30, -74 + 5 * Math.sin(t * 4)), c.quadraticCurveTo(6, -92, -20, -126)), 7);
  if (f.role === 'mare') shape(c, '#e8b92e', () => (c.moveTo(-104, -66), c.quadraticCurveTo(0, -132, 100, -78), c.lineTo(102, -58), c.quadraticCurveTo(0, -108, -108, -44), c.closePath()), 5);
  if (f.role === 'mare' && setting === 'horse_chase') {
    // The first picture has to say which horse is which.
    c.save();
    c.translate(6, -236 - 12 * Math.abs(Math.sin(t * 4)));
    c.rotate(-nod);
    shape(c, '#d8392f', () => poly(c, [-118, -84, 118, -84, 118, 4, 34, 4, 0, 46, -34, 4, -118, 4]), 8);
    c.font = `800 74px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    c.fillText('LOKI', 0, -37);
    c.restore();
  }
  if (love)
    [0, 1, 2].forEach((i) => {
      const k = (t * 0.6 + i / 3) % 1;
      c.save();
      c.globalAlpha = Math.min(1, k * 5) * (1 - k);
      heart(-60 - 130 * k + 26 * Math.sin(k * 6 + i), -130 - 150 * k, 20 + 26 * k);
      c.restore();
    });
  if (f.expression === 'scared')
    [0, 1, 2].forEach((i) => {
      const k = (t * 1.3 + i / 3) % 1;
      shape(c, '#7fd0ff', () => oval(c, -90 - 90 * k, -90 - 60 * Math.sin(k * Math.PI) + i * 24, 12, 16), 5);
    });
  c.restore();
  c.restore();
}

/** A round head: light from above, darker towards the chin. */
function gloss(c: Ctx) {
  c.save();
  c.beginPath();
  oval(c, 0, 0, 127, 123);
  c.clip();
  const round = c.createRadialGradient(-34, -52, 20, 0, 0, 150);
  round.addColorStop(0, 'rgb(255 255 255 / 0.3)');
  round.addColorStop(0.45, 'rgb(255 255 255 / 0)');
  round.addColorStop(1, 'rgb(90 30 40 / 0.34)');
  c.fillStyle = round;
  c.fillRect(-140, -140, 280, 280);
  c.restore();
}

/** Where a figure's head is on the stage, so the camera can follow it. */
function headAt(f: SfFigure, x: number, size: number, flip: boolean, t: number, setting: SfSetting) {
  if (QUADS.has(f.role)) {
    const g = gait(f, t);
    return { x: x + (flip ? -1 : 1) * (HORSE_HEAD.x + 20 + g.x) * size, y: GROUND + 6 + (HORSE_HEAD.y + g.y) * size };
  }
  const p = poseAt(f, t, setting);
  return { x: x + (flip ? -1 : 1) * (p.x + Math.sin(p.rot) * 200) * size, y: GROUND + 6 + (p.y - 250 - 202 * Math.cos(p.rot)) * size * STYLE.tall };
}

function figure(c: Ctx, f: SfFigure, x: number, size: number, flip: boolean, t: number, setting: SfSetting, toOther: boolean) {
  if (QUADS.has(f.role)) return horse(c, f, x, size, flip, t, setting);
  // A flashlight in a cell is there to check the ceiling.
  LIFT = f.prop === 'flashlight' && CELLS.has(setting) ? 20 : 0;
  if (f.role === 'builder' && f.expression === 'burning') {
    // So angry that his disguise bursts: after a second he is the giant he always was.
    const grow = spring((t - 1) / 0.45);
    if (t >= 1) {
      figure(c, { ...f, role: 'giant' }, x, size * (0.9 + 0.2 * grow), flip, t, setting, toOther);
      const k = (t - 1) / 0.7;
      if (k < 1) for (let i = 0; i < 12; i++) flat(c, `rgb(236 230 245 / ${0.85 * (1 - k)})`, () => oval(c, x + Math.cos(i * 2.4) * (40 + (i % 3) * 70 + 230 * k), 960 + Math.sin(i * 2.4) * (60 + (i % 3) * 90 + 230 * k), 80 + (i % 2) * 40 + 40 * k));
      return;
    }
    x += 9 * Math.sin(t * 34) * Math.min(1, t);
    f = { ...f, expression: 'angry' };
  }
  const look = LOOKS[f.role];
  const skin = look.skin ?? SKIN;
  const p = poseAt(f, t, setting);
  if (!p.size) return;
  // Hands that touch each other or the face go in front.
  const front = f.prop === 'chains' || ['clap', 'hide', 'cheer'].includes(f.action);
  // A quick squash on every cut: nobody ever just appears.
  const stretch = p.stretch * (1 + 0.13 * Math.exp(-t * 8) * Math.cos(t * 20));
  const away = 1 - (p.size - 0.2) / 0.8;
  const robe = ['angel', 'king', 'queen', 'pope', 'monk', 'judge', 'scholar', 'doctor', 'pharaoh', 'nero', 'bride', 'loki', 'freyja', 'violet', 'saint'].includes(f.role);
  c.save();
  c.translate(x + (540 - x) * 0.45 * away, GROUND + 6 - 330 * away - 260 * Math.sin(Math.min(1, away) * Math.PI * 0.6));
  c.scale(size * p.size, size * p.size);
  if (setting !== 'falling' && !away && STYLE.finish !== 'cut') flat(c, 'rgb(0 0 0 / 0.4)', () => oval(c, p.x, 6, 150 - Math.min(60, -p.y * 0.3), 20));
  if (flip) c.scale(-1, 1);
  motion(c, f, p, t, setting);
  c.translate(p.x, p.y);
  c.translate(0, -250);
  c.rotate(p.rot);
  c.translate(0, 250);
  c.scale((2 - stretch) * STYLE.wide, stretch * STYLE.tall);
  if (f.role === 'angel')
    [-1, 1].forEach((k) => shape(c, '#ffffff', () => (c.moveTo(k * 60, -300), c.quadraticCurveTo(k * 190, -480 - 40 * Math.sin(t * 6), k * 290, -400 - 50 * Math.sin(t * 6)), c.quadraticCurveTo(k * 280, -270, k * 190, -210), c.quadraticCurveTo(k * 120, -190, k * 60, -220), c.closePath())));

  const legs = BIRDS.has(f.role) ? '#ff9f1c' : look.trim;
  [-1, 1].forEach((k) => {
    const foot = k * 52 + p.step * k;
    const lift = Math.max(0, p.step * k) * 0.35;
    limb(c, legs, 36, [k * 44, -140, foot, -20 - lift]);
    // Bare and very flat feet: the joke at the end is about them.
    if (f.role === 'castaway') shape(c, skin, () => oval(c, foot + 16, -10 - lift, 58, 17));
    else shape(c, BIRDS.has(f.role) ? '#ff9f1c' : '#2a2018', () => oval(c, foot + 14, -14 - lift, 46, 22));
  });
  const arm = (k: number, a: number) => {
    const sx = k * 96;
    const sy = -300;
    const hx = sx + k * Math.sin(a) * 150;
    const hy = sy + Math.cos(a) * 150;
    limb(c, look.body, 40, [sx, sy, sx + k * (Math.sin(a) * 60 + 30), sy + Math.cos(a) * 60 + 20, hx, hy]);
    return [hx, hy] as const;
  };
  if (!front) arm(-1, p.left);
  // Body
  solid(c, look.body, () => {
    c.moveTo(-88, -340);
    c.quadraticCurveTo(0, -374, 88, -340);
    c.quadraticCurveTo(robe ? 150 : 132, -200, robe ? 142 : 104, robe ? -56 : -112);
    c.quadraticCurveTo(0, robe ? -30 : -84, robe ? -142 : -104, robe ? -56 : -112);
    c.quadraticCurveTo(robe ? -150 : -132, -200, -88, -340);
  }, () => oval(c, -120, -190, 96, 200));
  if (['king', 'queen', 'pope', 'judge', 'saint'].includes(f.role)) flat(c, look.trim, () => c.roundRect(-24, -338, 48, 286, 10));
  else if (f.role === 'caesar') shape(c, look.trim, () => poly(c, [-84, -330, -28, -346, 116, -120, 62, -98]), 6);
  else if (f.role === 'loki' || f.role === 'violet') shape(c, look.trim, () => c.roundRect(-66, -290, 132, 226, 26), 6);
  else if (f.role === 'giant') shape(c, '#cbb79a', () => poly(c, [-110, -330, -60, -240, -30, -290, 0, -226, 30, -290, 60, -240, 110, -330]), 7);
  else if (f.role === 'captain') shape(c, '#e8b92e', () => [-1, 1].forEach((k) => [-300, -250, -200].forEach((y) => (c.moveTo(k * 34 + 11, y), oval(c, k * 34, y, 11)))), 5);
  else if (f.role === 'cyclist') flat(c, look.trim, () => [-300, -246, -192, -138].forEach((y) => c.rect(-112, y, 224, 24)));
  else if (!BIRDS.has(f.role)) flat(c, look.trim, () => c.rect(robe ? -132 : -116, -186, robe ? 264 : 232, 28));
  if (f.role === 'roman' || f.role === 'knight') flat(c, look.trim, () => c.roundRect(-60, -320, 120, 100, 20));

  // Head
  c.save();
  c.translate(0, -452 - (STYLE.head - 1) * 90);
  c.rotate(p.rot * 0.8);
  c.scale(STYLE.head / STYLE.wide, STYLE.head / STYLE.tall);
  backOfHead(c, f.role, skin);
  solid(c, skin, () => oval(c, 0, 0, 132, 128), () => oval(c, -128, 34, 62, 120));
  if (STYLE.deep) gloss(c);
  if (f.role === 'horse' || f.role === 'cow') shape(c, f.role === 'cow' ? '#f0b4ae' : '#8f5c31', () => oval(c, 0, 76, 88, 56));
  face(c, f.expression, p.mouth, t, f.role, toOther, ['laugh', 'cheer'].includes(f.action) && f.expression === 'happy', f.action === 'sleep' || f.action === 'facepalm' || (f.action === 'play_dead' && t % 2.4 < 1.5));
  frontOfHead(c, f.role);
  if (f.role === 'bride' && setting === 'feast_hall' && f.prop !== 'hammer') {
    // The veil hangs down at the party; the look underneath is what the giant finds.
    const up = f.expression === 'burning' ? ease((t - 0.5) / 0.5) : 0;
    c.save();
    c.translate(0, -100);
    c.scale(1, 1 - up);
    if (up < 0.97) shape(c, 'rgb(255 255 255 / 0.5)', () => (c.moveTo(-136, 0), c.quadraticCurveTo(0, -24, 136, 0), c.lineTo(158 + 6 * Math.sin(t * 2), 226), c.quadraticCurveTo(80, 250, 0, 232), c.quadraticCurveTo(-80, 250, -158 + 6 * Math.sin(t * 2), 226), c.closePath()), 6);
    c.restore();
  }
  signs(c, f, t, flip, setting);
  c.restore();

  // The yellow scarf every ChronoMischief figure wears.
  shape(c, YELLOW, () => c.roundRect(-92, -350, 184, 44, 22));
  shape(c, YELLOW, () => poly(c, [-70, -318, -22, -318, -34 + 10 * Math.sin(t * 5), -224, -84 + 10 * Math.sin(t * 5), -234]));

  // The necklace of the goddess, lent for the occasion.
  if (f.role === 'freyja' || f.role === 'bride') shape(c, '#e8b92e', () => [-2, -1, 0, 1, 2].forEach((i) => (c.moveTo(i * 34 + 17, -262 - i * i * 9), oval(c, i * 34, -262 - i * i * 9, 17, i ? 17 : 24))), 6);

  if (front) {
    const [lx, ly] = arm(-1, p.left);
    shape(c, BIRDS.has(f.role) ? look.body : skin, () => oval(c, lx, ly, 27));
  }
  const [hx, hy] = arm(1, p.right);
  if (f.action === 'clap' && f.prop !== 'chains' && p.right < -0.5) {
    c.beginPath();
    [-1.1, -0.55, 0, 0.55, 1.1].forEach((a) => (c.moveTo(Math.sin(a) * 58, hy - Math.cos(a) * 58), c.lineTo(Math.sin(a) * 100, hy - Math.cos(a) * 100)));
    c.lineWidth = 12;
    c.lineCap = 'round';
    c.strokeStyle = YELLOW;
    c.stroke();
  }
  c.save();
  c.translate(hx, hy);
  if (swings(f)) c.rotate(1.9 - 2.45 * lifted(t));
  CELL = CELLS.has(setting);
  FREE = f.action === 'cheer';
  if (CELL && f.prop === 'flashlight') c.rotate(-0.9);
  if (f.prop !== 'none') prop(c, f.prop, t);
  shape(c, BIRDS.has(f.role) ? look.body : skin, () => oval(c, 0, 0, 27));
  c.restore();
  c.restore();
}

// ---- one picture ----
/** A scene longer than a few seconds is cut into shots, so the picture never stands still: wide, face, other face, wide. */
export function shotAt(scene: Pick<SfScene, 'camera'>, t: number, dur: number, first = false): { n: number; close: boolean; since: number; length: number } {
  // The first seconds decide who stays: a new picture after 1.2 seconds, and then again and again.
  if (first && dur >= 2.6) {
    const [n, length] = t < 1.2 ? [0, 1.2] : ((rest) => [1 + Math.min(rest - 1, Math.floor(((t - 1.2) / (dur - 1.2)) * rest)), (dur - 1.2) / rest])(Math.max(1, Math.round((dur - 1.2) / 1.2)));
    return { n, close: n % 2 === (scene.camera === 'close_up' ? 0 : 1), since: n ? t - 1.2 - (n - 1) * length : t, length };
  }
  const count = dur < 2.6 ? 1 : Math.min(5, Math.round(dur / 1.7));
  const length = dur / count;
  const k = Math.min(count - 1, Math.floor(t / length));
  return { n: k, close: k % 2 === (scene.camera === 'close_up' ? 0 : 1), since: t - k * length, length };
}

/** Fills the picture with one face. The head stays between the headline and the subtitles. */
function closeUp(c: Ctx, head: { x: number; y: number }, shot: { n: number; since: number; length: number }, depth: number) {
  // Every other face is a slow step back instead of forward.
  const k = ease(shot.since / shot.length);
  const near = shot.n % 4 < 2 ? 1.6 + 0.16 * k : 1.8 - 0.14 * k;
  const zoom = 1 + (near - 1) * depth;
  const half = SF_WIDTH / 2 / zoom;
  c.translate(SF_WIDTH / 2, 890);
  c.scale(zoom, zoom);
  c.translate(-Math.min(SF_WIDTH - half, Math.max(half, 540 + (head.x - 540) * depth)), -(890 + (Math.max(560, head.y) - 890) * depth));
}

/** Where the camera looks: the middle of the movement around this moment. Following every move made the whole picture shake. */
export function steadyHead(at: (t: number) => { x: number; y: number }, t: number): { x: number; y: number } {
  const n = 24;
  let [x, y, all] = [0, 0, 0];
  for (let i = 0; i <= n; i++) {
    const w = 1 + Math.cos(((i / n) * 2 - 1) * Math.PI);
    const h = at(Math.max(0, t + ((i / n) * 2 - 1) * 1.5));
    x += h.x * w;
    y += h.y * w;
    all += w;
  }
  return { x: x / all, y: y / all };
}

function camera(c: Ctx, scene: SfScene, t: number, dur: number, shot: { n: number; since: number }, depth: number, first: boolean) {
  const k = ease(t / Math.max(0.1, dur));
  // The Short opens on the faces and pulls back; later wide shots come closer and lean a little.
  // Two horses need the whole width from the first picture on.
  const punch = (first && scene.setting !== 'horse_chase' ? 0.42 : 0.06) * (1 - ease(t / (first ? 0.7 : 0.3))) + (shot.n ? 0.14 : 0);
  const zoom = { static: 1.02, zoom_in: 1.02 + 0.16 * k, zoom_out: 1.18 - 0.16 * k, pan_left: 1.1, pan_right: 1.1, shake: 1.06, close_up: 1.08 }[scene.camera] * 1.09 + punch;
  // One hit that dies out within half a second.
  const jolt = scene.camera === 'shake' ? 26 * Math.exp(-t * 8) : 0;
  const dx = scene.camera === 'pan_left' ? 40 - 80 * k : scene.camera === 'pan_right' ? -40 + 80 * k : 0;
  c.translate(SF_WIDTH / 2 + dx * depth, 1000 + jolt * Math.cos(t * 26));
  if (shot.n) c.rotate((shot.n % 4 ? -0.035 : 0.035) * ease(shot.since / 0.9));
  c.scale(1.06 + (zoom - 1.06) * depth, 1.06 + (zoom - 1.06) * depth);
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

function headline(c: Ctx, text: string, t: number, index: number) {
  if (!text) return;
  // Pops up, drops in or swings in, in turn. In the very first picture it is simply there.
  const k = index ? spring(t / 0.34) : 1;
  const way = index % 3;
  c.save();
  c.translate(SF_WIDTH / 2, 330 - (way === 1 ? 420 * (1 - k) : 0));
  if (way !== 1) c.scale(0.55 + 0.45 * k, 0.55 + 0.45 * k);
  c.rotate((way === 1 ? 0.02 : -0.025) + (way === 2 ? 0.28 * (1 - k) : 0));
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

/** Counting people out loud: quick at first, then the last three one by one with the voice. */
const ALOUD = [0.43, 0.6, 0.75, 0.86] as const;
/** A big running number; it reaches its end at three quarters of the scene and then gives one kick. */
export const tallyAt = (n: SfCounter, k: number, aloud = false) => aloud
  ? (k >= ALOUD[0] ? n.to - 3 + ALOUD.filter((at) => k >= at).length - 1 : n.from + Math.trunc(((n.to - 3 - n.from) * k) / ALOUD[0]))
  : n.from + Math.trunc((n.to - n.from) * Math.min(1, Math.max(0, (k - 0.12) / 0.6)));
function tally(c: Ctx, n: SfCounter, t: number, dur: number, aloud: boolean) {
  const end = aloud ? ALOUD[3] : 0.72;
  const k = t / dur;
  const hit = Math.max(0, k - end) * dur;
  const kick = k > end ? 0.22 * Math.exp(-hit * 7) * Math.cos(hit * 22) : 0;
  c.save();
  c.translate(SF_WIDTH / 2, 300);
  c.scale(1 + kick, 1 + kick);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  for (const [text, px, y] of [[String(tallyAt(n, k, aloud)), 250, 0], [n.label.toUpperCase(), 84, 168]] as const) {
    const s = fitFont(c, text, 900, px);
    c.lineWidth = s * 0.2;
    c.strokeStyle = INK;
    c.strokeText(text, 0, y);
    c.fillStyle = y ? '#ffffff' : YELLOW;
    c.fillText(text, 0, y);
  }
  c.restore();
}
/** Acts follow each other with a quick push into the new picture. */
function flash(c: Ctx, from: CanvasImageSource, k: number) {
  c.save();
  c.globalAlpha = (1 - k) ** 2;
  c.translate(SF_WIDTH / 2, SF_HEIGHT / 2);
  c.scale(1 + k * 0.35, 1 + k * 0.35);
  c.drawImage(from, -SF_WIDTH / 2, -SF_HEIGHT / 2);
  c.restore();
}

const CHANGE = 0.3;
/** How one scene becomes the next: a push, a circle that opens, or a plain cut. */
function transition(c: Ctx, from: CanvasImageSource, index: number, t: number) {
  if (t >= CHANGE || !index || index % 3 === 0) return;
  const k = ease(t / CHANGE);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (index % 3 === 1) {
    const x = SF_WIDTH * (1 - k);
    c.drawImage(c.canvas, x, 0);
    c.drawImage(from, x - SF_WIDTH, 0);
    c.fillStyle = YELLOW;
    c.fillRect(x - 16, 0, 32, SF_HEIGHT);
  } else {
    const r = 1150 * k;
    c.beginPath();
    c.rect(0, 0, SF_WIDTH, SF_HEIGHT);
    c.arc(540, 880, r, 0, TAU, true);
    c.save();
    c.clip();
    c.drawImage(from, 0, 0);
    c.restore();
    c.beginPath();
    c.arc(540, 880, r, 0, TAU);
    c.lineWidth = 26;
    c.strokeStyle = YELLOW;
    c.stroke();
  }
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

const sheets: Ctx[] = [];
/** An empty sheet to draw a layer on, used again for every picture. Without support everything goes straight onto the picture. */
function sheet(n: number, w = SF_WIDTH, h = SF_HEIGHT): Ctx | undefined {
  if (typeof OffscreenCanvas === 'undefined') return undefined;
  const c = (sheets[n] ??= new OffscreenCanvas(w, h).getContext('2d') as unknown as Ctx);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, w, h);
  return c;
}

/** Paper fibres: the same quiet speckles in every picture, so nothing flickers. */
let fibres: CanvasPattern | null | undefined;
function grain(c: Ctx) {
  if (fibres === undefined) {
    const tile = sheet(3, 256, 256);
    if (!tile) return;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) {
      tile.fillStyle = i % 2 ? 'rgb(255 255 255 / 0.13)' : 'rgb(40 30 20 / 0.1)';
      tile.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 5, 1 + rnd() * 1.5);
    }
    fibres = c.createPattern(tile.canvas, 'repeat');
  }
  if (!fibres) return;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = fibres;
  c.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  c.restore();
}

/** Lays the figures on the picture as cut-outs with a paper edge and a shadow. */
function sticker(c: Ctx, cast: Ctx) {
  const edge = sheet(1)!;
  for (let i = 0; i < 16; i++) edge.drawImage(cast.canvas, Math.cos((i / 16) * TAU) * 9, Math.sin((i / 16) * TAU) * 9);
  edge.globalCompositeOperation = 'source-in';
  edge.fillStyle = '#f7f2e6';
  edge.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  c.save();
  c.shadowColor = 'rgb(20 26 40 / 0.5)';
  c.shadowBlur = 26;
  c.shadowOffsetX = 12;
  c.shadowOffsetY = 16;
  c.drawImage(edge.canvas, 0, 0);
  c.restore();
  c.drawImage(cast.canvas, 0, 0);
}

/** The background out of focus, like a camera that looks at the figures. */
function soften(c: Ctx, back: Ctx, px: number) {
  if (px && 'filter' in c) {
    c.filter = `blur(${px}px)`;
    // A little larger, so the blur never reaches past the edge.
    c.drawImage(back.canvas, -40, -70, SF_WIDTH + 80, SF_HEIGHT + 140);
    c.filter = 'none';
  } else c.drawImage(back.canvas, 0, 0);
}

/** Low sun on the figures: warm on the side of the light, cool on the other. */
function sunlit(c: Ctx, cast: Ctx) {
  const light = cast.createLinearGradient(120, 300, 960, 1300);
  const lit = DARK ? '150 190 255' : '255 196 120';
  light.addColorStop(0, `rgb(${lit} / 0.34)`);
  light.addColorStop(0.45, `rgb(${lit} / 0)`);
  light.addColorStop(1, 'rgb(44 30 92 / 0.32)');
  cast.setTransform(1, 0, 0, 1, 0, 0);
  cast.globalCompositeOperation = 'source-atop';
  cast.fillStyle = light;
  cast.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  c.save();
  c.shadowColor = DARK ? 'rgb(170 200 255 / 0.6)' : 'rgb(255 214 150 / 0.75)';
  c.shadowBlur = 22;
  c.shadowOffsetX = -5;
  c.shadowOffsetY = -5;
  c.drawImage(cast.canvas, 0, 0);
  c.restore();
}

/** The drawn figures take on the light of the 3D set, with a thin bright edge. */
function relit(c: Ctx, cast: Ctx, m: Mood) {
  cast.setTransform(1, 0, 0, 1, 0, 0);
  cast.globalCompositeOperation = 'source-atop';
  const [from, to] = m.right ? [960, 120] : [120, 960];
  const light = cast.createLinearGradient(from, 300, to, 1300);
  light.addColorStop(0, `rgb(${m.key} / ${m.lit})`);
  light.addColorStop(0.5, `rgb(${m.key} / 0)`);
  light.addColorStop(1, `rgb(${m.shade} / ${m.dim})`);
  cast.fillStyle = light;
  cast.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  if (m.dark) {
    cast.fillStyle = `rgb(${m.shade} / ${m.dark})`;
    cast.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  }
  c.save();
  c.shadowColor = `rgb(${m.rim} / 0.42)`;
  c.shadowBlur = 10;
  c.shadowOffsetX = m.right ? 4 : -4;
  c.shadowOffsetY = -4;
  c.drawImage(cast.canvas, 0, 0);
  c.restore();
}

/** Light places glow a little, like through a lens; corners get darker. */
function lens(c: Ctx) {
  const small = sheet(5, 135, 240);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (small) {
    small.drawImage(c.canvas, 0, 0, 135, 240);
    small.globalCompositeOperation = 'multiply';
    small.drawImage(small.canvas, 0, 0);
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.34;
    c.imageSmoothingQuality = 'high';
    c.drawImage(small.canvas, 0, 0, SF_WIDTH, SF_HEIGHT);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  const corners = c.createRadialGradient(540, 900, 660, 540, 940, 1260);
  corners.addColorStop(0, 'rgb(10 8 24 / 0)');
  corners.addColorStop(1, 'rgb(10 8 24 / 0.55)');
  c.fillStyle = corners;
  c.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  c.restore();
}

/** One picture in a 3D set: the set, the shadows and light of the figures, the figures themselves, and what stands before them. */
function onStage(page: Ctx, stage: Stage, id: SfSet3d, t: number, shot: Shot3d, places: { x: number; draw: (c: Ctx) => void }[]) {
  const mood = stage.back(id, t, shot, (c) => places.forEach((p) => p.draw(c as unknown as Ctx)));
  page.save();
  page.setTransform(1, 0, 0, 1, 0, 0);
  // Near a face the set is slightly out of focus.
  if (shot.close && 'filter' in page) page.filter = 'blur(1.6px)';
  page.drawImage(stage.canvas, shot.close ? -8 : 0, shot.close ? -14 : 0, SF_WIDTH + (shot.close ? 16 : 0), SF_HEIGHT + (shot.close ? 28 : 0));
  if (shot.close && 'filter' in page) page.filter = 'none';
  const people = sheet(2)!;
  for (const p of places) {
    people.save();
    people.setTransform(...stage.spot(p.x));
    people.translate(-p.x, -(GROUND + 6));
    p.draw(people);
    people.restore();
  }
  relit(page, people, mood);
  if (stage.front(shot)) page.drawImage(stage.canvas, 0, 0);
  page.restore();
  lens(page);
}

/** In a cell: hide with a soup bowl digs a hole in the floor, play dead and dizzy slides through the food slot of the door. */
export function cellTrick(c: Ctx, f: SfFigure, x: number, size: number, t: number, setting: SfSetting) {
  if (f.action === 'hide') {
    const dip = 26 * Math.sin(t * 9);
    flat(c, '#0b0a10', () => oval(c, x, GROUND - 4, 250, 46));
    c.save();
    c.beginPath();
    c.rect(x - 700, -400, 1400, GROUND + 400);
    c.clip();
    c.translate(0, 235 + dip);
    figure(c, { ...f, action: 'fight' }, x, size, false, t, setting, false);
    c.restore();
    // Earth that flies out, and lands on a heap.
    for (let i = 0; i < 9; i++) {
      const k = (t * 1.1 + i / 9) % 1;
      const side = i % 2 ? 1 : -1;
      shape(c, i % 3 ? '#7a5538' : '#5d3f2a', () => oval(c, x + side * (90 + 260 * k), GROUND - 30 - 620 * k * (1 - k) * (1 + (i % 3) * 0.3), 15 + (i % 3) * 6), 6);
    }
    for (const k of [-1, 1]) shape(c, '#7a5538', () => (c.moveTo(x + k * 190, GROUND + 26), c.quadraticCurveTo(x + k * 300, GROUND - 60 - 70 * Math.min(1, t / 3), x + k * 430, GROUND + 26), c.closePath()), 8);
    for (const [dx, r] of [[-120, 0.12], [40, -0.08]]) {
      c.save();
      c.translate(x + dx, GROUND + 30);
      c.rotate(r);
      shape(c, '#a87b4f', () => c.roundRect(-110, -16, 220, 32, 6), 7);
      c.restore();
    }
    return;
  }
  // The door from the side; he goes from left to right, in jerks.
  const go = Math.min(1, t / 3.2);
  const along = x - 330 + 640 * (go + 0.035 * Math.sin(go * 38));
  const y = 960;
  c.save();
  c.translate(along, y);
  c.scale(1, 0.62 + 0.05 * Math.sin(t * 11));
  c.rotate(Math.PI / 2 + 0.03 * Math.sin(t * 13));
  c.translate(-x, -(GROUND - 260));
  figure(c, { ...f, action: 'idle' }, x, size, false, t, setting, false);
  c.restore();
  for (const [top, bottom] of [[-500, y - 92], [y + 92, GROUND + 6]]) {
    shape(c, '#5b6675', () => c.roundRect(x - 52, top, 104, bottom - top, 6), 9);
    flat(c, '#8995a5', () => c.rect(x - 38, top + 10, 14, bottom - top - 20));
    for (let r = top + 40; r < bottom - 20; r += 90) flat(c, '#2f3743', () => oval(c, x + 18, r, 9));
  }
  for (const e of [y - 92, y + 92]) shape(c, '#a5653a', () => c.roundRect(x - 70, e - 13, 140, 26, 8), 7);
}

/** Beams of light from the top left and darker corners. */
function filmLight(c: Ctx, t: number) {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < (DARK ? 0 : 4); i++) {
    const x = -260 + i * 230 + 24 * Math.sin(t * 0.35 + i);
    const beam = c.createLinearGradient(x, 0, x + 620, 1500);
    beam.addColorStop(0, `rgb(255 205 140 / ${0.2 - i * 0.03})`);
    beam.addColorStop(1, 'rgb(255 205 140 / 0)');
    c.fillStyle = beam;
    c.beginPath();
    poly(c, [x, -20, x + 110, -20, x + 900, 1500, x + 560, 1500]);
    c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  const corners = c.createRadialGradient(540, 900, 640, 540, 940, 1240);
  corners.addColorStop(0, 'rgb(24 12 40 / 0)');
  corners.addColorStop(1, 'rgb(24 12 40 / 0.5)');
  c.fillStyle = corners;
  c.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  c.restore();
}

let coast: number[][] | undefined;
/** Unpacked once: rings of lon, lat in degrees. */
const coastline = () =>
  (coast ??= COAST.split(';').map((ring) => {
    let [x, y] = [0, 0];
    return ring.split(' ').flatMap((p) => {
      const [dx, dy] = p.split(',').map(Number);
      return [(x += dx) / 10, (y += dy) / 10];
    });
  }));
const mercator = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (Math.max(-75, Math.min(82, lat)) * Math.PI) / 360)) * 180) / Math.PI;

/** Where a place lands on the picture: all places fit between the headline and the figures. */
export function project(places: SfPlace[]): (lat: number, lon: number) => [number, number] {
  const xs = places.map((p) => p.lon);
  const ys = places.map((p) => mercator(p.lat));
  const [x0, x1, y0, y1] = places.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [-20, 60, -5, 60];
  // Never closer than the coastline is precise.
  const k = Math.min(48, 640 / Math.max(1, x1 - x0), 400 / Math.max(1, y1 - y0));
  return (lat, lon) => [540 + (lon - (x0 + x1) / 2) * k, 740 - (mercator(lat) - (y0 + y1) / 2) * k];
}

/** A real map on which the route of the story is drawn, place by place. */
function atlas(c: Ctx, places: SfPlace[], t: number, dur: number) {
  const at = project(places);
  const dark = STYLE === STYLES.night;
  flat(c, dark ? '#1d3158' : '#4c93b8', () => c.rect(-400, -400, 1900, 2800));
  c.beginPath();
  for (let i = -8; i < 20; i++) (c.moveTo(i * 130, -400), c.lineTo(i * 130, 2400), c.moveTo(-400, i * 130), c.lineTo(1500, i * 130));
  c.lineWidth = 3;
  c.strokeStyle = 'rgb(255 255 255 / 0.1)';
  c.stroke();
  shape(
    c,
    dark ? '#6a5f94' : '#ecd9a6',
    () => {
      for (const ring of coastline()) {
        const pts: number[] = [];
        let [l, r, u, d] = [Infinity, -Infinity, Infinity, -Infinity];
        for (let i = 0; i < ring.length; i += 2) {
          const [x, y] = at(ring[i + 1], ring[i]);
          pts.push(x, y);
          [l, r, u, d] = [Math.min(l, x), Math.max(r, x), Math.min(u, y), Math.max(d, y)];
        }
        if (r > -400 && l < 1500 && d > -400 && u < 2400) poly(c, pts);
      }
    },
    6,
  );
  const spots = places.map((p) => at(p.lat, p.lon));
  const legs = spots.length - 1;
  // The route is complete at three fifths of the scene, so there is time to read the last name.
  const done = legs > 0 ? legs * ease((t - 0.35) / Math.max(0.6, dur * 0.6 - 0.35)) : 0;
  const line: [number, number][] = [];
  for (let i = 0; i < legs; i++) {
    const [[ax, ay], [bx, by]] = [spots[i], spots[i + 1]];
    const bow = (i % 2 ? -0.16 : 0.16) * (bx < ax ? -1 : 1);
    const [mx, my] = [(ax + bx) / 2 + (by - ay) * bow, (ay + by) / 2 - (bx - ax) * bow];
    for (let j = 0; j <= 30; j++) {
      const q = Math.min(j / 30, done - i);
      if (q < 0) break;
      line.push([(1 - q) ** 2 * ax + 2 * q * (1 - q) * mx + q * q * bx, (1 - q) ** 2 * ay + 2 * q * (1 - q) * my + q * q * by]);
      if (q < j / 30) break;
    }
  }
  if (line.length > 1)
    for (const [w, col] of [[24, INK], [12, YELLOW]] as const) {
      c.beginPath();
      line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.lineWidth = w;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = col;
      c.stroke();
    }
  spots.forEach(([x, y], i) => {
    const since = legs > 0 && i ? (done >= i - 0.02 ? 1 : 0) : ease(t / 0.3);
    if (!since) return;
    flat(c, glowOf(0.35), () => oval(c, x, y, 34 + 8 * Math.sin(t * 3)));
    shape(c, i === legs || !legs ? '#e23d4b' : '#ffffff', () => oval(c, x, y, 17), 7);
    // The name stays clear of the line: on the far side from the neighbour.
    const other = spots[i ? i - 1 : 1];
    const up = !other || other[1] >= y;
    const px = fitFont(c, places[i].name.toUpperCase(), 420, 46);
    const w = c.measureText(places[i].name.toUpperCase()).width + 44;
    const cx = Math.max(w / 2 + 110, Math.min(SF_WIDTH - 110 - w / 2, x));
    const cy = y + (up ? -72 : 72);
    shape(c, '#fffaf0', () => c.roundRect(cx - w / 2, cy - px * 0.72, w, px * 1.44, 14), 6);
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(places[i].name.toUpperCase(), cx, cy + 3);
  });
  if (line.length > 1 && done < legs) shape(c, YELLOW, () => oval(c, line[line.length - 1][0], line[line.length - 1][1], 20), 7);
}

/** index is the place in the Short, from the last picture of the scene before it: both only for the changes between scenes.
 * Draws one picture of a scene at time t (seconds in the scene). demo puts the DEMO DATA label in the picture itself. */
export function drawScene(page: Ctx, scene: SfScene, t: number, opts: { demo?: boolean; style?: StyleBible; picture?: ImageBitmap; look?: SfLook; index?: number; from?: CanvasImageSource } = {}) {
  const index = opts.index ?? 0;
  const stage = theStage();
  STYLE = STYLES[opts.look ?? 'night'];
  [FAR, MID, NEAR] = STYLE.far;
  AIR = undefined;
  DARK = false;
  const look = opts.style;
  YELLOW = look?.palette.main ?? '#ffd60a';
  INK = look && look.palette.dark !== '#07070c' ? look.palette.dark : '#0a0910';
  ACCENT = look?.palette.accent ?? '#2f8cff';
  LINE = (look?.lineWidth ?? 9) * (STYLE.deep ? 1.3 : 1);
  const dark = look?.palette.dark ?? '#07070c';
  const dur = scene.durationSec ?? 3;
  page.setTransform(1, 0, 0, 1, 0, 0);
  // A film picture draws the background on a sheet of its own, to make it soft afterwards.
  const back = STYLE.finish === 'film' ? sheet(0) : undefined;
  let c = back ?? page;
  const sky = c.createLinearGradient(0, 0, 0, SF_HEIGHT);
  sky.addColorStop(0, dark);
  sky.addColorStop(0.55, look && look.palette.dark !== '#07070c' ? '#14121f' : (TINT[scene.setting] ?? '#14121f'));
  sky.addColorStop(1, dark);
  if (STYLE.sky) {
    // A new list of stops: two on the same spot would mix with the night.
    const day = c.createLinearGradient(0, 0, 0, GROUND);
    day.addColorStop(0, STYLE.sky[0]);
    day.addColorStop(1, STYLE.sky[1]);
    c.fillStyle = day;
  } else c.fillStyle = sky;
  c.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
  const setting = scene.setting;
  const cast = scene.figures.slice(0, setting === 'map' ? 1 : 2).map((f, i, all) => {
    const two = all.length > 1;
    // Two figures never share a spot, whatever the script says.
    // A horse is long and needs room; so do a sun and a moon with a price tag.
    const room = f.role === 'mare' || f.role === 'stallion' ? 0.76 : setting === 'price_sky' ? 0.8 : (two && WIDE[setting]) || 1;
    // On a map there is one figure, away from the lowest place.
    const low = setting === 'map' && scene.places?.length ? scene.places.reduce((a, b) => (b.lat < a.lat ? b : a)) : undefined;
    const side = low ? (project(scene.places!)(low.lat, low.lon)[0] > 540 ? -1 : 1) : two ? (i === 0 ? (all[1].side === 'left' ? 1 : -1) : all[1].side === 'left' ? -1 : 1) : { left: -0.5, center: 0, right: 0.5 }[f.side];
    return { f, x: 540 + side * (setting === 'map' ? 300 : setting === 'horse_meet' ? 262 : two && WIDE[setting] ? 262 : 222) - (QUADS.has(f.role) && f.action === 'run' ? 58 : 0), size: (two ? 1.02 : 1.14) * (BUILD[f.role] ?? 1) * room * (setting === 'map' ? 0.5 : 1), flip: side > 0 && !(QUADS.has(f.role) && ['run', 'push'].includes(f.action)), t: ONCE.has(f.action) || swings(f) ? t : t + i * 0.37, two, enter: 0 };
  });
  const film = STYLE.deep && stage && scene.act && !opts.picture ? theActs()?.actAt(scene.act, t, dur, scene) : undefined;
  if (film && stage) {
    stage.film(film, t);
    page.fillRect(0, 0, SF_WIDTH, SF_HEIGHT);
    page.drawImage(stage.canvas, 0, 0);
    page.setTransform(1, 0, 0, 1, 0, 0);
    film.over?.(page);
    if (scene.counter) tally(page, scene.counter, t, dur, scene.act === 'alps_count');
    else if (!index) headline(page, scene.text.toUpperCase(), t, index);
    if (opts.from && index && t < 0.16) flash(page, opts.from, t / 0.16);
    if (opts.demo) demoLabel(page);
    return;
  }
  if (STYLE.deep && stage && !opts.picture && (SF_SETS_3D as readonly string[]).includes(setting) && !cast.some((x) => x.f.action === 'thrown')) {
    const opening = !!opts.from && !index;
    const now = shotAt(scene, t, dur, opening);
    // Smaller than in the flat looks: the set may be seen. The camera brings them close again.
    for (const x of cast) [x.x, x.size] = [540 + (x.x - 540) * 0.88, x.size * 0.8];
    const about = [...cast].sort((a, b) => Number(b.f.action === 'talk') - Number(a.f.action === 'talk'));
    const face = about[Math.floor(now.n / 2) % Math.max(1, about.length)];
    const trick = CELLS.has(setting) ? cast.find((x) => (x.f.action === 'hide' && x.f.prop === 'mug') || (x.f.action === 'play_dead' && x.f.expression === 'dizzy')) : undefined;
    const close = now.close && !!face && !trick && !(t < LAND + 0.4 && face.f.action === 'fall');
    const head = close ? steadyHead((at) => headAt(face.f, face.x, face.size, face.flip, at, setting), face.t) : { x: 540, y: 900 };
    const jolt = scene.camera === 'shake' ? 0.09 * Math.exp(-t * 8) * Math.cos(t * 26) : 0;
    onStage(page, stage, setting as SfSet3d, t, { move: index * 5 + now.n, close, k: now.since / now.length, dk: 1 / SF_FPS / now.length, opening: opening && !now.n, head, jolt }, cast.map((x) => ({ x: x.x, draw: (to) => x === trick ? cellTrick(to, x.f, x.x, x.size, t, setting) : figure(to, x.f, x.x, x.size, x.flip, x.t, setting, x.two) })));
    // Only the question of the first scene; after that the subtitles do the talking and the picture stays free.
    if (!index) headline(page, scene.text.toUpperCase(), t, index);
    if (opts.demo) demoLabel(page);
    return;
  }
  // On a plain cut they hop in from their own side; the very first picture is complete at once.
  if (opts.from && index && index % 3 === 0 && setting !== 'falling') cast.forEach((x) => (x.enter = ONCE.has(x.f.action) ? 0 : (x.flip ? 1 : -1) * 620 * (1 - spring(t / 0.42))));
  // The camera only goes to someone who is still there; a throw is seen from start to end.
  const present = cast.filter((x) => x.f.action !== 'thrown' || setting === 'falling');
  const shot = shotAt(scene, t, dur, !!opts.from && !index);
  const flying = present.length < cast.length && t < 1.4;
  const near = shot.close && setting !== 'map' && present.length && !flying && !(t < LAND + 0.4 && present.some((x) => x.f.action === 'fall'));
  const order = [...present].sort((a, b) => Number(b.f.action === 'talk') - Number(a.f.action === 'talk'));
  const on = order[Math.floor(shot.n / 2) % Math.max(1, order.length)];
  const head = near ? steadyHead((at) => headAt(on.f, on.x, on.size, on.flip, at, setting), on.t) : undefined;
  const aim = (depth: number) => {
    if (setting === 'map') {
      // Slowly closer, never so far that a name falls off.
      const zoom = 1 + 0.05 * ease(t / dur);
      c.translate(540, 760);
      c.scale(zoom, zoom);
      c.translate(-540, -760);
      return;
    }
    return head ? closeUp(c, head, shot, depth) : camera(c, scene, t, dur, shot, depth, !!opts.from && !index);
  };
  const cut = STYLE.finish === 'cut';
  // What is far away moves less than the figures, except where they belong to it: a throw through a window, a fall.
  const fixed = setting === 'map' || setting === 'falling' || setting.startsWith('raft') || cast.some((x) => ONCE.has(x.f.action));
  c.save();
  c.save();
  aim(fixed ? 1 : back ? 0.6 : 0.72);
  const glow = c.createRadialGradient(540, 840, 60, 540, 840, 620);
  glow.addColorStop(0, glowOf(STYLE.glow));
  glow.addColorStop(1, glowOf(0));
  c.fillStyle = glow;
  c.fillRect(-200, 0, SF_WIDTH + 400, SF_HEIGHT);
  AIR = STYLE.air;
  CUT = cut;
  if (opts.picture) backdrop(c, opts.picture, scene, t, dur, dark);
  else if (setting === 'map') atlas(c, scene.places ?? [], t, dur);
  else SETTINGS[setting](c, t);
  if (!AFLOAT.has(setting) && !opts.picture) {
    const floor = c.createLinearGradient(0, GROUND - 20, 0, SF_HEIGHT);
    floor.addColorStop(0, aired(FLOOR[setting] ?? '#3a3460'));
    floor.addColorStop(1, STYLE.ground);
    c.fillStyle = floor;
    c.fillRect(-200, GROUND - 20, SF_WIDTH + 400, SF_HEIGHT);
    // Lines that run towards you, so there is a floor and not a black bar.
    c.beginPath();
    for (let i = -7; i <= 7; i++) (c.moveTo(540 + i * 110, GROUND - 16), c.lineTo(540 + i * 330, SF_HEIGHT));
    for (const y of [60, 170, 340]) (c.moveTo(-200, GROUND + y), c.lineTo(SF_WIDTH + 200, GROUND + y));
    c.lineWidth = 5;
    c.strokeStyle = 'rgb(10 9 22 / 0.3)';
    if (!OUTSIDE.has(setting)) c.stroke();
    flat(c, STYLE.sky ? INK : YELLOW, () => c.rect(-200, GROUND - 22, SF_WIDTH + 400, 7));
  }
  AIR = undefined;
  CUT = false;
  c.restore();
  if (back) {
    c.restore();
    c = page;
    soften(c, back, setting === 'map' ? 0 : head ? 15 : 5);
    c.save();
  }
  if (cut) grain(c);
  aim(1);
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
  // Whoever flies away goes behind the one who throws.
  const people = STYLE.finish ? sheet(2) : undefined;
  if (people) {
    c = people;
    c.save();
    aim(1);
  }
  [...cast].sort((a, b) => Number(b.f.action === 'thrown') - Number(a.f.action === 'thrown')).forEach((x) => figure(c, x.f, x.x + x.enter, x.size, x.flip, x.t, setting, x.two && present.length > 1));
  if (people) {
    people.restore();
    c = page;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    (cut ? sticker : sunlit)(c, people);
    c.restore();
  }
  AIR = STYLE.air && [STYLE.air[0], STYLE.air[1] * 0.5];
  CUT = cut;
  if (!opts.picture) FRONTS[setting]?.(c, t);
  AIR = undefined;
  CUT = false;
  c.restore();
  if (STYLE.finish === 'film') filmLight(c, t);
  headline(c, scene.text.toUpperCase(), t, index);
  if (opts.from) transition(c, opts.from, index, t);
  if (opts.demo) demoLabel(c);
}

function demoLabel(c: Ctx) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = `700 34px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgb(255 255 255 / 0.75)';
  c.fillText('DEMO DATA', SF_WIDTH / 2, 190);
}

/** Which word of a subtitle is being said: longer words take longer. */
export function wordAt(cue: SubtitleCue, t: number): number {
  const words = cue.text.split(' ');
  const total = words.reduce((n, w) => n + w.length + 1, 0);
  let left = ((t - cue.start) / Math.max(0.05, cue.end - cue.start)) * total;
  const i = words.findIndex((w) => (left -= w.length + 1) < 0);
  return i < 0 ? words.length - 1 : i;
}

/** Large subtitles in the picture itself, with the spoken word in yellow. */
export function drawCaption(c: Ctx, cue: SubtitleCue, t: number, y: number) {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  const px = fitFont(c, cue.text, 900, 108);
  const words = cue.text.split(' ');
  const gap = px * 0.3;
  const wide = words.map((w) => c.measureText(w).width);
  const on = wordAt(cue, t);
  const pop = 0.9 + 0.1 * ease((t - cue.start) / 0.1);
  c.translate(SF_WIDTH / 2, y);
  c.scale(pop, pop);
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = px * 0.24;
  c.strokeStyle = INK;
  let x = -(wide.reduce((a, b) => a + b, 0) + gap * (words.length - 1)) / 2;
  const at = wide.map((w) => (x += w + gap) - w - gap);
  words.forEach((w, i) => c.strokeText(w, at[i], 0));
  words.forEach((w, i) => {
    c.fillStyle = i === on ? YELLOW : '#ffffff';
    c.fillText(w, at[i], 0);
  });
  c.restore();
}
