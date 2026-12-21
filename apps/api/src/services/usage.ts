import { AsyncLocalStorage } from 'node:async_hooks';
import { estimateCostUsd, type GenerateRequest, type GenerateResult, type ModelProvider } from '@sbos/providers';
import { AGENT_IDS, COST_DEFAULTS, type AgentId, type BudgetLevel, type CostSettings, type UsageOverview, type UsageRecord, type UsageTotals } from '@sbos/types';
import { newId } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';

export const USAGE = 'model_usage';
const SETTINGS = 'settings';
const SETTINGS_ID = 'costs';

/** Who is calling the model right now: set around a job or command so costs land on the right agent. */
export interface UsageContext {
  agentId?: AgentId;
  jobId?: string;
  purpose: string;
}

const context = new AsyncLocalStorage<UsageContext>();

/** Runs fn with this usage context; model calls inside it are booked on that agent and job. */
export function withUsage<T>(ctx: UsageContext, fn: () => Promise<T>): Promise<T> {
  return context.run(ctx, fn);
}

export class BudgetError extends Error {
  readonly status = 402;
}

/** The app is on global pause; nothing that costs money may start. */
export class PausedError extends Error {
  readonly status = 423;
  constructor() {
    super('Second Brain OS staat op pauze. Er gaat niets naar het taalmodel en er start geen nieuwe opdracht. Hervat via de pauzeknop bovenin.');
  }
}

const level = (used: number | undefined, budget: number | undefined): BudgetLevel => {
  if (!budget) return 0;
  const pct = ((used ?? 0) / budget) * 100;
  return pct >= 100 ? 100 : pct >= 80 ? 80 : pct >= 50 ? 50 : 0;
};
const positive = (v: string | undefined) => {
  const n = Number(v);
  return n > 0 ? n : undefined;
};

const empty = (): UsageTotals => ({ calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 });

function add(t: UsageTotals, r: Pick<UsageRecord, 'inputTokens' | 'outputTokens' | 'costUsd'>): void {
  t.calls++;
  t.inputTokens += r.inputTokens;
  t.outputTokens += r.outputTokens;
  t.costUsd = r.costUsd === undefined || t.costUsd === undefined ? undefined : t.costUsd + r.costUsd;
}

/**
 * Books every model call (tokens, estimated cost, agent, job) and enforces the optional
 * daily and monthly budget from .env. Numbers come from what the provider reports, never guessed.
 */
export class UsageService {
  constructor(
    private readonly deps: { store: BrainStore; now: () => Date; env: Record<string, string | undefined> },
  ) {}

  /** Your cost controls: what you set in the app, else the values from .env, else the defaults. */
  settings(): CostSettings {
    const env = this.deps.env;
    const saved = this.deps.store.getDocument<Partial<CostSettings> & { id: string }>(SETTINGS, SETTINGS_ID);
    const { id: _id, ...rest } = saved ?? { id: SETTINGS_ID };
    const merged = {
      ...COST_DEFAULTS,
      dailyBudgetUsd: positive(env.MODEL_DAILY_BUDGET_USD),
      monthlyBudgetUsd: positive(env.MODEL_MONTHLY_BUDGET_USD),
      ...(positive(env.MODEL_MAX_STEPS_PER_JOB) ? { maxStepsPerJob: positive(env.MODEL_MAX_STEPS_PER_JOB)! } : {}),
      ...(positive(env.MODEL_MAX_TOKENS_PER_JOB) ? { maxTokensPerJob: positive(env.MODEL_MAX_TOKENS_PER_JOB)! } : {}),
      paused: false,
      ...rest,
    } as CostSettings & { dailyBudgetUsd?: number | null; monthlyBudgetUsd?: number | null };
    return { ...merged, dailyBudgetUsd: merged.dailyBudgetUsd ?? undefined, monthlyBudgetUsd: merged.monthlyBudgetUsd ?? undefined };
  }

  updateSettings(patch: Partial<Omit<CostSettings, 'paused' | 'pausedAt' | 'dailyBudgetUsd' | 'monthlyBudgetUsd'>> & { dailyBudgetUsd?: number | null; monthlyBudgetUsd?: number | null }): CostSettings {
    const current = this.settings();
    const next: CostSettings = { ...current };
    for (const key of ['dailyBudgetUsd', 'monthlyBudgetUsd'] as const) {
      if (patch[key] === null) next[key] = undefined;
      else if (patch[key] !== undefined) next[key] = patch[key]!;
    }
    for (const key of ['maxStepsPerJob', 'maxTokensPerJob', 'maxAutomationRunsPerDay', 'allowDeepModel'] as const) if (patch[key] !== undefined) (next as unknown as Record<string, unknown>)[key] = patch[key];
    return this.save(next);
  }

  setPaused(paused: boolean): CostSettings {
    return this.save({ ...this.settings(), paused, pausedAt: paused ? this.deps.now().toISOString() : undefined });
  }

  get paused(): boolean {
    return this.settings().paused;
  }

  private save(settings: CostSettings): CostSettings {
    // undefined budgets are stored as null, so "no limit" beats a value in .env
    const stored = { id: SETTINGS_ID, ...settings, dailyBudgetUsd: settings.dailyBudgetUsd ?? null, monthlyBudgetUsd: settings.monthlyBudgetUsd ?? null };
    this.deps.store.putDocument(SETTINGS, stored);
    return this.settings();
  }

