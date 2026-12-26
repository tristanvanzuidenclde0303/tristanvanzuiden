import Anthropic from '@anthropic-ai/sdk';
import type { ProviderCheck } from '@sbos/types';
import { MODEL_TIERS, type GenerateRequest, type GenerateResult, type ModelProvider, type ModelTier, type ResearchCitation, type ResearchRequest, type ResearchResult } from './ModelProvider';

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

  research(request: ResearchRequest): Promise<ResearchResult> {
    const tier = request.tier ?? 'standard';
    return anthropicResearch(this.client, this.models[tier], EFFORT[tier], request);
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
      messages: [{ role: 'user', content: request.image ? [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: request.image.png.toString('base64') } }, { type: 'text', text: request.prompt }] : request.prompt }],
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

/** Continuations after pause_turn before we stop; keeps one research bounded. */
const MAX_CONTINUATIONS = 3;
/** Pages kept when the answer cites none. */
const MAX_UNCITED = 10;

type Block = { type: string; text?: string; name?: string; input?: unknown; content?: unknown; citations?: { type: string; url?: string; title?: string | null; cited_text?: string }[] | null };

/**
 * Web research through Anthropic's web search tool. Searches are capped by max_uses; the answer keeps
 * only sources that the search really returned: the cited ones, numbered [n]. Without any citation it keeps
 * the pages that were found and says so (uncited).
 */
export async function anthropicResearch(client: Anthropic, model: string, effort: 'low' | 'medium' | 'high', request: ResearchRequest): Promise<ResearchResult> {
  const fallback = FALLBACK_MODELS.test(model);
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: request.question }];
  const sources: ResearchCitation[] = [];
  const queries: string[] = [];
  const parts: string[] = [];
  const ages = new Map<string, string>();
  /** Every page the search returned, for when the answer cites none. */
  const pages = new Map<string, string>();
  let searches = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let usedModel = model;
  for (let round = 0; round <= MAX_CONTINUATIONS; round++) {
    const response = await client.beta.messages.create({
      model,
      max_tokens: request.maxTokens ?? 8000,
      ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      output_config: { effort },
      ...(request.system ? { system: request.system } : {}),
      // Direct, not from code execution: only then the answer cites its sources, and those are what the app keeps.
      tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: request.maxSearches, allowed_callers: ['direct'] }],
      messages,
    });
    usedModel = response.model;
    const u = response.usage;
    inputTokens += (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0);
    outputTokens += u?.output_tokens ?? 0;
    searches += u?.server_tool_use?.web_search_requests ?? 0;
    if (response.stop_reason === 'refusal') throw new Error('The model declined this request.');
    for (const block of response.content as unknown as Block[]) {
      if (block.type === 'server_tool_use' && block.name === 'web_search') {
        const q = (block.input as { query?: string } | undefined)?.query;
        if (q && !queries.includes(q)) queries.push(q);
      }
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        for (const r of block.content as { url?: string; title?: string | null; page_age?: string | null }[]) {
          if (!r.url) continue;
          if (r.page_age) ages.set(r.url, r.page_age);
          if (!pages.has(r.url)) pages.set(r.url, r.title || r.url);
        }
      }
      if (block.type !== 'text' || !block.text) continue;
      const marks = new Set<number>();
      for (const c of block.citations ?? []) {
        if (c.type !== 'web_search_result_location' || !c.url) continue;
        let n = sources.findIndex((s) => s.url === c.url);
        if (n < 0) n = sources.push({ url: c.url, title: c.title || c.url, quote: c.cited_text?.slice(0, 150) }) - 1;
        marks.add(n + 1);
      }
      parts.push(block.text + (marks.size ? ` ${[...marks].map((n) => `[${n}]`).join('')}` : ''));
    }
    if (response.stop_reason !== 'pause_turn') break;
    // A long search turn was paused: send it back unchanged to let the model continue.
    messages.push({ role: 'assistant', content: response.content as unknown as Anthropic.Beta.BetaContentBlockParam[] });
  }
  const uncited = !sources.length && pages.size > 0;
  if (uncited) sources.push(...[...pages].slice(0, MAX_UNCITED).map(([url, title]) => ({ url, title })));
  for (const s of sources) if (ages.has(s.url)) s.pageAge = ages.get(s.url);
  return { text: parts.join('').trim(), sources, ...(uncited ? { uncited } : {}), queries, searches, model: usedModel, demo: false, usage: { inputTokens, outputTokens } };
}

function describeError(err: unknown): string {
  const status = (err as { status?: number }).status;
  if (status === 401 || status === 403) return 'Inloggen mislukt: controleer ant auth login of ANTHROPIC_API_KEY.';
  if (status === 404) return `Model ${(err as { modelId?: string }).modelId ?? ''} niet gevonden: controleer ANTHROPIC_MODEL_FAST, _STANDARD of ANTHROPIC_MODEL in .env.`.replace('  ', ' ');
  if (status) return `Anthropic API gaf HTTP ${status}.`;
  return 'Anthropic API niet bereikbaar (netwerk of geen inloggegevens).';
}
