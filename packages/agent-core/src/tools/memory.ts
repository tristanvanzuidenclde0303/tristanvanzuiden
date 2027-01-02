import { z } from 'zod';
import { ENTITY_KINDS, ENTITY_STATUSES, PRIORITIES, RELATION_TYPES } from '@sbos/types';
import { defineTool } from '../defineTool';

export const memorySearch = defineTool({
  name: 'memory.search',
  description: 'Zoek in je eigen Second Brain (niet in Graphify).',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: z.object({
    q: z.string().max(500).optional(),
    kind: z.enum(ENTITY_KINDS).optional(),
    status: z.enum(ENTITY_STATUSES).optional(),
    tag: z.string().max(80).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  }),
  summarize: (input) => `Zoek in memory: ${input.q ?? '(alles)'}`,
  async run(input, deps) {
    return { data: await deps.memory.search(input), origin: 'memory' };
  },
});

export const entityInput = z.object({
  title: z.string().min(1).max(300),
  content: z.string().max(20_000).optional(),
  tags: z.array(z.string().max(80)).max(30).optional(),
  status: z.enum(ENTITY_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  relations: z
    .array(z.object({ targetId: z.string(), type: z.enum(RELATION_TYPES) }))
    .max(50)
    .optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

export const memorySave = defineTool({
  name: 'memory.save',
  description: 'Sla een gedachte, idee, notitie, beslissing of ander item op in je Second Brain.',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: entityInput.extend({ kind: z.enum(ENTITY_KINDS) }),
  summarize: (input) => `Opslaan (${input.kind}): ${input.title}`,
  async run(input, deps, ctx) {
    const tags = ctx.sourceOrigin === 'demo' ? [...(input.tags ?? []), 'demo'] : input.tags;
    const saved = await deps.memory.save({ ...input, tags, source: { origin: ctx.sourceOrigin, detail: 'memory.save' } });
    return { data: saved, origin: 'memory' };
  },
});
