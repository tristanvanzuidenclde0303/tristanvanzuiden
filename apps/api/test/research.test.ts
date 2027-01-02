import type Anthropic from '@anthropic-ai/sdk';
import type { ModelProvider, ResearchRequest } from '@sbos/providers';
import { anthropicResearch } from '@sbos/providers';
import { planCommand, splitResearch } from '@sbos/agent-core';
import type { ResearchReport } from '@sbos/types';
import { createApp } from '../src/app';
import { NOW, makeApp, startServer } from './helpers';

/** A connected model that can search: it cites two real-looking pages and reports two searches. */
function searchingModel(answer = 'Kort antwoord. [1]\n\nAannames:\n- Het gaat om Nederland.\n\nOnzekerheden:\n- Cijfers van 2025.') {
  const research: ResearchRequest[] = [];
  const model: ModelProvider = {
    id: 'fake',
    demo: false,
    check: async () => ({ state: 'connected', id: 'fake', detail: 'ok', meta: { standard: 'claude-sonnet-5-5' } }),
    generate: async (req) => ({
      text: /^YouTube-onderwerpen over:/m.test(req.prompt)
        ? JSON.stringify([
            { title: 'Echt idee', angle: 'Hoek', why: 'Volgens [1]', format: 'long', basedOn: ['kanaal', 'research'], sources: [1, 7] },
            { title: 'Zonder bron', angle: 'Hoek 2', why: 'Gevoel', format: 'short', basedOn: ['research'], sources: [] },
          ])
        : JSON.stringify([{ text: 'SPAREN!', composition: 'gezicht links', colors: 'geel', emotion: 'blij', frameHint: '' }]),
      model: 'claude-sonnet-5-5',
      demo: false,
      usage: { inputTokens: 1000, outputTokens: 500 },
    }),
    async research(req) {
      research.push(req);
      return {
        text: answer,
        sources: [{ url: 'https://example.org/a', title: 'Bron A', quote: 'citaat' }],
        queries: ['sparen trends'],
        searches: 2,
        model: 'claude-sonnet-5-5',
        demo: false,
        usage: { inputTokens: 2000, outputTokens: 400 },
      };
    },
  };
  return { model, research };
}

const live = () => {
  const fake = searchingModel();
  const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model: fake.model } });
  return { app, research: fake.research };
};

