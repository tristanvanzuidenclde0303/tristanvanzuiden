import { describe, expect, it } from 'vitest';
import { planCommand } from '@sbos/agent-core';
import { SF_TOPICS, isReadOnlyRun, type ChannelStats, type SfRun } from '@sbos/types';
import { channelReport, nextShortReport } from '../src/services/reports';
import { startServer } from './helpers';

const intent = (text: string) => planCommand({ text, entities: [] }).intent;

describe('answers without a model', () => {
  it('recognises the questions and leaves other commands alone', () => {
    for (const t of ['Hoeveel heb ik vandaag uitgegeven?', 'Wat zijn mijn kosten?', 'Hoeveel tokens heb ik gebruikt?']) expect(intent(t), t).toBe('costs');
    for (const t of ['Hoe doen mijn Shorts het?', 'Hoeveel views heb ik?', 'Hoe gaat het met mijn kanaal?', 'Welke video doet het het best?']) expect(intent(t), t).toBe('channel');
    for (const t of ['Wat wordt mijn volgende Short?', 'Welke Short moet ik maken?']) expect(intent(t), t).toBe('short_topic');
    expect(intent('taak: mijn kosten bekijken')).toBe('create_task');
    expect(intent('Wat moet ik vandaag doen?')).toBe('today');
    expect(['costs', 'channel', 'short_topic']).not.toContain(intent('Wat kosten appels?'));
    expect(intent('Zet deze lange video om in drie korte video-ideeën')).toBe('short_video_ideas');
  });

  it('runs all three from start to finish without booking any costs', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    for (const [text, tool, says] of [
      ['Hoeveel heb ik uitgegeven?', 'costs.report', /^Vandaag heb je €/],
      ['Hoe doen mijn Shorts het?', 'youtube.report', /^DEMO DATA\. Je kanaal heeft/],
      ['Wat wordt mijn volgende Short?', 'shorts.next', /^Maak hierna "/],
    ] as const) {
      const plan = (await ctx.call('POST', '/api/command/plan', { text })).json;
      expect(plan, text).toMatchObject({ status: 'planned', steps: [{ tool }] });
      expect(isReadOnlyRun(plan)).toBe(true);
      expect((await ctx.call('POST', `/api/command/runs/${plan.id}/start`)).status).toBeLessThan(300);
      const run = await ctx.app.commands.wait(plan.id);
      expect(run).toMatchObject({ status: 'completed', result: { summary: expect.stringMatching(says) } });
    }
    expect(ctx.app.usage.records()).toEqual([]);
    await ctx.close();
  });

  it('ranks by views per day and does not call a winner too early', () => {
    const stats = { subscribers: 1, views: 0, videos: [
      { id: 'a', title: 'Oud', publishedAt: '2026-12-01T00:00:00Z', views: 50 },
      { id: 'b', title: 'Nieuw', publishedAt: '2026-12-21T00:00:00Z', views: 10 },
    ], origin: 'external' } as unknown as ChannelStats;
    const r = channelReport(stats, new Date('2026-12-22T00:00:00Z'));
    expect(r.lines.map((l) => l.title)).toEqual(['Nieuw', 'Oud']);
    expect(r.answer).toMatch(/1 abonnee en 60 views\..*nog te vroeg/);
  });

  it('skips stories you already made, but not test or stopped orders', () => {
    const run = (i: number, extra: Partial<SfRun> = {}) => ({ order: SF_TOPICS[i].order, status: 'review', test: false, ...extra }) as SfRun;
    expect(nextShortReport([run(0)]).answer).toContain(SF_TOPICS[1].label);
    expect(nextShortReport([run(0, { test: true }), run(1, { status: 'stopped' })]).answer).toContain(SF_TOPICS[0].label);
    expect(nextShortReport(SF_TOPICS.map((_, i) => run(i))).answer).toMatch(/alle verhalen/);
  });
});
