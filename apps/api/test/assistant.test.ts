import { startServer } from './helpers';

const run = async (ctx: Awaited<ReturnType<typeof startServer>>, text: string, contextId?: string) => {
  const plan = (await ctx.call('POST', '/api/command/plan', { text, contextId })).json;
  if (plan.status !== 'planned') return { plan, run: plan };
  await ctx.call('POST', `/api/command/runs/${plan.id}/start`);
  return { plan, run: await ctx.app.commands.wait(plan.id) };
};

describe('central assistant: plan first, then only concepts', () => {
  it('every plan shows understanding, sources, action, result, uncertainty and approval before anything runs', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const before = (await ctx.call('GET', '/api/entities')).json.length;
    const plan = (await ctx.call('POST', '/api/command/plan', { text: 'Maak vijf marketingideeën' })).json;
    expect(plan).toMatchObject({
      status: 'planned',
      intent: { key: 'marketing_ideas', label: 'Marketingideeën' },
      skill: { name: 'marketing-planner', version: '1.1.0' },
      steps: [{ tool: 'assistant.write', policy: 'auto', external: true, sends: expect.stringMatching(/taalmodel/) }],
      approval: { required: false, reason: expect.stringMatching(/niets gepubliceerd of verstuurd/) },
    });
    expect(plan.expected).toMatch(/5 ideeën als conceptnotitie/);
    expect(plan.sources.map((s: { kind: string }) => s.kind)).toEqual(['text', 'model']);
    expect(plan.uncertainties.join(' ')).toMatch(/DEMO DATA.*geen marktonderzoek/s);
    // planning wrote nothing
    expect((await ctx.call('GET', '/api/entities')).json.length).toBe(before);
    await ctx.close();
  });

  it('runs marketing, trading and priorities into your own Second Brain only', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const marketing = await run(ctx, 'Maak vijf marketingideeën');
    expect(marketing.run).toMatchObject({ status: 'completed', result: { origin: 'demo', summary: expect.stringMatching(/^Concept bewaard als notitie/) } });

    const trading = await run(ctx, 'Maak een paper-tradingplan');
    expect(trading.plan.skill.name).toBe('trading-analyst');
    const { entity: note } = (await ctx.call("GET", `/api/entities/${trading.run.result.data.id}`)).json;
    expect(note.tags).toEqual(['trading', 'paper-trading', 'concept']);
    expect(note.content).toMatch(/geen financieel advies.*plaatst nooit orders/s);

    await ctx.call('POST', '/api/entities', { kind: 'task', title: 'Factuur sturen', status: 'open', priority: 'high' });
    const prio = await run(ctx, 'Welke taken zijn het belangrijkst?');
    expect(prio.run.result.summary).toMatch(/Belangrijkst: "Factuur sturen" \(hoge prioriteit\)/);
    expect((await ctx.call('GET', '/api/approvals?status=pending')).json).toEqual([]);
    await ctx.close();
  });

  it('summarises the files linked to a project and finds relevant files locally', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const project = (await ctx.call('POST', '/api/entities', { kind: 'project', title: 'Webshop XYZ' })).json;
    await ctx.call('POST', '/api/entities', { kind: 'source', title: 'Offerte Webshop XYZ', content: 'Prijzen.', relations: [{ targetId: project.id, type: 'part_of' }] });
    const summary = await run(ctx, 'Vat mijn bestanden over dit project samen', project.id);
    expect(summary.plan.sources[0]).toMatchObject({ kind: 'memory', label: 'project "Webshop XYZ"' });
    expect(summary.run).toMatchObject({ status: 'completed', result: { summary: expect.stringMatching(/^Samenvatting bewaard/) } });

    const relevant = await run(ctx, 'Welke bestanden zijn relevant voor deze opdracht?', project.id);
    expect(relevant.plan.steps[0]).toMatchObject({ tool: 'files.relevant', external: false });
    expect(relevant.plan.approval.reason).toMatch(/Er gaat niets naar buiten/);
    expect(relevant.run.result.data.files.map((f: { title: string }) => f.title)).toContain('Offerte Webshop XYZ');
    await ctx.close();
  });

  it('"Analyseer deze codewijziging" uses the newest change from Code Lab, or says there is none', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const none = (await ctx.call('POST', '/api/command/plan', { text: 'Analyseer deze codewijziging' })).json;
    expect(none).toMatchObject({ status: 'blocked', blocked: expect.stringMatching(/nog geen voorbereide codewijziging/) });

    ctx.app.store.putDocument('change_sets', { id: 'chg_1', status: 'draft', title: 'Knop toevoegen', summary: 's', files: [{ path: 'a.ts', action: 'modify', reason: 'r' }], diff: '--- a/a.ts\n+++ b/a.ts\n@@\n-x\n+y', impact: {}, testsToAdd: [], risks: [], changelog: '', createdAt: '2026-12-17T08:00:00Z' });
    const review = await run(ctx, 'Analyseer deze codewijziging');
    expect(review.plan.sources[0]).toMatchObject({ kind: 'code', label: 'Codewijziging "Knop toevoegen"' });
    expect(review.run).toMatchObject({ status: 'completed', result: { summary: 'Review bewaard als conceptnotitie: "Codereview: Knop toevoegen".' } });
    // the change itself is untouched
    expect(ctx.app.store.getDocument('change_sets', 'chg_1')).toMatchObject({ status: 'draft' });
    await ctx.close();
  });
});
