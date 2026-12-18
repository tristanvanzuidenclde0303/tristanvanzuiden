import { DatabaseSync } from 'node:sqlite';
import {
  ENTITY_KINDS,
  ENTITY_STATUSES,
  PRIORITIES,
  RELATION_TYPES,
  titleKey,
  type AuditEntry,
  type Relation,
  type BrainEntity,
  type DataOrigin,
  type BrainEntityPatch,
  type EntityQuery,
  type FileRecord,
  type NewBrainEntity,
} from '@sbos/types';
import { newId, type MemoryPort } from '@sbos/agent-core';
import { migrate } from './migrations';
import { validateMeta } from './fields';

interface EntityRow {
  id: string;
  kind: string;
  title: string;
  content: string;
  tags: string;
  status: string;
  priority: string;
  source: string;
  meta: string;
  created_at: string;
  updated_at: string;
}

/**
 * The Second Brain: personal entities in a local SQLite file.
 * This is the only place personal data is stored — never in Graphify.
 */
export class BrainStore implements MemoryPort {
  readonly db: DatabaseSync;

  constructor(
    path: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.db = new DatabaseSync(path);
    // SQLite's own lower() only folds ASCII; use the same key as the rest of the app.
    this.db.function('title_key', { deterministic: true }, (t: unknown) => titleKey(String(t ?? '')));
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    migrate(this.db);
  }

  /** Used by agent tools: an identical open item is reused instead of duplicated. */
  /** Runs fn atomically; nests safely through savepoints. */
  transaction<T>(fn: () => T): T {
    const name = `sp_${++this.depth}`;
    this.db.exec(`SAVEPOINT ${name}`);
    try {
      const result = fn();
      this.db.exec(`RELEASE ${name}`);
      return result;
    } catch (err) {
      this.db.exec(`ROLLBACK TO ${name}; RELEASE ${name}`);
      throw err;
    } finally {
      this.depth--;
    }
  }
  private depth = 0;

  async save(input: NewBrainEntity): Promise<BrainEntity> {
    return this.findDuplicate(input.kind, input.title) ?? this.create(input);
  }

  /** An open (not archived) item of the same type with the same normalised title. */
  findDuplicate(kind: BrainEntity['kind'], title: string): BrainEntity | undefined {
    const row = this.db
      .prepare(`SELECT * FROM entities WHERE kind = ? AND title_key(title) = ? AND status != 'archived' ORDER BY created_at LIMIT 1`)
      .get(kind, normalizeTitle(title)) as EntityRow | undefined;
    return row ? this.hydrate([row])[0] : undefined;
  }

