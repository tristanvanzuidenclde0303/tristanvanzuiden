import { createHash } from 'node:crypto';
import type { ApprovalRequest, PlannedVideo, PromptRecord, ReleasePart, ToolResult, VideoAsset, YouTubeRelease } from '@sbos/types';
import { RELEASE_PARTS } from '@sbos/types';
import type { YouTubeChannelApi } from '@sbos/providers';
import { newId, type YouTubeReleasePort } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { YouTubeError } from './youtube';
import { PLAN } from './youtubePlan';
import type { YouTubeFactoryService } from './youtubeFactory';

export const RELEASES = 'youtube_releases';

const PART_LABEL: Record<ReleasePart, string> = { title: 'Titel', description: 'Beschrijving', thumbnail: 'Thumbnail', video: 'Video' };

interface Deps {
  store: BrainStore;
  now: () => Date;
  execute: (tool: 'youtube.approve_part' | 'youtube.upload' | 'youtube.publish', input: unknown, rationale: string) => Promise<ToolResult>;
  approval: (id: string) => Promise<ApprovalRequest | undefined>;
  reject: (id: string, note: string) => Promise<unknown>;
  api: () => YouTubeChannelApi | undefined;
  canUpload: () => boolean;
  canPublish: () => boolean;
  asset: (id: string) => VideoAsset | undefined;
  /** A file on disk with the asset's bytes (the stored file, or a temporary copy). */
  filePath: (asset: VideoAsset) => { path: string; cleanup?: () => void };
  factory: () => YouTubeFactoryService;
}

export type ReleaseInput = Partial<Pick<YouTubeRelease, 'title' | 'description' | 'tags' | 'videoAssetId' | 'thumbnailAssetId' | 'thumbnailConcept' | 'isShort' | 'planId'>>;

const fresh = (): YouTubeRelease['parts'] => ({ title: { status: 'draft' }, description: { status: 'draft' }, thumbnail: { status: 'draft' }, video: { status: 'draft' } });
const when = (iso: string) => new Date(iso).toLocaleString('nl-NL', { dateStyle: 'full', timeStyle: 'short' });
const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 32);

/**
 * One YouTube video, ready to go: title, description, thumbnail and video, each approved on its own in the
 * Approval Center. Changing a part after approval needs a new approval. Uploading is a separate approval:
 * private, or private until a moment you planned. Making a private video public is one more approval.
 */
export class YouTubeReleaseService implements YouTubeReleasePort {
  constructor(private readonly deps: Deps) {}

  /** Fingerprint of one part: what you approve is exactly what is uploaded. */
  hashOf(r: YouTubeRelease, part: ReleasePart): string {
    switch (part) {
      case 'title':
        return sha(`t:${r.title}`);
      case 'description':
        return sha(`d:${r.description}\n${r.tags.join(',')}`);
      case 'thumbnail': {
        const a = r.thumbnailAssetId ? this.deps.asset(r.thumbnailAssetId) : undefined;
        return sha(`th:${a?.sha256 ?? ''}:${r.thumbnailConcept ?? ''}`);
      }
      case 'video': {
        const a = r.videoAssetId ? this.deps.asset(r.videoAssetId) : undefined;
        return sha(`v:${a?.sha256 ?? ''}:${r.isShort}`);
      }
    }
  }

  private uploadHash(r: YouTubeRelease): string {
    return sha([...RELEASE_PARTS.map((p) => this.hashOf(r, p)), ...(r.publishAt ? [`at:${r.publishAt}`] : [])].join('|'));
  }

  private save(r: YouTubeRelease): YouTubeRelease {
    return this.deps.store.putDocument<YouTubeRelease>(RELEASES, { ...r, updatedAt: this.deps.now().toISOString() });
  }

  private raw(id: string): YouTubeRelease {
    const r = this.deps.store.getDocument<YouTubeRelease>(RELEASES, id);
    if (!r) throw new YouTubeError('Deze video-release bestaat niet (meer).', 404);
    return r;
  }

