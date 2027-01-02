import { z } from 'zod';
import type { BrainEntity } from '@sbos/types';
import { defineTool } from '../defineTool';
import type { ToolDeps } from '../ports';

/**
 * Tools for the central assistant. Each one reads, or writes a concept note in your own Second Brain.
 * None of them publishes, sends, uploads or trades.
 */

export const brainPriorities = defineTool({
  name: 'brain.priorities',
  description: 'Welke taken zijn het belangrijkst? Alle open taken op volgorde, met de reden per taak.',
  risk: 'low',
  policy: 'auto',
  external: false,
  requires: [],
  input: z.object({ limit: z.number().int().min(1).max(50).default(10) }),
  summarize: () => 'Belangrijkste taken bepalen',
  async run(input, deps) {
    const ranked = await deps.insights.priorities();
    return { data: { total: ranked.length, tasks: ranked.slice(0, input.limit) }, origin: 'memory' };
  },
});

export const filesRelevant = defineTool({
  name: 'files.relevant',
  description: 'Welke bronnen en notities passen bij een opdracht of item? Lokaal, met reden; er gaat niets naar buiten.',
  risk: 'low',
  policy: 'auto',
  external: false,
  requires: [],
  input: z.object({ query: z.string().min(1).max(1000), contextId: z.string().max(100).optional() }),
  summarize: (input) => `Relevante bestanden voor: ${input.query.slice(0, 80)}`,
  async run(input, deps) {
    const about = input.contextId ? await deps.insights.get(input.contextId) : undefined;
    return { data: { query: input.query, files: await deps.insights.relevantFiles(input.query, about) }, origin: 'memory' };
  },
});

/** Saves model output as a concept note, versioned when the title already exists. */
export async function saveConcept(deps: ToolDeps, title: string, content: string, tags: string[], demo: boolean, model: string, from?: BrainEntity) {
  const base = title.slice(0, 280);
  const existing = (await deps.memory.search({ kind: 'note', q: base })).filter((e) => e.title.startsWith(base));
  return deps.memory.save({
    kind: 'note',
    title: existing.length ? `${base} (versie ${existing.length + 1})` : base,
    content,
    tags: [...tags, 'concept'],
    relations: from ? [{ targetId: from.id, type: 'derived_from' }] : [],
    source: { origin: demo ? 'demo' : 'model', detail: model },
  });
}

export const HONEST = 'Verzin geen feiten, cijfers, namen of quotes. Markeer aannames met [CHECK] en zet wat je niet weet onder een kopje "Onzeker".';

export const filesSummarize = defineTool({
  name: 'files.summarize',
  description: 'Vat de bronnen en notities samen die aan een item gekoppeld zijn. Bewaart de samenvatting als conceptnotitie.',
  risk: 'low',
  policy: 'auto',
  external: true,
  requires: ['model'],
  input: z.object({ contextId: z.string().min(1).max(100) }),
  summarize: (input) => `Bestanden samenvatten bij ${input.contextId}`,
  async run(input, deps) {
    const about = await deps.insights.get(input.contextId);
    if (!about) throw new Error('Dat item bestaat niet meer.');
    const files = (await deps.insights.linked(about)).filter((e) => e.kind === 'source' || e.kind === 'note').slice(0, 20);
    if (!files.length) throw new Error(`Er zijn nog geen bronnen of notities gekoppeld aan "${about.title}".`);
    const generated = await deps.model.generate({
      tier: 'fast',
      system: `Je vat de bestanden van één project samen, in het Nederlands. Gebruik de kopjes "Kort", "Per bestand" (één regel per bestand, met de titel) en "Open punten". ${HONEST}`,
      prompt: [`Item: ${about.kind} "${about.title}"`, about.content ? `Notitie: ${about.content.slice(0, 3000)}` : '', ...files.map((f) => `\n--- ${f.kind} "${f.title}" ---\n${f.content.slice(0, 4000) || '(geen tekst)'}`)].join('\n'),
      maxTokens: 1500,
    });
    const note = await saveConcept(deps, `Samenvatting bestanden: ${about.title}`, generated.text, ['samenvatting'], generated.demo, generated.model, about);
    return { data: { ...note, files: files.map((f) => ({ id: f.id, kind: f.kind, title: f.title })) }, origin: generated.demo ? 'demo' : 'model' };
  },
});

