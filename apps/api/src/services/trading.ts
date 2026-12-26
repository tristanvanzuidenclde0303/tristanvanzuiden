import { z } from 'zod';
import {
  ANALYSIS_KINDS,
  ANALYSIS_KIND_LABELS,
  HYPOTHESIS_OUTCOMES,
  TRADE_DIRECTIONS,
  TRADE_KINDS,
  certaintyPhrases,
  evaluateTrades,
  tradeMetrics,
  type AnalysisKind,
  type PaperAccount,
  type Trade,
  type TradeKind,
  type TradingAnalysis,
} from '@sbos/types';
import type { ModelProvider } from '@sbos/providers';
import { newId } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import type { TradingGuard } from './tradingGuard';

export const TRADING_COLLECTIONS = { account: 'trading_account', trades: 'trading_trades', analyses: 'trading_analyses' } as const;

export class TradingError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const DEFAULT_ACCOUNT: Omit<PaperAccount, 'updatedAt'> = { startingCapital: 10_000, currency: 'EUR', maxRiskPct: 0.25 };

const price = z.number().positive().max(1e12);
const text = (max: number) => z.string().trim().max(max);
const iso = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/));

export const accountSchema = z.object({
  startingCapital: z.number().positive().max(1e12),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, 'Gebruik een valutacode zoals EUR of USD.'),
  maxRiskPct: z.number().min(0.1).max(100),
});

const hypothesisSchema = z.object({
  statement: text(2000).default(''),
  assumptions: z.array(text(500).min(1)).max(20).default([]),
  invalidation: text(1000).default(''),
  outcome: z.enum(HYPOTHESIS_OUTCOMES).default('open'),
});

export const tradeSchema = z
  .object({
    kind: z.enum(TRADE_KINDS),
    instrument: text(60).min(1),
    direction: z.enum(TRADE_DIRECTIONS),
    strategy: text(120).optional(),
    entryPrice: price,
    quantity: z.number().positive().max(1e12),
    stopPrice: price.optional(),
    targetPrice: price.optional(),
    fees: z.number().min(0).max(1e9).optional(),
    openedAt: iso.optional(),
    exitPrice: price.optional(),
    closedAt: iso.optional(),
    hypothesis: hypothesisSchema.default({ statement: '', assumptions: [], invalidation: '', outcome: 'open' }),
    note: text(4000).optional(),
  })
  .strict();

export const tradePatchSchema = z
  .object({
    strategy: text(120).optional(),
    stopPrice: price.nullable().optional(),
    targetPrice: price.nullable().optional(),
    fees: z.number().min(0).max(1e9).nullable().optional(),
    hypothesis: z
      .object({ statement: text(2000), assumptions: z.array(text(500).min(1)).max(20), invalidation: text(1000), outcome: z.enum(HYPOTHESIS_OUTCOMES) })
      .partial()
      .optional(),
    review: z.object({ followedPlan: z.boolean().nullable(), lesson: text(2000) }).optional(),
    journal: text(4000).min(1).optional(),
  })
  .strict();

export const closeSchema = z.object({ exitPrice: price, closedAt: iso.optional(), fees: z.number().min(0).max(1e9).optional() }).strict();

export const analysisSchema = z
  .object({
    kind: z.enum(ANALYSIS_KINDS),
    subject: text(200).min(1),
    userData: text(8000).optional(),
    question: text(2000).optional(),
    /** For an evaluation: which trades. */
    tradeKind: z.enum(['paper', 'past', 'all']).default('all'),
  })
  .strict();

const modelAnswer = z.object({
  summary: z.string().max(4000).default(''),
  scenarios: z
    .array(z.object({ name: z.string().max(200), description: z.string().max(2000).default(''), conditions: z.array(z.string().max(500)).max(10).default([]), signals: z.array(z.string().max(500)).max(10).default([]) }))
    .max(6)
    .default([]),
  risks: z.array(z.string().max(800)).max(20).default([]),
  assumptions: z.array(z.string().max(800)).max(20).default([]),
  uncertainties: z.array(z.string().max(800)).max(20).default([]),
  missingData: z.array(z.string().max(800)).max(20).default([]),
  hypotheses: z.array(z.string().max(800)).max(10).default([]),
});

