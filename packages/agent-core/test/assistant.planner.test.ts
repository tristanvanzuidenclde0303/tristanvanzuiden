import type { BrainEntity } from '@sbos/types';
import { parseCount, planCommand } from '../src/planner';
import { rankTasks, relevantFiles } from '../src/services/insights';

const at = (d: string) => `2026-12-${d}T09:00:00Z`;
const e = (id: string, kind: BrainEntity['kind'], title: string, extra: Partial<BrainEntity> = {}): BrainEntity => ({
  id, kind, title, content: '', tags: [], status: 'active', priority: 'none', relations: [], meta: {},
  source: { origin: 'user', capturedAt: at('01') }, createdAt: at('01'), updatedAt: at('01'), ...extra,
});
const project = e('p1', 'project', 'Webshop', { relations: [{ targetId: 's1', type: 'relates_to' }] });
const offerte = e('s1', 'source', 'Offerte webshop.pdf', { content: 'Prijs en planning van de webshop.' });
const brief = e('n2', 'note', 'Briefing klant', { relations: [{ targetId: 'p1', type: 'part_of' }], tags: ['werk'] });
const lonely = e('p2', 'project', 'Podcast');
const video = e('v1', 'note', 'Transcript lange video over focus', { content: 'In deze video leg ik uit hoe ik plan…' });
const strategy = e('t1', 'note', 'Moving average crossover', { content: 'Koop als de 50-daags boven de 200-daags gaat.', tags: ['trading'] });
const entities = [project, offerte, brief, lonely, video, strategy];
const plan = (text: string, selected?: BrainEntity) => planCommand({ text, entities, selected });

