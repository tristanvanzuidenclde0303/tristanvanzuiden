import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newId, type ApprovalStorePort, type VideoJobsPort } from '@sbos/agent-core';
import { operationsFor, validateEdits, type VideoProvider, type VideoRenderRequest } from '@sbos/providers';
import {
  type RenderLayer,
  VIDEO_OPERATION_LABELS,
  type DataOrigin,
  type VideoAsset,
  type VideoEditSpec,
  type VideoJob,
  type VideoJobKind,
  type VideoProject,
  pipelineSteps,
} from '@sbos/types';
import type { BlobStore } from '../store/BlobStore';
import type { BrainStore } from '../store/BrainStore';

export const VIDEO_COLLECTIONS = { assets: 'video_assets', projects: 'video_projects', jobs: 'video_jobs' } as const;

const ACTIVE = new Set(['queued', 'processing']);

export class VideoError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 415 = 400,
  ) {
    super(message);
    this.name = 'VideoError';
  }
}

export interface VideoServiceDeps {
  store: BrainStore;
  blobs: BlobStore;
  provider: VideoProvider;
  approvals: ApprovalStorePort;
  now: () => Date;
  demo: boolean;
  /** Where render jobs get a private temp folder. */
  workRoot?: string;
  pollMs?: number;
}

/**
 * Uploaded videos, edit plans and render jobs. Jobs are stored here, not at the
 * provider, so their state survives a restart. A render only starts through
 * start(), which the video.render tool calls after you approve it.
 */
export class VideoService implements VideoJobsPort {
  private timer?: ReturnType<typeof setInterval>;
  private ticking = false;
  private readonly workDirs = new Map<string, string>();

  constructor(private readonly deps: VideoServiceDeps) {
    this.recover();
  }

  private get origin(): DataOrigin {
    return this.deps.demo ? 'demo' : 'user';
  }
  private nowIso() {
    return this.deps.now().toISOString();
  }

  // ---- assets ----
  listAssets(): VideoAsset[] {
    return this.deps.store.listDocuments<VideoAsset>(VIDEO_COLLECTIONS.assets, 1000);
  }
  getAsset(id: string): VideoAsset | undefined {
    return this.deps.store.getDocument<VideoAsset>(VIDEO_COLLECTIONS.assets, id);
  }
  addAsset(meta: Omit<VideoAsset, 'id' | 'createdAt' | 'origin'> & { origin?: DataOrigin }): VideoAsset {
    return this.deps.store.putDocument<VideoAsset>(VIDEO_COLLECTIONS.assets, { ...meta, id: newId('vas'), origin: meta.origin ?? this.origin, createdAt: this.nowIso() });
  }
  deleteAsset(id: string): void {
    const asset = this.getAsset(id);
    if (!asset) throw new VideoError('Bestand bestaat niet.', 404);
    const usedBy = this.listProjects().find((p) => p.assetId === id);
    if (usedBy) throw new VideoError(`Dit bestand hoort bij het videoproject "${usedBy.title}". Verwijder eerst dat project.`, 409);
    this.deps.store.deleteDocument(VIDEO_COLLECTIONS.assets, id);
    if (!this.listAssets().some((a) => a.sha256 === asset.sha256)) this.deps.blobs.delete(asset.sha256);
  }

