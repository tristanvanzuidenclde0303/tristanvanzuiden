import {
  JOB_DONE,
  JOB_PRIORITIES,
  eur,
  type AgentId,
  type ApprovalRequest,
  type CommandRun,
  type DataOrigin,
  type Job,
  type JobLogEntry,
  type JobPriority,
  type JobStatus,
  type JobSummary,
  type RunStep,
  type SpeechCheck,
  type ProductionMode,
} from '@sbos/types';
import { newId, type AgentRegistry, type ToolRegistry } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { describe, type CommandService } from './commands';
import { withUsage, type UsageService } from './usage';
import type { AgentPause } from './agentPause';

export const JOBS = 'jobs';

export class JobError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const RANK: Record<JobPriority, number> = { critical: 0, high: 1, normal: 2, low: 3 };
const PRIORITY_LABEL: Record<JobPriority, string> = { critical: 'kritiek', high: 'hoog', normal: 'normaal', low: 'laag' };

export interface CreateJobInput {
  text: string;
  agentId?: AgentId;
  priority?: JobPriority;
  scheduledFor?: string;
  deadline?: string;
  contextId?: string;
  source?: Job['source'];
  speech?: SpeechCheck;
  /** Put it in the queue right away. Without it the job is a draft: you see the plan first. */
  start?: boolean;
}

export interface JobDeps {
  store: BrainStore;
  registry: ToolRegistry;
  agents: AgentRegistry;
  commands: CommandService;
  approvals: { get(id: string): Promise<ApprovalRequest | undefined> };
  usage: UsageService;
  now: () => Date;
  demoMode: boolean;
  /** Agents you paused; optional so older callers keep working. */
  agentPause?: AgentPause;
  /** What one step costs (US dollars); undefined when the price is unknown. */
  stepUsd?(tool: string, input: unknown, mode: ProductionMode): Promise<{ low: number; high: number } | undefined>;
}

/** Jobs that are still moving (and can therefore be paused). */
const ACTIVE: readonly JobStatus[] = ['queued', 'scheduled', 'running', 'awaiting_approval'];

/**
 * The task queue Jarvis fills. A job is a planned command assigned to one agent; a plan that
 * needs several agents becomes a parent job with ordered child jobs. Agents work side by side up to
 * your limit, each on one job, step by step through the tool registry, so approvals, risk rules and logs stay exactly as
 * they are for commands. Pausing and cancelling take effect between steps.
 */
export class JobService {
  private timer?: NodeJS.Timeout;
  /** Jobs running now, with the agent that does them. */
  private readonly running = new Map<string, AgentId>();
  private runnerOn = true;

  constructor(private readonly deps: JobDeps) {
    this.recoverAfterRestart();
  }

  // ---- creating and changing jobs ----

  async create(input: CreateJobInput): Promise<Job> {
    return this.fromRun(await this.planFor(input), input);
  }

  /** Checks the order and makes its plan. Stores no job. */
  private async planFor(input: CreateJobInput): Promise<CommandRun> {
    const text = input.text.trim();
    if (text.length < 2) throw new JobError('Beschrijf de opdracht in een paar woorden.');
    if (input.agentId && !this.deps.agents.has(input.agentId)) throw new JobError(`Onbekende agent: ${input.agentId}`);
    return this.deps.commands.plan(text, { contextId: input.contextId, source: input.source === 'voice' ? 'voice' : 'command_bar', speech: input.speech });
  }

