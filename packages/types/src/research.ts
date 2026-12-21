import type { DataOrigin } from './origin';

/** A web page the answer cites. Only pages the search tool really returned, never made up. */
export interface ResearchSource {
  url: string;
  title: string;
  /** Up to 150 characters the answer is based on. */
  quote?: string;
}

export type ResearchPurpose = 'general' | 'youtube_topics';

/**
 * One web research, run after you approved it. The answer carries [n] marks that point to sources;
 * assumptions and uncertainties are listed apart so you can see what is not proven.
 */
export interface ResearchReport {
  id: string;
  question: string;
  purpose: ResearchPurpose;
  answer: string;
  sources: ResearchSource[];
  assumptions: string[];
  uncertainties: string[];
  /** The search queries the model ran. */
  queries: string[];
  searches: number;
  model: string;
  origin: Extract<DataOrigin, 'model' | 'demo'>;
  costUsd?: number;
  approvalId?: string;
  createdAt: string;
}

// ---- YouTube planning ----

/** Where a topic idea comes from, so you can judge it. */
export type TopicBasis = 'kanaal' | 'research' | 'model';

export interface TopicIdea {
  id: string;
  title: string;
  angle: string;
  why: string;
  format: 'long' | 'short';
  basedOn: TopicBasis[];
  /** Source numbers in the research report it used. */
  sources: number[];
  researchId?: string;
  /** Idea Engine: how promising it is (1–100) and why. Older topics have none. */
  potential?: number;
  scores?: import('./youtube').IdeaScores;
  reasons?: string[];
  /** What is not known, so the score may be off. */
  uncertain?: string[];
  trend?: string;
  competitors?: string[];
  origin: Extract<DataOrigin, 'model' | 'demo'>;
  model: string;
  createdAt: string;
}

export const PLAN_STAGES = ['idee', 'script', 'opname', 'montage', 'klaar'] as const;
export type PlanStage = (typeof PLAN_STAGES)[number];

export interface ThumbnailConcept {
  /** Text on the thumbnail: at most a few words. */
  text: string;
  composition: string;
  colors: string;
  emotion: string;
  /** Which frame to take from the video, if any. */
  frameHint?: string;
}

/** A planned video in your content calendar. You plan; nothing here publishes. */
export interface PlannedVideo {
  id: string;
  date: string;
  title: string;
  format: 'long' | 'short';
  stage: PlanStage;
  notes?: string;
  topicId?: string;
  /** Shorts Factory package made for this item. */
  packageId?: string;
  /** Release (approval and upload) for this item. */
  releaseId?: string;
  /** Recurring format this item belongs to. */
  formatId?: string;
  /** The published video on YouTube, linked by you after uploading. */
  videoId?: string;
  evaluation?: import('./youtube').Evaluation;
  thumbnails?: { concepts: ThumbnailConcept[]; origin: Extract<DataOrigin, 'model' | 'demo'>; model: string; createdAt: string };
  createdAt: string;
  updatedAt: string;
}
