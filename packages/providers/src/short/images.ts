import type { ImageQuality } from '@sbos/types';

const API = 'https://api.openai.com/v1';
export const OPENAI_IMAGE_DEFAULT = 'gpt-image-2.6-flare';

/** OpenAI's published price per picture (1024×1536) for the older gpt-image-2; newer models have no price per picture. */
const REFERENCE_USD: Record<ImageQuality, number> = { low: 0.005, medium: 0.041, high: 0.165 };
export const imageUsd = (q: ImageQuality): number => REFERENCE_USD[q];

export interface MadeImage {
  data: Buffer;
  mime: 'image/jpeg';
  model: string;
  usd: number;
}

export interface OpenAiImagesOptions {
  apiKey: string;
  model?: string;
  before?: (usd: number) => void | Promise<() => void>;
  booked?: (model: string, usd: number) => void;
  fetchImpl?: typeof fetch;
}

/** Pictures through OpenAI's official image API. The key goes only in the Authorization header and is never logged. */
export class OpenAiImages {
  readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: OpenAiImagesOptions) {
    this.model = opts.model || OPENAI_IMAGE_DEFAULT;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  private headers() {
    return { authorization: `Bearer ${this.opts.apiKey}`, 'content-type': 'application/json' };
  }

  /** Free call: does the key work and does the model exist? */
  async check(): Promise<string> {
    const res = await this.fetchImpl(`${API}/models/${encodeURIComponent(this.model)}`, { headers: this.headers(), signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(problem(res.status, this.model));
    return `Model ${this.model} is beschikbaar.`;
  }

  async generate(prompt: string, quality: ImageQuality): Promise<MadeImage> {
    const release = await this.opts.before?.(imageUsd(quality));
    try {
      return await this.make(prompt, quality);
    } finally {
      release?.();
    }
  }

  private async make(prompt: string, quality: ImageQuality): Promise<MadeImage> {
    const res = await this.fetchImpl(`${API}/images/generations`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ model: this.model, prompt, n: 1, size: '1024x1536', quality, output_format: 'jpeg' }),
      signal: AbortSignal.timeout(180_000),
    });
    if (!res.ok) throw new Error(problem(res.status, this.model));
    const body = (await res.json()) as { data?: { b64_json?: string }[]; usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { text_tokens?: number; image_tokens?: number } } };
    const u = body.usage;
    // The real use, at $5 (text in), $8 (image in) and $30 (image out) per million tokens.
    const usd = u?.output_tokens !== undefined ? ((u.input_tokens_details?.text_tokens ?? u.input_tokens ?? 0) * 5 + (u.input_tokens_details?.image_tokens ?? 0) * 8 + u.output_tokens * 30) / 1_000_000 : imageUsd(quality);
    this.opts.booked?.(this.model, usd);
    const b64 = body.data?.[0]?.b64_json;
    if (!b64) throw new Error('OpenAI gaf geen afbeelding terug.');
    return { data: Buffer.from(b64, 'base64'), mime: 'image/jpeg', model: this.model, usd };
  }
}

function problem(status: number, model: string): string {
  if (status === 401) return 'OpenAI weigert de sleutel. Controleer OPENAI_API_KEY in .env.';
  if (status === 403 || status === 404) return `OpenAI geeft geen toegang tot ${model}. Controleer OPENAI_IMAGE_MODEL en je account.`;
  if (status === 429) return 'OpenAI: je tegoed is op of het is te druk. Er is geen beeld gemaakt.';
  if (status === 400) return 'OpenAI weigerde deze beschrijving. Er is geen beeld gemaakt.';
  return `OpenAI antwoordde met HTTP ${status}.`;
}
