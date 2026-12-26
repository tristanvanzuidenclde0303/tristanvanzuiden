import { WEB_SEARCH_USD, type ModelTier } from '@sbos/providers';
import { COST_UNKNOWN, eur, type AgentId, type ContentDraft, type CostLine, type CostPlan, type Job, type ProductionMode } from '@sbos/types';
import type { App } from '../app';
import { RESEARCH_TOKENS, tierFor } from './usage';

/** One call to the language model: tokens in (least, most) and the most tokens it may write. */
interface Call {
  label: string;
  tier: ModelTier;
  in: [low: number, high: number];
  out: number;
  times?: number;
}

/** What an action does, before it is turned into money. */
export interface Load {
  action: string;
  agents?: AgentId[];
  connectors?: string[];
  calls?: Call[];
  /** Paid web searches, least and most. */
  searches?: [number, number];
  /** Costs that are already worked out, such as a voice or a whole Short. */
  lines?: CostLine[];
  tokens?: [number, number];
  images?: number;
  audioSec?: number;
  videoSec?: number;
  /** The job or order these costs belong to. */
  taskId?: string;
  mode?: ProductionMode;
  unknown?: boolean;
  warnings?: string[];
}

type Rec = Record<string, unknown>;
const DEFAULT_OUT = 16_000;
const call = (label: string, tier: ModelTier, input: [number, number], out: number, times = 1): Call => ({ label, tier, in: input, out, times });

/** The model work of one tool. Every tool that needs the language model has to be in here (there is a test for that). */
export function toolLoad(tool: string, input: unknown, mode: ProductionMode, maxSearches: number): Pick<Load, 'calls' | 'searches' | 'connectors'> {
  const i = (input ?? {}) as Rec;
  switch (tool) {
    case 'planning.feature_plan':
      return { calls: [call('Plan schrijven', 'deep', [1000, 8000], 1500)] };
    case 'files.summarize':
      return { calls: [call('Bestand samenvatten', 'fast', [500, 18_000], 1500)] };
    case 'code.analyze_change':
      return { calls: [call('Codewijziging beoordelen', 'deep', [1000, 20_000], 1800)] };
    case 'code.explain':
      return { calls: [call('Code uitleggen', 'deep', [1000, 20_000], 2000)] };
    case 'assistant.write':
      return { calls: [call('Tekst schrijven', i.task === 'trading_explain' || i.task === 'paper_trading' ? 'deep' : 'standard', [500, 6000], 1800)] };
    case 'video.prepare':
      return { calls: [call('Videotekst schrijven', 'standard', [300, 3000], DEFAULT_OUT)] };
    case 'content.draft':
      return { calls: [call('Concept schrijven', 'standard', [500, 6000], DEFAULT_OUT)] };
    case 'content.repurpose':
      return { calls: [call('Concepten herschrijven', 'standard', [500, 6000], DEFAULT_OUT, Array.isArray(i.targets) ? i.targets.length : 1)] };
    case 'web.search': {
      if (mode === 'free') return { calls: [call('Zoekwoorden kiezen', 'fast', [100, 400], 600), call('Bronnen samenvatten', 'fast', [2000, 14_000], 6000)], connectors: ['Wikipedia (gratis)'] };
      const n = Math.min(Number(i.maxSearches ?? 3) || 3, maxSearches, mode === 'budget' ? 3 : 10);
      return { calls: [call('Bronnen lezen en samenvatten', 'standard', [10_000, RESEARCH_TOKENS.perSearch * n], RESEARCH_TOKENS.answer)], searches: [1, n], connectors: ['Webzoeken (Anthropic)'] };
    }
    default:
      return {};
  }
}

