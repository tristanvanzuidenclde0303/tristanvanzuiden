import {
  JOB_DONE,
  eur,
  type AgentState,
  type AgentStatus,
  type AgentTool,
  type ApprovalRequest,
  type AutomationDefinition,
  type BrainEntity,
  type CompanyOverview,
  type CompanyWarning,
  type ConnectionStatus,
  type GoalProgress,
  type Job,
  type Orchestration,
  type OrchestrationPhase,
  type AgentPlanStep,
  type ToolDescriptor,
} from '@sbos/types';
import type { AgentRegistry } from '@sbos/agent-core';
import type { SkillLibrary } from '@sbos/skills';
import type { JobService } from './jobs';
import type { UsageService } from './usage';

export interface CompanyDeps {
  agents: AgentRegistry;
  jobs: JobService;
  usage: UsageService;
  skills: SkillLibrary;
  tools: () => ToolDescriptor[];
  connections: () => Promise<ConnectionStatus[]>;
  approvals: () => Promise<ApprovalRequest[]>;
  automations: () => AutomationDefinition[];
  entities: () => BrainEntity[];
  now: () => Date;
  pausedAt?: (agentId: AgentState['id']) => string | undefined;
}

const RECENT_MS = 7 * 24 * 3600 * 1000;

/** Builds the company dashboard from real state only: jobs, approvals, connections, usage. */
export class CompanyService {
  constructor(private readonly deps: CompanyDeps) {}

  async agents(): Promise<AgentState[]> {
    const [connections, approvals] = await Promise.all([this.deps.connections(), this.deps.approvals()]);
    return this.build(this.deps.jobs.list(), connections, approvals, this.deps.automations());
  }

