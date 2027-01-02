import type { BrainStore } from '../store/BrainStore';

/**
 * Only runs with DEMO_MODE=true on an empty database. Every item is marked
 * origin "demo" and tagged "demo", and the UI labels it DEMO DATA.
 */
export function seedDemoData(store: BrainStore, now: Date): number {
  if (store.all().length > 0) return 0;
  const d = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const src = { origin: 'demo' as const, detail: 'DEMO DATA seed' };
  const goal = store.create({ kind: 'goal', title: 'Persoonlijk merk opbouwen', tags: ['demo', 'content'], source: src });
  const project = store.create({ kind: 'project', title: 'Second Brain OS bouwen', tags: ['demo', 'code'], relations: [{ targetId: goal.id, type: 'supports' }], source: src });
  store.create({ kind: 'task', title: 'Dashboard-shell afmaken', tags: ['demo', 'code'], status: 'active', relations: [{ targetId: project.id, type: 'part_of' }], priority: 'high', meta: { dueDate: d(1) }, source: src });
  store.create({ kind: 'task', title: 'Setup-handleiding schrijven', tags: ['demo', 'docs'], status: 'open', relations: [{ targetId: project.id, type: 'part_of' }], priority: 'medium', meta: { dueDate: d(5) }, source: src });
  const idea = store.create({ kind: 'idea', title: 'Videoserie over bouwen in het openbaar', tags: ['demo', 'content', 'video'], source: src });
  store.create({ kind: 'content_concept', title: 'Waarom ik een Second Brain bouw', tags: ['demo', 'content'], status: 'open', relations: [{ targetId: idea.id, type: 'derived_from' }], meta: { format: 'linkedin_post', goal: 'Volgers meenemen in het proces', audience: 'Developers en makers' }, source: src });
  store.create({ kind: 'decision', title: 'Persoonlijke data blijft lokaal in SQLite', content: 'Graphify alleen voor code.', tags: ['demo', 'privacy'], status: 'done', relations: [{ targetId: project.id, type: 'decided_in' }], source: src });
  store.create({ kind: 'inbox', title: 'Podcast-idee: side projects met AI', tags: ['demo', 'content'], status: 'open', source: src });
  store.create({ kind: 'routine', title: 'Wekelijkse review op vrijdag', tags: ['demo'], meta: { cadence: 'weekly', weekday: 5 }, source: src });
  store.create({ kind: 'preference', title: 'Schrijfstijl: direct, persoonlijk, geen jargon', tags: ['demo', 'content'], source: src });
  return store.all().length;
}
