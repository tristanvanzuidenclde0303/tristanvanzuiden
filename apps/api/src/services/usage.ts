import { AsyncLocalStorage } from 'node:async_hooks';
import { WEB_SEARCH_USD, estimateCostUsd, freeResearch, type ModelTier, type GenerateRequest, type GenerateResult, type ModelProvider, type ResearchRequest, type ResearchResult } from '@sbos/providers';
import { AGENT_IDS, COST_DEFAULTS, EUR_PER_USD, eur, type AgentId, type BudgetLevel, type CostSettings, type ProductionMode, type UsageOverview, type UsageRecord, type UsageTotals } from '@sbos/types';
import { newId } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';

export const USAGE = 'model_usage';
/** Tasks you allowed once to cost more than the limit per task. */
const ALLOWED = 'cost_allowed';
const FALLBACKS = 'cost_fallbacks';
const SETTINGS = 'settings';
const SETTINGS_ID = 'costs';

/** Who is calling the model right now: set around a job or command so costs land on the right agent. */
export interface UsageContext {
  agentId?: AgentId;
  jobId?: string;
  purpose: string;
  /** Cost mode of this task; empty = the general setting. */
  mode?: ProductionMode;
  /** Writes a cheaper route in the log of the task. */
  note?: (text: string) => void;
}

const context = new AsyncLocalStorage<UsageContext>();

/**
 * Runs fn with this usage context; model calls inside it are booked on that agent and job. What is not given
 * comes from the action around it, so a studio call inside an approved action stays on that action.
 */
export function withUsage<T>(ctx: UsageContext, fn: () => Promise<T>): Promise<T> {
  const outer = context.getStore();
  const sameTask = !ctx.jobId || ctx.jobId === outer?.jobId;
  return context.run({ ...outer, ...ctx, agentId: ctx.agentId ?? outer?.agentId, jobId: ctx.jobId ?? outer?.jobId, note: ctx.note ?? (sameTask ? outer?.note : undefined) }, fn);
}

/** The task and the mode this code runs in, when an action or job set them. */
export const currentTask = (): string | undefined => context.getStore()?.jobId;
export const currentMode = (): ProductionMode | undefined => context.getStore()?.mode;

/** The model weight that may be used in a cost mode. Free = the cheapest model, budget = never the most expensive one. */
export function tierFor(mode: ProductionMode, tier: ModelTier, allowDeep = true): ModelTier {
  if (mode === 'free') return 'fast';
  return tier === 'deep' && (mode === 'budget' || !allowDeep) ? 'standard' : tier;
}
const CHEAPER: Partial<Record<ModelTier, ModelTier>> = { deep: 'standard', standard: 'fast' };
const TIER_NAME: Record<ModelTier, string> = { fast: 'het goedkoopste model', standard: 'het gewone model', deep: 'het zwaarste model' };
/** The most a web research reads per search and writes in its answer. */
export const RESEARCH_TOKENS = { perSearch: 25_000, answer: 6000 };
/** About 3.5 characters in a token. */
export const tokensOf = (chars: number): number => Math.ceil(chars / 3.5);

export class BudgetError extends Error {
  readonly status = 402;
}

/** What a paid call may cost at most. It is held until the call is booked, so calls at the same time cannot pass the budget together. */
export interface CostClaim {
  /** Infinity when the price is not known: then it runs on its own. */
  usd: number;
  searches?: number;
  searchesLeft?: number;
  /** A paid service with its own daily limit. */
  service?: string;
  serviceLeft?: number;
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

  private readonly held = new Set<CostClaim & { jobId?: string }>();
  private waiting: (() => void)[] = [];

  /**
   * Holds the highest price of a paid call. When it does not fit next to the calls that run now, it waits until one
   * is done and checks again. `prepare` runs before every try and throws when nothing may start at all.
   * Always call `release` after booking, also when the call failed.
   */
  async hold<T extends CostClaim>(prepare: () => T): Promise<{ claim: T; release: () => void }> {
    const jobId = context.getStore()?.jobId;
    for (;;) {
      const claim = prepare();
      if (!this.held.size || this.fits(claim, jobId)) {
        const entry = { ...claim, jobId };
        this.held.add(entry);
        const release = () => {
          if (!this.held.delete(entry)) return;
          const wake = this.waiting;
          this.waiting = [];
          for (const go of wake) go();
        };
        return { claim, release };
      }
      await new Promise<void>((go) => this.waiting.push(go));
    }
  }