const merge = (list: Pick<Load, 'calls' | 'searches' | 'connectors'>[]): Pick<Load, 'calls' | 'searches' | 'connectors'> => ({
  calls: list.flatMap((l) => l.calls ?? []),
  searches: list.reduce<[number, number]>((n, l) => [n[0] + (l.searches?.[0] ?? 0), n[1] + (l.searches?.[1] ?? 0)], [0, 0]),
  connectors: list.flatMap((l) => l.connectors ?? []),
});

/**
 * Works out what an action will cost before it starts. Amounts are a range: the low end is a short answer, the high
 * end the most the action is allowed to use. An action without a known price is never allowed to start.
 */
export class CostPlanner {
  constructor(private readonly find: () => App) {}

  private get app(): App {
    return this.find();
  }

  private get maxSearches() {
    return this.app.usage.settings().maxSearchesPerResearch;
  }

  private tool(name: string, input: unknown, mode: ProductionMode) {
    return toolLoad(name, input, mode, this.maxSearches);
  }

  private owner(tool: string): AgentId[] {
    const id = this.app.registry.has(tool) ? this.app.agents.ownerOf(tool) : undefined;
    return id ? [id] : [];
  }

  /** What the next steps of a job do, its parts included. */
  jobLoad(id: string, mode: ProductionMode): Load {
    const job = this.app.jobs.get(id);
    const parts: Job[] = job.childIds.length ? job.childIds.map((c) => this.app.jobs.get(c)) : [job];
    const steps = parts.flatMap((p) => p.steps.filter((s) => s.status === 'pending'));
    return { action: `Opdracht: ${job.title}`, agents: [...new Set(parts.map((p) => p.agentId))], taskId: job.id, ...merge(steps.map((s) => this.tool(s.tool, s.input, mode))) };
  }

  /** Least and most one tool step costs in dollars; undefined when the price is unknown. */
  async stepUsd(tool: string, input: unknown, mode: ProductionMode): Promise<{ low: number; high: number } | undefined> {
    const p = await this.price({ action: tool, ...this.tool(tool, input, mode) }, mode);
    return p.unknown ? undefined : { low: p.low, high: p.high };
  }

  /** Costs of an approval that is still waiting, for its card. */
  async forApproval(id: string): Promise<CostPlan | undefined> {
    const plan = await this.plan('approval', { id }, {}).catch(() => undefined);
    return plan && (plan.high > 0 || plan.unknown) ? plan : undefined;
  }

