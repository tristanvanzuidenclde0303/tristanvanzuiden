import type { RiskLevel } from './approvals';
import type { DataOrigin } from './origin';

export const TOOL_NAMES = [
  'memory.search',
  'memory.save',
  'projects.create',
  'tasks.create',
  'content.draft',
  'content.repurpose',
  'video.prepare',
  'video.render',
  'graphify.query',
  'graphify.impact',
  'graphify.lookup',
  'github.read',
  'github.prepare_change',
  'github.create_pull_request',
  'notifications.prepare',
  'brain.today',
  'brain.related_ideas',
  'planning.feature_plan',
  'github.recent_changes',
  'content.approve',
  'content.schedule',
  'brain.priorities',
  'assistant.write',
  'files.relevant',
  'files.summarize',
  'code.analyze_change',
  'code.explain',
  'github.branches',
  'web.search',
  'market.read',
  'trading.change',
  'youtube.approve_part',
  'youtube.upload',
  'youtube.publish',
  'costs.report',
  'youtube.report',
  'shorts.next',
  'shorts.check',
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

/**
 * auto: runs immediately (internal, reversible, or read-only).
 * approval: queued in the Approval Center; runs only after the user approves.
 */
export type ApprovalPolicy = 'auto' | 'approval';

export interface ToolDescriptor {
  name: ToolName;
  description: string;
  risk: RiskLevel;
  policy: ApprovalPolicy;
  /** True when the tool reaches outside this app (GitHub, video provider…). */
  external: boolean;
  /** Connections the tool needs before it can run. */
  requires: import('./status').ProviderKind[];
  inputSchema: unknown;
}

export type ToolCallStatus = 'ok' | 'error' | 'pending_approval' | 'blocked';

export interface ToolCallLog {
  id: string;
  tool: ToolName;
  status: ToolCallStatus;
  /** Input with secrets redacted. */
  input: unknown;
  durationMs: number;
  origin: DataOrigin;
  approvalId?: string;
  error?: string;
  at: string;
}

export type ToolResult<T = unknown> =
  | { status: 'ok'; data: T; origin: DataOrigin; logId: string }
  | { status: 'pending_approval'; approvalId: string; logId: string }
  | { status: 'error'; error: string; logId: string };