  /** Turns a plan you already saw in the Command Center into a job (no second plan is made). */
  fromRun(run: CommandRun, input: Omit<CreateJobInput, 'text'> & { text?: string }): Job {
    const { agents } = this.deps;
    const lead = input.agentId ?? agents.forIntent(run.intent.key);
    const at = this.iso();
    const base = (agentId: AgentId, steps: RunStep[], title: string): Job => ({
      id: newId('job'),
      title,
      text: run.text,
      source: input.source ?? 'user',
      agentId,
      priority: input.priority ?? 'normal',
      status: 'draft',
      childIds: [],
      scheduledFor: input.scheduledFor,
      deadline: input.deadline,
      commandRunId: run.id,
      intent: run.intent,
      skill: { name: run.skill.name, version: run.skill.version },
      expected: run.expected,
      assumptions: run.assumptions,
      uncertainties: run.uncertainties ?? [],
      steps: steps.map((s) => ({ ...s, status: 'pending' as const })),
      progress: 0,
      sources: run.sources ?? [],
      usage: { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
      log: [],
      createdAt: at,
      updatedAt: at,
    });

    // Group consecutive steps by the agent allowed to do them.
    const groups: { agentId: AgentId; steps: RunStep[] }[] = [];
    for (const step of run.steps) {
      const owner = agents.ownerOf(step.tool, lead) ?? lead;
      const last = groups.at(-1);
      if (last && last.agentId === owner) last.steps.push(step);
      else groups.push({ agentId: owner, steps: [step] });
    }

    const title = shortTitle(run.text);
    let job: Job;
    if (groups.length <= 1) {
      job = base(groups[0]?.agentId ?? lead, run.steps, title);
      this.note(job, 'jarvis', `Begrepen als: ${run.intent.label}. Toegewezen aan ${agents.get(job.agentId).name}.`);
      this.notePlan(job);
    } else {
      job = base('jarvis', [], title);
      let previous: Job | undefined;
      groups.forEach((g, i) => {
        const child = base(g.agentId, g.steps, `${i + 1}. ${g.steps.map((s) => s.label).join(', ')}`.slice(0, 160));
        child.parentId = job.id;
        child.dependsOn = previous?.id;
        child.source = 'jarvis';
        this.note(child, 'jarvis', `Deeltaak ${i + 1} van ${groups.length} voor ${agents.get(g.agentId).name}.`);
        this.notePlan(child);
        this.save(child);
        job.childIds.push(child.id);
        previous = child;
      });
      this.note(job, 'jarvis', `Begrepen als: ${run.intent.label}.`);
      this.note(job, 'jarvis', `Opgedeeld in ${groups.length} deeltaken: ${groups.map((g) => agents.get(g.agentId).name).join(' → ')}.`);
    }

    const maxSteps = this.deps.usage.settings().maxStepsPerJob;
    const tooLong = run.steps.length > maxSteps ? `Dit plan heeft ${run.steps.length} stappen; het maximum per opdracht is ${maxSteps}. Verhoog het onder Kosten of deel de opdracht op.` : undefined;
    const blocked = run.blocked ?? tooLong ?? this.toolProblem(job);
    if (blocked) {
      job.status = 'blocked';
      job.blocked = blocked;
      this.note(job, 'systeem', blocked, 'warning');
      for (const id of job.childIds) this.patch(id, (c) => ({ ...c, status: 'blocked', blocked }));
    }
    this.save(job);
    return input.start && !blocked ? this.start(job.id) : this.get(job.id);
  }

  /** Splits a draft or queued job into parts you describe; each part gets its own plan and agent. */
  async split(id: string, parts: { text: string; agentId?: AgentId }[]): Promise<Job> {
    const job = this.get(id);
    if (!['draft', 'queued', 'scheduled', 'blocked'].includes(job.status) || job.childIds.length) throw new JobError('Alleen een opdracht die nog niet loopt en nog niet is opgedeeld, kun je opdelen.', 409);
    if (parts.length < 2) throw new JobError('Geef minstens twee delen.');
    const maxSteps = this.deps.usage.settings().maxStepsPerJob;
    if (parts.length > maxSteps) throw new JobError(`Maximaal ${maxSteps} delen per opdracht (instelling onder Kosten).`);
    // Plan every part first, so nothing is stored when the parts together turn out too long.
    const planned: { input: CreateJobInput; run: CommandRun }[] = [];
    for (const part of parts) {
      const input: CreateJobInput = { text: part.text, agentId: part.agentId, priority: job.priority, source: 'jarvis' };
      planned.push({ input, run: await this.planFor(input) });
    }
    const total = planned.reduce((n, p) => n + p.run.steps.length, 0);
    if (total > maxSteps) throw new JobError(`Samen hebben deze delen ${total} stappen; het maximum per opdracht is ${maxSteps}. Verhoog het onder Kosten of maak minder delen.`);
    let previous: Job | undefined;
    const children: Job[] = [];
    for (const [i, { input, run }] of planned.entries()) {
      const child = this.fromRun(run, input);
      const patched = this.patch(child.id, (c) => ({ ...c, parentId: job.id, dependsOn: previous?.id, title: `${i + 1}. ${c.title}` }));
      children.push(patched);
      previous = patched;
    }
    const blocked = children.find((c) => c.status === 'blocked');
    return this.patch(id, (j) => {
      const next: Job = { ...j, agentId: 'jarvis', steps: [], childIds: children.map((c) => c.id), status: blocked ? 'blocked' : 'draft', blocked: blocked ? `Deeltaak "${blocked.title}": ${blocked.blocked}` : undefined };
      this.note(next, 'jij', `Opgedeeld in ${children.length} delen.`);
      return next;
    });
  }

  update(id: string, patch: { title?: string; priority?: JobPriority; agentId?: AgentId; scheduledFor?: string | null; deadline?: string | null }): Job {
    const job = this.get(id);
    if (JOB_DONE.includes(job.status)) throw new JobError('Deze opdracht is al afgerond.', 409);
    if (patch.agentId && patch.agentId !== job.agentId) {
      if (job.status === 'running') throw new JobError('Een opdracht die loopt, kun je niet aan een andere agent geven. Pauzeer hem eerst.', 409);
      const missing = job.steps.filter((s) => s.status === 'pending' && !this.deps.agents.mayUse(patch.agentId!, s.tool));
      if (missing.length) throw new JobError(`${this.deps.agents.get(patch.agentId).name} mag ${missing.map((s) => s.tool).join(', ')} niet gebruiken.`);
    }
    return this.patch(id, (j) => {
      const next: Job = { ...j };
      if (patch.title?.trim()) next.title = patch.title.trim().slice(0, 160);
      if (patch.priority && patch.priority !== j.priority) {
        next.priority = patch.priority;
        this.note(next, 'jij', `Prioriteit: ${PRIORITY_LABEL[patch.priority]}.`);
      }
      if (patch.agentId && patch.agentId !== j.agentId) {
        next.agentId = patch.agentId;
        this.note(next, 'jij', `Toegewezen aan ${this.deps.agents.get(patch.agentId).name}.`);
      }
      if (patch.scheduledFor !== undefined) {
        next.scheduledFor = patch.scheduledFor ?? undefined;
        if (next.status === 'queued' || next.status === 'scheduled') next.status = this.isLater(next.scheduledFor) ? 'scheduled' : 'queued';
        this.note(next, 'jij', next.scheduledFor ? `Gepland op ${new Date(next.scheduledFor).toLocaleString('nl-NL')}.` : 'Planning verwijderd.');
      }
      if (patch.deadline !== undefined) next.deadline = patch.deadline ?? undefined;
      return next;
    });
  }

  /** From draft into the queue (or scheduled, when it has a later time). */
  start(id: string): Job {
    const job = this.get(id);
    if (job.status === 'blocked') throw new JobError(job.blocked ?? 'Deze opdracht kan niet worden uitgevoerd.', 409);
    if (job.status !== 'draft') throw new JobError('Deze opdracht staat al in de wachtrij of is afgerond.', 409);
    const status: JobStatus = this.isLater(job.scheduledFor) ? 'scheduled' : 'queued';
    for (const c of job.childIds) this.patch(c, (j) => (j.status === 'draft' ? { ...j, status } : j));
    const out = this.patch(id, (j) => {
      const next = { ...j, status };
      this.note(next, 'jij', status === 'scheduled' ? 'Ingepland.' : 'In de wachtrij gezet.');
      return next;
    });
    this.kick();
    return out;
  }

  pause(id: string): Job {
    const job = this.get(id);
    if (!['queued', 'scheduled', 'running', 'awaiting_approval'].includes(job.status)) throw new JobError('Alleen een opdracht in de wachtrij of in uitvoering kun je pauzeren.', 409);
    for (const c of job.childIds) {
      const child = this.get(c);
      if (['queued', 'scheduled', 'running', 'awaiting_approval'].includes(child.status)) this.pause(c);
    }
    return this.patch(id, (j) => {
      const next: Job = { ...j, status: 'paused' };
      this.note(next, 'jij', j.status === 'running' ? 'Gepauzeerd: stopt na de huidige stap.' : 'Gepauzeerd.');
      return next;
    });
  }

  resume(id: string): Job {
    const job = this.get(id);
    if (job.status !== 'paused') throw new JobError('Deze opdracht is niet gepauzeerd.', 409);
    for (const c of job.childIds) if (this.get(c).status === 'paused') this.resume(c);
    const waiting = job.steps.find((s) => s.status === 'awaiting_approval');
    const status: JobStatus = waiting ? 'awaiting_approval' : this.isLater(job.scheduledFor) ? 'scheduled' : 'queued';
    const out = this.patch(id, (j) => {
      const next: Job = { ...j, status };
      this.note(next, 'jij', 'Hervat.');
      return next;
    });
    this.kick();
    return out;
  }

  // ---- pausing one agent ----

  isAgentPaused(agentId: AgentId): boolean {
    return !!this.deps.agentPause?.isPaused(agentId);
  }

  /** Pauses an agent: its running job stops after the current step, its queued jobs wait. */
  pauseAgent(agentId: AgentId): Job[] {
    const pause = this.need();
    if (pause.isPaused(agentId)) throw new JobError(`${this.deps.agents.get(agentId).name} is al gepauzeerd.`, 409);
    pause.set(agentId, true, this.iso());
    const paused: Job[] = [];
    for (const job of this.list({ agentId }).filter((j) => !j.childIds.length && ACTIVE.includes(j.status))) {
      paused.push(
        this.patch(job.id, (j) => {
          const next: Job = { ...j, status: 'paused' };
          this.note(next, 'jij', j.status === 'running' ? 'Agent gepauzeerd: stopt na de huidige stap.' : 'Agent gepauzeerd.');
          return next;
        }),
      );
    }
    pause.rememberJobs(paused.map((j) => j.id));
    this.settleParents();
    return paused;
  }

  /** Resumes an agent and the jobs that were paused along with it (not ones you paused yourself). */
  resumeAgent(agentId: AgentId): Job[] {
    const pause = this.need();
    if (!pause.isPaused(agentId)) throw new JobError(`${this.deps.agents.get(agentId).name} is niet gepauzeerd.`, 409);
    pause.set(agentId, false, this.iso());
    const ids = pause.takeJobs((id) => this.deps.store.getDocument<Job>(JOBS, id)?.agentId === agentId);
    const resumed = ids.map((id) => this.deps.store.getDocument<Job>(JOBS, id)).filter((j): j is Job => j?.status === 'paused').map((j) => this.resume(j.id));
    this.kick();
    return resumed;
  }

  private need(): AgentPause {
    if (!this.deps.agentPause) throw new JobError('Agents pauzeren is niet beschikbaar.', 501);
    return this.deps.agentPause;
  }

  /** Stops before the next step. A step that already ran is not undone (its result stays a draft). */
  cancel(id: string): Job {
    const job = this.get(id);
    if (JOB_DONE.includes(job.status)) throw new JobError('Deze opdracht is al afgerond.', 409);
    for (const c of job.childIds) if (!JOB_DONE.includes(this.get(c).status)) this.cancel(c);
    return this.patch(id, (j) => {
      const next: Job = {
        ...j,
        status: 'cancelled',
        finishedAt: this.iso(),
        steps: j.steps.map((s) => (s.status === 'pending' || s.status === 'awaiting_approval' ? { ...s, status: 'skipped' as const } : s)),
      };
      this.note(next, 'jij', 'Geannuleerd. Wat al klaar was, blijft als concept bewaard.');
      return next;
    });
  }

  get(id: string): Job {
    const job = this.deps.store.getDocument<Job>(JOBS, id);
    if (!job) throw new JobError('Deze opdracht bestaat niet.', 404);
    return job;
  }

  list(filter: { status?: JobStatus; agentId?: AgentId; parentId?: string } = {}): Job[] {
    return this.deps.store
      .listDocuments<Job>(JOBS, 2000)
      .filter((j) => (!filter.status || j.status === filter.status) && (!filter.agentId || j.agentId === filter.agentId) && (filter.parentId === undefined || j.parentId === filter.parentId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  summary(job: Job): JobSummary {
    const step = job.steps.find((s) => s.status === 'running' || s.status === 'awaiting_approval') ?? job.steps.find((s) => s.status === 'pending');
    return { id: job.id, title: job.title, agentId: job.agentId, priority: job.priority, status: job.status, progress: job.progress, scheduledFor: job.scheduledFor, updatedAt: job.updatedAt, parentId: job.parentId, step: step?.label };
  }

  get isRunnerOn(): boolean {
    return this.runnerOn;
  }

  setRunner(on: boolean): void {
    this.runnerOn = on;
    if (on) this.kick();
  }

  // ---- the runner ----

  /** Checks the queue every few seconds. The runner only ever runs jobs you put in the queue. */
  startRunner(intervalMs = 3000): void {
    this.stop();
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** One pass: approvals, due schedules, parents, then the next job. Returns the job it ran, if any. */
  async tick(): Promise<Job | undefined> {
    await this.refreshApprovals();
    this.promoteDue();
    this.settleParents();
    // Global pause: nothing new starts (a step that is already running finishes).
    if (!this.runnerOn || this.deps.usage.paused) return undefined;
    const max = this.deps.usage.settings().maxParallelAgents;
    const started: Promise<Job>[] = [];
    while (this.running.size < max) {
      const next = this.nextRunnable();
      if (!next) break;
      this.running.set(next.id, next.agentId);
      started.push(this.run(next.id).finally(() => this.running.delete(next.id)));
    }
    if (!started.length) return undefined;
    const [first] = await Promise.all(started);
    this.settleParents();
    // A finished step can free the next one; do not wait for the next tick.
    this.kick();
    return first;
  }

  /** Runs everything that can run now (tests, and "Nu uitvoeren"). */
  async runUntilIdle(max = 50): Promise<void> {
    for (let i = 0; i < max; i++) if (!(await this.tick())) break;
    this.settleParents();
  }

  private kick(): void {
    if (this.timer) setTimeout(() => void this.tick(), 0).unref?.();
  }

  private nextRunnable(): Job | undefined {
    const busy = new Set(this.running.values());
    return this.list()
      .filter((j) => j.status === 'queued' && !j.childIds.length && !this.running.has(j.id) && !busy.has(j.agentId) && !this.isAgentPaused(j.agentId) && this.dependencyDone(j))
      .sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.createdAt.localeCompare(b.createdAt))[0];
  }

  private dependencyDone(job: Job): boolean {
    if (!job.dependsOn) return true;
    const dep = this.deps.store.getDocument<Job>(JOBS, job.dependsOn);
    if (!dep || dep.status === 'completed') return true;
    if (dep.status === 'failed' || dep.status === 'cancelled') {
      this.patch(job.id, (j) => {
        const next: Job = { ...j, status: 'cancelled', finishedAt: this.iso() };
        this.note(next, 'systeem', `Niet uitgevoerd: de vorige deeltaak "${dep.title}" is ${dep.status === 'failed' ? 'mislukt' : 'geannuleerd'}.`, 'warning');
        return next;
      });
    }
    return false;
  }

  private async run(id: string): Promise<Job> {
    let job = this.patch(id, (j) => {
      const next: Job = { ...j, status: 'running', startedAt: j.startedAt ?? this.iso() };
      this.note(next, j.agentId, 'Begonnen.');
      return next;
    });
    const agent = this.deps.agents.get(job.agentId);
    // Every agent works from its own plan; without one it does nothing.
    if (!job.steps.length) {
      return this.patch(id, (j) => {
        const next: Job = { ...j, status: 'failed', error: `${agent.name} heeft geen plan voor deze opdracht.`, finishedAt: this.iso() };
        this.note(next, j.agentId, 'Geen plan: niets uitgevoerd.', 'error');
        return next;
      });
    }
    for (const step of job.steps) {
      if (step.status !== 'pending') continue;
      // Paused or cancelled while the previous step ran: stop here.
      job = this.get(id);
      if (job.status !== 'running') return job;
      if (!this.deps.agents.mayUse(job.agentId, step.tool)) return this.fail(id, step, `${agent.name} mag ${step.tool} niet gebruiken.`);
      if (this.isAgentPaused(job.agentId)) {
        const out = this.patch(id, (j) => {
          const next: Job = { ...j, status: 'paused' };
          this.note(next, 'systeem', `${agent.name} is gepauzeerd: gaat verder als je de agent hervat.`, 'warning');
          return next;
        });
        this.deps.agentPause?.rememberJobs([id]);
        return out;
      }
      // Paused between steps: stop here and continue later from this step.
      if (this.deps.usage.paused) {
        return this.patch(id, (j) => {
          const next: Job = { ...j, status: 'paused' };
          this.note(next, 'systeem', 'Gepauzeerd door de globale pauzeknop.', 'warning');
          return next;
        });
      }
      const usd = this.deps.demoMode ? undefined : await this.deps.stepUsd?.(step.tool, step.input, job.mode ?? this.deps.usage.settings().mode);
      const why = usd?.high ? this.noRoom(job, usd.low) : undefined;
      if (why) return this.pauseForCosts(id, step, why);
      const ran = job.steps.filter((s) => s.status === 'done').length;
      if (ran >= this.deps.usage.settings().maxStepsPerJob) return this.fail(id, step, 'Het maximum aantal stappen per opdracht is bereikt.');
      job = this.setStep(id, step.id, { status: 'running', startedAt: this.iso() });
      this.patch(id, (j) => (this.note(j, j.agentId, `Stap: ${step.label}.`), j));
      const sourceOrigin: Extract<DataOrigin, 'user' | 'demo'> = this.deps.demoMode ? 'demo' : 'user';
      const result = await withUsage({ agentId: job.agentId, jobId: id, mode: job.mode, purpose: `Opdracht "${job.title}"`, note: (text) => void this.patch(id, (j) => this.note({ ...j }, 'systeem', text, 'warning')) }, () =>
        this.deps.registry.execute(step.tool, step.input, {
          requestedBy: job.source === 'automation' ? 'automation' : 'user',
          rationale: `Opdracht "${job.title}" door ${agent.name}.`,
          sourceOrigin,
        }),
      );
      if (result.status === 'pending_approval') {
        return this.patch(id, (j) => {
          const next: Job = { ...j, status: j.status === 'paused' ? 'paused' : 'awaiting_approval', steps: j.steps.map((s) => (s.id === step.id ? { ...s, status: 'awaiting_approval' as const, approvalId: result.approvalId, logId: result.logId } : s)) };
          this.note(next, 'approval', `Wacht op jouw goedkeuring: ${step.label}.`, 'warning');
          return this.withProgress(next);
        });
      }
      // The limit was reached while this step asked for more: nothing is lost, it waits.
      const stopped = result.status === 'error' && usd?.high ? this.noRoom(this.get(id), 0) : undefined;
      if (stopped) return this.pauseForCosts(id, step, stopped);
      if (result.status === 'error') return this.fail(id, step, result.error, result.logId);
      job = this.setStep(id, step.id, { status: 'done', finishedAt: this.iso(), origin: result.origin, logId: result.logId });
      this.patch(id, (j) => ({ ...j, result: describe(j.steps.find((s) => s.id === step.id)!, result.data, result.origin) }));
    }
    return this.complete(id);
  }

  /** Why the next paid step may not start: the budget, or the limit per task over all parts together. */
  private noRoom(job: Job, usd: number): string | undefined {
    const { usage } = this.deps;
    const family = job.parentId ? this.get(job.parentId) : job;
    const spent = [family.id, ...family.childIds].reduce((n, x) => n + (usage.totalsForJob(x).costUsd ?? 0), 0);
    const limit = usage.limitFor(family.id);
    if (limit !== undefined && spent > 0 && spent + usd >= limit) return `De kostenlimiet per opdracht (${eur(limit, usage.rate)}) is bijna of helemaal bereikt.`;
    return usage.blockedReason(job.id, usd);
  }

  /** Between two steps, never in one: what is done stays, the paid step waits until there is room again. */
  private pauseForCosts(id: string, step: RunStep, why: string): Job {
    return this.patch(id, (j) => {
      const steps = j.steps.map((s) => (s.id === step.id ? { ...s, status: 'pending' as const } : s));
      const names = (state: RunStep['status']) => steps.filter((s) => s.status === state).map((s) => s.label).join(', ') || 'nog niets';
      const next: Job = { ...j, status: 'paused', usage: this.deps.usage.totalsForJob(id), steps };
      this.note(next, 'systeem', `Gepauzeerd vóór "${step.label}". ${why} Klaar: ${names('done')}. Wacht: ${names('pending')}. Kies Hervatten als er weer ruimte is.`, 'warning');
      return this.withProgress(next);
    });
  }

  /** The job that waits for this approval, so its costs count toward that job. */
  jobFor(approvalId: string): string | undefined {
    return this.list().find((j) => j.steps.some((s) => s.approvalId === approvalId))?.id;
  }

  modeFor(approvalId: string): ProductionMode | undefined {
    const id = this.jobFor(approvalId);
    return id ? this.get(id).mode : undefined;
  }

  /** The cost mode for a job and its parts. */
  setMode(id: string, mode: ProductionMode): void {
    for (const x of [id, ...this.get(id).childIds]) this.patch(x, (j) => ({ ...j, mode }));
  }

  private complete(id: string): Job {
    const usage = this.deps.usage.totalsForJob(id);
    return this.patch(id, (j) => {
      const done = j.steps.filter((s) => s.status === 'done').map((s) => s.label);
      const next: Job = {
        ...j,
        status: 'completed',
        finishedAt: this.iso(),
        usage,
        report: {
          summary: j.result?.summary ?? 'Klaar.',
          done,
          sources: j.sources,
          uncertainties: j.uncertainties,
          usage,
          at: this.iso(),
        },
      };
      this.note(next, j.agentId, `Klaar: ${next.report!.summary}`);
      return this.withProgress(next);
    });
  }

  private fail(id: string, step: RunStep, error: string, logId?: string): Job {
    return this.patch(id, (j) => {
      const next: Job = {
        ...j,
        status: 'failed',
        error,
        finishedAt: this.iso(),
        usage: this.deps.usage.totalsForJob(id),
        steps: j.steps.map((s) => (s.id === step.id ? { ...s, status: 'failed' as const, error, logId: logId ?? s.logId, finishedAt: this.iso() } : s.status === 'pending' ? { ...s, status: 'skipped' as const } : s)),
      };
      this.note(next, j.agentId, `Mislukt bij "${step.label}": ${error}`, 'error');
      return this.withProgress(next);
    });
  }

  /** Jobs waiting for approval continue (or fail) once you decided in the Approval Center. */
  private async refreshApprovals(): Promise<void> {
    for (const job of this.list().filter((j) => j.status === 'awaiting_approval' || j.status === 'paused')) {
      const step = job.steps.find((s) => s.status === 'awaiting_approval');
      if (!step?.approvalId) continue;
      const approval = await this.deps.approvals.get(step.approvalId);
      if (!approval || approval.status === 'pending' || approval.status === 'approved') continue;
      if (approval.status === 'executed') {
        this.patch(job.id, (j) => {
          const steps = j.steps.map((s) => (s.id === step.id ? { ...s, status: 'done' as const, finishedAt: this.iso() } : s));
          const done = steps.find((s) => s.id === step.id)!;
          const next: Job = { ...j, steps, result: describe(done, approval.result, 'user'), status: j.status === 'paused' ? 'paused' : 'queued' };
          this.note(next, 'jij', `Goedgekeurd en uitgevoerd: ${step.label}.`);
          return this.withProgress(next);
        });
        // Nothing left to do: finish now instead of waiting for the runner.
        const after = this.get(job.id);
        if (after.status === 'queued' && !after.steps.some((s) => s.status === 'pending')) this.complete(job.id);
      } else {
        this.fail(job.id, step, approval.status === 'rejected' ? 'Afgewezen in het Approval Center.' : (approval.error ?? 'Uitvoeren mislukt.'));
      }
    }
  }

  private promoteDue(): void {
    for (const job of this.list({ status: 'scheduled' })) {
      if (this.isLater(job.scheduledFor)) continue;
      this.patch(job.id, (j) => {
        const next: Job = { ...j, status: 'queued' };
        this.note(next, 'systeem', 'Geplande tijd bereikt: in de wachtrij.');
        return next;
      });
    }
  }

  /** A parent follows its children: running while any runs, done when all are done. */
  private settleParents(): void {
    for (const parent of this.list().filter((j) => j.childIds.length && !JOB_DONE.includes(j.status) && j.status !== 'draft' && j.status !== 'blocked')) {
      const children = parent.childIds.map((c) => this.deps.store.getDocument<Job>(JOBS, c)).filter((c): c is Job => !!c);
      const progress = Math.round(children.reduce((s, c) => s + c.progress, 0) / Math.max(1, children.length));
      const failed = children.find((c) => c.status === 'failed');
      const all = (s: JobStatus) => children.every((c) => c.status === s);
      let status: JobStatus = parent.status;
      if (failed) status = 'failed';
      else if (all('completed')) status = 'completed';
      else if (children.every((c) => JOB_DONE.includes(c.status))) status = 'cancelled';
      else if (children.some((c) => c.status === 'awaiting_approval')) status = 'awaiting_approval';
      else if (children.some((c) => c.status === 'running')) status = 'running';
      // A part that waits for budget (or for you) stops the parts after it, so the whole job waits and can be resumed in one go.
      else if (children.some((c) => c.status === 'paused')) status = 'paused';
      else if (parent.status !== 'paused') status = children.some((c) => c.status === 'queued') ? 'queued' : children.some((c) => c.status === 'scheduled') ? 'scheduled' : parent.status;
      if (status === parent.status && progress === parent.progress) continue;
      this.patch(parent.id, (j) => {
        const next: Job = { ...j, status, progress };
        if (status === 'completed' || status === 'failed' || status === 'cancelled') {
          next.finishedAt = this.iso();
          const usage = children.reduce(
            (u, c) => ({ calls: u.calls + c.usage.calls, inputTokens: u.inputTokens + c.usage.inputTokens, outputTokens: u.outputTokens + c.usage.outputTokens, costUsd: u.costUsd === undefined || c.usage.costUsd === undefined ? undefined : u.costUsd + c.usage.costUsd }),
            { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 } as Job['usage'],
          );
          next.usage = usage;
          next.error = failed ? `Deeltaak "${failed.title}" mislukte: ${failed.error ?? ''}` : undefined;
          next.result = children.at(-1)?.result;
          next.report = mergeReport(children, status, next.error, usage, (a) => this.deps.agents.get(a).name, this.iso());
          this.note(next, 'jarvis', `Rapport: ${next.report.summary}`, status === 'failed' ? 'error' : 'info');
        }
        return next;
      });
    }
  }

  /** A job that was running when the app stopped is paused, not silently re-run. */
  private recoverAfterRestart(): void {
    for (const job of this.deps.store.listDocuments<Job>(JOBS, 2000).filter((j) => j.status === 'running' && !j.childIds.length)) {
      this.patch(job.id, (j) => {
        const next: Job = { ...j, status: 'paused', steps: j.steps.map((s) => (s.status === 'running' ? { ...s, status: 'pending' as const } : s)) };
        this.note(next, 'systeem', 'Onderbroken doordat de app stopte. Controleer het resultaat van de laatste stap en hervat als je wilt.', 'warning');
        return next;
      });
    }
  }

  // ---- helpers ----

  private toolProblem(job: Job): string | undefined {
    const jobs = job.childIds.length ? job.childIds.map((c) => this.get(c)) : [job];
    for (const j of jobs) {
      const bad = j.steps.find((s) => !this.deps.agents.mayUse(j.agentId, s.tool));
      if (bad) return `${this.deps.agents.get(j.agentId).name} mag ${bad.tool} niet gebruiken.`;
    }
    return undefined;
  }

  /** Writes the agent's own plan in its log, so you see it before anything runs. */
  private notePlan(job: Job): void {
    if (!job.steps.length) return;
    const name = this.deps.agents.get(job.agentId).name;
    const approval = job.steps.filter((s) => this.deps.registry.describe().find((t) => t.name === s.tool)?.policy === 'approval');
    this.note(job, job.agentId, `Plan van ${name}: ${job.steps.map((s, i) => `${i + 1}. ${s.label}`).join(' ')}${approval.length ? ` (${approval.length} ${approval.length === 1 ? 'stap vraagt' : 'stappen vragen'} jouw goedkeuring)` : ''}`);
  }

  private setStep(id: string, stepId: string, patch: Partial<RunStep>): Job {
    return this.patch(id, (j) => this.withProgress({ ...j, steps: j.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)) }));
  }

  private withProgress(job: Job): Job {
    if (!job.steps.length) return job;
    const done = job.steps.filter((s) => s.status === 'done' || s.status === 'skipped').length;
    return { ...job, progress: job.status === 'completed' ? 100 : Math.round((done / job.steps.length) * 100) };
  }

  private note(job: Job, by: string, text: string, level: JobLogEntry['level'] = 'info'): Job {
    job.log = [...job.log, { at: this.iso(), by, text, level }].slice(-200);
    return job;
  }

  private patch(id: string, fn: (job: Job) => Job): Job {
    return this.save(fn(this.get(id)));
  }

  private save(job: Job): Job {
    return this.deps.store.putDocument(JOBS, { ...job, updatedAt: this.iso() });
  }

  private isLater(iso?: string): boolean {
    return !!iso && new Date(iso).getTime() > this.deps.now().getTime();
  }

  private iso(): string {
    return this.deps.now().toISOString();
  }
}

/**
 * The Orchestrator's final report: what each agent delivered, all sources once,
 * every uncertainty once, and what did not get done.
 */
export function mergeReport(children: Job[], status: JobStatus, error: string | undefined, usage: Job['usage'], name: (a: AgentId) => string, at: string): NonNullable<Job['report']> {
  const ok = children.filter((c) => c.status === 'completed');
  const open = children.filter((c) => c.status !== 'completed');
  const agents = [...new Set(ok.map((c) => name(c.agentId)))];
  const seen = new Set<string>();
  const sources = children.flatMap((c) => c.sources).filter((s) => {
    const key = `${s.label}|${s.detail ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const summary =
    status === 'completed'
      ? `Eindrapport: alle ${children.length} deeltaken zijn klaar (${agents.join(', ')}). ${children.at(-1)?.report?.summary ?? ''}`.trim()
      : (error ?? 'Geannuleerd.');
  return {
    summary,
    done: ok.map((c) => `${name(c.agentId)}: ${c.report?.summary ?? c.title}`),
    sources,
    uncertainties: [...new Set([...children.flatMap((c) => c.uncertainties), ...open.map((c) => `Niet afgerond: ${c.title} (${name(c.agentId)}${c.error ? ` – ${c.error}` : ''})`)])],
    usage,
    at,
  };
}

export const isPriority = (v: string): v is JobPriority => (JOB_PRIORITIES as readonly string[]).includes(v);

function shortTitle(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > 90 ? `${t.slice(0, 87)}…` : t;
}