  private fits(c: CostClaim, jobId: string | undefined): boolean {
    const held = [...this.held];
    const sum = (list: CostClaim[], key: 'usd' | 'searches') => list.reduce((n, h) => n + (h[key] ?? 0), 0);
    const room = (left: number | undefined, list: CostClaim[]) => left === undefined || sum(list, 'usd') + c.usd <= left;
    if (!room(this.leftToday(), held)) return false;
    if (jobId && !room(this.leftFor(jobId), held.filter((h) => h.jobId === jobId))) return false;
    if (c.service && !room(c.serviceLeft, held.filter((h) => h.service === c.service))) return false;
    return !c.searches || c.searchesLeft === undefined || sum(held, 'searches') + c.searches <= c.searchesLeft;
  }

  /** Your cost controls: what you set in the app, else the values from .env, else the defaults. */
  settings(): CostSettings {
    const env = this.deps.env;
    const saved = this.deps.store.getDocument<Partial<CostSettings> & { id: string }>(SETTINGS, SETTINGS_ID);
    const { id: _id, ...rest } = saved ?? { id: SETTINGS_ID };
    const merged = {
      ...COST_DEFAULTS,
      ...(positive(env.MODEL_DAILY_BUDGET_USD) ? { dailyBudgetUsd: positive(env.MODEL_DAILY_BUDGET_USD) } : {}),
      ...(positive(env.MODEL_MONTHLY_BUDGET_USD) ? { monthlyBudgetUsd: positive(env.MODEL_MONTHLY_BUDGET_USD) } : {}),
      ...(positive(env.MODEL_MAX_STEPS_PER_JOB) ? { maxStepsPerJob: positive(env.MODEL_MAX_STEPS_PER_JOB)! } : {}),
      ...(positive(env.MODEL_MAX_TOKENS_PER_JOB) ? { maxTokensPerJob: positive(env.MODEL_MAX_TOKENS_PER_JOB)! } : {}),
      paused: false,
      ...rest,
    } as CostSettings & { dailyBudgetUsd?: number | null; weeklyBudgetUsd?: number | null; monthlyBudgetUsd?: number | null };
    const perJob = (merged as { maxCostPerJobUsd?: number | null }).maxCostPerJobUsd;
    return { ...merged, dailyBudgetUsd: merged.dailyBudgetUsd ?? undefined, weeklyBudgetUsd: merged.weeklyBudgetUsd ?? undefined, monthlyBudgetUsd: merged.monthlyBudgetUsd ?? undefined, maxCostPerJobUsd: perJob === null ? undefined : perJob };
  }

  updateSettings(patch: Partial<Omit<CostSettings, 'paused' | 'pausedAt' | 'dailyBudgetUsd' | 'weeklyBudgetUsd' | 'monthlyBudgetUsd' | 'maxCostPerJobUsd'>> & { dailyBudgetUsd?: number | null; weeklyBudgetUsd?: number | null; monthlyBudgetUsd?: number | null; maxCostPerJobUsd?: number | null }): CostSettings {
    const current = this.settings();
    const next: CostSettings = { ...current };
    for (const key of ['dailyBudgetUsd', 'weeklyBudgetUsd', 'monthlyBudgetUsd', 'maxCostPerJobUsd'] as const) {
      if (patch[key] === null) next[key] = undefined;
      else if (patch[key] !== undefined) next[key] = patch[key]!;
    }
    for (const key of ['maxStepsPerJob', 'maxTokensPerJob', 'maxAutomationRunsPerDay', 'maxWebSearchesPerDay', 'maxSearchesPerResearch', 'allowDeepModel', 'automationErrorLimit', 'mode', 'maxRetries', 'maxParallelAgents'] as const) if (patch[key] !== undefined) (next as unknown as Record<string, unknown>)[key] = patch[key];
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
    const stored = { id: SETTINGS_ID, ...settings, dailyBudgetUsd: settings.dailyBudgetUsd ?? null, weeklyBudgetUsd: settings.weeklyBudgetUsd ?? null, monthlyBudgetUsd: settings.monthlyBudgetUsd ?? null, maxCostPerJobUsd: settings.maxCostPerJobUsd ?? null };
    this.deps.store.putDocument(SETTINGS, stored);
    return this.settings();
  }

