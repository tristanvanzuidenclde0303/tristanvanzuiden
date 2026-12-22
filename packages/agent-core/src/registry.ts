import { z } from 'zod';
import { AUTOMATION_TOOLS } from '@sbos/types';
import type {
  ApprovalEditableField,
  ApprovalRequest,
  DataOrigin,
  ToolCallLog,
  ToolCallStatus,
  ToolDescriptor,
  ToolName,
  ToolResult,
} from '@sbos/types';
import { toolRequires, type ToolContext, type ToolDefinition } from './defineTool';
import { newId } from './ids';
import type { ApprovalStorePort, LogSinkPort, ToolDeps } from './ports';
import { redact } from './redact';

export interface ExecuteOptions {
  requestedBy?: ApprovalRequest['requestedBy'];
  /** Why the agent/user wants this; shown in the Approval Center. */
  rationale?: string;
  /** Set only by approveAndRun after the user approved. */
  approvalId?: string;
  /** Provenance for anything the tool stores; "demo" for demo-mode input. */
  sourceOrigin?: ToolContext['sourceOrigin'];
}

export class ToolRegistry {
  private readonly tools = new Map<ToolName, ToolDefinition>();

  constructor(
    private readonly deps: ToolDeps,
    private readonly approvals: ApprovalStorePort,
    private readonly logs: LogSinkPort,
    /** The global pause ("Alles pauzeren"): while on, no approved external action starts. */
    private readonly paused: () => boolean = () => false,
  ) {}

  register(tool: ToolDefinition): this {
    if (this.tools.has(tool.name)) throw new Error(`Tool ${tool.name} is already registered.`);
    this.tools.set(tool.name, tool);
    return this;
  }

  get(name: ToolName): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  has(name: string): name is ToolName {
    return this.tools.has(name as ToolName);
  }

  describe(): ToolDescriptor[] {
    return [...this.tools.values()].map((t) => ({
      name: t.name,
      description: t.description,
      risk: t.risk,
      policy: t.policy,
      external: t.external,
      requires: toolRequires(t),
      inputSchema: z.toJSONSchema(t.input),
    }));
  }

  async execute<T = unknown>(name: string, rawInput: unknown, options: ExecuteOptions = {}): Promise<ToolResult<T>> {
    const started = Date.now();
    const tool = this.tools.get(name as ToolName);
    if (!tool) {
      const logId = await this.log(name as ToolName, 'error', rawInput, started, 'user', { error: `Unknown tool ${name}` });
      return { status: 'error', error: `Onbekende tool: ${name}`, logId };
    }

    // Defence in depth: even a tool on the list may never queue an approval for a background job.
    if (options.requestedBy === 'automation' && (!(AUTOMATION_TOOLS as readonly string[]).includes(tool.name) || tool.policy !== 'auto')) {
      const error = `Automations maken alleen concepten: ${tool.name} is niet toegestaan voor een achtergrondtaak.`;
      const logId = await this.log(tool.name, 'blocked', rawInput, started, 'automation', { error });
      return { status: 'error', error, logId };
    }

    const parsed = tool.input.safeParse(rawInput);
    if (!parsed.success) {
      const error = `Ongeldige invoer: ${z.prettifyError(parsed.error)}`;
      const logId = await this.log(tool.name, 'error', rawInput, started, 'user', { error });
      return { status: 'error', error, logId };
    }
    const input = parsed.data;

    if (tool.policy === 'approval') {
      if (!options.approvalId) {
        const approval = await this.approvals.create({
          id: newId('apr'),
          toolName: tool.name,
          summary: tool.summarize(input),
          rationale: options.rationale ?? 'Geen reden opgegeven.',
          input,
          ...(await this.describeFor(tool, input)),
          risk: tool.risk,
          status: 'pending',
          requestedBy: options.requestedBy ?? 'user',
          createdAt: this.deps.now().toISOString(),
        });
        const logId = await this.log(tool.name, 'pending_approval', input, started, 'user', { approvalId: approval.id });
        return { status: 'pending_approval', approvalId: approval.id, logId };
      }
      const approval = await this.approvals.get(options.approvalId);
      const problem = !approval
        ? 'Goedkeuring niet gevonden.'
        : approval.toolName !== tool.name
          ? 'Goedkeuring hoort bij een andere tool.'
          : approval.status !== 'approved'
            ? `Goedkeuring heeft status "${approval.status}".`
            : stableJson(approval.input) !== stableJson(input)
              ? 'Invoer wijkt af van wat is goedgekeurd.'
              : undefined;
      if (problem) {
        const logId = await this.log(tool.name, 'blocked', input, started, 'user', { error: problem, approvalId: options.approvalId });
        return { status: 'error', error: problem, logId };
      }
    }

    try {
      const ctx: ToolContext = {
        sourceOrigin: options.sourceOrigin ?? (options.requestedBy === 'automation' ? 'automation' : 'user'),
      };
      const output = await tool.run(input, this.deps, ctx);
      const logId = await this.log(tool.name, 'ok', input, started, output.origin, { approvalId: options.approvalId });
      if (options.approvalId) {
        await this.approvals.update(options.approvalId, { status: 'executed', result: redact(output.data) });
      }
      return { status: 'ok', data: output.data as T, origin: output.origin, logId };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      const logId = await this.log(tool.name, 'error', input, started, 'user', { error, approvalId: options.approvalId });
      if (options.approvalId) await this.approvals.update(options.approvalId, { status: 'failed', error });
      return { status: 'error', error, logId };
    }
  }