  /** Takes over decisions made in the Approval Center (rejections, failures). */
  private async sync(r: YouTubeRelease): Promise<YouTubeRelease> {
    let changed = false;
    const parts = { ...r.parts };
    for (const p of RELEASE_PARTS) {
      const s = parts[p];
      if (s.status !== 'pending' || !s.approvalId) continue;
      const a = await this.deps.approval(s.approvalId);
      if (!a || a.status === 'rejected' || a.status === 'failed') {
        parts[p] = { status: a?.status === 'rejected' ? 'rejected' : 'draft', decidedAt: a?.decidedAt };
        changed = true;
      }
    }
    let upload = r.upload;
    if (upload?.status === 'pending' && upload.approvalId) {
      const a = await this.deps.approval(upload.approvalId);
      if (!a || a.status === 'rejected') {
        upload = undefined;
        changed = true;
      } else if (a.status === 'failed') {
        upload = { ...upload, status: 'failed', error: a.error };
        changed = true;
      }
    }
    let publish = r.publish;
    if (publish?.status === 'pending' && publish.approvalId) {
      const a = await this.deps.approval(publish.approvalId);
      if (!a || a.status === 'rejected' || a.status === 'failed') {
        publish = a?.status === 'failed' ? { ...publish, status: 'failed', error: a.error } : undefined;
        changed = true;
      }
    }
    return changed ? this.save({ ...r, parts, upload, publish }) : r;
  }

  async list(): Promise<YouTubeRelease[]> {
    const all = this.deps.store.listDocuments<YouTubeRelease>(RELEASES, 500);
    const synced = await Promise.all(all.map((r) => this.sync(r)));
    return synced.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<YouTubeRelease> {
    return this.sync(this.raw(id));
  }

  create(input: ReleaseInput & { from?: YouTubeRelease['from']; sources?: YouTubeRelease['sources']; prompts?: PromptRecord[] }): YouTubeRelease {
    const now = this.deps.now().toISOString();
    this.checkAssets(input);
    const release = this.deps.store.putDocument<YouTubeRelease>(RELEASES, {
      id: newId('yrl'),
      title: (input.title ?? '').trim().slice(0, 100),
      description: (input.description ?? '').slice(0, 5000),
      tags: input.tags ?? [],
      videoAssetId: input.videoAssetId,
      thumbnailAssetId: input.thumbnailAssetId,
      thumbnailConcept: input.thumbnailConcept,
      isShort: input.isShort ?? false,
      parts: fresh(),
      from: input.from,
      sources: input.sources ?? [],
      prompts: input.prompts ?? [],
      planId: input.planId,
      createdAt: now,
      updatedAt: now,
    });
    if (input.planId) this.linkPlan(input.planId, { releaseId: release.id });
    return release;
  }

  /** From a Shorts Factory variant: its title, description, hashtags and thumbnail idea, with the prompts used. */
  fromVariant(packageId: string, index: number, planId?: string): YouTubeRelease {
    const p = this.deps.factory().getPackage(packageId);
    const v = p.variants[index];
    if (!v) throw new YouTubeError('Deze variant bestaat niet.', 404);
    return this.create({
      title: v.title,
      description: v.description,
      tags: v.hashtags.map((h) => h.replace(/^#/, '')),
      thumbnailConcept: [v.thumbnail.text, v.thumbnail.composition, v.thumbnail.colors].filter(Boolean).join(' · '),
      isShort: true,
      planId,
      from: { kind: 'package', id: p.id, variant: index, label: `${p.idea} — ${v.label}` },
      sources: [...p.sources.map((s) => ({ label: s.label, detail: s.kind })), { label: `Shorts-pakket "${p.idea}"`, detail: `variant ${index + 1}: ${v.label}` }],
      prompts: p.prompts,
    });
  }

  /** From a repurposed fragment: its title, the captions for YouTube when made, and the prompts used. */
  fromFragment(runId: string, index: number): YouTubeRelease {
    const run = this.deps.factory().getRun(runId);
    const f = run.fragments[index];
    if (!f) throw new YouTubeError('Dit fragment bestaat niet.', 404);
    return this.create({
      title: f.title,
      description: f.captions?.youtube ?? f.script.slice(0, 1000),
      isShort: true,
      from: { kind: 'repurpose', id: run.id, variant: index, label: `${run.title} — ${f.title}` },
      sources: [{ label: `Lange video "${run.title}"`, detail: f.start !== undefined ? `fragment ${Math.round(f.start)}–${Math.round(f.end ?? 0)} s` : 'fragment zonder tijden' }],
      prompts: run.prompts,
    });
  }

  private checkAssets(input: ReleaseInput) {
    if (input.videoAssetId) {
      const a = this.deps.asset(input.videoAssetId);
      if (!a || (a.role !== 'upload' && a.role !== 'render')) throw new YouTubeError('Kies een video uit Video Studio (een upload of een render).', 404);
    }
    if (input.thumbnailAssetId) {
      const a = this.deps.asset(input.thumbnailAssetId);
      if (!a || !/^image\/(jpeg|png)$/.test(a.mime)) throw new YouTubeError('Kies een thumbnail (jpg of png) uit Video Studio.', 404);
    }
  }

  /** Your edits. A part that changes loses its approval; a pending request for it is withdrawn. */
  async update(id: string, patch: ReleaseInput): Promise<YouTubeRelease> {
    const r = await this.get(id);
    if (r.upload?.status === 'uploading' || r.upload?.status === 'done') throw new YouTubeError('Deze video is al geüpload. Wijzig hem verder in YouTube Studio.', 409);
    this.checkAssets(patch);
    const next: YouTubeRelease = {
      ...r,
      ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 100) } : {}),
      ...(patch.description !== undefined ? { description: patch.description.slice(0, 5000) } : {}),
      ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
      ...(patch.videoAssetId !== undefined ? { videoAssetId: patch.videoAssetId || undefined } : {}),
      ...(patch.thumbnailAssetId !== undefined ? { thumbnailAssetId: patch.thumbnailAssetId || undefined } : {}),
      ...(patch.thumbnailConcept !== undefined ? { thumbnailConcept: patch.thumbnailConcept || undefined } : {}),
      ...(patch.isShort !== undefined ? { isShort: patch.isShort } : {}),
    };
    const parts = { ...r.parts };
    for (const p of RELEASE_PARTS) {
      if (this.hashOf(next, p) === this.hashOf(r, p)) continue;
      if (parts[p].status === 'pending' && parts[p].approvalId) await this.deps.reject(parts[p].approvalId!, 'Ingetrokken: dit onderdeel is daarna gewijzigd.').catch(() => undefined);
      parts[p] = { status: 'draft' };
    }
    let upload = r.upload;
    if (upload?.status === 'pending' && upload.approvalId && RELEASE_PARTS.some((p) => parts[p].status !== 'approved')) {
      await this.deps.reject(upload.approvalId, 'Ingetrokken: een onderdeel is gewijzigd.').catch(() => undefined);
      upload = undefined;
    }
    return this.save({ ...next, parts, upload });
  }