const RULES = [
  'Dit is analyse en educatie, geen financieel advies.',
  'Geef geen koop- of verkoopadvies, geen koersdoel als feit en geen kansen als zekerheid. Schrijf in mogelijkheden: "kan", "als … dan", nooit "zal zeker".',
  'Je hebt geen live marktdata. Gebruik alleen de gegevens die de gebruiker geeft; wat je uit algemene kennis haalt, noem je als aanname die verouderd kan zijn.',
  'Verzin geen cijfers, koersen, nieuws of bronnen. Wat je niet weet, zet je onder missingData of uncertainties.',
  'Noem altijd risico’s, aannames, onzekerheden en ontbrekende gegevens, ook als ze voor de hand liggen.',
].join(' ');

const FORMAT = `Antwoord met alleen JSON in deze vorm:
{"summary": "korte samenvatting", "scenarios": [{"name": "", "description": "", "conditions": [""], "signals": [""]}], "risks": [""], "assumptions": [""], "uncertainties": [""], "missingData": [""], "hypotheses": ["toetsbare hypothese met wanneer ze fout is"]}`;

const TASK: Record<AnalysisKind, string> = {
  market: 'Maak een marktanalyse: context, wat de gegeven gegevens laten zien, en minstens een positief, een negatief en een neutraal scenario.',
  strategy: 'Beschrijf en beoordeel de strategie: regels, wanneer ze werkt, wanneer niet, en hoe je haar met paper trading toetst. Scenario’s zijn hier marktomstandigheden.',
  scenario: 'Werk scenario’s uit: per scenario wat er moet gebeuren, welke signalen dat laten zien en wat het betekent voor risico.',
  evaluation: 'Evalueer de eerdere trades: patronen, of het plan gevolgd werd, wat de hypotheses leerden, en wat je in paper trading kunt oefenen. Baseer je alleen op de cijfers hieronder.',
};