  /** Called from the Approval Center when the user clicks "Goedkeuren". */
  async approveAndRun(approvalId: string, note?: string): Promise<ToolResult> {
    const approval = await this.approvals.get(approvalId);
    if (!approval) throw new ApprovalStateError('Goedkeuring niet gevonden.', 404);
    if (approval.status !== 'pending') throw new ApprovalStateError(`Goedkeuring heeft al status "${approval.status}".`, 409);
    // The kill switch wins over an approval: the request stays pending, so nothing is lost and nothing leaves.
    if (this.paused() && this.tools.get(approval.toolName as ToolName)?.external) {
      throw new ApprovalStateError('Alles staat op pauze: deze actie is niet uitgevoerd en blijft wachten. Klik eerst op Hervatten en keur hem daarna goed.', 423);
    }
    await this.approvals.update(approvalId, {
      status: 'approved',
      decidedAt: this.deps.now().toISOString(),
      decisionNote: note,
    });
    return this.execute(approval.toolName, approval.input, { approvalId });
  }

  /**
   * Change what a pending request will do. The new input is checked against the tool's
   * schema, and the summary, preview and details are rebuilt, so what you approve is
   * exactly what runs. The old input is kept in the history.
   */
  async edit(approvalId: string, changes: Record<string, string>, note?: string): Promise<ApprovalRequest> {
    const approval = await this.approvals.get(approvalId);
    if (!approval) throw new ApprovalStateError('Goedkeuring niet gevonden.', 404);
    if (approval.status !== 'pending') throw new ApprovalStateError('Alleen een verzoek dat nog wacht, kun je bewerken.', 409);
    const tool = this.tools.get(approval.toolName as ToolName);
    if (!tool) throw new ApprovalStateError(`Onbekende tool: ${approval.toolName}`, 400);
    const allowed = new Set((tool.editable ?? []).map((f) => f.key));
    const locked = Object.keys(changes).filter((k) => !allowed.has(k));
    if (locked.length) throw new ApprovalStateError(`Dit kun je hier niet wijzigen: ${locked.join(', ')}.`, 400);
    const parsed = tool.input.safeParse({ ...(approval.input as object), ...changes });
    if (!parsed.success) throw new ApprovalStateError(`Ongeldige invoer: ${z.prettifyError(parsed.error)}`, 400);
    return this.approvals.update(approvalId, {
      input: parsed.data,
      summary: tool.summarize(parsed.data),
      ...(await this.describeFor(tool, parsed.data)),
      history: [...(approval.history ?? []), { at: this.deps.now().toISOString(), kind: 'edited', note, previousInput: approval.input }],
    });
  }

  /**
   * Put a failed request back in the queue. It needs your approval again; the
   * preview and details are rebuilt from the current state (e.g. the stale-file check).
   */
  async retry(approvalId: string): Promise<ApprovalRequest> {
    const approval = await this.approvals.get(approvalId);
    if (!approval) throw new ApprovalStateError('Goedkeuring niet gevonden.', 404);
    if (approval.status !== 'failed') throw new ApprovalStateError('Alleen een mislukt verzoek kun je opnieuw proberen.', 409);
    const tool = this.tools.get(approval.toolName as ToolName);
    if (!tool) throw new ApprovalStateError(`Onbekende tool: ${approval.toolName}`, 400);
    return this.approvals.update(approvalId, {
      status: 'pending',
      ...(await this.describeFor(tool, approval.input)),
      decidedAt: undefined,
      decisionNote: undefined,
      error: undefined,
      result: undefined,
      history: [...(approval.history ?? []), { at: this.deps.now().toISOString(), kind: 'retried', error: approval.error }],
    });
  }

  editableFields(toolName: string): ApprovalEditableField[] {
    return this.tools.get(toolName as ToolName)?.editable ?? [];
  }

  private async describeFor(tool: ToolDefinition, input: unknown): Promise<Pick<ApprovalRequest, 'preview' | 'details'>> {
    const preview = await tool.preview?.(input, this.deps).catch(() => undefined);
    const details = (await tool.details?.(input, this.deps).catch(() => undefined)) ?? {
      action: tool.summarize(input),
      target: tool.name,
      sends: tool.external ? `Gegevens naar ${toolRequires(tool).join(', ') || 'een externe dienst'}.` : 'Niets: dit blijft op deze computer.',
      files: [],
    };
    return { preview, details };
  }

  async reject(approvalId: string, note?: string): Promise<ApprovalRequest> {
    const approval = await this.approvals.get(approvalId);
    if (!approval) throw new ApprovalStateError('Goedkeuring niet gevonden.', 404);
    if (approval.status !== 'pending') throw new ApprovalStateError(`Goedkeuring heeft al status "${approval.status}".`, 409);
    return this.approvals.update(approvalId, {
      status: 'rejected',
      decidedAt: this.deps.now().toISOString(),
      decisionNote: note,
    });
  }

  private async log(
    tool: ToolName,
    status: ToolCallStatus,
    input: unknown,
    started: number,
    origin: DataOrigin,
    extra: { error?: string; approvalId?: string } = {},
  ): Promise<string> {
    const entry: ToolCallLog = {
      id: newId('log'),
      tool,
      status,
      input: redact(input),
      durationMs: Date.now() - started,
      origin,
      at: this.deps.now().toISOString(),
      ...extra,
    };
    await this.logs.append(entry);
    return entry.id;
  }
}

/** Thrown when an approval is missing or no longer pending, or while everything is paused; maps to HTTP 404/409/423. */
export class ApprovalStateError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 423,
  ) {
    super(message);
    this.name = 'ApprovalStateError';
  }
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
}
