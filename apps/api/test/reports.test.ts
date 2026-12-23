import { describe, expect, it } from 'vitest';
import { planCommand } from '@sbos/agent-core';
import { SF_TOPICS, isReadOnlyRun, type ChannelStats, type SfRun } from '@sbos/types';
import { DataApiYouTubeProvider } from '@sbos/providers';
import { channelLookReport, channelReport, checkShortsReport, nextShortReport } from '../src/services/reports';
import { claudeSkills, skillHead } from '../src/services/claudeSkills';
import { makeApp, startServer } from './helpers';

const intent = (text: string) => planCommand({ text, entities: [] }).intent;

describe('answers without a model', () => {
  it('recognises the questions and leaves other commands alone', () => {
    for (const t of ['Hoeveel heb ik vandaag uitgegeven?', 'Wat zijn mijn kosten?', 'Hoeveel tokens heb ik gebruikt?']) expect(intent(t), t).toBe('costs');
    for (const t of ['Hoe doen mijn Shorts het?', 'Hoeveel views heb ik?', 'Hoe gaat het met mijn kanaal?', 'Welke video doet het het best?']) expect(intent(t), t).toBe('channel');
    for (const t of ['Wat wordt mijn volgende Short?', 'Welke Short moet ik maken?']) expect(intent(t), t).toBe('short_topic');
    for (const t of ['Zijn mijn Shorts goed?', 'Controleer mijn Shorts']) expect(intent(t), t).toBe('short_check');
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
      ['Zijn mijn Shorts goed?', 'shorts.check', /^Er wacht geen Short/],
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

  it('names what is missing on the channel, and stays quiet when it looks good', async () => {
    const answers: Record<string, unknown> = {
      channels: { items: [{ brandingSettings: { channel: { description: 'Leuk', keywords: 'history', unsubscribedTrailer: 'a' }, image: { bannerExternalUrl: 'x' } } }] },
      videos: { items: [{ id: 'a', snippet: { title: 'Caesar', description: 'Tekst #history', publishedAt: '2026-12-22T12:00:00Z' } }, { id: 'b', snippet: { title: 'Nero', description: 'Tekst', publishedAt: '2026-12-23T12:00:00Z' } }] },
      playlists: { items: [{ id: 'PL1' }] },
      UUx: { items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] },
      PL1: { items: [], nextPageToken: 'p2' },
      p2: { items: [{ contentDetails: { videoId: 'a' } }] },
    };
    const fetchImpl = (async (url: URL) => Response.json(answers[url.searchParams.get('pageToken') ?? url.searchParams.get('playlistId') ?? url.pathname.split('/').pop()!])) as unknown as typeof fetch;
    const look = await new DataApiYouTubeProvider({ apiKey: 'k', channelId: 'UCx', fetchImpl }).look();
    const now = new Date('2026-12-24T09:00:00Z');
    expect(channelLookReport(look, now).lines).toEqual([{ title: 'Nero', detail: 'Deze video staat in geen playlist en heeft geen hashtags.' }]);
    expect(channelLookReport({ ...look, videos: [look.videos[1]] }, now)).toEqual({ answer: 'Je kanaal ziet er netjes uit.', lines: [] });
    expect(channelLookReport({ ...look, banner: false, videos: [look.videos[1]] }, new Date('2026-12-27T13:00:00Z')).lines.map((l) => l.title)).toEqual(['Banner', 'Planning']);
  });

  it('skips stories you already made, but not test or stopped orders', () => {
    const run = (i: number, extra: Partial<SfRun> = {}) => ({ order: SF_TOPICS[i].order, status: 'review', test: false, ...extra }) as SfRun;
    expect(nextShortReport([run(0)]).answer).toContain(SF_TOPICS[1].label);
    expect(nextShortReport([run(0, { test: true }), run(1, { status: 'stopped' })]).answer).toContain(SF_TOPICS[0].label);
    expect(nextShortReport(SF_TOPICS.map((_, i) => run(i))).answer).toMatch(/alle verhalen/);
  });

  it('names what still needs attention on a Short that waits, and nothing else', () => {
    const run = (status: string, state: string, test = false) => ({ status, test, shorts: [{ titles: ['Caesar'], titleIndex: 0, checks: [{ id: 'a', label: 'Lengte', state, detail: 'Te lang.' }] }] }) as unknown as SfRun;
    expect(checkShortsReport([run('review', 'warn'), run('done', 'fail'), run('review', 'fail', true)])).toMatchObject({ problems: 1, lines: [{ title: 'Caesar', detail: 'Lengte: Te lang.' }] });
    const approved = run('review', 'fail');
    approved.shorts[0].review = 'approved';
    expect(checkShortsReport([approved])).toMatchObject({ problems: 0, answer: 'Er wacht geen Short op jou.' });
    expect(checkShortsReport([run('review', 'ok')])).toMatchObject({ problems: 0, answer: expect.stringMatching(/Alle controles zijn goed/) });
  });

  it('the daily round costs nothing and only leaves a draft when there is something to read', async () => {
    const app = makeApp({ DEMO_MODE: 'true' });
    expect((await app.automations.run('channel-daily')).createdDrafts).toHaveLength(1);
    for (const id of ['shorts-check', 'cost-watch']) expect(await app.automations.run(id)).toMatchObject({ status: 'ok', createdDrafts: [] });
    expect(app.usage.records()).toEqual([]);
  });

  it('reads names of Claude Code skills, and copes with a computer without any', () => {
    expect(skillHead('---\nname: a\ndescription: >-\n  Een lange\n  zin.\nversion: 1\n---\nTekst')).toEqual({ name: 'a', description: 'Een lange zin.' });
    expect(skillHead('---\nname: b\ndescription: "Kort"\n---')).toEqual({ name: 'b', description: 'Kort' });
    expect(claudeSkills('/bestaat/niet')).toEqual([]);
  });
});