  async remove(id: string) {
    const r = this.raw(id);
    if (r.upload?.status === 'uploading') throw new YouTubeError('Deze video wordt nu geüpload.', 409);
    for (const p of RELEASE_PARTS) if (r.parts[p].status === 'pending' && r.parts[p].approvalId) await this.deps.reject(r.parts[p].approvalId!, 'Ingetrokken: release verwijderd.').catch(() => undefined);
    if (r.upload?.status === 'pending' && r.upload.approvalId) await this.deps.reject(r.upload.approvalId, 'Ingetrokken: release verwijderd.').catch(() => undefined);
    if (r.publish?.status === 'pending' && r.publish.approvalId) await this.deps.reject(r.publish.approvalId, 'Ingetrokken: release verwijderd.').catch(() => undefined);
    if (r.planId) this.linkPlan(r.planId, { releaseId: undefined });
    return { deleted: this.deps.store.deleteDocument(RELEASES, id) };
  }

  private missing(r: YouTubeRelease, part: ReleasePart): string | undefined {
    if (part === 'title' && !r.title.trim()) return 'Er is nog geen titel.';
    if (part === 'description' && !r.description.trim()) return 'Er is nog geen beschrijving.';
    if (part === 'thumbnail' && !r.thumbnailAssetId && !r.thumbnailConcept) return 'Kies een thumbnail-afbeelding of schrijf een thumbnail-idee.';
    if (part === 'video' && !r.videoAssetId) return 'Kies eerst de video uit Video Studio.';
    return undefined;
  }

  /** Sends parts to the Approval Center, one request per part. */
  async request(id: string, parts: ReleasePart[]): Promise<YouTubeRelease> {
    let r = await this.get(id);
    if (r.upload?.status === 'done') throw new YouTubeError('Deze video is al geüpload.', 409);
    const problems = parts.map((p) => [p, this.missing(r, p)] as const).filter(([, m]) => m);
    if (problems.length) throw new YouTubeError(problems.map(([p, m]) => `${PART_LABEL[p]}: ${m}`).join(' '), 422);
    for (const part of parts) {
      const s = r.parts[part];
      const hash = this.hashOf(r, part);
      if (s.status === 'pending' || (s.status === 'approved' && s.approvedHash === hash)) continue;
      const res = await this.deps.execute('youtube.approve_part', { releaseId: r.id, part, hash }, `Je vroeg om de ${PART_LABEL[part].toLowerCase()} van "${r.title || 'deze video'}" goed te keuren.`);
      if (res.status !== 'pending_approval') throw new YouTubeError(res.status === 'error' ? res.error : 'Onverwacht antwoord.', 400);
      r = { ...r, parts: { ...r.parts, [part]: { status: 'pending', approvalId: res.approvalId } } };
    }
    return this.save(r);
  }