  get dailyBudget(): number | undefined {
    return this.settings().dailyBudgetUsd ?? undefined;
  }

  get monthlyBudget(): number | undefined {
    return this.settings().monthlyBudgetUsd ?? undefined;
  }

  record(model: string, inputTokens: number, outputTokens: number): UsageRecord {
    const ctx = context.getStore();
    const rec: UsageRecord = {
      id: newId('use'),
      at: this.deps.now().toISOString(),
      model,
      inputTokens,
      outputTokens,
      costUsd: estimateCostUsd(model, inputTokens, outputTokens, this.deps.env),
      agentId: ctx?.agentId,
      jobId: ctx?.jobId,
      purpose: ctx?.purpose ?? 'studio of andere actie',
    };
    return this.deps.store.putDocument(USAGE, rec);
  }

  /** Throws when paused or a budget is already used up, so no new call is made. */
  assertWithinBudget(): void {
    if (this.paused) throw new PausedError();
    const o = this.overview();
    if (!o.overBudget) return;
    throw new BudgetError(
      `Het modelbudget is op (${o.dailyBudgetUsd !== undefined && (o.today.costUsd ?? 0) >= o.dailyBudgetUsd ? `dag: $${o.dailyBudgetUsd}` : `maand: $${o.monthlyBudgetUsd}`}). Er is niets naar het taalmodel gestuurd. Verhoog MODEL_DAILY_BUDGET_USD of MODEL_MONTHLY_BUDGET_USD in .env, of wacht tot morgen.`,
    );
  }

  records(sinceIso?: string): UsageRecord[] {
    return this.deps.store.listDocuments<UsageRecord>(USAGE, 100_000).filter((r) => !sinceIso || r.at >= sinceIso);
  }

  totalsForJob(jobId: string): UsageTotals {
    const t = empty();
    for (const r of this.records()) if (r.jobId === jobId) add(t, r);
    return t;
  }

  overview(): UsageOverview {
    const now = this.deps.now();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const today = empty();
    const month = empty();
    const byAgent = new Map<AgentId | 'other', UsageTotals>();
    const byModel = new Map<string, UsageTotals>();
    for (const r of this.records(monthStart.toISOString())) {
      add(month, r);
      if (!byModel.has(r.model)) byModel.set(r.model, empty());
      add(byModel.get(r.model)!, r);
      if (r.at >= dayStart.toISOString()) add(today, r);
      const key = r.agentId ?? 'other';
      if (!byAgent.has(key)) byAgent.set(key, empty());
      add(byAgent.get(key)!, r);
    }
    const daily = this.dailyBudget;
    const monthly = this.monthlyBudget;
    const dailyLevel = level(today.costUsd, daily);
    const monthlyLevel = level(month.costUsd, monthly);
    const overBudget = dailyLevel === 100 || monthlyLevel === 100;
    const order = [...AGENT_IDS, 'other'];
    return {
      today,
      month,
      byAgent: [...byAgent].map(([agentId, usage]) => ({ agentId, usage })).sort((a, b) => order.indexOf(a.agentId) - order.indexOf(b.agentId)),
      dailyBudgetUsd: daily,
      monthlyBudgetUsd: monthly,
      overBudget,
      dailyLevel,
      monthlyLevel,
      byModel: [...byModel].map(([model, usage]) => ({ model, usage })).sort((a, b) => (b.usage.costUsd ?? 0) - (a.usage.costUsd ?? 0)),
      settings: this.settings(),
      priceNote: 'Geschatte kosten op basis van de lijstprijs per miljoen tokens van Anthropic. Je echte factuur staat in de Claude Console.',
    };
  }
}

/** Wraps the model provider: checks the budget before a call and books the tokens after it. */
export class MeteredModelProvider implements ModelProvider {
  constructor(
    private readonly inner: ModelProvider,
    private readonly usage: UsageService,
  ) {}

  get id() {
    return this.inner.id;
  }

  get demo() {
    return this.inner.demo;
  }

  check() {
    return this.inner.check();
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const settings = this.usage.settings();
    if (settings.paused) throw new PausedError();
    if (!this.inner.demo) this.usage.assertWithinBudget();
    let req = request;
    // Opus switched off: complex work runs on the standard model.
    if (req.tier === 'deep' && !settings.allowDeepModel) req = { ...req, tier: 'standard' };
    // Inside a job: stop at the token limit per task, and never ask for more than what is left.
    const ctx = context.getStore();
    if (ctx?.jobId) {
      const used = this.usage.totalsForJob(ctx.jobId);
      const left = settings.maxTokensPerJob - used.inputTokens - used.outputTokens;
      if (left < 500) throw new BudgetError(`Deze opdracht heeft de tokenlimiet per taak bereikt (${settings.maxTokensPerJob.toLocaleString('nl-NL')} tokens). Verhoog de limiet onder Kosten of deel de opdracht op.`);
      req = { ...req, maxTokens: Math.min(req.maxTokens ?? 16000, left) };
    }
    const result = await this.inner.generate(req);
    if (result.usage && !result.demo) this.usage.record(result.model, result.usage.inputTokens, result.usage.outputTokens);
    return result;
  }
}