  get dailyBudget(): number | undefined {
    return this.settings().dailyBudgetUsd ?? undefined;
  }

  get monthlyBudget(): number | undefined {
    return this.settings().monthlyBudgetUsd ?? undefined;
  }

  get rate(): number {
    return this.deps.store.getDocument<{ id: string; settings?: { eurPerUsd?: number } }>(SETTINGS, 'connectors')?.settings?.eurPerUsd ?? EUR_PER_USD;
  }

  private eur(usd: number): string {
    return eur(usd, this.rate);
  }

  /** A cheaper route was taken: in the log of the task and in the cost log. */
  fallback(text: string): void {
    const ctx = context.getStore();
    ctx?.note?.(text);
    if (!ctx?.jobId) return;
    const notes = this.fallbacksOf(ctx.jobId);
    if (!notes.includes(text)) this.deps.store.putDocument(FALLBACKS, { id: ctx.jobId, notes: [...notes, text].slice(-20) });
  }

  fallbacksOf(taskId: string): string[] {
    return this.deps.store.getDocument<{ id: string; notes: string[] }>(FALLBACKS, taskId)?.notes ?? [];
  }

  /** The mode of the task that runs now. */
  mode(): ProductionMode {
    return context.getStore()?.mode ?? this.settings().mode;
  }

  // ---- limit per task ----
  /** "Eenmalig goedkeuren": this one task may cost up to this amount. The general limit stays what it is. */
  allow(taskId: string, usd: number): void {
    this.deps.store.putDocument(ALLOWED, { id: taskId, usd });
  }

  limitFor(taskId: string | undefined): number | undefined {
    const max = this.settings().maxCostPerJobUsd;
    const once = taskId ? this.deps.store.getDocument<{ id: string; usd: number }>(ALLOWED, taskId)?.usd : undefined;
    return max === undefined ? undefined : Math.max(max, once ?? 0);
  }

  /** What a task may still cost: the smallest of its own limit and the day, week and month budget. */
  leftFor(taskId: string | undefined): number | undefined {
    const limit = this.limitFor(taskId);
    const left = [this.leftToday(), taskId && limit !== undefined ? Math.max(0, limit - (this.totalsForJob(taskId).costUsd ?? 0)) : undefined].filter((x): x is number => x !== undefined);
    return left.length ? Math.min(...left) : undefined;
  }

  /** Why a next paid step may not start now, or undefined. A step that already runs is never cut off. */
  blockedReason(taskId: string | undefined, usd = 0): string | undefined {
    try {
      this.assertWithinBudget();
      this.assertJobCost(taskId);
    } catch (err) {
      return (err as Error).message;
    }
    const left = this.leftFor(taskId);
    return left !== undefined && usd > left ? `De volgende stap kost ongeveer ${this.eur(usd)} en er is nog ${this.eur(left)} over.` : undefined;
  }

  price(model: string, inputTokens: number, outputTokens: number): number | undefined {
    return estimateCostUsd(model, inputTokens, outputTokens, this.deps.env);
  }

  record(model: string, inputTokens: number, outputTokens: number, webSearches = 0): UsageRecord {
    const ctx = context.getStore();
    const tokens = estimateCostUsd(model, inputTokens, outputTokens, this.deps.env);
    const rec: UsageRecord = {
      id: newId('use'),
      at: this.deps.now().toISOString(),
      model,
      inputTokens,
      outputTokens,
      costUsd: tokens === undefined ? undefined : tokens + webSearches * WEB_SEARCH_USD,
      ...(webSearches ? { webSearches } : {}),
      agentId: ctx?.agentId,
      jobId: ctx?.jobId,
      purpose: ctx?.purpose ?? 'studio of andere actie',
    };
    return this.deps.store.putDocument(USAGE, rec);
  }

