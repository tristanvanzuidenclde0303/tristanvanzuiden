import { z } from 'zod';
import { GRAPHIFY_LOOKUPS, GRAPHIFY_LOOKUP_LABELS } from '@sbos/types';
import { defineTool } from '../defineTool';
import { maskSecrets } from '../secrets';

export const graphifyQuery = defineTool({
  name: 'graphify.query',
  description: 'Stel een vraag over de codebase via Graphify (alleen code, geen persoonlijke data).',
  risk: 'low',
  policy: 'auto',
  external: true,
  input: z.object({ question: z.string().min(3).max(2000) }),
  summarize: (input) => `Graphify-vraag: ${input.question.slice(0, 80)}`,
  async run(input, deps) {
    const answer = await deps.graphify.query(input.question);
    return { data: answer, origin: answer.origin };
  },
});

export const graphifyImpact = defineTool({
  name: 'graphify.impact',
  description: 'Toon welke code en tests geraakt worden als een bestand of symbool verandert.',
  risk: 'low',
  policy: 'auto',
  external: true,
  input: z.object({ target: z.string().min(1).max(500) }),
  summarize: (input) => `Impact van ${input.target}`,
  async run(input, deps) {
    const report = await deps.graphify.impact(input.target);
    return { data: report, origin: report.origin };
  },
});

export const graphifyLookup = defineTool({
  name: 'graphify.lookup',
  description: 'Zoek in de codegraaf: relevante bestanden, waar een symbool staat, callers en callees, dependencies van een bestand of gekoppelde tests (alleen code).',
  risk: 'low',
  policy: 'auto',
  external: true,
  input: z.object({ kind: z.enum(GRAPHIFY_LOOKUPS), query: z.string().trim().min(1).max(500) }),
  summarize: (input) => `${GRAPHIFY_LOOKUP_LABELS[input.kind]}: ${input.query.slice(0, 80)}`,
  async run(input, deps) {
    const result = await deps.graphify.lookup(input.kind, input.query);
    // Code bodies may contain secrets: never show them.
    if (result.data.kind === 'symbol' && result.data.body) result.data.body = maskSecrets(result.data.body).text;
    return { data: result, origin: result.origin };
  },
});
