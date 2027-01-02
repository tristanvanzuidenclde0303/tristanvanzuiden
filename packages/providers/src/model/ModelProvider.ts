import type { ProviderCheck } from '@sbos/types';

/**
 * How heavy a task is; the provider picks the model for it (see MODEL_TIERS):
 * fast = Haiku (simple: short summaries, titles), standard = Sonnet (content, marketing, work),
 * deep = Opus (complex analyses and code).
 */
export type ModelTier = 'fast' | 'standard' | 'deep';
export const MODEL_TIERS = ['fast', 'standard', 'deep'] as const;

export interface GenerateRequest {
  system?: string;
  prompt: string;
  /** One PNG that goes before the text. tokens = what it costs, worked out from its size. */
  image?: { png: Buffer; tokens: number };
  maxTokens?: number;
  /** Defaults to "standard". */
  tier?: ModelTier;
}

export interface GenerateResult {
  text: string;
  /** Model id that produced the text, or "mock" for the local demo provider. */
  model: string;
  /** True when the text came from the deterministic mock, not a real model. */
  demo: boolean;
  /** Tokens the provider reported; absent for the mock (it costs nothing). */
  usage?: { inputTokens: number; outputTokens: number };
}

/** A question answered from the web, with the sources the answer cites. */
export interface ResearchRequest {
  question: string;
  system?: string;
  /** Hard cap on searches for this question. */
  maxSearches: number;
  maxTokens?: number;
  tier?: ModelTier;
}

export interface ResearchCitation {
  /** How old the page is, as the search reported it. */
  pageAge?: string;
  url: string;
  title: string;
  quote?: string;
}

export interface ResearchResult {
  /** The answer with [n] marks; n is the 1-based index in sources. */
  text: string;
  /** True when the answer cited nothing: sources are then the pages the search found, not proof per sentence. */
  uncited?: boolean;
  sources: ResearchCitation[];
  queries: string[];
  /** Searches the provider reported (billed). */
  searches: number;
  model: string;
  demo: boolean;
  usage?: { inputTokens: number; outputTokens: number };
}

/** Swappable language-model provider. Configure with MODEL_PROVIDER. */
export interface ModelProvider {
  readonly id: string;
  readonly demo: boolean;
  /** Model name per task weight, to work out costs before a call. */
  readonly models?: Record<ModelTier, string>;
  /** Where web research goes when that is not the provider's own search. */
  researchInfo?(): { target: string; sends: string } | undefined;
  /** Real connection check; must not cost tokens. */
  check(): Promise<ProviderCheck>;
  generate(request: GenerateRequest): Promise<GenerateResult>;
  /** Web research with citations; absent when the provider cannot search. */
  research?(request: ResearchRequest): Promise<ResearchResult>;
}
