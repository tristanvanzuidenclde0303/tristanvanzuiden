import type { ChannelStats, Evaluation, Experiment, PlannedVideo, PlanStage, RecurringFormat, ResearchReport, ThumbnailConcept, TopicBasis, TopicIdea, UploadGoal, VideoStats } from '@sbos/types';
import { PLAN_STAGES } from '@sbos/types';
import type { ModelProvider } from '@sbos/providers';
import { newId } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { YouTubeError } from './youtube';

export const TOPICS = 'youtube_topics';
export const PLAN = 'youtube_plan';
export const FORMATS = 'youtube_formats';
export const EXPERIMENTS = 'youtube_experiments';
const GOAL_ID = 'youtube_goal';

interface Deps {
  store: BrainStore;
  model: ModelProvider;
  /** Channel numbers through the official API, or why there are none. */
  stats: () => Promise<{ connected: false; detail: string } | { connected: true; stats: ChannelStats }>;
  research: (id: string) => ResearchReport;
  brand: () => { text: string } | undefined;
  now: () => Date;
}

const TOPICS_SYSTEM = [
  'Je bedenkt YouTube-onderwerpen in het Nederlands.',
  'Gebruik alleen wat je krijgt: kanaalcijfers, onderzoek met genummerde bronnen en het thema. Verzin geen cijfers, trends of bronnen.',
  'Geef ALLEEN een JSON-array terug, zonder uitleg ervoor of erna. Elk element:',
  '{"title": string, "angle": string (eigen invalshoek, 1 zin), "why": string (waarom nu, met [n] als het uit het onderzoek komt), "format": "long" | "short", "basedOn": ["kanaal" | "research" | "model"], "sources": number[] (bronnummers uit het onderzoek, of []),',
  ' "scores": {"demand": 1-5 (vraag bij kijkers), "channelFit": 1-5 (past bij wat op het kanaal werkt), "competition": 1-5 (5 = weinig goede concurrentie), "originality": 1-5 (eigen invalshoek, geen kopie)},',
  ' "reasons": string[] (2-3 korte redenen waarom het kansrijk is, elk gebaseerd op wat je kreeg), "unknowns": string[] (wat je niet weet en de score onzeker maakt), "trend": string (de trend of vraag erachter, of leeg)}',
  '"basedOn" bevat "kanaal" alleen als het idee op de kanaalcijfers steunt, "research" alleen als het op een bron steunt, anders "model".',
  'Geef een lage score als je iets niet kunt onderbouwen. Elk idee moet een eigen invalshoek hebben: geen herhaling van een bestaande video.',
].join('\n');

/** 1–100 from the four parts; demand weighs most. */
export function potentialOf(s: { demand: number; channelFit: number; competition: number; originality: number }): number {
  return Math.round(((s.demand * 0.35 + s.channelFit * 0.25 + s.competition * 0.2 + s.originality * 0.2) / 5) * 100);
}

const score = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(5, Math.max(1, Math.round(v))) : 1);

const THUMB_SYSTEM = [
  'Je bent thumbnailontwerper voor YouTube. Antwoord in het Nederlands.',
  'Geef ALLEEN een JSON-array van 3 concepten terug. Elk element:',
  '{"text": string (max 4 woorden op de thumbnail), "composition": string, "colors": string, "emotion": string, "frameHint": string (welk soort beeld uit de video, of leeg)}',
  'Houd het eenvoudig: één gezicht of object, groot contrast, leesbaar op een telefoon.',
].join('\n');

