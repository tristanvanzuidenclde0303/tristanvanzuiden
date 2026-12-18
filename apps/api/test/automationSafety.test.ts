import { AUTOMATION_FORBIDDEN_TOOL, AUTOMATION_NEVER, AUTOMATION_TOOLS, TOOL_NAMES, automationToolProblems } from '@sbos/types';
import { AutomationService } from '../src/services/automations';
import { makeApp, startServer } from './helpers';

describe('automation safety', () => {
  it('starts with everything off: no automation, no planner', () => {
    const app = makeApp();
    expect(app.automations.list().some((a) => a.enabled)).toBe(false);
    expect(app.automations.scheduler()).toMatchObject({ running: false, enabled: false, fromEnv: false, problems: [] });
  });

  it('names the six things an automation never does', () => {
    expect(AUTOMATION_NEVER.map((n) => n.id)).toEqual(['trade', 'publish', 'delete', 'pay', 'push', 'accounts']);
  });

  it('allows only tools that need no approval and are not a forbidden action', () => {
    const app = makeApp();
    expect(automationToolProblems(app.registry.describe())).toEqual([]);
    for (const t of app.registry.describe()) if ((AUTOMATION_TOOLS as readonly string[]).includes(t.name)) expect(t.policy, t.name).toBe('auto');
    // Every tool that trades, publishes, deletes, pays, pushes or changes accounts is outside the list.
    const forbidden = TOOL_NAMES.filter((n) => AUTOMATION_FORBIDDEN_TOOL.test(n));
    expect(forbidden).toEqual(expect.arrayContaining(['video.render', 'github.create_pull_request']));
    for (const t of app.registry.describe()) if (t.policy === 'approval') expect(AUTOMATION_TOOLS as readonly string[]).not.toContain(t.name);
    for (const n of forbidden) expect(AUTOMATION_TOOLS as readonly string[]).not.toContain(n);
  });

  it.each(['github.create_pull_request', 'github.prepare_change', 'content.schedule', 'content.approve', 'video.render', 'memory.save', 'tasks.create'])('refuses %s for a background job, without queuing an approval', async (name) => {
    const app = makeApp();
    const r = await app.registry.execute(name, {}, { requestedBy: 'automation' });
    expect(r.status).toBe('error');
    expect(r.status === 'error' && r.error).toMatch(/niet toegestaan voor een achtergrondtaak/);
    expect(app.store.listDocuments('approvals')).toHaveLength(0);
  });

  it('refuses a tool on the list that suddenly needs approval (defence in depth)', async () => {
    const app = makeApp();
    const problems = automationToolProblems(app.registry.describe().map((t) => (t.name === 'content.draft' ? { ...t, policy: 'approval' } : t)));
    expect(problems.join(' ')).toMatch(/content.draft vraagt om goedkeuring/);
  });

  it('blocks every run when the start-up check finds a problem', async () => {
    const app = makeApp();
    const registry = { describe: () => app.registry.describe().map((t) => (t.name === 'content.draft' ? { ...t, policy: 'approval' } : t)), execute: app.registry.execute.bind(app.registry) };
    const svc = new AutomationService(app.store, registry as never, () => new Date());
    expect(svc.problems.length).toBeGreaterThan(0);
    await expect(svc.run('daily-briefing')).rejects.toThrow(/veiligheidscontrole/);
    expect(() => svc.setEnabled('daily-briefing', true)).toThrow(/veiligheidscontrole/);
    expect(() => svc.setScheduler(true)).toThrow(/veiligheidscontrole/);
  });

  it('"Alles uitzetten" turns off the planner and every automation', async () => {
    const s = await startServer();
    try {
      await s.call('POST', '/api/automations/daily-briefing/enabled', { enabled: true });
      await s.call('POST', '/api/automations/scheduler', { enabled: true });
      const stopped = await s.call('POST', '/api/automations/stop-all', {});
      expect(stopped.json).toMatchObject({ running: false, enabled: false });
      const list = (await s.call('GET', '/api/automations')).json;
      expect(list.automations.some((a: { enabled: boolean }) => a.enabled)).toBe(false);
    } finally {
      await s.close();
    }
  });

  it('cannot reach Trading Lab: no automation and no allowed tool touches trades', () => {
    expect((AUTOMATION_TOOLS as readonly string[]).some((t) => /trad/i.test(t))).toBe(false);
  });
});