  /** The upload request. Only possible when all four parts are approved as they are now. publishAt = planned moment. */
  async requestUpload(id: string, publishAt?: string): Promise<YouTubeRelease> {
    const r: YouTubeRelease = { ...(await this.get(id)), publishAt: publishAt ? this.moment(publishAt) : undefined };
    if (r.upload?.status === 'done') throw new YouTubeError('Deze video is al geüpload.', 409);
    if (r.upload?.status === 'pending' || r.upload?.status === 'uploading') throw new YouTubeError('De upload wacht al op je goedkeuring of loopt.', 409);
    const open = RELEASE_PARTS.filter((p) => r.parts[p].status !== 'approved' || r.parts[p].approvedHash !== this.hashOf(r, p));
    if (open.length) throw new YouTubeError(`Keur eerst goed: ${open.map((p) => PART_LABEL[p].toLowerCase()).join(', ')}.`, 409);
    if (!this.deps.api()) throw new YouTubeError('YouTube is niet verbonden. Log in met Google onder Kanaal.', 409);
    if (!this.deps.canUpload()) throw new YouTubeError('Uploads zijn nog niet toegestaan. Kies onder Kanaal "Uploads toestaan" en geef Google toestemming.', 409);
    this.save(r); // the approval reads the planned moment from here
    const res = await this.deps.execute('youtube.upload', { releaseId: r.id, hash: this.uploadHash(r) }, r.publishAt ? `Je vroeg om "${r.title}" te uploaden en gepland openbaar te maken op ${when(r.publishAt)}.` : `Je vroeg om "${r.title}" privé te uploaden naar je YouTube-kanaal.`);
    if (res.status !== 'pending_approval') throw new YouTubeError(res.status === 'error' ? res.error : 'Onverwacht antwoord.', 400);
    return this.save({ ...r, upload: { status: 'pending', approvalId: res.approvalId, privacy: 'private', publishAt: r.publishAt } });
  }

  /** YouTube publishes at once when the moment has passed, so it has to be clearly in the future. */
  private moment(iso: string): string {
    const t = Date.parse(iso);
    const now = this.deps.now().getTime();
    if (!Number.isFinite(t) || t < now + 30 * 60_000) throw new YouTubeError('Kies een moment dat minstens een half uur in de toekomst ligt.', 422);
    if (t > now + 365 * 86_400_000) throw new YouTubeError('Kies een moment binnen een jaar.', 422);
    return new Date(t).toISOString();
  }

  /** Asks to make the uploaded video public, after you looked at it on YouTube. */
  async requestPublish(id: string): Promise<YouTubeRelease> {
    const r = await this.get(id);
    if (r.upload?.status !== 'done' || !r.upload.videoId) throw new YouTubeError('Upload de video eerst privé en bekijk hem op YouTube.', 409);
    if (r.publish && r.publish.status !== 'failed') throw new YouTubeError(r.publish.status === 'done' ? 'Deze video is al openbaar.' : 'De publicatie wacht al op je goedkeuring.', 409);
    if (!this.deps.api()?.publish) throw new YouTubeError('YouTube is niet verbonden. Log in met Google onder Kanaal.', 409);
    if (!this.deps.canPublish()) throw new YouTubeError('Publiceren vanuit deze app is nog niet toegestaan. Kies onder Kanaal "Publiceren toestaan", of zet de video zelf openbaar in YouTube Studio.', 409);
    const res = await this.deps.execute('youtube.publish', { releaseId: r.id, videoId: r.upload.videoId }, `Je vroeg om "${r.title}" openbaar te maken.`);
    if (res.status !== 'pending_approval') throw new YouTubeError(res.status === 'error' ? res.error : 'Onverwacht antwoord.', 400);
    return this.save({ ...r, publish: { status: 'pending', approvalId: res.approvalId } });
  }

  private linkPlan(planId: string, patch: Partial<Pick<PlannedVideo, 'releaseId' | 'videoId'>>) {
    const p = this.deps.store.getDocument<PlannedVideo>(PLAN, planId);
    if (p) this.deps.store.putDocument<PlannedVideo>(PLAN, { ...p, ...patch, updatedAt: this.deps.now().toISOString() });
  }

