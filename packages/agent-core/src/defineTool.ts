import type { z } from 'zod';
import type { ApprovalDetails, ApprovalEditableField, ApprovalPolicy, DataOrigin, ProviderKind, RiskLevel, ToolName } from '@sbos/types';
import type { ToolDeps } from './ports';

export interface ToolOutput<T> {
  data: T;
  origin: DataOrigin;
}

/** Per-call context: who/what caused this call, used for provenance. */
export interface ToolContext {
  sourceOrigin: Extract<DataOrigin, 'user' | 'automation' | 'demo'>;
}

export interface ToolDefinition<S extends z.ZodType = z.ZodType, T = unknown> {
  name: ToolName;
  description: string;
  risk: RiskLevel;
  policy: ApprovalPolicy;
  external: boolean;
  /** Connections the tool needs. Defaults from its name (content.* → model, github.* → github, …). */
  requires?: ProviderKind[];
  input: S;
  /** Human-readable summary shown in the Approval Center. */
  summarize(input: z.infer<S>): string;
  /** Optional preview (diff, post text…) shown before approval. */
  preview?(input: z.infer<S>, deps: ToolDeps): Promise<string | undefined>;
  /** Text fields you may change in the Approval Center before approving. Nothing else can be edited. */
  editable?: ApprovalEditableField[];
  /** Action, target, data sent and files, shown on every approval. */
  details?(input: z.infer<S>, deps: ToolDeps): Promise<ApprovalDetails>;
  run(input: z.infer<S>, deps: ToolDeps, ctx: ToolContext): Promise<ToolOutput<T>>;
}

const DEFAULT_REQUIRES: [RegExp, ProviderKind[]][] = [
  [/^content\./, ['model']],
  [/^video\./, ['video']],
  [/^graphify\./, ['graphify']],
  [/^github\./, ['github']],
];

export function toolRequires(tool: Pick<ToolDefinition, 'name' | 'requires'>): ProviderKind[] {
  return tool.requires ?? DEFAULT_REQUIRES.find(([re]) => re.test(tool.name))?.[1] ?? [];
}

export function defineTool<S extends z.ZodType, T>(def: ToolDefinition<S, T>): ToolDefinition<S, T> {
  return def;
}
