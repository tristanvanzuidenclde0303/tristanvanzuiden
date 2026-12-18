import type { BrainEntity, Priority } from '@sbos/types';
import { Chip } from '@sbos/ui';

export const PRIORITY_LABELS: Record<Priority, string> = { none: 'geen', low: 'laag', medium: 'gemiddeld', high: 'hoog' };
export const REPEAT_LABELS = { day: 'dag', week: 'week', month: 'maand' } as const;
const REPEAT_PLURAL = { day: 'dagen', week: 'weken', month: 'maanden' } as const;
export const repeatText = (every: keyof typeof REPEAT_LABELS, n = 1) => (n > 1 ? `elke ${n} ${REPEAT_PLURAL[every]}` : `elke ${REPEAT_LABELS[every]}`);

/** Everything the work module shows, loaded once and shared between the tabs. */
export interface WorkData {
  tasks: BrainEntity[];
  projects: BrainEntity[];
  goals: BrainEntity[];
  notes: BrainEntity[];
  reload: () => void;
}

export const isOpen = (e: BrainEntity) => e.status === 'open' || e.status === 'active' || e.status === 'waiting';
export const partOf = (e: BrainEntity, id: string) => e.relations.some((r) => r.type === 'part_of' && r.targetId === id);
export const projectIdOf = (e: BrainEntity) => e.relations.find((r) => r.type === 'part_of')?.targetId;
/** Tasks this one waits on ("A blokkeert B" is stored on A). */
export const waitsOn = (task: BrainEntity, tasks: BrainEntity[]) => tasks.filter((t) => t.id !== task.id && t.relations.some((r) => r.type === 'blocks' && r.targetId === task.id));
export const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

export function minutes(n: number): string {
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h} u ${m} min` : `${h} u`;
}

const DAY = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const SHORT = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const dayLabel = (iso: string, short = false) => (short ? SHORT : DAY).format(new Date(`${iso}T00:00:00Z`));

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Small facts about a task, as chips. */
export function TaskChips({ task, tasks }: { task: BrainEntity; tasks: BrainEntity[] }) {
  const due = str(task.meta.dueDate);
  const late = due && due < todayIso() && isOpen(task);
  const blockers = waitsOn(task, tasks).filter(isOpen);
  const repeat = str(task.meta.repeatEvery) as keyof typeof REPEAT_LABELS | undefined;
  const every = Number(task.meta.repeatInterval) || 1;
  return (
    <span className="chips">
      {task.priority === 'high' && <Chip tone="rose">hoog</Chip>}
      {task.priority === 'medium' && <Chip tone="amber">gemiddeld</Chip>}
      {due && <Chip tone={late ? 'rose' : 'neutral'}>{late ? 'te laat · ' : 'deadline '}{dayLabel(due, true)}</Chip>}
      {repeat && REPEAT_LABELS[repeat] && <Chip tone="cyan">{repeatText(repeat, every)}</Chip>}
      {blockers.length > 0 && <Chip tone="amber" title={blockers.map((b) => b.title).join(', ')}>wacht op {blockers.length}</Chip>}
      {task.status === 'waiting' && <Chip tone="amber">wacht</Chip>}
    </span>
  );
}
