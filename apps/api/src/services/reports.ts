import type { ReportsPort } from '@sbos/agent-core';
import { SF_TOPICS, eur, type ChannelLook, type ChannelStats, type CostLogRow, type SfRun, type UsageOverview } from '@sbos/types';

const DAY = 86_400_000;
const count = (n: number, one: string, many: string) => `${n.toLocaleString('nl-NL')} ${n === 1 ? one : many}`;
type Costs = Awaited<ReturnType<ReportsPort['costs']>>;

export function costsReport(u: UsageOverview, log: CostLogRow[], now: Date): Costs {
  const money = (usd: number) => eur(Math.max(0, usd), u.eurPerUsd);
  const today = u.today.costUsd ?? 0;
  const month = u.month.costUsd ?? 0;
  const left = u.dailyBudgetUsd === undefined ? undefined : u.dailyBudgetUsd - today;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const top = log
    .filter((r) => r.at >= monthStart && (r.actualUsd ?? 0) > 0)
    .sort((a, b) => b.actualUsd! - a.actualUsd!)
    .slice(0, 3);
  const tip =
    u.settings.mode !== 'budget'
      ? 'Zet de kostenstand in Settings op Budget, dan kiest de app vaker het goedkoopste model.'
      : 'Een Short opnieuw laten maken kost het meest. Lees eerst het script goed na en laat daarna pas scènes maken.';
  return {
    answer: `Vandaag heb je ${money(today)} uitgegeven en deze maand ${money(month)}.${left === undefined ? '' : left > 0 ? ` Vandaag kun je nog ${money(left)} gebruiken.` : ' Je daglimiet is op.'}${top[0] ? ` Het duurst was ${top[0].action.slice(0, 80)}, voor ${money(top[0].actualUsd!)}.` : ''}`,
    lines: [
      ...top.map((r) => ({ title: r.action.slice(0, 120), detail: money(r.actualUsd!) })),
      ...(u.monthlyBudgetUsd === undefined ? [] : [{ title: 'Over deze maand', detail: `${money(u.monthlyBudgetUsd - month)} van ${money(u.monthlyBudgetUsd)}` }]),
      { title: 'Zo bespaar je', detail: tip },
    ],
  };
}

export function channelReport(s: ChannelStats, now: Date): Costs & { origin: ChannelStats['origin'] } {
  const days = (at: string) => Math.max(1, (now.getTime() - Date.parse(at)) / DAY);
  const ranked = s.videos.map((v) => ({ v, perDay: v.views / days(v.publishedAt), fresh: now.getTime() - Date.parse(v.publishedAt) < 2 * DAY })).sort((a, b) => b.perDay - a.perDay);
  const best = ranked[0];
  // YouTube updates the channel total later than the videos.
  const views = Math.max(s.views, s.videos.reduce((n, v) => n + v.views, 0));
  const early = ranked.length < 5 || ranked.every((r) => r.fresh);
  return {
    origin: s.origin,
    answer: [
      s.origin === 'demo' ? 'DEMO DATA.' : '',
      `Je kanaal heeft ${s.subscribers === undefined ? '' : `${count(s.subscribers, 'abonnee', 'abonnees')} en `}${count(views, 'view', 'views')}.`,
      best ? `Het best loopt "${best.v.title}", met ${count(best.v.views, 'view', 'views')}.` : 'Er staan nog geen openbare video’s op.',
      best && early ? 'Het is nog te vroeg om te zeggen wat werkt.' : '',
    ]
      .filter(Boolean)
      .join(' '),
    lines: ranked.slice(0, 10).map(({ v, perDay, fresh }) => ({
      title: v.title,
      detail: `${count(v.views, 'view', 'views')}, ongeveer ${Math.round(perDay).toLocaleString('nl-NL')} per dag${v.likes === undefined ? '' : `, ${count(v.likes, 'like', 'likes')}`}${fresh ? ', net geplaatst' : ''}`,
    })),
  };
}

/** What is missing or untidy on the public channel. Empty lines means it looks good. */
export function channelLookReport(look: ChannelLook, now: Date): Costs {
  const lines: Costs['lines'] = [];
  const miss = (ok: boolean, title: string, detail: string) => void (ok || lines.push({ title, detail }));
  miss(look.banner, 'Banner', 'Er staat geen banner op je kanaal.');
  miss(!!look.description.trim(), 'Kanaalbeschrijving', 'De beschrijving van je kanaal is leeg.');
  miss(look.keywords, 'Zoekwoorden', 'Je kanaal heeft geen zoekwoorden.');
  miss(look.trailer, 'Kanaaltrailer', 'Er is geen video gekozen voor nieuwe bezoekers.');
  for (const v of look.videos) {
    const todo = [v.inPlaylist ? '' : 'staat in geen playlist', !v.description.trim() ? 'heeft geen beschrijving' : /#\w/.test(v.description) ? '' : 'heeft geen hashtags'].filter(Boolean);
    miss(!todo.length, v.title, `Deze video ${todo.join(' en ')}.`);
  }
  const last = look.videos[0];
  const idle = last ? Math.floor((now.getTime() - Date.parse(last.publishedAt)) / DAY) : 0;
  miss(idle < 2, 'Planning', `Je laatste video is van ${idle} dagen geleden. Kijk in YouTube Studio of er nog iets ingepland staat.`);
  return { answer: lines.length ? `Op je kanaal ${lines.length === 1 ? 'is 1 punt' : `zijn ${lines.length} punten`} om bij te werken.` : 'Je kanaal ziet er netjes uit.', lines };
}

/** Finished work that is not approved yet; test orders with example text do not count. */
export function checkShortsReport(runs: SfRun[]): Costs & { problems: number } {
  const waiting = runs.filter((r) => !r.test && r.status === 'review').flatMap((r) => r.shorts).filter((s) => s.review !== 'approved');
  const lines = waiting.flatMap((s) =>
    s.checks.filter((c) => c.state === 'fail' || c.state === 'warn').map((c) => ({ title: s.titles[s.titleIndex] ?? 'Short zonder titel', detail: `${c.label}: ${c.detail}` })),
  );
  return {
    problems: lines.length,
    answer: !waiting.length
      ? 'Er wacht geen Short op jou.'
      : `${waiting.length === 1 ? 'Er wacht 1 Short' : `Er wachten ${waiting.length} Shorts`} op jou. ${lines.length ? `Kijk nog naar ${count(lines.length, 'punt', 'punten')}, zoals: ${lines[0].detail.replace(/\.$/, '')}.` : 'Alle controles zijn goed; kijk zelf of het verhaal leuk is.'}`,
    lines,
  };
}

/** The first line of an order names the subject; that is how a made story is recognised. */
export function nextShortReport(runs: SfRun[]): Costs {
  const made = runs.filter((r) => !r.test && r.status !== 'stopped' && r.status !== 'failed').map((r) => r.order);
  const open = SF_TOPICS.filter((t) => !made.some((o) => o.includes(t.order.split('\n')[0].replace(/^.*?Short about /, '').replace(/\.$/, ''))));
  const [next] = open;
  return {
    answer: next ? `Maak hierna "${next.label}". ${next.teaser} Je kiest hem in de Short Factory.` : 'Je hebt alle verhalen uit de lijst al gebruikt. Vraag Claude om nieuwe verhalen uit te zoeken.',
    lines: open.slice(0, 6).map((t) => ({ title: t.label, detail: t.teaser })),
  };
}