  // ---- projects ----
  listProjects(): VideoProject[] {
    return this.deps.store.listDocuments<VideoProject>(VIDEO_COLLECTIONS.projects, 500);
  }
  getProject(id: string): VideoProject | undefined {
    return this.deps.store.getDocument<VideoProject>(VIDEO_COLLECTIONS.projects, id);
  }
  createProject(input: { assetId: string; title?: string; contentDraftId?: string }): VideoProject {
    const asset = this.getAsset(input.assetId);
    if (!asset || asset.role !== 'upload') throw new VideoError('Kies een geüploade video.', 404);
    const at = this.nowIso();
    return this.deps.store.putDocument<VideoProject>(VIDEO_COLLECTIONS.projects, {
      id: newId('vpr'),
      title: input.title?.trim() || asset.name.replace(/\.[^.]+$/, ''),
      assetId: asset.id,
      edits: { aspect: 'original' },
      contentDraftId: input.contentDraftId,
      history: [{ at, text: `Project gemaakt van ${asset.name}` }],
      createdAt: at,
      updatedAt: at,
    });
  }
  updateProject(id: string, patch: Partial<Pick<VideoProject, 'title' | 'edits' | 'thumbnailAt' | 'hooks' | 'caption' | 'description' | 'contentDraftId'>>): VideoProject {
    const project = this.getProject(id);
    if (!project) throw new VideoError('Videoproject bestaat niet.', 404);
    const next = { ...project, ...patch, updatedAt: this.nowIso() };
    const problem = validateEdits(next.edits, this.getAsset(project.assetId)?.durationSec);
    if (problem) throw new VideoError(problem);
    return this.deps.store.putDocument<VideoProject>(VIDEO_COLLECTIONS.projects, next);
  }

  /** The Content Pipeline of one project: ten steps, worked out from what exists. */
  pipeline(id: string) {
    const project = this.getProject(id);
    if (!project) throw new VideoError('Videoproject bestaat niet.', 404);
    return pipelineSteps(project, this.list());
  }

  /**
   * Your own marks in the pipeline. "Klaar om te publiceren" needs your approval and a finished render, and only
   * means you can publish it yourself: this app never publishes.
   */
  setStage(id: string, action: 'review' | 'approve' | 'reopen' | 'ready' | 'not_ready'): VideoProject {
    const project = this.getProject(id);
    if (!project) throw new VideoError('Videoproject bestaat niet.', 404);
    const steps = pipelineSteps(project, this.list());
    const done = (stage: string) => steps.find((s) => s.stage === stage)?.done;
    let patch: Partial<VideoProject>;
    let text: string;
    switch (action) {
      case 'review':
        patch = { review: 'in_review' };
        text = 'Ter review gezet';
        break;
      case 'approve':
        if (!done('exported') && !done('clips') && !done('fragments')) throw new VideoError('Kies eerst wat er in de video komt.', 409);
        patch = { review: 'approved' };
        text = 'Door jou goedgekeurd';
        break;
      case 'reopen':
        patch = { review: undefined, readyToPublishAt: undefined };
        text = 'Teruggezet om aan te passen';
        break;
      case 'ready':
        if (project.review !== 'approved') throw new VideoError('Keur de video eerst goed.', 409);
        if (!done('exported')) throw new VideoError('Er is nog geen voltooide render. Exporteer de video eerst.', 409);
        patch = { readyToPublishAt: this.nowIso() };
        text = 'Klaar gezet om handmatig te publiceren';
        break;
      case 'not_ready':
        patch = { readyToPublishAt: undefined };
        text = 'Niet meer klaar om te publiceren';
        break;
    }
    return this.log({ ...project, ...patch, updatedAt: this.nowIso() }, text);
  }

  private log(project: VideoProject, text: string): VideoProject {
    const history = [...(project.history ?? []), { at: this.nowIso(), text }].slice(-60);
    return this.deps.store.putDocument<VideoProject>(VIDEO_COLLECTIONS.projects, { ...project, history });
  }

  private logFor(job: VideoJob, text: string): void {
    const project = job.projectId ? this.getProject(job.projectId) : undefined;
    if (project) this.log(project, text);
  }
  deleteProject(id: string): void {
    if (!this.getProject(id)) throw new VideoError('Videoproject bestaat niet.', 404);
    if (this.list().some((j) => j.projectId === id && ACTIVE.has(j.status))) throw new VideoError('Er loopt nog een render voor dit project.', 409);
    this.deps.store.deleteDocument(VIDEO_COLLECTIONS.projects, id);
  }
  async saveSuggestion(projectId: string, field: 'hooks' | 'caption' | 'description', text: string): Promise<void> {
    if (this.getProject(projectId)) this.updateProject(projectId, { [field]: text });
  }

