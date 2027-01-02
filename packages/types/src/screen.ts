/** Screen Copilot: looks at a window you pick yourself, reads it on this Mac, and sends one checked picture only after your yes. */

export const SCREEN_MODES = ['shot', 'session', 'focus'] as const;
export type ScreenMode = (typeof SCREEN_MODES)[number];
export const SCREEN_MODE_LABELS: Record<ScreenMode, { name: string; detail: string }> = {
  shot: { name: 'Eén screenshot', detail: 'Eén beeld. Daarna stopt het meekijken meteen.' },
  focus: { name: 'App-focus', detail: 'Alleen één venster dat jij kiest. Andere vensters blijven onzichtbaar.' },
  session: { name: 'Actieve sessie', detail: 'Een venster of je hele scherm, tot de tijd om is.' },
};
export const SCREEN_MINUTES = [15, 30, 60] as const;
export const SCREEN_KEEP_HOURS = [1, 24, 168] as const;
/** Longest side of a picture that is read or sent. */
export const SCREEN_MAX_PX = 2000;

export const SENSITIVE_LABELS = {
  password: 'wachtwoord',
  key: 'API-key of token',
  email: 'e-mailadres',
  phone: 'telefoonnummer',
  iban: 'rekeningnummer',
  account: 'brokeraccountnummer',
  card: 'creditcardnummer',
  message: 'privéberichten',
} as const;
export type SensitiveKind = keyof typeof SENSITIVE_LABELS;

/** Fractions of the picture, from the top left. */
export interface ScreenBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface ScreenLine extends ScreenBox {
  text: string;
  /** 0–1, from the text recognition of macOS. */
  confidence: number;
}
export interface SensitiveFinding {
  kind: SensitiveKind;
  /** What to cover. Without boxes it is about the whole picture, such as a window with messages. */
  boxes: ScreenBox[];
}

export interface ScreenRead {
  imageId: string;
  app?: string;
  /** The market named in the picture, when the app has official prices for it. */
  market?: string;
  trading: boolean;
  lines: ScreenLine[];
  findings: SensitiveFinding[];
  /** Too little could be read. */
  unclear: boolean;
}

export const SCREEN_STYLES = { short: 'Kort antwoord', simple: 'Leg simpel uit', technical: 'Leg technisch uit' } as const;
export type ScreenStyle = keyof typeof SCREEN_STYLES;

export const SCREEN_UNREADABLE = 'Ik kan dit deel niet betrouwbaar lezen. Maak een scherpere screenshot of zoom in.';
export const REAL_ORDERS_OFF = 'Echte orders zijn uitgeschakeld.';

export interface ScreenSetup {
  market: string;
  timeframe?: number;
  met: number;
  total: number;
  missing: string[];
  /** Which way the longer charts point, by official prices. */
  trends: { timeframe: number; direction: 1 | -1 | 0 }[];
  price: number;
  at: string;
  /** For practice only, and only when the fixed rules gave one. */
  plan?: { entry: number; stop: number; target: number; quantity: number; blocks: string[] };
}
/** Official prices and your own rules. The picture on the screen is never the source of these. */
export interface ScreenMarket {
  source: string;
  sourceOn: boolean;
  strategies: string[];
  setups: ScreenSetup[];
  problems: string[];
  risks: string[];
  killed: boolean;
}

export interface ScreenAnswer {
  id: string;
  at: string;
  question: string;
  answer: string;
  /** What you seem to be doing, in one sentence. */
  doing?: string;
  points: string[];
  next?: string;
  unreadable?: string;
  trading?: { market?: string; timeframe?: string; trend?: string; setup: string; risks: string[]; status: string };
  model: string;
  costUsd: number;
  demo: boolean;
}

export interface ScreenSession {
  id: string;
  mode: ScreenMode;
  app?: string;
  startedAt: string;
  /** Empty = no time limit, only after you confirmed that. */
  endsAt?: string;
  endedAt?: string;
  endReason?: string;
  paused: boolean;
  shots: number;
  connector: string;
  costUsd: number;
  answers: ScreenAnswer[];
  kept?: { sha256: string; until: string };
  /** What happened to the pictures. */
  images: 'nooit bewaard' | 'bewaard' | 'verwijderd';
}

export interface ScreenAgent {
  name: string;
  role: string;
  status: string;
  lastAt?: string;
  connector: string;
  costTodayUsd: number;
}

export interface ScreenOverview {
  /** Text can be read on this computer. */
  canRead: boolean;
  sessions: ScreenSession[];
  agents: ScreenAgent[];
  eurPerUsd: number;
  costTodayUsd: number;
}