  async load(key: string, params: Record<string, string>, body: unknown, mode: ProductionMode): Promise<Load> {
    const { app } = this;
    const b = (body ?? {}) as Rec;
    const text = (v: unknown, n = 60) => String(v ?? '').slice(0, n);
    switch (key) {
      case 'library.ask':
        return { action: `Vraag aan je bestanden: ${text(b.question)}`, agents: ['research'], calls: [call('Antwoord zoeken in je bestanden', 'standard', [500, 14_000], 1200)] };
      case 'library.summarize':
        return { action: 'Bestand samenvatten', agents: ['research'], calls: [call('Samenvatten', 'fast', [300, 18_000], 1200)] };
      case 'work.proposal':
        return b.source === 'model' ? { action: 'Voorstel voor je taken', agents: ['work'], calls: [call('Voorstel schrijven', 'standard', [300, 8000], 2000)] } : { action: 'Voorstel voor je taken' };
      case 'command.start': {
        const run = app.commands.get(params.id);
        return { action: `Opdracht: ${text(run?.text, 80)}`, agents: run ? [app.agents.forIntent(run.intent.key)] : [], ...merge((run?.steps ?? []).filter((s) => s.policy === 'auto').map((s) => this.tool(s.tool, s.input, mode))) };
      }
      case 'tool.run':
        // A tool that needs approval only makes the request now; its costs come with the approval.
        return app.registry.has(params.name) && app.registry.get(params.name)!.policy === 'auto' ? { action: params.name, agents: this.owner(params.name), ...this.tool(params.name, b.input ?? b, mode) } : { action: params.name };
      case 'approval': {
        const a = await app.docs.approvals.get(params.id);
        if (!a) return { action: 'Goedkeuring' };
        const order = app.shortFactory.jobFor(a.id);
        if (order) return app.shortFactory.quote(order, { kind: 'order' }, mode);
        return { action: a.summary, agents: this.owner(a.toolName), taskId: app.jobs.jobFor(a.id), ...this.tool(a.toolName, a.input, mode) };
      }
      case 'content.version': {
        const draft = (await app.docs.content.get(params.id)) as ContentDraft | undefined;
        // Your own text is only saved; a wish or a new briefing goes to the model.
        return b.text === undefined && (b.feedback || b.brief) ? { action: `Nieuwe versie: ${text(draft?.brief.idea)}`, agents: ['marketing'], ...this.tool('content.draft', {}, mode) } : { action: 'Eigen versie bewaren' };
      }
      case 'marketing.generate':
        return { action: `Content maken: ${text(b.idea)}`, agents: ['marketing'], ...merge(Array.from({ length: Math.max(1, Array.isArray(b.platforms) ? b.platforms.length : 0) }, () => this.tool('content.draft', {}, mode))) };
      case 'marketing.repurpose':
        return { action: 'Content hergebruiken', agents: ['marketing'], ...this.tool('content.repurpose', b, mode) };
      case 'youtube.topics':
        return { action: `YouTube-onderwerpen: ${text(b.theme)}`, agents: ['youtube'], calls: [call('Onderwerpen bedenken', 'standard', [500, 10_000], 3000)] };
      case 'youtube.thumbnails':
        return { action: 'Thumbnailideeën', agents: ['youtube'], calls: [call('Thumbnailideeën', 'standard', [300, 3000], 1500)] };
      case 'youtube.shorts':
        return { action: 'Shorts uit een lange video', agents: ['youtube'], calls: [call('Fragmenten kiezen', 'standard', [1000, 60_000], 4000)] };
      case 'youtube.analyze':
        return { action: 'Kanaal analyseren', agents: ['youtube'], calls: [call('Analyse schrijven', 'deep', [500, 6000], 1500)] };
      case 'youtube.package':
        return { action: `Shorts-pakket: ${text(b.idea)}`, agents: ['youtube'], calls: [call('Drie varianten schrijven', 'standard', [500, 8000], 5000)] };
      case 'youtube.repurpose':
        return { action: 'Fragmenten uit een lange video', agents: ['youtube'], calls: [call('Fragmenten kiezen', 'standard', [1000, 60_000], 4000)] };
      case 'youtube.captions':
        return { action: 'Teksten per platform', agents: ['youtube'], calls: [call('Teksten schrijven', 'fast', [200, 3000], 1200)] };
      case 'youtube.weekly':
        return { action: 'Weekrapport YouTube', agents: ['analytics'], calls: [call('Rapport schrijven', 'standard', [500, 12_000], 4000)] };
      case 'trading.analyze':
        return { action: 'Marktanalyse (alleen uitleg)', agents: ['trading'], calls: [call('Analyse schrijven', 'deep', [500, 10_000], 2500)] };
      case 'job.create': {
        if (!b.start) return { action: 'Opdracht voorbereiden' };
        // Planning uses fixed rules and costs nothing.
        const run = await app.commands.plan(text(b.text, 5000), { contextId: b.contextId as string | undefined });
        return { action: `Opdracht: ${text(b.text, 80)}`, agents: [app.agents.forIntent(run.intent.key)], ...merge(run.steps.map((s) => this.tool(s.tool, s.input, mode))) };
      }
      case 'job.fromRun': {
        const run = app.commands.get(params.runId);
        if (!b.start || !run) return { action: 'Opdracht voorbereiden' };
        return { action: `Opdracht: ${text(run.text, 80)}`, agents: [app.agents.forIntent(run.intent.key)], ...merge(run.steps.map((s) => this.tool(s.tool, s.input, mode))) };
      }
      case 'job.start':
        return this.jobLoad(params.id, mode);
      case 'automation.run':
      case 'automation.enable': {
        const a = app.automations.list().find((x) => x.id === params.id);
        if (!a || (key === 'automation.enable' && !b.enabled)) return { action: a?.name ?? 'Automation' };
        const work = merge(a.tools.flatMap((t) => Array.from({ length: 3 }, () => this.tool(t, {}, mode))));
        return { action: `Automation: ${a.name}`, agents: [a.agentId as AgentId], ...work, warnings: key === 'automation.enable' && work.calls?.length ? ['Dit bedrag geldt per keer dat de automation draait. Je dag-, week- en maandlimiet blijven gelden.'] : [] };
      }
      case 'short.resume':
        return app.shortFactory.quote(params.id, { kind: 'resume' }, mode);
      case 'short.redoAll':
        return app.shortFactory.quote(params.id, { kind: 'redoAll' }, mode);
      case 'short.redo':
        return app.shortFactory.quote(params.id, { kind: 'redo', part: String(b.part ?? '') }, mode);
      case 'short.choose':
        return app.shortFactory.quote(params.id, { kind: 'choose', shortId: params.sid, hookIndex: b.hookIndex as number | undefined, endingIndex: b.endingIndex as number | undefined }, mode);
      case 'short.variants':
        return app.shortFactory.quote(params.id, { kind: 'variants', count: Number(b.count ?? 1) }, mode);
      case 'connector.try':
        return app.connectors.tryLoad(params.id);
      case 'screen.ask':
        return { action: `Vraag over je scherm: ${text(b.question)}`, calls: [call('Eén schermbeeld uitleggen', 'standard', app.screen.tokens(text(b.imageId)), 3000)] };
      case 'voice.chat':
        return { action: 'Vraag aan Jarvis', calls: [call('Antwoord bedenken', 'fast', [500, 3500], 1500)] };
      case 'voice.say':
        return app.connectors.sayLoad(String(b.text ?? ''));
      default:
        // A paid route without a price here must never slip through.
        return { action: key, unknown: true };
    }
  }