  private sourcesText(r: YouTubeRelease): string {
    const src = r.sources.length ? r.sources.map((s) => `- ${s.label}${s.detail ? ` (${s.detail})` : ''}`).join('\n') : '- Geen (zelf geschreven)';
    const prompts = r.prompts.length ? r.prompts.map((p) => `- ${p.purpose} (${p.model})`).join('\n') : '- Geen AI gebruikt';
    return `\n\nBronnen:\n${src}\nAI-instructies (volledig te zien in YouTube Studio → Goedkeuring):\n${prompts}`;
  }

  // ---- Port for the tools (runs only after your approval) ----

  async describePart(releaseId: string, part: ReleasePart): Promise<{ preview: string; target: string }> {
    const r = this.raw(releaseId);
    const target = `YouTube-video "${r.title || 'zonder titel'}" — ${PART_LABEL[part].toLowerCase()}`;
    let body: string;
    if (part === 'title') body = `Titel (${r.title.length}/100 tekens):\n${r.title}`;
    else if (part === 'description') body = `Beschrijving:\n${r.description}${r.tags.length ? `\n\nTags: ${r.tags.join(', ')}` : ''}`;
    else if (part === 'thumbnail') {
      const a = r.thumbnailAssetId ? this.deps.asset(r.thumbnailAssetId) : undefined;
      body = `Thumbnail: ${a ? `afbeelding "${a.name}"${a.width ? ` (${a.width}×${a.height})` : ''}` : 'nog geen afbeelding, alleen het idee'}${r.thumbnailConcept ? `\nIdee: ${r.thumbnailConcept}` : ''}`;
    } else {
      const a = r.videoAssetId ? this.deps.asset(r.videoAssetId) : undefined;
      body = `Video: ${a ? `"${a.name}", ${(a.size / 1_048_576).toFixed(1)} MB${a.durationSec ? `, ${Math.round(a.durationSec)} s` : ''}${a.width ? `, ${a.width}×${a.height}` : ''}` : 'geen bestand'}\nSoort: ${r.isShort ? 'Short (verticaal)' : 'lange video'}`;
    }
    return { preview: `${body}${this.sourcesText(r)}\n\nNa goedkeuring wordt er niets geüpload; dat vraagt een aparte goedkeuring.`, target };
  }

  async approvePart(releaseId: string, part: ReleasePart, hash: string): Promise<YouTubeRelease> {
    const r = this.raw(releaseId);
    if (this.hashOf(r, part) !== hash) throw new Error(`De ${PART_LABEL[part].toLowerCase()} is gewijzigd sinds je dit aanvroeg. Vraag opnieuw goedkeuring.`);
    const at = this.deps.now().toISOString();
    return this.save({ ...r, parts: { ...r.parts, [part]: { status: 'approved', approvalId: r.parts[part].approvalId, approvedHash: hash, decidedAt: at } } });
  }

  async describeUpload(releaseId: string): Promise<{ preview: string; target: string; files: { path: string; change: string }[]; publishAt?: string }> {
    const r = this.raw(releaseId);
    const video = r.videoAssetId ? this.deps.asset(r.videoAssetId) : undefined;
    const thumb = r.thumbnailAssetId ? this.deps.asset(r.thumbnailAssetId) : undefined;
    const preview = [
      `Titel: ${r.title}`,
      `\nBeschrijving:\n${r.description}`,
      r.tags.length ? `\nTags: ${r.tags.join(', ')}` : '',
      `\nVideo: ${video?.name ?? '?'}${r.isShort ? ' (Short)' : ''}`,
      `Thumbnail: ${thumb ? thumb.name : 'geen afbeelding: YouTube kiest zelf een beeld'}`,
      r.publishAt ? `\nZichtbaarheid: PRIVÉ tot ${when(r.publishAt)}. Dan maakt YouTube de video vanzelf OPENBAAR.` : '\nZichtbaarheid: PRIVÉ. Alleen jij ziet de video. Openbaar maken vraagt daarna een aparte goedkeuring.',
    ].join('\n');
    return {
      preview,
      publishAt: r.publishAt ? when(r.publishAt) : undefined,
      target: `Je eigen YouTube-kanaal (${r.publishAt ? 'gepland' : 'privé'}): "${r.title}"`,
      files: [video && { path: video.name, change: 'wordt geüpload naar YouTube' }, thumb && { path: thumb.name, change: 'wordt de thumbnail' }].filter((x): x is { path: string; change: string } => !!x),
    };
  }

