import type { AgentId } from '@sbos/types';
import type { BrainStore } from '../store/BrainStore';

const COLLECTION = 'settings';
const ID = 'agent_pause';

interface PauseState {
  id: typeof ID;
  /** Paused agents, with when you paused them. */
  agents: Partial<Record<AgentId, string>>;
  /** Jobs that were paused because their agent was paused; they resume with the agent. */
  jobs: string[];
}

/**
 * Pausing one agent: its jobs stop between steps, its queued jobs wait, and its automations
 * do not run, until you resume it. Kept in the database so a restart does not undo it.
 */
export class AgentPause {
  constructor(private readonly store: BrainStore) {}

  private state(): PauseState {
    return { id: ID, agents: {}, jobs: [], ...this.store.getDocument<PauseState>(COLLECTION, ID) };
  }

  isPaused(agentId: string): boolean {
    return !!this.state().agents[agentId as AgentId];
  }

  pausedAt(agentId: AgentId): string | undefined {
    return this.state().agents[agentId];
  }

  set(agentId: AgentId, paused: boolean, at: string): void {
    const s = this.state();
    if (paused) s.agents[agentId] = s.agents[agentId] ?? at;
    else delete s.agents[agentId];
    this.store.putDocument(COLLECTION, s);
  }

  /** Remember (or take back) the jobs paused along with an agent. */
  rememberJobs(ids: string[]): void {
    const s = this.state();
    s.jobs = [...new Set([...s.jobs, ...ids])];
    this.store.putDocument(COLLECTION, s);
  }

  takeJobs(filter: (id: string) => boolean): string[] {
    const s = this.state();
    const taken = s.jobs.filter(filter);
    s.jobs = s.jobs.filter((id) => !taken.includes(id));
    this.store.putDocument(COLLECTION, s);
    return taken;
  }
}