  private async models(): Promise<Record<ModelTier, string> | 'none' | undefined> {
    const model = this.app.providers.model;
    if (model.models) return model.models;
    const check = await model.check().catch(() => undefined);
    // Not connected: the action itself says what is missing, and nothing can be spent.
    if (check?.state !== 'connected') return 'none';
    const standard = String(check.meta?.standard ?? '');
    return standard ? { fast: String(check.meta?.fast ?? standard), standard, deep: String(check.meta?.deep ?? standard) } : undefined;
  }

  private async price(load: Load, mode: ProductionMode): Promise<{ low: number; high: number; lines: CostLine[]; tokens: [number, number]; unknown?: string; used: string[] }> {
    const { usage } = this.app;
    const lines = [...(load.lines ?? [])];
    const tokens: [number, number] = [...(load.tokens ?? [0, 0])];
    let unknown = !!load.unknown;
    const used = new Set<string>(load.connectors ?? []);
    if (load.calls?.length) {
      const models = await this.models();
      const deep = usage.settings().allowDeepModel;
      if (models !== 'none')
        for (const c of load.calls) {
          const n = c.times ?? 1;
          const outLow = Math.round(c.out * 0.2);
          const name = models?.[tierFor(mode, c.tier, deep)];
          const low = name && usage.price(name, c.in[0], outLow);
          const high = name && usage.price(name, c.in[1], c.out);
          tokens[0] += n * (c.in[0] + outLow);
          tokens[1] += n * (c.in[1] + c.out);
          if (typeof low !== 'number' || typeof high !== 'number') unknown = true;
          else lines.push({ label: n > 1 ? `${c.label} (${n}×)` : c.label, low: n * low, high: n * high });
          used.add('Claude');
        }
      const [a, z] = load.searches ?? [0, 0];
      if (z && models !== 'none') lines.push({ label: `Webzoeken (hooguit ${z} ${z === 1 ? 'zoekopdracht' : 'zoekopdrachten'})`, low: a * WEB_SEARCH_USD, high: z * WEB_SEARCH_USD });
    }
    const sum = (k: 'low' | 'high') => lines.reduce((n, l) => n + l[k], 0);
    return { low: sum('low'), high: sum('high'), lines, tokens, unknown: unknown ? COST_UNKNOWN : undefined, used: [...used] };
  }

