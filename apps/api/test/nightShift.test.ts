import type { ModelProvider } from '@sbos/providers';
import { AUTOMATION_NEVER, NIGHT_SHIFT_ALLOWED, NIGHT_SHIFT_NEVER } from '@sbos/types';
import { createApp } from '../src/app';
import { withUsage } from '../src/services/usage';
import { NOW, makeApp, startServer } from './helpers';

const fakeModel: ModelProvider = {
  id: 'fake',
  demo: false,
  check: async () => ({ state: 'connected', id: 'fake', detail: 'ok' }),
  generate: async () => ({ text: 'antwoord', model: 'claude-sonnet-5-5', demo: false, usage: { inputTokens: 10_000, outputTokens: 5_000 } }),
};

describe('Night Shift: limits', () => {
  it('stops a job once it used its cost limit, before the next model call', async () => {
    const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model: fakeModel } });
    app.usage.updateSettings({ maxCostPerJobUsd: 0.01 });
    const call = () => withUsage({ jobId: 'job_c', purpose: 't' }, () => app.providers.model.generate({ prompt: 'x', tier: 'standard' }));
    await call();
    await expect(call()).rejects.toThrow(/kostenlimiet per taak/);
    // Another job has its own limit.
    await expect(withUsage({ jobId: 'job_d', purpose: 't' }, () => app.providers.model.generate({ prompt: 'x', tier: 'standard' }))).resolves.toBeTruthy();
    // No limit: null removes it.
    app.usage.updateSettings({ maxCostPerJobUsd: null });
    expect(app.usage.settings().maxCostPerJobUsd).toBeUndefined();
    await expect(call()).resolves.toBeTruthy();
    app.close();
  });

  it('switches an automation off after repeated failures, and says so', async () => {
    const app = makeApp({ DEMO_MODE: 'true' });
    app.usage.updateSettings({ automationErrorLimit: 2 });
    app.automations.setEnabled('daily-briefing', true);
    (app.automations as unknown as { execute: () => Promise<never> }).execute = async () => {
      throw new Error('bron niet bereikbaar');
    };
    const first = await app.automations.run('daily-briefing');
    expect(first).toMatchObject({ status: 'error' });
    expect(first.autoDisabled).toBeUndefined();
    expect(app.automations.list().find((a) => a.id === 'daily-briefing')).toMatchObject({ enabled: true, errorStreak: 1, lastStatus: 'error' });
    const second = await app.automations.run('daily-briefing');
    expect(second.autoDisabled).toBe(true);
    expect(second.error).toMatch(/Uitgezet na 2 mislukte runs op rij/);
    expect(app.automations.list().find((a) => a.id === 'daily-briefing')!.enabled).toBe(false);
    app.close();
  });

  it('shows expected cost and sources per automation', () => {
    const app = makeApp();
    const list = app.automations.list();
    expect(list.find((a) => a.id === 'draft-posts')).toMatchObject({ expectedCost: expect.stringMatching(/taalmodel/), sources: expect.arrayContaining(['taalmodel']) });
    expect(list.find((a) => a.id === 'daily-briefing')).toMatchObject({ expectedCost: 'geen modelkosten' });
    for (const a of list) expect(a.sources?.length).toBeGreaterThan(0);
    app.close();
  });

  it('lists what it may and may never do', () => {
    expect(NIGHT_SHIFT_ALLOWED.length).toBeGreaterThan(5);
    const never = [...AUTOMATION_NEVER.map((n) => n.label), ...NIGHT_SHIFT_NEVER].join(' ');
    for (const word of ['traden', 'publiceren', 'verwijderen', 'betalen', 'pushen', 'accounts', 'berichten', 'code', 'betaalde']) expect(never).toMatch(new RegExp(word));
  });
});

describe('morning report', () => {
  it('reports what ran, the drafts, errors, approvals and costs, and the pause', async () => {
    const s = await startServer({ DEMO_MODE: 'true' });
    try {
      await s.call('POST', '/api/automations/daily-briefing/run', {});
      await s.call('POST', '/api/automations/open-tasks-summary/run', {});
      const r = (await s.call('GET', '/api/night-shift/report')).json;
      expect(r.runs.map((x: { automationId: string }) => x.automationId).sort()).toEqual(['daily-briefing', 'open-tasks-summary']);
      expect(r.agents).toEqual(['work']);
      expect(r.drafts.length).toBeGreaterThan(0);
      expect(r).toMatchObject({ paused: false, errors: [], rendersRunning: 0, costKnown: true });
      expect(typeof r.approvalsPending).toBe('number');
      expect(r.runs[0].sources.length).toBeGreaterThan(0);

      await s.call('POST', '/api/costs/pause', { paused: true });
      expect((await s.call('POST', '/api/automations/daily-briefing/run', {})).status).toBe(423);
      const paused = (await s.call('GET', '/api/night-shift/report')).json;
      expect(paused.paused).toBe(true);
      expect(paused.pausedAt).toBeTruthy();
    } finally {
      await s.close();
    }
  });
});
