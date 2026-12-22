import type { DataOrigin } from './origin';
import type { RenderLayer, SubtitleCue } from './video';

/** Short Factory: one order → research, ideas, scripts, cartoon scenes, voice, a 9:16 render and your review. */

export const SF_ROLES = ['narrator', 'king', 'queen', 'pope', 'knight', 'monk', 'peasant', 'jester', 'scholar', 'merchant', 'soldier', 'doctor', 'judge', 'roman', 'viking', 'pirate', 'pharaoh', 'pig', 'chicken', 'cow', 'horse', 'dog', 'cat', 'rat'] as const;
export const SF_EXPRESSIONS = ['happy', 'shocked', 'angry', 'smug', 'confused', 'scared', 'sad', 'dizzy'] as const;
export const SF_ACTIONS = ['idle', 'talk', 'walk', 'run', 'jump', 'point', 'wave', 'panic', 'dance', 'fall', 'think', 'fight', 'laugh'] as const;
export const SF_PROPS = ['none', 'bucket', 'sword', 'scroll', 'coin', 'book', 'torch', 'mug', 'bread'] as const;
export const SF_SETTINGS = ['castle', 'throne_room', 'village', 'church', 'battlefield', 'market', 'courtroom', 'dungeon', 'tavern', 'street', 'forest', 'sea', 'desert', 'rome', 'egypt', 'laboratory'] as const;
export const SF_CAMERAS = ['static', 'zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'shake'] as const;
export const SF_SFX = ['none', 'pop', 'whoosh', 'boing', 'splash', 'thud', 'bell', 'drum', 'sting'] as const;

export type SfRole = (typeof SF_ROLES)[number];
export type SfExpression = (typeof SF_EXPRESSIONS)[number];
export type SfAction = (typeof SF_ACTIONS)[number];
export type SfProp = (typeof SF_PROPS)[number];
export type SfSetting = (typeof SF_SETTINGS)[number];
export type SfCamera = (typeof SF_CAMERAS)[number];
export type SfSfx = (typeof SF_SFX)[number];

export const SF_SETTING_LABELS: Record<SfSetting, string> = {
  castle: 'Kasteel', throne_room: 'Troonzaal', village: 'Dorp', church: 'Kerk', battlefield: 'Slagveld', market: 'Markt', courtroom: 'Rechtszaal', dungeon: 'Kelder',
  tavern: 'Herberg', street: 'Straat', forest: 'Bos', sea: 'Zee', desert: 'Woestijn', rome: 'Rome', egypt: 'Egypte', laboratory: 'Werkplaats',
};
export const SF_CAMERA_LABELS: Record<SfCamera, string> = { static: 'Stil', zoom_in: 'Inzoomen', zoom_out: 'Uitzoomen', pan_left: 'Naar links', pan_right: 'Naar rechts', shake: 'Schudden' };
export const SF_SFX_LABELS: Record<SfSfx, string> = { none: 'Geen', pop: 'Plop', whoosh: 'Woesj', boing: 'Boing', splash: 'Plons', thud: 'Bons', bell: 'Klok', drum: 'Trom', sting: 'Schrikeffect' };

/** Frames per second the cartoon is drawn at ("on twos", like classic cartoons); the finished video is 30 fps. */
export const SF_FPS = 12;
export const SF_WIDTH = 1080;
export const SF_HEIGHT = 1920;
export const SF_MIN_SEC = 35;
export const SF_MAX_SEC = 55;
export const SF_MIN_IDEAS = 10;
export const SF_UPLOAD_NOTE = 'YouTube-upload vereist nog Google OAuth.';

export const SF_LANGUAGES = ['nl', 'en'] as const;
export type SfLanguage = (typeof SF_LANGUAGES)[number];

export interface SfFigure {
  role: SfRole;
  expression: SfExpression;
  action: SfAction;
  side: 'left' | 'center' | 'right';
  prop: SfProp;
}

export interface SfScene {
  /** Spoken line; the subtitles are made from it. */
  line: string;
  /** Short text on screen. */
  text: string;
  /** What the cartoon figures do, in words. */
  visual: string;
  setting: SfSetting;
  figures: SfFigure[];
  camera: SfCamera;
  sfx: SfSfx;
  /** Set once the voice-over (or its estimate) is known; a whole number of frames. */
  durationSec?: number;
  voiceSha?: string;
}

export const SF_CRITERIA = ['curiosity', 'clarity', 'humor', 'visual', 'reliability', 'shortFit', 'copyrightRisk'] as const;
export type SfCriterion = (typeof SF_CRITERIA)[number];
export const SF_CRITERION_LABELS: Record<SfCriterion, string> = {
  curiosity: 'Nieuwsgierigheid', clarity: 'Duidelijkheid', humor: 'Humor', visual: 'Beeld', reliability: 'Betrouwbaarheid', shortFit: 'Past in Short', copyrightRisk: 'Rechtenrisico',
};

export interface SfIdea {
  id: string;
  title: string;
  angle: string;
  /** 1–5 each; for copyrightRisk 1 is low (good). */
  scores: Record<SfCriterion, number>;
  /** Worked out by the app from the scores, 0–100. */
  total: number;
  /** 1-based numbers in run.sources. */
  sources: number[];
  selected?: boolean;
  used?: boolean;
  /** Why it could not be chosen. */
  rejected?: string;
}

export interface SfSource {
  title: string;
  url: string;
  quote?: string;
  /** From the web address only; you still judge the page yourself. */
  strength: 'strong' | 'reference' | 'check';
}

export interface SfHook {
  text: string;
  score: number;
  why: string;
}

export interface SfCheck {
  id: string;
  label: string;
  state: 'ok' | 'warn' | 'fail' | 'todo';
  detail: string;
}

export type SfRenderState = 'waiting' | 'needed' | 'rendering' | 'done' | 'failed';

export interface SfShort {
  id: string;
  ideaId: string;
  angle: string;
  titles: string[];
  titleIndex: number;
  hooks: SfHook[];
  hookIndex: number;
  scenes: SfScene[];
  descriptions: string[];
  hashtags: string[];
  thumbnailText: string;
  seoScore: number;
  retentionScore: number;
  scoreWhy: string;
  why: string;
  sources: number[];
  facts: { state: 'todo' | 'ok' | 'issues'; issues: string[] };
  voice: { state: 'todo' | 'done' | 'off' | 'failed'; provider?: string; detail: string };
  captions: SubtitleCue[];
  render: { state: SfRenderState; assetId?: string; subtitlesId?: string; posterId?: string; durationSec?: number; error?: string; at?: string };
  /** Earlier renders of this Short; nothing is thrown away. */
  earlier: string[];
  checks: SfCheck[];
  review: 'pending' | 'approved' | 'rejected';
  libraryAssetId?: string;
  warnings: string[];
  version: number;
}

export const SF_STEPS = ['research', 'ideas', 'scripts', 'check', 'voice', 'render', 'review'] as const;
export type SfStep = (typeof SF_STEPS)[number];
export const SF_STEP_LABELS: Record<SfStep, string> = { research: 'Research', ideas: 'Ideeën', scripts: 'Scripts en scènes', check: 'Feitencheck', voice: 'Stem', render: 'Montage', review: 'Jouw keuring' };

export type SfStatus = 'clarify' | 'awaiting_approval' | 'running' | 'render' | 'review' | 'done' | 'stopped' | 'failed';

export interface SfEstimate {
  /** US dollars; 0 for a test run. */
  low: number;
  high: number;
  limit?: number;
  lines: { label: string; usd: number }[];
  warnings: string[];
}

export interface SfRun {
  id: string;
  order: string;
  topic: string;
  count: number;
  language: SfLanguage;
  /** Test run: built-in example text, no model, no web search, no costs. Always labelled DEMO DATA. */
  test: boolean;
  useVoice: boolean;
  status: SfStatus;
  step: SfStep;
  question?: string;
  approvalId?: string;
  researchId?: string;
  sources: SfSource[];
  ideas: SfIdea[];
  shorts: SfShort[];
  estimate: SfEstimate;
  error?: string;
  /** What the model really cost so far, from the usage log. */
  costUsd?: number;
  /** Which background work is going on right now. */
  busy?: string;
  log: { at: string; text: string }[];
  origin: DataOrigin;
  createdAt: string;
  updatedAt: string;
}

export const SF_PARTS = ['hook', 'title', 'voice', 'scene', 'short'] as const;
export type SfPart = (typeof SF_PARTS)[number];

export interface SfConnector {
  id: 'model' | 'voice' | 'ffmpeg' | 'images' | 'stock' | 'upload';
  label: string;
  state: 'ready' | 'test_only' | 'missing' | 'off';
  detail: string;
  paid: 'free' | 'paid' | 'mixed';
}

/** Caption lines the dashboard drew, with the size of each picture so the app can check it stays inside the frame. */
export type SfLayer = Pick<RenderLayer, 'sha256' | 'x' | 'y'> & { start: number; end: number; width: number; height: number };

const roundFrame = (s: number) => Math.max(1, Math.round(s * SF_FPS)) / SF_FPS;

/** Spoken length without a voice: about 2.7 words a second plus a breath. */
export function estimateLineSec(line: string): number {
  return roundFrame(Math.max(1.2, line.split(/\s+/).filter(Boolean).length / 2.7 + 0.25));
}

export const toFrames = roundFrame;

/** Short subtitle lines from the spoken text, timed inside each scene by their share of the letters. */
export function captionsFor(scenes: Pick<SfScene, 'line' | 'durationSec'>[], maxChars = 26): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let at = 0;
  for (const s of scenes) {
    const dur = s.durationSec ?? estimateLineSec(s.line);
    const parts: string[] = [];
    let cur = '';
    for (const w of s.line.split(/\s+/).filter(Boolean)) {
      if (cur && `${cur} ${w}`.length > maxChars) {
        parts.push(cur);
        cur = w;
      } else cur = cur ? `${cur} ${w}` : w;
      if (/[.!?]$/.test(w)) {
        parts.push(cur);
        cur = '';
      }
    }
    if (cur) parts.push(cur);
    const total = parts.reduce((n, p) => n + p.length, 0) || 1;
    let t = at;
    for (const p of parts) {
      const len = (p.length / total) * dur;
      cues.push({ start: Math.round(t * 1000) / 1000, end: Math.round((t + len) * 1000) / 1000, text: p });
      t += len;
    }
    at += dur;
  }
  return cues;
}

export const shortDuration = (scenes: Pick<SfScene, 'line' | 'durationSec'>[]) => scenes.reduce((n, s) => n + (s.durationSec ?? estimateLineSec(s.line)), 0);
