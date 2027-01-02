import { z } from 'zod';
import type { Planning, PlanningSettings, WeekDay, WeekTask, WeekTaskState, WeekVersion } from '@sbos/types';
import { ISO_DATE, addDays, localDate, newId, weekStartOf } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';

const C = { tasks: 'week_tasks', days: 'week_days', settings: 'week_settings' } as const;
/** Days with the fixed daily tasks. In the normal week Wednesday is school and Sunday is training. */
const WORKDAYS: Record<WeekVersion, number[]> = { normaal: [1, 2, 4, 5], vakantie: [1, 2, 3, 4, 5] };

const date = z.string().regex(ISO_DATE, 'Gebruik een datum als JJJJ-MM-DD.');
const taskSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    group: z.string().trim().min(1).max(80),
    note: z.string().trim().max(500).optional(),
    day: z.number().int().min(0).max(7),
    date: date.optional(),
    versions: z.array(z.enum(['normaal', 'vakantie'])).min(1).max(2),
  })
  .strict();
const settingsSchema = z.object({ askAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), holidayUntil: date.nullable() }).partial().strict();

interface DayRecord {
  id: string;
  states: Record<string, WeekTaskState>;
  /** Tasks taken along from an earlier day: task id to that day. */
  extra: Record<string, string>;
  reviewedAt?: string;
}
interface Stored extends PlanningSettings {
  id: 'settings';
  notified?: string;
}

class PlanningError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export class WeekPlanningService {
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly deps: { store: BrainStore; now: () => Date; notify?: (text: string, title: string) => void }) {}

  private tasks(): WeekTask[] {
    return this.deps.store.listDocuments<WeekTask>(C.tasks, 2000).sort((a, b) => a.order - b.order);
  }
  private record(day: string): DayRecord {
    return this.deps.store.getDocument<DayRecord>(C.days, day) ?? { id: day, states: {}, extra: {} };
  }
  private settings(): Stored {
    return { askAt: '17:00', ...this.deps.store.getDocument<Stored>(C.settings, 'settings'), id: 'settings' };
  }
  private today(): string {
    return localDate(this.deps.now());
  }

  private day(day: string, all = this.tasks()): WeekDay {
    const s = this.settings();
    const version: WeekVersion = s.holidayUntil && day <= s.holidayUntil ? 'vakantie' : 'normaal';
    const weekday = ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
    const r = this.record(day);
    const fits = (t: WeekTask) => (t.date ? t.date === day : t.versions.includes(version) && (t.day === weekday || (t.day === 0 && WORKDAYS[version].includes(weekday))));
    const tasks = all.filter((t) => fits(t) || r.extra[t.id]).map((t) => ({ ...t, state: r.states[t.id] ?? ('open' as const), ...(r.extra[t.id] ? { from: r.extra[t.id] } : {}) }));
    return { date: day, weekday, version, tasks, reviewed: !!r.reviewedAt };
  }

  view(start?: string): Planning {
    const today = this.today();
    const from = weekStartOf(start ? date.parse(start) : today);
    const all = this.tasks();
    const { askAt, holidayUntil } = this.settings();
    return { today, settings: { askAt, holidayUntil }, days: Array.from({ length: 7 }, (_, i) => this.day(addDays(from, i), all)), ask: this.ask(all) };
  }

  /** Today after the chosen time; before that the most recent day of this week you did not answer, but only a day you worked with. */
  private ask(all = this.tasks()): WeekDay | undefined {
    const now = this.deps.now();
    const today = this.day(this.today(), all);
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (today.tasks.length && !today.reviewed && time >= this.settings().askAt) return today;
    if (today.reviewed) return undefined;
    for (let i = 1; i <= 6; i++) {
      const d = this.day(addDays(today.date, -i), all);
      if (d.reviewed) return undefined;
      if (d.tasks.length) return this.deps.store.getDocument(C.days, d.date) ? d : undefined;
    }
    return undefined;
  }

  addTask(input: unknown): WeekTask {
    const t = taskSchema.parse(input);
    const all = this.tasks();
    if (all.length >= 1000) throw new PlanningError('Maximaal 1000 taken. Verwijder eerst oude taken.', 409);
    return this.deps.store.putDocument(C.tasks, { id: newId('wkt'), ...t, order: (all.at(-1)?.order ?? 0) + 1 });
  }
  updateTask(id: string, input: unknown): WeekTask {
    return this.deps.store.putDocument(C.tasks, { ...this.task(id), ...taskSchema.partial().parse(input) });
  }
  removeTask(id: string): { deleted: boolean } {
    this.task(id);
    return { deleted: this.deps.store.deleteDocument(C.tasks, id) };
  }
  private task(id: string): WeekTask {
    const t = this.deps.store.getDocument<WeekTask>(C.tasks, id);
    if (!t) throw new PlanningError('Deze taak bestaat niet meer.', 404);
    return t;
  }

  setState(day: string, taskId: string, state: WeekTaskState): WeekDay {
    date.parse(day);
    const found = this.day(day).tasks.find((t) => t.id === taskId);
    if (!found) throw new PlanningError('Deze taak staat niet op die dag.', 404);
    const r = this.record(day);
    const next = this.nextWorkday(day);
    this.deps.store.transaction(() => {
      this.deps.store.putDocument(C.days, { ...r, states: { ...r.states, [taskId]: state } });
      if (state !== 'moved' && found.state !== 'moved') return;
      const n = this.record(next);
      const { [taskId]: _old, ...extra } = n.extra;
      this.deps.store.putDocument(C.days, { ...n, extra: state === 'moved' ? { ...extra, [taskId]: found.from ?? day } : extra });
    });
    return this.day(day);
  }

  /** Your answer at the end of the day. What is still open was done after all, goes along to the next working day, or is let go. */
  finish(day: string, rest: 'done' | 'moved' | 'skipped'): WeekDay {
    date.parse(day);
    for (const t of this.day(day).tasks) if (t.state === 'open') this.setState(day, t.id, rest);
    this.deps.store.putDocument(C.days, { ...this.record(day), reviewedAt: this.deps.now().toISOString() });
    return this.day(day);
  }

  private nextWorkday(day: string): string {
    for (let i = 1; i < 7; i++) {
      const d = this.day(addDays(day, i), []);
      if (WORKDAYS[d.version].includes(d.weekday)) return d.date;
    }
    return addDays(day, 1);
  }

  setSettings(input: unknown): PlanningSettings {
    const p = settingsSchema.parse(input);
    const { holidayUntil, ...s } = this.settings();
    const until = p.holidayUntil === undefined ? holidayUntil : (p.holidayUntil ?? undefined);
    const { askAt } = this.deps.store.putDocument(C.settings, { ...s, ...(p.askAt ? { askAt: p.askAt } : {}), holidayUntil: until });
    return { askAt, holidayUntil: until };
  }

  start(): void {
    this.timer ??= setInterval(() => this.remind(), 60_000);
    this.timer.unref?.();
  }
  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
  /** One message on the Mac per day; the question itself waits in the dashboard. */
  remind(): void {
    const ask = this.ask();
    const s = this.settings();
    if (!ask || ask.date !== this.today() || s.notified === ask.date) return;
    this.deps.store.putDocument(C.settings, { ...s, notified: ask.date });
    const open = ask.tasks.filter((t) => t.state === 'open').length;
    this.deps.notify?.(open ? `Heb je alles gedaan vandaag? Er ${open === 1 ? 'staat nog 1 taak' : `staan nog ${open} taken`} open.` : 'Alles is afgevinkt. Rond je dag af in je dashboard.', 'Weekplanning');
  }
}
