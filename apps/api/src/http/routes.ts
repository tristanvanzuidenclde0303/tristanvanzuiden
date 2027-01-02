import { z } from 'zod';
import {
  isRealDate,
  type Platform,
  LIBRARY_CATEGORIES,
  CHANNEL_LABELS,
  PLATFORMS,
  channelOf,
  CONTENT_FORMATS,
  CONTENT_FORMAT_LABELS,
  ENTITY_KINDS,
  ENTITY_STATUSES,
  PRIORITIES,
  RELATION_TYPES,
  isReadOnlyRun,
  isWeightyStep,
  removalsIn,
  VIDEO_ASPECTS,
  RESEARCH_PURPOSES,
  ASSET_KINDS,
  ASSET_RIGHTS,
  ASSET_SOURCES,
  ASSET_STATUSES,
  TEXT_POSITIONS,
  type ApprovalRequest,
  type ChangeSet,
  type ContentDraft,
  type VoiceTurn,
  AGENT_IDS,
  JOB_PRIORITIES,
  JOB_STATUSES,
  PLAN_STAGES,
  RELEASE_PARTS,
  YT_PERIODS,
  SF_CONFIRM,
  SF_LANGUAGES,
  PRODUCTION_MODES,
  SF_MAX_PICTURES,
  type SfRun,
  SF_LOOKS, SF_PARTS,
  type SfConfirm,
} from '@sbos/types';
import { ContentStateError, newId, reviseDraft } from '@sbos/agent-core';
import type { App } from '../app';
import { COLLECTIONS } from '../store/documentAdapters';
import { clusterIdeas, dailyBriefing, findDecisions, findStale, nextBestAction } from '../services/insights';
import { FileResponse, HttpError, RawResponse, Router } from './router';
import { UploadTooLargeError, sha256, streamToTemp } from '../store/BlobStore';
import { VideoError } from '../services/video';
import { AssetError } from '../services/assets';
import { readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildGraph } from '../services/graph';
import { buildToolRegistry } from '../services/toolCatalog';
import { buildSkillRegistry } from '../services/skillRegistry';
import { withUsage } from '../services/usage';
import { approvalCheck } from '../services/approvalCheck';
import { costGate } from './costGate';
import { chat, dashboardFacts } from '../services/jarvis';
import { shortSkills } from '../services/shortSkills';
import { claudeSkills } from '../services/claudeSkills';
import { SHORT_FACTORY } from '../services/shortFactory';
import { screenAskSchema, screenStartSchema } from '../services/screenCopilot';
import { connectorIdSchema, connectorSettingsSchema } from '../services/connectors';
import { ownScriptSchema, styleBibleSchema } from '../services/shortFactory';
import { morningReport } from '../services/nightShift';
import { localDay } from '../services/automations';

