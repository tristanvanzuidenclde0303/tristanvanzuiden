import type { BrainEntity } from './entities';

export interface Briefing {
  date: string;
  focus: BrainEntity[];
  dueSoon: BrainEntity[];
  inboxCount: number;
  stale: BrainEntity[];
  pendingApprovals: number;
  summary: string;
}

export interface NextAction {
  entity: BrainEntity | null;
  reason: string;
}

export interface IdeaCluster {
  tag: string;
  entities: BrainEntity[];
}
