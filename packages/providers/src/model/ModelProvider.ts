import type { ProviderCheck } from '@sbos/types';

export interface GenerateRequest {
  system?: string;
  prompt: string;
  maxTokens?: number;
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