  /** Books a paid service that does not count in tokens, such as a voice or a picture. */
  recordService(service: string, costUsd: number, purpose: string): UsageRecord {
    const ctx = context.getStore();
    return this.deps.store.putDocument<UsageRecord>(USAGE, { id: newId('use'), at: this.deps.now().toISOString(), model: service, inputTokens: 0, outputTokens: 0, costUsd, agentId: ctx?.agentId, jobId: ctx?.jobId, purpose });
  }

  /** What one service cost since midnight; its records start with "<id>:". */
  serviceToday(id: string): number {
    const day = new Date(this.deps.now());
    day.setHours(0, 0, 0, 0);
    return this.records(day.toISOString()).filter((r) => r.model.startsWith(`${id}:`)).reduce((n, r) => n + (r.costUsd ?? 0), 0);
  }

  /** What is left of each budget. */
  room(): { day?: number; week?: number; month?: number } {
    const o = this.overview();
    const left = (budget: number | undefined, used: number | undefined) => (budget === undefined ? undefined : Math.max(0, budget - (used ?? 0)));
    return { day: left(o.dailyBudgetUsd, o.today.costUsd), week: left(o.weeklyBudgetUsd, o.week.costUsd), month: left(o.monthlyBudgetUsd, o.month.costUsd) };
  }

  /** Room left today: the smallest of the day, week and month budget. Undefined without a budget. */
  leftToday(): number | undefined {
    const left = Object.values(this.room()).filter((x): x is number => x !== undefined);
    return left.length ? Math.max(0, Math.min(...left)) : undefined;
  }

  /** Before a paid service call: pause, the day and month budget and the limit of this order, with the new costs included. */
  assertRoomFor(usd: number): void {
    this.assertWithinBudget();
    const left = this.leftToday();
    if (left !== undefined && usd > left) throw new BudgetError(`Dit past niet meer in je budget (nog ${this.eur(left)}). Er is niets uitgegeven.`);
    const jobId = context.getStore()?.jobId;
    const max = this.limitFor(jobId);
    if (jobId && max !== undefined && (this.totalsForJob(jobId).costUsd ?? 0) + usd > max) throw new BudgetError(`Hiermee komt de opdracht boven de kostenlimiet van ${this.eur(max)}. Er is niets uitgegeven. Verhoog de limiet onder Kosten.`);
  }

  /** Throws when paused or a budget is already used up, so no new call is made. */
  assertWithinBudget(): void {
    if (this.paused) throw new PausedError();
    const o = this.overview();
    if (!o.overBudget) return;
    const which = o.dailyLevel === 100 ? `dag: ${this.eur(o.dailyBudgetUsd!)}` : o.weeklyLevel === 100 ? `week: ${this.eur(o.weeklyBudgetUsd!)}` : `maand: ${this.eur(o.monthlyBudgetUsd!)}`;
    throw new BudgetError(`Het budget is op (${which}). Er start geen nieuwe betaalde stap. Wacht tot de periode voorbij is of pas de limiet zelf aan onder Kosten.`);
  }

  records(sinceIso?: string): UsageRecord[] {
    return this.deps.store.listDocuments<UsageRecord>(USAGE, 100_000).filter((r) => !sinceIso || r.at >= sinceIso);
  }

  /** Web searches since midnight. */
  searchesToday(): number {
    const day = new Date(this.deps.now());
    day.setHours(0, 0, 0, 0);
    return this.records(day.toISOString()).reduce((n, r) => n + (r.webSearches ?? 0), 0);
  }

  /** Throws when this job already used its cost limit. */
  assertJobCost(jobId: string | undefined): void {
    const max = this.limitFor(jobId);
    if (!jobId || max === undefined) return;
    const used = this.totalsForJob(jobId).costUsd ?? 0;
    if (used >= max) throw new BudgetError(`Deze opdracht heeft de kostenlimiet per taak bereikt (${this.eur(used)} van ${this.eur(max)}). Er is niets meer naar het taalmodel gestuurd. Verhoog de limiet onder Kosten of deel de opdracht op.`);
  }

  totalsForJob(jobId: string): UsageTotals {
    const t = empty();
    for (const r of this.records()) if (r.jobId === jobId) add(t, r);
    return t;
  }

