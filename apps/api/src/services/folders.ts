import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';
import type { BrainStore } from '../store/BrainStore';
import type { BlobStore } from '../store/BlobStore';
import type { LibraryService } from './library';
import type { FolderLink, FolderPreset } from '@sbos/types';

export type { FolderLink, FolderPreset };



export class FolderError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const COLLECTION = 'folder_link';
/** Files whose text the library can read. Images, video and archives are left alone. */
const READABLE = /\.(pdf|docx|txt|md|markdown|csv|tsv|json|html?|srt|vtt|ya?ml|xml|log)$/i;
const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  json: 'application/json',
  html: 'text/html',
  htm: 'text/html',
  csv: 'text/csv',
};
/** Folders never walked into: hidden folders, dependencies, apps and system data. */
const SKIP_DIR = /^(\.|node_modules$|Library$|__pycache__$|venv$|\.venv$|dist$|build$)|\.(app|photoslibrary|bundle|framework)$/i;
const MAX_FILES = 3000;
const MAX_DEPTH = 8;

export class FolderSyncService {
  private timer?: NodeJS.Timeout;
  private running = new Set<string>();

  constructor(
    private readonly deps: {
      store: BrainStore;
      blobs: BlobStore;
      library: LibraryService;
      now: () => Date;
      maxBytes: number;
      /** Folders that must never be linked or walked (the app's own code and data). */
      exclude: string[];
      home?: string;
    },
  ) {}

  private get home(): string {
    return this.deps.home ?? homedir();
  }

  list(): FolderLink[] {
    return this.deps.store.listDocuments<FolderLink>(COLLECTION).sort((a, b) => a.label.localeCompare(b.label));
  }

  /** Documents, Desktop and Google Drive (when Google Drive for desktop is installed). */
  presets(): FolderPreset[] {
    const linked = new Set(this.list().map((l) => l.path));
    const out: FolderPreset[] = [];
    const add = (label: string, path: string | undefined, note?: string) => {
      const exists = !!path && existsSync(path);
      out.push({ label, path: path ?? '', exists, linked: !!path && linked.has(path), note: exists ? undefined : note });
    };
    add('Documenten', join(this.home, 'Documents'), 'Map niet gevonden.');
    add('Bureaublad', join(this.home, 'Desktop'), 'Map niet gevonden.');
    add('Google Drive', this.googleDrive(), 'Installeer "Google Drive voor desktop" en log in; je Drive verschijnt dan als map op je Mac.');
    return out;
  }

  link(rawPath: string, label?: string): FolderLink {
    const path = this.checkPath(rawPath);
    const existing = this.list().find((l) => l.path === path);
    if (existing) return existing;
    for (const l of this.list()) {
      if (inside(path, l.path) || inside(l.path, path)) throw new FolderError(`Deze map overlapt met de al gekoppelde map "${l.label}".`, 409);
    }
    const link: FolderLink = { id: createHash('sha256').update(path).digest('hex').slice(0, 16), path, label: (label?.trim() || basename(path)).slice(0, 80), addedAt: this.deps.now().toISOString() };
    return this.deps.store.putDocument(COLLECTION, link);
  }

  /** Removes the link. With forget, also removes this folder's copies from the app (never the files on disk). */
  unlink(id: string, forget: boolean): { removed: number } {
    const link = this.get(id);
    let removed = 0;
    if (forget) {
      for (const e of this.entries(link.id).values()) {
        const { orphanedBlobs } = this.deps.store.deleteWithFiles(e.id, 'user');
        for (const h of orphanedBlobs) this.deps.blobs.delete(h);
        removed++;
      }
    } else {
      // Keep the copies as ordinary library files.
      for (const e of this.entries(link.id).values()) {
        const { linkedFolder: _f, ...meta } = e.meta;
        this.deps.store.update(e.id, { meta }, 'user');
      }
    }
    this.deps.store.deleteDocument(COLLECTION, link.id);
    return { removed };
  }