function extractJson(raw: string): unknown {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/**
 * Trading Lab: analysis, education, paper trading and a journal. Stored locally; nothing here talks to a
 * broker, an exchange or a market-data service, and no method places an order or moves money.
 */
export class TradingService {
  constructor(private readonly deps: { store: BrainStore; model: ModelProvider; now: () => Date; demo: boolean; guard?: () => TradingGuard }) {}

  private nowIso() {
    return this.deps.now().toISOString();
  }

  account(): PaperAccount & { isDefault: boolean } {
    const saved = this.deps.store.getDocument<PaperAccount & { id: string }>(TRADING_COLLECTIONS.account, 'account');
    if (!saved) return { ...DEFAULT_ACCOUNT, updatedAt: this.nowIso(), isDefault: true };
    const { id: _id, ...rest } = saved;
    return { ...rest, isDefault: false };
  }

  setAccount(input: unknown): PaperAccount {
    const a = accountSchema.parse(input);
    const saved = this.deps.store.putDocument(TRADING_COLLECTIONS.account, { id: 'account', ...a, updatedAt: this.nowIso() });
    const { id: _id, ...rest } = saved;
    return rest;
  }

  trades(): Trade[] {
    return this.deps.store.listDocuments<Trade>(TRADING_COLLECTIONS.trades, 2000).sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  }

  private trade(id: string): Trade {
    const t = this.deps.store.getDocument<Trade>(TRADING_COLLECTIONS.trades, id);
    if (!t) throw new TradingError('Deze trade bestaat niet.', 404);
    return t;
  }

  withMetrics(t: Trade) {
    return { ...t, metrics: tradeMetrics(t, t.kind === 'paper' ? this.account() : undefined) };
  }

  createTrade(input: unknown): Trade {
    const v = tradeSchema.parse(input);
    const now = this.nowIso();
    const closed = v.exitPrice !== undefined;
    if (v.kind === 'paper' && closed) throw new TradingError('Een paper trade open je eerst; sluit hem daarna met de slotkoers.');
    if (v.closedAt && !closed) throw new TradingError('Een slotdatum zonder slotkoers kan niet.');
    // Paper trades are order intents: the kill switch and the risk policy decide. Past trades are only a log.
    if (v.kind === 'paper') {
      this.deps.guard?.().assertActive('een nieuwe paper trade openen');
      this.deps.guard?.().enforce(v);
    }
    const t: Trade = {
      id: newId('trd'),
      kind: v.kind,
      instrument: v.instrument.toUpperCase(),
      direction: v.direction,
      strategy: v.strategy || undefined,
      entryPrice: v.entryPrice,
      quantity: v.quantity,
      stopPrice: v.stopPrice,
      targetPrice: v.targetPrice,
      fees: v.fees,
      openedAt: v.openedAt ?? now,
      status: closed ? 'closed' : 'open',
      exitPrice: v.exitPrice,
      closedAt: closed ? (v.closedAt ?? now) : undefined,
      hypothesis: v.hypothesis,
      journal: v.note ? [{ at: now, text: v.note }] : [],
      origin: this.deps.demo ? 'demo' : 'user',
      createdAt: now,
      updatedAt: now,
    };
    return this.deps.store.putDocument(TRADING_COLLECTIONS.trades, t);
  }

  updateTrade(id: string, input: unknown): Trade {
    const t = this.trade(id);
    const p = tradePatchSchema.parse(input);
    const now = this.nowIso();
    const next: Trade = { ...t, updatedAt: now };
    if (p.strategy !== undefined) next.strategy = p.strategy || undefined;
    if (p.stopPrice !== undefined) next.stopPrice = p.stopPrice ?? undefined;
    if (p.targetPrice !== undefined) next.targetPrice = p.targetPrice ?? undefined;
    if (p.fees !== undefined) next.fees = p.fees ?? undefined;
    if (p.hypothesis) next.hypothesis = { ...t.hypothesis, ...p.hypothesis };
    if (p.review) next.review = p.review;
    if (p.journal) next.journal = [...t.journal, { at: now, text: p.journal }];
    return this.deps.store.putDocument(TRADING_COLLECTIONS.trades, next);
  }

  /** Closes a paper trade at a price you type. There is no market: nothing is sold. */
  closeTrade(id: string, input: unknown): Trade {
    const t = this.trade(id);
    if (t.status === 'closed') throw new TradingError('Deze trade is al gesloten.', 409);
    const c = closeSchema.parse(input);
    if (t.kind === 'paper') this.deps.guard?.().assertActive('een paper trade sluiten');
    const now = this.nowIso();
    if (t.kind === 'paper') this.deps.guard?.().log('order_intent', `Paper trade gesloten: ${t.instrument} @ ${c.exitPrice} (nepgeld).`, ['jij (slotkoers)']);
    return this.deps.store.putDocument(TRADING_COLLECTIONS.trades, { ...t, status: 'closed', exitPrice: c.exitPrice, closedAt: c.closedAt ?? now, fees: c.fees ?? t.fees, updatedAt: now });
  }

  deleteTrade(id: string): void {
    this.trade(id);
    this.deps.store.deleteDocument(TRADING_COLLECTIONS.trades, id);
  }

  evaluation(kind: TradeKind | 'all') {
    return evaluateTrades(this.trades(), kind, this.account());
  }

  analyses(): TradingAnalysis[] {
    return this.deps.store.listDocuments<TradingAnalysis>(TRADING_COLLECTIONS.analyses, 500).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  deleteAnalysis(id: string): void {
    if (!this.deps.store.deleteDocument(TRADING_COLLECTIONS.analyses, id)) throw new TradingError('Deze analyse bestaat niet.', 404);
  }

  /** What the model would get, so the screen can show it before anything is sent. */
  private evaluationData(kind: TradeKind | 'all'): string {
    const ev = this.evaluation(kind);
    const trades = this.trades().filter((t) => t.status === 'closed' && (kind === 'all' || t.kind === kind)).slice(0, 60);
    const rows = trades.map((t) => {
      const m = tradeMetrics(t);
      return `- ${t.kind} ${t.instrument} ${t.direction} | strategie: ${t.strategy ?? '-'} | resultaat: ${m.pnl?.toFixed(2) ?? '?'} | R: ${m.rMultiple?.toFixed(2) ?? '?'} | hypothese: ${t.hypothesis.statement || '-'} → ${t.hypothesis.outcome} | plan gevolgd: ${t.review?.followedPlan ?? '?'} | les: ${t.review?.lesson || '-'}`;
    });
    return [
      `Gesloten: ${ev.closed}, winst: ${ev.wins}, verlies: ${ev.losses}, winstpercentage: ${ev.winRate !== undefined ? (ev.winRate * 100).toFixed(0) + '%' : '?'}, gemiddelde R: ${ev.avgR?.toFixed(2) ?? '?'}, max. terugval: ${ev.maxDrawdown.toFixed(2)}`,
      ...ev.missing.map((m) => `Ontbreekt: ${m}`),
      ...rows,
    ].join('\n');
  }

  async analyze(input: unknown): Promise<TradingAnalysis> {
    const v = analysisSchema.parse(input);
    this.deps.guard?.().assertActive('een analyse maken');
    const data = v.kind === 'evaluation' ? this.evaluationData(v.tradeKind) : v.userData;
    if (v.kind === 'evaluation' && !this.trades().some((t) => t.status === 'closed' && (v.tradeKind === 'all' || t.kind === v.tradeKind))) {
      throw new TradingError('Er zijn nog geen gesloten trades om te evalueren.');
    }
    const prompt = [
      `Tradinganalyse (${ANALYSIS_KIND_LABELS[v.kind]})`,
      `Onderwerp: ${v.subject}`,
      v.question ? `Vraag: ${v.question}` : '',
      data ? `Gegevens van de gebruiker (de enige cijfers die je hebt):\n${data}` : 'De gebruiker gaf geen gegevens. Je hebt dus geen koersen, volumes of nieuws.',
    ]
      .filter(Boolean)
      .join('\n\n');
    const generated = await this.deps.model.generate({ tier: 'deep', system: `Je bent een nuchtere marktanalist en docent. ${TASK[v.kind]} ${RULES}\n${FORMAT}`, prompt, maxTokens: 2500 });
    const parsed = modelAnswer.safeParse(extractJson(generated.text));
    const a = parsed.success ? parsed.data : undefined;

    // Always show the four lists, and say so when the model left one empty.
    const always = (list: string[] | undefined, empty: string) => (list && list.length ? list : [empty]);
    const missingData = [...(a?.missingData ?? [])];
    if (!data) missingData.unshift('Je gaf geen gegevens: geen koers, volume, nieuws of tijdsperiode. De analyse rust op algemene kennis van het model, die verouderd kan zijn.');
    missingData.push('Trading Lab heeft geen live marktdata; controleer actuele koersen zelf.');
    const body = a ? JSON.stringify(a) : generated.text;
    const analysis: TradingAnalysis = {
      id: newId('tra'),
      kind: v.kind,
      subject: v.subject,
      question: v.question,
      userData: data,
      summary: a?.summary || (a ? '' : generated.text.trim()),
      scenarios: a?.scenarios ?? [],
      risks: always(a?.risks, 'Het model noemde geen risico’s. Dat betekent niet dat ze er niet zijn: elke positie kan verlies opleveren.'),
      assumptions: always(a?.assumptions, 'Het model noemde geen aannames. Ga ervan uit dat de analyse rust op de gegevens hierboven en op algemene kennis.'),
      uncertainties: always(a?.uncertainties, 'Het model noemde geen onzekerheden. Markten zijn onvoorspelbaar; geen enkel scenario is zeker.'),
      missingData,
      hypotheses: a?.hypotheses ?? [],
      certaintyWarnings: certaintyPhrases(body),
      unstructured: !a || undefined,
      origin: generated.demo ? 'demo' : 'model',
      model: generated.model,
      createdAt: this.nowIso(),
    };
    const saved = this.deps.store.putDocument(TRADING_COLLECTIONS.analyses, analysis);
    this.deps.guard?.().log('analysis', `${ANALYSIS_KIND_LABELS[v.kind]}: ${v.subject}${saved.certaintyWarnings.length ? ` (${saved.certaintyWarnings.length} zekerheidswaarschuwing${saved.certaintyWarnings.length === 1 ? '' : 'en'})` : ''}.`, [data ? 'jouw gegevens' : 'geen gegevens', generated.demo ? 'DEMO DATA (mock-model)' : `taalmodel ${generated.model}`], { analysisId: saved.id });
    return saved;
  }
}