describe('web research', () => {
  it('waits for approval, then saves a report with sources, assumptions and uncertainties', async () => {
    const { app, research } = live();
    const asked = await app.research.request({ question: 'Wat zijn trends in sparen?', maxSearches: 3 });
    expect(asked.status).toBe('pending_approval');
    expect(research).toHaveLength(0); // nothing left the computer yet
    const approval = await app.docs.approvals.get((asked as { approvalId: string }).approvalId);
    expect(approval?.details?.sends).toMatch(/Wat zijn trends in sparen\?/);
    expect(approval?.risk).toBe('medium');

    const res = await app.registry.approveAndRun(approval!.id);
    expect(res.status).toBe('ok');
    const report = (res as { data: ResearchReport }).data;
    expect(report).toMatchObject({ answer: 'Kort antwoord. [1]', assumptions: ['Het gaat om Nederland.'], uncertainties: ['Cijfers van 2025.'], searches: 2, origin: 'model' });
    expect(app.research.list().map((r) => r.id)).toEqual([report.id]);
    expect(research[0].maxSearches).toBe(3);

    // Two searches at $0.01 plus Sonnet tokens: 2000 × $2 + 400 × $10 per million = $0.008.
    const rec = app.usage.records()[0];
    expect(rec.webSearches).toBe(2);
    expect(rec.costUsd).toBeCloseTo(0.028, 6);
    expect(app.usage.overview().searchesToday).toBe(2);
    expect(app.research.delete(report.id)).toEqual({ deleted: true });
    app.close();
  });

  it('stops at the daily search limit and caps searches per research', async () => {
    const { app, research } = live();
    app.usage.updateSettings({ maxSearchesPerResearch: 2, maxWebSearchesPerDay: 3 });
    const run = async () => {
      const asked = (await app.research.request({ question: 'Vraag over sparen', maxSearches: 10 })) as { approvalId: string };
      return app.registry.approveAndRun(asked.approvalId);
    };
    expect((await run()).status).toBe('ok');
    expect(research[0].maxSearches).toBe(2);
    expect((await run()).status).toBe('ok');
    expect(research[1].maxSearches).toBe(1); // only one search left today
    const third = await run();
    expect(third).toMatchObject({ status: 'error', error: expect.stringMatching(/maximum van 3 webzoekopdrachten per dag/) });
    expect(research).toHaveLength(2);

    app.usage.updateSettings({ maxWebSearchesPerDay: 0 });
    expect(await run()).toMatchObject({ status: 'error', error: expect.stringMatching(/staat uit/) });
    app.close();
  });

  it('does not search while paused, and automations can never search', async () => {
    const { app, research } = live();
    app.usage.setPaused(true);
    const asked = (await app.research.request({ question: 'Vraag over sparen' })) as { approvalId: string };
    await expect(app.registry.approveAndRun(asked.approvalId)).rejects.toMatchObject({ status: 423, message: expect.stringMatching(/pauze/) });
    // The request is kept: it still waits for you after resuming.
    expect((await app.docs.approvals.get(asked.approvalId))?.status).toBe('pending');
    expect(research).toHaveLength(0);
    app.usage.setPaused(false);
    const auto = await app.registry.execute('web.search', { question: 'Vraag over sparen' }, { requestedBy: 'automation' });
    expect(auto).toMatchObject({ status: 'error', error: expect.stringMatching(/Automations maken alleen concepten/) });
    expect(research).toHaveLength(0);
    app.close();
  });

  it('books approved research on the agent that owns it', async () => {
    const fake = searchingModel();
    const ctx = await startServer({}, { mode: 'live', providers: { model: fake.model } });
    const asked = (await ctx.call('POST', '/api/research', { question: 'Trends rond sparen', purpose: 'youtube_topics' })).json;
    expect(asked.status).toBe('pending_approval');
    expect((await ctx.call('POST', `/api/approvals/${asked.approvalId}/approve`, {})).status).toBe(428); // costs first
    expect((await ctx.call('POST', `/api/approvals/${asked.approvalId}/approve`, {}, { 'x-cost-ok': '1' })).json.status).toBe('ok');
    const records = (await ctx.call('GET', '/api/costs/records')).json;
    expect(records[0]).toMatchObject({ agentId: 'youtube', webSearches: 2 });
    expect((await ctx.call('GET', '/api/research')).json[0].purpose).toBe('youtube_topics');
    expect((await ctx.call('POST', '/api/research', { question: 'x' })).status).toBe(400);
    const tools = (await ctx.call('GET', '/api/tool-registry')).json as { id: string; status: string; detail: string; agents: string[] }[];
    expect(tools.find((t) => t.id === 'web')).toMatchObject({ status: 'permission', agents: ['youtube', 'research'] });
    await ctx.close();
  });

  it('splits the answer from its assumptions and uncertainties', () => {
    expect(splitResearch('A\nB\n\n**Onzekerheden:**\n- u1\n\n## Aannames\n1. a1\n- a2')).toMatchObject({ answer: 'A\nB', assumptions: ['a1', 'a2'], uncertainties: ['u1'] });
    expect(splitResearch('Alleen tekst')).toEqual({ answer: 'Alleen tekst', summary: '', insights: [], contradictions: [], assumptions: [], uncertainties: [], nextSteps: [] });
    expect(
      splitResearch('Tekst [1]\n\nSamenvatting:\nKort gezegd A.\nEn B.\n\nKerninzichten:\n- i1 [1]\n\nTegenstrijdigheden:\n- bron 1 zegt X, bron 2 Y\n\nAannames:\n- a1\n\nOnzekerheden:\n- u1\n\nVervolgstappen:\n- s1\n- s2'),
    ).toEqual({ answer: 'Tekst [1]', summary: 'Kort gezegd A. En B.', insights: ['i1 [1]'], contradictions: ['bron 1 zegt X, bron 2 Y'], assumptions: ['a1'], uncertainties: ['u1'], nextSteps: ['s1', 's2'] });
  });

  it('keeps only sources the search returned, numbers them and continues a paused turn', async () => {
    const calls: unknown[] = [];
    const replies = [
      {
        model: 'claude-sonnet-5-5',
        stop_reason: 'pause_turn',
        usage: { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 1 } },
        content: [
          { type: 'server_tool_use', name: 'web_search', input: { query: 'sparen 2026' } },
          { type: 'text', text: 'Eerste feit.', citations: [{ type: 'web_search_result_location', url: 'https://a.nl', title: 'A', cited_text: 'x' }] },
        ],
      },
      {
        model: 'claude-sonnet-5-5',
        stop_reason: 'end_turn',
        usage: { input_tokens: 200, output_tokens: 20, server_tool_use: { web_search_requests: 1 } },
        content: [
          { type: 'text', text: ' Tweede feit.', citations: [{ type: 'web_search_result_location', url: 'https://b.nl', title: null, cited_text: 'y' }, { type: 'web_search_result_location', url: 'https://a.nl', title: 'A', cited_text: 'x' }] },
          { type: 'text', text: ' Zonder bron.' },
        ],
      },
    ];
    const client = { beta: { messages: { create: async (body: unknown) => (calls.push(body), replies.shift()) } } } as unknown as Anthropic;
    const r = await anthropicResearch(client, 'claude-sonnet-5-5', 'medium', { question: 'Q', maxSearches: 4 });
    expect(r.text).toBe('Eerste feit. [1] Tweede feit. [2][1] Zonder bron.');
    expect(r.sources).toEqual([
      { url: 'https://a.nl', title: 'A', quote: 'x' },
      { url: 'https://b.nl', title: 'https://b.nl', quote: 'y' },
    ]);
    expect(r).toMatchObject({ queries: ['sparen 2026'], searches: 2, usage: { inputTokens: 300, outputTokens: 30 } });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({ tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4, allowed_callers: ['direct'] }], fallbacks: 'default' });
    expect((calls[1] as { messages: unknown[] }).messages).toHaveLength(2); // the paused turn went back unchanged
  });

  it('keeps the pages it found when the answer cites none, and says so', async () => {
    const page = (n: number) => ({ type: 'web_search_result', url: `https://museum.org/${n}`, title: `Pagina ${n}` });
    const content = [
      // As from code execution: the results sit in the answer, but no sentence points at them.
      { type: 'web_search_tool_result', content: [page(1), page(2), page(1)] },
      { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'max_uses_exceeded' } },
      { type: 'text', text: 'Een feit zonder verwijzing.' },
    ];
    const client = { beta: { messages: { create: async () => ({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content }) } } } as never;
    const r = await anthropicResearch(client, 'claude-sonnet-5-5', 'medium', { question: 'Q', maxSearches: 2 });
    expect(r.sources).toEqual([{ url: 'https://museum.org/1', title: 'Pagina 1' }, { url: 'https://museum.org/2', title: 'Pagina 2' }]);
    expect(r.uncited).toBe(true);
    const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model: { ...searchingModel().model, research: async () => r } } });
    const asked = (await app.research.request({ question: 'Beerputten' })) as { approvalId: string };
    const report = ((await app.registry.approveAndRun(asked.approvalId)) as { data: ResearchReport }).data;
    expect(report.sources).toHaveLength(2);
    expect(report.uncertainties[0]).toMatch(/geen bron per zin/);
    app.close();
  });

  it('plans "zoek op internet" as an approval-only web search', () => {
    const plan = planCommand({ text: 'Zoek op internet naar de nieuwste trends in sparen', entities: [] } as never);
    expect(plan.intent).toBe('web_research');
    expect(plan.steps).toEqual([expect.objectContaining({ tool: 'web.search', input: { question: 'de nieuwste trends in sparen' } })]);
  });
});

