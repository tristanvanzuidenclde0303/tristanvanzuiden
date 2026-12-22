import { isChat } from '../src/services/jarvis';
import { startServer } from './helpers';
import { scripted } from './shortFactoryHelpers';

const live = async () => {
  const { model, asked } = scripted(() => 'Dat is Parijs, boss.');
  Object.assign(model, { models: { fast: 'claude-haiku-5-5', standard: 'claude-sonnet-5-5', deep: 'claude-opus-5-5' } });
  return { ctx: await startServer({}, { mode: 'live', providers: { model } }), asked };
};

describe('talking to Jarvis', () => {
  it('knows an ordinary question from a command', () => {
    expect(isChat('inbox', 'Wat is de hoofdstad van Frankrijk?')).toBe(true);
    expect(isChat('code_question', 'Hoe werkt een vulkaan?')).toBe(true);
    expect(isChat('code_question', 'Hoe werkt de code van de planner?')).toBe(false);
    expect(isChat('inbox', 'Onthoud dat de sleutel bij oma ligt')).toBe(false);
    expect(isChat('create_task', 'taak: melk kopen')).toBe(false);
  });

  it('answers a question without saving or changing anything, inside the amount you agreed to', async () => {
    const { ctx, asked } = await live();
    const text = 'Wat is de hoofdstad van Frankrijk?';
    const looked = await ctx.call('POST', '/api/command', { text, chat: true, speech: { confidence: 0.9, edited: false } });
    expect(looked.json).toMatchObject({ needsConfirmation: false, run: { chat: true, status: 'planned' } });
    const body = { text, language: 'nl', history: [{ you: 'Hallo', jarvis: 'Goedenavond, boss.' }] };
    expect((await ctx.call('POST', '/api/voice/chat', body)).status).toBe(428);
    expect(asked).toHaveLength(0);
    const yes = await ctx.call('POST', '/api/voice/chat', body, { 'x-cost-ok': '0.01' });
    expect(yes).toMatchObject({ status: 200, json: { reply: 'Dat is Parijs, boss.', origin: 'model' } });
    expect(asked[0]).toMatchObject({ tier: 'fast', prompt: expect.stringMatching(/Requests waiting for approval: 0[\s\S]*Goedenavond, boss[\s\S]*hoofdstad/) });
    expect((await ctx.call('GET', '/api/entities')).json).toEqual([]);
    await ctx.close();
  });

  it('still only plans what you ask it to make', async () => {
    const { ctx } = await live();
    const res = await ctx.call('POST', '/api/command', { text: 'taak: melk kopen', chat: true, speech: { confidence: 0.9, edited: false } });
    expect(res.json).toMatchObject({ needsConfirmation: true, run: { status: 'planned' } });
    expect(res.json.run.chat).toBeUndefined();
    expect((await ctx.call('GET', '/api/entities')).json).toEqual([]);
    await ctx.close();
  });
});
