import type { ChannelStats } from '@sbos/types';
import { createApp } from '../src/app';
import { makeApp, NOW } from './helpers';

const stats: ChannelStats = {
  channelId: 'UC1',
  title: 'Mijn kanaal',
  subscribers: 1200,
  views: 50_000,
  videoCount: 3,
  origin: 'external',
  fetchedAt: '2026-12-17T08:00:00.000Z',
  videos: [
    { id: 'a', title: 'Lange video', publishedAt: '2026-12-01T10:00:00Z', views: 3000 },
    { id: 'b', title: 'Short één', publishedAt: '2026-12-05T10:00:00Z', views: 9000, isShort: true },
    { id: 'c', title: 'Oude video', publishedAt: '2025-01-01T10:00:00Z', views: 20000 },
  ],
};

describe('automations per agent (phase 5)', () => {
  it('YouTube analysis reads only the official source and says so; no connection means no draft', async () => {
    const live = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { youtube: { demo: false, check: async () => ({ state: 'connected', id: 'yt', detail: 'ok' }), stats: async () => stats } } });
    const run = await live.automations.run('youtube-analysis');
    expect(run.status).toBe('ok');
    const note = live.store.get(run.createdDrafts[0])!;
    expect(note).toMatchObject({ status: 'draft', source: { origin: 'external' } });
    expect(note.content).toMatch(/YouTube Data API \(officieel, alleen lezen\)/);
    expect(note.content).toMatch(/Oude video: 20\.000 weergaven/);
    expect(note.content).toMatch(/Shorts: 1, gemiddeld 9\.000/);

    const off = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW });
    const failed = await off.automations.run('youtube-analysis');
    expect(failed.status).toBe('error');
    expect(failed.error).toMatch(/niet verbonden/);
    expect(failed.createdDrafts).toEqual([]);
  });

  it('scheduled research only proposes questions: no search, no approval, no cost', async () => {
    const app = makeApp();
    app.store.create({ kind: 'project', title: 'Podcast lanceren', status: 'active' });
    const fromProjects = await app.automations.run('scheduled-research');
    expect(fromProjects.status).toBe('ok');
    expect(fromProjects.drafts?.[0].proposals?.[0]).toMatch(/Podcast lanceren/);

    // One proposal per day: throw the first away before running again.
    app.automations.decideDraft(fromProjects.id, fromProjects.createdDrafts[0], false);
    app.automations.setSettings('scheduled-research', { topics: ['  AI-video tools ', 'AI-video tools', 'Belasting zzp'] });
    expect(app.automations.list().find((a) => a.id === 'scheduled-research')?.settings?.topics).toEqual(['AI-video tools', 'Belasting zzp']);
    const own = await app.automations.run('scheduled-research');
    expect(own.error).toBeUndefined();
    expect(own.drafts?.[0].proposals).toHaveLength(2);
    expect(app.store.get(own.createdDrafts[0])?.content).toMatch(/niets gezocht/);
    expect(await app.docs.approvals.list()).toHaveLength(0);
    expect(app.usage.searchesToday()).toBe(0);
    expect(() => app.automations.setSettings('daily-briefing', { topics: ['x'] })).toThrow(/geen instellingen/);
  });

  it('project updates and the marketing report are drafts from your own data', async () => {
    const app = makeApp();
    expect((await app.automations.run('project-updates')).summary).toMatch(/Geen actieve projecten/);
    const p = app.store.create({ kind: 'project', title: 'Website', status: 'active' });
    app.store.create({ kind: 'task', title: 'Teksten schrijven', status: 'open', relations: [{ targetId: p.id, type: 'part_of' }], meta: { dueDate: '2026-12-01' } });
    const upd = await app.automations.run('project-updates');
    const body = app.store.get(upd.createdDrafts[0])!.content;
    expect(body).toMatch(/## Website/);
    expect(body).toMatch(/Te laat \(1\)/);

    const rep = await app.automations.run('marketing-report');
    expect(rep.status).toBe('ok');
    expect(app.store.get(rep.createdDrafts[0])?.content).toMatch(/Geen bereik- of klikcijfers/);
  });

  it('books costs on the agent and can switch off all jobs of one agent', async () => {
    const app = makeApp({ DEMO_MODE: 'true' });
    await app.automations.run('draft-posts');
    const records = app.usage.records() as { agentId: string }[];
    if (records.length) expect(records.every((r) => r.agentId === 'marketing')).toBe(true);

    app.automations.setEnabled('project-updates', true);
    app.automations.setEnabled('daily-briefing', true);
    app.automations.setEnabled('marketing-report', true);
    const work = app.automations.disableAgent('work');
    expect(work.every((a) => !a.enabled)).toBe(true);
    expect(app.automations.list().find((a) => a.id === 'marketing-report')?.enabled).toBe(true);
    expect(() => app.automations.disableAgent('trading')).toThrow(/geen automations/);
  });
});
