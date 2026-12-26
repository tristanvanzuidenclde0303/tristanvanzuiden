import { z } from 'zod';
import type { BrainEntity, Briefing, NextAction } from '@sbos/types';
import { defineTool } from '../defineTool';
import type { RelatedIdea } from '../services/insights';

export interface TodayOverview {
  briefing: Briefing;
  next: NextAction;
}

export const brainToday = defineTool({
  name: 'brain.today',
  description: 'Wat moet ik vandaag doen? Briefing en volgende beste actie uit je eigen Second Brain.',
  risk: 'low',
  policy: 'auto',
  external: false,
  requires: [],
  input: z.object({}),
  summarize: () => 'Overzicht voor vandaag',
  async run(_input, deps) {
    return { data: await deps.insights.today(), origin: 'memory' };
  },
});

export const brainRelatedIdeas = defineTool({
  name: 'brain.related_ideas',
  description: 'Ideeën die bij een item horen: gekoppeld, gedeelde tags of dezelfde woorden. Met reden.',
  risk: 'low',
  policy: 'auto',
  external: false,
  requires: [],
  input: z.object({ entityId: z.string().min(1).max(100) }),
  summarize: (input) => `Ideeën bij ${input.entityId}`,
  async run(input, deps): Promise<{ data: { about: BrainEntity; ideas: RelatedIdea[] }; origin: 'memory' }> {
    const about = await deps.insights.get(input.entityId);
    if (!about) throw new Error('Dat item bestaat niet meer.');
    return { data: { about, ideas: await deps.insights.relatedIdeas(about) }, origin: 'memory' };
  },
});

const PLAN_SYSTEM = `Je bent een nuchtere productplanner. Schrijf in het Nederlands een uitvoerbaar plan voor de gevraagde feature.
Gebruik precies deze kopjes: "Doel", "Stappen" (genummerd, klein en toetsbaar), "Risico's", "Open vragen".
Verzin geen feiten over de codebase; zet onzekerheden onder "Open vragen".`;

export const planningFeaturePlan = defineTool({
  name: 'planning.feature_plan',
  description: 'Maak met het taalmodel een plan voor een feature en bewaar het als conceptnotitie.',
  risk: 'low',
  policy: 'auto',
  external: true,
  requires: ['model'],
  input: z.object({ feature: z.string().min(1).max(500), contextId: z.string().max(100).optional() }),
  summarize: (input) => `Plan voor: ${input.feature}`,
  async run(input, deps) {
    const context = input.contextId ? await deps.insights.get(input.contextId) : undefined;
    const prompt = [
      `Feature: ${input.feature}`,
      context ? `\nContext (${context.kind} "${context.title}"):\n${context.content || '(geen notitie)'}` : '',
    ].join('\n');
    const generated = await deps.model.generate({ tier: 'deep', system: PLAN_SYSTEM, prompt, maxTokens: 1500 });
    const base = `Plan: ${input.feature}`.slice(0, 280);
    const existing = (await deps.memory.search({ kind: 'note', q: base })).filter((e) => e.title.startsWith(base));
    const note = await deps.memory.save({
      kind: 'note',
      title: existing.length ? `${base} (versie ${existing.length + 1})` : base,
      content: generated.text,
      tags: ['plan', 'concept'],
      relations: context ? [{ targetId: context.id, type: 'derived_from' }] : [],
      source: { origin: generated.demo ? 'demo' : 'model', detail: generated.model },
    });
    return { data: note, origin: generated.demo ? 'demo' : 'model' };
  },
});

export const githubRecentChanges = defineTool({
  name: 'github.recent_changes',
  description: 'Lees de laatste commits van je repository (alleen lezen).',
  risk: 'low',
  policy: 'auto',
  external: true,
  input: z.object({ limit: z.number().int().min(1).max(50).default(15) }),
  summarize: (input) => `Laatste ${input.limit} commits lezen`,
  async run(input, deps) {
    const commits = await deps.github.listCommits(input.limit);
    return { data: { commits }, origin: deps.github.demo ? 'demo' : 'github' };
  },
});
