import type { CaptionPlatform, ChannelStats, PromptRecord, RepurposeFragment, RepurposeRun, ResearchReport, ShortPackage, ShortVariant, SubtitleCue, TopicIdea, VideoProject } from '@sbos/types';
import type { ModelProvider } from '@sbos/providers';
import { SHORTS_SYSTEM, clock, cuesFromScript, cuesFromTranscript, newId, parseClock, parseShorts, shortsPrompt } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { YouTubeError, type SourceInput } from './youtube';
import { TOPICS, jsonArray } from './youtubePlan';

export const PACKAGES = 'youtube_packages';
export const REPURPOSE = 'youtube_repurpose';

interface Deps {
  store: BrainStore;
  model: ModelProvider;
  stats: () => Promise<{ connected: false; detail: string } | { connected: true; stats: ChannelStats }>;
  research: (id: string) => ResearchReport;
  brand: () => { text: string } | undefined;
  /** Text (and times) of a long video: pasted, a file, or a Video Studio project. */
  source: (input: SourceInput) => { title: string; text: string; cues?: SubtitleCue[] };
  video: {
    createProject(input: { assetId: string; title?: string }): VideoProject;
    updateProject(id: string, patch: Partial<Pick<VideoProject, 'title' | 'edits' | 'hooks' | 'caption' | 'description'>>): VideoProject;
    assetDuration(id: string): number | undefined;
  };
  now: () => Date;
}

export const FACTORY_SYSTEM = [
  'Je bent een YouTube Shorts-producent en schrijft in het Nederlands.',
  'Maak precies 3 duidelijk verschillende varianten van één idee. Elke variant heeft een eigen invalshoek en voegt iets eigens toe: eigen commentaar, een test, een voorbeeld, een mening of een demonstratie. Geen herhaling, geen opvulling, geen kopie van bestaande video’s.',
  'Verzin geen cijfers, onderzoeken of citaten. Gebruik alleen bronnen die je krijgt; noem anders geen bron.',
  'Een Short duurt maximaal 60 seconden en is verticaal (9:16). De hook staat in de eerste 2 seconden.',
  'Geef ALLEEN een JSON-array van 3 objecten terug, zonder uitleg ervoor of erna. Elk object:',
  '{"label": string (naam van de invalshoek, max 5 woorden), "addedValue": string (wat deze variant zelf toevoegt), "hook": string, "script": string (wat er gezegd en getoond wordt), "voiceover": string (alleen de gesproken tekst), "shotlist": [{"time": "0-3 s", "shot": string}], "captions": string[] (tekst in beeld, kort), "title": string (max 70 tekens), "description": string (2-4 zinnen), "hashtags": string[] (3-6, met #), "thumbnail": {"text": string (max 4 woorden), "composition": string, "colors": string}}',
].join('\n');

const CAPTIONS_SYSTEM = [
  'Je schrijft captions voor één kort verticaal fragment, in het Nederlands, per platform in de eigen stijl van dat platform.',
  'Gebruik alleen wat in het fragment staat. Verzin geen feiten.',
  'Geef ALLEEN een JSON-object terug: {"youtube": string (titel + 1-2 zinnen + 3 hashtags), "tiktok": string (kort, informeel, 3-5 hashtags), "instagram": string (2-3 zinnen, vraag aan de kijker, 5 hashtags)}',
].join('\n');

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const words = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2));