  // ---- jobs ----
  async get(id: string): Promise<VideoJob | undefined> {
    return this.deps.store.getDocument<VideoJob>(VIDEO_COLLECTIONS.jobs, id);
  }
  list(): VideoJob[] {
    return this.deps.store.listDocuments<VideoJob>(VIDEO_COLLECTIONS.jobs, 500);
  }
  private save(job: VideoJob): VideoJob {
    return this.deps.store.putDocument<VideoJob>(VIDEO_COLLECTIONS.jobs, { ...job, updatedAt: this.nowIso() });
  }

  /** A draft job: nothing runs until it is approved. */
  createJob(input: { projectId?: string; kind: VideoJobKind; prompt?: string; durationSec?: number; layers?: RenderLayer[]; designWidth?: number }): VideoJob {
    const { provider } = this.deps;
    let title: string;
    let spec: VideoJob['spec'];
    let inputAssetId: string | undefined;
    if (input.kind === 'generate') {
      if (!input.prompt?.trim()) throw new VideoError('Beschrijf welke video je wilt laten genereren.');
      title = `AI-video: ${input.prompt.trim().slice(0, 60)}`;
      spec = { prompt: input.prompt.trim(), durationSec: input.durationSec };
    } else {
      const project = input.projectId ? this.getProject(input.projectId) : undefined;
      if (!project) throw new VideoError('Videoproject bestaat niet.', 404);
      const asset = this.getAsset(project.assetId);
      if (!asset) throw new VideoError('De video van dit project bestaat niet meer.', 404);
      const problem = validateEdits(project.edits, asset.durationSec);
      if (problem) throw new VideoError(problem);
      if (input.kind === 'thumbnail' && project.thumbnailAt === undefined) throw new VideoError('Kies eerst een moment voor de thumbnail.');
      inputAssetId = asset.id;
      const layers = this.checkLayers(input.kind, project.edits, input.layers ?? []);
      const drawn = layers.length ? { layers, designWidth: input.designWidth } : {};
      spec =
        input.kind === 'thumbnail'
          ? { thumbnailAt: project.thumbnailAt, edits: { aspect: project.edits.aspect, focusX: project.edits.focusX, focusY: project.edits.focusY }, ...drawn }
          : { edits: structuredClone(project.edits) as VideoEditSpec, ...drawn };
      title = `${input.kind === 'thumbnail' ? 'Thumbnail' : 'Render'}: ${project.title}`;
    }
    const operations = operationsFor(input.kind, spec, provider.external);
    const missing = operations.filter((op) => !provider.supports.includes(op));
    if (missing.length || provider.supports.length === 0) {
      throw new VideoError(
        provider.id === 'none'
          ? 'Er is geen videoprovider ingesteld. Zet VIDEO_PROVIDER=ffmpeg (lokaal) of VIDEO_PROVIDER=http in .env.'
          : `De videoprovider "${provider.id}" kan dit niet: ${missing.map((m) => VIDEO_OPERATION_LABELS[m].toLowerCase()).join(', ')}.`,
        409,
      );
    }
    const at = this.nowIso();
    return this.save({
      id: newId('vjb'),
      kind: input.kind,
      title,
      projectId: input.projectId,
      inputAssetId,
      provider: provider.id,
      operations,
      spec,
      status: 'draft',
      progress: 0,
      external: provider.external,
      demo: provider.demo,
      outputAssetIds: [],
      createdAt: at,
      updatedAt: at,
    });
  }

