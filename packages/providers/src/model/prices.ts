/**
 * List prices in USD per million tokens, used only to estimate costs in the dashboard.
 * Source: Anthropic's published prices (late 2026). Override with MODEL_PRICE_INPUT_PER_MTOK
 * and MODEL_PRICE_OUTPUT_PER_MTOK when your contract differs. An estimate, never an invoice.
 */
export const MODEL_PRICES: Record<string, { input: number; output: number }> = {
  'claude-fable-5-2': { input: 8, output: 40 },
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

export function priceFor(model: string, env: Record<string, string | undefined> = {}): { input: number; output: number } | undefined {
  const input = Number(env.MODEL_PRICE_INPUT_PER_MTOK);
  const output = Number(env.MODEL_PRICE_OUTPUT_PER_MTOK);
  if (input > 0 && output > 0) return { input, output };
  // Longest matching id first, so "claude-opus-5-5" wins over "claude-opus-5".
  const key = Object.keys(MODEL_PRICES)
    .sort((a, b) => b.length - a.length)
    .find((k) => model === k || model.startsWith(`${k}-`) || model.startsWith(k));
  return key ? MODEL_PRICES[key] : undefined;
}

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number, env: Record<string, string | undefined> = {}): number | undefined {
  const p = priceFor(model, env);
  return p ? (inputTokens * p.input + outputTokens * p.output) / 1_000_000 : undefined;
}

/** Anthropic's web search fee: $10 per 1,000 searches, on top of tokens. Failed searches are free. */
export const WEB_SEARCH_USD = 0.01;