  /** What one agent cost today and this month (jobs and automations). */
  agentTotals(agentId: AgentId): { today: UsageTotals; month: UsageTotals } {
    const now = this.deps.now();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const today = empty();
    const month = empty();
    for (const r of this.records(monthStart.toISOString())) {
      if (r.agentId !== agentId) continue;
      add(month, r);
      if (r.at >= dayStart.toISOString()) add(today, r);
    }
    return { today, month };
  }

  overview(): UsageOverview {
    const now = this.deps.now();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekStart = new Date(dayStart);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const from = weekStart < monthStart ? weekStart : monthStart;
    const today = empty();
    const week = empty();
    const month = empty();
    const byAgent = new Map<AgentId | 'other', UsageTotals>();
    const byModel = new Map<string, UsageTotals>();
    for (const r of this.records(from.toISOString())) {
      if (r.at >= weekStart.toISOString()) add(week, r);
      if (r.at < monthStart.toISOString()) continue;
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
    const settings = this.settings();
    const weeklyLevel = level(week.costUsd, settings.weeklyBudgetUsd);
    const overBudget = dailyLevel === 100 || weeklyLevel === 100 || monthlyLevel === 100;
    const order = [...AGENT_IDS, 'other'];
    return {
      today,
      week,
      month,
      byAgent: [...byAgent].map(([agentId, usage]) => ({ agentId, usage })).sort((a, b) => order.indexOf(a.agentId) - order.indexOf(b.agentId)),
      dailyBudgetUsd: daily,
      weeklyBudgetUsd: settings.weeklyBudgetUsd,
      monthlyBudgetUsd: monthly,
      eurPerUsd: this.rate,
      overBudget,
      dailyLevel,
      weeklyLevel,
      monthlyLevel,
      byModel: [...byModel].map(([model, usage]) => ({ model, usage })).sort((a, b) => (b.usage.costUsd ?? 0) - (a.usage.costUsd ?? 0)),
      settings,
      searchesToday: this.searchesToday(),
      priceNote: 'Geschatte kosten op basis van de lijstprijs per miljoen tokens van Anthropic, plus $0,01 per webzoekopdracht, omgerekend naar euro. Stem en AI-beeld worden apart geteld. Je echte factuur staat in de Claude Console.',
    };
  }
}

/** Wraps the model provider: checks the budget before a call and books the tokens after it. */
export class MeteredModelProvider implements ModelProvider {
  constructor(
    private readonly inner: ModelProvider,
    private readonly usage: UsageService,
    private readonly fetchImpl?: typeof fetch,
  ) {}

  get models() {
    return this.inner.models;
  }

  /** In the free mode web research reads Wikipedia; otherwise it is Anthropic's paid search. */
  researchInfo() {
    return !this.inner.demo && this.usage.mode() === 'free'
      ? { target: 'Wikipedia (gratis)', sends: 'Korte Engelse zoekwoorden gaan naar Wikipedia. Je vraag en de gevonden tekst gaan naar je taalmodel. Zoeken kost niets.' }
      : undefined;
  }

  get id() {
    return this.inner.id;
  }

  get demo() {
    return this.inner.demo;
  }

  check() {
    return this.inner.check();
  }

