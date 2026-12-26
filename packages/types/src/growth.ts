import type { YouTubeConnection } from './youtube';

/** One published video, with the scene that worked best and the moment viewers left. */
export interface VideoInsight {
  videoId: string;
  title: string;
  origin: 'external' | 'demo';
  views?: number;
  avgViewSec?: number;
  retention?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  subscribers?: number;
  /** Share of viewers still watching (1 = 100%) at each point of the video (0–1). */
  curve: { at: number; watching: number }[];
  /** Known when the video was made by the Short Factory. */
  best?: { scene: number; line: string };
  drop?: { atSec?: number; at: number; lost: number; scene?: number; line?: string };
  made?: { hook: string; title: string; topic: string; lengthSec?: number; voice?: string; style: string };
  gaps: string[];
}

export const WEEKLY_LISTS = ['topics', 'formats', 'experiments', 'badFormats', 'goodHooks', 'repeat', 'avoid'] as const;
export type WeeklyList = (typeof WEEKLY_LISTS)[number];
export const WEEKLY_LABELS: Record<WeeklyList, string> = {
  topics: 'Top 10 onderwerpen', formats: 'Drie nieuwe formats', experiments: 'Drie experimenten', badFormats: 'Formats die niet werken', goodHooks: 'Hooks die werken', repeat: 'Herhalen', avoid: 'Vermijden',
};

export interface WeeklyReport {
  id: string;
  at: string;
  origin: 'model' | 'demo';
  /** The numbers it rests on, in words. */
  basis: string[];
  lists: Record<WeeklyList, { title: string; why: string }[]>;
}

export interface MonetizationGoal {
  id: string;
  label: string;
  have?: number;
  need: number;
  unit: string;
  missing?: string;
}
export interface MonetizationTier {
  id: 'early' | 'full';
  name: string;
  gives: string;
  /** Needed: all of these … */
  all: MonetizationGoal[];
  /** … and one of these. */
  oneOf: MonetizationGoal[];
}
export interface Monetization {
  origin: 'external' | 'demo';
  source: YouTubeConnection['source'];
  channel: string;
  subscribers?: number;
  shortsViews90?: number;
  /** Public watch hours of long videos in 365 days; Shorts do not count here. */
  watchHours365?: number;
  uploads90?: number;
  growth: { period: 'dag' | 'week' | 'maand'; subscribers?: number; views?: number }[];
  tiers: MonetizationTier[];
  scenarios: { name: string; detail: string }[];
  warnings: string[];
  gaps: string[];
  at: string;
}
