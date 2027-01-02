import { BrainStore } from '../src/store/BrainStore';

const store = () => new BrainStore(':memory:', () => new Date('2026-12-17T09:00:00Z'));

describe('BrainStore', () => {
  it('creates entities with tags, status, timestamps and provenance', () => {
    const s = store();
    const e = s.create({ kind: 'idea', title: ' Podcast ', tags: ['#AI', 'ai', 'Content'] });
    expect(e).toMatchObject({ title: 'Podcast', tags: ['ai', 'content'], status: 'active', source: { origin: 'user' } });
    expect(e.createdAt).toBe('2026-12-17T09:00:00.000Z');
    expect(s.get(e.id)).toEqual(e);
  });

  it('supports every entity kind', () => {
    const s = store();
    for (const kind of ['inbox', 'idea', 'project', 'goal', 'task', 'decision', 'note', 'source', 'contact', 'content_concept', 'routine', 'preference'] as const) {
      expect(s.create({ kind, title: kind }).kind).toBe(kind);
    }
    expect(s.all()).toHaveLength(12);
  });

  it('searches by text, kind, status and tag; escapes LIKE wildcards', () => {
    const s = store();
    s.create({ kind: 'idea', title: 'Video over focus', tags: ['video'] });
    s.create({ kind: 'task', title: 'Focus-sessie plannen', status: 'open' });
    s.create({ kind: 'note', title: '100% zeker' });
    expect(s.find({ q: 'focus' })).toHaveLength(2);
    expect(s.find({ q: 'focus', kind: 'task' })).toHaveLength(1);
    expect(s.find({ tag: 'video' })).toHaveLength(1);
    expect(s.find({ status: 'open' })).toHaveLength(1);
    expect(s.find({ q: '%' })).toHaveLength(1);
  });

  it('rejects relations to unknown entities and lists related items both ways', () => {
    const s = store();
    expect(() => s.create({ kind: 'task', title: 'x', relations: [{ targetId: 'nope', type: 'part_of' }] })).toThrow();
    const p = s.create({ kind: 'project', title: 'P' });
    const t = s.create({ kind: 'task', title: 'T', relations: [{ targetId: p.id, type: 'part_of' }] });
    expect(s.related(p.id).map((e) => e.id)).toEqual([t.id]);
    expect(s.related(t.id).map((e) => e.id)).toEqual([p.id]);
  });

  it('deleting an entity removes dangling relations', () => {
    const s = store();
    const p = s.create({ kind: 'project', title: 'P' });
    const t = s.create({ kind: 'task', title: 'T', relations: [{ targetId: p.id, type: 'part_of' }] });
    expect(s.delete(p.id)).toBe(true);
    expect(s.get(t.id)?.relations).toEqual([]);
    expect(s.delete(p.id)).toBe(false);
  });

  it('exports and wipes everything', () => {
    const s = store();
    s.create({ kind: 'note', title: 'n' });
    s.putDocument('voice_turns', { id: 'v1', transcript: 'hoi' });
    const dump = s.exportAll();
    expect(dump.entities).toHaveLength(1);
    expect(dump.documents.voice_turns).toHaveLength(1);
    s.wipe();
    expect(s.exportAll()).toMatchObject({ entities: [], documents: {} });
  });
});
