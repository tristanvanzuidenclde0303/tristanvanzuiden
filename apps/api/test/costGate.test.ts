import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_TOOLS } from '@sbos/agent-core';
import { PAID_ACTIONS, STANDARD_LIMITS_EUR, COST_UNKNOWN, costKind, type CostPlan } from '@sbos/types';
import { toolLoad } from '../src/services/costPlan';
import { withUsage } from '../src/services/usage';
import { startServer } from './helpers';
import { scripted } from './shortFactoryHelpers';

const NAMES = { fast: 'claude-haiku-5-5', standard: 'claude-sonnet-5-5', deep: 'claude-opus-5-5' };
const live = async (over: { unpriced?: boolean } = {}) => {
  const { model, asked } = scripted((req) => (/JSON/.test(req.prompt + (req.system ?? '')) ? undefined : 'Een antwoord.'));
  Object.assign(model, { models: over.unpriced ? { fast: 'x-1', standard: 'x-1', deep: 'x-1' } : NAMES });
  const ctx = await startServer({}, { mode: 'live', providers: { model } });
  return { ctx, asked };
};
const weekly = (ctx: Awaited<ReturnType<typeof startServer>>, headers: Record<string, string> = {}) => ctx.call('POST', '/api/youtube/packages', { idea: 'Vreemde ridders' }, headers);

describe('cost gate', () => {
  it('shows every cost first, starts nothing, and starts only after a yes for that amount', async () => {
    const { ctx, asked } = await live();
    const first = await weekly(ctx);
    expect(first.status).toBe(428);
    const cost = first.json.cost as CostPlan;
    expect(cost).toMatchObject({ mode: 'budget', overLimit: false, agents: ['youtube'], connectors: ['Claude'] });
    expect(cost.high).toBeGreaterThan(cost.low);
    expect(cost.taskLimit! * cost.eurPerUsd).toBeCloseTo(STANDARD_LIMITS_EUR.task, 1);
    expect(cost.dayLeft! * cost.eurPerUsd).toBeCloseTo(STANDARD_LIMITS_EUR.day, 1);
    expect(asked).toHaveLength(0);
    // A yes for less than it can cost is no yes.
    expect((await weekly(ctx, { 'x-cost-ok': String(cost.high / 2) })).status).toBe(428);
    expect((await weekly(ctx, { 'x-cost-ok': 'NaN' })).status).toBe(428);
    expect(asked).toHaveLength(0);
    await weekly(ctx, { 'x-cost-ok': String(cost.high) });
    expect(asked.length).toBeGreaterThan(0);
    const log = (await ctx.call('GET', '/api/costs/log')).json;
    expect(log[0]).toMatchObject({ action: expect.stringMatching(/Shorts-pakket/), highUsd: cost.high, approval: expect.stringMatching(/^Akkoord tot/), mode: 'budget' });
    expect(log[0].actualUsd).toBeGreaterThan(0);
    await ctx.close();
  });

  it('never starts an action with an unknown price, whatever the request says', async () => {
    const { ctx, asked } = await live({ unpriced: true });
    const res = await weekly(ctx, { 'x-cost-ok': '9999', 'x-cost-once': '1' });
    expect(res).toMatchObject({ status: 428, json: { error: COST_UNKNOWN } });
    expect(asked).toHaveLength(0);
    await ctx.close();
  });

  it('shows what the Jarvis voice costs first, and reads aloud only after a yes', async () => {
    const real = globalThis.fetch;
    let spoken = 0;
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (!String(input).startsWith('https://api.elevenlabs.io')) return real(input, init);
      if (String(input).includes('/user/subscription')) return Response.json({ tier: 'starter', character_count: 0, character_limit: 40_000 });
      spoken++;
      return new Response(new Uint8Array(48_000));
    });
    const ctx = await startServer({ ELEVENLABS_API_KEY: 'el-secret-123' }, { mode: 'live' });
    try {
      ctx.app.connectors.updateSettings({ voice: { voiceId: 'abcdefgh1234', voiceName: 'George' } });
      await ctx.app.connectors.update('elevenlabs', { enabled: true });
      const body = { text: 'Goedenavond. Alle systemen werken.', language: 'nl' };
      const first = await ctx.call('POST', '/api/voice/say', body);
      expect(first).toMatchObject({ status: 428, json: { cost: { connectors: ['ElevenLabs'] } } });
      expect(spoken).toBe(0);
      const yes = await ctx.call('POST', '/api/voice/say', body, { 'x-cost-ok': String(first.json.cost.high) });
      expect(yes.status).toBe(200);
      expect(Buffer.from(yes.json.audio, 'base64').subarray(0, 4).toString()).toBe('RIFF');
      expect(spoken).toBe(1);
      expect((await ctx.call('GET', '/api/costs/log')).json[0].actualUsd).toBeCloseTo((body.text.length / 1000) * 0.04);
    } finally {
      await ctx.close();
      vi.unstubAllGlobals();
    }
  });

  it('asks separately above the limit per task, for this one task only', async () => {
    const { ctx, asked } = await live();
    ctx.app.usage.updateSettings({ maxCostPerJobUsd: 0.001 });
    const cost = (await weekly(ctx)).json.cost as CostPlan;
    expect(cost.overLimit).toBe(true);
    expect((await weekly(ctx, { 'x-cost-ok': String(cost.high) })).json.error).toMatch(/de maximale schatting ligt boven de taaklimiet/);
    expect(asked).toHaveLength(0);
    await weekly(ctx, { 'x-cost-ok': String(cost.high), 'x-cost-once': '1' });
    expect(asked.length).toBeGreaterThan(0);
    expect(ctx.app.usage.settings().maxCostPerJobUsd).toBe(0.001); // the limit itself never moves
    expect((await weekly(ctx, { 'x-cost-ok': String(cost.high) })).status).toBe(428);
    await ctx.close();
  });

  it('keeps the day, week and month limit, also with a one-time approval', async () => {
    const { ctx, asked } = await live();
    for (const key of ['dailyBudgetUsd', 'weeklyBudgetUsd', 'monthlyBudgetUsd'] as const) {
      ctx.app.usage.updateSettings({ dailyBudgetUsd: 100, weeklyBudgetUsd: 100, monthlyBudgetUsd: 100, [key]: 0.0001 });
      expect((await weekly(ctx, { 'x-cost-ok': '99', 'x-cost-once': '1' })).json.error).toMatch(/past niet in je budget/);
    }
    expect(asked).toHaveLength(0);
    await ctx.close();
  });

  it('works in the cheaper mode that was picked', async () => {
    const { ctx, asked } = await live();
    const cost = (await weekly(ctx)).json.cost as CostPlan;
    expect(cost.cheaper).toMatchObject({ mode: 'free' });
    expect(cost.cheaper!.high).toBeLessThan(cost.high);
    await weekly(ctx, { 'x-cost-mode': 'free', 'x-cost-ok': String(cost.cheaper!.high) });
    expect(asked.every((r) => r.tier === 'fast')).toBe(true);
    expect(asked.length).toBeGreaterThan(0);
    await ctx.close();
  });

  it('lets free work run at once and writes it down as zero', async () => {
    const { ctx } = await live();
    await ctx.call('POST', '/api/youtube/subtitles', { text: 'Hallo daar.', durationSec: 5 });
    expect((await ctx.call('GET', '/api/costs/log')).json[0]).toMatchObject({ lowUsd: 0, highUsd: 0, actualUsd: 0, approval: 'Niet nodig: gratis' });
    await ctx.close();
  });

  it('exports the log without keys or formulas', async () => {
    const { ctx } = await live();
    const key = `sk-ant-api03-${'a'.repeat(40)}`;
    ctx.app.costLog.free(`=HYPERLINK("x") ${key}`, 'FFmpeg');
    const text = await (await fetch(`${ctx.base}/api/costs/log.csv`)).text();
    expect(text).not.toContain(key);
    expect(text).toContain(`"'=HYPERLINK`);
    expect(text).toMatch(/Werkelijk/);
    await ctx.close();
  });
});