  /**
   * Layers are PNGs the dashboard drew and uploaded: each must exist. Burned-in subtitles need their drawn lines;
   * a separate subtitle track does not use them. A thumbnail keeps only the text marked for the thumbnail.
   */
  private checkLayers(kind: VideoJobKind, edits: VideoEditSpec, layers: RenderLayer[]): RenderLayer[] {
    const missing = layers.find((l) => !this.deps.blobs.has(l.sha256));
    if (missing) throw new VideoError('Een tekstlaag of ondertitelregel is niet (meer) opgeslagen. Zet de render opnieuw klaar.', 409);
    if (kind === 'thumbnail') return layers.filter((l) => l.kind === 'text' && l.onThumbnail);
    const burn = edits.subtitles?.burnIn && edits.subtitles.cues.length > 0;
    const kept = layers.filter((l) => l.kind === 'text' || burn);
    if (burn && !kept.some((l) => l.kind === 'subtitle')) throw new VideoError('Voor ingebrande ondertitels moeten de regels eerst getekend worden. Zet de render klaar vanuit Video Studio.', 400);
    return kept;
  }

  /** Store a PNG layer drawn by the dashboard. */
  addLayer(data: Buffer): { sha256: string } {
    const png = data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (!png) throw new VideoError('Een laag moet een PNG-afbeelding zijn.', 415);
    return { sha256: this.deps.blobs.put(data) };
  }

  /** Jobs waiting on the Approval Center follow its decision (a rejection goes back to draft, with the reason). */
  async syncApprovals(): Promise<void> {
    for (const job of this.list().filter((j) => j.status === 'awaiting_approval' && j.approvalId)) {
      const approval = await this.deps.approvals.get(job.approvalId!);
      if (!approval) this.backToDraft(job.id, 'De goedkeuring bestaat niet meer.');
      else if (approval.status === 'rejected') this.backToDraft(job.id, `Afgewezen${approval.decisionNote ? `: ${approval.decisionNote}` : '.'}`);
      else if (approval.status === 'failed' && (await this.get(job.id))?.status === 'awaiting_approval') this.save({ ...job, status: 'failed', error: approval.error, finishedAt: this.nowIso() });
    }
  }

  markAwaitingApproval(id: string, approvalId: string): VideoJob {
    const job = this.require(id);
    return this.save({ ...job, status: 'awaiting_approval', approvalId, error: undefined });
  }

  /** Back to draft after a rejection or a failed request. */
  backToDraft(id: string, error?: string): VideoJob {
    const job = this.require(id);
    return this.save({ ...job, status: 'draft', approvalId: undefined, error });
  }

  private require(id: string): VideoJob {
    const job = this.deps.store.getDocument<VideoJob>(VIDEO_COLLECTIONS.jobs, id);
    if (!job) throw new VideoError('Renderjob bestaat niet.', 404);
    return job;
  }

  private request(job: VideoJob): Omit<VideoRenderRequest, 'workDir'> {
    const asset = job.inputAssetId ? this.getAsset(job.inputAssetId) : undefined;
    return {
      jobId: job.id,
      kind: job.kind,
      spec: job.spec,
      input: asset ? { asset, path: this.deps.blobs.pathOf(asset.sha256) ?? `(in geheugen) ${asset.name}` } : undefined,
    };
  }

  async describe(id: string): Promise<string> {
    const job = this.require(id);
    const { provider } = this.deps;
    const asset = job.inputAssetId ? this.getAsset(job.inputAssetId) : undefined;
    const e = job.spec.edits;
    const lines = [
      `Provider: ${provider.id}${provider.demo ? ' (DEMO DATA)' : ''}`,
      `Wat: ${job.operations.map((o) => VIDEO_OPERATION_LABELS[o]).join(', ') || 'kopie in mp4'}`,
      asset ? `Bron: ${asset.name} (${(asset.size / 1024 / 1024).toFixed(1)} MB)` : undefined,
      e?.clips?.length ? `Clips: ${e.clips.map((c) => `${fmt(c.start)}–${fmt(c.end)}`).join(', ')}` : e?.trim ? `Trim: ${fmt(e.trim.start)}–${fmt(e.trim.end)}` : undefined,
      e && e.aspect !== 'original' ? `Beeldformaat: ${e.aspect}` : undefined,
      e?.clips?.length && e.clipMode === 'separate' ? `Elke clip wordt een aparte video (${e.clips.length} bestanden)` : undefined,
      e?.subtitles?.cues.length && job.kind === 'edit' ? `Ondertitels: ${e.subtitles.cues.length === 1 ? '1 regel' : `${e.subtitles.cues.length} regels`}, ${e.subtitles.burnIn ? 'ingebrand in het beeld' : 'als apart ondertitelspoor'}` : undefined,
      job.spec.layers?.some((l) => l.kind === 'text') ? `Tekstlagen: ${job.spec.layers.filter((l) => l.kind === 'text').length}` : undefined,
      job.spec.thumbnailAt !== undefined ? `Thumbnail op ${fmt(job.spec.thumbnailAt)}` : undefined,
      job.spec.prompt ? `Prompt: ${job.spec.prompt}` : undefined,
      '',
      `Wat naar buiten gaat: ${provider.describeTransfer(this.request(job))}`,
    ];
    return lines.filter((l) => l !== undefined).join('\n');
  }

