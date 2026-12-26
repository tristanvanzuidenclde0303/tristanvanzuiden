import type { BrainEntity, Briefing, IdeaCluster, NextAction } from '@sbos/types';

const DAY = 86_400_000;
const OPEN = new Set(['open', 'active', 'waiting']);
export const STALE_AFTER_DAYS = 14;

function dueDate(e: BrainEntity): Date | undefined {
  const raw = e.meta.dueDate;
  if (typeof raw !== 'string') return undefined;
  const d = new Date(`${raw}T23:59:59`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** "Wat heb ik te lang laten liggen?" — open items untouched for STALE_AFTER_DAYS. */
export function findStale(entities: BrainEntity[], now: Date, days = STALE_AFTER_DAYS): BrainEntity[] {
  const cutoff = now.getTime() - days * DAY;
  return entities
    .filter((e) => OPEN.has(e.status) && ['task', 'project', 'idea', 'goal', 'inbox'].includes(e.kind))
    .filter((e) => new Date(e.updatedAt).getTime() < cutoff)
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
}

export interface RankedTask {
  task: BrainEntity;
  score: number;
  reasons: string[];
}

/** "Welke taken zijn het belangrijkst?" — every open task with a transparent score and its reasons. */
export function rankTasks(entities: BrainEntity[], now: Date): RankedTask[] {
  const activeProjects = new Set(entities.filter((e) => e.kind === 'project' && e.status === 'active').map((e) => e.id));
  const tasks = entities.filter((e) => e.kind === 'task' && (e.status === 'open' || e.status === 'active'));
  const scored = tasks.map((task) => {
    const reasons: string[] = [];
    let score = 0;
    const priority = task.priority;
    if (priority === 'high') (score += 3), reasons.push('hoge prioriteit');
    else if (priority === 'medium') score += 2;
    else score += 1;
    const due = dueDate(task);
    if (due) {
      const days = (due.getTime() - now.getTime()) / DAY;
      if (days < 0) (score += 5), reasons.push('over de deadline');
      else if (days <= 2) (score += 3), reasons.push('deadline binnen 2 dagen');
      else if (days <= 7) (score += 1), reasons.push('deadline deze week');
    }
    if (task.relations.some((r) => r.type === 'part_of' && activeProjects.has(r.targetId))) {
      score += 1;
      reasons.push('hoort bij een actief project');
    }
    if (task.status === 'active') (score += 1), reasons.push('al mee bezig');
    return { task, score, reasons };
  });
  return scored.sort((a, b) => b.score - a.score || a.task.createdAt.localeCompare(b.task.createdAt));
}

/** "Wat is mijn volgende beste actie?" — transparent scoring, reason included. */
export function nextBestAction(entities: BrainEntity[], now: Date): NextAction {
  const ranked = rankTasks(entities, now);
  if (ranked.length === 0) {
    const inbox = entities.filter((e) => e.kind === 'inbox' && e.status === 'open');
    return inbox.length
      ? { entity: inbox[0], reason: `Geen open taken. Verwerk je inbox (${inbox.length} items).` }
      : { entity: null, reason: 'Geen open taken of inbox-items.' };
  }
  const best = ranked[0];
  return { entity: best.task, reason: best.reasons.length ? best.reasons.join(', ') : 'oudste open taak' };
}

/** Items linked to this one, in either direction. */
export function linkedTo(about: BrainEntity, entities: BrainEntity[]): BrainEntity[] {
  const out = new Set(about.relations.map((r) => r.targetId));
  return entities.filter((e) => e.id !== about.id && e.status !== 'archived' && (out.has(e.id) || e.relations.some((r) => r.targetId === about.id)));
}

const STOP = new Set(['de', 'het', 'een', 'en', 'van', 'voor', 'over', 'met', 'mijn', 'deze', 'dit', 'die', 'dat', 'zijn', 'welke', 'wat', 'is', 'in', 'op', 'aan', 'te', 'om', 'bij', 'relevant', 'bestanden', 'opdracht']);
const queryWords = (text: string) => new Set(text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));

export interface RelevantFile {
  entity: BrainEntity;
  score: number;
  reasons: string[];
}

/**
 * "Welke bestanden zijn relevant?" — sources and notes, scored on links to the item, shared tags and shared words.
 * Local and explainable: no model, nothing leaves the computer.
 */
export function relevantFiles(query: string, entities: BrainEntity[], about?: BrainEntity, limit = 15): RelevantFile[] {
  const q = queryWords([query, about?.title ?? '', about?.tags.join(' ') ?? ''].join(' '));
  const linked = new Set(about ? linkedTo(about, entities).map((e) => e.id) : []);
  const tags = new Set(about?.tags ?? []);
  return entities
    .filter((e) => (e.kind === 'source' || e.kind === 'note') && e.status !== 'archived' && e.id !== about?.id)
    .map((entity) => {
      const reasons: string[] = [];
      let score = 0;
      if (linked.has(entity.id)) (score += 5), reasons.push(`gekoppeld aan "${about!.title}"`);
      const sharedTags = entity.tags.filter((t) => tags.has(t));
      if (sharedTags.length) (score += 2 * sharedTags.length), reasons.push(`zelfde tag: ${sharedTags.map((t) => `#${t}`).join(', ')}`);
      const own = queryWords(`${entity.title} ${entity.tags.join(' ')} ${entity.content.slice(0, 2000)}`);
      const shared = [...q].filter((w) => own.has(w));
      if (shared.length) (score += shared.length), reasons.push(`noemt: ${shared.slice(0, 5).join(', ')}`);
      return { entity, score, reasons };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || b.entity.updatedAt.localeCompare(a.entity.updatedAt))
    .slice(0, limit);
}

export function clusterIdeas(entities: BrainEntity[]): IdeaCluster[] {
  const pool = entities.filter((e) => ['idea', 'project', 'content_concept', 'inbox', 'note'].includes(e.kind) && e.status !== 'archived');
  const byTag = new Map<string, BrainEntity[]>();
  for (const e of pool) for (const tag of e.tags) byTag.set(tag, [...(byTag.get(tag) ?? []), e]);
  return [...byTag.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([tag, list]) => ({ tag, entities: list }))
    .sort((a, b) => b.entities.length - a.entities.length);
}

/** "Wat heb ik eerder besloten?" */
export function findDecisions(entities: BrainEntity[], q?: string): BrainEntity[] {
  const terms = (q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return entities
    .filter((e) => e.kind === 'decision')
    .filter((e) => terms.every((t) => `${e.title} ${e.content} ${e.tags.join(' ')}`.toLowerCase().includes(t)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function dailyBriefing(entities: BrainEntity[], now: Date, pendingApprovals: number): Briefing {
  const weekAhead = now.getTime() + 7 * DAY;
  const dueSoon = entities
    .filter((e) => e.kind === 'task' && OPEN.has(e.status))
    .filter((e) => {
      const due = dueDate(e);
      return due !== undefined && due.getTime() <= weekAhead;
    })
    .sort((a, b) => String(a.meta.dueDate).localeCompare(String(b.meta.dueDate)));
  const focus = entities.filter((e) => (e.kind === 'project' || e.kind === 'goal') && e.status === 'active').slice(0, 5);
  const inboxCount = entities.filter((e) => e.kind === 'inbox' && e.status === 'open').length;
  const stale = findStale(entities, now).slice(0, 5);
  const parts = [
    `${focus.length} actieve projecten/doelen`,
    `${dueSoon.length} taken met deadline binnen 7 dagen`,
    `${inboxCount} items in je inbox`,
    `${stale.length} items liggen al >${STALE_AFTER_DAYS} dagen stil`,
    `${pendingApprovals} goedkeuringen wachten`,
  ];
  return { date: now.toISOString().slice(0, 10), focus, dueSoon, inboxCount, stale, pendingApprovals, summary: parts.join(' · ') };
}

const STOPWORDS = new Set(
  'voor over door naar waar wanneer welke wordt worden zijn hebben deze dezen mijn jouw onze nieuwe nieuw maken maak project idee ideeën taak notitie zodat omdat alleen' .split(' '),
);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5 && !STOPWORDS.has(w)),
  );
}

export interface RelatedIdea {
  entity: BrainEntity;
  reasons: string[];
  score: number;
}

/**
 * "Welke ideeën horen bij dit project?" — ideas (and content concepts, inbox thoughts)
 * linked directly, sharing a tag, or naming the same significant words. Every match says why.
 */
export function relatedIdeas(about: BrainEntity, entities: BrainEntity[]): RelatedIdea[] {
  const aboutWords = words(`${about.title} ${about.content}`);
  const linkedOut = new Map(about.relations.map((r) => [r.targetId, r.type]));
  const result: RelatedIdea[] = [];
  for (const e of entities) {
    if (e.id === about.id || e.status === 'archived' || !['idea', 'content_concept', 'inbox', 'note'].includes(e.kind)) continue;
    const reasons: string[] = [];
    let score = 0;
    if (linkedOut.has(e.id) || e.relations.some((r) => r.targetId === about.id)) {
      score += 5;
      reasons.push('direct gekoppeld');
    }
    const shared = e.tags.filter((t) => t !== 'demo' && about.tags.includes(t));
    if (shared.length) {
      score += 2 * shared.length;
      reasons.push(`deelt ${shared.map((t) => `#${t}`).join(', ')}`);
    }
    const common = [...words(`${e.title} ${e.content}`)].filter((w) => aboutWords.has(w));
    if (common.length) {
      score += common.length;
      reasons.push(`noemt ${common.slice(0, 3).map((w) => `"${w}"`).join(', ')}`);
    }
    if (score > 0) result.push({ entity: e, reasons, score });
  }
  return result.sort((a, b) => b.score - a.score || b.entity.updatedAt.localeCompare(a.entity.updatedAt));
}