  /** The Orchestrator's recent commands, each with its six phases and every agent's part. */
  async orchestrations(limit = 8): Promise<Orchestration[]> {
    const approvals = await this.deps.approvals();
    const pending = new Set(approvals.filter((a) => a.status === 'pending').map((a) => a.id));
    const jobs = this.deps.jobs.list();
    const byId = new Map(jobs.map((j) => [j.id, j]));
    const plan = this.planOf();
    return jobs
      .filter((j) => !j.parentId && j.source !== 'automation')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit)
      .map((job) => {
        const children = job.childIds.map((c) => byId.get(c)).filter((c): c is Job => !!c);
        const parts = (children.length ? children : [job]).map((p) => ({
          jobId: p.id,
          title: p.title,
          agentId: p.agentId,
          status: p.status,
          progress: p.progress,
          plan: plan(p),
          summary: p.report?.summary,
          error: p.error ?? p.blocked,
        }));
        const approvalsWaiting = parts.reduce((n, p) => n + p.plan.filter((s) => s.status === 'awaiting_approval' && (!s.approvalId || pending.has(s.approvalId))).length, 0);
        return {
          jobId: job.id,
          title: job.title,
          text: job.text,
          status: job.status,
          progress: job.progress,
          phases: this.phases(job, parts),
          parts,
          report: job.report,
          approvalsWaiting,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt,
        };
      });
  }

  private phases(job: Job, parts: Orchestration['parts']): OrchestrationPhase[] {
    const name = (id: Job['agentId']) => this.deps.agents.get(id).name;
    const done = parts.filter((p) => p.status === 'completed').length;
    const failed = job.status === 'failed';
    const blocked = job.status === 'blocked';
    const finished = JOB_DONE.includes(job.status) || blocked;
    const monitor: OrchestrationPhase['state'] =
      job.status === 'draft' ? 'pending' : blocked || failed ? 'failed' : job.status === 'cancelled' ? 'skipped' : job.status === 'completed' ? 'done' : job.status === 'awaiting_approval' || job.status === 'paused' ? 'waiting' : 'active';
    const monitorDetail =
      job.status === 'draft'
        ? 'Wacht tot jij het plan start.'
        : blocked
          ? (job.blocked ?? 'Kan niet starten.')
          : job.status === 'awaiting_approval'
            ? 'Wacht op jouw goedkeuring in het Approval Center.'
            : job.status === 'paused'
              ? 'Gepauzeerd.'
              : `${done} van ${parts.length} klaar · ${job.progress}%`;
    return [
      { id: 'understand', label: 'Begrijpen', state: job.intent ? 'done' : 'failed', detail: job.intent ? `Begrepen als: ${job.intent.label}` : 'Niet begrepen.' },
      { id: 'split', label: 'Opsplitsen', state: 'done', detail: parts.length > 1 ? `In ${parts.length} deeltaken` : 'Eén taak, niet opgedeeld' },
      { id: 'assign', label: 'Toewijzen', state: 'done', detail: parts.map((p) => name(p.agentId)).join(' → ') },
      { id: 'monitor', label: 'Bewaken', state: monitor, detail: monitorDetail },
      {
        id: 'merge',
        label: 'Samenvoegen',
        state: job.status === 'completed' ? 'done' : failed || blocked || job.status === 'cancelled' ? 'skipped' : 'pending',
        detail: job.status === 'completed' ? (parts.length > 1 ? `${parts.length} resultaten samengevoegd` : 'Eén resultaat') : 'Na de laatste deeltaak',
      },
      {
        id: 'report',
        label: 'Eindrapport',
        state: job.report ? (failed ? 'failed' : job.status === 'cancelled' ? 'skipped' : 'done') : finished ? 'skipped' : 'pending',
        detail: job.report?.summary ?? 'Volgt als alles klaar is',
      },
    ];
  }

  /** A job's steps as its agent's plan, with which ones go through the Approval Center. */
  private planOf(): (job: Job) => AgentPlanStep[] {
    const policy = new Map(this.deps.tools().map((t) => [t.name, t.policy]));
    return (job) => job.steps.map((s) => ({ label: s.label, tool: s.tool, status: s.status, needsApproval: policy.get(s.tool) === 'approval', approvalId: s.approvalId }));
  }

  async overview(): Promise<CompanyOverview> {
    const [connections, approvals] = await Promise.all([this.deps.connections(), this.deps.approvals()]);
    const jobs = this.deps.jobs.list();
    const automations = this.deps.automations();
    const sum = (j: Job) => this.deps.jobs.summary(j);
    const byStatus = (s: Job['status']) => jobs.filter((j) => j.status === s && !j.parentId).map(sum);
    const since = new Date(this.deps.now().getTime() - RECENT_MS).toISOString();
    const recent = jobs
      .filter((j) => JOB_DONE.includes(j.status) && !j.parentId && (j.finishedAt ?? j.updatedAt) >= since)
      .sort((a, b) => (b.finishedAt ?? b.updatedAt).localeCompare(a.finishedAt ?? a.updatedAt))
      .slice(0, 8)
      .map((j) => ({ ...sum(j), summary: j.report?.summary ?? j.error, origin: j.result?.origin }));
    const usage = this.deps.usage.overview();
    return {
      agents: this.build(jobs, connections, approvals, automations),
      running: jobs.filter((j) => j.status === 'running' && !j.childIds.length).map(sum),
      queued: byStatus('queued'),
      scheduled: byStatus('scheduled'),
      awaiting: jobs.filter((j) => j.status === 'awaiting_approval' && !j.childIds.length).map(sum),
      recent,
      approvalsPending: approvals.filter((a) => a.status === 'pending').length,
      usage,
      warnings: this.warnings(jobs, connections, usage.overBudget, usage),
      goals: this.goals(),
      runnerOn: this.deps.jobs.isRunnerOn,
    };
  }

  private build(jobs: Job[], connections: ConnectionStatus[], approvals: ApprovalRequest[], automations: AutomationDefinition[]): AgentState[] {
    const descriptors = new Map(this.deps.tools().map((t) => [t.name, t]));
    const state = (t: ToolDescriptor | undefined): AgentTool['state'] => {
      if (!t?.requires.length) return 'local';
      const states = t.requires.map((p) => connections.find((c) => c.provider === p)?.state ?? 'not_configured');
      return states.find((s) => s === 'error') ?? states.find((s) => s === 'not_configured') ?? states.find((s) => s === 'demo') ?? 'connected';
    };
    const pending = approvals.filter((a) => a.status === 'pending');
    const plan = this.planOf();

    return this.deps.agents.list().map((def) => {
      const agentPaused = this.deps.jobs.isAgentPaused(def.id);
      const mine = jobs.filter((j) => j.agentId === def.id && !j.childIds.length);
      const active = mine.find((j) => j.status === 'running') ?? mine.find((j) => j.status === 'awaiting_approval');
      const paused = mine.find((j) => j.status === 'paused');
      const lastDone = mine.filter((j) => j.status === 'completed').sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))[0];
      const lastFail = mine.filter((j) => j.status === 'failed').sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))[0];
      // An error only shows while it is the agent's most recent outcome.
      const errorIsLatest = lastFail && (!lastDone || (lastFail.finishedAt ?? '') > (lastDone.finishedAt ?? ''));

      let status: AgentStatus = 'idle';
      if (active?.status === 'running') status = 'working';
      else if (active?.status === 'awaiting_approval') status = 'waiting';
      else if (paused) status = 'paused';
      else if (errorIsLatest) status = 'error';
      if (def.id === 'automation' && automations.some((a) => a.running)) status = 'working';
      if (def.id === 'approval' && pending.length) status = 'waiting';
      if (def.id === 'jarvis' && jobs.some((j) => j.childIds.length && j.status === 'running')) status = 'working';
      if (agentPaused) status = 'paused';

      const known = def.skills.filter((s) => this.deps.skills.get(s));
      const activeSkills = known.filter((s) => this.deps.skills.get(s)?.status === 'active');
      const focus = active ?? paused;
      const log = mine
        .flatMap((j) => j.log.map((l) => ({ ...l, text: `${j.title}: ${l.text}` })))
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 12);
      if (def.id === 'approval') for (const a of pending.slice(0, 6)) log.push({ at: a.createdAt, by: 'approval', text: `Wacht: ${a.summary}`, level: 'warning' });

      return {
        ...def,
        status,
        paused: agentPaused,
        pausedAt: agentPaused ? this.deps.pausedAt?.(def.id) : undefined,
        cost: this.deps.usage.agentTotals(def.id),
        plan: focus ? plan(focus) : [],
        tools_: def.tools.map((name) => {
          const d = descriptors.get(name);
          return { name, state: state(d), needsApproval: d?.policy === 'approval', external: !!d?.external };
        }),
        activeSkills,
        missingSkills: def.skills.filter((s) => !activeSkills.includes(s)),
        activeJob: focus ? this.deps.jobs.summary(focus) : undefined,
        queued: mine.filter((j) => j.status === 'queued' || j.status === 'scheduled').length,
        progress: focus?.progress,
        sources: focus?.sources ?? lastDone?.sources ?? [],
        lastResult: lastDone?.report ? { jobId: lastDone.id, title: lastDone.title, summary: lastDone.report.summary, at: lastDone.finishedAt ?? lastDone.updatedAt, origin: lastDone.result?.origin ?? 'user' } : undefined,
        lastError: errorIsLatest ? { jobId: lastFail.id, title: lastFail.title, error: lastFail.error ?? 'Mislukt.', at: lastFail.finishedAt ?? lastFail.updatedAt } : undefined,
        log,
      };
    });
  }

  private warnings(jobs: Job[], connections: ConnectionStatus[], overBudget: boolean, usage: CompanyOverview['usage']): CompanyWarning[] {
    const out: CompanyWarning[] = [];
    const link = { label: 'Kosten', section: 'costs' };
    if (usage.settings.paused) out.push({ level: 'warning', text: 'Second Brain OS staat op pauze: er gaat niets naar het taalmodel en er start geen nieuwe opdracht.', link });
    for (const [name, lvl, budget] of [
      ['dagbudget', usage.dailyLevel, usage.dailyBudgetUsd],
      ['weekbudget', usage.weeklyLevel, usage.weeklyBudgetUsd],
      ['maandbudget', usage.monthlyLevel, usage.monthlyBudgetUsd],
    ] as const) {
      if (lvl === 100) out.push({ level: 'error', text: `Je ${name} (${eur(budget ?? 0, usage.eurPerUsd)}) is op: nieuwe modelaanroepen worden geweigerd tot de limiet verandert of de periode voorbij is.`, link });
      else if (lvl === 80) out.push({ level: 'warning', text: `80% van je ${name} (${eur(budget ?? 0, usage.eurPerUsd)}) is gebruikt.`, link });
      else if (lvl === 50) out.push({ level: 'info', text: `50% van je ${name} (${eur(budget ?? 0, usage.eurPerUsd)}) is gebruikt.`, link });
    }
    void overBudget;
    for (const c of connections.filter((c) => c.state === 'error')) out.push({ level: 'warning', text: `${c.provider}: ${c.detail}`, link: { label: 'Instellingen', section: 'settings' } });
    const since = new Date(this.deps.now().getTime() - 24 * 3600 * 1000).toISOString();
    for (const j of jobs.filter((j) => j.status === 'failed' && !j.parentId && (j.finishedAt ?? '') >= since).slice(0, 5)) out.push({ level: 'error', text: `"${j.title}" mislukte: ${j.error ?? ''}`, link: { label: 'Open opdracht', section: 'queue', id: j.id } });
    for (const j of jobs.filter((j) => j.status === 'blocked' && !j.parentId).slice(0, 3)) out.push({ level: 'warning', text: `"${j.title}" kan niet starten: ${j.blocked ?? ''}`, link: { label: 'Open opdracht', section: 'queue', id: j.id } });
    for (const j of jobs.filter((j) => j.status === 'paused' && j.log.at(-1)?.by === 'systeem').slice(0, 3)) out.push({ level: 'warning', text: `"${j.title}" is onderbroken doordat de app stopte.`, link: { label: 'Open opdracht', section: 'queue', id: j.id } });
    return out;
  }

  /** Goals from your Second Brain, with progress only when tasks are linked to them. */
  private goals(): GoalProgress[] {
    const all = this.deps.entities();
    const byId = new Map(all.map((e) => [e.id, e]));
    return all
      .filter((e) => e.kind === 'goal' && e.status !== 'archived' && e.status !== 'done')
      .slice(0, 6)
      .map((g) => {
        const linked = new Set<string>();
        for (const e of all) if (e.kind === 'task' && e.relations.some((r) => r.targetId === g.id)) linked.add(e.id);
        for (const r of g.relations) if (byId.get(r.targetId)?.kind === 'task') linked.add(r.targetId);
        const tasks = [...linked].map((id) => byId.get(id)!).filter(Boolean);
        return {
          id: g.id,
          title: g.title,
          ...(tasks.length ? { done: tasks.filter((t) => t.status === 'done').length, total: tasks.length } : {}),
          dueDate: typeof g.meta.dueDate === 'string' ? g.meta.dueDate : undefined,
        };
      });
  }
}