  /** Called by the video.render tool, only after approval. */
  async start(id: string): Promise<VideoJob> {
    const job = this.require(id);
    if (job.status !== 'awaiting_approval' && job.status !== 'draft') throw new Error(`Deze render heeft al status "${job.status}".`);
    const workDir = mkdtempSync(join(this.deps.workRoot ?? tmpdir(), 'sbos-video-'));
    const req = this.request(job);
    req.layers = (job.spec.layers ?? []).map((l, i) => {
      let path = this.deps.blobs.pathOf(l.sha256);
      if (!path) {
        const bytes = this.deps.blobs.get(l.sha256);
        if (!bytes) throw new Error('Een tekstlaag of ondertitelregel staat niet meer op schijf. Zet de render opnieuw klaar.');
        path = join(workDir, `layer-${i}.png`);
        writeFileSync(path, bytes, { mode: 0o600 });
      }
      return { ...l, path };
    });
    if (req.input && !this.deps.blobs.pathOf(req.input.asset.sha256)) {
      const bytes = this.deps.blobs.get(req.input.asset.sha256);
      if (!bytes) throw new Error('De video staat niet meer op schijf.');
      const path = join(workDir, 'input');
      writeFileSync(path, bytes, { mode: 0o600 });
      req.input = { ...req.input, path };
    }
    try {
      const { providerJobId } = await this.deps.provider.start({ ...req, workDir });
      this.workDirs.set(job.id, workDir);
      const saved = this.save({ ...job, status: 'queued', providerJobId, startedAt: this.nowIso(), error: undefined });
      this.ensureTicker();
      return saved;
    } catch (err) {
      rmSync(workDir, { recursive: true, force: true });
      const error = err instanceof Error ? err.message : String(err);
      this.save({ ...job, status: 'failed', error, finishedAt: this.nowIso() });
      throw err;
    }
  }

  async cancel(id: string): Promise<VideoJob> {
    const job = this.require(id);
    if (!ACTIVE.has(job.status)) throw new VideoError('Alleen een lopende render kun je annuleren.', 409);
    if (job.providerJobId) await this.deps.provider.cancel?.(job.providerJobId);
    this.cleanup(job.id);
    this.logFor(job, `${job.kind === 'thumbnail' ? 'Thumbnail' : 'Render'} geannuleerd`);
    return this.save({ ...job, status: 'cancelled', error: 'Geannuleerd door jou.', finishedAt: this.nowIso() });
  }

  deleteJob(id: string): void {
    const job = this.require(id);
    if (ACTIVE.has(job.status)) throw new VideoError('Annuleer de render eerst.', 409);
    if (job.status === 'awaiting_approval') throw new VideoError('Deze render wacht op goedkeuring. Wijs hem eerst af in het Approval Center.', 409);
    this.deps.store.deleteDocument(VIDEO_COLLECTIONS.jobs, id);
    // Layer images belong to this job only, unless another job or a file uses the same bytes.
    const used = new Set([...this.list().flatMap((j) => (j.spec.layers ?? []).map((l) => l.sha256)), ...this.listAssets().map((a) => a.sha256)]);
    for (const l of job.spec.layers ?? []) if (!used.has(l.sha256)) this.deps.blobs.delete(l.sha256);
  }

