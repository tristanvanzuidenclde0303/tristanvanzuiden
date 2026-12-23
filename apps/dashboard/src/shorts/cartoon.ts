import { SF_HEIGHT, SF_WIDTH, type SfAction, type SfExpression, type SfFigure, type SfLook, type SfProp, type SfRole, type SfScene, type SfSetting, type StyleBible } from '@sbos/types';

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
}
const STYLES: Record<SfLook, Style> = {
  night: { far: ['#2d2a4c', '#3d3764', '#524b7c'], head: 1, wide: 1, tall: 1, eyes: 1, glow: 0.3, ground: '#15121f' },
  sunny: { sky: ['#3fa7ee', '#d6f1ff'], far: ['#8fb6d8', '#7aa58c', '#c79a72'], air: ['#cfeaff', 0.3], head: 1.17, wide: 1.06, tall: 0.93, eyes: 1.12, glow: 0.18, ground: '#5b7f86' },
  storybook: { sky: ['#e8cf97', '#fbeed0'], far: ['#b99b6c', '#a48354', '#8c6c44'], air: ['#e9cd94', 0.46], head: 0.9, wide: 0.84, tall: 1.1, eyes: 0.8, glow: 0.12, ground: '#8f7048' },
};
let STYLE = STYLES.night;
let AIR: Style['air'];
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
};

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
const OUTSIDE = new Set<SfSetting>(['castle', 'village', 'battlefield', 'market', 'forest', 'desert', 'egypt', 'dung_heap', 'road', 'street', 'trench', 'arena', 'tank_camp', 'pirate_ship', 'island', 'speaker_truck', 'theater', 'chariot_race', 'no_mans_land', 'no_mans_night', 'trench_night']);
const FLOOR: Partial<Record<SfSetting, string>> = { battlefield: '#5a3b30', market: '#4a4058', dung_heap: '#4a3218', desert: '#8a6a38', egypt: '#8a6a38', forest: '#1f4a3a', road: '#3a5a3e', castle: '#2c4a4a', village: '#31503f', tavern: '#6b4428', office: '#5d3d28', window: '#6b3f38', throne_room: '#6a2a48', courtroom: '#5d4438', rome: '#6a5a68', trench: '#5d4029', arena: '#c49a5e', temple: '#b8b0a0', tank_camp: '#3f5236', pirate_ship: '#7a4d2b', island: '#d9b46c', speaker_truck: '#3f5236', theater: '#d8c49a', chariot_race: '#c49a5e', no_mans_land: '#e6eef6', no_mans_night: '#7f90b5', trench_night: '#5d4029' };
/** A little colour of its own for every kind of place. */
const TINT: Partial<Record<SfSetting, string>> = { castle: '#1b2547', throne_room: '#38173a', village: '#1c2a45', church: '#1b2150', battlefield: '#3b1f22', market: '#2c2348', courtroom: '#2d2030', street: '#1a2a48', forest: '#12302e', sea: '#15304f', desert: '#40291a', rome: '#33244a', egypt: '#40291f', laboratory: '#1b2c33', dung_heap: '#1a2a4a', road: '#1b2f55', trench: '#26364f', longship: '#1f4468', arena: '#3a6ea0', temple: '#3f78ab', tank_camp: '#22364a', pirate_ship: '#1f4468', island: '#2a5f86', speaker_truck: '#22364a', theater: '#33244a', chariot_race: '#3a6ea0', no_mans_land: '#6f94b8', no_mans_night: '#16244a', trench_night: '#16244a' };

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
  return f.prop === 'chains' ? { ...p, left: -0.36, right: -0.36 } : p;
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
  if (role === 'longhair') shape(c, '#d9a83c', () => c.roundRect(-150, -110, 300, 260, 100));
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
  const blink = shut || t % 2.6 > 2.48;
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
  else if (f.expression === 'angry')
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

/** Where a figure's head is on the stage, so the camera can follow it. */
function headAt(f: SfFigure, x: number, size: number, flip: boolean, t: number, setting: SfSetting) {
  const p = poseAt(f, t, setting);
  return { x: x + (flip ? -1 : 1) * (p.x + Math.sin(p.rot) * 200) * size, y: GROUND + 6 + (p.y - 250 - 202 * Math.cos(p.rot)) * size * STYLE.tall };
}

