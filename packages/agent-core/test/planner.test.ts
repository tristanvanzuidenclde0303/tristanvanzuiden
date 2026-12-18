import type { BrainEntity } from '@sbos/types';
import { planCommand } from '../src/planner';

const at = (d: string) => `2026-12-${d}T09:00:00Z`;
const e = (id: string, kind: BrainEntity['kind'], title: string, created = '01', extra: Partial<BrainEntity> = {}): BrainEntity => ({
  id, kind, title, content: '', tags: [], status: 'active', priority: 'none', relations: [], meta: {},
  source: { origin: 'user', capturedAt: at(created) }, createdAt: at(created), updatedAt: at(created), ...extra,
});
const oldProject = e('p1', 'project', 'Oude site', '01');
const newProject = e('p2', 'project', 'Second Brain OS', '10', { content: 'Persoonlijk dashboard' });
const note = e('n1', 'note', 'Ochtendroutine', '05', { content: 'Opstaan, wandelen, schrijven.' });
const entities = [oldProject, newProject, note];

describe('planCommand: the example commands', () => {
  it('"Maak een LinkedIn-post over mijn nieuwe project" → draft about the newest project', () => {
    const p = planCommand({ text: 'Maak een LinkedIn-post over mijn nieuwe project', entities });
    expect(p).toMatchObject({ intent: 'content', skill: 'content-writer', context: { id: 'p2', how: 'newest' } });
    expect(p.steps).toMatchObject([{ tool: 'content.draft', input: { format: 'linkedin_post', idea: 'Second Brain OS\n\nPersoonlijk dashboard' } }]);
    expect(p.assumptions.join(' ')).toMatch(/Doelgroep/);
    expect(p.blocked).toBeUndefined();
  });

  it('"Maak hier een contentkalender van" → needs the open item', () => {
    expect(planCommand({ text: 'Maak hier een contentkalender van', entities }).blocked).toMatch(/Waar gaat het over/);
    const p = planCommand({ text: 'Maak hier een contentkalender van', entities, selected: note });
    expect(p).toMatchObject({ intent: 'content_calendar', skill: 'social-media-strategist', context: { id: 'n1', how: 'selected' } });
    expect(p.steps[0]).toMatchObject({ tool: 'content.draft', input: { format: 'content_calendar' } });
  });

  it('"Wat moet ik vandaag doen?" → briefing from your own data', () => {
    const p = planCommand({ text: 'Wat moet ik vandaag doen?', entities });
    expect(p).toMatchObject({ intent: 'today', skill: 'daily-planner', steps: [{ tool: 'brain.today' }] });
  });

  it('"Welke ideeën horen bij dit project?" → selected project, or a named one', () => {
    expect(planCommand({ text: 'Welke ideeën horen bij dit project?', entities }).blocked).toMatch(/Over welk item/);
    expect(planCommand({ text: 'Welke ideeën horen bij dit project?', entities, selected: newProject }).steps).toMatchObject([{ tool: 'brain.related_ideas', input: { entityId: 'p2' } }]);
    expect(planCommand({ text: 'Welke ideeen horen bij Oude site?', entities }).context).toMatchObject({ id: 'p1', how: 'named' });
  });

  it('"Maak een plan voor deze feature" → feature plan for the open item, or a typed feature', () => {
    const p = planCommand({ text: 'Maak een plan voor deze feature', entities, selected: note });
    expect(p).toMatchObject({ intent: 'feature_plan', skill: 'project-manager', steps: [{ tool: 'planning.feature_plan', input: { feature: 'Ochtendroutine', contextId: 'n1' } }] });
    expect(planCommand({ text: 'Maak een plan voor deze feature', entities }).blocked).toMatch(/Voor welke feature/);
    expect(planCommand({ text: 'Maak een plan voor offline sync', entities }).steps[0].input).toEqual({ feature: 'offline sync', contextId: undefined });
  });

  it('"Analyseer wat er in mijn repository veranderd is" → read-only GitHub commits', () => {
    const p = planCommand({ text: 'Analyseer wat er in mijn repository veranderd is', entities });
    expect(p).toMatchObject({ intent: 'repo_changes', skill: 'code-reviewer', steps: [{ tool: 'github.recent_changes' }] });
  });

  it('"Maak een video-script van deze notitie" → script from the open note', () => {
    const p = planCommand({ text: 'Maak een video-script van deze notitie', entities, selected: note });
    expect(p).toMatchObject({ intent: 'video_script', context: { id: 'n1' }, steps: [{ tool: 'content.draft', input: { format: 'script', idea: 'Ochtendroutine\n\nOpstaan, wandelen, schrijven.' } }] });
  });
});

describe('planCommand: other commands', () => {
  it('keeps the short prefixes', () => {
    expect(planCommand({ text: 'taak: docs schrijven', entities }).steps[0]).toMatchObject({ tool: 'tasks.create', input: { title: 'docs schrijven' } });
    expect(planCommand({ text: 'zoek routine', entities }).steps[0]).toMatchObject({ tool: 'memory.search', input: { q: 'routine' } });
    expect(planCommand({ text: 'impact van BrainStore', entities }).steps[0]).toMatchObject({ tool: 'graphify.impact' });
  });

  it('puts anything it does not understand in the inbox instead of guessing', () => {
    expect(planCommand({ text: 'boodschappen: melk', entities })).toMatchObject({ intent: 'inbox', steps: [{ tool: 'memory.save', input: { kind: 'inbox' } }] });
    expect(planCommand({ text: 'Maak een afspraak met de tandarts', entities }).intent).toBe('inbox');
  });

  it('blocks "mijn nieuwe project" when there is no project', () => {
    expect(planCommand({ text: 'Maak een LinkedIn-post over mijn nieuwe project', entities: [note] }).blocked).toMatch(/nog geen actief project/);
  });
});
