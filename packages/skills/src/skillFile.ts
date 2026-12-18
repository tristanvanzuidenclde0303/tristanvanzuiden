import { z } from 'zod';
import { TOOL_NAMES, type SkillFile, type ToolName } from '@sbos/types';
import { isSemver } from './semver';

export const SKILL_NAME = /^[a-z][a-z0-9-]{2,40}$/;
/** Tools that write outside the app or spend money: a skill that may use them must list them under approval. */
export const APPROVAL_TOOLS: ToolName[] = ['github.create_pull_request', 'video.render', 'content.approve'];

const jsonObject = z.record(z.string(), z.unknown());

export const skillFileSchema = z.object({
  $schema: z.string().optional(),
  name: z.string().regex(SKILL_NAME, 'naam moet kebab-case zijn (3–41 tekens)'),
  version: z.string().refine(isSemver, 'versie moet semver zijn, bijvoorbeeld 1.2.0'),
  description: z.string().min(10, 'beschrijving: minstens 10 tekens').max(500),
  instructions: z.string().max(20_000).default(''),
  allowedTools: z.array(z.enum(TOOL_NAMES)).min(1, 'minstens één tool'),
  risk: z.enum(['low', 'medium', 'high', 'critical']),
  approval: z.object({ requireApprovalFor: z.array(z.enum(TOOL_NAMES)).default([]), notes: z.array(z.string().max(500)).default([]) }),
  inputSchema: jsonObject,
  outputSchema: jsonObject,
  tests: z
    .array(z.object({ name: z.string().min(1), input: z.record(z.string(), z.unknown()), expectOutputKeys: z.array(z.string()).default([]) }))
    .min(1, 'minstens één testgeval'),
  changelog: z.string().max(5000).default(''),
});

export type SkillCheck = { ok: true; file: SkillFile } | { ok: false; problems: string[] };

/** Reads and checks a skill file. Returns every problem in plain Dutch, never throws. */
export function checkSkillFile(raw: unknown): SkillCheck {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch (err) {
      return { ok: false, problems: [`Geen geldige JSON: ${err instanceof Error ? err.message : 'onleesbaar'}`] };
    }
  }
  const parsed = skillFileSchema.safeParse(value);
  if (!parsed.success) return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join('.') || 'bestand'}: ${i.message}`) };
  const file = parsed.data as SkillFile;
  const problems: string[] = [];
  for (const tool of file.approval.requireApprovalFor) if (!file.allowedTools.includes(tool)) problems.push(`approval.requireApprovalFor noemt ${tool}, maar die staat niet in allowedTools`);
  for (const tool of file.allowedTools) if (APPROVAL_TOOLS.includes(tool) && !file.approval.requireApprovalFor.includes(tool)) problems.push(`${tool} schrijft naar buiten of kost geld: zet hem in approval.requireApprovalFor`);
  let input: z.ZodType | undefined;
  try {
    input = z.fromJSONSchema(file.inputSchema as never);
  } catch (err) {
    problems.push(`inputSchema is geen bruikbaar JSON Schema: ${err instanceof Error ? err.message : ''}`);
  }
  try {
    z.fromJSONSchema(file.outputSchema as never);
  } catch (err) {
    problems.push(`outputSchema is geen bruikbaar JSON Schema: ${err instanceof Error ? err.message : ''}`);
  }
  const outputKeys = Object.keys((file.outputSchema.properties as Record<string, unknown> | undefined) ?? {});
  for (const t of file.tests) {
    if (input && !input.safeParse(t.input).success) problems.push(`testgeval "${t.name}" past niet bij inputSchema`);
    for (const key of t.expectOutputKeys) if (!outputKeys.includes(key)) problems.push(`testgeval "${t.name}" verwacht "${key}", maar dat staat niet in outputSchema`);
  }
  return problems.length ? { ok: false, problems } : { ok: true, file };
}

export function serializeSkillFile(file: SkillFile): string {
  const { $schema, ...rest } = file;
  return `${JSON.stringify({ $schema: $schema ?? '../skill.schema.json', ...rest }, null, 2)}\n`;
}