describe('central assistant: every example is understood', () => {
  it.each([
    ['Maak mijn planning voor vandaag.', 'today', 'brain.today'],
    ['Welke taken zijn het belangrijkst?', 'priorities', 'brain.priorities'],
    ['Maak vijf marketingideeën.', 'marketing_ideas', 'assistant.write'],
    ['Schrijf drie Instagram-posts.', 'content', 'content.draft'],
    ['Maak een TikTok- of YouTube Shorts-script', 'content', 'content.draft'],
    ['Maak een contentkalender voor volgende week.', 'content_calendar', 'content.draft'],
    ['Maak een paper-tradingplan.', 'paper_trading', 'assistant.write'],
    ['Leg de moving average crossover strategie voor trading uit', 'trading_explain', 'assistant.write'],
  ])('"%s" → %s', (text, intent, tool) => {
    const p = plan(text);
    expect(p.intent).toBe(intent);
    expect(p.blocked).toBeUndefined();
    expect(p.steps[0].tool).toBe(tool);
    expect(p.sources?.length).toBeGreaterThan(0);
    expect(p.expected).toBeTruthy();
  });

  it('counts: "vijf marketingideeën" asks for 5, "drie Instagram-posts" for 3 variants', () => {
    expect(plan('Maak vijf marketingideeën.').steps[0].input).toMatchObject({ task: 'marketing_ideas', count: 5 });
    expect(plan('Schrijf drie Instagram-posts.').steps[0].input).toMatchObject({ format: 'instagram_post', count: 3 });
    expect(plan('Maak een LinkedIn-post over 2 jaar ondernemen').steps[0].input).not.toHaveProperty('count');
    expect(parseCount('tien ideeën')).toBe(10);
  });

  it('short video script uses the vertical-video format', () => {
    expect(plan('Maak een TikTok- of YouTube Shorts-script').steps[0].input).toMatchObject({ format: 'short_script' });
  });

  it('"Maak een LinkedIn-versie van dit idee" needs the open item and then uses it', () => {
    expect(plan('Maak een LinkedIn-versie van dit idee').blocked).toMatch(/Waar gaat het over/);
    const p = plan('Maak een LinkedIn-versie van dit idee', brief);
    expect(p).toMatchObject({ intent: 'content', context: { id: 'n2', how: 'selected' } });
    expect(p.sources?.[0]).toMatchObject({ kind: 'memory', label: 'note "Briefing klant"' });
  });

  it('"Zet deze lange video om in drie korte video-ideeën" uses the open transcript', () => {
    expect(plan('Zet deze lange video om in drie korte video-ideeën').blocked).toMatch(/Welke video/);
    const p = plan('Zet deze lange video om in drie korte video-ideeën', video);
    expect(p).toMatchObject({ intent: 'short_video_ideas', skill: 'video-editor', context: { id: 'v1' } });
    expect(p.steps[0].input).toMatchObject({ task: 'short_video_ideas', count: 3, contextId: 'v1' });
    expect(p.uncertainties?.join(' ')).toMatch(/beeld zelf wordt niet bekeken/);
  });

  it('"Vat mijn bestanden over dit project samen" lists the linked files as sources', () => {
    expect(plan('Vat mijn bestanden over dit project samen').blocked).toMatch(/Over welk project/);
    expect(plan('Vat mijn bestanden over dit project samen', lonely).blocked).toMatch(/nog geen bronnen of notities gekoppeld/);
    const p = plan('Vat mijn bestanden over dit project samen', project);
    expect(p).toMatchObject({ intent: 'file_summary', skill: 'research-assistant', steps: [{ tool: 'files.summarize', input: { contextId: 'p1' } }] });
    expect(p.sources?.find((s) => s.kind === 'files')).toMatchObject({ label: '2 gekoppelde bestanden en notities' });
  });

  it('"Welke bestanden zijn relevant voor deze opdracht?" searches locally', () => {
    expect(plan('Welke bestanden zijn relevant voor deze opdracht?').blocked).toMatch(/Voor welke opdracht/);
    const p = plan('Welke bestanden zijn relevant voor deze opdracht?', project);
    expect(p.steps[0]).toMatchObject({ tool: 'files.relevant', input: { query: 'Webshop', contextId: 'p1' } });
    expect(plan('Welke bestanden zijn relevant voor de webshop?').steps[0].input).toMatchObject({ query: 'Webshop', contextId: 'p1' });
    expect(plan('Welke bestanden zijn relevant voor mijn belastingaangifte?').steps[0].input).toEqual({ query: 'mijn belastingaangifte', contextId: undefined });
  });

  it('"Analyseer deze codewijziging" is resolved by the command service; a pasted diff is used directly', () => {
    expect(plan('Analyseer deze codewijziging')).toMatchObject({ intent: 'code_review', skill: 'code-reviewer', resolve: 'latest_change', steps: [] });
    const p = plan('Review dit:\ndiff --git a/x.ts b/x.ts\n--- a/x.ts\n+++ b/x.ts\n@@ -1 +1 @@\n-a\n+b');
    expect(p.steps[0]).toMatchObject({ tool: 'code.analyze_change', input: { diff: expect.stringContaining('+b') } });
  });

  it('"Leg deze tradingstrategie uit" uses the open note and says it is not advice', () => {
    expect(plan('Leg deze tradingstrategie uit').blocked).toMatch(/Welke strategie/);
    const p = plan('Leg deze tradingstrategie uit', strategy);
    expect(p).toMatchObject({ intent: 'trading_explain', skill: 'trading-analyst', context: { id: 't1' } });
    expect(p.uncertainties?.join(' ')).toMatch(/geen financieel advies/);
    expect(plan('Maak een paper-tradingplan.').uncertainties?.join(' ')).toMatch(/nooit een order/);
  });

  it('an unknown command still says what it understood and what is uncertain', () => {
    const p = plan('bananen');
    expect(p.intent).toBe('inbox');
    expect(p.uncertainties?.[0]).toMatch(/Niet herkend/);
  });
});

describe('insights for the assistant', () => {
  const now = new Date('2026-12-17T09:00:00Z');
  it('ranks tasks with reasons', () => {
    const tasks = [
      e('a', 'task', 'Later', { status: 'open' }),
      e('b', 'task', 'Brandt', { status: 'open', priority: 'high', meta: { dueDate: '2026-12-16' } }),
    ];
    const ranked = rankTasks(tasks, now);
    expect(ranked.map((r) => r.task.id)).toEqual(['b', 'a']);
    expect(ranked[0].reasons).toEqual(['hoge prioriteit', 'over de deadline']);
  });

  it('finds relevant files by link, tag and words, never archived ones', () => {
    const archived = e('s9', 'source', 'Oude offerte webshop', { status: 'archived' });
    const found = relevantFiles('webshop', [...entities, archived], project);
    expect(found.map((f) => f.entity.id)).toEqual(['s1', 'n2']);
    expect(found[0].reasons[0]).toBe('gekoppeld aan "Webshop"');
  });
});
