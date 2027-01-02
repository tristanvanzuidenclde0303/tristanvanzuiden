import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app';
import { AUTOMATIONS, nextRun } from '../src/services/automations';
import { makeApp } from './helpers';

describe('automations', () => {
  it('defines the eleven workflows, each for one agent, all drafts-only and disabled by default', () => {
    const app = makeApp();
    const list = app.automations.list();
    expect(list.map((a) => a.id)).toEqual([
      'daily-briefing',
      'weekly-planning',
      'collect-content-ideas',
      'open-tasks-summary',
      'repo-changes',
      'draft-posts',
      'video-suggestions',
      'youtube-analysis',
      'scheduled-research',
      'project-updates',
      'marketing-report',
      'channel-daily',
      'shorts-check',
      'cost-watch',
    ]);
    expect(list.every((a) => !!a.agentId)).toBe(true);
    expect(app.automations.problems).toEqual([]);
    expect(list.every((a) => a.draftsOnly && !a.enabled)).toBe(true);
    expect(AUTOMATIONS).toHaveLength(14);
  });

  it.each(AUTOMATIONS.map((a) => a.id))('%s runs and creates only drafts, never approvals', async (id) => {
    const app = makeApp({ DEMO_MODE: 'true' });
    const run = await app.automations.run(id);
    expect(run.status).toBe('ok');
    for (const draftId of run.createdDrafts) {
      const entity = app.store.get(draftId);
      if (entity) expect(['automation', 'graphify', 'demo', 'external']).toContain(entity.source.origin);
      const content = await app.docs.content.get(draftId);
      expect(entity?.status === 'draft' || content?.status === 'draft').toBe(true);
    }
    expect(await app.docs.approvals.list()).toHaveLength(0);
  });

  it('only fires enabled automations at their scheduled time, once per day', async () => {
    let now = new Date(2026, 11, 17, 7, 0);
    const app = makeApp({}, () => now);
    await app.automations.tick();
    expect(app.automations.runs()).toHaveLength(0);
    app.automations.setEnabled('daily-briefing', true);
    await app.automations.tick();
    await app.automations.tick();
    expect(app.automations.runs()).toHaveLength(1);
    now = new Date(2026, 11, 17, 7, 1);
    await app.automations.tick();
    expect(app.automations.runs()).toHaveLength(1);
  });

  it('refuses any tool outside the drafts-only list for a background job, and logs it', async () => {
    const app = makeApp({ DEMO_MODE: 'true' });
    for (const tool of ['github.create_pull_request', 'video.render', 'content.approve', 'memory.save', 'tasks.create']) {
      const r = await app.registry.execute(tool, {}, { requestedBy: 'automation' });
      expect(r).toMatchObject({ status: 'error', error: expect.stringContaining('niet toegestaan') });
    }
    expect(await app.docs.approvals.list()).toHaveLength(0);
    const logs = await app.docs.logs.list(10);
    expect(logs.every((l: { status: string }) => l.status === 'blocked')).toBe(true);
    // The same tool is still fine for you.
    expect((await app.registry.execute('memory.save', { kind: 'note', title: 'x' }, { requestedBy: 'user' })).status).toBe('ok');
  });

  it('every automation only uses drafts-only tools', () => {
    for (const a of AUTOMATIONS) for (const t of a.tools) expect(['graphify.query', 'content.draft', 'video.prepare']).toContain(t);
  });

  it('catches up a missed run once later that day, but not when switched on after the time', async () => {
    let now = new Date(2026, 11, 17, 6, 0);
    const app = makeApp({}, () => now);
    app.automations.setEnabled('daily-briefing', true);
    now = new Date(2026, 11, 17, 9, 15); // laptop was asleep at 07:00
    await app.automations.tick();
    await app.automations.tick();
    expect(app.automations.runs().map((r) => r.trigger)).toEqual(['catch_up']);

    const late = makeApp({}, () => new Date(2026, 11, 17, 12, 0));
    late.automations.setEnabled('daily-briefing', true);
    await late.automations.tick();
    expect(late.automations.runs()).toHaveLength(0);
    expect(late.automations.list().find((a) => a.id === 'daily-briefing')?.nextRunAt).toBe(new Date(2026, 11, 18, 7, 0).toISOString());
  });

  it('does not run twice on the same day after a restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sbos-auto-'));
    const now = () => new Date(2026, 11, 17, 7, 0);
    const first = createApp({ env: {}, mode: 'demo', dbPath: join(dir, 'db.sqlite'), now });
    first.automations.setEnabled('daily-briefing', true);
    await first.automations.tick();
    first.close();
    const second = createApp({ env: {}, mode: 'demo', dbPath: join(dir, 'db.sqlite'), now: () => new Date(2026, 11, 17, 7, 3) });
    await second.automations.tick();
    expect(second.automations.runs()).toHaveLength(1);
    second.close();
  });

  it('refuses a second run of the same job while one is running', async () => {
    const app = makeApp({ DEMO_MODE: 'true' });
    const a = app.automations.run('repo-changes');
    await expect(app.automations.run('repo-changes')).rejects.toMatchObject({ status: 409 });
    await a;
  });

  it('keep or throw away a draft; a decision is final', async () => {
    const app = makeApp({ DEMO_MODE: 'true' });
    const run = await app.automations.run('open-tasks-summary');
    const [draft] = run.drafts!;
    expect(draft.section).toBe('brain');
    expect(app.automations.decideDraft(run.id, draft.id, true).status).toBe('open');
    expect(app.store.get(draft.id)?.status).toBe('open');
    expect(() => app.automations.decideDraft(run.id, draft.id, false)).toThrow(/al beslist/);
    expect(app.automations.runs()[0].drafts?.[0].status).toBe('open');

    const other = await app.automations.run('weekly-planning');
    app.automations.decideDraft(other.id, other.drafts![0].id, false);
    expect(app.store.get(other.drafts![0].id)).toBeUndefined();
    expect(app.automations.runs()[0].drafts?.[0].status).toBe('verwijderd');
  });

  it('nextRun skips days that are not on the schedule', () => {
    const weekly = AUTOMATIONS.find((a) => a.id === 'weekly-planning')!; // Mondays 08:00
    expect(nextRun(weekly, new Date(2026, 11, 17, 12, 0))?.getDay()).toBe(1);
  });

  it('persists the enabled flag', () => {
    const app = makeApp();
    app.automations.setEnabled('weekly-planning', true);
    expect(app.automations.list().find((a) => a.id === 'weekly-planning')?.enabled).toBe(true);
  });
});