/** Share of words two texts have in common (0–1). */
export function overlap(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

/** Checks one model variant; undefined when it is not usable. */
export function variantOf(raw: unknown): ShortVariant | undefined {
  const o = (raw ?? {}) as Record<string, unknown>;
  const script = str(o.script, 4000);
  const title = str(o.title, 100);
  const hook = str(o.hook, 300);
  if (!script || !title || !hook) return undefined;
  const t = (o.thumbnail ?? {}) as Record<string, unknown>;
  const shots = Array.isArray(o.shotlist) ? o.shotlist : [];
  return {
    label: str(o.label, 60) || title.slice(0, 40),
    addedValue: str(o.addedValue, 400),
    hook,
    script,
    voiceover: str(o.voiceover, 4000) || script,
    shotlist: shots
      .map((x) => ({ time: str((x as Record<string, unknown>)?.time, 20), shot: str((x as Record<string, unknown>)?.shot, 300) }))
      .filter((x) => x.shot)
      .slice(0, 12),
    captions: (Array.isArray(o.captions) ? o.captions : []).map((c) => str(c, 120)).filter(Boolean).slice(0, 10),
    title,
    description: str(o.description, 1500),
    hashtags: [...new Set((Array.isArray(o.hashtags) ? o.hashtags : []).map((h) => str(h, 40).replace(/^#?/, '#')).filter((h) => h.length > 1))].slice(0, 8),
    thumbnail: { text: str(t.text, 60), composition: str(t.composition, 300), colors: str(t.colors, 200) },
  };
}

/**
 * Keeps only variants that differ from each other and say what they add.
 * This is the guard against mass-produced, identical content.
 */
export function distinctVariants(list: ShortVariant[]): { kept: ShortVariant[]; dropped: { label: string; reason: string }[] } {
  const kept: ShortVariant[] = [];
  const dropped: { label: string; reason: string }[] = [];
  for (const v of list) {
    if (v.addedValue.length < 15) {
      dropped.push({ label: v.label, reason: 'Zegt niet wat deze variant zelf toevoegt.' });
      continue;
    }
    const twin = kept.find((k) => overlap(k.script, v.script) >= 0.6 || k.hook.toLowerCase() === v.hook.toLowerCase() || k.title.toLowerCase() === v.title.toLowerCase());
    if (twin) {
      dropped.push({ label: v.label, reason: `Bijna hetzelfde als "${twin.label}".` });
      continue;
    }
    kept.push(v);
  }
  return { kept, dropped };
}

/**
 * Shorts Factory and repurposing. Everything is a concept on this computer; exporting creates a
 * project in Video Studio. Nothing is rendered, uploaded or published from here.
 */
export class YouTubeFactoryService {
  constructor(private readonly deps: Deps) {}

  private record(purpose: string, system: string, prompt: string, model: string): PromptRecord {
    return { purpose, system, prompt, model, at: this.deps.now().toISOString() };
  }

  // ---- Shorts Factory ----

  async makePackage(input: { idea?: string; topicId?: string; researchId?: string }): Promise<ShortPackage> {
    const topic = input.topicId ? this.deps.store.getDocument<TopicIdea>(TOPICS, input.topicId) : undefined;
    if (input.topicId && !topic) throw new YouTubeError('Dit idee bestaat niet meer.', 404);
    const idea = (input.idea?.trim() || topic?.title || '').slice(0, 1000);
    if (idea.length < 3) throw new YouTubeError('Beschrijf het idee of kies een idee uit de Idea Engine.');
    // One idea per call, three variants: there is deliberately no bulk endpoint.
    const sources: ShortPackage['sources'] = [];
    const parts = [`Idee: ${idea}`];
    if (topic) {
      parts.push(`Invalshoek: ${topic.angle}`, topic.why ? `Waarom nu: ${topic.why}` : '');
      sources.push({ kind: 'topic', label: topic.title, id: topic.id });
    }
    const researchId = input.researchId ?? topic?.researchId;
    if (researchId) {
      const r = this.deps.research(researchId);
      parts.push(`\nOnderzoek "${r.question}":\n${r.answer.slice(0, 5000)}`, 'Bronnen:', ...r.sources.map((s, i) => `[${i + 1}] ${s.title} — ${s.url}`));
      sources.push({ kind: 'research', label: r.question, id: r.id });
    }
    const channel = await this.deps.stats().catch(() => undefined);
    if (channel?.connected) {
      const best = [...channel.stats.videos].sort((a, b) => b.views - a.views).slice(0, 5);
      parts.push('\nBest bekeken op het kanaal (maak hier geen kopie van):', ...best.map((v) => `- "${v.title}": ${v.views} weergaven`));
      sources.push({ kind: 'channel', label: `${channel.stats.title}: ${best.length} best bekeken video's` });
    }
    const brand = this.deps.brand();
    if (brand) sources.push({ kind: 'brand', label: 'Brand-bestanden (doelgroep en toon)' });
    const system = brand ? `${FACTORY_SYSTEM}\n\nMerk (volg doelgroep en tone of voice):\n${brand.text.slice(0, 3000)}` : FACTORY_SYSTEM;
    const prompt = parts.filter(Boolean).join('\n');
    let g: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      g = await this.deps.model.generate({ tier: 'standard', system, prompt, maxTokens: 5000 });
    } catch (err) {
      throw new YouTubeError(`Het taalmodel kon geen Shorts maken: ${(err as Error).message}`, 424);
    }
    const parsed = jsonArray(g.text).slice(0, 3).map(variantOf);
    const usable = parsed.filter((v): v is ShortVariant => !!v);
    const { kept, dropped } = distinctVariants(usable);
    for (let i = usable.length; i < parsed.length; i++) dropped.push({ label: `Variant ${i + 1}`, reason: 'Onvolledig antwoord van het model.' });
    if (!kept.length) throw new YouTubeError('Het taalmodel gaf geen bruikbare, verschillende varianten terug. Probeer het opnieuw of maak het idee concreter.', 422);
    const now = this.deps.now().toISOString();
    return this.deps.store.putDocument<ShortPackage>(PACKAGES, {
      id: newId('ypk'),
      idea,
      topicId: topic?.id,
      variants: kept,
      dropped,
      sources,
      prompts: [this.record('Shorts Factory: 3 varianten', system, prompt, g.model)],
      origin: g.demo ? 'demo' : 'model',
      model: g.model,
      createdAt: now,
      updatedAt: now,
    });
  }

  packages(): ShortPackage[] {
    return this.deps.store.listDocuments<ShortPackage>(PACKAGES, 500).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getPackage(id: string): ShortPackage {
    const p = this.deps.store.getDocument<ShortPackage>(PACKAGES, id);
    if (!p) throw new YouTubeError('Dit Shorts-pakket bestaat niet (meer).', 404);
    return p;
  }

  deletePackage(id: string) {
    return { deleted: this.deps.store.deleteDocument(PACKAGES, id) };
  }

  /** Your own edits to a variant. */
  updateVariant(id: string, index: number, patch: Partial<Omit<ShortVariant, 'exports'>>): ShortPackage {
    const p = this.getPackage(id);
    const v = p.variants[index];
    if (!v) throw new YouTubeError('Deze variant bestaat niet.', 404);
    const variants = p.variants.map((x, i) => (i === index ? { ...x, ...patch, exports: x.exports } : x));
    return this.deps.store.putDocument<ShortPackage>(PACKAGES, { ...p, variants, updatedAt: this.deps.now().toISOString() });
  }

  /**
   * A 9:16 project in Video Studio for your recording, with the hook, captions, description and
   * subtitles prepared (timing estimated from the voice-over). You render it there, after approval.
   */
  exportVariant(id: string, index: number, assetId: string): { project: VideoProject; package: ShortPackage } {
    const p = this.getPackage(id);
    const v = p.variants[index];
    if (!v) throw new YouTubeError('Deze variant bestaat niet.', 404);
    const created = this.deps.video.createProject({ assetId, title: v.title });
    const duration = this.deps.video.assetDuration(assetId);
    const cues = cuesFromScript(v.voiceover).filter((c) => duration === undefined || c.end <= duration);
    const project = this.deps.video.updateProject(created.id, {
      edits: { aspect: '9:16', ...(cues.length ? { subtitles: { cues, burnIn: false } } : {}) },
      hooks: [v.hook, ...v.captions].join('\n'),
      caption: [v.captions.join(' · '), v.hashtags.join(' ')].filter(Boolean).join('\n\n'),
      description: [v.description, v.hashtags.join(' ')].filter(Boolean).join('\n\n'),
    });
    const now = this.deps.now().toISOString();
    const variants = p.variants.map((x, i) => (i === index ? { ...x, exports: [...(x.exports ?? []), { projectId: project.id, at: now }] } : x));
    const saved = this.deps.store.putDocument<ShortPackage>(PACKAGES, { ...p, variants, updatedAt: now });
    return { project, package: saved };
  }

  // ---- Repurposing ----

  async repurpose(input: SourceInput & { assetId?: string; count: number }): Promise<RepurposeRun> {
    const src = this.deps.source(input);
    const cues = src.cues ?? cuesFromTranscript(src.text);
    const prompt = shortsPrompt(src.title, src.text, Math.min(Math.max(input.count, 2), 8));
    const brand = this.deps.brand();
    const system = brand ? `${SHORTS_SYSTEM}\n\nMerk (volg tone of voice en doelgroep):\n${brand.text.slice(0, 3000)}` : SHORTS_SYSTEM;
    let g: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      g = await this.deps.model.generate({ tier: 'standard', system, prompt, maxTokens: 4000 });
    } catch (err) {
      throw new YouTubeError(`Het taalmodel kon geen fragmenten voorstellen: ${(err as Error).message}`, 424);
    }
    // Times are only kept when they are in the transcript (parseShorts checks them).
    const { concepts } = parseShorts(g.text, src.cues ? cues.map((c) => `[${clock(c.start)}] ${c.text}`).join('\n') : src.text);
    if (!concepts.length) throw new YouTubeError('Het taalmodel gaf geen bruikbare fragmenten terug. Probeer het opnieuw of met een kortere tekst.', 422);
    const now = this.deps.now().toISOString();
    const fragments: RepurposeFragment[] = concepts.map((c) => ({
      title: c.title,
      start: c.start ? parseClock(c.start) : undefined,
      end: c.end ? parseClock(c.end) : undefined,
      hook: c.hook,
      script: c.script,
      why: c.why,
    }));
    return this.deps.store.putDocument<RepurposeRun>(REPURPOSE, {
      id: newId('yrp'),
      title: src.title,
      assetId: input.assetId,
      cues,
      hasTimes: cues.length > 0,
      fragments,
      prompts: [this.record('Fragmenten uit een lange video', system, prompt, g.model)],
      origin: g.demo ? 'demo' : 'model',
      model: g.model,
      createdAt: now,
      updatedAt: now,
    });
  }

  runs(): RepurposeRun[] {
    return this.deps.store.listDocuments<RepurposeRun>(REPURPOSE, 200).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getRun(id: string): RepurposeRun {
    const r = this.deps.store.getDocument<RepurposeRun>(REPURPOSE, id);
    if (!r) throw new YouTubeError('Deze repurposing bestaat niet (meer).', 404);
    return r;
  }

  deleteRun(id: string) {
    return { deleted: this.deps.store.deleteDocument(REPURPOSE, id) };
  }

  private fragment(run: RepurposeRun, index: number): RepurposeFragment {
    const f = run.fragments[index];
    if (!f) throw new YouTubeError('Dit fragment bestaat niet.', 404);
    return f;
  }

  /** A 9:16 Video Studio project with only this fragment, and its subtitle lines prepared (not burned in). */
  fragmentProject(id: string, index: number, assetId?: string): { project: VideoProject; run: RepurposeRun } {
    const run = this.getRun(id);
    const f = this.fragment(run, index);
    const asset = assetId ?? run.assetId;
    if (!asset) throw new YouTubeError('Kies eerst de lange video in Video Studio (upload hem daar als dat nog niet is gebeurd).');
    if (f.start === undefined || f.end === undefined) throw new YouTubeError('Voor dit fragment zijn geen tijden bekend: het transcript had geen tijdcodes. Zet het fragment zelf in Video Studio.', 422);
    const created = this.deps.video.createProject({ assetId: asset, title: f.title });
    const cues = run.cues.filter((c) => c.start >= f.start! && c.start < f.end!).map((c) => ({ ...c, end: Math.min(c.end, f.end!) }));
    const project = this.deps.video.updateProject(created.id, {
      edits: { aspect: '9:16', clips: [{ start: f.start, end: f.end, label: f.title.slice(0, 100) }], ...(cues.length ? { subtitles: { cues, burnIn: false } } : {}) },
      hooks: f.hook,
      description: f.script.slice(0, 2000),
    });
    const fragments = run.fragments.map((x, i) => (i === index ? { ...x, projectId: project.id } : x));
    const saved = this.deps.store.putDocument<RepurposeRun>(REPURPOSE, { ...run, assetId: asset, fragments, updatedAt: this.deps.now().toISOString() });
    return { project, run: saved };
  }

  /** Captions for YouTube Shorts, TikTok and Instagram Reels, each in its own style. */
  async fragmentCaptions(id: string, index: number): Promise<RepurposeRun> {
    const run = this.getRun(id);
    const f = this.fragment(run, index);
    const prompt = `Fragment "${f.title}" uit de video "${run.title}"\nHook: ${f.hook}\nInhoud:\n${f.script}`;
    let g: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      g = await this.deps.model.generate({ tier: 'fast', system: CAPTIONS_SYSTEM, prompt, maxTokens: 1200 });
    } catch (err) {
      throw new YouTubeError(`Het taalmodel kon geen captions maken: ${(err as Error).message}`, 424);
    }
    const start = g.text.indexOf('{');
    const end = g.text.lastIndexOf('}');
    let o: Record<string, unknown> = {};
    try {
      o = start >= 0 && end > start ? (JSON.parse(g.text.slice(start, end + 1)) as Record<string, unknown>) : {};
    } catch {
      o = {};
    }
    const captions: Partial<Record<CaptionPlatform, string>> = {};
    for (const k of ['youtube', 'tiktok', 'instagram'] as const) {
      const v = str(o[k], 2200);
      if (v) captions[k] = g.demo ? `[DEMO DATA] ${v}` : v;
    }
    if (!Object.keys(captions).length) throw new YouTubeError('Het taalmodel gaf geen bruikbare captions terug. Probeer het opnieuw.', 422);
    const fragments = run.fragments.map((x, i) => (i === index ? { ...x, captions } : x));
    return this.deps.store.putDocument<RepurposeRun>(REPURPOSE, {
      ...run,
      fragments,
      prompts: [...run.prompts, this.record(`Captions per platform: ${f.title}`, CAPTIONS_SYSTEM, prompt, g.model)],
      updatedAt: this.deps.now().toISOString(),
    });
  }
}
