/**
 * AI Company OS: agents (digital employees), the job queue Jarvis fills, and model usage.
 * An agent is configuration — a role with the skills and tools it may use — never its own
 * code path: every step still goes through the tool registry and the Approval Center.
 */
import type { DataOrigin } from './origin';
import type { PlanSource, ResultLink, RunResult, RunStep, StepStatus } from './command';
import type { ToolName } from './tools';
import type { ConnectionState } from './status';
import { EUR_PER_USD, STANDARD_LIMITS, STANDARD_LIMITS_EUR, type ProductionMode } from './costs';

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
  'asset-rights',
  'analytics',
  'quality',
  'finance',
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

/** One step of an agent's own plan, as it is shown before and while it runs. */
export interface AgentPlanStep {
  label: string;
  tool: ToolName;
  status: StepStatus;
  /** Goes through the Approval Center before it runs. */
  needsApproval: boolean;
  approvalId?: string;
}

/** An agent with what it is doing now, derived from its jobs (never invented). */
export interface AgentState extends AgentDefinition {
  status: AgentStatus;
  /** You paused this agent: its jobs and automations wait until you resume it. */
  paused: boolean;
  pausedAt?: string;
  /** Model costs booked on this agent (jobs and automations together). */
  cost: { today: UsageTotals; month: UsageTotals };
  /** The plan of its current (or paused) job, step by step. */
  plan: AgentPlanStep[];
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
  /** The cost mode you chose for this job; empty = the general one. */
  mode?: ProductionMode;
  log: JobLogEntry[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
}

export type JobSummary = Pick<Job, 'id' | 'title' | 'agentId' | 'priority' | 'status' | 'progress' | 'scheduledFor' | 'updatedAt' | 'parentId'> & { step?: string };

// ---- the Orchestrator (Jarvis): one command, split over agents ----

export const ORCHESTRATION_PHASES = ['understand', 'split', 'assign', 'monitor', 'merge', 'report'] as const;
export type OrchestrationPhaseId = (typeof ORCHESTRATION_PHASES)[number];

export interface OrchestrationPhase {
  id: OrchestrationPhaseId;
  label: string;
  /** done · active (busy now) · waiting (on you) · pending · failed · skipped */
  state: 'done' | 'active' | 'waiting' | 'pending' | 'failed' | 'skipped';
  detail: string;
}

/** One agent's part of a command: its own plan and how far it is. */
export interface OrchestrationPart {
  jobId: string;
  title: string;
  agentId: AgentId;
  status: JobStatus;
  progress: number;
  plan: AgentPlanStep[];
  summary?: string;
  error?: string;
}

export interface Orchestration {
  jobId: string;
  title: string;
  text: string;
  status: JobStatus;
  progress: number;
  phases: OrchestrationPhase[];
  parts: OrchestrationPart[];
  report?: JobReport;
  /** Steps waiting in the Approval Center. */
  approvalsWaiting: number;
  createdAt: string;
  updatedAt: string;
}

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
  /** Web searches in this call; their fee is in costUsd. */
  webSearches?: number;
}

/** Cost controls, changed in the app (Kosten). Values from .env are only the starting point. */
export interface CostSettings {
  /** USD per day / month; undefined = no limit. */
  dailyBudgetUsd?: number;
  weeklyBudgetUsd?: number;
  monthlyBudgetUsd?: number;
  /** How careful the app is with money; an order can choose its own. */
  mode: ProductionMode;
  /** Most times a failed step or request may be tried again. */
  maxRetries: number;
  /** Most agents working at the same time. */
  maxParallelAgents: number;
  /** Most tool steps one job (all its parts together) may take. */
  maxStepsPerJob: number;
  /** Most model tokens (in + out) one job may use. */
  maxTokensPerJob: number;
  /** Off = complex work also runs on the standard model (cheaper, a bit less thorough). */
  allowDeepModel: boolean;
  /** Most automation runs per day, scheduled and by hand together. */
  maxAutomationRunsPerDay: number;
  /** Most web searches per day (each costs $0.01 plus tokens). 0 = web search off. */
  maxWebSearchesPerDay: number;
  /** Most searches one research may run. */
  maxSearchesPerResearch: number;
  /** Most estimated model cost (USD) one job or automation run may use; undefined = no limit. */
  maxCostPerJobUsd?: number;
  /** An automation that fails this many times in a row is switched off. */
  automationErrorLimit: number;
  /** Global pause: no model calls, no new jobs and no automations until you resume. */
  paused: boolean;
  pausedAt?: string;
}

