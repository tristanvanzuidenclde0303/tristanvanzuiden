import { z } from 'zod';
import { RESEARCH_PURPOSES, type ResearchPurpose, type ResearchReport } from '@sbos/types';
import { defineTool } from '../defineTool';
import { newId } from '../ids';

export const RESEARCH_SYSTEM = [
  'Je bent een zorgvuldige onderzoeker. Antwoord in het Nederlands, kort en helder.',
  'Zoek op internet waar dat nodig is en baseer elke bewering over feiten, cijfers of trends op een bron die je gevonden hebt.',
  'Vergelijk bronnen als ze elkaar tegenspreken en zeg dat dan.',
  'Houd conclusies (wat de bronnen laten zien) gescheiden van aannames (wat je veronderstelt).',
  'Verzin nooit bronnen, cijfers of citaten. Wat je niet kunt vinden, noem je onzeker. Noem de datum van een bron als je die weet.',
  'Sluit af met precies deze kopjes, in deze volgorde, elk met korte opsommingstekens (Samenvatting: twee of drie zinnen):',
  'Samenvatting:',
  'Kerninzichten:',
  'Tegenstrijdigheden:',
  'Aannames:',
  'Onzekerheden:',
  'Vervolgstappen:',
].join('\n');

const FOCUS: Record<ResearchPurpose, string | undefined> = {
  general: undefined,
  trends: 'Doel: trends. Wat groeit of krimpt rond dit onderwerp, sinds wanneer, en hoe zeker is dat? Noem per trend de bron en de datum.',
  competitors: 'Doel: concurrentieonderzoek. Wie zijn de belangrijkste spelers, wat bieden ze, wat vragen ze, wat zeggen klanten? Alleen wat je in bronnen vindt.',
  youtube_topics:
    'Doel: onderwerpen en trends voor een YouTube-kanaal. Zoek wat er nu speelt rond dit thema: actuele vragen, nieuws, wat populair is en wat nog ontbreekt. Noem per trend waarom die relevant is.',
  youtube_compare:
    'Doel: YouTube-onderwerpen vergelijken. Vergelijk de genoemde onderwerpen op actuele interesse, concurrentie op YouTube en wat er nog ontbreekt. Geef geen kijkcijfers die je niet in een bron vindt.',
  marketing: 'Doel: marketinginzichten. Wat werkt voor deze doelgroep of dit product, welke kanalen en boodschappen, met welk bewijs? Scheid bewezen resultaten van meningen.',
  source_summary: 'Doel: vat de genoemde bron samen. Open alleen die bron (en hooguit één controlebron), noem de kernpunten, de datum van de bron en wat de bron niet onderbouwt.',
};

const HEADINGS = {
  summary: /^samenvatting:?$/i,
  insights: /^kerninzichten:?$/i,
  contradictions: /^tegenstrijdigheden:?$/i,
  assumptions: /^aannames:?$/i,
  uncertainties: /^onzekerheden:?$/i,
  nextSteps: /^vervolgstappen:?$/i,
} as const;
type Section = keyof typeof HEADINGS;

/** Split the model text into the answer and the sections it ends with (any order; missing ones stay empty). */
export function splitResearch(text: string): { answer: string; summary: string; insights: string[]; contradictions: string[]; assumptions: string[]; uncertainties: string[]; nextSteps: string[] } {
  const lines = text.split('\n');
  const marks: { at: number; key: Section }[] = [];
  lines.forEach((l, at) => {
    const clean = l.replace(/[*#_]/g, '').trim();
    for (const key of Object.keys(HEADINGS) as Section[]) if (HEADINGS[key].test(clean)) marks.push({ at, key });
  });
  const body = (i: number) => lines.slice(marks[i].at + 1, marks[i + 1]?.at ?? lines.length);
  const list = (key: Section) => {
    const i = marks.findIndex((m) => m.key === key);
    return i < 0
      ? []
      : body(i)
          .map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, '').trim())
          .filter(Boolean)
          .slice(0, 12);
  };
  const si = marks.findIndex((m) => m.key === 'summary');
  return {
    answer: lines.slice(0, marks[0]?.at ?? lines.length).join('\n').trim(),
    summary: si < 0 ? '' : body(si).map((l) => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).join(' '),
    insights: list('insights'),
    contradictions: list('contradictions'),
    assumptions: list('assumptions'),
    uncertainties: list('uncertainties'),
    nextSteps: list('nextSteps'),
  };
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
    purpose: z.enum(RESEARCH_PURPOSES).default('general'),
    maxSearches: z.number().int().min(1).max(10).default(5),
  }),
  summarize: (input) => `Op internet zoeken: ${input.question.slice(0, 100)}`,
  editable: [{ key: 'question', label: 'Zoekvraag' }],
  async details(input, deps) {
    const free = deps.model.researchInfo?.();
    if (free) return { action: 'Bronnen zoeken op internet en samenvatten', target: free.target, sends: `${free.sends} Je vraag: "${input.question}".`, files: [] };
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
      system: FOCUS[input.purpose] ? `${RESEARCH_SYSTEM}\n\n${FOCUS[input.purpose]}` : RESEARCH_SYSTEM,
      question: input.question,
      maxSearches: input.maxSearches,
    });
    const parts = splitResearch(r.text);
    const report: ResearchReport = {
      id: newId('res'),
      question: input.question,
      purpose: input.purpose,
      answer: parts.answer,
      summary: parts.summary || undefined,
      insights: parts.insights,
      contradictions: parts.contradictions,
      nextSteps: parts.nextSteps,
      sources: r.sources,
      assumptions: parts.assumptions,
      uncertainties: r.uncited ? ['Het antwoord noemt geen bron per zin. De bronnen zijn de pagina’s die de zoekopdracht vond: controleer zelf wat waar staat.', ...parts.uncertainties] : parts.uncertainties.length || r.sources.length ? parts.uncertainties : ['Er is geen bron gevonden: behandel het antwoord als niet gecontroleerd.'],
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
