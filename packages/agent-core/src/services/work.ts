import type { BrainEntity, DayPlan, PlannedTask, ProposedChange, Recurrence, TaskMeta, WeekPlan } from '@sbos/types';
import { newId } from '../ids';
import { rankTasks } from './insights';

/** Plain dates (YYYY-MM-DD) and their arithmetic, without time zones getting in the way. */
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Monday of the week the date is in. */
export function weekStartOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDays(date, -dow);
}

export const DEFAULT_ESTIMATE = 30;
const OPEN = new Set(['open', 'active']);

const isDate = (v: unknown): v is string => typeof v === 'string' && ISO_DATE.test(v);

/** Task meta, read safely: wrong values are ignored, never trusted. */
export function taskMeta(e: BrainEntity): TaskMeta {
  const m = e.meta;
  const every = m.repeatEvery;
  const recurrence: Recurrence | undefined = every === 'day' || every === 'week' || every === 'month' ? { every, interval: Math.max(1, Math.min(52, Math.round(Number(m.repeatInterval) || 1))) } : undefined;
  const est = Number(m.estimateMinutes);
  return {
    dueDate: isDate(m.dueDate) ? m.dueDate : undefined,
    scheduledFor: isDate(m.scheduledFor) ? m.scheduledFor : undefined,
    estimateMinutes: Number.isFinite(est) && est > 0 ? Math.min(est, 24 * 60) : undefined,
    recurrence,
  };
}

export const isOpenTask = (e: BrainEntity) => e.kind === 'task' && OPEN.has(e.status);

/** Open tasks that block this one ("A blokkeert B" is stored on A). */
export function blockersOf(task: BrainEntity, entities: BrainEntity[]): BrainEntity[] {
  return entities.filter((e) => e.id !== task.id && isOpenTask(e) && e.relations.some((r) => r.type === 'blocks' && r.targetId === task.id));
}

/** Tasks this one waits on, done or not. */
export function dependenciesOf(task: BrainEntity, entities: BrainEntity[]): BrainEntity[] {
  return entities.filter((e) => e.id !== task.id && e.relations.some((r) => r.type === 'blocks' && r.targetId === task.id));
}

/** Would "blocker blokkeert task" make a loop (task already, directly or not, blocks the blocker)? */
export function wouldCreateCycle(blockerId: string, taskId: string, entities: BrainEntity[]): boolean {
  if (blockerId === taskId) return true;
  const byId = new Map(entities.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const stack = [taskId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === blockerId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const r of byId.get(id)?.relations ?? []) if (r.type === 'blocks') stack.push(r.targetId);
  }
  return false;
}

export function nextDate(date: string, rec: Recurrence): string {
  const n = rec.interval ?? 1;
  return rec.every === 'day' ? addDays(date, n) : rec.every === 'week' ? addDays(date, 7 * n) : addMonths(date, n);
}

/** The next occurrence of a recurring task, as fields for a new record. Undefined when it does not recur. */
export function nextOccurrence(task: BrainEntity, today: string): Pick<BrainEntity, 'title' | 'content' | 'tags' | 'priority' | 'relations' | 'meta'> | undefined {
  const meta = taskMeta(task);
  if (!meta.recurrence) return undefined;
  const base = meta.dueDate ?? meta.scheduledFor ?? today;
  let due = nextDate(base, meta.recurrence);
  // Done late? Skip occurrences that are already in the past.
  for (let i = 0; due < today && i < 400; i++) due = nextDate(due, meta.recurrence);
  const shift = meta.scheduledFor && meta.dueDate ? Math.round((Date.parse(meta.scheduledFor) - Date.parse(meta.dueDate)) / 86_400_000) : undefined;
  return {
    title: task.title,
    content: task.content,
    tags: task.tags,
    priority: task.priority,
    relations: task.relations.filter((r) => r.type === 'part_of' || r.type === 'supports'),
    meta: { ...task.meta, dueDate: due, scheduledFor: shift !== undefined ? addDays(due, shift) : meta.scheduledFor ? due : undefined, recurrenceOf: (task.meta.recurrenceOf as string | undefined) ?? task.id },
  };
}

function planned(task: BrainEntity, reason: string, entities: BrainEntity[], projected = false): PlannedTask {
  return {
    task,
    minutes: taskMeta(task).estimateMinutes ?? DEFAULT_ESTIMATE,
    reason,
    blockedBy: blockersOf(task, entities).map((b) => ({ id: b.id, title: b.title })),
    ...(projected ? { projected } : {}),
  };
}

/**
 * Day plan: what is scheduled, overdue or due that day comes first; then the most important
 * other tasks until the day is full. Blocked tasks are listed apart, with what they wait on.
 */