describe('YouTube planning', () => {
  it('only claims channel numbers or sources it really had', async () => {
    const { app } = live();
    const asked = (await app.research.request({ question: 'Trends rond sparen', purpose: 'youtube_topics' })) as { approvalId: string };
    const report = ((await app.registry.approveAndRun(asked.approvalId)) as { data: ResearchReport }).data;
    const { topics, basedOn } = await app.youtubePlan.topics({ theme: 'sparen', researchId: report.id });
    expect(basedOn).toMatchObject({ channel: false, research: 'Trends rond sparen' });
    // No channel connected → "kanaal" dropped; source 7 does not exist → dropped; no source left → "model".
    expect(topics.map((t) => [t.title, t.basedOn, t.sources])).toEqual([
      ['Echt idee', ['research'], [1]],
      ['Zonder bron', ['model'], []],
    ]);
    expect(app.youtubePlan.listTopics()).toHaveLength(2);
    app.close();
  });

  it('keeps a content calendar and makes thumbnail concepts, all locally', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const made = (await ctx.call('POST', '/api/youtube/topics', { theme: 'sparen' })).json;
    expect(made.topics[0]).toMatchObject({ origin: 'demo', basedOn: ['model'] });
    const item = (await ctx.call('POST', '/api/youtube/plan', { title: 'Buffer opbouwen', date: '2026-12-24', topicId: made.topics[0].id })).json;
    expect(item).toMatchObject({ stage: 'idee', format: 'long' });
    expect((await ctx.call('POST', '/api/youtube/plan', { title: 'x', date: '24-12-2026' })).status).toBe(400);
    expect((await ctx.call('PATCH', `/api/youtube/plan/${item.id}`, { stage: 'opname' })).json.stage).toBe('opname');
    expect((await ctx.call('PATCH', `/api/youtube/plan/${item.id}`, { stage: 'gepubliceerd' })).status).toBe(400);
    const withThumbs = (await ctx.call('POST', `/api/youtube/plan/${item.id}/thumbnails`, {})).json;
    expect(withThumbs.thumbnails.concepts).toHaveLength(3);
    expect(withThumbs.thumbnails.origin).toBe('demo');
    await ctx.call('POST', '/api/youtube/plan', { title: 'Eerder', date: '2026-12-20' });
    expect((await ctx.call('GET', '/api/youtube/plan')).json.map((p: { title: string }) => p.title)).toEqual(['Eerder', 'Buffer opbouwen']);
    expect((await ctx.call('DELETE', `/api/youtube/plan/${item.id}`)).json).toEqual({ deleted: true });
    await ctx.close();
  });

  it('demo research is labelled DEMO DATA', async () => {
    const app = makeApp();
    const asked = (await app.research.request({ question: 'Trends rond sparen' })) as { approvalId: string };
    const report = ((await app.registry.approveAndRun(asked.approvalId)) as { data: ResearchReport }).data;
    expect(report.origin).toBe('demo');
    expect(report.answer).toMatch(/DEMO DATA/);
    expect(report.sources[0].title).toMatch(/^DEMO DATA/);
    app.close();
  });
});
