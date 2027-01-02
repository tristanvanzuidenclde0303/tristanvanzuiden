import type { DatabaseSync } from 'node:sqlite';

/**
 * Ordered schema migrations, tracked with PRAGMA user_version.
 * Never edit a released migration: append a new one.
 */
const MIGRATIONS: ((db: DatabaseSync) => void)[] = [
  // 1 — initial schema
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS entities (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL,
        relations TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL,
        meta TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS entities_kind ON entities(kind);
      CREATE INDEX IF NOT EXISTS entities_updated ON entities(updated_at);
      CREATE TABLE IF NOT EXISTS documents (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (collection, id)
      );
    `),
  // 2 — content + priority columns, audit history
  (db) =>
    db.exec(`
      ALTER TABLE entities RENAME COLUMN body TO content;
      ALTER TABLE entities ADD COLUMN priority TEXT NOT NULL DEFAULT 'none';
      UPDATE entities SET priority = json_extract(meta, '$.priority'), meta = json_remove(meta, '$.priority')
        WHERE json_extract(meta, '$.priority') IN ('low', 'medium', 'high');
      CREATE INDEX IF NOT EXISTS entities_kind_title ON entities(kind, lower(title));
      CREATE TABLE IF NOT EXISTS audit_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_id TEXT NOT NULL,
        action TEXT NOT NULL,
        at TEXT NOT NULL,
        actor TEXT NOT NULL,
        changes TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS audit_entity ON audit_history(entity_id, id);
    `),
  // 3 — relationships as their own table (with foreign keys), source files
  (db) =>
    db.exec(`
      CREATE TABLE relations (
        source_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
        target_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (source_id, target_id, type),
        CHECK (source_id != target_id)
      );
      CREATE INDEX relations_target ON relations(target_id);
      INSERT OR IGNORE INTO relations (source_id, target_id, type, created_at)
        SELECT e.id, json_extract(r.value, '$.targetId'), json_extract(r.value, '$.type'), e.updated_at
        FROM entities e, json_each(e.relations) r
        WHERE json_extract(r.value, '$.targetId') IN (SELECT id FROM entities)
          AND json_extract(r.value, '$.targetId') != e.id;
      ALTER TABLE entities DROP COLUMN relations;
      CREATE TABLE files (
        id TEXT PRIMARY KEY,
        entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
        sha256 TEXT NOT NULL,
        name TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX files_entity ON files(entity_id);
      CREATE INDEX files_sha ON files(sha256);
    `),
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export function migrate(db: DatabaseSync): number {
  const current = Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
  // Databases created before migrations existed already have the v1 tables.
  const legacy = current === 0 && !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='entities'").get();
  const start = legacy ? 1 : current;
  for (let v = start; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      MIGRATIONS[v](db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
  if (legacy && start === MIGRATIONS.length) db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
  return MIGRATIONS.length;
}