  /** The mode a new action gets: your choice for this one, the mode of its order or job, or the general setting. */
  modeOf(key: string, params: Record<string, string>): ProductionMode {
    const { app } = this;
    const doc = key.startsWith('short.') ? app.shortFactory.modeOf(params.id) : key === 'job.start' ? app.jobs.get(params.id).mode : key === 'approval' ? app.shortFactory.modeOf(app.shortFactory.jobFor(params.id)) ?? app.jobs.modeFor(params.id) : undefined;
    return doc ?? app.usage.settings().mode;
  }

  async plan(key: string, params: Record<string, string>, body: unknown, chosen?: ProductionMode): Promise<CostPlan & { taskId?: string }> {
    const { usage } = this.app;
    const mode = chosen ?? this.modeOf(key, params);
    const load = await this.load(key, params, body, mode);
    const p = await this.price(load, mode);
    const room = usage.room();
    const rate = usage.rate;
    const spent = load.taskId ? (usage.totalsForJob(load.taskId).costUsd ?? 0) : 0;
    const limit = usage.limitFor(load.taskId);
    const left = Math.min(...[room.day, room.week, room.month].map((x) => x ?? Infinity));
    const s = usage.settings();
    const warnings = [...(load.warnings ?? [])];
    if (p.high > 0 && p.high > left && p.low <= left) warnings.push(`Je hebt nog ${eur(left, rate)} budget. Is dat op, dan pauzeert de taak vóór de volgende betaalde stap. Wat klaar is, blijft bewaard.`);
    if (p.tokens[1] > s.maxTokensPerJob) warnings.push(`Dit kan meer tokens vragen dan je limiet van ${s.maxTokensPerJob.toLocaleString('nl-NL')} per opdracht. Dan stopt de taak eerder.`);
    let cheaper: CostPlan['cheaper'];
    if (p.high > 0) {
      const lower: ProductionMode[] = mode === 'full' ? ['budget', 'free'] : mode === 'budget' ? ['free'] : [];
      for (const m of lower) {
        const other = await this.price(await this.load(key, params, body, m), m);
        if (other.unknown || other.high >= p.high * 0.95) continue;
        cheaper = { mode: m, low: other.low, high: other.high };
        if (limit === undefined || spent + other.high <= limit) break;
      }
    }
    return {
      action: load.action,
      agents: load.agents ?? [],
      agentNames: (load.agents ?? []).map((a) => this.app.agents.get(a).name),
      connectors: p.used,
      tokens: p.tokens,
      images: load.images ?? 0,
      audioSec: load.audioSec ?? 0,
      videoSec: load.videoSec ?? 0,
      lines: p.lines,
      low: p.low,
      high: p.high,
      unknown: p.unknown,
      taskLimit: limit,
      dayLeft: room.day,
      weekLeft: room.week,
      monthLeft: room.month,
      eurPerUsd: rate,
      mode,
      overLimit: limit !== undefined && p.high > 0 && spent + p.high > limit,
      blocked: p.high > 0 && p.low > left ? `Dit past niet in je budget: het kost minstens ${eur(p.low, rate)} en je hebt nog ${eur(left, rate)}. Wacht tot de periode voorbij is, of pas zelf je limiet aan onder Kosten.` : undefined,
      cheaper,
      warnings,
      taskId: load.taskId,
    };
  }
}
