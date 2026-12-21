/**
 * AI Company OS: agents (digital employees), the job queue Jarvis fills, and model usage.
 * An agent is configuration — a role with the skills and tools it may use — never its own
 * code path: every step still goes through the tool registry and the Approval Center.
 */
import type { DataOrigin } from './origin';
import type { PlanSource, ResultLink, RunResult, RunStep } from './command';
import type { ToolName } from './tools';
import type { ConnectionState } from './status';

export const AGENT_IDS = [
  'jarvis',
  'work',
  'marketing',
  'youtube',
  'video',
  'social',
  'research',
  'memory',
  'code',
  'trading',
  'automation',
  'approval',
] as const;
export type AgentId = (typeof AGENT_IDS)[number];

/** Areas of the brain on the home page; each shows one or more agents. */
export const BRAIN_REGION_IDS = ['trading', 'video', 'work', 'marketing', 'top', 'core', 'back', 'bottom'] as const;
export type BrainRegionId = (typeof BRAIN_REGION_IDS)[number];

/** Contents of `agents/<id>.agent.json` (shipped with the app, changed only through a code review). */
export interface AgentDefinition {
  id: AgentId;
  name: string;
  /** One line: what this agent is for. */
  role: string;
  description: string;
  /** Skills this agent may use (names in the skill library). */
  skills: string[];
  /** Tools this agent may call. A step with any other tool is refused. */
  tools: ToolName[];
  /** Where it lives on the brain. */
  region: BrainRegionId;
  /** Dashboard section that is this agent's workspace. */
  workspace: string;
  /** What this agent never does, in plain words (shown on its card). */
  never: string[];
}

export type AgentStatus = 'idle' | 'working' | 'waiting' | 'paused' | 'error';

/** One tool as an agent sees it: usable, or why not. */
export interface AgentTool {
  name: ToolName;
  /** connected / not_configured / error / demo from the provider check; "local" when it needs no connection. */
  state: ConnectionState | 'local';
  needsApproval: boolean;
  external: boolean;
}

/** An agent with what it is doing now, derived from its jobs (never invented). */
export interface AgentState extends AgentDefinition {
  status: AgentStatus;
  tools_: AgentTool[];
  /** Skills that exist and are switched on; others are listed in missingSkills. */
  activeSkills: string[];
  missingSkills: string[];
  activeJob?: JobSummary;
  queued: number;
  progress?: number;
  sources: PlanSource[];
  lastResult?: { jobId: string; title: string; summary: string; at: string; origin: DataOrigin };
  lastError?: { jobId: string; title: string; error: string; at: string };
  log: JobLogEntry[];
}

// ---- jobs (opdrachten) ----

export const JOB_PRIORITIES = ['critical', 'high', 'normal', 'low'] as const;
export type JobPriority = (typeof JOB_PRIORITIES)[number];

export const JOB_STATUSES = ['draft', 'queued', 'scheduled', 'running', 'paused', 'awaiting_approval', 'completed', 'failed', 'cancelled', 'blocked'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** Statuses after which a job never runs again. */
export const JOB_DONE: readonly JobStatus[] = ['completed', 'failed', 'cancelled'];

export interface JobLogEntry {
  at: string;
  /** Who did it: "jij", "jarvis", an agent id, or "systeem". */
  by: string;
  text: string;
  level?: 'info' | 'warning' | 'error';
}

export interface UsageTotals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /** Estimate from the price table; undefined when the model has no known price. */
  costUsd?: number;
}

export interface JobReport {
  summary: string;
  done: string[];
  sources: PlanSource[];
  uncertainties: string[];
  usage: UsageTotals;
  at: string;
}

export interface Job {
  id: string;
  title: string;
  /** The words the job came from (your command, or Jarvis's split). */
  text: string;
  source: 'user' | 'voice' | 'jarvis' | 'automation';
  agentId: AgentId;
  priority: JobPriority;
  status: JobStatus;
  parentId?: string;
  childIds: string[];
  /** Runs only after this job completed (the order of a split plan). */
  dependsOn?: string;
  /** Run after this time; until then the job is "scheduled". */
  scheduledFor?: string;
  deadline?: string;
  /** The Jarvis plan this job was made from. */
  commandRunId?: string;
  intent?: { key: string; label: string; explanation: string };
  skill?: { name: string; version: string };
  expected?: string;
  assumptions: string[];
  uncertainties: string[];
  steps: RunStep[];
  /** 0–100, from finished steps (or finished children for a parent job). */
  progress: number;
  sources: PlanSource[];
  result?: RunResult;
  report?: JobReport;
  error?: string;
  /** Why it cannot run (missing connection, skill switched off…). */
  blocked?: string;
  usage: UsageTotals;
  log: JobLogEntry[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
}

export type JobSummary = Pick<Job, 'id' | 'title' | 'agentId' | 'priority' | 'status' | 'progress' | 'scheduledFor' | 'updatedAt' | 'parentId'> & { step?: string };

// ---- usage and cost ----

export interface UsageRecord {
  id: string;
  at: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd?: number;
  agentId?: AgentId;
  jobId?: string;
  /** What asked for it: a job, a command, a studio. */
  purpose: string;
}

export interface UsageOverview {
  today: UsageTotals;
  month: UsageTotals;
  byAgent: { agentId: AgentId | 'other'; usage: UsageTotals }[];
  /** USD per day / month from .env; undefined when not set. */
  dailyBudgetUsd?: number;
  monthlyBudgetUsd?: number;
  /** True when the next model call would be refused. */
  overBudget: boolean;
  /** Prices are list prices per million tokens; costs are estimates, not an invoice. */
  priceNote: string;
}

// ---- company dashboard ----

export interface CompanyWarning {
  level: 'warning' | 'error';
  text: string;
  link?: ResultLink;
}

export interface GoalProgress {
  id: string;
  title: string;
  /** Linked tasks done / total; undefined when the goal has no linked tasks (no made-up numbers). */
  done?: number;
  total?: number;
  dueDate?: string;
}

export interface CompanyOverview {
  agents: AgentState[];
  running: JobSummary[];
  queued: JobSummary[];
  scheduled: JobSummary[];
  awaiting: JobSummary[];
  recent: (JobSummary & { summary?: string; origin?: DataOrigin })[];
  approvalsPending: number;
  usage: UsageOverview;
  warnings: CompanyWarning[];
  goals: GoalProgress[];
  /** True while the queue runner may start jobs. */
  runnerOn: boolean;
}
