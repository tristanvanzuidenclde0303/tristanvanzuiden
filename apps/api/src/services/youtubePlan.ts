import type { ChannelStats, PlannedVideo, PlanStage, ResearchReport, ThumbnailConcept, TopicBasis, TopicIdea } from '@sbos/types';
import { PLAN_STAGES } from '@sbos/types';
import type { ModelProvider } from '@sbos/providers';
import { newId } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { YouTubeError } from './youtube';

export const TOPICS = 'youtube_topics';
export const PLAN = 'youtube_plan';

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
  '{"title": string, "angle": string (invalshoek, 1 zin), "why": string (waarom nu, met [n] als het uit het onderzoek komt), "format": "long" | "short", "basedOn": ["kanaal" | "research" | "model"], "sources": number[] (bronnummers uit het onderzoek, of [])}',
  '"basedOn" bevat "kanaal" alleen als het idee op de kanaalcijfers steunt, "research" alleen als het op een bron steunt, anders "model".',
].join('\n');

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

  async topics(input: { theme: string; researchId?: string; count?: number }): Promise<{ topics: TopicIdea[]; basedOn: { channel: boolean; research?: string; channelDetail?: string } }> {
    const theme = input.theme.trim();
    if (theme.length < 2) throw new YouTubeError('Geef een thema of niche op, bijvoorbeeld "beleggen voor beginners".');
    const count = Math.min(Math.max(input.count ?? 6, 1), 12);
    const channel = await this.deps.stats().catch(() => ({ connected: false as const, detail: 'Kanaalcijfers niet bereikbaar.' }));
    const research = input.researchId ? this.deps.research(input.researchId) : undefined;
    const parts: string[] = [`YouTube-onderwerpen over: ${theme}`, `Maak ${count} onderwerpen.`];
    if (channel.connected) {
      const s = channel.stats;
      parts.push(
        `\nKanaal "${s.title}" (${s.subscribers ?? 'verborgen'} abonnees). Recente video's:`,
        ...s.videos.slice(0, 15).map((v) => `- ${v.isShort ? 'Short' : 'Video'} "${v.title}": ${v.views} weergaven`),
      );
    } else parts.push('\nGeen kanaalcijfers beschikbaar: gebruik "kanaal" dus niet in basedOn.');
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
    return this.deps.store.listDocuments<TopicIdea>(TOPICS, 500).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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

  updatePlan(id: string, patch: { title?: string; date?: string; format?: 'long' | 'short'; stage?: PlanStage; notes?: string | null }): PlannedVideo {
    const p = this.item(id);
    if (patch.stage && !PLAN_STAGES.includes(patch.stage)) throw new YouTubeError('Onbekende fase.');
    return this.deps.store.putDocument(PLAN, {
      ...p,
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.date ? { date: patch.date } : {}),
      ...(patch.format ? { format: patch.format } : {}),
      ...(patch.stage ? { stage: patch.stage } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || undefined } : {}),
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
}