const usdOf = (eur: number) => eur / EUR_PER_USD;
export const COST_DEFAULTS: Omit<CostSettings, 'paused'> = {
  dailyBudgetUsd: usdOf(STANDARD_LIMITS_EUR.day),
  weeklyBudgetUsd: usdOf(STANDARD_LIMITS_EUR.week),
  monthlyBudgetUsd: usdOf(STANDARD_LIMITS_EUR.month),
  mode: 'budget',
  maxRetries: STANDARD_LIMITS.maxRetries,
  maxParallelAgents: STANDARD_LIMITS.maxParallelAgents,
  maxStepsPerJob: STANDARD_LIMITS.maxStepsPerJob,
  maxTokensPerJob: STANDARD_LIMITS.maxTokensPerJob,
  allowDeepModel: true,
  maxAutomationRunsPerDay: 12,
  maxWebSearchesPerDay: 20,
  maxSearchesPerResearch: 5,
  maxCostPerJobUsd: usdOf(STANDARD_LIMITS_EUR.task),
  automationErrorLimit: 3,
};

/** How much of a budget is used: 0, or the highest threshold passed (50, 80, 100). */
export type BudgetLevel = 0 | 50 | 80 | 100;

export interface UsageOverview {
  today: UsageTotals;
  /** Since Monday. */
  week: UsageTotals;
  month: UsageTotals;
  byAgent: { agentId: AgentId | 'other'; usage: UsageTotals }[];
  /** USD per day / month from .env; undefined when not set. */
  dailyBudgetUsd?: number;
  weeklyBudgetUsd?: number;
  monthlyBudgetUsd?: number;
  eurPerUsd: number;
  /** True when the next model call would be refused. */
  overBudget: boolean;
  dailyLevel: BudgetLevel;
  weeklyLevel: BudgetLevel;
  monthlyLevel: BudgetLevel;
  /** Use per model (Haiku / Sonnet / Opus) this month. */
  byModel: { model: string; usage: UsageTotals }[];
  settings: CostSettings;
  /** Web searches today, against settings.maxWebSearchesPerDay. */
  searchesToday: number;
  /** Prices are list prices per million tokens; costs are estimates, not an invoice. */
  priceNote: string;
}

// ---- company dashboard ----

export interface CompanyWarning {
  level: 'info' | 'warning' | 'error';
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

// ---- Tool Registry ----

/** verbonden · niet verbonden · toestemming nodig · fout · alleen lezen */
export type ToolRegistryStatus = 'connected' | 'not_connected' | 'permission' | 'error' | 'read_only';

export interface ToolRegistryEntry {
  id: string;
  name: string;
  description: string;
  status: ToolRegistryStatus;
  detail: string;
  /** What leaves this computer when it is used. */
  sends: string;
  /** Highest risk among its tools. */
  risk: import('./approvals').RiskLevel;
  needsApproval: boolean;
  external: boolean;
  tools: { name: ToolName; description: string; risk: import('./approvals').RiskLevel; policy: import('./tools').ApprovalPolicy; external: boolean }[];
  /** Agents that use it. */
  agents: AgentId[];
}

// ---- Skill Registry ----

/** trusted = shipped in the repository (came in through a code review); proposal = made in the app. Unknown code is never loaded. */
export type SkillTrust = 'trusted' | 'proposal';

export interface SkillRegistryInfo {
  name: string;
  trust: SkillTrust;
  /** Agents that list this skill. */
  agents: AgentId[];
  requirements: {
    /** Connections the skill's tools need. */
    connections: import('./status').ProviderKind[];
    /** The file that defines it. */
    files: string[];
    /** Always empty: skills are instructions, never code; packages only arrive through a code review. */
    packages: string[];
    /** What it may do, in plain words. */
    permissions: string[];
  };
}

/** One skill of the Shorts workflow: code in this app with its own rules, so you can see what it may and may not do. */
export interface ShortSkill {
  id: string;
  name: string;
  goal: string;
  version: string;
  tools: string[];
  connectors: string[];
  may: string[];
  never: string[];
  cost: string;
  risk: 'low' | 'medium' | 'high';
  output: string;
  /** From the last real Short; "not tested" until there is one. */
  test: { state: 'ok' | 'warn' | 'fail' | 'todo'; detail: string };
}