export const codeAnalyzeChange = defineTool({
  name: 'code.analyze_change',
  description: 'Beoordeel een voorbereide codewijziging (of een geplakte diff): wat verandert er, risico’s, tests. Wijzigt zelf niets.',
  risk: 'low',
  policy: 'auto',
  external: true,
  requires: ['model'],
  input: z.object({ changeId: z.string().max(100).optional(), diff: z.string().max(60_000).optional() }).refine((v) => v.changeId || v.diff, 'Geef een wijziging of een diff.'),
  summarize: (input) => (input.changeId ? `Wijziging ${input.changeId} beoordelen` : 'Geplakte diff beoordelen'),
  async run(input, deps) {
    const change = input.changeId ? await deps.changes.get(input.changeId) : undefined;
    if (input.changeId && !change) throw new Error('Die codewijziging bestaat niet meer.');
    const diff = change?.diff ?? input.diff ?? '';
    const generated = await deps.model.generate({
      tier: 'deep',
      system: `Je bent een zorgvuldige code-reviewer. Schrijf in het Nederlands met de kopjes "Wat verandert er", "Mogelijke fouten", "Risico's", "Tests die ontbreken" en "Onzeker". Baseer je alleen op de diff; zeg het als je iets niet kunt zien. ${HONEST}`,
      prompt: [change ? `Titel: ${change.title}\nSamenvatting: ${change.summary}\nGeraakte bestanden volgens de analyse: ${change.files.map((f) => f.path).join(', ')}` : '', `Diff:\n${diff.slice(0, 40_000)}`].join('\n\n'),
      maxTokens: 1800,
    });
    const title = change ? `Codereview: ${change.title}` : 'Codereview: geplakte diff';
    const note = await saveConcept(deps, title, generated.text, ['code-review'], generated.demo, generated.model);
    return { data: { ...note, changeId: change?.id }, origin: generated.demo ? 'demo' : 'model' };
  },
});

export const WRITE_TASKS = ['marketing_ideas', 'short_video_ideas', 'trading_explain', 'paper_trading'] as const;
export type WriteTask = (typeof WRITE_TASKS)[number];

const TRADING_RULES =
  'Dit is uitleg en educatie, geen financieel advies. Geef geen koop- of verkoopadvies voor een specifiek instrument en geen koersverwachting als feit. ' +
  'Paper trading betekent oefenen met nepgeld: er wordt nergens een order geplaatst. Noem altijd de risico’s en wanneer een strategie niet werkt.';

export const TRADING_NOTICE = 'Let op: dit is uitleg en een oefenplan, geen financieel advies. Second Brain OS plaatst nooit orders en koppelt niet aan een broker.';

const WRITE: Record<WriteTask, { title: string; tags: string[]; system: (count: number) => string }> = {
  marketing_ideas: {
    title: 'Marketingideeën',
    tags: ['marketing', 'idee'],
    system: (n) => `Je bent een nuchtere marketeer. Geef precies ${n} marketingideeën, genummerd. Per idee: titel, kanaal, waarom het past, eerste stap, hoe je meet of het werkt. ${HONEST}`,
  },
  short_video_ideas: {
    title: 'Korte video-ideeën',
    tags: ['video', 'youtube'],
    system: (n) => `Je maakt van één lange video precies ${n} ideeën voor korte verticale video's (TikTok, YouTube Shorts, Reels), genummerd. Per idee: hook (eerste 2 seconden), welk deel van de lange video, kernboodschap, tekst op beeld, call-to-action. Gebruik alleen wat in het materiaal staat. ${HONEST}`,
  },
  trading_explain: {
    title: 'Uitleg tradingstrategie',
    tags: ['trading'],
    system: () => `Je legt een tradingstrategie helder uit in het Nederlands met de kopjes "In het kort", "Hoe werkt het", "Wanneer werkt het niet", "Risico's" en "Vragen om te checken". ${TRADING_RULES} ${HONEST}`,
  },
  paper_trading: {
    title: 'Paper-tradingplan',
    tags: ['trading', 'paper-trading'],
    system: () =>
      `Je schrijft een paper-tradingplan (oefenen met nepgeld) met de kopjes "Doel", "Strategie en regels" (instap, uitstap, positiegrootte als % van een nepkapitaal), "Risicobeheer", "Logboek" (welke kolommen je per trade bijhoudt), "Evaluatie na 4 weken" en "Onzeker". ${TRADING_RULES} ${HONEST}`,
  },
};

export const assistantWrite = defineTool({
  name: 'assistant.write',
  description: 'Laat het taalmodel ideeën, video-ideeën, een uitleg of een paper-tradingplan schrijven. Bewaart het als conceptnotitie; publiceert of handelt nooit.',
  risk: 'low',
  policy: 'auto',
  external: true,
  requires: ['model'],
  input: z.object({
    task: z.enum(WRITE_TASKS),
    request: z.string().min(1).max(5000),
    contextId: z.string().max(100).optional(),
    count: z.number().int().min(1).max(10).default(5),
  }),
  summarize: (input) => `${WRITE[input.task].title}: ${input.request.slice(0, 80)}`,
  async run(input, deps) {
    const spec = WRITE[input.task];
    const context = input.contextId ? await deps.insights.get(input.contextId) : undefined;
    const generated = await deps.model.generate({
      tier: input.task === 'trading_explain' || input.task === 'paper_trading' ? 'deep' : 'standard',
      system: spec.system(input.count),
      prompt: [`Opdracht: ${input.request}`, context ? `\nMateriaal (${context.kind} "${context.title}"):\n${context.content.slice(0, 8000) || '(geen tekst)'}` : ''].join('\n'),
      maxTokens: 1800,
    });
    const trading = input.task === 'trading_explain' || input.task === 'paper_trading';
    const content = trading ? `${generated.text}\n\n---\n${TRADING_NOTICE}` : generated.text;
    const about = context ? ` ${context.title}` : ` ${input.request}`;
    const note = await saveConcept(deps, `${spec.title}:${about}`.slice(0, 200), content, spec.tags, generated.demo, generated.model, context);
    return { data: note, origin: generated.demo ? 'demo' : 'model' };
  },
});