  /** Reads new and changed files, and drops copies of files that are gone from the folder. */
  sync(id: string): FolderLink {
    const link = this.get(id);
    if (this.running.has(id)) return link;
    this.running.add(id);
    const counts = { added: 0, updated: 0, removed: 0, skipped: 0 };
    const reasons = new Map<string, number>();
    try {
      if (!existsSync(link.path)) throw new FolderError('De map bestaat niet (meer) op deze computer.', 404);
      const known = this.entries(link.id);
      const seen = new Set<string>();
      for (const file of this.walk(link.path)) {
        seen.add(file.path);
        const prev = known.get(file.path);
        if (prev && prev.meta.mtime === file.mtime && prev.meta.size === file.size) continue;
        let data: Buffer;
        try {
          data = readFileSync(file.path);
        } catch (err) {
          counts.skipped++;
          // macOS errno 11 (EDEADLK) is what reading an iCloud file that is not downloaded returns; Node may not name it.
          const raw = (err as NodeJS.ErrnoException).code ?? String((err as NodeJS.ErrnoException).errno ?? 'other');
          const code = raw.includes('-11') ? 'EDEADLK' : raw;
          reasons.set(code, (reasons.get(code) ?? 0) + 1);
          continue;
        }
        const sha = createHash('sha256').update(data).digest('hex');
        if (prev && prev.meta.sha === sha) {
          this.deps.store.update(prev.id, { meta: { ...prev.meta, mtime: file.mtime, size: file.size } }, 'user');
          continue;
        }
        if (prev) this.drop(prev.id);
        const rel = relative(link.path, file.path);
        const ext = (file.path.split('.').pop() ?? '').toLowerCase();
        this.deps.library.upload({
          name: rel.split(sep).join(' / ').slice(0, 280),
          mime: MIME[ext] ?? 'text/plain',
          data,
          tags: [`map:${link.label.toLowerCase()}`],
          detail: `map ${link.label}`,
          meta: { linkedFolder: link.id, linkedPath: file.path, mtime: file.mtime, size: file.size, sha },
        });
        if (prev) counts.updated++;
        else counts.added++;
      }
      for (const [path, e] of known) {
        if (!seen.has(path)) {
          this.drop(e.id);
          counts.removed++;
        }
      }
      const next: FolderLink = { ...link, ...counts, skippedNote: skippedNote(reasons), lastSync: this.deps.now().toISOString(), files: this.entries(link.id).size, error: undefined };
      return this.deps.store.putDocument(COLLECTION, next);
    } catch (err) {
      const message = (err as NodeJS.ErrnoException).code === 'EPERM' || (err as NodeJS.ErrnoException).code === 'EACCES' ? permissionHelp(link.label) : (err as Error).message;
      return this.deps.store.putDocument(COLLECTION, { ...link, ...counts, lastSync: this.deps.now().toISOString(), error: message });
    } finally {
      this.running.delete(id);
    }
  }

  syncAll(): FolderLink[] {
    return this.list().map((l) => this.sync(l.id));
  }