  /** Web research: same pause and budget rules, plus the daily search cap and the cap per research. */
  async research(request: ResearchRequest): Promise<ResearchResult> {
    if (!this.inner.research) throw new BudgetError('Dit taalmodel kan niet op internet zoeken.');
    if (!this.inner.demo && this.usage.mode() === 'free') {
      this.assertMayStart();
      return freeResearch(request, (r) => this.generate({ ...r, tier: 'fast' }), this.fetchImpl);
    }
    if (this.inner.demo) {
      const settings = this.usage.settings();
      if (settings.paused) throw new PausedError();
      return this.inner.research({ ...request, maxSearches: Math.max(1, Math.min(request.maxSearches, settings.maxSearchesPerResearch)) });
    }
    const { claim, release } = await this.usage.hold(() => {
      this.assertMayStart();
      const settings = this.usage.settings();
      const searchesLeft = settings.maxWebSearchesPerDay - this.usage.searchesToday();
      if (searchesLeft <= 0)
        throw new BudgetError(
          settings.maxWebSearchesPerDay === 0
            ? 'Zoeken op internet staat uit (0 zoekopdrachten per dag). Zet het aan onder Kosten.'
            : `Het maximum van ${settings.maxWebSearchesPerDay} webzoekopdrachten per dag is bereikt. Er is niets verstuurd. Verhoog het onder Kosten of probeer het morgen.`,
        );
      const searches = Math.max(1, Math.min(request.maxSearches, settings.maxSearchesPerResearch, this.usage.mode() === 'budget' ? 3 : 10, searchesLeft));
      const model = this.inner.models?.standard;
      const tokens = model ? this.usage.price(model, RESEARCH_TOKENS.perSearch * searches, RESEARCH_TOKENS.answer) : undefined;
      return { usd: tokens === undefined ? Infinity : tokens + searches * WEB_SEARCH_USD, searches, searchesLeft };
    });
    try {
      const result = await this.inner.research({ ...request, maxSearches: claim.searches });
      if (result.usage && !result.demo) this.usage.record(result.model, result.usage.inputTokens, result.usage.outputTokens, result.searches);
      return result;
    } finally {
      release();
    }
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    if (this.inner.demo) return this.inner.generate(this.withinTask(request));
    const { claim, release } = await this.usage.hold(() => this.affordable(this.withinTask(request)));
    try {
      if (claim.note) this.usage.fallback(claim.note);
      const result = await this.inner.generate(claim.req);
      if (result.usage && !result.demo) this.usage.record(result.model, result.usage.inputTokens, result.usage.outputTokens);
      return result;
    } finally {
      release();
    }
  }

  /** Pause, the day, week and month budget, and the limit of this task. */
  private assertMayStart(): void {
    if (this.usage.paused) throw new PausedError();
    this.usage.assertWithinBudget();
    this.usage.assertJobCost(context.getStore()?.jobId);
  }

  /** The request as the cost mode and the token limit per task allow it. Throws when nothing may start. */
  private withinTask(request: GenerateRequest): GenerateRequest {
    const settings = this.usage.settings();
    if (this.inner.demo) {
      if (settings.paused) throw new PausedError();
    } else this.assertMayStart();
    let req = request;
    // The cost mode decides how heavy a model may be; Opus switched off counts too.
    if (!this.inner.demo) req = { ...req, tier: tierFor(this.usage.mode(), req.tier ?? 'standard', settings.allowDeepModel) };
    else if (req.tier === 'deep' && !settings.allowDeepModel) req = { ...req, tier: 'standard' };
    // Inside a job: stop at the token limit per task, and never ask for more than what is left.
    const ctx = context.getStore();
    if (ctx?.jobId) {
      const used = this.usage.totalsForJob(ctx.jobId);
      const left = settings.maxTokensPerJob - used.inputTokens - used.outputTokens;
      if (left < 500) throw new BudgetError(`Deze opdracht heeft de tokenlimiet per taak bereikt (${settings.maxTokensPerJob.toLocaleString('nl-NL')} tokens). Verhoog de limiet onder Kosten of deel de opdracht op.`);
      req = { ...req, maxTokens: Math.min(req.maxTokens ?? 16000, left) };
    }
    return req;
  }

  /** When this call could go past what is left, a cheaper model does it. The note goes in the log of the task. */
  private affordable(req: GenerateRequest): CostClaim & { req: GenerateRequest; note?: string } {
    const models = this.inner.models;
    const left = this.usage.leftFor(context.getStore()?.jobId);
    const worst = (tier: ModelTier) => (models ? this.usage.price(models[tier], tokensOf((req.system?.length ?? 0) + req.prompt.length) + (req.image?.tokens ?? 0), req.maxTokens ?? 16_000) : undefined);
    const wanted = req.tier ?? 'standard';
    let tier = wanted;
    if (models && left !== undefined) while ((worst(tier) ?? 0) > left && CHEAPER[tier]) tier = CHEAPER[tier]!;
    const note = tier !== wanted ? `Terugval: ${TIER_NAME[tier]} in plaats van ${TIER_NAME[wanted]}, omdat de kostenlimiet dichtbij is.` : undefined;
    return { req: { ...req, tier }, usd: worst(tier) ?? Infinity, note };
  }
}
