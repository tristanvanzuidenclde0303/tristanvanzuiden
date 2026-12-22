import type { DataOrigin } from './origin';
import type { ProviderKind } from './status';
import type { ApprovalPolicy, ToolName } from './tools';
import type { RiskLevel } from './approvals';
import type { EntityKind } from './entities';

export const INTENTS = [
  'today',
  'related_ideas',
  'content',
  'content_calendar',
  'video_script',
  'feature_plan',
  'repo_changes',
  'search',
  'create_task',
  'create_project',
  'save_idea',
  'save_decision',
  'code_question',
  'code_impact',
  'priorities',
  'marketing_ideas',
  'short_video_ideas',
  'file_summary',
  'relevant_files',
  'code_review',
  'trading_explain',
  'paper_trading',
  'web_research',
  'costs',
  'channel',
  'short_topic',
  'short_check',
  'inbox',
] as const;
export type IntentKey = (typeof INTENTS)[number];

/** Where the information for a plan comes from (shown before anything runs). */
export type SourceKind = 'memory' | 'files' | 'content' | 'video' | 'code' | 'graphify' | 'github' | 'model' | 'text' | 'web';

export interface PlanSource {
  kind: SourceKind;
  label: string;
  detail?: string;
}

/** The record a command is about, and how it was found. */
export interface CommandContext {
  id: string;
  kind: EntityKind;
  title: string;
  how: 'selected' | 'named' | 'newest';
}

export interface PlanStep {
  id: string;
  label: string;
  tool: ToolName;
  input: unknown;
  policy: ApprovalPolicy;
  risk: RiskLevel;
  external: boolean;
  /** Connections this step needs. */
  requires: ProviderKind[];
  /** What leaves this computer in this step, if anything. */
  sends?: string;
}

export const RUN_STATUSES = ['planned', 'blocked', 'running', 'awaiting_approval', 'completed', 'failed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export type StepStatus = 'pending' | 'running' | 'done' | 'awaiting_approval' | 'failed' | 'skipped';

export interface RunStep extends PlanStep {
  status: StepStatus;
  startedAt?: string;
  finishedAt?: string;
  approvalId?: string;
  logId?: string;
  origin?: DataOrigin;
  error?: string;
}

/** Links the result view can offer. */
export interface ResultLink {
  label: string;
  section: string;
  id?: string;
}

export interface RunResult {
  summary: string;
  origin: DataOrigin;
  /** Small, display-ready output of the last step. */
  data?: unknown;
  links: ResultLink[];
}

/** One command: first a plan, then (after "Uitvoeren") its execution. Stored as the paper trail. */
export interface CommandRun {
  id: string;
  text: string;
  status: RunStatus;
  intent: { key: IntentKey; label: string; explanation: string };
  /** An ordinary question or remark instead of a command: Jarvis can simply answer it. */
  chat?: boolean;
  skill: { name: string; version: string; description: string };
  context?: CommandContext;
  /** What the user gets when it is done. */
  expected: string;
  /** Defaults the plan filled in; shown so nothing is hidden. */
  assumptions: string[];
  /** What the plan reads. Missing on runs saved before sources existed. */
  sources?: PlanSource[];
  /** What the plan is not sure about, or cannot know. */
  uncertainties?: string[];
  approval: { required: boolean; reason: string };
  /** Why it cannot run (missing context or connection). */
  blocked?: string;
  steps: RunStep[];
  result?: RunResult;
  /** Where the command came from. */
  source: 'command_bar' | 'voice';
  /** For spoken commands: how sure the speech recognition was, and whether you edited or checked the text. */
  speech?: SpeechCheck & { unclear: boolean };
  createdAt: string;
  updatedAt: string;
}

/** What the browser knows about a spoken sentence. Audio itself is never sent or stored. */
export interface SpeechCheck {
  /** 0–1 from the speech recognition; missing when the browser gives none. */
  confidence?: number;
  /** You changed the transcript before confirming. */
  edited: boolean;
  /** You ticked "de tekst klopt" for a transcript that was marked unclear. */
  checked?: boolean;
}

/** Below this the recognition was unsure. */
export const SPEECH_MIN_CONFIDENCE = 0.75;

/**
 * Unclear speech: low recognition confidence or only one word, and you neither edited nor checked the text.
 * Unclear speech may never start an action that sends, publishes or needs approval.
 */
export function speechIsUnclear(text: string, s: SpeechCheck): boolean {
  if (s.edited || s.checked) return false;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return words < 2 || (s.confidence !== undefined && s.confidence < SPEECH_MIN_CONFIDENCE);
}

/** Tools that only read. A spoken command made only of these may run without a confirmation click. */
export const READ_ONLY_TOOLS = ['memory.search', 'brain.today', 'brain.related_ideas', 'brain.priorities', 'files.relevant', 'graphify.query', 'graphify.impact', 'graphify.lookup', 'github.read', 'github.recent_changes', 'github.branches', 'costs.report', 'youtube.report', 'shorts.next', 'shorts.check'] as const;

/** A step that sends, publishes or needs approval: never on unclear speech. Reading is not weighty. */
export function isWeightyStep(step: Pick<RunStep, 'tool' | 'external' | 'policy' | 'sends'>): boolean {
  if ((READ_ONLY_TOOLS as readonly string[]).includes(step.tool)) return false;
  return !!step.external || step.policy === 'approval' || !!step.sends;
}

export function isReadOnlyRun(run: Pick<CommandRun, 'steps'>): boolean {
  return run.steps.length > 0 && run.steps.every((s) => (READ_ONLY_TOOLS as readonly string[]).includes(s.tool));
}
