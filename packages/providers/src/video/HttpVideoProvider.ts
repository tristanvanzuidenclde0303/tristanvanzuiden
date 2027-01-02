import { readFile } from 'node:fs/promises';
import type { ProviderCheck, VideoOperation } from '@sbos/types';
import type { RenderOutput, VideoProvider, VideoRenderRequest, VideoRenderState } from './VideoProvider';

export interface HttpVideoOptions {
  /** VIDEO_API_URL: the provider's job API. */
  apiUrl: string;
  /** VIDEO_API_KEY, sent as a Bearer token. Never logged. */
  apiKey: string;
  /** VIDEO_STORAGE_URL: where input files are uploaded (PUT) for the provider to read. */
  storageUrl?: string;
  fetch?: typeof fetch;
}

const STATES = new Set(['queued', 'processing', 'completed', 'failed']);

/**
 * Generic adapter for a hosted or AI video provider (VIDEO_PROVIDER=http).
 * Contract, so any service (or a small bridge in front of one) can plug in:
 *   GET    {VIDEO_API_URL}/health            → 200
 *   POST   {VIDEO_API_URL}/jobs              { kind, spec, input? } → { id }
 *   GET    {VIDEO_API_URL}/jobs/{id}         → { status, progress, error?, outputs?: [{ url, name, mime, role }] }
 *   DELETE {VIDEO_API_URL}/jobs/{id}
 *   PUT    {VIDEO_STORAGE_URL}/{sha256}/{name}  (file bytes) → optional { url }
 * Outputs are only downloaded from the API or storage host.
 */
export class HttpVideoProvider implements VideoProvider {
  readonly id = 'http';
  readonly demo = false;
  readonly external = true;
  readonly supports: readonly VideoOperation[] = ['upload', 'trim', 'select_clips', 'subtitles', 'vertical', 'thumbnail', 'generate'];
  private readonly fetch: typeof fetch;
  private readonly api: URL;
  private readonly storage?: URL;

  constructor(private readonly opts: HttpVideoOptions) {
    this.fetch = opts.fetch ?? fetch;
    this.api = new URL(opts.apiUrl.replace(/\/?$/, '/'));
    this.storage = opts.storageUrl ? new URL(opts.storageUrl.replace(/\/?$/, '/')) : undefined;
  }

  private headers(extra: Record<string, string> = {}) {
    return { authorization: `Bearer ${this.opts.apiKey}`, ...extra };
  }

  async check(): Promise<ProviderCheck> {
    try {
      const res = await this.fetch(new URL('health', this.api), { headers: this.headers(), signal: AbortSignal.timeout(8000) });
      if (!res.ok) return { state: 'error', id: this.id, detail: `Videoprovider gaf HTTP ${res.status} op ${this.api.host}.` };
      return { state: 'connected', id: this.id, detail: `Verbonden met ${this.api.host}.`, meta: { host: this.api.host, storage: this.storage?.host ?? 'niet ingesteld' } };
    } catch (err) {
      return { state: 'error', id: this.id, detail: `Videoprovider op ${this.api.host} niet bereikbaar: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  describeTransfer(req: Omit<VideoRenderRequest, 'workDir'>): string {
    const parts: string[] = [];
    if (req.input) {
      const mb = (req.input.asset.size / 1024 / 1024).toFixed(1);
      parts.push(`Uploadt "${req.input.asset.name}" (${mb} MB) naar ${this.storage?.host ?? '(geen opslag ingesteld)'}.`);
    }
    if (req.spec.prompt) parts.push(`Stuurt de prompt naar ${this.api.host}.`);
    parts.push(`Stuurt de bewerkinstructies naar ${this.api.host}. Dit kan geld kosten bij je provider.`);
    return parts.join(' ');
  }

  async start(req: VideoRenderRequest): Promise<{ providerJobId: string }> {
    let input: Record<string, unknown> | undefined;
    if (req.input) {
      if (!this.storage) throw new Error('VIDEO_STORAGE_URL is niet ingesteld, dus de video kan niet naar de provider.');
      const target = new URL(`${req.input.asset.sha256}/${encodeURIComponent(req.input.asset.name)}`, this.storage);
      const res = await this.fetch(target, {
        method: 'PUT',
        headers: this.headers({ 'content-type': req.input.asset.mime }),
        body: new Uint8Array(await readFile(req.input.path)),
      });
      if (!res.ok) throw new Error(`Upload naar ${this.storage.host} mislukt (HTTP ${res.status}).`);
      const body = (await res.json().catch(() => ({}))) as { url?: string };
      input = { url: body.url ?? target.toString(), name: req.input.asset.name, mime: req.input.asset.mime, size: req.input.asset.size, sha256: req.input.asset.sha256 };
    }
    const res = await this.fetch(new URL('jobs', this.api), {
      method: 'POST',
      headers: this.headers({ 'content-type': 'application/json' }),
      body: JSON.stringify({ kind: req.kind, spec: req.spec, input }),
    });
    if (!res.ok) throw new Error(`Videoprovider weigerde de job (HTTP ${res.status}).`);
    const { id } = (await res.json()) as { id?: string };
    if (!id) throw new Error('Videoprovider gaf geen job-id terug.');
    return { providerJobId: String(id) };
  }

  async poll(id: string): Promise<VideoRenderState> {
    const res = await this.fetch(new URL(`jobs/${encodeURIComponent(id)}`, this.api), { headers: this.headers() });
    if (!res.ok) return { state: 'failed', progress: 0, error: `Status opvragen mislukt (HTTP ${res.status}).` };
    const body = (await res.json()) as { status?: string; progress?: number; error?: string; outputs?: RenderOutput[] };
    const state = STATES.has(body.status ?? '') ? (body.status as VideoRenderState['state']) : 'processing';
    return {
      state,
      progress: Math.max(0, Math.min(100, Number(body.progress ?? (state === 'completed' ? 100 : 0)))),
      error: body.error,
      outputs: body.outputs?.filter((o) => typeof o.url === 'string').map((o) => ({ name: String(o.name ?? 'output'), mime: String(o.mime ?? 'application/octet-stream'), role: o.role === 'thumbnail' || o.role === 'subtitles' ? o.role : 'render', url: o.url })),
    };
  }

  async cancel(id: string): Promise<void> {
    await this.fetch(new URL(`jobs/${encodeURIComponent(id)}`, this.api), { method: 'DELETE', headers: this.headers() });
  }

  async download(url: string): Promise<Buffer> {
    const target = new URL(url);
    const allowed = [this.api.origin, this.storage?.origin].filter(Boolean);
    if (!allowed.includes(target.origin)) throw new Error(`Download geweigerd: ${target.host} is niet je videoprovider of opslag.`);
    const res = await this.fetch(target, { headers: this.headers() });
    if (!res.ok) throw new Error(`Download mislukt (HTTP ${res.status}).`);
    return Buffer.from(await res.arrayBuffer());
  }
}