  /** Keeps linked folders up to date in the background: soon after start, then every interval. */
  start(intervalMs = 30 * 60 * 1000, firstMs = 20_000): void {
    this.stop();
    const tick = () => {
      try {
        this.syncAll();
      } catch (err) {
        console.warn('[folders] sync failed:', (err as Error).message);
      }
    };
    const first = setTimeout(() => {
      tick();
      this.timer = setInterval(tick, intervalMs);
      this.timer.unref?.();
    }, firstMs);
    first.unref?.();
    this.timer = first;
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  // ---- internals ----

  private get(id: string): FolderLink {
    const link = this.deps.store.getDocument<FolderLink>(COLLECTION, id);
    if (!link) throw new FolderError('Deze map is niet (meer) gekoppeld.', 404);
    return link;
  }

  private drop(entityId: string): void {
    const { orphanedBlobs } = this.deps.store.deleteWithFiles(entityId, 'user');
    for (const h of orphanedBlobs) this.deps.blobs.delete(h);
  }

  /** Library entries that came from this folder, by path on disk. */
  private entries(linkId: string) {
    const out = new Map<string, ReturnType<BrainStore['find']>[number]>();
    for (const e of this.deps.store.find({ kind: 'source', limit: 100_000 })) {
      if (e.meta.linkedFolder === linkId && typeof e.meta.linkedPath === 'string') out.set(e.meta.linkedPath, e);
    }
    return out;
  }

  private checkPath(raw: string): string {
    const given = raw.trim().replace(/^~(?=$|\/)/, this.home);
    if (!given || !given.startsWith('/')) throw new FolderError('Geef het volledige pad van de map, bijvoorbeeld ~/Documents.');
    let path: string;
    try {
      path = realpathSync(resolve(given));
    } catch {
      throw new FolderError('Deze map bestaat niet op deze computer.', 404);
    }
    if (!statSync(path).isDirectory()) throw new FolderError('Dit is geen map.');
    if (path === this.home || !inside(path, this.home)) throw new FolderError('Kies een map binnen je thuismap, niet de thuismap zelf.');
    if (inside(path, join(this.home, 'Library')) && !inside(path, join(this.home, 'Library', 'CloudStorage'))) throw new FolderError('Systeemmappen in Bibliotheek worden niet ingelezen.');
    return path;
  }

  private *walk(root: string): Generator<{ path: string; mtime: string; size: number }> {
    const exclude = this.deps.exclude.map((p) => resolve(p));
    let count = 0;
    const stack: [string, number][] = [[root, 0]];
    while (stack.length) {
      const [dir, depth] = stack.pop()!;
      let names: string[];
      try {
        names = readdirSync(dir);
      } catch (err) {
        if (dir === root) throw err;
        continue;
      }
      for (const name of names) {
        const full = join(dir, name);
        if (exclude.some((x) => inside(full, x))) continue;
        let st;
        try {
          st = statSync(full);
        } catch {
          continue;
        }
        if (st.isDirectory()) {
          if (depth < MAX_DEPTH && !SKIP_DIR.test(name)) stack.push([full, depth + 1]);
          continue;
        }
        if (!st.isFile() || name.startsWith('.') || name.startsWith('~$') || !READABLE.test(name) || st.size === 0 || st.size > this.deps.maxBytes) continue;
        if (++count > MAX_FILES) return;
        yield { path: full, mtime: st.mtime.toISOString(), size: st.size };
      }
    }
  }

  private googleDrive(): string | undefined {
    const cloud = join(this.home, 'Library', 'CloudStorage');
    try {
      const drive = readdirSync(cloud).find((n) => n.startsWith('GoogleDrive-'));
      if (!drive) return undefined;
      const base = join(cloud, drive);
      for (const sub of ['Mijn Drive', 'My Drive']) if (existsSync(join(base, sub))) return join(base, sub);
      return base;
    } catch {
      return undefined;
    }
  }
}

function inside(child: string, parent: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith('/'));
}

/** Plain words for read errors. iCloud files that are not downloaded fail with a timeout or deadlock code. */
function skippedNote(reasons: Map<string, number>): string | undefined {
  if (!reasons.size) return undefined;
  const parts: string[] = [];
  const cloud = (reasons.get('ETIMEDOUT') ?? 0) + (reasons.get('EDEADLK') ?? 0) + (reasons.get('ENOENT') ?? 0) + (reasons.get('EAGAIN') ?? 0);
  const denied = (reasons.get('EPERM') ?? 0) + (reasons.get('EACCES') ?? 0);
  const other = [...reasons.values()].reduce((a, b) => a + b, 0) - cloud - denied;
  if (cloud) parts.push(`${cloud} staan alleen in iCloud en zijn niet op deze Mac gedownload (Finder: rechtsklik op de map → Download nu)`);
  if (denied) parts.push(`${denied} mag macOS niet laten lezen (Systeeminstellingen → Privacy en beveiliging → Bestanden en mappen)`);
  if (other) parts.push(`${other} konden niet worden gelezen (${[...reasons.keys()].filter((c) => !['ETIMEDOUT', 'EDEADLK', 'ENOENT', 'EAGAIN', 'EPERM', 'EACCES'].includes(c)).join(', ')})`);
  return parts.join('; ') + '.';
}

function permissionHelp(label: string): string {
  return `macOS geeft geen toegang tot "${label}". Open Systeeminstellingen → Privacy en beveiliging → Bestanden en mappen (of Volledige schijftoegang), zet "node" aan en klik daarna op Nu bijwerken.`;
}