  async upload(releaseId: string, hash: string): Promise<YouTubeRelease> {
    const r = this.raw(releaseId);
    if (r.upload?.status === 'done') throw new Error('Deze video is al geüpload.');
    const open = RELEASE_PARTS.filter((p) => r.parts[p].status !== 'approved' || r.parts[p].approvedHash !== this.hashOf(r, p));
    if (open.length || this.uploadHash(r) !== hash) throw new Error('Er is iets gewijzigd sinds je dit goedkeurde. Keur de onderdelen opnieuw goed.');
    const api = this.deps.api();
    if (!api || api.demo) throw new Error(api?.demo ? 'In Demo Mode wordt er nooit iets geüpload.' : 'YouTube is niet verbonden. Log opnieuw in met Google.');
    if (!this.deps.canUpload()) throw new Error('Uploads zijn niet toegestaan door Google. Kies "Uploads toestaan".');
    const video = r.videoAssetId ? this.deps.asset(r.videoAssetId) : undefined;
    if (!video) throw new Error('Het videobestand bestaat niet meer in Video Studio.');
    if (r.publishAt && Date.parse(r.publishAt) <= this.deps.now().getTime() + 5 * 60_000) throw new Error('Het geplande moment is (bijna) voorbij. Kies een nieuw moment en vraag de upload opnieuw aan.');
    this.save({ ...r, upload: { ...(r.upload ?? { privacy: 'private' }), status: 'uploading', privacy: 'private' } });
    const file = this.deps.filePath(video);
    try {
      const { videoId } = await api.upload({ path: file.path, mime: video.mime, title: r.title, description: r.description, tags: r.tags, ...(r.publishAt ? { publishAt: r.publishAt } : {}) });
      let thumbError: string | undefined;
      const thumb = r.thumbnailAssetId ? this.deps.asset(r.thumbnailAssetId) : undefined;
      if (thumb) {
        const t = this.deps.filePath(thumb);
        try {
          await api.setThumbnail(videoId, { path: t.path, mime: thumb.mime });
        } catch (err) {
          thumbError = `Video staat erop, maar de thumbnail niet: ${(err as Error).message}`;
        } finally {
          t.cleanup?.();
        }
      }
      if (r.planId) this.linkPlan(r.planId, { videoId });
      return this.save({ ...this.raw(releaseId), upload: { status: 'done', approvalId: r.upload?.approvalId, videoId, privacy: 'private', publishAt: r.publishAt, error: thumbError, at: this.deps.now().toISOString() } });
    } catch (err) {
      this.save({ ...this.raw(releaseId), upload: { status: 'failed', approvalId: r.upload?.approvalId, privacy: 'private', error: (err as Error).message } });
      throw err;
    } finally {
      file.cleanup?.();
    }
  }

  async describePublish(releaseId: string): Promise<{ preview: string; target: string }> {
    const r = this.raw(releaseId);
    return {
      preview: [`Titel: ${r.title}`, `\nBeschrijving:\n${r.description}`, `\nVideo: https://www.youtube.com/watch?v=${r.upload?.videoId ?? '?'}`, '\nZichtbaarheid wordt: OPENBAAR. Iedereen kan de video dan zien. Bekijk hem eerst zelf op YouTube.'].join('\n'),
      target: `Je eigen YouTube-kanaal: "${r.title}"`,
    };
  }

  async publish(releaseId: string, videoId: string): Promise<YouTubeRelease> {
    const r = this.raw(releaseId);
    if (r.upload?.status !== 'done' || r.upload.videoId !== videoId) throw new Error('Deze video hoort niet (meer) bij deze release.');
    const api = this.deps.api();
    if (!api || api.demo || !api.publish) throw new Error(api?.demo ? 'In Demo Mode wordt er nooit iets gepubliceerd.' : 'YouTube is niet verbonden. Log opnieuw in met Google.');
    if (!this.deps.canPublish()) throw new Error('Publiceren is niet toegestaan door Google. Kies "Publiceren toestaan".');
    this.save({ ...r, publish: { ...r.publish, status: 'publishing' } });
    try {
      await api.publish(videoId);
    } catch (err) {
      this.save({ ...this.raw(releaseId), publish: { approvalId: r.publish?.approvalId, status: 'failed', error: (err as Error).message } });
      throw err;
    }
    return this.save({ ...this.raw(releaseId), publish: { approvalId: r.publish?.approvalId, status: 'done', at: this.deps.now().toISOString() } });
  }
}