/** Pulls the first JSON array out of model text. */
export function jsonArray(text: string): unknown[] {
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  try {
    const v = JSON.parse(text.slice(start, end + 1));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * YouTube planning: topic ideas from your channel numbers and web research, a content calendar you fill
 * yourself, and thumbnail concepts. Everything stays on this computer; nothing is uploaded or published.
 */
export class YouTubePlanService {
  constructor(private readonly deps: Deps) {}

  async topics(input: { theme: string; researchId?: string; count?: number; competitors?: string[] }): Promise<{ topics: TopicIdea[]; basedOn: { channel: boolean; research?: string; channelDetail?: string } }> {
    const theme = input.theme.trim();
    if (theme.length < 2) throw new YouTubeError('Geef een thema of niche op, bijvoorbeeld "beleggen voor beginners".');
    const count = Math.min(Math.max(input.count ?? 6, 1), 12);
    const channel = await this.deps.stats().catch(() => ({ connected: false as const, detail: 'Kanaalcijfers niet bereikbaar.' }));
    const research = input.researchId ? this.deps.research(input.researchId) : undefined;
    const parts: string[] = [`YouTube-onderwerpen over: ${theme}`, `Maak ${count} onderwerpen.`];
    if (channel.connected) {
      const s = channel.stats;
      parts.push(
        `\nKanaal "${s.title}" (${s.subscribers ?? 'verborgen'} abonnees). Recente video's, best bekeken eerst:`,
        ...[...s.videos]
          .sort((a, b) => b.views - a.views)
          .slice(0, 15)
          .map((v) => `- ${v.isShort ? 'Short' : 'Video'} "${v.title}": ${v.views} weergaven, ${v.likes ?? '?'} likes, ${v.comments ?? '?'} reacties`),
      );
    } else parts.push('\nGeen kanaalcijfers beschikbaar: gebruik "kanaal" dus niet in basedOn, en zet channelFit op 3 met een onbekende in "unknowns".');
    const competitors = (input.competitors ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 5);
    if (competitors.length) parts.push(`\nConcurrenten die ik volg: ${competitors.join(', ')}. Zoek een invalshoek die zij niet hebben; noem alleen wat in het onderzoek over hen staat.`);
    if (research) {
      parts.push(`\nOnderzoek "${research.question}":\n${research.answer.slice(0, 6000)}`, 'Bronnen:', ...research.sources.map((s, i) => `[${i + 1}] ${s.title} — ${s.url}`));
    } else parts.push('\nGeen onderzoek meegegeven: gebruik "research" dus niet in basedOn en noem geen bronnen.');
    const brand = this.deps.brand();
    let g: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      g = await this.deps.model.generate({ tier: 'standard', system: brand ? `${TOPICS_SYSTEM}\n\nMerk (doelgroep en toon):\n${brand.text.slice(0, 3000)}` : TOPICS_SYSTEM, prompt: parts.join('\n'), maxTokens: 3000 });
    } catch (err) {
      throw new YouTubeError(`Het taalmodel kon geen onderwerpen bedenken: ${(err as Error).message}`, 424);
    }
    const now = this.deps.now().toISOString();
    const maxSource = research?.sources.length ?? 0;
    const topics: TopicIdea[] = [];
    for (const raw of jsonArray(g.text).slice(0, count)) {
      const o = raw as Record<string, unknown>;
      const title = str(o.title, 200);
      if (!title) continue;
      // Keep only claims that can be true: no channel basis without numbers, no sources that do not exist.
      const sources = Array.isArray(o.sources) ? [...new Set(o.sources.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= maxSource))] : [];
      let basedOn = (Array.isArray(o.basedOn) ? o.basedOn : []).filter((b): b is TopicBasis => b === 'kanaal' || b === 'research' || b === 'model');
      basedOn = basedOn.filter((b) => (b === 'kanaal' ? channel.connected : b === 'research' ? sources.length > 0 : true));
      if (sources.length && !basedOn.includes('research')) basedOn.push('research');
      if (!basedOn.length) basedOn = ['model'];
      const sc = (o.scores ?? {}) as Record<string, unknown>;
      const scores = { demand: score(sc.demand), channelFit: score(sc.channelFit), competition: score(sc.competition), originality: score(sc.originality) };
      const list = (v: unknown, n: number) => (Array.isArray(v) ? v.map((x) => str(x, 300)).filter(Boolean).slice(0, n) : []);
      // What the app knows is missing comes first; the model only adds to it.
      const uncertain = [
        ...(channel.connected ? [] : ['Geen kanaalcijfers: of dit past bij je kanaal is een inschatting.']),
        ...(research ? [] : ['Geen webonderzoek: vraag, trend en concurrentie zijn niet gecontroleerd.']),
        ...list(o.unknowns, 3),
      ];
      topics.push(
        this.deps.store.putDocument(TOPICS, {
          id: newId('top'),
          title,
          angle: str(o.angle, 400),
          why: str(o.why, 600),
          format: o.format === 'short' ? 'short' : 'long',
          basedOn: [...new Set(basedOn)],
          sources,
          researchId: research?.id,
          potential: potentialOf(scores),
          scores,
          reasons: list(o.reasons, 3),
          uncertain,
          trend: str(o.trend, 300) || undefined,
          competitors: competitors.length ? competitors : undefined,
          origin: g.demo ? 'demo' : 'model',
          model: g.model,
          createdAt: now,
        } satisfies TopicIdea),
      );
    }
    if (!topics.length) throw new YouTubeError('Het taalmodel gaf geen bruikbare onderwerpen terug. Probeer het opnieuw.', 422);
    return { topics, basedOn: { channel: channel.connected, research: research?.question, channelDetail: channel.connected ? undefined : channel.detail } };
  }

  listTopics(): TopicIdea[] {
    // Most promising first; older topics without a score after that, newest first.
    return this.deps.store.listDocuments<TopicIdea>(TOPICS, 500).sort((a, b) => (b.potential ?? -1) - (a.potential ?? -1) || b.createdAt.localeCompare(a.createdAt));
  }

  deleteTopic(id: string) {
    return { deleted: this.deps.store.deleteDocument(TOPICS, id) };
  }

  plan(): PlannedVideo[] {
    return this.deps.store.listDocuments<PlannedVideo>(PLAN, 1000).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  }

  private item(id: string): PlannedVideo {
    const p = this.deps.store.getDocument<PlannedVideo>(PLAN, id);
    if (!p) throw new YouTubeError('Deze geplande video bestaat niet (meer).', 404);
    return p;
  }

  addToPlan(input: { title: string; date: string; format?: 'long' | 'short'; topicId?: string; notes?: string }): PlannedVideo {
    const now = this.deps.now().toISOString();
    return this.deps.store.putDocument(PLAN, {
      id: newId('pln'),
      title: input.title.trim(),
      date: input.date,
      format: input.format ?? 'long',
      stage: 'idee',
      notes: input.notes?.trim() || undefined,
      topicId: input.topicId,
      createdAt: now,
      updatedAt: now,
    } satisfies PlannedVideo);
  }

  updatePlan(
    id: string,
    patch: { title?: string; date?: string; format?: 'long' | 'short'; stage?: PlanStage; notes?: string | null; packageId?: string | null; releaseId?: string | null; videoId?: string | null },
  ): PlannedVideo {
    const p = this.item(id);
    if (patch.stage && !PLAN_STAGES.includes(patch.stage)) throw new YouTubeError('Onbekende fase.');
    return this.deps.store.putDocument(PLAN, {
      ...p,
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.date ? { date: patch.date } : {}),
      ...(patch.format ? { format: patch.format } : {}),
      ...(patch.stage ? { stage: patch.stage } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || undefined } : {}),
      ...(patch.packageId !== undefined ? { packageId: patch.packageId ?? undefined } : {}),
      ...(patch.releaseId !== undefined ? { releaseId: patch.releaseId ?? undefined } : {}),
      ...(patch.videoId !== undefined ? { videoId: patch.videoId ?? undefined, ...(patch.videoId !== p.videoId ? { evaluation: undefined } : {}) } : {}),
      updatedAt: this.deps.now().toISOString(),
    });
  }

  removeFromPlan(id: string) {
    return { deleted: this.deps.store.deleteDocument(PLAN, id) };
  }

  /** Three thumbnail concepts for a planned video. You make the image yourself (or in Video Studio). */
  async thumbnails(id: string): Promise<PlannedVideo> {
    const p = this.item(id);
    const topic = p.topicId ? this.deps.store.getDocument<TopicIdea>(TOPICS, p.topicId) : undefined;
    let g: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      g = await this.deps.model.generate({
        tier: 'standard',
        system: THUMB_SYSTEM,
        prompt: `Thumbnail-concepten voor: ${p.title}\nFormaat: ${p.format === 'short' ? 'Short (9:16)' : 'lange video (16:9)'}${topic ? `\nInvalshoek: ${topic.angle}` : ''}${p.notes ? `\nNotities: ${p.notes}` : ''}`,
        maxTokens: 1500,
      });
    } catch (err) {
      throw new YouTubeError(`Het taalmodel kon geen thumbnailconcepten maken: ${(err as Error).message}`, 424);
    }
    const concepts: ThumbnailConcept[] = jsonArray(g.text)
      .slice(0, 3)
      .map((raw) => {
        const o = raw as Record<string, unknown>;
        return { text: str(o.text, 60), composition: str(o.composition, 300), colors: str(o.colors, 200), emotion: str(o.emotion, 100), frameHint: str(o.frameHint, 200) || undefined };
      })
      .filter((c) => c.text);
    if (!concepts.length) throw new YouTubeError('Het taalmodel gaf geen bruikbare concepten terug. Probeer het opnieuw.', 422);
    const now = this.deps.now().toISOString();
    return this.deps.store.putDocument(PLAN, { ...p, thumbnails: { concepts, origin: g.demo ? ('demo' as const) : ('model' as const), model: g.model, createdAt: now }, updatedAt: now });
  }

  // ---- Recurring formats and upload frequency ----

  formats(): RecurringFormat[] {
    return this.deps.store.listDocuments<RecurringFormat>(FORMATS, 200).sort((a, b) => a.weekday - b.weekday || a.name.localeCompare(b.name));
  }

  addFormat(input: Omit<RecurringFormat, 'id' | 'createdAt' | 'active'> & { active?: boolean }): RecurringFormat {
    return this.deps.store.putDocument<RecurringFormat>(FORMATS, { ...input, name: input.name.trim(), description: input.description?.trim() || undefined, active: input.active ?? true, id: newId('yfm'), createdAt: this.deps.now().toISOString() });
  }

  updateFormat(id: string, patch: Partial<Omit<RecurringFormat, 'id' | 'createdAt'>>): RecurringFormat {
    const f = this.deps.store.getDocument<RecurringFormat>(FORMATS, id);
    if (!f) throw new YouTubeError('Dit format bestaat niet (meer).', 404);
    return this.deps.store.putDocument<RecurringFormat>(FORMATS, { ...f, ...patch });
  }

  deleteFormat(id: string) {
    return { deleted: this.deps.store.deleteDocument(FORMATS, id) };
  }

  /**
   * Puts the coming weeks of your active formats in the calendar as ideas. Only dates that are not
   * planned yet for that format are added; it is your calendar, nothing is published.
   */
  fillFromFormats(weeks: number): { added: PlannedVideo[] } {
    const n = Math.min(Math.max(Math.round(weeks), 1), 12);
    const today = this.deps.now();
    const plan = this.plan();
    const added: PlannedVideo[] = [];
    for (const f of this.formats().filter((x) => x.active)) {
      const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
      first.setUTCDate(first.getUTCDate() + ((f.weekday - first.getUTCDay() + 7) % 7 || 7));
      for (let w = 0; w < n; w += f.everyWeeks) {
        const d = new Date(first.getTime() + w * 7 * 86_400_000).toISOString().slice(0, 10);
        if (plan.some((p) => p.formatId === f.id && p.date === d) || added.some((p) => p.formatId === f.id && p.date === d)) continue;
        const item = this.addToPlan({ title: f.name, date: d, format: f.kind, notes: f.description });
        added.push(this.deps.store.putDocument<PlannedVideo>(PLAN, { ...item, formatId: f.id }));
      }
    }
    return { added };
  }

  goal(): UploadGoal | undefined {
    const g = this.deps.store.getDocument<UploadGoal & { id: string }>('settings', GOAL_ID);
    return g ? { longPerWeek: g.longPerWeek, shortsPerWeek: g.shortsPerWeek } : undefined;
  }

  setGoal(goal: UploadGoal): UploadGoal {
    this.deps.store.putDocument('settings', { id: GOAL_ID, ...goal });
    return goal;
  }

  /** Goal, what is planned for the next four weeks, and what you really uploaded in the last four (from YouTube). */
  async frequency(): Promise<{ goal?: UploadGoal; planned: { long: number; shorts: number }; actual?: { long: number; shorts: number; origin: 'external' | 'demo' }; actualDetail?: string; perWeek: { week: string; long: number; shorts: number }[] }> {
    const now = this.deps.now();
    const today = now.toISOString().slice(0, 10);
    const in4 = new Date(now.getTime() + 28 * 86_400_000).toISOString().slice(0, 10);
    const coming = this.plan().filter((p) => p.date >= today && p.date < in4);
    const weekOf = (date: string) => {
      const d = new Date(`${date}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      return d.toISOString().slice(0, 10);
    };
    const weeks = new Map<string, { long: number; shorts: number }>();
    for (const p of coming) {
      const w = weeks.get(weekOf(p.date)) ?? { long: 0, shorts: 0 };
      if (p.format === 'short') w.shorts++;
      else w.long++;
      weeks.set(weekOf(p.date), w);
    }
    const channel = await this.deps.stats().catch(() => ({ connected: false as const, detail: 'Kanaalcijfers niet bereikbaar.' }));
    let actual: { long: number; shorts: number; origin: 'external' | 'demo' } | undefined;
    if (channel.connected) {
      const since = now.getTime() - 28 * 86_400_000;
      const last = channel.stats.videos.filter((v) => Date.parse(v.publishedAt) >= since);
      actual = { long: last.filter((v) => !v.isShort).length, shorts: last.filter((v) => v.isShort).length, origin: channel.stats.origin };
    }
    return {
      goal: this.goal(),
      planned: { long: coming.filter((p) => p.format !== 'short').length, shorts: coming.filter((p) => p.format === 'short').length },
      actual,
      actualDetail: channel.connected ? undefined : channel.detail,
      perWeek: [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, v]) => ({ week, ...v })),
    };
  }

  // ---- Experiments ----

  experiments(): Experiment[] {
    return this.deps.store.listDocuments<Experiment>(EXPERIMENTS, 200).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addExperiment(input: Pick<Experiment, 'name' | 'hypothesis' | 'change' | 'metric'> & { planIds?: string[] }): Experiment {
    const now = this.deps.now().toISOString();
    return this.deps.store.putDocument<Experiment>(EXPERIMENTS, { ...input, planIds: input.planIds ?? [], status: 'idee', id: newId('yex'), createdAt: now, updatedAt: now });
  }

  updateExperiment(id: string, patch: Partial<Pick<Experiment, 'name' | 'hypothesis' | 'change' | 'metric' | 'planIds' | 'status' | 'conclusion'>>): Experiment {
    const e = this.deps.store.getDocument<Experiment>(EXPERIMENTS, id);
    if (!e) throw new YouTubeError('Dit experiment bestaat niet (meer).', 404);
    return this.deps.store.putDocument<Experiment>(EXPERIMENTS, { ...e, ...patch, updatedAt: this.deps.now().toISOString() });
  }

  deleteExperiment(id: string) {
    return { deleted: this.deps.store.deleteDocument(EXPERIMENTS, id) };
  }

  // ---- Evaluation after publishing ----

  /**
   * Compares a published video with your other recent uploads of the same kind, using YouTube's own
   * numbers. Without a connection there is no evaluation: nothing is estimated.
   */
  async evaluate(planId: string, input: { videoId?: string; notes?: string }): Promise<PlannedVideo> {
    const p = this.item(planId);
    const videoId = input.videoId ?? p.videoId;
    if (!videoId) throw new YouTubeError('Kies eerst welke video op YouTube bij dit item hoort.');
    const channel = await this.deps.stats();
    if (!channel.connected) throw new YouTubeError(`YouTube is niet verbonden: ${channel.detail} Zonder echte cijfers wordt er niets geëvalueerd.`, 409);
    const v = channel.stats.videos.find((x) => x.id === videoId);
    if (!v) throw new YouTubeError('Deze video staat niet tussen je recente uploads. Kies een video uit de lijst.', 404);
    const evaluation = evaluationOf(v, channel.stats.videos, channel.stats.origin, this.deps.now(), input.notes?.trim() || p.evaluation?.notes);
    return this.deps.store.putDocument<PlannedVideo>(PLAN, { ...p, videoId, evaluation, updatedAt: this.deps.now().toISOString() });
  }
}

/** Verdict from real numbers only: this video against the median of your other uploads of the same kind. */
export function evaluationOf(v: VideoStats, all: VideoStats[], origin: 'external' | 'demo', now: Date, notes?: string): Evaluation {
  const same = all.filter((x) => x.id !== v.id && !!x.isShort === !!v.isShort).map((x) => x.views).sort((a, b) => a - b);
  const med = same.length ? (same.length % 2 ? same[(same.length - 1) / 2] : (same[same.length / 2 - 1] + same[same.length / 2]) / 2) : undefined;
  const age = Math.max(0, Math.floor((now.getTime() - Date.parse(v.publishedAt)) / 86_400_000));
  const kind = v.isShort ? 'Shorts' : 'lange video’s';
  let verdict: string;
  if (med === undefined) verdict = `Nog geen andere ${kind} om mee te vergelijken. ${v.views.toLocaleString('nl-NL')} weergaven na ${age} dagen.`;
  else {
    const ratio = med ? v.views / med : 0;
    const word = ratio >= 1.5 ? 'duidelijk beter dan' : ratio >= 0.8 ? 'ongeveer gelijk aan' : 'minder dan';
    verdict = `${v.views.toLocaleString('nl-NL')} weergaven na ${age} dagen: ${word} je gemiddelde ${kind} (mediaan ${Math.round(med).toLocaleString('nl-NL')}).${age < 7 ? ' Let op: de video is nog geen week oud.' : ''}`;
  }
  return { videoId: v.id, title: v.title, views: v.views, likes: v.likes, comments: v.comments, channelMedian: med, verdict, notes, origin, at: now.toISOString() };
}