export function dayPlan(entities: BrainEntity[], date: string, now: Date, capacityMin = 360): DayPlan {
  const ranked = rankTasks(entities, now);
  const must: PlannedTask[] = [];
  const rest: PlannedTask[] = [];
  for (const { task, reasons, score } of ranked) {
    const m = taskMeta(task);
    if (m.scheduledFor && m.scheduledFor > date) continue;
    const reason =
      m.scheduledFor === date ? 'gepland voor deze dag' : m.dueDate && m.dueDate < date ? `over de deadline (${m.dueDate})` : m.dueDate === date ? 'deadline deze dag' : m.scheduledFor && m.scheduledFor < date ? `gepland op ${m.scheduledFor}, nog niet af` : undefined;
    if (reason) must.push(planned(task, reason, entities));
    else if (score >= 2) rest.push(planned(task, reasons.join(', ') || 'prioriteit gemiddeld', entities));
  }
  const blocked = [...must, ...rest].filter((p) => p.blockedBy.length);
  const items: PlannedTask[] = [];
  const later: PlannedTask[] = [];
  let used = 0;
  for (const p of must.filter((p) => !p.blockedBy.length)) {
    items.push(p);
    used += p.minutes;
  }
  for (const p of rest.filter((p) => !p.blockedBy.length)) {
    if (used + p.minutes <= capacityMin) {
      items.push(p);
      used += p.minutes;
    } else later.push(p);
  }
  return { date, capacityMin, plannedMin: used, items, blocked, later };
}

/**
 * Week plan: tasks on the day they are scheduled (or due), overdue ones on the first day,
 * and the coming occurrences of recurring tasks (shown, not yet created).
 */
export function weekPlan(entities: BrainEntity[], weekStart: string, now: Date): WeekPlan {
  const today = localDate(now);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const end = dates[6];
  const days = new Map(dates.map((d) => [d, [] as PlannedTask[]]));
  const placed = new Set<string>();
  const firstOpenDay = today > weekStart && today <= end ? today : weekStart;
  for (const { task } of rankTasks(entities, now)) {
    const m = taskMeta(task);
    const on = m.scheduledFor ?? m.dueDate;
    if (on && on >= weekStart && on <= end) {
      days.get(on)!.push(planned(task, m.scheduledFor ? (m.dueDate && m.dueDate !== on ? `gepland, deadline ${m.dueDate}` : 'gepland') : 'deadline', entities));
      placed.add(task.id);
    } else if (on && on < weekStart && weekStart <= today && today <= end) {
      days.get(firstOpenDay)!.push(planned(task, m.scheduledFor ? `gepland op ${on}, nog niet af` : `over de deadline (${on})`, entities));
      placed.add(task.id);
    }
    if (m.recurrence && on) {
      let next = nextDate(on, m.recurrence);
      for (let i = 0; next <= end && i < 31; i++, next = nextDate(next, m.recurrence)) {
        if (next >= weekStart) days.get(next)!.push(planned({ ...task, id: `${task.id}@${next}`, meta: { ...task.meta, dueDate: next, scheduledFor: undefined } }, 'komt terug (nog niet aangemaakt)', entities, true));
      }
    }
  }
  const unscheduled = rankTasks(entities, now)
    .filter(({ task, score }) => !placed.has(task.id) && !taskMeta(task).scheduledFor && !taskMeta(task).dueDate && score >= 2)
    .slice(0, 10)
    .map(({ task, reasons }) => planned(task, reasons.join(', ') || 'prioriteit gemiddeld', entities));
  return {
    weekStart,
    days: dates.map((date) => {
      // Real tasks first, coming occurrences after.
      const items = [...days.get(date)!].sort((a, b) => Number(!!a.projected) - Number(!!b.projected));
      return { date, items, plannedMin: items.reduce((s, p) => s + p.minutes, 0) };
    }),
    unscheduled,
  };
}

/**
 * Suggestions from fixed checks on your own data. No model; each one is only a proposal.
 */
export function ruleProposals(entities: BrainEntity[], now: Date): { summary: string; changes: ProposedChange[] } {
  const today = localDate(now);
  const soon = addDays(today, 2);
  const changes: ProposedChange[] = [];
  const add = (c: Omit<ProposedChange, 'id' | 'status'>) => changes.push({ id: newId('chg'), status: 'pending', ...c });
  const byDeadline = entities.filter(isOpenTask).sort((a, b) => (taskMeta(a).dueDate ?? '9999').localeCompare(taskMeta(b).dueDate ?? '9999') || a.createdAt.localeCompare(b.createdAt));
  for (const task of byDeadline) {
    const m = taskMeta(task);
    if (m.dueDate && m.dueDate < today && m.scheduledFor !== today) {
      add({ op: 'update', entityId: task.id, title: task.title, fields: { scheduledFor: today }, reason: `De deadline (${m.dueDate}) is voorbij. Voorstel: vandaag inplannen, of pas zelf de deadline aan.` });
    } else if (m.dueDate && m.dueDate <= soon && (task.priority === 'none' || task.priority === 'low')) {
      add({ op: 'update', entityId: task.id, title: task.title, fields: { priority: 'high' }, reason: `De deadline (${m.dueDate}) is binnen 2 dagen, maar de prioriteit is ${task.priority === 'low' ? 'laag' : 'niet ingevuld'}.` });
    }
  }
  for (const project of entities.filter((e) => e.kind === 'project' && e.status === 'active')) {
    const tasks = entities.filter((t) => t.kind === 'task' && t.status !== 'archived' && t.relations.some((r) => r.type === 'part_of' && r.targetId === project.id));
    if (tasks.length > 0 && tasks.every((t) => t.status === 'done')) {
      add({ op: 'update', entityId: project.id, title: project.title, fields: { status: 'done' }, reason: `Alle ${tasks.length} taken van dit project zijn klaar.` });
    }
  }
  return { summary: changes.length ? `${changes.length} ${changes.length === 1 ? 'voorstel' : 'voorstellen'} uit vaste controles op je eigen data.` : 'Alles ziet er goed uit: geen verlopen deadlines, prioriteiten of afgeronde projecten om bij te werken.', changes };
}
