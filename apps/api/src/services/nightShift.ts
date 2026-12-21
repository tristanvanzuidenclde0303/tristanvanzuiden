import type { AutomationDefinition, AutomationRun, MorningReport, SchedulerState, UsageRecord, VideoJob, VideoProject } from '@sbos/types';

/**
 * The morning report: what ran since yesterday 18:00, which agents worked, which drafts wait for you,
 * which videos are ready to publish by hand, what failed, what needs your approval, and what it cost.
 * It only reads; it starts nothing.
 */
export function morningReport(deps: {
  now: () => Date;
  automations: () => AutomationDefinition[];
  runs: () => AutomationRun[];
  scheduler: () => SchedulerState;
  usage: (sinceIso: string) => UsageRecord[];
  paused: () => { paused: boolean; pausedAt?: string };
  projects: () => VideoProject[];
  videoJobs: () => VideoJob[];
  approvalsPending: () => number;
}): MorningReport {
  const now = deps.now();
  const since = new Date(now);
  // Since 18:00 yesterday (or today, after 18:00): one "night".
  if (since.getHours() < 18) since.setDate(since.getDate() - 1);
  since.setHours(18, 0, 0, 0);
  const sinceIso = since.toISOString();
  const defs = new Map(deps.automations().map((a) => [a.id, a]));
  const runs = deps
    .runs()
    .filter((r) => r.startedAt >= sinceIso)
    .map((r) => {
      const d = defs.get(r.automationId);
      return {
        id: r.id,
        automationId: r.automationId,
        name: d?.name ?? r.automationId,
        agentId: d?.agentId ?? 'onbekend',
        status: r.status,
        startedAt: r.startedAt,
        summary: r.summary,
        error: r.error,
        drafts: r.drafts?.length ?? r.createdDrafts.length,
        costUsd: r.costUsd,
        sources: d?.sources ?? [],
      };
    });
  const drafts = deps
    .runs()
    .filter((r) => r.startedAt >= sinceIso)
    .flatMap((r) => (r.drafts ?? []).filter((d) => !d.status || d.status === 'concept' || d.status === 'draft').map((d) => ({ id: d.id, title: d.title, section: d.section, automationId: r.automationId })));
  const jobs = deps.videoJobs();
  const videosReady = deps
    .projects()
    .filter((p) => p.readyToPublishAt || p.review === 'approved')
    .map((p) => ({ id: p.id, name: p.title, stage: p.readyToPublishAt ? 'klaar om zelf te publiceren' : 'goedgekeurd' }));
  const errors = [
    ...runs.filter((r) => r.status === 'error').map((r) => `${r.name}: ${r.error ?? 'mislukt'}`),
    ...jobs.filter((j) => j.status === 'failed' && (j.finishedAt ?? j.updatedAt) >= sinceIso).map((j) => `Render ${j.title}: ${j.error ?? 'mislukt'}`),
  ];
  const usage = deps.usage(sinceIso);
  const costKnown = usage.every((u) => u.costUsd !== undefined);
  const scheduler = deps.scheduler();
  const pause = deps.paused();
  return {
    since: sinceIso,
    generatedAt: now.toISOString(),
    paused: pause.paused,
    pausedAt: pause.pausedAt,
    scheduler: { running: scheduler.running, enabled: deps.automations().filter((a) => a.enabled).length },
    runs,
    agents: [...new Set(runs.map((r) => r.agentId))],
    drafts,
    videosReady,
    rendersRunning: jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length,
    errors,
    approvalsPending: deps.approvalsPending(),
    costUsd: usage.reduce((sum, u) => sum + (u.costUsd ?? 0), 0),
    costKnown,
    modelCalls: usage.length,
  };
}
