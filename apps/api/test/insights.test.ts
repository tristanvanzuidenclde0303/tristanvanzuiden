import type { BrainEntity } from '@sbos/types';
import { clusterIdeas, dailyBriefing, findDecisions, findStale, nextBestAction } from '../src/services/insights';

const now = new Date('2026-12-17T09:00:00Z');
let n = 0;
function e(partial: Partial<BrainEntity>): BrainEntity {
  n++;
  return {
    id: `e${n}`,
    kind: 'task',
    title: `item ${n}`,
    content: '',
    priority: 'none',
    tags: [],
    status: 'open',
    relations: [],
    source: { origin: 'user', capturedAt: now.toISOString() },
    meta: {},
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
    ...partial,
  };
}

describe('insights', () => {
  it('next best action prefers overdue and high priority tasks and explains why', () => {
    const low = e({ title: 'low', priority: 'low' });
    const overdue = e({ title: 'overdue', meta: { dueDate: '2026-12-15' } });
    const high = e({ title: 'high', priority: 'high' });
    const result = nextBestAction([low, high, overdue], now);
    expect(result.entity?.title).toBe('overdue');
    expect(result.reason).toMatch(/deadline/);
  });

  it('next best action falls back to the inbox, then to nothing', () => {
    expect(nextBestAction([e({ kind: 'inbox', title: 'gedachte' })], now).entity?.title).toBe('gedachte');
    expect(nextBestAction([], now).entity).toBeNull();
  });

  it('finds stale open items only', () => {
    const old = e({ updatedAt: '2026-11-01T00:00:00.000Z' });
    const oldDone = e({ status: 'done', updatedAt: '2026-11-01T00:00:00.000Z' });
    const fresh = e({});
    expect(findStale([old, oldDone, fresh], now).map((x) => x.id)).toEqual([old.id]);
  });

  it('clusters ideas sharing a tag', () => {
    const clusters = clusterIdeas([
      e({ kind: 'idea', tags: ['video'] }),
      e({ kind: 'project', tags: ['video', 'code'] }),
      e({ kind: 'idea', tags: ['code'] }),
      e({ kind: 'idea', tags: ['solo'] }),
    ]);
    expect(clusters.map((c) => c.tag).sort()).toEqual(['code', 'video']);
  });

  it('finds earlier decisions by text', () => {
    const d = e({ kind: 'decision', title: 'Geen meetings op vrijdag', status: 'done' });
    expect(findDecisions([d, e({})], 'vrijdag')).toEqual([d]);
    expect(findDecisions([d], 'maandag')).toEqual([]);
  });

  it('builds a daily briefing', () => {
    const b = dailyBriefing(
      [e({ kind: 'project', status: 'active' }), e({ meta: { dueDate: '2026-12-19' } }), e({ kind: 'inbox' })],
      now,
      2,
    );
    expect(b).toMatchObject({ date: '2026-12-17', inboxCount: 1, pendingApprovals: 2 });
    expect(b.focus).toHaveLength(1);
    expect(b.dueSoon).toHaveLength(1);
  });
});
