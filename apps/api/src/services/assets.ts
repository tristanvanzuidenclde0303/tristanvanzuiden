import { newId } from '@sbos/agent-core';
import type { Asset, AssetFile } from '@sbos/types';
import type { BlobStore } from '../store/BlobStore';
import type { BrainStore } from '../store/BrainStore';

export const ASSETS = 'library_assets';

export class AssetError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

export type AssetInput = Omit<Asset, 'id' | 'createdAt' | 'updatedAt' | 'file'>;

const LINK = /^https?:\/\/[^\s]+$/i;

/**
 * Your Asset Library. Files stay on this computer. An asset from the internet can only be added with a licence,
 * a link to it and your confirmation that you checked it: no internet images without a verified licence.
 */
export class AssetService {
  constructor(private readonly deps: { store: BrainStore; blobs: BlobStore; now: () => Date }) {}

  list(): Asset[] {
    return this.deps.store.listDocuments<Asset>(ASSETS, 2000).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get(id: string): Asset {
    const a = this.deps.store.getDocument<Asset>(ASSETS, id);
    if (!a) throw new AssetError('Dit asset bestaat niet (meer).', 404);
    return a;
  }

  private check(a: AssetInput): void {
    if (!a.name.trim()) throw new AssetError('Geef het asset een naam.');
    if (a.downloadUrl && !LINK.test(a.downloadUrl)) throw new AssetError('De downloadlink moet met http:// of https:// beginnen.');
    if (a.source === 'internet') {
      if (!a.licence?.trim() || !a.downloadUrl) throw new AssetError('Een asset van internet heeft een licentie en een link naar de bron nodig.');
      if (!a.licenceVerified) throw new AssetError('Controleer eerst zelf de licentie van dit internetbestand en vink dat aan. Zonder gecontroleerde licentie wordt het niet toegevoegd.');
      if (a.rights === 'unknown') throw new AssetError('Een asset van internet met onbekende rechten wordt niet toegevoegd.');
    }
  }

  create(input: AssetInput): Asset {
    this.check(input);
    const at = this.deps.now().toISOString();
    return this.deps.store.putDocument<Asset>(ASSETS, { ...input, name: input.name.trim(), tags: tidy(input.tags), id: newId('ast'), createdAt: at, updatedAt: at });
  }

  update(id: string, patch: Partial<AssetInput>): Asset {
    const current = this.get(id);
    const next = { ...current, ...patch, tags: patch.tags ? tidy(patch.tags) : current.tags };
    this.check(next);
    return this.deps.store.putDocument<Asset>(ASSETS, { ...next, updatedAt: this.deps.now().toISOString() });
  }

  attach(id: string, file: AssetFile): Asset {
    const current = this.get(id);
    const old = current.file?.sha256;
    const saved = this.deps.store.putDocument<Asset>(ASSETS, { ...current, file, updatedAt: this.deps.now().toISOString() });
    if (old && old !== file.sha256) this.release(old);
    return saved;
  }

  delete(id: string): { deleted: boolean } {
    const current = this.get(id);
    this.deps.store.deleteDocument(ASSETS, id);
    if (current.file) this.release(current.file.sha256);
    return { deleted: true };
  }

  /** Remove a file only when no other asset still uses the same bytes. */
  private release(sha256: string): void {
    if (!this.list().some((a) => a.file?.sha256 === sha256)) this.deps.blobs.delete(sha256);
  }

  wipe(): void {
    this.deps.blobs.wipe();
  }
}

function tidy(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 20);
}
