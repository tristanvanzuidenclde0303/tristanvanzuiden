import type { BrainEntity, EntityStatus, Priority } from './entities';

/** How a task comes back. Stored as task.meta.repeatEvery and task.meta.repeatInterval. */
export interface Recurrence {
  every: 'day' | 'week' | 'month';
  /** Every n days/weeks/months (default 1). */
  interval?: number;
}

/** Task fields kept in meta, read in one place. */
export interface TaskMeta {
  dueDate?: string;
  /** The day you plan to work on it (day and week planning). */
  scheduledFor?: string;
  /** Estimate in minutes (default 30 in planning). */
  estimateMinutes?: number;
  recurrence?: Recurrence;
}

export interface PlannedTask {
  task: BrainEntity;
  minutes: number;
  /** Why it is in the plan. */
  reason: string;
  /** Open tasks that must be done first. */
  blockedBy: { id: string; title: string }[];
  /** A future occurrence of a recurring task: not a record yet. */
  projected?: boolean;
}

export interface DayPlan {
  date: string;
  capacityMin: number;
  plannedMin: number;
  items: PlannedTask[];
  /** Would be in the plan but waits on another task. */
  blocked: PlannedTask[];
  /** Did not fit in the capacity. */
  later: PlannedTask[];
}

export interface WeekPlan {
  weekStart: string;
  days: { date: string; items: PlannedTask[]; plannedMin: number }[];
  /** Important open tasks without a date: candidates to schedule. */
  unscheduled: PlannedTask[];
}

/** One change an assistant suggests. Nothing changes until you accept it. */
export interface ProposedChange {
  id: string;
  op: 'create' | 'update' | 'delete';
  status: 'pending' | 'accepted' | 'rejected' | 'failed';
  /** For update and delete. */
  entityId?: string;
  /** For create. */
  kind?: 'task' | 'project' | 'goal' | 'note';
  /** Title of the new item, or of the item being changed. */
  title: string;
  /** For create and update: the fields to set. */
  fields?: {
    title?: string;
    content?: string;
    status?: EntityStatus;
    priority?: Priority;
    dueDate?: string | null;
    scheduledFor?: string | null;
    estimateMinutes?: number;
    projectId?: string;
    blockedBy?: string[];
    recurrence?: Recurrence | null;
  };
  reason: string;
  /** Set once accepted (create) or when it failed. */
  resultId?: string;
  error?: string;
}

export interface WorkProposal {
  id: string;
  /** What you asked, or the check that produced it. */
  request: string;
  /** model: written by the language model; rules: fixed checks on your own data; demo: Demo Mode. */
  origin: 'model' | 'rules' | 'demo';
  model?: string;
  summary: string;
  changes: ProposedChange[];
  createdAt: string;
  updatedAt: string;
}