const entityBody = z.object({
  kind: z.enum(ENTITY_KINDS),
  title: z.string().min(1).max(300),
  content: z.string().max(20_000).optional(),
  tags: z.array(z.string().max(80)).max(30).optional(),
  status: z.enum(ENTITY_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  relations: z.array(z.object({ targetId: z.string(), type: z.enum(RELATION_TYPES) })).max(50).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});
const entityPatch = entityBody.omit({ kind: true }).partial();

const fileName = z
  .string()
  .trim()
  .min(1, 'Geef een bestandsnaam mee (?name=).')
  .max(200)
  .refine((n) => !/[\\/\u0000-\u001f]/.test(n) && n !== '.' && n !== '..', 'Ongeldige bestandsnaam.');

/** Types the browser may be told; everything else is served as application/octet-stream. */
const SAFE_TYPES = new Set(['text/plain', 'text/markdown', 'text/csv', 'application/pdf', 'application/json', 'image/png', 'image/jpeg', 'image/gif', 'image/webp']);

/** Files the Asset Library accepts. SVG and ZIP are kept but only ever downloaded, never shown in the browser. */
const ASSET_UPLOAD_TYPES = new Set([
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml',
  'video/mp4', 'video/quicktime', 'video/webm',
  'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a', 'audio/ogg',
  'application/pdf', 'text/plain', 'text/markdown', 'application/zip',
]);
const ASSET_INLINE = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a', 'audio/ogg']);

const VIDEO_UPLOAD_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v']);
/** Media the browser may play from the API (never HTML or SVG). */
const INLINE_MEDIA = new Set(['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'image/jpeg', 'image/png']);

function fileMime(type: string | null): string {
  const t = (type ?? '').toLowerCase().split(';')[0].trim();
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(t) ? t : 'application/octet-stream';
}

function asciiName(name: string): string {
  return name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
}

function toolResponse(result: Awaited<ReturnType<App['registry']['execute']>>) {
  if (result.status === 'error') throw new HttpError(400, result.error);
  return result;
}

export function buildRouter(app: App): Router {
  const r = new Router();
  const { store, registry } = app;

  // ---- system ----
  r.get('/api/health', () => ({ ok: true, mode: app.mode, demoMode: app.demoMode, time: app.now().toISOString() }));
  r.get('/api/status', async ({ query }) => ({ mode: app.mode, providers: await app.status.get(query.get('refresh') === '1') }));

  // ---- graphify (code only) ----
  r.get('/api/graphify/overview', () => app.graphify.overview());
  r.post('/api/graphify/refresh', async () => {
    await app.graphify.refresh();
    void app.status.get(true).catch(() => undefined);
    return app.graphify.overview();
  });

  // ---- second brain ----
  r.get('/api/entities', ({ query }) =>
    store.find({
      q: query.get('q') ?? undefined,
      kind: (query.get('kind') as never) ?? undefined,
      status: (query.get('status') as never) ?? undefined,
      tag: query.get('tag') ?? undefined,
      limit: query.has('limit') ? Number(query.get('limit')) : undefined,
    }),
  );
  r.post('/api/entities', ({ body }) => {
    const input = entityBody.parse(body);
    // In Demo Mode everything you add is demo data too, and labelled as such.
    const demo = app.mode === 'demo';
    return store.create({
      ...input,
      tags: demo ? [...(input.tags ?? []), 'demo'] : input.tags,
      source: { origin: demo ? 'demo' : 'user', detail: 'dashboard' },
    });
  });
  r.get('/api/entities/:id/history', ({ params }) => store.history(params.id));
  r.get('/api/entities/:id', ({ params }) => {
    const entity = store.get(params.id);
    if (!entity) throw new HttpError(404, 'Item bestaat niet.');
    return { entity, related: store.related(params.id), incoming: store.relationsOf(params.id).incoming };
  });
  r.patch('/api/entities/:id', ({ params, body }) => store.update(params.id, entityPatch.parse(body)));
  r.delete('/api/entities/:id', ({ params }) => {
    if (!store.delete(params.id)) throw new HttpError(404, 'Item bestaat niet.');
  });

  // ---- source files: bytes on disk (content-addressed), metadata in the database ----
  r.get('/api/entities/:id/files', ({ params }) => {
    if (!store.get(params.id)) throw new HttpError(404, 'Item bestaat niet.');
    return store.files(params.id);
  });
  r.post(
    '/api/entities/:id/files',
    ({ params, query, raw }) => {
      const name = fileName.parse(query.get('name') ?? '');
      const mime = fileMime(query.get('type'));
      if (!raw || raw.length === 0) throw new HttpError(400, 'Leeg bestand.');
      if (!store.get(params.id)) throw new HttpError(404, 'Item bestaat niet.');
      const hash = app.blobs.put(raw);
      try {
        return store.addFile({ entityId: params.id, name, mime, size: raw.length, sha256: hash }, app.mode === 'demo' ? 'demo' : 'user');
      } catch (err) {
        if (!store.db.prepare('SELECT 1 FROM files WHERE sha256 = ?').get(hash)) app.blobs.delete(hash);
        throw err;
      }
    },
    { rawBody: { maxBytes: app.maxUploadBytes } },
  );
  r.get('/api/files/:id', ({ params }) => {
    const file = store.getFile(params.id);
    if (!file) throw new HttpError(404, 'Bestand bestaat niet.');
    const data = app.blobs.get(file.sha256);
    if (!data || sha256(data) !== file.sha256) throw new HttpError(410, 'De inhoud van dit bestand ontbreekt of is beschadigd.');
    return new RawResponse(data, {
      // Always a download, never rendered by the browser on the API origin.
      'content-type': SAFE_TYPES.has(file.mime) ? file.mime : 'application/octet-stream',
      'content-disposition': `attachment; filename="${asciiName(file.name)}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    });
  });
  r.delete('/api/files/:id', ({ params }) => {
    const { deleted, orphanedBlob } = store.deleteFile(params.id);
    if (!deleted) throw new HttpError(404, 'Bestand bestaat niet.');
    if (orphanedBlob) app.blobs.delete(orphanedBlob);
    app.library.forgetFile(params.id);
  });

  // ---- library: files in categories, read locally, searched, summarised, asked with sources ----
  const category = z.enum(LIBRARY_CATEGORIES);
  r.post(
    '/api/library/upload',
    ({ query, raw }) => {
      const name = fileName.parse(query.get('name') ?? '');
      if (!raw || raw.length === 0) throw new HttpError(400, 'Leeg bestand.');
      const tags = (query.get('tags') ?? '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 30);
      return app.library.upload({ name, mime: fileMime(query.get('type')), data: raw, category: query.has('category') ? category.parse(query.get('category')) : undefined, tags });
    },
    { rawBody: { maxBytes: app.maxUploadBytes } },
  );
  r.get('/api/library', ({ query }) =>
    app.library.list({ q: query.get('q') ?? undefined, category: query.has('category') ? category.parse(query.get('category')) : undefined, tag: query.get('tag') ?? undefined, type: query.get('type') ?? undefined }),
  );
  r.get('/api/library/memories', () => app.library.memories());
  const ask = z.object({ question: z.string().trim().min(3).max(1000), category: category.optional() });
  r.post('/api/library/retrieve', ({ body }) => {
    const { question, category: c } = ask.parse(body);
    return app.library.retrieve(question, c);
  });
  r.post('/api/library/ask', ({ body }) => {
    const { question, category: c } = ask.parse(body);
    return app.library.ask(question, c);
  });
  r.post('/api/library/remember', ({ body }) => {
    const { text, sourceIds } = z.object({ text: z.string().trim().min(1).max(5000), sourceIds: z.array(z.string().max(100)).max(20).optional() }).parse(body);
    return app.library.remember(text, sourceIds);
  });
  r.get('/api/library/:id', ({ params }) => app.library.get(params.id));
  r.patch('/api/library/:id', ({ params, body }) =>
    app.library.update(params.id, z.object({ title: z.string().trim().min(1).max(300).optional(), category: category.optional(), tags: z.array(z.string().max(80)).max(30).optional() }).parse(body)),
  );
  r.post('/api/library/:id/summarize', ({ params }) => app.library.summarize(params.id));
  r.post('/api/library/:id/delete', ({ params, body }) => {
    app.library.remove(params.id, z.object({ confirm: z.literal(true) }).safeParse(body).success);
    return { deleted: true };
  });

  r.get('/api/brain/briefing', async () => {
    const pending = (await app.docs.approvals.list()).filter((a) => a.status === 'pending').length;
    return dailyBriefing(store.all(), app.now(), pending);
  });
  r.get('/api/brain/next-action', () => nextBestAction(store.all(), app.now()));

  // ---- work: day and week planning, recurring tasks, dependencies, proposals you confirm ----
  r.get('/api/planning', ({ query }) => app.planning.view(query.get('start') ?? undefined));
  r.post('/api/planning/tasks', ({ body }) => app.planning.addTask(body));
  r.patch('/api/planning/tasks/:id', ({ params, body }) => app.planning.updateTask(params.id, body));
  r.delete('/api/planning/tasks/:id', ({ params }) => app.planning.removeTask(params.id));
  r.post('/api/planning/days/:date/tasks/:id', ({ params, body }) => app.planning.setState(params.date, params.id, z.object({ state: z.enum(['open', 'done', 'moved', 'skipped']) }).parse(body).state));
  r.post('/api/planning/days/:date/finish', ({ params, body }) => app.planning.finish(params.date, z.object({ rest: z.enum(['done', 'moved', 'skipped']) }).parse(body).rest));
  r.patch('/api/planning/settings', ({ body }) => app.planning.setSettings(body));

  r.get('/api/work/day', ({ query }) => app.work.day(query.get('date') ?? undefined, query.has('capacity') ? z.coerce.number().int().min(30).max(1440).parse(query.get('capacity')) : undefined));
  r.get('/api/work/week', ({ query }) => app.work.week(query.get('start') ?? undefined));
  r.post('/api/work/tasks/:id/complete', ({ params }) => app.work.complete(params.id));
  r.post('/api/work/tasks/:id/dependencies', ({ params, body }) => {
    const { blockerId, remove } = z.object({ blockerId: z.string().min(1).max(100), remove: z.boolean().optional() }).parse(body);
    return app.work.setDependency(params.id, blockerId, remove);
  });
  r.get('/api/work/proposals', () => app.work.list());
  r.get('/api/work/proposals/context', ({ query }) => {
    const items = app.work.context(query.get('projectId') ?? undefined);
    return { count: items.length, sends: 'Titels, soort, status, prioriteit, deadlines, planning en projectkoppeling van je open werk. Geen notities of bestanden.' };
  });
  r.post('/api/work/proposals', async ({ body }) => {
    const input = z
      .discriminatedUnion('source', [z.object({ source: z.literal('rules') }), z.object({ source: z.literal('model'), request: z.string().trim().min(3).max(1000), projectId: z.string().max(100).optional() })])
      .parse(body);
    return input.source === 'rules' ? app.work.fromRules() : app.work.fromModel(input.request, input.projectId);
  });
  r.post('/api/work/proposals/:id/changes/:changeId/accept', ({ params }) => app.work.accept(params.id, params.changeId));
  r.post('/api/work/proposals/:id/changes/:changeId/reject', ({ params }) => app.work.reject(params.id, params.changeId));
  r.delete('/api/work/proposals/:id', ({ params }) => app.work.dismiss(params.id));
  r.get('/api/brain/stale', () => findStale(store.all(), app.now()));
  r.get('/api/brain/clusters', () => clusterIdeas(store.all()));
  r.get('/api/brain/decisions', ({ query }) => findDecisions(store.all(), query.get('q') ?? undefined));
  r.get('/api/brain/graph', () => buildGraph(store.all()));

  // ---- command / agent ----
  // Plan first (nothing happens), then run. Every command is kept as a paper trail.
  r.post('/api/command/plan', async ({ body }) => {
    const { text, contextId } = z.object({ text: z.string().trim().min(1).max(5000), contextId: z.string().max(100).optional() }).parse(body);
    return app.commands.plan(text, { contextId });
  });
  r.post('/api/command/runs/:id/start', ({ params }) => app.commands.start(params.id, app.mode === 'demo' ? 'demo' : 'user'));
  r.get('/api/command/runs', ({ query }) => app.commands.list(Math.min(Number(query.get('limit') ?? 20), 100)));
  r.get('/api/command/runs/:id', async ({ params }) => {
    const run = await app.commands.refresh(params.id);
    if (!run) throw new HttpError(404, 'Deze opdracht bestaat niet.');
    return run;
  });
  /**
   * Push-to-talk. A command that only reads runs straight away. Anything that writes is only
   * planned: a misheard sentence must never create, save or change something unseen.
   * The user confirms with POST /api/command/runs/:id/execute.
   */
  r.post('/api/command', async ({ body }) => {
    const { text, demo, contextId, speech, chat: mayChat } = z
      .object({
        text: z.string().trim().min(1).max(5000),
        demo: z.boolean().default(false),
        contextId: z.string().max(100).optional(),
        /** An ordinary question comes back marked "chat", so Jarvis can answer it instead of it going to your inbox. */
        chat: z.boolean().default(false),
        // What the browser knew about the spoken sentence. Without it the text counts as checked by you.
        speech: z.object({ confidence: z.number().min(0).max(1).optional(), edited: z.boolean(), checked: z.boolean().optional() }).optional(),
      })
      .parse(body);
    if (demo && app.mode !== 'demo') throw new HttpError(400, 'Demo-invoer is niet toegestaan in Live Mode.');
    const planned = await app.commands.plan(text, { contextId, source: 'voice', speech });
    if (mayChat && planned.chat) return { run: planned, reply: '', needsConfirmation: false };
    if (planned.status === 'blocked') return { run: planned, reply: planned.blocked, needsConfirmation: false };
    if (!isReadOnlyRun(planned)) {
      return { run: planned, reply: `${planned.intent.label}. Controleer het plan en kies Uitvoeren.`, needsConfirmation: true };
    }
    await app.commands.start(planned.id, app.mode === 'demo' ? 'demo' : 'user');
    const run = await app.commands.wait(planned.id);
    return { run, reply: run.result?.summary ?? run.blocked ?? 'Klaar.', needsConfirmation: false };
  });
  /** Runs a planned command after an explicit confirmation, and waits for it (steps needing approval keep waiting). */
  r.post('/api/command/runs/:id/execute', async ({ params }) => {
    const existing = await app.commands.refresh(params.id);
    if (!existing) throw new HttpError(404, 'Deze opdracht bestaat niet.');
    if (existing.status !== 'planned') throw new HttpError(409, 'Deze opdracht is al uitgevoerd of kan niet worden uitgevoerd.');
    if (existing.speech?.unclear && existing.steps.some(isWeightyStep)) {
      throw new HttpError(409, 'Deze opdracht kwam uit onduidelijke spraak. Controleer de tekst en plan hem opnieuw.');
    }
    await app.commands.start(params.id, app.mode === 'demo' ? 'demo' : 'user');
    const run = await app.commands.wait(params.id);
    return { run, reply: run.result?.summary ?? run.blocked ?? 'Klaar.', needsConfirmation: false };
  });

  // ---- tools, logs, approvals ----
  r.get('/api/tools', () => registry.describe());
  r.post('/api/tools/:name', async ({ params, body }) => {
    const { input, rationale } = z.object({ input: z.unknown(), rationale: z.string().max(2000).optional() }).parse(body);
    if (!registry.has(params.name)) throw new HttpError(404, `Onbekende tool ${params.name}`);
    return toolResponse(await registry.execute(params.name, input, { requestedBy: 'user', rationale }));
  });
  r.get('/api/logs', ({ query }) => app.docs.logs.list(Number(query.get('limit') ?? 100)));
  r.get('/api/approvals', async ({ query }) => {
    const status = query.get('status');
    const all = await app.docs.approvals.list();
    const list = status ? all.filter((a: ApprovalRequest) => a.status === status) : all;
    return Promise.all(list.map(async (a: ApprovalRequest) => ({ ...a, editable: registry.editableFields(a.toolName), ...(a.status === 'pending' ? { check: await approvalCheck(app, a) } : {}) })));
  });
  r.post('/api/approvals/:id/approve', async ({ params, body }) => {
    const { note } = z.object({ note: z.string().max(1000).optional() }).parse(body ?? {});
    // Book the costs of what runs now on the agent that owns the tool (web research → Research or YouTube).
    const pending = await app.docs.approvals.get(params.id);
    const prefer = String((pending?.input as { purpose?: string } | undefined)?.purpose ?? '').startsWith('youtube_') ? 'youtube' : undefined;
    const agentId = pending && registry.has(pending.toolName) ? app.agents.ownerOf(pending.toolName, prefer) : undefined;
    return withUsage({ agentId, jobId: app.shortFactory.jobFor(params.id), purpose: `Goedgekeurd: ${pending?.summary ?? params.id}`.slice(0, 120) }, () => registry.approveAndRun(params.id, note));
  });
  r.post('/api/approvals/:id/reject', async ({ params, body }) => {
    const { note } = z.object({ note: z.string().max(1000).optional() }).parse(body ?? {});
    return registry.reject(params.id, note);
  });
  r.post('/api/approvals/:id/edit', async ({ params, body }) => {
    const { changes, note } = z.object({ changes: z.record(z.string(), z.string().max(200)), note: z.string().max(1000).optional() }).parse(body);
    const edited = await registry.edit(params.id, changes, note);
    if (edited.toolName === 'github.create_pull_request') {
      const input = edited.input as { changeSetId: string; branch: string; base: string };
      const change = await app.docs.changes.get(input.changeSetId);
      if (change) await app.docs.changes.save({ ...change, branch: input.branch, base: input.base, updatedAt: app.now().toISOString() });
    }
    return edited;
  });
  /** A failed request goes back in the queue (it needs approval again); the item it belongs to waits again too. */
  r.post('/api/approvals/:id/retry', async ({ params }) => {
    const tried = (await app.docs.approvals.get(params.id))?.history?.filter((h) => h.kind === 'retried').length ?? 0;
    const max = app.usage.settings().maxRetries;
    if (tried >= max) throw new HttpError(409, `Dit is al ${tried} keer opnieuw geprobeerd. Dat is je maximum (onder Kosten). Maak een nieuw verzoek.`);
    const approval = await registry.retry(params.id);
    const input = approval.input as Record<string, string>;
    const now = app.now().toISOString();
    if (approval.toolName === 'github.create_pull_request') {
      const change = await app.docs.changes.get(input.changeSetId);
      if (change) await app.docs.changes.save({ ...change, status: 'awaiting_approval', approvalId: approval.id, decisionNote: undefined, updatedAt: now });
    } else if (approval.toolName === 'content.approve') {
      const draft = await app.docs.content.get(input.draftId);
      if (draft) await app.docs.content.save({ ...draft, status: 'awaiting_approval', approvalId: approval.id, decisionNote: undefined, updatedAt: now });
    } else if (approval.toolName === 'content.schedule') {
      const draft = await app.docs.content.get(input.draftId);
      if (draft?.schedule) await app.docs.content.save({ ...draft, schedule: { ...draft.schedule, status: 'awaiting_approval', approvalId: approval.id, note: undefined }, updatedAt: now });
    } else if (approval.toolName === 'video.render') {
      if (await video.get(input.jobId)) video.markAwaitingApproval(input.jobId, approval.id);
    }
    return approval;
  });

  // ---- skills (versioned files) ----
  const skillText = z.object({ text: z.string().min(2).max(200_000) });
  r.get('/api/skills', () => ({ skills: app.skills.list(), problems: app.skills.loadProblems }));
  r.get('/api/skills/shorts', async () => shortSkills(await app.connectors.list(), store.listDocuments<SfRun>(SHORT_FACTORY, 500), app.usage.rate));
  r.get('/api/skills/claude', () => claudeSkills());
  r.get('/api/skills/registry', () => buildSkillRegistry(app.skills.list(), app.registry.describe(), app.agents.list()));
  r.get('/api/skills/:name/next-version', ({ params, query }) => ({ version: app.skills.nextVersion(params.name, (query.get('part') as 'major' | 'minor' | 'patch') ?? 'patch') }));
  r.get('/api/skills/:name/versions/:version', ({ params }) => {
    const v = app.skills.getVersion(params.name, params.version);
    if (!v) throw new HttpError(404, 'Deze versie bestaat niet.');
    return v;
  });
  r.get('/api/skills/:name/versions/:version/file', ({ params }) => {
    const v = app.skills.getVersion(params.name, params.version);
    if (!v) throw new HttpError(404, 'Deze versie bestaat niet.');
    return new RawResponse(Buffer.from(v.text, 'utf8'), {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${params.name}-${params.version}.skill.json"`,
    });
  });
  r.post('/api/skills', ({ body }) => app.skills.save(skillText.parse(body).text, 'new_skill'));
  r.post('/api/skills/:name/versions', ({ params, body }) => {
    const { text } = skillText.parse(body);
    let name: unknown;
    try {
      name = (JSON.parse(text) as { name?: unknown }).name;
    } catch {
      name = undefined;
    }
    if (name !== undefined && name !== params.name) throw new HttpError(400, `name in het bestand ("${String(name)}") moet ${params.name} zijn.`);
    return app.skills.save(text, 'new_version');
  });
  r.post('/api/skills/:name/activate', ({ params, body }) => app.skills.activate(params.name, z.object({ version: z.string() }).parse(body).version));
  r.post('/api/skills/:name/status', ({ params, body }) => {
    const { status } = z.object({ status: z.enum(['active', 'disabled']) }).parse(body);
    return app.skills.setStatus(params.name, status);
  });
  r.delete('/api/skills/:name/versions/:version', ({ params }) => app.skills.deleteLocal(params.name, params.version));
  r.post('/api/skills/proposals', ({ body }) => app.skills.propose(body));
  /** Puts a skill file into the repository the reviewed way: a prepared code change (nothing is written). */
  r.post('/api/skills/:name/versions/:version/prepare-change', async ({ params }) => {
    const v = app.skills.getVersion(params.name, params.version);
    if (!v) throw new HttpError(404, 'Deze versie bestaat niet.');
    if (v.source === 'repo') throw new HttpError(409, 'Deze versie staat al in de repository.');
    const res = await app.registry.execute(
      'github.prepare_change',
      {
        title: `Skill ${params.name} ${params.version}`,
        summary: v.file.changelog || v.file.description,
        files: [{ path: `skills/${params.name}/${params.version}.skill.json`, action: 'create', after: v.text, reason: `Skill ${params.name} versie ${params.version} toevoegen` }],
        testsToAdd: [],
      },
      { rationale: 'Je wilde deze skill in de repository zetten vanuit Skills.' },
    );
    if (res.status === 'error') throw new HttpError(400, res.error);
    if (res.status !== 'ok') throw new HttpError(500, 'Kon de wijziging niet voorbereiden.');
    return res.data;
  });

  // ---- content studio ----
  /** A calendar slot waiting on the Approval Center follows its decision; it never posts anything. */
  const syncSchedule = async (draft: ContentDraft): Promise<ContentDraft> => {
    const slot = draft.schedule;
    if (slot?.status !== 'awaiting_approval' || !slot.approvalId) return draft;
    const approval = await app.docs.approvals.get(slot.approvalId);
    if (!approval || approval.status === 'pending' || approval.status === 'approved') return draft;
    if (approval.status === 'executed') return (await app.docs.content.get(draft.id)) ?? draft;
    const schedule = { ...slot, status: 'rejected' as const, note: approval.decisionNote ?? approval.error ?? (approval.status === 'rejected' ? 'Afgewezen' : 'Mislukt') };
    return app.docs.content.save({ ...draft, schedule, updatedAt: app.now().toISOString() });
  };
  /** Brings drafts that wait on the Approval Center in line with its decision. */
  const syncDraft = async (input: ContentDraft): Promise<ContentDraft> => {
    const draft = await syncSchedule(input);
    if (draft.status !== 'awaiting_approval' || !draft.approvalId) return draft;
    const approval = await app.docs.approvals.get(draft.approvalId);
    if (!approval || approval.status === 'pending' || approval.status === 'approved') return draft;
    if (approval.status === 'executed') return (await app.docs.content.get(draft.id)) ?? draft;
    const status = approval.status === 'rejected' ? 'rejected' : 'draft';
    return app.docs.content.save({ ...draft, status, decisionNote: approval.decisionNote ?? approval.error, updatedAt: app.now().toISOString() });
  };
  /** One approval request at a time per item: a double click must not create two. */
  const requesting = new Set<string>();
  const once = async <T>(id: string, fn: () => Promise<T>): Promise<T> => {
    if (requesting.has(id)) throw new HttpError(409, 'De goedkeuring wordt al aangevraagd.');
    requesting.add(id);
    try {
      return await fn();
    } finally {
      requesting.delete(id);
    }
  };
  const getDraft = async (id: string) => {
    const draft = await app.docs.content.get(id);
    if (!draft) throw new HttpError(404, 'Concept bestaat niet.');
    return syncDraft(draft);
  };
  const contentError = (err: unknown): never => {
    if (err instanceof ContentStateError) throw new HttpError(409, err.message);
    throw err;
  };
  r.get('/api/content/drafts', async () => Promise.all((await app.docs.content.list()).map(syncDraft)));
  r.get('/api/content/drafts/:id', ({ params }) => getDraft(params.id));
  r.post('/api/content/drafts/:id/versions', async ({ params, body }) => {
    const input = z
      .object({
        feedback: z.string().trim().min(3).max(2000).optional(),
        brief: z.object({ goal: z.string().trim().max(500), audience: z.string().trim().max(500), style: z.string().trim().max(300) }).partial().optional(),
        text: z.string().min(1).max(20_000).optional(),
      })
      .refine((b) => b.text !== undefined || b.feedback || (b.brief && Object.values(b.brief).some(Boolean)), 'Geef feedback, een nieuwe brief of je eigen tekst.')
      .parse(body);
    const draft = await getDraft(params.id);
    if (draft.schedule?.status === 'awaiting_approval') throw new HttpError(409, 'Het inplannen van dit concept wacht op goedkeuring. Beslis eerst in het Approval Center.');
    const brand = input.text === undefined ? app.library.brandContext() : undefined;
    const next = await reviseDraft(draft, input, app.providers.model, app.now(), app.demoMode ? 'demo' : 'user', brand).catch(contentError);
    return app.docs.content.save(next);
  });
  r.post('/api/content/drafts/:id/submit', ({ params, body }) => once(params.id, async () => {
    const { versionId, rationale } = z.object({ versionId: z.string(), rationale: z.string().max(500).optional() }).parse(body);
    const draft = await getDraft(params.id);
    if (draft.status === 'awaiting_approval') throw new HttpError(409, 'Dit concept wacht al op goedkeuring.');
    if (!draft.versions.some((v) => v.id === versionId)) throw new HttpError(404, 'Deze versie bestaat niet.');
    const res = await app.registry.execute(
      'content.approve',
      { draftId: draft.id, versionId, label: `${CONTENT_FORMAT_LABELS[draft.brief.format]} v${draft.versions.findIndex((v) => v.id === versionId) + 1}, "${draft.brief.idea.split('\n')[0].slice(0, 80)}"` }, { rationale: rationale || 'Je bood dit concept aan ter goedkeuring in Content Studio.' });
    if (res.status !== 'pending_approval') throw new HttpError(500, res.status === 'error' ? res.error : 'Goedkeuring kon niet worden aangevraagd.');
    return app.docs.content.save({ ...draft, status: 'awaiting_approval', approvalId: res.approvalId, decisionNote: undefined, updatedAt: app.now().toISOString() });
  }));
  r.patch('/api/content/drafts/:id', async ({ params, body }) => {
    const { status } = z.object({ status: z.enum(['draft', 'ready_for_review', 'published']) }).parse(body);
    const draft = await getDraft(params.id);
    if (draft.status === 'awaiting_approval') throw new HttpError(409, 'Dit concept wacht op goedkeuring. Beslis eerst in het Approval Center.');
    if (status === 'published' && draft.status !== 'approved') throw new HttpError(409, 'Alleen een goedgekeurd concept kun je als gepubliceerd markeren.');
    const now = app.now().toISOString();
    return app.docs.content.save({ ...draft, status, publishedAt: status === 'published' ? now : undefined, updatedAt: now });
  });
  r.delete('/api/content/drafts/:id', async ({ params }) => {
    const draft = await getDraft(params.id);
    if (draft.status === 'awaiting_approval' || draft.schedule?.status === 'awaiting_approval') throw new HttpError(409, 'Dit concept wacht op goedkeuring. Wijs het eerst af in het Approval Center.');
    store.deleteDocument(COLLECTIONS.content, draft.id);
  });
  r.get('/api/content/formats', () => CONTENT_FORMATS);

  /** Export only the approved version, as a file you download. Nothing is sent anywhere. */
  r.get('/api/content/drafts/:id/export', async ({ params, query }) => {
    const draft = await getDraft(params.id);
    const v = draft.versions.find((x) => x.id === draft.approvedVersionId);
    if (!v || !['approved', 'published'].includes(draft.status)) throw new HttpError(409, 'Alleen een goedgekeurde versie kan worden geëxporteerd. Bied het concept eerst aan ter goedkeuring.');
    if (draft.brief.format === 'subtitles') {
      const now = app.now().toISOString();
      await app.docs.content.save({ ...draft, exports: [...(draft.exports ?? []), { at: now, versionId: v.id }].slice(-20), updatedAt: now });
      return new RawResponse(Buffer.from(v.text.replace(/^\[DEMO DATA[^\]]*\]\n?/, ''), 'utf8'), { 'content-type': 'application/x-subrip; charset=utf-8', 'content-disposition': `attachment; filename="ondertitels-${draft.id.slice(-6)}.srt"` });
    }
    const asText = query.get('format') === 'txt';
    const brief = v.brief ?? draft.brief;
    const body = asText
      ? v.text
      : [`# ${brief.idea.split('\n')[0].slice(0, 120)}`, '', `- Soort: ${CONTENT_FORMAT_LABELS[brief.format]}`, `- Kanaal: ${CHANNEL_LABELS[channelOf(brief)]}`, `- Doel: ${brief.goal}`, `- Doelgroep: ${brief.audience}`, `- Toon: ${brief.style}`, draft.schedule?.status === 'scheduled' ? `- Gepland: ${draft.schedule.date} (${CHANNEL_LABELS[draft.schedule.platform]}), zelf publiceren` : '', '', v.text, ''].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
    const now = app.now().toISOString();
    await app.docs.content.save({ ...draft, exports: [...(draft.exports ?? []), { at: now, versionId: v.id }].slice(-20), updatedAt: now });
    const name = `${CONTENT_FORMAT_LABELS[brief.format].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${draft.id.slice(-6)}.${asText ? 'txt' : 'md'}`;
    return new RawResponse(Buffer.from(body, 'utf8'), {
      'content-type': `${asText ? 'text/plain' : 'text/markdown'}; charset=utf-8`,
      'content-disposition': `attachment; filename="${name}"`,
    });
  });

  /** Scheduling asks the Approval Center first; it only fills your own calendar. */
  r.post('/api/content/drafts/:id/schedule', ({ params, body }) => once(params.id, async () => {
    const { date, platform } = z.object({ date: z.string().refine(isRealDate, 'Kies een datum die bestaat.'), platform: z.enum(PLATFORMS) }).parse(body);
    const draft = await getDraft(params.id);
    if (draft.status !== 'approved' || !draft.approvedVersionId) throw new HttpError(409, 'Alleen een goedgekeurde versie kan worden ingepland. Bied het concept eerst aan ter goedkeuring.');
    if (draft.schedule?.status === 'awaiting_approval') throw new HttpError(409, 'Het inplannen wacht al op goedkeuring.');
    if (date < localDay(app.now())) throw new HttpError(400, 'Kies vandaag of een datum in de toekomst.');
    const res = await app.registry.execute('content.schedule', { draftId: draft.id, versionId: draft.approvedVersionId, date, platform }, { rationale: 'Je wilt dit concept in je contentkalender zetten. Er wordt niets geplaatst.' });
    if (res.status !== 'pending_approval') throw new HttpError(500, res.status === 'error' ? res.error : 'Goedkeuring kon niet worden aangevraagd.');
    return app.docs.content.save({ ...draft, schedule: { date, platform, versionId: draft.approvedVersionId, status: 'awaiting_approval', approvalId: res.approvalId }, updatedAt: app.now().toISOString() });
  }));
  r.delete('/api/content/drafts/:id/schedule', async ({ params }) => {
    const draft = await getDraft(params.id);
    if (draft.schedule?.status === 'awaiting_approval') throw new HttpError(409, 'Dit wacht op goedkeuring. Wijs het af in het Approval Center om het te annuleren.');
    return app.docs.content.save({ ...draft, schedule: undefined, updatedAt: app.now().toISOString() });
  });

  // ---- linked folders: files from folders you chose, read locally and kept up to date; never written to ----
  r.get('/api/folders', () => ({ links: app.folders.list(), presets: app.folders.presets() }));
  r.post('/api/folders', ({ body }) => {
    if (app.demoMode) throw new HttpError(409, 'Mappen koppelen kan alleen in Live Mode, met je eigen gegevens.');
    const { path, label } = z.object({ path: z.string().trim().min(1).max(1000), label: z.string().trim().max(80).optional() }).parse(body);
    const link = app.folders.link(path, label);
    return app.folders.sync(link.id);
  });
  r.post('/api/folders/:id/sync', ({ params }) => app.folders.sync(params.id));
  r.post('/api/folders/:id/unlink', ({ params, body }) => app.folders.unlink(params.id, z.object({ forget: z.boolean().default(false) }).parse(body ?? {}).forget));

  // ---- AI Company OS: agents, the job queue Jarvis fills, and model usage ----
  // Jobs run step by step through the tool registry, so approvals and risk rules stay the same.
  const jobBody = z.object({
    text: z.string().trim().min(2).max(5000),
    agentId: z.enum(AGENT_IDS).optional(),
    priority: z.enum(JOB_PRIORITIES).optional(),
    scheduledFor: z.iso.datetime({ offset: true }).optional(),
    deadline: z.iso.datetime({ offset: true }).optional(),
    contextId: z.string().max(100).optional(),
    start: z.boolean().optional(),
  });
  r.get('/api/company', () => app.company.overview());
  r.get('/api/agents', () => app.company.agents());
  r.get('/api/orchestrator', () => app.company.orchestrations());
  const agentParam = (id: string | undefined) => {
    const parsed = z.enum(AGENT_IDS).safeParse(id);
    if (!parsed.success) throw new HttpError(404, 'Onbekende agent.');
    return parsed.data;
  };
  r.post('/api/agents/:id/pause', ({ params }) => {
    const id = agentParam(params.id);
    return { paused: app.jobs.pauseAgent(id).length };
  });
  r.post('/api/agents/:id/resume', ({ params }) => {
    const id = agentParam(params.id);
    return { resumed: app.jobs.resumeAgent(id).length };
  });
  r.get('/api/usage', () => app.usage.overview());
  // ---- research: asking only queues an approval; nothing is searched before you approve ----
  r.get('/api/research', () => app.research.list());
  r.get('/api/research/:id', ({ params }) => app.research.get(params.id));
  r.delete('/api/research/:id', ({ params }) => app.research.delete(params.id));
  r.post('/api/research', async ({ body }) => {
    const input = z
      .object({ question: z.string().trim().min(3).max(600), purpose: z.enum(RESEARCH_PURPOSES).optional(), maxSearches: z.number().int().min(1).max(10).optional() })
      .strict()
      .parse(body);
    return toolResponse(await app.research.request(input));
  });
  // ---- YouTube planning: topics, your calendar and thumbnail concepts (all local) ----
  r.get('/api/youtube/topics', () => app.youtubePlan.listTopics());
  r.post('/api/youtube/topics', ({ body }) => {
    const input = z.object({ theme: z.string().trim().min(2).max(300), researchId: z.string().max(100).optional(), count: z.number().int().min(1).max(12).optional(), competitors: z.array(z.string().trim().min(1).max(120)).max(5).optional() }).strict().parse(body);
    return withUsage({ agentId: 'youtube', purpose: `Onderwerpen: ${input.theme.slice(0, 80)}` }, () => app.youtubePlan.topics(input));
  });
  r.delete('/api/youtube/topics/:id', ({ params }) => app.youtubePlan.deleteTopic(params.id));
  const day = z.string().refine(isRealDate, 'Kies een datum die bestaat (JJJJ-MM-DD).');
  r.get('/api/youtube/plan', () => app.youtubePlan.plan());
  r.post('/api/youtube/plan', ({ body }) => {
    const input = z.object({ title: z.string().trim().min(1).max(200), date: day, format: z.enum(['long', 'short']).optional(), topicId: z.string().max(100).optional(), notes: z.string().max(2000).optional() }).strict().parse(body);
    return app.youtubePlan.addToPlan(input);
  });
  r.patch('/api/youtube/plan/:id', ({ params, body }) => {
    const patch = z
      .object({ title: z.string().trim().min(1).max(200).optional(), date: day.optional(), format: z.enum(['long', 'short']).optional(), stage: z.enum(PLAN_STAGES).optional(), notes: z.string().max(2000).nullable().optional(), packageId: z.string().max(100).nullable().optional(), videoId: z.string().max(40).nullable().optional() })
      .strict()
      .parse(body);
    return app.youtubePlan.updatePlan(params.id, patch);
  });
  r.delete('/api/youtube/plan/:id', ({ params }) => app.youtubePlan.removeFromPlan(params.id));
  r.post('/api/youtube/plan/:id/thumbnails', ({ params }) => withUsage({ agentId: 'youtube', purpose: 'Thumbnailconcepten' }, () => app.youtubePlan.thumbnails(params.id)));
  r.get('/api/tool-registry', async () =>
    buildToolRegistry({
      tools: app.registry.describe(),
      connections: await app.status.get(),
      agents: app.agents.list(),
      calendarConfigured: app.calendar.configured,
      folderCount: app.folders.list().length,
      webSearch: { perDay: app.usage.settings().maxWebSearchesPerDay, today: app.usage.searchesToday() },
      market: await app.tradingGuard.marketCheck().then((c) => ({ ...app.tradingGuard.market(), state: c.state, detail: c.detail })),
    }),
  );
  // ---- cost controls: limits, per-task caps and the global pause. This app never buys credit or tops up. ----
  r.get('/api/costs/records', ({ query }) =>
    app.usage
      .records()
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, Math.min(Number(query.get('limit') ?? 50) || 50, 500)),
  );
  r.get('/api/costs/log', ({ query }) => app.costLog.list(Math.min(Number(query.get('limit') ?? 100) || 100, 500)));
  r.get('/api/costs/log.csv', () => new RawResponse(Buffer.from(app.costLog.csv(), 'utf8'), { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="kostenlogboek.csv"' }));
  r.patch('/api/costs/settings', ({ body }) => {
    const patch = z
      .object({
        dailyBudgetUsd: z.number().positive().max(10_000).nullable().optional(),
        weeklyBudgetUsd: z.number().positive().max(50_000).nullable().optional(),
        monthlyBudgetUsd: z.number().positive().max(100_000).nullable().optional(),
        mode: z.enum(PRODUCTION_MODES).optional(),
        maxRetries: z.number().int().min(0).max(10).optional(),
        maxParallelAgents: z.number().int().min(1).max(5).optional(),
        maxStepsPerJob: z.number().int().min(1).max(50).optional(),
        maxTokensPerJob: z.number().int().min(2_000).max(5_000_000).optional(),
        maxAutomationRunsPerDay: z.number().int().min(0).max(100).optional(),
        maxWebSearchesPerDay: z.number().int().min(0).max(200).optional(),
        maxSearchesPerResearch: z.number().int().min(1).max(10).optional(),
        maxCostPerJobUsd: z.number().positive().max(100).nullable().optional(),
        automationErrorLimit: z.number().int().min(1).max(20).optional(),
        allowDeepModel: z.boolean().optional(),
      })
      .strict()
      .parse(body);
    return app.usage.updateSettings(patch);
  });
  r.post('/api/costs/pause', ({ body }) => {
    const { paused } = z.object({ paused: z.boolean() }).parse(body);
    return app.usage.setPaused(paused);
  });
  r.get('/api/jobs', ({ query }) => {
    const status = query.get('status');
    const agentId = query.get('agent');
    return app.jobs.list({
      status: status && (JOB_STATUSES as readonly string[]).includes(status) ? (status as (typeof JOB_STATUSES)[number]) : undefined,
      agentId: agentId && app.agents.has(agentId) ? agentId : undefined,
    }).slice(0, Math.min(Number(query.get('limit') ?? 100) || 100, 500));
  });
  r.post('/api/jobs', ({ body }) => app.jobs.create({ ...jobBody.parse(body), source: 'user' }));
  // A plan you already saw in the Command Center goes to the queue as it is.
  r.post('/api/jobs/from-run/:runId', ({ params, body }) => {
    const run = app.commands.get(params.runId);
    if (!run) throw new HttpError(404, 'Deze opdracht bestaat niet.');
    const opts = jobBody.omit({ text: true, contextId: true }).parse(body ?? {});
    return app.jobs.fromRun(run, { ...opts, source: run.source === 'voice' ? 'voice' : 'user' });
  });
  r.get('/api/jobs/:id', ({ params }) => {
    const job = app.jobs.get(params.id);
    return { job, children: job.childIds.map((c) => app.jobs.get(c)) };
  });
  r.post('/api/jobs/:id/start', ({ params }) => app.jobs.start(params.id));
  r.post('/api/jobs/:id/pause', ({ params }) => app.jobs.pause(params.id));
  r.post('/api/jobs/:id/resume', ({ params }) => app.jobs.resume(params.id));
  r.post('/api/jobs/:id/cancel', ({ params }) => app.jobs.cancel(params.id));
  r.post('/api/jobs/:id/split', ({ params, body }) => {
    const { parts } = z.object({ parts: z.array(z.object({ text: z.string().trim().min(2).max(2000), agentId: z.enum(AGENT_IDS).optional() })).min(2).max(8) }).parse(body);
    return app.jobs.split(params.id, parts);
  });
  r.patch('/api/jobs/:id', ({ params, body }) => {
    const patch = z
      .object({
        title: z.string().trim().min(1).max(160).optional(),
        priority: z.enum(JOB_PRIORITIES).optional(),
        agentId: z.enum(AGENT_IDS).optional(),
        scheduledFor: z.iso.datetime({ offset: true }).nullable().optional(),
        deadline: z.iso.datetime({ offset: true }).nullable().optional(),
      })
      .parse(body);
    return app.jobs.update(params.id, patch);
  });
  r.post('/api/jobs/runner', ({ body }) => {
    app.jobs.setRunner(z.object({ on: z.boolean() }).parse(body).on);
    return { runnerOn: app.jobs.isRunnerOn };
  });

  // ---- calendar: read-only, from private iCal links in .env; nothing is ever written to a calendar ----
  r.get('/api/calendar', ({ query }) => app.calendar.view(Number(query.get('days') ?? 7) || 7, query.get('refresh') === '1'));

  // ---- youtube studio: shorts from long videos, local subtitles, channel numbers ----
  const ytSource = z
    .object({ text: z.string().max(200_000).optional(), fileId: z.string().optional(), projectId: z.string().optional(), title: z.string().trim().max(200).optional() })
    .refine((i) => [i.text?.trim(), i.fileId, i.projectId].filter(Boolean).length === 1, 'Kies één bron: geplakte tekst, een bestand of een videoproject.');
  r.post('/api/youtube/shorts', async ({ body }) => {
    const input = ytSource.and(z.object({ count: z.number().int().min(2).max(8).default(4) })).parse(body);
    return app.youtube.shorts(input);
  });
  r.post('/api/youtube/subtitles', async ({ body }) => app.youtube.subtitles(ytSource.parse(body)));
  r.get('/api/youtube/stats', () => app.youtube.stats());
  r.post('/api/youtube/stats/analyze', () => app.youtube.analyze());

  // ---- YouTube growth module: channel dashboard, Shorts Factory, repurposing, planning, releases ----
  // Google sign-in (official OAuth). Read access first; uploading and publishing are each asked for apart, when you choose them.
  r.get('/api/youtube/connection', () => app.youtubeChannel.connection());
  r.post('/api/youtube/oauth/start', ({ body }) => {
    const o = app.youtubeOAuth;
    if (!o || app.mode !== 'live') throw new HttpError(400, 'Inloggen bij Google kan alleen in Live Mode.');
    const { returnTo, upload, publish } = z
      .object({ returnTo: z.string().regex(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, 'Inloggen kan alleen vanaf deze computer (localhost), niet via je telefoon.'), upload: z.boolean().default(false), publish: z.boolean().default(false) })
      .parse(body);
    try {
      return o.start(returnTo, upload, publish);
    } catch (err) {
      throw new HttpError(400, (err as Error).message);
    }
  });
  r.post('/api/youtube/oauth/disconnect', async () => {
    await app.youtubeOAuth?.disconnect();
    return app.youtubeChannel.connection();
  });
  r.get('/api/youtube/dashboard', ({ query }) => {
    const period = Number(query.get('days') ?? 28);
    if (!(YT_PERIODS as readonly number[]).includes(period)) throw new HttpError(400, `Kies een periode van ${YT_PERIODS.join(', ')} dagen.`);
    return app.youtubeChannel.dashboard(period as (typeof YT_PERIODS)[number]);
  });

  // Shorts Factory: one idea at a time, three different variants; no bulk generation.
  r.get('/api/youtube/packages', () => app.youtubeFactory.packages());
  r.post('/api/youtube/packages', ({ body }) => {
    const input = z.object({ idea: z.string().trim().max(1000).optional(), topicId: z.string().max(100).optional(), researchId: z.string().max(100).optional() }).strict().parse(body);
    return withUsage({ agentId: 'youtube', purpose: `Shorts Factory: ${(input.idea ?? input.topicId ?? '').slice(0, 60)}` }, () => app.youtubeFactory.makePackage(input));
  });
  r.delete('/api/youtube/packages/:id', ({ params }) => app.youtubeFactory.deletePackage(params.id));
  const variantIndex = (v: string) => z.coerce.number().int().min(0).max(2).parse(v);
  r.patch('/api/youtube/packages/:id/variants/:n', ({ params, body }) => {
    const patch = z
      .object({
        label: z.string().trim().min(1).max(60),
        addedValue: z.string().max(400),
        hook: z.string().trim().min(1).max(300),
        script: z.string().trim().min(1).max(4000),
        voiceover: z.string().max(4000),
        captions: z.array(z.string().max(120)).max(10),
        title: z.string().trim().min(1).max(100),
        description: z.string().max(1500),
        hashtags: z.array(z.string().max(40)).max(8),
        shotlist: z.array(z.object({ time: z.string().max(20), shot: z.string().max(300) })).max(12),
        thumbnail: z.object({ text: z.string().max(60), composition: z.string().max(300), colors: z.string().max(200) }),
      })
      .partial()
      .strict()
      .parse(body);
    return app.youtubeFactory.updateVariant(params.id, variantIndex(params.n), patch);
  });
  r.post('/api/youtube/packages/:id/variants/:n/export', ({ params, body }) => {
    const { assetId } = z.object({ assetId: z.string().min(1) }).parse(body);
    try {
      return app.youtubeFactory.exportVariant(params.id, variantIndex(params.n), assetId);
    } catch (err) {
      if (err instanceof VideoError) throw new HttpError(err.status, err.message);
      throw err;
    }
  });

  // Repurposing: a long video into fragments, 9:16 projects and captions per platform.
  r.get('/api/youtube/repurpose', () => app.youtubeFactory.runs());
  r.post('/api/youtube/repurpose', ({ body }) => {
    const input = ytSource.and(z.object({ count: z.number().int().min(2).max(8).default(4), assetId: z.string().max(100).optional() })).parse(body);
    return withUsage({ agentId: 'youtube', purpose: 'Repurposing: fragmenten uit een lange video' }, () => app.youtubeFactory.repurpose(input));
  });
  r.delete('/api/youtube/repurpose/:id', ({ params }) => app.youtubeFactory.deleteRun(params.id));
  const fragmentIndex = (v: string) => z.coerce.number().int().min(0).max(11).parse(v);
  r.post('/api/youtube/repurpose/:id/fragments/:n/project', ({ params, body }) => {
    const { assetId } = z.object({ assetId: z.string().max(100).optional() }).parse(body ?? {});
    try {
      return app.youtubeFactory.fragmentProject(params.id, fragmentIndex(params.n), assetId);
    } catch (err) {
      if (err instanceof VideoError) throw new HttpError(err.status, err.message);
      throw err;
    }
  });
  r.post('/api/youtube/repurpose/:id/fragments/:n/captions', ({ params }) =>
    withUsage({ agentId: 'youtube', purpose: 'Captions per platform' }, () => app.youtubeFactory.fragmentCaptions(params.id, fragmentIndex(params.n))),
  );

  // Planning: recurring formats, upload frequency, experiments and evaluation after publishing.
  const weekday = z.number().int().min(0).max(6);
  r.get('/api/youtube/formats', () => app.youtubePlan.formats());
  r.post('/api/youtube/formats', ({ body }) =>
    app.youtubePlan.addFormat(
      z.object({ name: z.string().trim().min(1).max(120), description: z.string().max(1000).optional(), kind: z.enum(['long', 'short']), weekday, everyWeeks: z.union([z.literal(1), z.literal(2), z.literal(4)]) }).strict().parse(body),
    ),
  );
  r.patch('/api/youtube/formats/:id', ({ params, body }) =>
    app.youtubePlan.updateFormat(
      params.id,
      z
        .object({ name: z.string().trim().min(1).max(120), description: z.string().max(1000), kind: z.enum(['long', 'short']), weekday, everyWeeks: z.union([z.literal(1), z.literal(2), z.literal(4)]), active: z.boolean() })
        .partial()
        .strict()
        .parse(body),
    ),
  );
  r.delete('/api/youtube/formats/:id', ({ params }) => app.youtubePlan.deleteFormat(params.id));
  r.post('/api/youtube/formats/fill', ({ body }) => app.youtubePlan.fillFromFormats(z.object({ weeks: z.number().int().min(1).max(12).default(4) }).parse(body ?? {}).weeks));
  r.get('/api/youtube/frequency', () => app.youtubePlan.frequency());
  r.post('/api/youtube/goal', ({ body }) => app.youtubePlan.setGoal(z.object({ longPerWeek: z.number().int().min(0).max(14), shortsPerWeek: z.number().int().min(0).max(28) }).strict().parse(body)));
  r.get('/api/youtube/experiments', () => app.youtubePlan.experiments());
  r.post('/api/youtube/experiments', ({ body }) =>
    app.youtubePlan.addExperiment(
      z
        .object({ name: z.string().trim().min(1).max(120), hypothesis: z.string().trim().min(1).max(1000), change: z.string().trim().min(1).max(500), metric: z.string().trim().min(1).max(200), planIds: z.array(z.string()).max(20).optional() })
        .strict()
        .parse(body),
    ),
  );
  r.patch('/api/youtube/experiments/:id', ({ params, body }) =>
    app.youtubePlan.updateExperiment(
      params.id,
      z
        .object({ name: z.string().trim().min(1).max(120), hypothesis: z.string().max(1000), change: z.string().max(500), metric: z.string().max(200), planIds: z.array(z.string()).max(20), status: z.enum(['idee', 'loopt', 'klaar']), conclusion: z.string().max(2000) })
        .partial()
        .strict()
        .parse(body),
    ),
  );
  r.delete('/api/youtube/experiments/:id', ({ params }) => app.youtubePlan.deleteExperiment(params.id));
  r.post('/api/youtube/plan/:id/evaluate', ({ params, body }) =>
    app.youtubePlan.evaluate(params.id, z.object({ videoId: z.string().max(40).optional(), notes: z.string().max(2000).optional() }).strict().parse(body ?? {})),
  );

  // Releases: each part approved on its own in the Approval Center; upload is a separate approval (private or planned), and so is making a video public.
  const releaseFields = z.object({
    title: z.string().max(100),
    description: z.string().max(5000),
    tags: z.array(z.string().trim().min(1).max(60)).max(30),
    videoAssetId: z.string().max(100),
    thumbnailAssetId: z.string().max(100),
    thumbnailConcept: z.string().max(600),
    isShort: z.boolean(),
    planId: z.string().max(100),
  });
  r.get('/api/youtube/releases', () => app.youtubeReleases.list());
  r.get('/api/youtube/releases/:id', ({ params }) => app.youtubeReleases.get(params.id));
  r.post('/api/youtube/releases', ({ body }) => {
    const input = z
      .union([
        z.object({ packageId: z.string(), variant: z.number().int().min(0).max(2), planId: z.string().optional() }).strict(),
        z.object({ repurposeId: z.string(), fragment: z.number().int().min(0).max(11) }).strict(),
        releaseFields.partial().strict(),
      ])
      .parse(body);
    if ('packageId' in input) return app.youtubeReleases.fromVariant(input.packageId, input.variant, input.planId);
    if ('repurposeId' in input) return app.youtubeReleases.fromFragment(input.repurposeId, input.fragment);
    return app.youtubeReleases.create(input);
  });
  r.patch('/api/youtube/releases/:id', ({ params, body }) => app.youtubeReleases.update(params.id, releaseFields.omit({ planId: true }).partial().strict().parse(body)));
  r.delete('/api/youtube/releases/:id', ({ params }) => app.youtubeReleases.remove(params.id));
  r.post('/api/youtube/releases/:id/request', ({ params, body }) => {
    const { parts } = z.object({ parts: z.array(z.enum(RELEASE_PARTS)).min(1).max(4) }).parse(body);
    return app.youtubeReleases.request(params.id, [...new Set(parts)]);
  });
  r.post('/api/youtube/releases/:id/upload', ({ params, body }) => app.youtubeReleases.requestUpload(params.id, z.object({ publishAt: z.iso.datetime({ offset: true }).optional() }).parse(body ?? {}).publishAt));
  r.post('/api/youtube/releases/:id/publish', ({ params }) => app.youtubeReleases.requestPublish(params.id));

  // Growth: measured numbers per video, a weekly report when you ask for it, and the way to monetization.
  r.get('/api/youtube/videos/:id/insight', ({ params }) => app.youtubeGrowth.insight(z.string().regex(/^[\w-]{2,40}$/, 'Ongeldige video.').parse(params.id)));
  r.get('/api/youtube/monetization', () => app.youtubeGrowth.monetization());
  r.get('/api/youtube/weekly', () => app.youtubeGrowth.weekly());
  r.post('/api/youtube/weekly', () => withUsage({ agentId: 'analytics', purpose: 'Weekrapport YouTube' }, () => app.youtubeGrowth.makeWeekly()));

  // ---- connector setup center: status, test and switch. Keys stay in .env and are never sent. ----
  r.get('/api/connectors', () => app.connectors.list());
  r.post('/api/connectors/:id/test', ({ params }) => app.connectors.test(connectorIdSchema.parse(params.id)));
  r.get('/api/connectors/:id/billing', ({ params }) => app.connectors.billing(connectorIdSchema.parse(params.id)));
  r.post('/api/connectors/:id/try', ({ params }) => app.connectors.tryOut(connectorIdSchema.parse(params.id)));
  r.get('/api/connector-secrets', () => app.connectors.secretCheck());
  r.patch('/api/connectors/:id', ({ params, body }) =>
    app.connectors.update(connectorIdSchema.parse(params.id), z.object({ enabled: z.boolean(), dailyLimitUsd: z.number().min(0).max(25) }).partial().strict().parse(body)),
  );
  r.get('/api/connector-settings', () => app.connectors.settings());
  r.patch('/api/connector-settings', ({ body }) => app.connectors.updateSettings(connectorSettingsSchema.parse(body)));
  r.get('/api/connector-voices', () => app.connectors.voices());
  const stock = { provider: z.enum(['openverse', 'pexels']), kind: z.enum(['image', 'audio']) };
  r.get('/api/stock', ({ query }) => {
    const q = z.object({ ...stock, q: z.string().trim().min(2, 'Typ waar je naar zoekt.').max(80) }).parse(Object.fromEntries(query));
    return app.connectors.searchStock(q.provider, q.q, q.kind);
  });
  r.post('/api/stock', ({ body }) => app.connectors.addStock(z.object({ ...stock, id: z.string().min(1).max(80), licenceChecked: z.boolean() }).strict().parse(body)));

  // ---- marketing & social media studios: drafts with your Brand files, never published by this app ----
  r.get('/api/marketing/brand', () => {
    const brand = app.library.brandContext();
    return { sources: brand?.sources ?? [], chars: brand?.text.length ?? 0, sends: 'Bij het schrijven gaat een stuk van de tekst van je Brand-bestanden (max. 8000 tekens) mee naar het taalmodel.' };
  });
  const toolError = (res: Awaited<ReturnType<typeof app.registry.execute>>) => {
    if (res.status === 'error') throw new HttpError(/taalmodel|model|API|sleutel|key|fetch/i.test(res.error) ? 424 : 400, res.error);
    if (res.status !== 'ok') throw new HttpError(400, 'Dit kon niet worden gemaakt.');
    return res.data;
  };
  const generate = z.object({
    format: z.enum(CONTENT_FORMATS),
    platforms: z.array(z.enum(PLATFORMS)).max(PLATFORMS.length).default([]),
    idea: z.string().trim().min(3).max(5000),
    goal: z.string().trim().max(500).optional(),
    audience: z.string().trim().max(500).optional(),
    style: z.string().trim().max(300).optional(),
    count: z.number().int().min(1).max(10).optional(),
  });
  r.post('/api/marketing/generate', async ({ body }) => {
    const input = generate.parse(body);
    const brand = app.library.brandContext();
    const base = {
      idea: input.idea,
      format: input.format,
      count: input.count,
      goal: input.goal || 'Bereik en betrokkenheid bij de doelgroep',
      audience: input.audience || (brand ? 'Zoals beschreven in de Brand-bestanden' : 'Algemeen publiek [CHECK: doelgroep niet ingevuld en geen Brand-bestanden]'),
      style: input.style || (brand ? 'Tone of voice uit de Brand-bestanden' : 'Helder en vriendelijk'),
    };
    const targets = input.platforms.length ? input.platforms : [undefined];
    const drafts: ContentDraft[] = [];
    const failed: { platform?: Platform; error: string }[] = [];
    for (const platform of targets) {
      const res = await app.registry.execute<ContentDraft>('content.draft', { ...base, platform });
      if (res.status === 'ok') drafts.push(res.data);
      // Nothing made yet: a normal error, and the next platforms are not tried.
      else if (!drafts.length) toolError(res);
      else failed.push({ platform, error: res.status === 'error' ? res.error : 'Dit kon niet worden gemaakt.' });
    }
    return { drafts, failed };
  });
  r.post('/api/marketing/repurpose', async ({ body }) => {
    const input = z
      .object({
        draftId: z.string().optional(),
        fileId: z.string().optional(),
        targets: z.array(z.object({ format: z.enum(CONTENT_FORMATS), platform: z.enum(PLATFORMS).optional() })).min(1).max(10),
        goal: z.string().trim().max(500).optional(),
      })
      .refine((i) => !!i.draftId !== !!i.fileId, 'Kies één concept of één bestand om te hergebruiken.')
      .parse(body);
    if (input.draftId) {
      await getDraft(input.draftId);
      return toolError(await app.registry.execute<ContentDraft[]>('content.repurpose', { draftId: input.draftId, targets: input.targets }));
    }
    const file = app.library.sourceText(input.fileId!);
    const drafts: ContentDraft[] = [];
    for (const t of input.targets) {
      drafts.push(
        toolError(
          await app.registry.execute<ContentDraft>('content.draft', {
            idea: `Hergebruik bestaande content uit "${file.title}". Neem de kern over, verzin niets nieuws.\n\nBestaande content:\n${file.text.slice(0, 4000)}`,
            goal: input.goal || 'Bestaande content opnieuw inzetten',
            audience: 'Zoals beschreven in de Brand-bestanden of de bestaande content',
            style: 'Tone of voice uit de Brand-bestanden',
            format: t.format,
            platform: t.platform,
            sourceIds: [input.fileId!],
          }),
        ) as ContentDraft,
      );
    }
    return drafts;
  });

  // ---- research: saved sources (saving sends nothing; a summary is a normal research that waits for approval) ----
  const savedSource = z
    .object({
      url: z.string().trim().url().max(2000).refine((u) => /^https?:\/\//i.test(u), 'Alleen http- of https-links.'),
      title: z.string().trim().min(1).max(300),
      note: z.string().trim().max(2000).optional(),
      sourceDate: z.string().trim().max(40).optional(),
      tags: z.array(z.string().trim().max(40)).max(20).default([]),
    })
    .strict();
  r.get('/api/research-sources', () => app.research.listSources());
  r.post('/api/research-sources', ({ body }) => app.research.addSource(savedSource.parse(body)));
  r.delete('/api/research-sources/:id', ({ params }) => app.research.deleteSource(params.id));
  r.post('/api/research-sources/:id/summarize', async ({ params }) => toolResponse(await app.research.summarizeSource(params.id)));

  // ---- asset library ----
  const assetGuard = <T>(fn: () => T): T => {
    try {
      return fn();
    } catch (err) {
      if (err instanceof AssetError) throw new HttpError(err.status, err.message);
      throw err;
    }
  };
  const assetInput = z
    .object({
      name: z.string().trim().min(1).max(200),
      kind: z.enum(ASSET_KINDS),
      source: z.enum(ASSET_SOURCES),
      maker: z.string().trim().max(200).optional(),
      licence: z.string().trim().max(200).optional(),
      downloadUrl: z.string().trim().max(2000).optional().transform((v) => v || undefined),
      rights: z.enum(ASSET_RIGHTS),
      licenceVerified: z.boolean().default(false),
      rightsNote: z.string().trim().max(2000).optional(),
      project: z.string().trim().max(200).optional(),
      tags: z.array(z.string().trim().max(40)).max(20).default([]),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      status: z.enum(ASSET_STATUSES).default('concept'),
    })
    .strict();
  r.get('/api/assets', () => app.assets.list());
  r.post('/api/assets', ({ body }) => assetGuard(() => app.assets.create(assetInput.parse(body))));
  r.patch('/api/assets/:id', ({ params, body }) => assetGuard(() => app.assets.update(params.id, assetInput.partial().parse(body))));
  r.delete('/api/assets/:id', ({ params }) => assetGuard(() => app.assets.delete(params.id)));
  r.post(
    '/api/assets/:id/file',
    async ({ req, params, query }) => {
      assetGuard(() => app.assets.get(params.id));
      const name = fileName.parse(query.get('name') ?? '');
      const mime = (query.get('type') ?? '').toLowerCase();
      if (!ASSET_UPLOAD_TYPES.has(mime)) throw new HttpError(415, 'Dit bestandstype past niet in de Asset Library (afbeelding, video, audio, pdf, tekst of zip).');
      const tmp = await streamToTemp(req, app.uploadTmpDir ?? join(tmpdir(), 'sbos-uploads'), app.maxVideoBytes).catch((err: unknown) => {
        if (err instanceof UploadTooLargeError) throw new HttpError(413, err.message);
        throw err;
      });
      if (tmp.size === 0) {
        rmSync(tmp.path, { force: true });
        throw new HttpError(400, 'Leeg bestand.');
      }
      app.assetBlobs.putFile(tmp.path, tmp.sha256);
      return assetGuard(() => app.assets.attach(params.id, { sha256: tmp.sha256, name, mime, size: tmp.size }));
    },
    { streamBody: true },
  );
  r.get('/api/assets/:id/file', ({ params, query }) => {
    const asset = assetGuard(() => app.assets.get(params.id));
    if (!asset.file) throw new HttpError(404, 'Dit asset heeft nog geen bestand.');
    const { file } = asset;
    const inline = query.get('inline') === '1' && ASSET_INLINE.has(file.mime);
    const headers = {
      'content-type': ASSET_INLINE.has(file.mime) || (SAFE_TYPES.has(file.mime) && file.mime !== 'image/svg+xml') ? file.mime : 'application/octet-stream',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${asciiName(file.name)}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    };
    const path = app.assetBlobs.pathOf(file.sha256);
    if (path) return new FileResponse(path, statSync(path).size, headers);
    const data = app.assetBlobs.get(file.sha256);
    if (!data) throw new HttpError(410, 'De inhoud van dit bestand ontbreekt.');
    return new RawResponse(data, headers);
  });

  // ---- video studio ----
  const { video } = app;
  const videoError = (err: unknown): never => {
    if (err instanceof VideoError) throw new HttpError(err.status, err.message);
    throw err;
  };
  const guard = <T>(fn: () => T): T => {
    try {
      return fn();
    } catch (err) {
      return videoError(err);
    }
  };
  r.get('/api/video/provider', async () => {
    const p = app.providers.video;
    return { id: p.id, demo: p.demo, external: p.external, supports: p.supports, check: await p.check() };
  });
  r.get('/api/video/assets', () => video.listAssets());
  r.post(
    '/api/video/assets',
    async ({ req, query }) => {
      const name = fileName.parse(query.get('name') ?? '');
      const mime = (query.get('type') ?? '').toLowerCase();
      if (!VIDEO_UPLOAD_TYPES.has(mime)) throw new HttpError(415, 'Upload een video (mp4, mov of webm).');
      const num = (k: string) => {
        const v = Number(query.get(k));
        return Number.isFinite(v) && v > 0 ? v : undefined;
      };
      const tmp = await streamToTemp(req, app.uploadTmpDir ?? join(tmpdir(), 'sbos-uploads'), app.maxVideoBytes).catch((err: unknown) => {
        if (err instanceof UploadTooLargeError) throw new HttpError(413, err.message);
        throw err;
      });
      if (tmp.size === 0) {
        rmSync(tmp.path, { force: true });
        throw new HttpError(400, 'Leeg bestand.');
      }
      app.videoBlobs.putFile(tmp.path, tmp.sha256);
      const existing = video.listAssets().find((a) => a.sha256 === tmp.sha256 && a.role === 'upload');
      if (existing) return existing;
      return video.addAsset({ name, mime, size: tmp.size, sha256: tmp.sha256, role: 'upload', durationSec: num('duration'), width: num('width'), height: num('height') });
    },
    { streamBody: true },
  );
  r.get('/api/video/assets/:id', ({ params, query }) => {
    const asset = video.getAsset(params.id);
    if (!asset) throw new HttpError(404, 'Bestand bestaat niet.');
    const inline = query.get('inline') === '1' && INLINE_MEDIA.has(asset.mime);
    const headers = {
      'content-type': INLINE_MEDIA.has(asset.mime) || SAFE_TYPES.has(asset.mime) ? asset.mime : 'application/octet-stream',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${asciiName(asset.name)}"; filename*=UTF-8''${encodeURIComponent(asset.name)}`,
    };
    const path = app.videoBlobs.pathOf(asset.sha256);
    if (path) return new FileResponse(path, statSync(path).size, headers);
    const data = app.videoBlobs.get(asset.sha256);
    if (!data) throw new HttpError(410, 'De inhoud van dit bestand ontbreekt.');
    return new RawResponse(data, headers);
  });
  r.delete('/api/video/assets/:id', ({ params }) => guard(() => video.deleteAsset(params.id)));
  /** A PNG text layer or subtitle line drawn by the dashboard (max 2 MB). */
  r.post(
    '/api/video/layers',
    async ({ req }) => {
      const tmp = await streamToTemp(req, app.uploadTmpDir ?? join(tmpdir(), 'sbos-uploads'), 2 * 1024 * 1024).catch((err: unknown) => {
        if (err instanceof UploadTooLargeError) throw new HttpError(413, 'Een laag mag maximaal 2 MB zijn.');
        throw err;
      });
      try {
        return guard(() => video.addLayer(readFileSync(tmp.path)));
      } finally {
        rmSync(tmp.path, { force: true });
      }
    },
    { streamBody: true },
  );

  const editSpec = z.object({
    trim: z.object({ start: z.number().min(0), end: z.number().positive() }).optional(),
    clips: z.array(z.object({ start: z.number().min(0), end: z.number().positive(), label: z.string().max(100).optional() })).max(20).optional(),
    clipMode: z.enum(['join', 'separate']).optional(),
    aspect: z.enum(VIDEO_ASPECTS),
    focusX: z.number().min(0).max(1).optional(),
    focusY: z.number().min(0).max(1).optional(),
    overlays: z
      .array(
        z.object({
          id: z.string().max(40),
          text: z.string().max(200),
          position: z.enum(TEXT_POSITIONS),
          size: z.enum(['s', 'm', 'l']),
          style: z.enum(['outline', 'box']),
          color: z.enum(['white', 'yellow']),
          start: z.number().min(0).optional(),
          end: z.number().positive().optional(),
          onThumbnail: z.boolean().optional(),
        }),
      )
      .max(20)
      .optional(),
    subtitles: z
      .object({ cues: z.array(z.object({ start: z.number().min(0), end: z.number().positive(), text: z.string().min(1).max(500) })).max(2000), burnIn: z.boolean() })
      .optional(),
  });
  r.get('/api/video/projects', () => video.listProjects());
  r.post('/api/video/projects', ({ body }) =>
    guard(() => video.createProject(z.object({ assetId: z.string(), title: z.string().max(200).optional(), contentDraftId: z.string().optional() }).parse(body))),
  );
  r.patch('/api/video/projects/:id', ({ params, body }) => {
    const patch = z
      .object({
        title: z.string().min(1).max(200),
        edits: editSpec,
        thumbnailAt: z.number().min(0).nullable(),
        hooks: z.string().max(20_000),
        caption: z.string().max(20_000),
        description: z.string().max(20_000),
        contentDraftId: z.string().nullable(),
      })
      .partial()
      .parse(body);
    return guard(() =>
      video.updateProject(params.id, {
        ...patch,
        thumbnailAt: patch.thumbnailAt === null ? undefined : patch.thumbnailAt,
        contentDraftId: patch.contentDraftId === null ? undefined : patch.contentDraftId,
      }),
    );
  });
  r.delete('/api/video/projects/:id', ({ params }) => guard(() => video.deleteProject(params.id)));
  r.get('/api/video/projects/:id/pipeline', ({ params }) => guard(() => video.pipeline(params.id)));
  r.post('/api/video/projects/:id/stage', ({ params, body }) => {
    const { action } = z.object({ action: z.enum(['review', 'approve', 'reopen', 'ready', 'not_ready']) }).parse(body);
    return guard(() => video.setStage(params.id, action));
  });

  r.get('/api/video/jobs', async () => {
    await video.syncApprovals();
    await video.tick();
    return video.list();
  });
  r.post('/api/video/jobs', ({ body }) =>
    guard(() =>
      video.createJob(
        z
          .object({
            kind: z.enum(['edit', 'thumbnail', 'generate']),
            projectId: z.string().optional(),
            prompt: z.string().max(2000).optional(),
            durationSec: z.number().min(1).max(120).optional(),
            layers: z
              .array(
                z.object({
                  sha256: z.string().regex(/^[a-f0-9]{64}$/),
                  kind: z.enum(['text', 'subtitle']),
                  x: z.number().min(0).max(1),
                  y: z.number().min(0).max(1),
                  timeBase: z.enum(['source', 'output']),
                  start: z.number().min(0).optional(),
                  end: z.number().positive().optional(),
                  onThumbnail: z.boolean().optional(),
                }),
              )
              .max(600)
              .optional(),
            designWidth: z.number().int().min(320).max(4096).optional(),
          })
          .parse(body),
      ),
    ),
  );
  /** Ask for approval. The render starts only when you approve it in the Approval Center. */
  r.post('/api/video/jobs/:id/request', async ({ params, body }) => {
    const { rationale } = z.object({ rationale: z.string().max(500).optional() }).parse(body);
    const job = await video.get(params.id);
    if (!job) throw new HttpError(404, 'Renderjob bestaat niet.');
    if (job.status !== 'draft' && job.status !== 'failed') throw new HttpError(409, `Deze render heeft status "${job.status}".`);
    const res = await registry.execute('video.render', { jobId: job.id, label: job.title }, { rationale: rationale || 'Je vroeg deze render aan in Video Studio.' });
    if (res.status !== 'pending_approval') throw new HttpError(500, res.status === 'error' ? res.error : 'Goedkeuring kon niet worden aangevraagd.');
    return video.markAwaitingApproval(job.id, res.approvalId);
  });
  r.post('/api/video/jobs/:id/cancel', async ({ params }) => video.cancel(params.id).catch(videoError));
  r.delete('/api/video/jobs/:id', ({ params }) => guard(() => video.deleteJob(params.id)));

  // ---- short factory: one order, three previews. No route here uploads or publishes; "youtube" only puts a concept ready. ----
  const sf = app.shortFactory;
  const drawBy = (query: URLSearchParams) => z.object({ version: z.coerce.number().int().min(1), client: z.string().min(4).max(60) }).parse({ version: query.get('version'), client: query.get('client') });
  const pick = z.number().int().min(0).max(30).optional();
  const sceneNo = z.number().int().min(0).max(20);
  r.get('/api/short-factory', () => sf.list());
  r.get('/api/short-factory/connectors', () => sf.connectors());
  r.post('/api/short-factory', ({ body }) =>
    sf.create(z.object({ order: z.string().trim().min(3).max(1500), count: z.number().int().min(1).max(3).optional(), language: z.enum(SF_LANGUAGES).optional(), test: z.boolean().optional(), useVoice: z.boolean().optional(), pilot: z.boolean().optional(), pictures: z.number().int().min(0).max(SF_MAX_PICTURES).optional(), mode: z.enum(PRODUCTION_MODES).optional() }).parse(body)),
  );
  r.post('/api/short-factory/own', ({ body }) => sf.own(ownScriptSchema.parse(body)));
  r.get('/api/short-factory/lessons', () => sf.lessons());
  r.post('/api/short-factory/lessons', () => sf.lessons(true));
  r.post('/api/short-factory/stayed', ({ body }) => {
    const b = z.object({ videoId: z.string().regex(/^[\w-]{6,20}$/), stayed: z.number().min(0).max(100), avgSec: z.number().min(0).max(180).optional(), series: z.enum(['history', 'myth', 'survival']).optional() }).strict().parse(body);
    sf.setStayed(b.videoId, { stayed: b.stayed, avgSec: b.avgSec, series: b.series });
    return sf.lessons();
  });
  r.get('/api/short-factory/gate', () => sf.gate());
  r.get('/api/short-factory/style', () => sf.style());
  r.patch('/api/short-factory/style', ({ body }) => sf.setStyle(styleBibleSchema.parse(body)));
  r.delete('/api/short-factory/style', () => sf.setStyle('default'));
  r.get('/api/short-factory/:id', ({ params }) => sf.get(params.id));
  r.delete('/api/short-factory/:id', ({ params }) => sf.delete(params.id));
  r.post('/api/short-factory/:id/answer', ({ params, body }) => sf.answer(params.id, z.object({ answer: z.string().max(300) }).parse(body).answer));
  r.post('/api/short-factory/:id/mode', ({ params, body }) => sf.setMode(params.id, z.object({ mode: z.enum(PRODUCTION_MODES) }).parse(body).mode));
  r.post('/api/short-factory/:id/start', ({ params }) => sf.start(params.id));
  r.post('/api/short-factory/:id/stop', ({ params }) => sf.stop(params.id));
  r.post('/api/short-factory/:id/resume', ({ params }) => sf.resume(params.id));
  r.post('/api/short-factory/:id/redo', ({ params, body }) => {
    const b = z.object({ note: z.string().max(300).optional(), costOk: z.boolean().optional() }).parse(body);
    return sf.redoAll(params.id, b.note, b.costOk);
  });
  r.post('/api/short-factory/:id/shorts/:sid/redo', ({ params, body }) =>
    sf.redo(params.id, params.sid, z.object({ part: z.enum(SF_PARTS), scene: z.number().int().min(0).max(20).optional(), note: z.string().max(300).optional(), line: z.string().trim().min(3).max(260).optional(), costOk: z.boolean().optional() }).parse(body)),
  );
  r.post('/api/short-factory/:id/shorts/:sid/choose', ({ params, body }) =>
    sf.choose(params.id, params.sid, z.object({ titleIndex: pick, hookIndex: pick, openingIndex: pick, endingIndex: pick, thumbnailIndex: pick, look: z.enum(SF_LOOKS).optional(), tempo: z.union([z.literal('auto'), z.number().min(1).max(1.3)]).optional(), costOk: z.boolean().optional() }).parse(body)),
  );
  r.post('/api/short-factory/:id/shorts/:sid/confirm', ({ params, body }) => {
    const b = z.object({ point: z.enum(Object.keys(SF_CONFIRM) as [SfConfirm, ...SfConfirm[]]), on: z.boolean() }).parse(body);
    return sf.confirm(params.id, params.sid, b.point, b.on);
  });
  r.post('/api/short-factory/:id/shorts/:sid/variants', ({ params, body }) => {
    const b = z.object({ scene: sceneNo, count: z.number().int().min(1).max(SF_MAX_PICTURES), costOk: z.boolean().optional() }).parse(body);
    return sf.variants(params.id, params.sid, b.scene, b);
  });
  r.post('/api/short-factory/:id/shorts/:sid/picture', ({ params, body }) => {
    const b = z.object({ scene: sceneNo, assetId: z.string().max(100).nullable() }).parse(body);
    return sf.setPicture(params.id, params.sid, b.scene, b.assetId);
  });
  r.post('/api/short-factory/:id/shorts/:sid/music', ({ params, body }) => sf.setMusic(params.id, params.sid, z.object({ assetId: z.string().max(100).nullable() }).parse(body).assetId));
  r.post('/api/short-factory/:id/shorts/:sid/youtube', ({ params }) => sf.toYouTube(params.id, params.sid));
  r.post('/api/short-factory/:id/shorts/:sid/review', ({ params, body }) => sf.review(params.id, params.sid, z.object({ decision: z.enum(['approved', 'rejected', 'pending']) }).parse(body).decision));
  r.post('/api/short-factory/:id/shorts/:sid/claim', ({ params, body }) => sf.claim(params.id, params.sid, z.object({ client: z.string().min(4).max(60) }).parse(body).client));
  /** The cartoon pictures of one scene, drawn by the dashboard (JPEGs after each other). */
  r.post(
    '/api/short-factory/:id/shorts/:sid/frames',
    async ({ params, query, req }) => {
      const by = drawBy(query);
      const scene = z.coerce.number().int().min(0).max(20).parse(query.get('scene'));
      const tmp = await streamToTemp(req, app.uploadTmpDir ?? join(tmpdir(), 'sbos-uploads'), 200 * 1024 * 1024);
      try {
        return await sf.addFrames(params.id, params.sid, { ...by, scene, path: tmp.path });
      } finally {
        rmSync(tmp.path, { force: true });
      }
    },
    { streamBody: true },
  );
  r.post('/api/short-factory/:id/shorts/:sid/render', ({ params, query, body }) =>
    sf.render(params.id, params.sid, {
      ...drawBy(query),
      layers: z
        .array(z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/), x: z.number().min(0).max(1), y: z.number().min(0).max(1), start: z.number().min(0), end: z.number().positive(), width: z.number(), height: z.number() }))
        .max(150)
        .parse((body as { layers?: unknown }).layers),
    }),
  );

  // ---- code lab ----
  /** Follows the Approval Center: rejected → rejected; failed → failed with the reason. "Executed" is written by the tool itself. */
  const syncChange = async (change: ChangeSet): Promise<ChangeSet> => {
    if (change.status !== 'awaiting_approval' || !change.approvalId) return { ...change, status: change.status ?? 'draft' };
    const approval = await app.docs.approvals.get(change.approvalId);
    if (!approval || approval.status === 'pending' || approval.status === 'approved') return change;
    if (approval.status === 'executed') return (await app.docs.changes.get(change.id)) ?? change;
    const status = approval.status === 'rejected' ? 'rejected' : 'failed';
    return app.docs.changes.save({ ...change, status, decisionNote: approval.decisionNote ?? approval.error, updatedAt: app.now().toISOString() });
  };
  const getChange = async (id: string) => {
    const change = await app.docs.changes.get(id);
    if (!change) throw new HttpError(404, 'Wijziging bestaat niet.');
    return syncChange(change);
  };
  r.get('/api/code/changes', async () => {
    const list = await Promise.all((await app.docs.changes.list()).map(syncChange));
    return list.sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt));
  });
  r.get('/api/code/changes/:id', ({ params }) => getChange(params.id));
  // ---- trading lab: analysis, education and paper trading only ----
  // There is deliberately no route that places an order, links a broker or moves money.
  const { trading } = app;
  const tradeKind = (v: string | null) => z.enum(['paper', 'past', 'all']).parse(v ?? 'all');
  r.get('/api/trading/account', () => trading.account());
  r.patch('/api/trading/account', ({ body }) => trading.setAccount(body));
  r.get('/api/trading/trades', () => trading.trades().map((t) => trading.withMetrics(t)));
  r.post('/api/trading/trades', ({ body }) => trading.withMetrics(trading.createTrade(body)));
  r.patch('/api/trading/trades/:id', ({ params, body }) => trading.withMetrics(trading.updateTrade(params.id, body)));
  r.post('/api/trading/trades/:id/close', ({ params, body }) => trading.withMetrics(trading.closeTrade(params.id, body)));
  r.delete('/api/trading/trades/:id', ({ params }) => {
    trading.deleteTrade(params.id);
    return { deleted: true };
  });
  r.get('/api/trading/evaluation', ({ query }) => trading.evaluation(tradeKind(query.get('kind'))));
  r.get('/api/trading/analyses', () => trading.analyses());
  r.post('/api/trading/analyses', ({ body }) => trading.analyze(body));
  r.delete('/api/trading/analyses/:id', ({ params }) => {
    trading.deleteAnalysis(params.id);
    return { deleted: true };
  });
  // ---- risk policy, kill switch, read-only market data, alerts and the log (still paper only) ----
  const tg = app.tradingGuard;
  const bot = app.tradingBot;
  r.get('/api/trading/guard', async () => ({
    policy: tg.policy(),
    kill: tg.kill(),
    market: { ...tg.market(), check: await tg.marketCheck() },
    riskAlerts: tg.riskAlerts(),
    lossToday: tg.lossToday(),
    lossThisWeek: tg.lossThisWeek(),
    tradesToday: tg.tradesToday(),
    liveTrading: false,
  }));
  r.get('/api/trading/report', () => tg.dailyReport());
  r.get('/api/trading/backtest', ({ query }) => {
    const opts = z
      .object({
        strategy: z.string().trim().max(100).optional(),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        kind: z.enum(['paper', 'past', 'all']).optional(),
      })
      .parse({ strategy: query.get('strategy') || undefined, from: query.get('from') || undefined, to: query.get('to') || undefined, kind: query.get('kind') || undefined });
    return tg.backtest(opts);
  });
  r.get('/api/trading/watchlist', () => tg.watchlist());
  r.post('/api/trading/watchlist', ({ body }) => tg.addWatch(z.object({ symbol: z.string().trim().min(1).max(30), note: z.string().trim().max(300).optional() }).strict().parse(body)));
  r.delete('/api/trading/watchlist/:id', ({ params }) => tg.removeWatch(params.id));
  r.post('/api/trading/watchlist/quotes', () => tg.watchQuotes());
  r.patch('/api/trading/policy', ({ body }) => tg.setPolicy(body));
  // Its own route: the stop button must not wait for a price source.
  r.get('/api/trading/kill', () => tg.kill());
  r.post('/api/trading/kill', async ({ body }) => {
    const input = z.object({ on: z.boolean(), reason: z.string().max(300).optional(), confirm: z.string().max(20).optional() }).strict().parse(body);
    const kill = tg.setKill(input);
    if (input.on) await bot.onKill(kill.reason);
    return kill;
  });
  r.post('/api/trading/risk-check', ({ body }) => {
    const t = z.object({ instrument: z.string().trim().min(1).max(60), direction: z.enum(['long', 'short']), entryPrice: z.number().positive(), quantity: z.number().positive(), stopPrice: z.number().positive().optional() }).parse(body);
    return tg.check(t);
  });
  r.get('/api/trading/quote', ({ query }) => tg.quote(query.get('symbol') ?? ''));
  r.get('/api/trading/alerts', () => tg.alerts());
  r.post('/api/trading/alerts', ({ body }) => tg.createAlert(body));
  r.post('/api/trading/alerts/check', () => tg.checkAlerts());
  r.post('/api/trading/alerts/:id/dismiss', ({ params }) => tg.dismissAlert(params.id));
  r.delete('/api/trading/alerts/:id', ({ params }) => tg.deleteAlert(params.id));
  // ---- the trading bot: watches, finds setups and practises with virtual money ----
  const pendingTrading = async () => (await app.docs.approvals.list()).filter((a) => a.status === 'pending' && a.toolName === 'trading.change');
  const onOff = z.object({ on: z.boolean() }).strict();
  r.get('/api/trading/bot', async () => bot.overview(await pendingTrading()));
  r.post('/api/trading/bot/tick', () => bot.tick());
  r.post('/api/trading/bot/source', ({ body }) => bot.setSource(onOff.parse(body).on));
  r.post('/api/trading/bot/monitor', ({ body }) => bot.setMonitor(onOff.extend({ night: z.boolean().optional() }).parse(body)));
  r.post('/api/trading/bot/stop', ({ body }) => bot.setStop(body));
  r.get('/api/trading/bot/signals', () => bot.signals(100));
  r.get('/api/trading/bot/trades', () => bot.trades().slice(0, 200));
  r.post('/api/trading/bot/trades/:id/close', ({ params }) => bot.closeByHand(params.id));
  r.get('/api/trading/bot/agents', () => bot.agents());
  r.get('/api/trading/bot/report', ({ query }) => bot.report(z.enum(['day', 'week', 'month']).parse(query.get('period') ?? 'day')));
  r.post('/api/trading/bot/accounts', ({ body }) => bot.createAccount(body));
  r.patch('/api/trading/bot/accounts/:id', ({ params, body }) => bot.updateAccount(params.id, body));
  r.delete('/api/trading/bot/accounts/:id', ({ params }) => bot.removeAccount(params.id));
  r.get('/api/trading/bot/ict', () => bot.ict());
  r.get('/api/trading/bot/strategies', async () => bot.strategies(await pendingTrading()));
  r.post('/api/trading/bot/strategies/:id/backtest', ({ params, body }) => bot.backtest(params.id, z.object({ accountId: z.string().max(60).optional(), timeframe: z.union([z.literal(1), z.literal(2), z.literal(5), z.literal(15), z.literal(60), z.literal(240), z.literal(1440)]).optional() }).strict().parse(body ?? {})));
  r.post('/api/trading/bot/strategies/:id/active', ({ params, body }) => bot.setStrategy(params.id, onOff.extend({ accountId: z.string().max(60) }).parse(body)));
  r.post('/api/trading/bot/events', ({ body }) => bot.addEvent(body));
  r.delete('/api/trading/bot/events/:id', ({ params }) => bot.removeEvent(params.id));
  r.post('/api/trading/bot/notices/read', () => bot.readNotices());
  r.get('/api/trading/log', ({ query }) => tg.logs(Math.min(Number(query.get('limit') ?? 200) || 200, 1000)));

  // ---- Graphify sign-in (official OAuth; read-only scope graphify:query) ----
  r.get('/api/graphify/oauth', () => {
    const o = app.graphifyOAuth;
    return {
      available: !!o && app.mode === 'live',
      repository: app.env.GRAPHIFY_REPOSITORY || undefined,
      usesWorkspaceToken: !!app.env.GRAPHIFY_MCP_TOKEN,
      mcpUrl: o?.mcpUrl,
      ...(o ? o.status() : { connected: false, canRefresh: false }),
    };
  });
  r.post('/api/graphify/oauth/start', async ({ body }) => {
    const o = app.graphifyOAuth;
    if (!o || app.mode !== 'live') throw new HttpError(400, 'Inloggen bij Graphify kan alleen in Live Mode.');
    if (!app.env.GRAPHIFY_REPOSITORY) throw new HttpError(400, 'Zet eerst GRAPHIFY_REPOSITORY in .env (owner/name) en herstart de API.');
    const { returnTo } = z.object({ returnTo: z.string().regex(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, 'Alleen een lokaal dashboardadres.') }).parse(body);
    return o.start(returnTo);
  });
  r.post('/api/graphify/oauth/disconnect', async () => {
    await app.graphifyOAuth?.disconnect();
    return { connected: false };
  });

  r.get('/api/code/overview', () => app.codelab.overview());
  r.get('/api/code/changes/:id/checks', async ({ params }) => app.codelab.checks(await getChange(params.id)));
  r.post('/api/code/changes/:id/request', ({ params, body }) => once(params.id, async () => {
    const { branch, base, confirmRemovals } = z
      .object({ branch: z.string().min(1).max(100), base: z.string().min(1).max(100).default('main'), confirmRemovals: z.boolean().default(false) })
      .parse(body);
    const change = await getChange(params.id);
    if (change.status === 'awaiting_approval') throw new HttpError(409, 'Deze wijziging wacht al op goedkeuring.');
    if (change.status === 'pr_opened') throw new HttpError(409, 'Voor deze wijziging is al een pull request geopend.');
    const removals = removalsIn(change.files);
    if (removals.length && !confirmRemovals) throw new HttpError(400, `Deze wijziging verwijdert code (${removals.join(', ')}). Vink eerst aan dat je dat wilt.`);
    const res = await app.registry.execute('github.create_pull_request', { changeSetId: change.id, branch, base, confirmRemovals }, { rationale: `Je bood "${change.title}" aan als pull request in de Code Lab.` });
    if (res.status === 'error') throw new HttpError(400, res.error);
    if (res.status !== 'pending_approval') throw new HttpError(500, 'Goedkeuring kon niet worden aangevraagd.');
    return app.docs.changes.save({ ...change, status: 'awaiting_approval', approvalId: res.approvalId, branch, base, decisionNote: undefined, updatedAt: app.now().toISOString() });
  }));
  r.delete('/api/code/changes/:id', async ({ params }) => {
    const change = await getChange(params.id);
    if (change.status === 'awaiting_approval') throw new HttpError(409, 'Deze wijziging wacht op goedkeuring. Wijs hem eerst af in het Approval Center.');
    store.deleteDocument(COLLECTIONS.changes, change.id);
  });

  // ---- automations ----
  r.get('/api/night-shift/report', async () => {
    const pending = (await app.docs.approvals.list()).filter((x) => x.status === 'pending').length;
    return morningReport({
      now: app.now,
      automations: () => app.automations.list(),
      runs: () => app.automations.runs(),
      scheduler: () => app.automations.scheduler(),
      usage: (since) => app.usage.records(since),
      paused: () => ({ paused: app.usage.settings().paused, pausedAt: app.usage.settings().pausedAt }),
      projects: () => app.video.listProjects(),
      videoJobs: () => app.video.list(),
      approvalsPending: () => pending,
    });
  });
  r.get('/api/automations', () => ({ automations: app.automations.list(), runs: app.automations.runs(), scheduler: app.automations.scheduler() }));
  r.post('/api/automations/stop-all', () => app.automations.stopAll());
  r.post('/api/automations/scheduler', ({ body }) => app.automations.setScheduler(z.object({ enabled: z.boolean() }).parse(body).enabled));
  r.post('/api/automations/:id/run', ({ params }) => app.automations.run(params.id, 'manual'));
  r.patch('/api/automations/:id/settings', ({ params, body }) =>
    app.automations.setSettings(params.id, z.object({ topics: z.array(z.string().trim().min(2).max(120)).max(5) }).strict().parse(body)),
  );
  r.post('/api/automations/agent/:agentId/disable', ({ params }) => app.automations.disableAgent(params.agentId));
  r.post('/api/automations/runs/:runId/drafts/:draftId', ({ params, body }) =>
    app.automations.decideDraft(params.runId, params.draftId, z.object({ keep: z.boolean() }).parse(body).keep),
  );
  r.post('/api/automations/:id/enabled', ({ params, body }) => {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(body);
    return app.automations.setEnabled(params.id, enabled);
  });

  // ---- voice transcripts ----
  r.post('/api/voice/chat', async ({ body }) => {
    const turn = z.object({ you: z.string().max(5000), jarvis: z.string().max(5000) });
    const b = z.object({ text: z.string().trim().min(1).max(2000), language: z.enum(['nl', 'en']), history: z.array(turn).max(4).default([]) }).strict().parse(body);
    const approvals = (await app.docs.approvals.list()).filter((a) => a.status === 'pending').length;
    const shorts = store.listDocuments<SfRun>(SHORT_FACTORY, 3);
    return chat(app.providers.model, {
      text: b.text,
      language: b.language,
      history: b.history.map((h) => ({ you: h.you.slice(0, 500), jarvis: h.jarvis.slice(0, 500) })),
      dashboard: dashboardFacts({ now: app.now(), briefing: dailyBriefing(store.all(), app.now(), approvals), approvals, shorts }),
    });
  });
  r.post('/api/voice/say', ({ body }) => {
    const b = z.object({ text: z.string().trim().min(1).max(20_000), language: z.enum(['nl', 'en']) }).strict().parse(body);
    return app.connectors.say(b.text, b.language);
  });
  r.get('/api/voice/turns', () => store.listDocuments<VoiceTurn>(COLLECTIONS.voice, 200));
  r.post('/api/voice/turns', ({ body }) => {
    const turn = z
      .object({ transcript: z.string().min(1).max(5000), response: z.string().max(20_000), responseOrigin: z.enum(['user', 'memory', 'model', 'graphify', 'external', 'automation', 'demo']) })
      .parse(body);
    return store.putDocument<VoiceTurn>(COLLECTIONS.voice, { id: newId('vce'), ...turn, at: app.now().toISOString() });
  });
  r.delete('/api/voice/turns', () => ({ deleted: store.clearCollection(COLLECTIONS.voice) }));

  // ---- Screen Copilot: you share a window in the browser, this Mac reads it, and one picture goes out after your yes ----
  const screen = app.screen;
  r.get('/api/screen', () => screen.overview());
  r.get('/api/screen/market', () => screen.market());
  r.post('/api/screen/sessions', ({ body }) => screen.start(screenStartSchema.parse(body)));
  r.post('/api/screen/sessions/:id/read', ({ params, query, raw }) => screen.read(params.id, raw!, query.get('replaces') ?? undefined), { rawBody: { maxBytes: 7 * 1024 * 1024 } });
  r.post('/api/screen/sessions/:id/pause', ({ params, body }) => screen.pause(params.id, z.object({ paused: z.boolean() }).strict().parse(body).paused));
  r.post('/api/screen/sessions/:id/stop', ({ params, body }) => screen.stop(params.id, z.object({ reason: z.string().trim().max(120).optional() }).strict().parse(body).reason));
  r.post('/api/screen/sessions/:id/keep', ({ params, body }) => {
    const b = z.object({ imageId: z.string().max(60), hours: z.union([z.literal(1), z.literal(24), z.literal(168)]) }).strict().parse(body);
    return screen.keep(params.id, b.imageId, b.hours);
  });
  r.get('/api/screen/sessions/:id/picture', ({ params }) => new RawResponse(screen.kept(params.id), { 'content-type': 'image/png' }));
  r.delete('/api/screen/sessions/:id/picture', ({ params }) => screen.forget(params.id));
  r.delete('/api/screen/sessions/:id', ({ params }) => screen.delete(params.id));
  r.post('/api/screen/ask', ({ body }) => screen.ask(screenAskSchema.parse(body)));

  // ---- wake words: heard on this Mac, never stored ----
  r.get('/api/wake', () => ({ available: app.wake.available(), background: app.wakeListener.status() }));
  r.post('/api/wake/prepare', () => app.wake.prepare());
  r.post('/api/wake/hear', ({ raw, query }) => app.wake.hear(raw!, query.get('question') === '1', query.get('clapped') === '1'), { rawBody: { maxBytes: 512 * 1024 } });
  r.post('/api/wake/open', () => app.wake.open());
  r.post('/api/wake/greet', () => app.wake.greet());
  r.get('/api/wake/next', ({ query }) => app.wakeListener.next(Number(query.get('after')) || 0));
  r.post('/api/wake/background', ({ body }) => {
    const b = z.object({ on: z.boolean(), sensitivity: z.enum(['low', 'normal', 'high']).optional(), clapsOnly: z.boolean().optional() }).parse(body);
    return app.wakeListener.set(b.on, b.sensitivity, b.clapsOnly);
  });
  r.post('/api/wake/stream', ({ raw, query }) => app.wakeListener.stream(raw ?? Buffer.alloc(0), Number(query.get('rate')), query.get('mic') ?? '', query.get('v') ?? ''), {
    rawBody: { maxBytes: 2 * 1024 * 1024 },
  });

  // ---- privacy: export & deletion ----
  r.get('/api/export', () => store.exportAll());
  r.delete('/api/data', async ({ query }) => {
    if (query.get('confirm') !== 'DELETE-ALL') throw new HttpError(400, 'Bevestig met ?confirm=DELETE-ALL');
    // Every part runs, also when another one fails: a half wipe would leave data behind without telling you.
    const parts: [string, () => unknown][] = [
      ['de database', () => store.wipe()],
      ['bestanden', () => app.blobs.wipe()],
      ["video's", () => app.video.wipe()],
      ['media', () => app.assets.wipe()],
      ['schermbeelden', () => app.screen.wipe()],
      ['Graphify-gegevens', () => app.graphify.wipe()],
      ['eigen skills', () => app.skills.wipeLocal()],
    ];
    const failed: string[] = [];
    for (const [name, wipe] of parts) {
      try {
        await wipe();
      } catch {
        failed.push(name);
      }
    }
    // The sign-ins last. Your computer forgets them in any case; revoking them needs the other side to answer.
    const notes: string[] = [];
    const signIns: [string, { disconnect(): Promise<void>; status(): object } | undefined, () => boolean][] = [
      ['Graphify', app.graphifyOAuth, () => !!app.graphifyOAuth?.status().connected],
      ['YouTube', app.youtubeOAuth, () => !!app.youtubeOAuth?.status().signedIn],
    ];
    for (const [name, oauth, still] of signIns) {
      try {
        await oauth?.disconnect();
      } catch {
        if (still()) failed.push(`de ${name}-login`);
        else notes.push(`De ${name}-login is van deze computer verwijderd, maar ${name} was niet bereikbaar om hem ook daar in te trekken. Dat kun je zelf doen in je ${name}-account.`);
      }
    }
    if (failed.length) throw new HttpError(409, `Niet alles is verwijderd. Dit staat er nog: ${failed.join(', ')}. Probeer het opnieuw.`);
    return { deleted: true, notes };
  });

  // Every route above passes here first: paid work shows its costs before anything starts.
  r.around = costGate(app);
  return r;
}

