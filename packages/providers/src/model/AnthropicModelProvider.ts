import Anthropic from '@anthropic-ai/sdk';
import type { ProviderCheck } from '@sbos/types';
import type { GenerateRequest, GenerateResult, ModelProvider } from './ModelProvider';

export interface AnthropicProviderOptions {
  /** Defaults to the SDK's own credential resolution (ANTHROPIC_API_KEY, ant auth login…). */
  apiKey?: string;
  model?: string;
}

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';

/** Claude via the official Anthropic SDK. The key is never logged or returned. */
export class AnthropicModelProvider implements ModelProvider {
  readonly id = 'anthropic';
  readonly demo = false;
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(options: AnthropicProviderOptions = {}) {
    this.client = options.apiKey ? new Anthropic({ apiKey: options.apiKey }) : new Anthropic();
    this.model = options.model ?? DEFAULT_ANTHROPIC_MODEL;
  }

  /** Lists models (free, no tokens) to prove credentials and network work. */
  async check(): Promise<ProviderCheck> {
    try {
      await this.client.models.retrieve(this.model);
      return { state: 'connected', id: this.id, detail: `Verbonden — ${this.model}`, meta: { model: this.model } };
    } catch (err) {
      return { state: 'error', id: this.id, detail: describeError(err), meta: { model: this.model } };
    }
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const response = await this.client.beta.messages.create({
      model: this.model,
      max_tokens: request.maxTokens ?? 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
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
  if (status === 404) return 'Model niet gevonden: controleer ANTHROPIC_MODEL.';
  if (status) return `Anthropic API gaf HTTP ${status}.`;
  return 'Anthropic API niet bereikbaar (netwerk of geen inloggegevens).';
}
