import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrainStore, DuplicateError } from '../src/store/BrainStore';
import { SCHEMA_VERSION } from '../src/store/migrations';
import { buildGraph } from '../src/services/graph';
import { NOW, makeApp } from './helpers';

describe('persistent memory', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'sbos-store-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('keeps every record field across a restart', () => {
    const path = join(dir, 'live.sqlite');
    let store = new BrainStore(path, () => NOW);
    const goal = store.create({ kind: 'goal', title: 'Doel' });
    const created = store.create({ kind: 'task', title: 'Taak', content: 'Uitleg', tags: ['#Werk'], priority: 'high', relations: [{ targetId: goal.id, type: 'supports' }], meta: { dueDate: '2026-12-20' } });
    store.close();
    store = new BrainStore(path, () => NOW);
    expect(store.get(created.id)).toEqual(created);
    expect(created).toMatchObject({ content: 'Uitleg', tags: ['werk'], status: 'active', priority: 'high', source: { origin: 'user' } });
    store.close();
  });

  it('migrates an old database: body becomes content, meta.priority becomes priority', () => {
    const path = join(dir, 'old.sqlite');
    const db = new DatabaseSync(path);
    db.exec(`CREATE TABLE entities (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL, relations TEXT NOT NULL DEFAULT '[]', source TEXT NOT NULL, meta TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE documents (collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (collection, id));
      INSERT INTO entities VALUES ('t1','task','Oud','oude tekst','[]','open','[]','{"origin":"user"}','{"priority":"high","dueDate":"2026-12-01"}','2026-01-01','2026-01-01');`);
    db.close();
    const store = new BrainStore(path, () => NOW);
    expect(store.get('t1')).toMatchObject({ content: 'oude tekst', priority: 'high', meta: { dueDate: '2026-12-01' } });
    expect(Number((store.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)).toBe(SCHEMA_VERSION);
    store.close();
  });

  it('records an audit history for create, update and delete', () => {
    const store = new BrainStore(':memory:', () => NOW);
    const e = store.create({ kind: 'idea', title: 'Idee' });
    store.update(e.id, { status: 'done', priority: 'low' }, 'automation');
    store.update(e.id, { status: 'done' });
    store.delete(e.id);
    const history = store.history(e.id);
    expect(history.map((h) => h.action)).toEqual(['deleted', 'updated', 'created']);
    expect(history[1]).toMatchObject({ actor: 'automation', changes: { status: { from: 'active', to: 'done' }, priority: { from: 'none', to: 'low' } } });
    expect(history[0].changes.title).toEqual({ from: 'Idee', to: null });
    expect(store.exportAll().auditHistory).toHaveLength(3);
    store.wipe();
    expect(store.history(e.id)).toEqual([]);
  });

  it('refuses duplicates from the dashboard and reuses them from agent tools', async () => {
    const store = new BrainStore(':memory:', () => NOW);
    const first = store.create({ kind: 'idea', title: 'Korte video' });
    expect(() => store.create({ kind: 'idea', title: '  korte VIDEO ' })).toThrow(DuplicateError);
    expect((await store.save({ kind: 'idea', title: 'Korte video' })).id).toBe(first.id);
    expect(store.all()).toHaveLength(1);
    store.create({ kind: 'task', title: 'Korte video' }); // other type is fine
    store.update(first.id, { status: 'archived' });
    expect(() => store.create({ kind: 'idea', title: 'Korte video' })).not.toThrow(); // archived is not a duplicate
  });
});

describe('knowledge graph', () => {
  const entity = (id: string, title: string, rel: string[] = [], kind = 'idea') => ({
    id, kind, title, content: '', tags: [], status: 'active', priority: 'none', relations: rel.map((targetId) => ({ targetId, type: 'relates_to' })),
    source: { origin: 'user', capturedAt: '' }, meta: {}, createdAt: '', updatedAt: '',
  }) as never;

  it('merges identical records into one node with a count and de-duplicates edges', () => {
    const g = buildGraph([entity('a', 'Video'), entity('b', 'video '), entity('c', 'Plan', ['a', 'b', 'c']), entity('d', 'Video', [], 'task')]);
    expect(g.nodes.map((n) => [n.label, n.count])).toEqual([['Video', 2], ['Plan', 1], ['Video', 1]]);
    expect(g.edges).toEqual([{ from: 'c', to: 'a', type: 'relates_to' }]);
    expect(new Set(g.nodes.map((n) => n.id)).size).toBe(g.nodes.length);
  });

  it('treats titles that differ only in spaces, case or Unicode form as the same node', () => {
    const g = buildGraph([entity('a', 'Één  idee'), entity('b', 'één idee'), entity('c', 'E\u0301e\u0301n idee'.normalize('NFD')), entity('d', 'Ander idee', ['a', 'b'])]);
    expect(g.nodes.map((n) => [n.label, n.count])).toEqual([['Één idee', 3], ['Ander idee', 1]]);
    expect(g.edges).toHaveLength(1);
  });

  it('finds a duplicate with non-ASCII capitals, which SQLite lower() would miss', async () => {
    const app = makeApp();
    app.store.create({ kind: 'idea', title: 'Één idee over Ölfarbe' });
    expect(app.store.findDuplicate('idea', 'één   idee over ölfarbe')?.title).toBe('Één idee over Ölfarbe');
    expect(app.store.findDuplicate('task', 'één idee over ölfarbe')).toBeUndefined();
  });
});