  /** allowDuplicate: only for the next occurrence of a recurring task, which shares its title on purpose. */
  create(input: NewBrainEntity, options: { allowDuplicate?: boolean } = {}): BrainEntity {
    if (!ENTITY_KINDS.includes(input.kind)) throw new ValidationError(`Onbekend type: ${input.kind}`);
    if (input.priority && !PRIORITIES.includes(input.priority)) throw new ValidationError(`Onbekende prioriteit: ${input.priority}`);
    const duplicate = options.allowDuplicate ? undefined : this.findDuplicate(input.kind, input.title);
    if (duplicate) throw new DuplicateError(duplicate);
    const at = this.now().toISOString();
    const entity: BrainEntity = {
      id: newId(input.kind.slice(0, 4)),
      kind: input.kind,
      title: input.title.trim(),
      content: input.content ?? '',
      tags: normalizeTags(input.tags ?? []),
      status: input.status ?? (input.kind === 'inbox' ? 'open' : 'active'),
      priority: input.priority ?? 'none',
      relations: normalizeRelations(input.relations ?? []),
      source: { origin: input.source?.origin ?? 'user', detail: input.source?.detail, capturedAt: input.source?.capturedAt ?? at },
      meta: validateMeta(input.kind, input.meta ?? {}),
      createdAt: at,
      updatedAt: at,
    };
    this.assertRelationsExist(entity.relations.map((r) => r.targetId));
    return this.transaction(() => {
    this.db
      .prepare(
        `INSERT INTO entities (id, kind, title, content, tags, status, priority, source, meta, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entity.id,
        entity.kind,
        entity.title,
        entity.content,
        JSON.stringify(entity.tags),
        entity.status,
        entity.priority,
        JSON.stringify(entity.source),
        JSON.stringify(entity.meta),
        entity.createdAt,
        entity.updatedAt,
      );
    this.writeRelations(entity.id, entity.relations, entity.createdAt);
    this.audit(entity.id, 'created', entity.source.origin, snapshot(entity));
    return entity;
    });
  }

  get(id: string): BrainEntity | undefined {
    const row = this.db.prepare('SELECT * FROM entities WHERE id = ?').get(id) as EntityRow | undefined;
    return row ? this.hydrate([row])[0] : undefined;
  }

  update(id: string, patch: BrainEntityPatch, actor: DataOrigin = 'user'): BrainEntity {
    const current = this.get(id);
    if (!current) throw new NotFoundError(`Item ${id} bestaat niet.`);
    if (patch.status && !ENTITY_STATUSES.includes(patch.status)) throw new ValidationError(`Onbekende status: ${patch.status}`);
    if (patch.priority && !PRIORITIES.includes(patch.priority)) throw new ValidationError(`Onbekende prioriteit: ${patch.priority}`);
    const relations = patch.relations ? normalizeRelations(patch.relations).filter((r) => r.targetId !== id) : current.relations;
    if (patch.relations) this.assertRelationsExist(relations.map((r) => r.targetId));
    const next: BrainEntity = {
      ...current,
      ...patch,
      relations,
      meta: patch.meta ? validateMeta(current.kind, patch.meta) : current.meta,
      tags: patch.tags ? normalizeTags(patch.tags) : current.tags,
      updatedAt: this.now().toISOString(),
    };
    return this.transaction(() => {
    this.db
      .prepare(`UPDATE entities SET title = ?, content = ?, tags = ?, status = ?, priority = ?, meta = ?, updated_at = ? WHERE id = ?`)
      .run(
        next.title,
        next.content,
        JSON.stringify(next.tags),
        next.status,
        next.priority,
        JSON.stringify(next.meta),
        next.updatedAt,
        id,
      );
    if (patch.relations) {
      this.db.prepare('DELETE FROM relations WHERE source_id = ?').run(id);
      this.writeRelations(id, relations, next.updatedAt);
    }
    const changes = diff(snapshot(current), snapshot(next));
    if (Object.keys(changes).length) this.auditChanges(id, 'updated', actor, changes);
    return next;
    });
  }

  /**
   * Deletes the entity. The database removes every relation to and from it
   * (ON DELETE CASCADE) and its files; the audit trail records all of it.
   * Returns the sha256 of file blobs that are no longer referenced.
   */
  delete(id: string, actor: DataOrigin = 'user'): boolean {
    const { deleted, orphanedBlobs } = this.deleteWithFiles(id, actor);
    for (const hash of orphanedBlobs) this.onOrphanedBlob?.(hash);
    return deleted;
  }

  /** Called when a file's contents are no longer used by any record, so they can be removed from disk. */
  onOrphanedBlob?: (sha256: string) => void;

  deleteWithFiles(id: string, actor: DataOrigin = 'user'): { deleted: boolean; orphanedBlobs: string[] } {
    const current = this.get(id);
    if (!current) return { deleted: false, orphanedBlobs: [] };
    return this.transaction(() => {
      const pointing = this.db.prepare('SELECT DISTINCT source_id FROM relations WHERE target_id = ?').all(id) as { source_id: string }[];
      const before = pointing.map((p) => this.get(p.source_id)!);
      const blobs = (this.db.prepare('SELECT DISTINCT sha256 FROM files WHERE entity_id = ?').all(id) as { sha256: string }[]).map((f) => f.sha256);
      // Text read from the record's files (library) goes with them.
      this.db.prepare("DELETE FROM documents WHERE collection = 'file_text' AND id IN (SELECT id FROM files WHERE entity_id = ?)").run(id);
      this.db.prepare('DELETE FROM entities WHERE id = ?').run(id);
      this.auditChanges(id, 'deleted', actor, diff(snapshot(current), {}));
      const at = this.now().toISOString();
      for (const source of before) {
        const relations = source.relations.filter((r) => r.targetId !== id);
        this.db.prepare('UPDATE entities SET updated_at = ? WHERE id = ?').run(at, source.id);
        this.auditChanges(source.id, 'updated', actor, { relations: { from: source.relations, to: relations } });
      }
      const orphanedBlobs = blobs.filter((sha) => !this.db.prepare('SELECT 1 FROM files WHERE sha256 = ?').get(sha));
      return { deleted: true, orphanedBlobs };
    });
  }

  // ---- files (metadata; contents live in a BlobStore) ----

  addFile(input: Omit<FileRecord, 'id' | 'createdAt'>, actor: DataOrigin = 'user'): FileRecord {
    if (!this.get(input.entityId)) throw new NotFoundError(`Item ${input.entityId} bestaat niet.`);
    const file: FileRecord = { ...input, id: newId('file'), createdAt: this.now().toISOString() };
    return this.transaction(() => {
      this.db
        .prepare('INSERT INTO files (id, entity_id, sha256, name, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(file.id, file.entityId, file.sha256, file.name, file.mime, file.size, file.createdAt);
      this.db.prepare('UPDATE entities SET updated_at = ? WHERE id = ?').run(file.createdAt, file.entityId);
      this.auditChanges(file.entityId, 'updated', actor, { files: { from: null, to: `+ ${file.name} (${file.size} bytes)` } });
      return file;
    });
  }

  files(entityId: string): FileRecord[] {
    return (this.db.prepare('SELECT * FROM files WHERE entity_id = ? ORDER BY created_at').all(entityId) as unknown as FileRow[]).map(fileFromRow);
  }

  getFile(id: string): FileRecord | undefined {
    const row = this.db.prepare('SELECT * FROM files WHERE id = ?').get(id) as FileRow | undefined;
    return row ? fileFromRow(row) : undefined;
  }

  /** Removes the file record; returns its blob hash when no other record uses it. */
  deleteFile(id: string, actor: DataOrigin = 'user'): { deleted: boolean; orphanedBlob?: string } {
    const file = this.getFile(id);
    if (!file) return { deleted: false };
    return this.transaction(() => {
      this.db.prepare('DELETE FROM files WHERE id = ?').run(id);
      this.db.prepare('UPDATE entities SET updated_at = ? WHERE id = ?').run(this.now().toISOString(), file.entityId);
      this.auditChanges(file.entityId, 'updated', actor, { files: { from: `- ${file.name}`, to: null } });
      const used = this.db.prepare('SELECT 1 FROM files WHERE sha256 = ?').get(file.sha256);
      return { deleted: true, orphanedBlob: used ? undefined : file.sha256 };
    });
  }

  /** All relations of an entity, both directions. */
  relationsOf(id: string): { outgoing: Relation[]; incoming: (Relation & { sourceId: string })[] } {
    const outgoing = this.db.prepare('SELECT target_id, type FROM relations WHERE source_id = ? ORDER BY created_at').all(id) as { target_id: string; type: string }[];
    const incoming = this.db.prepare('SELECT source_id, type FROM relations WHERE target_id = ? ORDER BY created_at').all(id) as { source_id: string; type: string }[];
    return {
      outgoing: outgoing.map((r) => ({ targetId: r.target_id, type: r.type as Relation['type'] })),
      incoming: incoming.map((r) => ({ sourceId: r.source_id, targetId: id, type: r.type as Relation['type'] })),
    };
  }

  private writeRelations(sourceId: string, relations: Relation[], at: string): void {
    const insert = this.db.prepare('INSERT OR IGNORE INTO relations (source_id, target_id, type, created_at) VALUES (?, ?, ?, ?)');
    for (const r of relations) insert.run(sourceId, r.targetId, r.type, at);
  }

  /** Rows → entities, loading relations in one query. */
  private hydrate(rows: EntityRow[]): BrainEntity[] {
    if (rows.length === 0) return [];
    const byId = new Map<string, Relation[]>();
    const ids = rows.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const rels = this.db
        .prepare(`SELECT source_id, target_id, type FROM relations WHERE source_id IN (${chunk.map(() => '?').join(',')}) ORDER BY created_at, rowid`)
        .all(...chunk) as { source_id: string; target_id: string; type: string }[];
      for (const r of rels) (byId.get(r.source_id) ?? byId.set(r.source_id, []).get(r.source_id)!).push({ targetId: r.target_id, type: r.type as Relation['type'] });
    }
    return rows.map((row) => fromRow(row, byId.get(row.id) ?? []));
  }

  history(entityId: string): AuditEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM audit_history WHERE entity_id = ? ORDER BY id DESC LIMIT 500')
      .all(entityId) as { id: number; entity_id: string; action: AuditEntry['action']; at: string; actor: DataOrigin; changes: string }[];
    return rows.map((r) => ({ id: r.id, entityId: r.entity_id, action: r.action, at: r.at, actor: r.actor, changes: JSON.parse(r.changes) }));
  }

  private audit(entityId: string, action: AuditEntry['action'], actor: DataOrigin, values: Record<string, unknown>): void {
    this.auditChanges(entityId, action, actor, diff({}, values));
  }

  private auditChanges(entityId: string, action: AuditEntry['action'], actor: DataOrigin, changes: AuditEntry['changes']): void {
    this.db
      .prepare('INSERT INTO audit_history (entity_id, action, at, actor, changes) VALUES (?, ?, ?, ?, ?)')
      .run(entityId, action, this.now().toISOString(), actor, JSON.stringify(changes));
  }

  async search(query: EntityQuery = {}): Promise<BrainEntity[]> {
    return this.find(query);
  }

  find(query: EntityQuery = {}): BrainEntity[] {
    const where: string[] = [];
    const params: string[] = [];
    if (query.kind) {
      where.push('kind = ?');
      params.push(query.kind);
    }
    if (query.status) {
      where.push('status = ?');
      params.push(query.status);
    }
    if (query.tag) {
      where.push('EXISTS (SELECT 1 FROM json_each(entities.tags) WHERE json_each.value = ?)');
      params.push(query.tag.toLowerCase());
    }
    if (query.q) {
      for (const term of query.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8)) {
        where.push(`(lower(title) LIKE ? ESCAPE '\\' OR lower(content) LIKE ? ESCAPE '\\' OR lower(tags) LIKE ? ESCAPE '\\')`);
        const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
        params.push(like, like, like);
      }
    }
    const limit = Math.min(Math.max(query.limit ?? 200, 1), 1000);
    const sql = `SELECT * FROM entities ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY updated_at DESC LIMIT ${limit}`;
    return this.hydrate(this.db.prepare(sql).all(...params) as unknown as EntityRow[]);
  }

  all(): BrainEntity[] {
    return this.hydrate(this.db.prepare('SELECT * FROM entities ORDER BY updated_at DESC').all() as unknown as EntityRow[]);
  }

  related(id: string): BrainEntity[] {
    const entity = this.get(id);
    if (!entity) return [];
    const { incoming: inc } = this.relationsOf(id);
    const outgoing = entity.relations.map((r) => this.get(r.targetId)).filter((e): e is BrainEntity => !!e);
    const incoming = inc.map((r) => this.get(r.sourceId)).filter((e): e is BrainEntity => !!e);
    const seen = new Set<string>();
    return [...outgoing, ...incoming].filter((e) => !seen.has(e.id) && seen.add(e.id));
  }

  // ---- generic documents (approvals, logs, drafts, change sets, runs, voice) ----

  putDocument<T extends { id: string }>(collection: string, doc: T): T {
    this.db
      .prepare(
        `INSERT INTO documents (collection, id, json, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(collection, id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`,
      )
      .run(collection, doc.id, JSON.stringify(doc), this.now().toISOString());
    return doc;
  }

  getDocument<T>(collection: string, id: string): T | undefined {
    const row = this.db.prepare('SELECT json FROM documents WHERE collection = ? AND id = ?').get(collection, id) as
      | { json: string }
      | undefined;
    return row ? (JSON.parse(row.json) as T) : undefined;
  }

  listDocuments<T>(collection: string, limit = 500): T[] {
    const rows = this.db
      .prepare(`SELECT json FROM documents WHERE collection = ? ORDER BY updated_at DESC, rowid DESC LIMIT ${Math.min(limit, 5000)}`)
      .all(collection) as { json: string }[];
    return rows.map((r) => JSON.parse(r.json) as T);
  }

  deleteDocument(collection: string, id: string): boolean {
    return this.db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').run(collection, id).changes > 0;
  }

  clearCollection(collection: string): number {
    return Number(this.db.prepare('DELETE FROM documents WHERE collection = ?').run(collection).changes);
  }

  /** Full export of everything the user has stored. */
  exportAll(): { exportedAt: string; entities: BrainEntity[]; relations: unknown[]; files: FileRecord[]; documents: Record<string, unknown[]>; auditHistory: unknown[] } {
    const rows = this.db.prepare('SELECT collection, json FROM documents ORDER BY collection').all() as {
      collection: string;
      json: string;
    }[];
    const documents: Record<string, unknown[]> = {};
    for (const row of rows) (documents[row.collection] ??= []).push(JSON.parse(row.json));
    const auditHistory = (this.db.prepare('SELECT * FROM audit_history ORDER BY id').all() as { changes: string }[]).map((r) => ({ ...r, changes: JSON.parse(r.changes) }));
    const relations = this.db.prepare('SELECT source_id AS sourceId, target_id AS targetId, type, created_at AS createdAt FROM relations ORDER BY created_at').all();
    const files = (this.db.prepare('SELECT * FROM files ORDER BY created_at').all() as unknown as FileRow[]).map(fileFromRow);
    return { exportedAt: this.now().toISOString(), entities: this.all(), relations, files, documents, auditHistory };
  }

  /** Irreversibly removes all stored data. */
  wipe(): void {
    this.db.exec('DELETE FROM entities; DELETE FROM documents; DELETE FROM audit_history;');
  }

  close(): void {
    this.db.close();
  }

  private assertRelationsExist(ids: string[]): void {
    for (const id of ids) if (!this.get(id)) throw new ValidationError(`Relatie verwijst naar onbekend item ${id}.`);
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
}

/** Invalid input from the caller: shown as HTTP 400 with this message. */
export class ValidationError extends Error {
  readonly status = 400;
}

export class DuplicateError extends Error {
  readonly status = 409;
  constructor(readonly existing: BrainEntity) {
    super(`Er bestaat al een open item "${existing.title}" van dit type (${existing.id}).`);
  }
}

function normalizeTitle(title: string): string {
  return titleKey(title);
}

const AUDITED = ['kind', 'title', 'content', 'tags', 'status', 'priority', 'relations', 'meta', 'source'] as const;

function snapshot(e: Partial<BrainEntity>): Record<string, unknown> {
  return Object.fromEntries(AUDITED.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]));
}

function diff(before: Record<string, unknown>, after: Record<string, unknown>): AuditEntry['changes'] {
  const out: AuditEntry['changes'] = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) out[key] = { from: before[key] ?? null, to: after[key] ?? null };
  }
  return out;
}

function normalizeTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))];
}

interface FileRow {
  id: string;
  entity_id: string;
  sha256: string;
  name: string;
  mime: string;
  size: number;
  created_at: string;
}

function fileFromRow(r: FileRow): FileRecord {
  return { id: r.id, entityId: r.entity_id, sha256: r.sha256, name: r.name, mime: r.mime, size: Number(r.size), createdAt: r.created_at };
}

function normalizeRelations(relations: Relation[]): Relation[] {
  const seen = new Set<string>();
  return relations.filter((r) => {
    if (!RELATION_TYPES.includes(r.type)) throw new ValidationError(`Onbekend relatietype: ${r.type}`);
    const key = `${r.targetId}|${r.type}`;
    return !seen.has(key) && !!seen.add(key);
  });
}

function fromRow(row: EntityRow, relations: Relation[]): BrainEntity {
  return {
    id: row.id,
    kind: row.kind as BrainEntity['kind'],
    title: row.title,
    content: row.content,
    tags: JSON.parse(row.tags) as string[],
    status: row.status as BrainEntity['status'],
    priority: (row.priority ?? 'none') as BrainEntity['priority'],
    relations,
    source: JSON.parse(row.source) as BrainEntity['source'],
    meta: JSON.parse(row.meta) as Record<string, unknown>,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
