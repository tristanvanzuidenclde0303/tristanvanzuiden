import { AsyncLocalStorage } from 'node:async_hooks';
import { estimateCostUsd, type GenerateRequest, type GenerateResult, type ModelProvider } from '@sbos/providers';
import { AGENT_IDS, type AgentId, type UsageOverview, type UsageRecord, type UsageTotals } from '@sbos/types';
import { newId } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';

export const USAGE = 'model_usage';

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

  get dailyBudget(): number | undefined {
    const v = Number(this.deps.env.MODEL_DAILY_BUDGET_USD);
    return v > 0 ? v : undefined;
  }

  get monthlyBudget(): number | undefined {
    const v = Number(this.deps.env.MODEL_MONTHLY_BUDGET_USD);
    return v > 0 ? v : undefined;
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

  /** Throws when a budget is already used up, so no new call is made. */
  assertWithinBudget(): void {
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
    for (const r of this.records(monthStart.toISOString())) {
      add(month, r);
      if (r.at >= dayStart.toISOString()) add(today, r);
      const key = r.agentId ?? 'other';
      if (!byAgent.has(key)) byAgent.set(key, empty());
      add(byAgent.get(key)!, r);
    }
    const daily = this.dailyBudget;
    const monthly = this.monthlyBudget;
    const overBudget = (daily !== undefined && (today.costUsd ?? 0) >= daily) || (monthly !== undefined && (month.costUsd ?? 0) >= monthly);
    const order = [...AGENT_IDS, 'other'];
    return {
      today,
      month,
      byAgent: [...byAgent].map(([agentId, usage]) => ({ agentId, usage })).sort((a, b) => order.indexOf(a.agentId) - order.indexOf(b.agentId)),
      dailyBudgetUsd: daily,
      monthlyBudgetUsd: monthly,
      overBudget,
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
    if (!this.inner.demo) this.usage.assertWithinBudget();
    const result = await this.inner.generate(request);
    if (result.usage && !result.demo) this.usage.record(result.model, result.usage.inputTokens, result.usage.outputTokens);
    return result;
  }
}
