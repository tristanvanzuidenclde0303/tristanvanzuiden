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

/** Swappable language-model provider. Configure with MODEL_PROVIDER. */
export interface ModelProvider {
  readonly id: string;
  readonly demo: boolean;
  /** Real connection check; must not cost tokens. */
  check(): Promise<ProviderCheck>;
  generate(request: GenerateRequest): Promise<GenerateResult>;
}
