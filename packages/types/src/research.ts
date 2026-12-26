import type { DataOrigin } from './origin';

/** A web page the answer cites. Only pages the search tool really returned, never made up. */
export interface ResearchSource {
  url: string;
  title: string;
  /** Up to 150 characters the answer is based on. */
  quote?: string;
  /** How old the page is, as the search engine reported it (e.g. "3 days ago", "April 2, 2026"). Empty = unknown. */
  pageAge?: string;
}

export const RESEARCH_PURPOSES = ['general', 'trends', 'competitors', 'youtube_topics', 'youtube_compare', 'marketing', 'source_summary'] as const;
export type ResearchPurpose = (typeof RESEARCH_PURPOSES)[number];

export const RESEARCH_PURPOSE_LABELS: Record<ResearchPurpose, string> = {
  general: 'Onderwerp',
  trends: 'Trends',
  competitors: 'Concurrenten',
  youtube_topics: 'YouTube-onderwerpen',
  youtube_compare: 'YouTube-onderwerpen vergelijken',
  marketing: 'Marketinginzichten',
  source_summary: 'Bron samenvatten',
};

/** A page you keep for later, with your own note. Saving it sends nothing anywhere. */
export interface SavedSource {
  id: string;
  url: string;
  title: string;
  note?: string;
  /** Date of the source as you know it (free text, e.g. "maart 2026"). */
  sourceDate?: string;
  tags: string[];
  /** The research that summarised it, if you asked for one. */
  summaryReportId?: string;
  createdAt: string;
}

/**
 * One web research, run after you approved it. The answer carries [n] marks that point to sources;
 * assumptions and uncertainties are listed apart so you can see what is not proven.
 */
export interface ResearchReport {
  id: string;
  question: string;
  purpose: ResearchPurpose;
  answer: string;
  /** Two or three sentences; older reports have none. */
  summary?: string;
  insights?: string[];
  /** Where sources disagree. */
  contradictions?: string[];
  nextSteps?: string[];
  sources: ResearchSource[];
  /** Conclusions are in the answer and insights; assumptions are listed apart so they are not read as facts. */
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
