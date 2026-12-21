import { z } from 'zod';
import type { ResearchReport } from '@sbos/types';
import { defineTool } from '../defineTool';
import { newId } from '../ids';

export const RESEARCH_SYSTEM = [
  'Je bent een zorgvuldige onderzoeker. Antwoord in het Nederlands.',
  'Zoek op internet waar dat nodig is en baseer elke bewering over feiten, cijfers of trends op een bron die je gevonden hebt.',
  'Vergelijk bronnen als ze elkaar tegenspreken en zeg dat dan.',
  'Verzin nooit bronnen, cijfers of citaten. Wat je niet kunt vinden, noem je onzeker.',
  'Sluit af met precies deze twee kopjes, elk met korte opsommingstekens:',
  'Aannames:',
  'Onzekerheden:',
].join('\n');

const YOUTUBE_FOCUS =
  'Doel: onderwerpen en trends voor een YouTube-kanaal. Zoek wat er nu speelt rond dit thema: actuele vragen, nieuws, wat populair is en wat nog ontbreekt. Noem per trend waarom die relevant is.';

/** Split the model text into the answer and the two lists it ends with. */
export function splitResearch(text: string): { answer: string; assumptions: string[]; uncertainties: string[] } {
  const lines = text.split('\n');
  const find = (re: RegExp) => lines.findIndex((l) => re.test(l.replace(/[*#_]/g, '').trim()));
  const a = find(/^aannames:?$/i);
  const u = find(/^onzekerheden:?$/i);
  const list = (from: number, to: number) =>
    from < 0
      ? []
      : lines
          .slice(from + 1, to < 0 || to < from ? undefined : to)
          .map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, '').trim())
          .filter(Boolean)
          .slice(0, 12);
  const cut = [a, u].filter((i) => i >= 0);
  const end = cut.length ? Math.min(...cut) : lines.length;
  return { answer: lines.slice(0, end).join('\n').trim(), assumptions: list(a, u > a ? u : -1), uncertainties: list(u, a > u ? a : -1) };
}

/**
 * Searches the web through the model provider (Anthropic web search). Always waits for your approval:
 * the question leaves this computer and each search costs money. The report keeps only sources the
 * search really returned; assumptions and uncertainties are listed apart.
 */
export const webSearch = defineTool({
  name: 'web.search',
  description: 'Zoek op internet en vat samen met bronvermelding. Aannames en onzekerheden apart. Vereist goedkeuring (kost per zoekopdracht).',
  risk: 'medium',
  policy: 'approval',
  external: true,
  requires: ['model'],
  input: z.object({
    question: z.string().trim().min(3).max(600),
    purpose: z.enum(['general', 'youtube_topics']).default('general'),
    maxSearches: z.number().int().min(1).max(10).default(5),
  }),
  summarize: (input) => `Op internet zoeken: ${input.question.slice(0, 100)}`,
  editable: [{ key: 'question', label: 'Zoekvraag' }],
  async details(input) {
    return {
      action: `Op internet zoeken en de bronnen samenvatten (hoogstens ${input.maxSearches} zoekopdrachten)`,
      target: 'Zoektool van Anthropic',
      sends: `Je zoekvraag gaat naar Anthropic, die ermee op internet zoekt: "${input.question}". Kosten: $0,01 per zoekopdracht plus tokens. Niets anders van je gegevens gaat mee.`,
      files: [],
    };
  },
  async run(input, deps) {
    if (!deps.model.research) throw new Error('Dit taalmodel kan niet op internet zoeken.');
    const r = await deps.model.research({
      tier: 'standard',
      system: input.purpose === 'youtube_topics' ? `${RESEARCH_SYSTEM}\n\n${YOUTUBE_FOCUS}` : RESEARCH_SYSTEM,
      question: input.question,
      maxSearches: input.maxSearches,
    });
    const parts = splitResearch(r.text);
    const report: ResearchReport = {
      id: newId('res'),
      question: input.question,
      purpose: input.purpose,
      answer: parts.answer,
      sources: r.sources,
      assumptions: parts.assumptions,
      uncertainties: parts.uncertainties.length || r.sources.length ? parts.uncertainties : ['Er is geen bron gevonden: behandel het antwoord als niet gecontroleerd.'],
      queries: r.queries,
      searches: r.searches,
      model: r.model,
      origin: r.demo ? 'demo' : 'model',
      createdAt: deps.now().toISOString(),
    };
    const saved = deps.research ? await deps.research.save(report) : report;
    return { data: saved, origin: r.demo ? 'demo' : 'external' };
  },
});
