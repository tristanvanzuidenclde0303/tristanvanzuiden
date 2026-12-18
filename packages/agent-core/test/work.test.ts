import type { BrainEntity } from '@sbos/types';
import { addDays, blockersOf, dayPlan, nextOccurrence, ruleProposals, taskMeta, weekPlan, weekStartOf, wouldCreateCycle } from '../src/services/work';

const now = new Date(2026, 11, 17, 9, 0); // Thursday 17 Dec 2026, local time
const t = (id: string, extra: Partial<BrainEntity> = {}, meta: Record<string, unknown> = {}): BrainEntity => ({
  id, kind: 'task', title: id, content: '', tags: [], status: 'open', priority: 'none', relations: [], meta,
  source: { origin: 'user', capturedAt: '2026-12-01T00:00:00Z' }, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...extra,
});

describe('dates', () => {
  it('weeks start on Monday; months clamp to the last day', () => {
    expect(weekStartOf('2026-12-17')).toBe('2026-12-14');
    expect(weekStartOf('2026-12-14')).toBe('2026-12-14');
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(nextOccurrence(t('m', {}, { dueDate: '2027-01-31', repeatEvery: 'month' }), '2027-01-01')?.meta.dueDate).toBe('2027-02-28');
  });

  it('reads meta safely and ignores nonsense', () => {
    expect(taskMeta(t('x', {}, { dueDate: 'morgen', estimateMinutes: -5, repeatEvery: 'jaar' }))).toEqual({ dueDate: undefined, scheduledFor: undefined, estimateMinutes: undefined, recurrence: undefined });
  });
});

describe('recurring tasks', () => {
  it('the next occurrence keeps project and repeat, moves the date and skips the past', () => {
    const task = t('weekly', { relations: [{ targetId: 'p1', type: 'part_of' }, { targetId: 'x', type: 'blocks' }] }, { dueDate: '2026-12-03', repeatEvery: 'week' });
    const next = nextOccurrence(task, '2026-12-17')!;
    expect(next.meta).toMatchObject({ dueDate: '2026-12-17', repeatEvery: 'week', recurrenceOf: 'weekly' });
    expect(next.relations).toEqual([{ targetId: 'p1', type: 'part_of' }]);
    expect(nextOccurrence(t('once', {}, { dueDate: '2026-12-03' }), '2026-12-17')).toBeUndefined();
  });

  it('every 2 days', () => {
    expect(nextOccurrence(t('d', {}, { dueDate: '2026-12-17', repeatEvery: 'day', repeatInterval: 2 }), '2026-12-17')?.meta.dueDate).toBe('2026-12-19');
  });
});

describe('dependencies', () => {
  const a = t('a', { relations: [{ targetId: 'b', type: 'blocks' }] });
  const b = t('b', { relations: [{ targetId: 'c', type: 'blocks' }] });
  const c = t('c');
  it('a task is blocked by open tasks only', () => {
    expect(blockersOf(b, [a, b, c]).map((x) => x.id)).toEqual(['a']);
    expect(blockersOf(b, [{ ...a, status: 'done' }, b, c])).toEqual([]);
  });
  it('refuses loops, directly and through other tasks', () => {
    expect(wouldCreateCycle('c', 'a', [a, b, c])).toBe(true);
    expect(wouldCreateCycle('b', 'a', [a, b, c])).toBe(true);
    expect(wouldCreateCycle('a', 'a', [a])).toBe(true);
    expect(wouldCreateCycle('a', 'c', [a, b, c])).toBe(false);
  });
});

describe('day plan', () => {
  it('scheduled, overdue and due today first; then important tasks until the day is full; blocked apart', () => {
    const tasks = [
      t('gepland', {}, { scheduledFor: '2026-12-17', estimateMinutes: 60 }),
      t('te-laat', {}, { dueDate: '2026-12-10' }),
      t('belangrijk', { priority: 'high' }, { estimateMinutes: 240 }),
      t('ook-belangrijk', { priority: 'high' }, { estimateMinutes: 120 }),
      t('onbelangrijk'),
      t('later-gepland', { priority: 'high' }, { scheduledFor: '2026-12-20' }),
      t('blokker', { priority: 'medium', relations: [{ targetId: 'geblokkeerd', type: 'blocks' }] }, { estimateMinutes: 10 }),
      t('geblokkeerd', {}, { dueDate: '2026-12-17' }),
    ];
    const plan = dayPlan(tasks, '2026-12-17', now, 360);
    expect(plan.items.map((p) => p.task.id)).toEqual(['te-laat', 'gepland', 'belangrijk', 'blokker']);
    expect(plan.items[0].reason).toBe('over de deadline (2026-12-10)');
    expect(plan.blocked.map((p) => [p.task.id, p.blockedBy[0].title])).toEqual([['geblokkeerd', 'blokker']]);
    expect(plan.later.map((p) => p.task.id)).toEqual(['ook-belangrijk']);
    expect(plan.plannedMin).toBe(30 + 60 + 240 + 10);
  });
});

describe('week plan', () => {
  it('places tasks on their day, overdue on today, and shows coming occurrences without creating them', () => {
    const tasks = [
      t('maandag', {}, { dueDate: '2026-12-14' }),
      t('vrijdag', {}, { scheduledFor: '2026-12-18', dueDate: '2026-12-22' }),
      t('te-laat', {}, { dueDate: '2026-12-01' }),
      t('dagelijks', {}, { dueDate: '2026-12-17', repeatEvery: 'day' }),
      t('zonder-datum', { priority: 'high' }),
    ];
    const week = weekPlan(tasks, '2026-12-14', now);
    const on = (d: string) => week.days.find((x) => x.date === d)!.items.map((p) => p.task.id);
    expect(on('2026-12-14')).toEqual(['maandag']);
    expect(on('2026-12-17')).toEqual(['te-laat', 'dagelijks']);
    expect(on('2026-12-18')).toEqual(['vrijdag', 'dagelijks@2026-12-18']);
    expect(week.days[4].items[1]).toMatchObject({ projected: true, reason: 'komt terug (nog niet aangemaakt)' });
    expect(on('2026-12-20')).toEqual(['dagelijks@2026-12-20']);
    expect(week.unscheduled.map((p) => p.task.id)).toEqual(['zonder-datum']);
  });
});

describe('rule proposals', () => {
  it('suggests, never changes: overdue, urgent without priority, finished project', () => {
    const project: BrainEntity = { ...t('p'), kind: 'project', status: 'active' };
    const entities = [t('te-laat', {}, { dueDate: '2026-12-10' }), t('urgent', {}, { dueDate: '2026-12-18' }), project, t('klaar', { status: 'done', relations: [{ targetId: 'p', type: 'part_of' }] })];
    const { changes } = ruleProposals(entities, now);
    expect(changes.map((c) => [c.entityId, c.fields])).toEqual([
      ['te-laat', { scheduledFor: '2026-12-17' }],
      ['urgent', { priority: 'high' }],
      ['p', { status: 'done' }],
    ]);
    expect(changes.every((c) => c.status === 'pending' && c.op === 'update')).toBe(true);
    expect(ruleProposals([], now).summary).toMatch(/Alles ziet er goed uit/);
  });
});
