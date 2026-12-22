import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { AGENT_IDS, BRAIN_REGION_IDS, TOOL_NAMES, type AgentDefinition, type AgentId, type IntentKey, type ToolName } from '@sbos/types';

/** The agents that ship with the app (repository folder agents/). */
export const REPO_AGENTS_DIR = fileURLToPath(new URL('../../../agents', import.meta.url));

const agentSchema = z
  .object({
    $schema: z.string().optional(),
    id: z.enum(AGENT_IDS),
    name: z.string().trim().min(1).max(60),
    role: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(1000),
    skills: z.array(z.string().trim().min(1)).max(20),
    tools: z.array(z.enum(TOOL_NAMES)).max(40),
    region: z.enum(BRAIN_REGION_IDS),
    workspace: z.string().trim().min(1).max(40),
    never: z.array(z.string().trim().min(1).max(200)).max(10),
  })
  .strict();

/**
 * Which agent handles a planned command. Every intent the planner knows has an owner;
 * a new intent without one is caught by the tests, and falls back to Jarvis.
 */
export const INTENT_AGENT: Record<IntentKey, AgentId> = {
  today: 'work',
  priorities: 'work',
  create_task: 'work',
  create_project: 'work',
  marketing_ideas: 'marketing',
  content: 'social',
  content_calendar: 'youtube',
  video_script: 'youtube',
  short_video_ideas: 'youtube',
  relevant_files: 'research',
  web_research: 'research',
  file_summary: 'research',
  search: 'memory',
  related_ideas: 'memory',
  save_idea: 'memory',
  save_decision: 'memory',
  inbox: 'memory',
  feature_plan: 'code',
  repo_changes: 'code',
  code_question: 'code',
  code_impact: 'code',
  code_review: 'code',
  costs: 'finance',
  short_check: 'quality',
  channel: 'youtube',
  short_topic: 'youtube',
  trading_explain: 'trading',
  paper_trading: 'trading',
};

export class AgentRegistryError extends Error {}

/**
 * The agents, read from their files and checked: known ids, known tools,
 * no duplicates, all present. An agent can only ever use the tools on its list.
 */
export class AgentRegistry {
  private readonly agents = new Map<AgentId, AgentDefinition>();

  constructor(definitions: AgentDefinition[]) {
    for (const d of definitions) {
      if (this.agents.has(d.id)) throw new AgentRegistryError(`Agent ${d.id} staat er twee keer in.`);
      this.agents.set(d.id, d);
    }
    const missing = AGENT_IDS.filter((id) => !this.agents.has(id));
    if (missing.length) throw new AgentRegistryError(`Deze agents ontbreken: ${missing.join(', ')}.`);
  }

  /** Reads and validates every `<id>.agent.json` in the folder. */
  static fromDir(dir = REPO_AGENTS_DIR): AgentRegistry {
    const defs: AgentDefinition[] = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.agent.json')).sort()) {
      const parsed = agentSchema.safeParse(JSON.parse(readFileSync(join(dir, file), 'utf8')));
      if (!parsed.success) throw new AgentRegistryError(`${file}: ${z.prettifyError(parsed.error)}`);
      if (`${parsed.data.id}.agent.json` !== file) throw new AgentRegistryError(`${file}: id "${parsed.data.id}" past niet bij de bestandsnaam.`);
      const { $schema: _s, ...def } = parsed.data;
      defs.push(def);
    }
    return new AgentRegistry(defs);
  }

  list(): AgentDefinition[] {
    return AGENT_IDS.map((id) => this.agents.get(id)!);
  }

  get(id: AgentId): AgentDefinition {
    const a = this.agents.get(id);
    if (!a) throw new AgentRegistryError(`Onbekende agent: ${id}`);
    return a;
  }

  has(id: string): id is AgentId {
    return this.agents.has(id as AgentId);
  }

  forIntent(intent: string): AgentId {
    return INTENT_AGENT[intent as IntentKey] ?? 'jarvis';
  }

  mayUse(id: AgentId, tool: ToolName): boolean {
    return this.get(id).tools.includes(tool);
  }

  /** The first agent (in company order) that may use this tool; used to split a plan. */
  ownerOf(tool: ToolName, prefer?: AgentId): AgentId | undefined {
    if (prefer && this.mayUse(prefer, tool)) return prefer;
    return this.list().find((a) => a.id !== 'jarvis' && a.id !== 'automation' && a.tools.includes(tool))?.id;
  }
}
