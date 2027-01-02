import { z } from 'zod';
import { defineTool } from '../defineTool';
import type { ReportsPort, ToolDeps } from '../ports';

/** Answers from figures the app already has. No model, so no tokens and no costs. */
const reports = (deps: ToolDeps): ReportsPort => {
  if (!deps.reports) throw new Error('Dit overzicht is hier niet beschikbaar.');
  return deps.reports;
};
const base = { risk: 'low', policy: 'auto', input: z.object({}) } as const;

export const costsReport = defineTool({
  ...base,
  name: 'costs.report',
  description: 'Wat heb je uitgegeven, wat is er over en waar ging het heen? Uit je eigen kostenlogboek, zonder AI.',
  external: false,
  requires: [],
  summarize: () => 'Kosten op een rij zetten',
  run: async (_input, deps) => ({ data: await reports(deps).costs(), origin: 'memory' }),
});

export const youtubeReport = defineTool({
  ...base,
  name: 'youtube.report',
  description: 'Hoe doen je video’s het? Openbare cijfers van je eigen kanaal op volgorde, zonder AI.',
  external: true,
  requires: ['youtube'],
  summarize: () => 'Cijfers van je kanaal lezen',
  run: async (_input, deps) => {
    const { origin, ...data } = await reports(deps).channel();
    return { data, origin };
  },
});

export const shortsNext = defineTool({
  ...base,
  name: 'shorts.next',
  description: 'Welk uitgezocht verhaal heb je nog niet als Short gemaakt? Uit de eigen lijst, zonder AI.',
  external: false,
  requires: [],
  summarize: () => 'Volgende verhaal kiezen',
  run: async (_input, deps) => ({ data: await reports(deps).nextShort(), origin: 'memory' }),
});

export const shortsCheck = defineTool({
  ...base,
  name: 'shorts.check',
  description: 'Welke Shorts wachten op jou en wat moet je nakijken? Uit de controles van de Short Factory, zonder AI.',
  external: false,
  requires: [],
  summarize: () => 'Shorts nakijken',
  run: async (_input, deps) => ({ data: await reports(deps).checkShorts(), origin: 'memory' }),
});
