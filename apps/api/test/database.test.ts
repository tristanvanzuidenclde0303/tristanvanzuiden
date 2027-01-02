import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrainStore } from '../src/store/BrainStore';
import { SCHEMA_VERSION } from '../src/store/migrations';
import { NOW, startServer } from './helpers';

describe('second-brain database: relationships', () => {
  it('stores relations in their own table and returns them in order', () => {
    const store = new BrainStore(':memory:', () => NOW);
    const p = store.create({ kind: 'project', title: 'P' });
    const g = store.create({ kind: 'goal', title: 'G' });
    const t = store.create({ kind: 'task', title: 'T', relations: [{ targetId: p.id, type: 'part_of' }, { targetId: g.id, type: 'supports' }, { targetId: p.id, type: 'part_of' }] });
    expect(t.relations).toEqual([{ targetId: p.id, type: 'part_of' }, { targetId: g.id, type: 'supports' }]);
    expect(store.get(t.id)!.relations).toEqual(t.relations);
    expect(store.relationsOf(p.id).incoming).toEqual([{ sourceId: t.id, targetId: p.id, type: 'part_of' }]);
    expect(store.related(p.id).map((e) => e.id)).toEqual([t.id]);
  });

  it('refuses unknown targets, unknown types and silently drops self-links', () => {
    const store = new BrainStore(':memory:', () => NOW);
    const a = store.create({ kind: 'note', title: 'A' });
    expect(() => store.create({ kind: 'note', title: 'B', relations: [{ targetId: 'nope', type: 'relates_to' }] })).toThrow(/onbekend item/);
    expect(() => store.update(a.id, { relations: [{ targetId: a.id, type: 'bogus' as never }] })).toThrow(/relatietype/);
    expect(store.update(a.id, { relations: [{ targetId: a.id, type: 'relates_to' }] }).relations).toEqual([]);
    // a failed create leaves nothing behind
    expect(store.all().map((e) => e.title)).toEqual(['A']);
  });

  it('removes relations both ways on delete, and records that in the audit trail', () => {
    const store = new BrainStore(':memory:', () => NOW);
    const p = store.create({ kind: 'project', title: 'P' });
    const t = store.create({ kind: 'task', title: 'T', relations: [{ targetId: p.id, type: 'part_of' }] });
    store.delete(p.id);
    expect(store.get(t.id)!.relations).toEqual([]);
    expect(store.history(t.id)[0]).toMatchObject({ action: 'updated', changes: { relations: { to: [] } } });
    expect(Number((store.db.prepare('SELECT count(*) AS n FROM relations').get() as { n: number }).n)).toBe(0);
  });

  it('migrates relations stored as JSON into the table, dropping dangling links', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sbos-rel-'));
    try {
      const path = join(dir, 'live.sqlite');
      const db = new DatabaseSync(path);
      db.exec(`CREATE TABLE entities (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'none', relations TEXT NOT NULL DEFAULT '[]', source TEXT NOT NULL, meta TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE documents (collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (collection, id));
        CREATE TABLE audit_history (id INTEGER PRIMARY KEY AUTOINCREMENT, entity_id TEXT NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, changes TEXT NOT NULL);
        INSERT INTO entities VALUES ('p','project','P','','[]','active','none','[]','{"origin":"user"}','{}','2026-01-01','2026-01-01');
        INSERT INTO entities VALUES ('t','task','T','','[]','active','none','[{"targetId":"p","type":"part_of"},{"targetId":"gone","type":"supports"}]','{"origin":"user"}','{}','2026-01-02','2026-01-02');
        PRAGMA user_version = 2;`);
      db.close();
      const store = new BrainStore(path, () => NOW);
      expect(store.get('t')!.relations).toEqual([{ targetId: 'p', type: 'part_of' }]);
      expect(Number((store.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)).toBe(SCHEMA_VERSION);
      store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('second-brain database: fields per record type', () => {
  it('validates known fields and keeps unknown ones', () => {
    const store = new BrainStore(':memory:', () => NOW);
    const c = store.create({ kind: 'contact', title: 'Sam', meta: { email: 'sam@example.com', phone: '+31 6 1234 5678', note: 'vrij veld' } });
    expect(c.meta).toEqual({ email: 'sam@example.com', phone: '+31 6 1234 5678', note: 'vrij veld' });
    expect(() => store.create({ kind: 'contact', title: 'Kim', meta: { email: 'geen-mail' } })).toThrow();
    expect(() => store.create({ kind: 'source', title: 'Bron', meta: { url: 'javascript:alert(1)' } })).toThrow();
    const r = store.create({ kind: 'routine', title: 'Weekreview', meta: { cadence: 'weekly', dayOfWeek: 5, time: '16:00' } });
    expect(r.meta).toEqual({ cadence: 'weekly', dayOfWeek: '5', time: '16:00' });
    expect(() => store.update(r.id, { meta: { cadence: 'hourly' } })).toThrow();
    // empty values remove a field
    expect(store.update(c.id, { meta: { ...c.meta, phone: '' } }).meta).not.toHaveProperty('phone');
  });
});

describe('second-brain database: source files over HTTP', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  let dir: string;
  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'sbos-files-'));
    ctx = await startServer({ FILES_MAX_MB: '1' }, { dataDir: dir });
  });
  afterEach(async () => {
    await ctx.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const upload = (id: string, data: string | Buffer, name = 'notities.txt', type = 'text/plain') =>
    fetch(`${ctx.base}/api/entities/${id}/files?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: typeof data === "string" ? data : new Uint8Array(data),
    });
  const blobCount = () => {
    const root = join(dir, 'live-files');
    return existsSync(root) ? readdirSync(root).flatMap((d) => readdirSync(join(root, d))).length : 0;
  };

  it('uploads, lists, downloads safely and deletes a file', async () => {
    const source = (await ctx.call('POST', '/api/entities', { kind: 'source', title: 'Artikel' })).json;
    const res = await upload(source.id, 'hallo wereld', 'notities ü.txt');
    expect(res.status).toBe(200);
    const file = await res.json();
    expect(file).toMatchObject({ name: 'notities ü.txt', mime: 'text/plain', size: 12 });
    expect((await ctx.call('GET', `/api/entities/${source.id}/files`)).json).toHaveLength(1);

    const dl = await fetch(`${ctx.base}/api/files/${file.id}`);
    expect(await dl.text()).toBe('hallo wereld');
    expect(dl.headers.get('content-disposition')).toMatch(/^attachment; filename="notities _.txt"; filename\*=UTF-8''notities%20%C3%BC\.txt$/);
    expect(dl.headers.get('content-security-policy')).toContain('sandbox');
    expect(blobCount()).toBe(1);

    expect((await ctx.call('DELETE', `/api/files/${file.id}`)).status).toBe(204);
    expect(blobCount()).toBe(0);
    expect(ctx.app.store.history(source.id)[0].changes).toHaveProperty('files');
  });

  it('serves unknown types as octet-stream, so uploaded HTML never renders', async () => {
    const source = (await ctx.call('POST', '/api/entities', { kind: 'source', title: 'Pagina' })).json;
    const file = await (await upload(source.id, '<script>alert(1)</script>', 'x.html', 'text/html')).json();
    const dl = await fetch(`${ctx.base}/api/files/${file.id}`);
    expect(dl.headers.get('content-type')).toBe('application/octet-stream');
  });

  it('stores identical contents once and removes them only when unused', async () => {
    const a = (await ctx.call('POST', '/api/entities', { kind: 'source', title: 'A' })).json;
    const b = (await ctx.call('POST', '/api/entities', { kind: 'source', title: 'B' })).json;
    await upload(a.id, 'zelfde');
    await upload(b.id, 'zelfde');
    expect(blobCount()).toBe(1);
    await ctx.call('DELETE', `/api/entities/${a.id}`);
    expect(blobCount()).toBe(1);
    await ctx.call('DELETE', `/api/entities/${b.id}`);
    expect(blobCount()).toBe(0);
  });

  it('refuses bad uploads', async () => {
    const s = (await ctx.call('POST', '/api/entities', { kind: 'source', title: 'S' })).json;
    expect((await upload(s.id, Buffer.alloc(1024 * 1024 + 1))).status).toBe(413);
    expect((await upload(s.id, 'x', '../etc/passwd')).status).toBe(400);
    expect((await upload(s.id, '')).status).toBe(400);
    expect((await upload('onbekend', 'x')).status).toBe(404);
    const json = await fetch(`${ctx.base}/api/entities/${s.id}/files?name=a.txt`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' });
    expect(json.status).toBe(415);
    expect(blobCount()).toBe(0);
  });

  it('includes relations and files in the export, and wipes file contents with everything else', async () => {
    const s = (await ctx.call('POST', '/api/entities', { kind: 'source', title: 'S' })).json;
    await ctx.call('POST', '/api/entities', { kind: 'note', title: 'N', relations: [{ targetId: s.id, type: 'relates_to' }] });
    await upload(s.id, 'inhoud');
    const exp = (await ctx.call('GET', '/api/export')).json;
    expect(exp.relations).toHaveLength(1);
    expect(exp.files).toHaveLength(1);
    await ctx.call('DELETE', '/api/data?confirm=DELETE-ALL');
    expect(blobCount()).toBe(0);
  });
});
