import Anthropic from '@anthropic-ai/sdk';
import type { ProviderCheck } from '@sbos/types';
import { MODEL_TIERS, type GenerateRequest, type GenerateResult, type ModelProvider, type ModelTier } from './ModelProvider';

export interface AnthropicProviderOptions {
  /** Defaults to the SDK's own credential resolution (ANTHROPIC_API_KEY, ant auth login…). */
  apiKey?: string;
  /** The model for complex work (ANTHROPIC_MODEL); kept for older .env files. Same as models.deep. */
  model?: string;
  /** Model per task weight; empty values use DEFAULT_TIER_MODELS. */
  models?: Partial<Record<ModelTier, string>>;
}

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';

/** Haiku for simple tasks, Sonnet for normal content and work, Opus for complex analyses and code. */
export const DEFAULT_TIER_MODELS: Record<ModelTier, string> = {
  fast: 'claude-haiku-5-5',
  standard: 'claude-sonnet-5-5',
  deep: DEFAULT_ANTHROPIC_MODEL,
};

/** Less thinking for simple work keeps it cheap and quick. */
const EFFORT: Record<ModelTier, 'low' | 'medium' | 'high'> = { fast: 'low', standard: 'medium', deep: 'high' };

/** Models that accept the server-side refusal fallback (Haiku does not). */
const FALLBACK_MODELS = /^claude-(opus-5|sonnet-5-5|fable-5|mythos-5)/;

/** Claude via the official Anthropic SDK. The key is never logged or returned. */
export class AnthropicModelProvider implements ModelProvider {
  readonly id = 'anthropic';
  readonly demo = false;
  private readonly client: Anthropic;
  readonly models: Record<ModelTier, string>;

  constructor(options: AnthropicProviderOptions = {}) {
    this.client = options.apiKey ? new Anthropic({ apiKey: options.apiKey }) : new Anthropic();
    this.models = {
      fast: options.models?.fast || DEFAULT_TIER_MODELS.fast,
      standard: options.models?.standard || DEFAULT_TIER_MODELS.standard,
      deep: options.models?.deep || options.model || DEFAULT_TIER_MODELS.deep,
    };
  }

  /** Looks up each model (free, no tokens) to prove credentials, network and model names work. */
  async check(): Promise<ProviderCheck> {
    const meta = { model: this.models.deep, fast: this.models.fast, standard: this.models.standard, deep: this.models.deep };
    const ids = [...new Set(MODEL_TIERS.map((t) => this.models[t]))];
    try {
      for (const id of ids) {
        try {
          await this.client.models.retrieve(id);
        } catch (err) {
          throw Object.assign(err as object, { modelId: id });
        }
      }
      return { state: 'connected', id: this.id, detail: `Verbonden — ${this.models.fast} / ${this.models.standard} / ${this.models.deep}`, meta };
    } catch (err) {
      return { state: 'error', id: this.id, detail: describeError(err), meta };
    }
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const tier = request.tier ?? 'standard';
    const model = this.models[tier];
    const fallback = FALLBACK_MODELS.test(model);
    const response = await this.client.beta.messages.create({
      model,
      max_tokens: request.maxTokens ?? 16000,
      ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      output_config: { effort: EFFORT[tier] },
      ...(request.system ? { system: request.system } : {}),
      messages: [{ role: 'user', content: request.prompt }],
    });

    if (response.stop_reason === 'refusal') {
      throw new Error('The model declined this request.');
    }
    const text = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('\n')
      .trim();
    const u = response.usage;
    const inputTokens = (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0);
    return { text, model: response.model, demo: false, usage: { inputTokens, outputTokens: u?.output_tokens ?? 0 } };
  }
}

function describeError(err: unknown): string {
  const status = (err as { status?: number }).status;
  if (status === 401 || status === 403) return 'Inloggen mislukt: controleer ant auth login of ANTHROPIC_API_KEY.';
  if (status === 404) return `Model ${(err as { modelId?: string }).modelId ?? ''} niet gevonden: controleer ANTHROPIC_MODEL_FAST, _STANDARD of ANTHROPIC_MODEL in .env.`.replace('  ', ' ');
  if (status) return `Anthropic API gaf HTTP ${status}.`;
  return 'Anthropic API niet bereikbaar (netwerk of geen inloggegevens).';
}