  /** Checks running jobs once; stores outputs of finished jobs. */
  async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      for (const listed of this.list().filter((j) => ACTIVE.has(j.status) && j.providerJobId)) {
        let state: Awaited<ReturnType<VideoProvider['poll']>>;
        try {
          state = await this.deps.provider.poll(listed.providerJobId!);
        } catch {
          continue; // network hiccup at a hosted provider: try again on the next tick
        }
        // Cancelled while we waited for the provider: keep "geannuleerd".
        const job = await this.get(listed.id);
        if (!job || !ACTIVE.has(job.status)) continue;
        const what = job.kind === 'thumbnail' ? 'Thumbnail' : 'Render';
        if (state.state === 'completed') {
          try {
            const outputs = await this.storeOutputs(job, state.outputs ?? []);
            // Never "voltooid" without a result: a run that wrote no file has failed.
            if (outputs.length === 0 && !state.outputUrl) throw new Error('de provider leverde geen bestand op.');
            this.save({ ...job, status: 'completed', progress: 100, outputAssetIds: outputs.map((a) => a.id), outputUrl: state.outputUrl, finishedAt: this.nowIso() });
            this.logFor(job, `${what} voltooid`);
          } catch (err) {
            this.save({ ...job, status: 'failed', error: `Render mislukt: ${err instanceof Error ? err.message : String(err)}`, finishedAt: this.nowIso() });
            this.logFor(job, `${what} mislukt`);
          }
          this.cleanup(job.id);
        } else if (state.state === 'failed') {
          this.save({ ...job, status: 'failed', progress: state.progress, error: state.error ?? 'Onbekende fout bij de provider.', finishedAt: this.nowIso() });
          this.logFor(job, `${what} mislukt`);
          this.cleanup(job.id);
        } else if (state.state !== job.status || state.progress !== job.progress) {
          this.save({ ...job, status: state.state, progress: state.progress });
        }
      }
    } finally {
      this.ticking = false;
      if (!this.list().some((j) => ACTIVE.has(j.status))) this.stop();
    }
  }

  private async storeOutputs(job: VideoJob, outputs: NonNullable<Awaited<ReturnType<VideoProvider['poll']>>['outputs']>): Promise<VideoAsset[]> {
    const { blobs, provider } = this.deps;
    const stored: VideoAsset[] = [];
    for (const out of outputs) {
      let data: Buffer | undefined;
      if (out.path) data = readFileSync(out.path);
      else if (out.url && provider.download) data = await provider.download(out.url);
      if (!data) continue;
      const sha256 = blobs.put(data);
      stored.push(this.addAsset({ name: out.name, mime: out.mime, size: data.length, sha256, role: out.role, jobId: job.id, origin: provider.external ? 'external' : this.origin }));
    }
    return stored;
  }

  private cleanup(jobId: string): void {
    const dir = this.workDirs.get(jobId);
    if (dir) rmSync(dir, { recursive: true, force: true });
    this.workDirs.delete(jobId);
  }

  private ensureTicker(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.deps.pollMs ?? 1500);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /**
   * After a restart: local renders (ffmpeg, demo) were stopped with the app, so
   * they are marked failed. Hosted renders keep running; polling resumes.
   */
  private recover(): void {
    for (const job of this.list().filter((j) => ACTIVE.has(j.status))) {
      if (job.external && job.providerJobId) continue;
      this.save({ ...job, status: 'failed', error: 'Onderbroken: de app is herstart tijdens het renderen. Vraag de render opnieuw aan.', finishedAt: this.nowIso() });
    }
    if (this.list().some((j) => ACTIVE.has(j.status))) this.ensureTicker();
  }

  /** Remove everything (Settings → Alles wissen). Documents are wiped by the store. */
  wipe(): void {
    this.stop();
    for (const dir of this.workDirs.values()) rmSync(dir, { recursive: true, force: true });
    this.workDirs.clear();
    this.deps.blobs.wipe();
  }
}

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}