describe('nothing slips past the cost gate', () => {
  it('knows the price of every tool that uses the language model', () => {
    const missing = ALL_TOOLS.filter((t) => t.requires?.includes('model') && !toolLoad(t.name, {}, 'full', 5).calls?.length).map((t) => t.name);
    expect(missing).toEqual([]);
  });

  it('has a price for every paid route, and every paid route exists', async () => {
    const routes = readFileSync(join(__dirname, '../src/http/routes.ts'), 'utf8');
    const planner = readFileSync(join(__dirname, '../src/services/costPlan.ts'), 'utf8');
    for (const a of PAID_ACTIONS) {
      expect(planner).toContain(`case '${a.key}'`);
      expect(routes).toContain(`'${a.path}'`);
    }
    expect(costKind('POST', '/api/youtube/weekly')).toBe('paid');
    expect(costKind('GET', '/api/youtube/weekly')).toBe('silent');
    expect(costKind('POST', '/api/voice/say')).toBe('paid');
  });

  it('refuses a model call that did not come through the gate', async () => {
    const { model, asked } = scripted(() => 'x');
    Object.assign(model, { models: NAMES });
    const ctx = await startServer({}, { mode: 'live', providers: { model } });
    // Every write route, called with an ordinary body and no yes: none of them may reach the model.
    const routes = readFileSync(join(__dirname, '../src/http/routes.ts'), 'utf8');
    const paths = [...routes.matchAll(/r\.post\('([^']+)'/g)].map((m) => m[1]).filter((p) => !/mode|shutdown|data|import/.test(p));
    expect(paths.length).toBeGreaterThan(60);
    const body = { text: 'Schrijf een plan', question: 'Wat staat er in mijn bestanden?', idea: 'ridders', theme: 'ridders', topic: 'ridders', start: true, source: 'model', kind: 'day', order: 'Maak 1 short over ridders', symbol: 'AAPL', title: 'x', platforms: ['youtube'], transcript: 'Een lang verhaal over ridders. '.repeat(20) };
    for (const p of paths) await ctx.call('POST', p.replace(/:\w+/g, 'x1'), body);
    expect(asked).toHaveLength(0);
    await ctx.close();
  });
});

describe('weekly limit and one task', () => {
  it('stops new calls when the week budget is used', async () => {
    const { ctx } = await live();
    ctx.app.usage.updateSettings({ weeklyBudgetUsd: 0.01, dailyBudgetUsd: null, monthlyBudgetUsd: null });
    await ctx.app.providers.model.generate({ prompt: 'x', tier: 'standard' });
    expect(ctx.app.usage.overview().weeklyLevel).toBe(100);
    await expect(withUsage({ purpose: 't' }, () => ctx.app.providers.model.generate({ prompt: 'x', tier: 'standard' }))).rejects.toThrow(/week/);
    await ctx.close();
  });
});
