import { startServer } from './helpers';

describe('push-to-talk commands', () => {
  it('a spoken command that only reads runs straight away', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const res = (await ctx.call('POST', '/api/command', { text: 'Analyseer wat er in mijn repository veranderd is', demo: true })).json;
    expect(res.needsConfirmation).toBe(false);
    expect(res.run.status).toBe('completed');
    await ctx.close();
  });

  it('a spoken command that writes is only planned, and runs after execute', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const res = (await ctx.call('POST', '/api/command', { text: 'idee: korte video over mijn ochtendroutine', demo: true })).json;
    expect(res).toMatchObject({ needsConfirmation: true, run: { status: 'planned', source: 'voice' } });
    // Nothing was saved yet.
    expect((await ctx.call('GET', '/api/entities?kind=idea')).json).toEqual([]);
    expect((await ctx.call('GET', '/api/logs')).json).toEqual([]);

    const done = (await ctx.call('POST', `/api/command/runs/${res.run.id}/execute`)).json;
    expect(done.run.status).toBe('completed');
    expect((await ctx.call('GET', '/api/entities?kind=idea')).json).toHaveLength(1);

    // A second execute is refused.
    expect((await ctx.call('POST', `/api/command/runs/${res.run.id}/execute`)).status).toBe(409);
    expect((await ctx.call('POST', '/api/command/runs/onbekend/execute')).status).toBe(404);
    await ctx.close();
  });

  it('unclear speech never plans an action that sends text out; reading still works', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const unclear = { confidence: 0.4, edited: false };
    const blocked = (await ctx.call('POST', '/api/command', { text: 'schrijf een linkedin post over sparen', demo: true, speech: unclear })).json;
    expect(blocked.run.status).toBe('blocked');
    expect(blocked.run.speech).toMatchObject({ confidence: 0.4, unclear: true });
    expect(blocked.reply).toMatch(/niet duidelijk genoeg verstaan/);
    expect((await ctx.call('POST', `/api/command/runs/${blocked.run.id}/execute`)).status).toBe(409);

    // One word is unclear too, whatever the confidence.
    expect((await ctx.call('POST', '/api/command', { text: 'linkedinpost', demo: true, speech: { confidence: 0.99, edited: false } })).json.run.speech.unclear).toBe(true);

    // Checked or edited by you: planned as usual, still waiting for Uitvoeren.
    const checked = (await ctx.call('POST', '/api/command', { text: 'schrijf een linkedin post over sparen', demo: true, speech: { ...unclear, checked: true } })).json;
    expect(checked).toMatchObject({ needsConfirmation: true, run: { status: 'planned', speech: { unclear: false } } });

    // Reading only: allowed even when unclear.
    const search = (await ctx.call('POST', '/api/command', { text: 'zoek mijn notities over sparen', demo: true, speech: unclear })).json;
    expect(search.run.status).toBe('completed');
    await ctx.close();
  });

  it('demo input is refused in Live Mode', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    expect((await ctx.call('POST', '/api/command', { text: 'idee: x', demo: true })).status).toBe(400);
    await ctx.close();
  });
});
