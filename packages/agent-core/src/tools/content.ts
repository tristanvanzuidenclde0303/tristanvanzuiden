import { z } from 'zod';
import { CHANNEL_LABELS, CONTENT_FORMATS, CONTENT_FORMAT_LABELS, PLATFORMS, isRealDate, type ContentSource } from '@sbos/types';
import { defineTool } from '../defineTool';
import type { ToolDeps } from '../ports';
import { createDraft, repurposeDraft } from '../services/content';

const brief = z.object({
  idea: z.string().min(1).max(5000),
  goal: z.string().min(1).max(500),
  audience: z.string().min(1).max(500),
  style: z.string().min(1).max(300),
  format: z.enum(CONTENT_FORMATS),
  /** How many variants in one concept. */
  count: z.number().int().min(1).max(10).optional(),
  platform: z.enum(PLATFORMS).optional(),
  /** Second Brain items the content is based on. */
  sourceIds: z.array(z.string()).max(10).optional(),
  /** The draft (or calendar) this one comes from. */
  derivedFrom: z.string().optional(),
});

async function resolveSources(ids: string[] | undefined, deps: ToolDeps): Promise<ContentSource[]> {
  const found = await Promise.all((ids ?? []).map((id) => deps.insights.get(id)));
  return found.filter((e) => e !== undefined).map((e) => ({ id: e.id, kind: e.kind, title: e.title }));
}

export const contentDraft = defineTool({
  name: 'content.draft',
  description: 'Schrijf een conceptpost/script/nieuwsbrief. Publiceert nooit; alleen concept.',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: brief,
  summarize: (input) => `Concept ${input.format}: ${input.idea.slice(0, 80)}`,
  async run({ sourceIds, derivedFrom, ...b }, deps) {
    const sources = await resolveSources(sourceIds, deps);
    const brand = await deps.brand?.();
    const draft = await deps.content.save(await createDraft(b, deps.model, deps.now(), { derivedFrom, sources, brand }));
    return { data: draft, origin: deps.model.demo ? 'demo' : 'model' };
  },
});

export const contentRepurpose = defineTool({
  name: 'content.repurpose',
  description: 'Hergebruik één concept in andere formats of als variaties per platform (elk als nieuw concept).',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: z
    .object({
      draftId: z.string(),
      formats: z.array(z.enum(CONTENT_FORMATS)).max(10).optional(),
      targets: z.array(z.object({ format: z.enum(CONTENT_FORMATS), platform: z.enum(PLATFORMS).optional() })).max(10).optional(),
    })
    .refine((i) => (i.formats?.length ?? 0) + (i.targets?.length ?? 0) > 0, 'Kies minstens één format of platform.'),
  summarize: (input) => `Hergebruik ${input.draftId} naar ${[...(input.formats ?? []), ...(input.targets ?? []).map((t) => (t.platform ? `${t.format}@${t.platform}` : t.format))].join(', ')}`,
  async run(input, deps) {
    const source = await deps.content.get(input.draftId);
    if (!source) throw new Error(`Concept ${input.draftId} bestaat niet.`);
    const drafts = await repurposeDraft(source, [...(input.formats ?? []), ...(input.targets ?? [])], deps.model, deps.now(), await deps.brand?.());
    const saved = await Promise.all(drafts.map((d) => deps.content.save(d)));
    return { data: saved, origin: deps.model.demo ? 'demo' : 'model' };
  },
});

/**
 * Marks one version as approved. Runs only after you approve it in the Approval Center.
 * It publishes nothing: publishing stays something you do yourself, outside this app.
 */
