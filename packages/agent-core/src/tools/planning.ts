import { z } from 'zod';
import { defineTool } from '../defineTool';
import { entityInput } from './memory';

export const projectsCreate = defineTool({
  name: 'projects.create',
  description: 'Maak een nieuw project aan in je Second Brain.',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: entityInput.extend({ goal: z.string().max(500).optional() }),
  summarize: (input) => `Nieuw project: ${input.title}`,
  async run(input, deps, ctx) {
    const { goal, ...rest } = input;
    const saved = await deps.memory.save({
      ...rest,
      kind: 'project',
      status: rest.status ?? 'active',
      meta: { ...rest.meta, ...(goal ? { goal } : {}) },
      tags: ctx.sourceOrigin === 'demo' ? [...(rest.tags ?? []), 'demo'] : rest.tags,
      source: { origin: ctx.sourceOrigin, detail: 'projects.create' },
    });
    return { data: saved, origin: 'memory' };
  },
});

export const tasksCreate = defineTool({
  name: 'tasks.create',
  description: 'Maak een taak aan, optioneel gekoppeld aan een project.',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: entityInput.extend({
    projectId: z.string().optional(),
    dueDate: z.iso.date().optional(),
  }),
  summarize: (input) => `Nieuwe taak: ${input.title}`,
  async run(input, deps, ctx) {
    const { projectId, dueDate, ...rest } = input;
    const relations = [...(rest.relations ?? [])];
    if (projectId) relations.push({ targetId: projectId, type: 'part_of' });
    const saved = await deps.memory.save({
      ...rest,
      kind: 'task',
      status: rest.status ?? 'open',
      relations,
      meta: { ...rest.meta, ...(dueDate ? { dueDate } : {}) },
      tags: ctx.sourceOrigin === 'demo' ? [...(rest.tags ?? []), 'demo'] : rest.tags,
      source: { origin: ctx.sourceOrigin, detail: 'tasks.create' },
    });
    return { data: saved, origin: 'memory' };
  },
});