function figure(c: Ctx, f: SfFigure, x: number, size: number, flip: boolean, t: number, setting: SfSetting, toOther: boolean) {
  const look = LOOKS[f.role];
  const skin = look.skin ?? SKIN;
  const p = poseAt(f, t, setting);
  if (!p.size) return;
  // Hands that touch each other or the face go in front.
  const front = f.prop === 'chains' || ['clap', 'hide', 'cheer'].includes(f.action);
  // A quick squash on every cut: nobody ever just appears.
  const stretch = p.stretch * (1 + 0.13 * Math.exp(-t * 8) * Math.cos(t * 20));
  const away = 1 - (p.size - 0.2) / 0.8;
  const robe = ['angel', 'king', 'queen', 'pope', 'monk', 'judge', 'scholar', 'doctor', 'pharaoh', 'nero'].includes(f.role);
  c.save();
  c.translate(x + (540 - x) * 0.45 * away, GROUND + 6 - 330 * away - 260 * Math.sin(Math.min(1, away) * Math.PI * 0.6));
  c.scale(size * p.size, size * p.size);
  if (setting !== 'falling' && !away) flat(c, 'rgb(0 0 0 / 0.4)', () => oval(c, p.x, 6, 150 - Math.min(60, -p.y * 0.3), 20));
  if (flip) c.scale(-1, 1);
  motion(c, f, p, t, setting);
  c.translate(p.x, p.y);
  c.translate(0, -250);
  c.rotate(p.rot);
  c.translate(0, 250);
  c.scale((2 - stretch) * STYLE.wide, stretch * STYLE.tall);
  if (f.role === 'angel')
    [-1, 1].forEach((k) => shape(c, '#ffffff', () => (c.moveTo(k * 60, -300), c.quadraticCurveTo(k * 190, -480 - 40 * Math.sin(t * 6), k * 290, -400 - 50 * Math.sin(t * 6)), c.quadraticCurveTo(k * 280, -270, k * 190, -210), c.quadraticCurveTo(k * 120, -190, k * 60, -220), c.closePath())));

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
  if (!front) arm(-1, p.left);
  // Body
  solid(c, look.body, () => {
    c.moveTo(-88, -340);
    c.quadraticCurveTo(0, -374, 88, -340);
    c.quadraticCurveTo(robe ? 150 : 132, -200, robe ? 142 : 104, robe ? -56 : -112);
    c.quadraticCurveTo(0, robe ? -30 : -84, robe ? -142 : -104, robe ? -56 : -112);
    c.quadraticCurveTo(robe ? -150 : -132, -200, -88, -340);
  }, () => oval(c, -120, -190, 96, 200));
  if (['king', 'queen', 'pope', 'judge'].includes(f.role)) flat(c, look.trim, () => c.roundRect(-24, -338, 48, 286, 10));
  else if (f.role === 'caesar') shape(c, look.trim, () => poly(c, [-84, -330, -28, -346, 116, -120, 62, -98]), 6);
  else if (f.role === 'cyclist') flat(c, look.trim, () => [-300, -246, -192, -138].forEach((y) => c.rect(-112, y, 224, 24)));
  else if (f.role !== 'chicken') flat(c, look.trim, () => c.rect(robe ? -132 : -116, -186, robe ? 264 : 232, 28));
  if (f.role === 'roman' || f.role === 'knight') flat(c, look.trim, () => c.roundRect(-60, -320, 120, 100, 20));

  // Head
  c.save();
  c.translate(0, -452 - (STYLE.head - 1) * 90);
  c.rotate(p.rot * 0.8);
  c.scale(STYLE.head / STYLE.wide, STYLE.head / STYLE.tall);
  backOfHead(c, f.role, skin);
  solid(c, skin, () => oval(c, 0, 0, 132, 128), () => oval(c, -128, 34, 62, 120));
  if (f.role === 'horse' || f.role === 'cow') shape(c, f.role === 'cow' ? '#f0b4ae' : '#8f5c31', () => oval(c, 0, 76, 88, 56));
  face(c, f.expression, p.mouth, t, f.role, toOther, ['laugh', 'cheer'].includes(f.action) && f.expression === 'happy', f.action === 'sleep' || f.action === 'facepalm' || (f.action === 'play_dead' && t % 2.4 < 1.5));
  frontOfHead(c, f.role);
  signs(c, f, t, flip, setting);
  c.restore();

  // The yellow scarf every ChronoMischief figure wears.
  shape(c, YELLOW, () => c.roundRect(-92, -350, 184, 44, 22));
  shape(c, YELLOW, () => poly(c, [-70, -318, -22, -318, -34 + 10 * Math.sin(t * 5), -224, -84 + 10 * Math.sin(t * 5), -234]));

  if (front) {
    const [lx, ly] = arm(-1, p.left);
    shape(c, f.role === 'chicken' ? look.body : skin, () => oval(c, lx, ly, 27));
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
  if (f.prop !== 'none') prop(c, f.prop, t);
  shape(c, f.role === 'chicken' ? look.body : skin, () => oval(c, 0, 0, 27));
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
  const punch = (first ? 0.42 : 0.06) * (1 - ease(t / (first ? 0.7 : 0.3))) + (shot.n ? 0.14 : 0);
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

/** index is the place in the Short, from the last picture of the scene before it: both only for the changes between scenes.
 * Draws one picture of a scene at time t (seconds in the scene). demo puts the DEMO DATA label in the picture itself. */
export function drawScene(c: Ctx, scene: SfScene, t: number, opts: { demo?: boolean; style?: StyleBible; picture?: ImageBitmap; look?: SfLook; index?: number; from?: CanvasImageSource } = {}) {
  const index = opts.index ?? 0;
  STYLE = STYLES[opts.look ?? 'night'];
  [FAR, MID, NEAR] = STYLE.far;
  AIR = undefined;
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
  const cast = scene.figures.slice(0, 2).map((f, i, all) => {
    const two = all.length > 1;
    // Two figures never share a spot, whatever the script says.
    const side = two ? (i === 0 ? (all[1].side === 'left' ? 1 : -1) : all[1].side === 'left' ? -1 : 1) : { left: -0.5, center: 0, right: 0.5 }[f.side];
    return { f, x: 540 + side * 222, size: two ? 1.02 : 1.14, flip: side > 0, t: ONCE.has(f.action) ? t : t + i * 0.37, two, enter: 0 };
  });
  // On a plain cut they hop in from their own side; the very first picture is complete at once.
  if (opts.from && index && index % 3 === 0 && setting !== 'falling') cast.forEach((x) => (x.enter = ONCE.has(x.f.action) ? 0 : (x.flip ? 1 : -1) * 620 * (1 - spring(t / 0.42))));
  // The camera only goes to someone who is still there; a throw is seen from start to end.
  const present = cast.filter((x) => x.f.action !== 'thrown' || setting === 'falling');
  const shot = shotAt(scene, t, dur, !!opts.from && !index);
  const flying = present.length < cast.length && t < 1.4;
  const near = shot.close && present.length && !flying && !(t < LAND + 0.4 && present.some((x) => x.f.action === 'fall'));
  const order = [...present].sort((a, b) => Number(b.f.action === 'talk') - Number(a.f.action === 'talk'));
  const on = order[Math.floor(shot.n / 2) % Math.max(1, order.length)];
  const head = near ? steadyHead((at) => headAt(on.f, on.x, on.size, on.flip, at, setting), on.t) : undefined;
  const aim = (depth: number) => (head ? closeUp(c, head, shot, depth) : camera(c, scene, t, dur, shot, depth, !!opts.from && !index));
  // What is far away moves less than the figures, except where they belong to it: a throw through a window, a fall.
  const fixed = setting === 'falling' || cast.some((x) => ONCE.has(x.f.action));
  c.save();
  c.save();
  aim(fixed ? 1 : 0.72);
  const glow = c.createRadialGradient(540, 840, 60, 540, 840, 620);
  glow.addColorStop(0, glowOf(STYLE.glow));
  glow.addColorStop(1, glowOf(0));
  c.fillStyle = glow;
  c.fillRect(-200, 0, SF_WIDTH + 400, SF_HEIGHT);
  AIR = STYLE.air;
  if (opts.picture) backdrop(c, opts.picture, scene, t, dur, dark);
  else SETTINGS[scene.setting](c, t);
  if (setting !== 'sea' && setting !== 'longship' && setting !== 'falling' && !opts.picture) {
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
  c.restore();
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
  [...cast].sort((a, b) => Number(b.f.action === 'thrown') - Number(a.f.action === 'thrown')).forEach((x) => figure(c, x.f, x.x + x.enter, x.size, x.flip, x.t, setting, x.two && present.length > 1));
  AIR = STYLE.air && [STYLE.air[0], STYLE.air[1] * 0.5];
  if (!opts.picture) FRONTS[setting]?.(c, t);
  AIR = undefined;
  c.restore();
  headline(c, scene.text.toUpperCase(), t, index);
  if (opts.from) transition(c, opts.from, index, t);
  if (opts.demo) {
    c.font = `700 34px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgb(255 255 255 / 0.75)';
    c.fillText('DEMO DATA', SF_WIDTH / 2, 190);
  }
}
