import type { RiskLevel } from './approvals';
import type { ToolName } from './tools';

export interface SkillTestCase {
  name: string;
  input: Record<string, unknown>;
  /** Keys the output must contain. */
  expectOutputKeys: string[];
}

export interface SkillApprovalRules {
  /** Tools in allowedTools that always need explicit approval when used by this skill. */
  requireApprovalFor: ToolName[];
  /** Plain-language rules shown to the user. */
  notes: string[];
}

export type SkillStatus = 'active' | 'proposed' | 'disabled';

export interface SkillManifestData {
  name: string;
  description: string;
  version: string;
  allowedTools: ToolName[];
  risk: RiskLevel;
  approval: SkillApprovalRules;
  inputSchema: unknown;
  outputSchema: unknown;
  tests: SkillTestCase[];
  status: SkillStatus;
}

/** Contents of a `<name>/<version>.skill.json` file. */
export interface SkillFile {
  $schema?: string;
  name: string;
  version: string;
  description: string;
  /** Markdown: goal, way of working, rules. */
  instructions: string;
  allowedTools: ToolName[];
  risk: RiskLevel;
  approval: SkillApprovalRules;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  tests: SkillTestCase[];
  changelog: string;
}

/** repo: shipped in skills/ (changed only through a reviewed code change). local: made in the app, kept in its data folder. */
export type SkillSource = 'repo' | 'local';

export interface SkillVersionInfo {
  version: string;
  source: SkillSource;
  changelog: string;
}

export interface SkillSummary extends SkillManifestData {
  instructions: string;
  /** The version the agent uses. */
  activeVersion: string;
  /** Newest first. */
  versions: SkillVersionInfo[];
  source: SkillSource;
}

/** A skill or plugin installed for Claude Code on this Mac. The dashboard only shows it; its agents cannot use it. */
export interface ClaudeSkill {
  name: string;
  description: string;
  kind: 'skill' | 'plugin';
}