export const contentApprove = defineTool({
  name: 'content.approve',
  description: 'Keur een versie van een concept goed. Publiceert niets.',
  risk: 'low',
  policy: 'approval',
  external: false,
  requires: [],
  input: z.object({ draftId: z.string(), versionId: z.string(), label: z.string().max(200).optional() }),
  summarize: (input) => `Contentversie goedkeuren: ${input.label ?? input.draftId}`,
  editable: [{ key: 'label', label: 'Naam in het Approval Center' }],
  async preview(input, deps) {
    const draft = await deps.content.get(input.draftId);
    const i = draft?.versions.findIndex((v) => v.id === input.versionId) ?? -1;
    if (!draft || i < 0) return undefined;
    return `${CONTENT_FORMAT_LABELS[draft.brief.format]}, versie ${i + 1}\nDoel: ${draft.brief.goal}\nDoelgroep: ${draft.brief.audience}\nToon: ${draft.brief.style}\n\n${draft.versions[i].text}`;
  },
  async details(input, deps) {
    const draft = await deps.content.get(input.draftId);
    const i = draft?.versions.findIndex((v) => v.id === input.versionId) ?? -1;
    return {
      action: 'Deze versie als goedgekeurd markeren. Er wordt niets gepubliceerd.',
      target: draft ? `${CONTENT_FORMAT_LABELS[draft.brief.format]} "${input.label ?? draft.brief.idea.slice(0, 60)}", versie ${i + 1}` : `Concept ${input.draftId}`,
      sends: 'Niets: dit blijft op deze computer.',
      files: [],
    };
  },
  async run(input, deps) {
    const draft = await deps.content.get(input.draftId);
    if (!draft) throw new Error('Concept bestaat niet meer.');
    if (!draft.versions.some((v) => v.id === input.versionId)) throw new Error('Deze versie bestaat niet meer.');
    const saved = await deps.content.save({ ...draft, status: 'approved', approvedVersionId: input.versionId, updatedAt: deps.now().toISOString() });
    return { data: saved, origin: 'user' };
  },
});

/**
 * Puts the approved version in your own content calendar. Runs only after you approve it in the Approval Center.
 * Nothing is posted: on the day you publish it yourself, on the platform.
 */
export const contentSchedule = defineTool({
  name: 'content.schedule',
  description: 'Zet een goedgekeurde versie in je eigen contentkalender. Plaatst niets op een platform.',
  risk: 'low',
  policy: 'approval',
  external: false,
  requires: [],
  input: z.object({ draftId: z.string(), versionId: z.string(), date: z.string().refine(isRealDate, 'Kies een datum die bestaat.'), platform: z.enum(PLATFORMS) }),
  summarize: (input) => `Inplannen op ${input.date} voor ${CHANNEL_LABELS[input.platform]}`,
  async preview(input, deps) {
    const draft = await deps.content.get(input.draftId);
    const v = draft?.versions.find((x) => x.id === input.versionId);
    if (!draft || !v) return undefined;
    return `${CONTENT_FORMAT_LABELS[draft.brief.format]} voor ${CHANNEL_LABELS[input.platform]}, gepland op ${input.date}\n\n${v.text}`;
  },
  async details(input, deps) {
    const draft = await deps.content.get(input.draftId);
    return {
      action: `In je eigen contentkalender zetten op ${input.date} voor ${CHANNEL_LABELS[input.platform]}. Er wordt niets geplaatst: op die dag publiceer je het zelf.`,
      target: draft ? `${CONTENT_FORMAT_LABELS[draft.brief.format]} "${draft.brief.idea.split('\n')[0].slice(0, 60)}"` : `Concept ${input.draftId}`,
      sends: 'Niets: dit blijft op deze computer.',
      files: [],
    };
  },
  async run(input, deps) {
    const draft = await deps.content.get(input.draftId);
    if (!draft) throw new Error('Concept bestaat niet meer.');
    if (draft.status !== 'approved' || draft.approvedVersionId !== input.versionId) throw new Error('Alleen de goedgekeurde versie kan worden ingepland. Er is intussen iets veranderd.');
    const saved = await deps.content.save({
      ...draft,
      schedule: { date: input.date, platform: input.platform, versionId: input.versionId, status: 'scheduled', approvalId: draft.schedule?.approvalId },
      updatedAt: deps.now().toISOString(),
    });
    return { data: saved, origin: 'user' };
  },
});
