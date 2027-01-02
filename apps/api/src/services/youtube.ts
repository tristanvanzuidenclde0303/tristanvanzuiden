import type { BrandContext, ChannelStats, ContentDraft, ContentSource, DataOrigin, SubtitleCue } from '@sbos/types';
import type { ModelProvider, YouTubeChannelApi, YouTubeProvider } from '@sbos/providers';
import { SHORTS_SYSTEM, cuesFromScript, cuesFromTranscript, newId, parseShorts, shortText, shortsPrompt, toSrt, transcriptFromCues } from '@sbos/agent-core';

export class YouTubeError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

interface Deps {
  model: ModelProvider;
  youtube: YouTubeProvider;
  /** Your own channel when signed in with Google; preferred over the public numbers. */
  channelApi?: () => YouTubeChannelApi | undefined;
  saveDraft: (d: ContentDraft) => Promise<ContentDraft>;
  /** A file from the library: its title and text. */
  fileText: (id: string) => { title: string; text: string };
  /** A video project: its title and subtitle cues, if any. */
  project: (id: string) => { title: string; cues: SubtitleCue[] } | undefined;
  brand: () => BrandContext | undefined;
  now: () => Date;
  demo: boolean;
}

export type SourceInput = { text?: string; fileId?: string; projectId?: string; title?: string };

/**
 * YouTube Studio's own work: Shorts cut from a long video, subtitles made locally, and channel numbers
 * read through the official API. Nothing here uploads or publishes; every result is a draft that needs approval.
 */
export class YouTubeService {
  constructor(private readonly deps: Deps) {}

  source(input: SourceInput): { title: string; text: string; cues?: SubtitleCue[]; ref?: ContentSource } {
    if (input.projectId) {
      const p = this.deps.project(input.projectId);
      if (!p) throw new YouTubeError('Dit videoproject bestaat niet meer.', 404);
      if (!p.cues.length) throw new YouTubeError('Dit videoproject heeft nog geen ondertitels of transcript. Plak de tekst van de video of kies een transcriptbestand.', 422);
      return { title: p.title, text: transcriptFromCues(p.cues), cues: p.cues, ref: { id: input.projectId, kind: 'video_project', title: p.title } };
    }
    if (input.fileId) {
      const f = this.deps.fileText(input.fileId);
      return { title: input.title || f.title, text: f.text, ref: { id: input.fileId, kind: 'source', title: f.title } };
    }
    const text = input.text?.trim();
    if (!text || text.length < 40) throw new YouTubeError('Plak de tekst of het transcript van de video (minstens een paar zinnen), of kies een bestand of videoproject.');
    return { title: input.title?.trim() || 'Lange video', text };
  }

  private origin(): DataOrigin {
    return this.deps.demo ? 'demo' : 'user';
  }

  /** Several Shorts concepts from one long video, each its own draft with the fragment it uses. */
  async shorts(input: SourceInput & { count: number }) {
    const src = this.source(input);
    const brand = this.deps.brand();
    const hasTimes = cuesFromTranscript(src.text).length > 0;
    let generated: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      generated = await this.deps.model.generate({
        tier: 'standard',
        system: brand ? `${SHORTS_SYSTEM}\n\nMerk (uit de Brand-bestanden; volg tone of voice en doelgroep):\n${brand.text.slice(0, 4000)}` : SHORTS_SYSTEM,
        prompt: shortsPrompt(src.title, src.text, input.count),
        maxTokens: 4000,
      });
    } catch (err) {
      throw new YouTubeError(`Het taalmodel kon geen Shorts maken: ${(err as Error).message}`, 424);
    }
    const { concepts, dropped, fixedTimes } = parseShorts(generated.text, src.text);
    if (!concepts.length) throw new YouTubeError('Het taalmodel gaf geen bruikbare Shorts terug. Probeer het opnieuw of met een kortere tekst.', 422);
    const now = this.deps.now().toISOString();
    const parentId = newId('cnt');
    const drafts: ContentDraft[] = [];
    for (const [i, c] of concepts.entries()) {
      const text = shortText(c, src.title);
      drafts.push(
        await this.deps.saveDraft({
          id: newId('cnt'),
          brief: {
            idea: `Short ${i + 1} uit "${src.title}": ${c.title}`,
            goal: 'Kijkers naar de lange video en het kanaal',
            audience: brand ? 'Zoals beschreven in de Brand-bestanden' : 'Kijkers van het kanaal',
            style: brand ? 'Tone of voice uit de Brand-bestanden' : 'Snel en direct',
            format: 'short_script',
            platform: 'youtube',
          },
          status: 'draft',
          versions: [
            {
              id: newId('ver'),
              text: generated.demo ? `[DEMO DATA — mock model]\n${text}` : text,
              rationale: `Short uit een lange video: één fragment${c.start ? ` (${c.start}–${c.end})` : ''}, max 60 seconden, hook in de eerste 2 seconden. Alleen inhoud uit de video.`,
              source: { origin: generated.demo ? 'demo' : 'model', detail: generated.model, capturedAt: now },
              createdAt: now,
              kind: 'generated',
            },
          ],
          derivedFrom: parentId,
          sources: src.ref ? [src.ref] : undefined,
          brand: brand?.sources,
          createdAt: now,
          updatedAt: now,
        }),
      );
    }
    return { drafts, dropped, fixedTimes, timestamps: hasTimes, source: src.title };
  }

  /** SRT subtitles made on this computer, without a model. From a script the timing is an estimate. */
  async subtitles(input: SourceInput) {
    const src = this.source(input);
    let cues = src.cues ?? cuesFromTranscript(src.text);
    const how = src.cues ? 'project' : cues.length ? 'transcript' : 'script';
    if (!cues.length) cues = cuesFromScript(src.text);
    if (!cues.length) throw new YouTubeError('Er is geen tekst om ondertitels van te maken.', 422);
    const now = this.deps.now().toISOString();
    const note = {
      project: 'Tijden uit de ondertitels van het videoproject.',
      transcript: 'Tijden uit de tijdcodes in het transcript; de eindtijd is het begin van de volgende regel (max 7 s).',
      script: 'Geschatte tijden (ongeveer 2,5 woorden per seconde): leg ze naast de video en pas ze aan voordat je ze gebruikt.',
    }[how];
    const draft = await this.deps.saveDraft({
      id: newId('cnt'),
      brief: { idea: `Ondertitels: ${src.title}`, goal: 'Toegankelijk en zonder geluid te volgen', audience: 'Kijkers', style: 'Letterlijk', format: 'subtitles', platform: 'youtube' },
      status: 'draft',
      versions: [{ id: newId('ver'), text: toSrt(cues), rationale: `Lokaal gemaakt, zonder taalmodel. ${note}`, source: { origin: this.origin(), detail: 'lokaal gemaakt', capturedAt: now }, createdAt: now, kind: 'manual' }],
      sources: src.ref ? [src.ref] : undefined,
      createdAt: now,
      updatedAt: now,
    });
    return { draft, cues: cues.length, estimated: how === 'script', how };
  }

  async stats(): Promise<{ connected: false; detail: string } | { connected: true; stats: ChannelStats }> {
    const api = this.deps.channelApi?.();
    if (api && !api.demo) {
      try {
        const [ch, videos] = await Promise.all([api.channel(), api.recentVideos(25)]);
        return { connected: true, stats: { channelId: ch.id, title: ch.title, subscribers: ch.subscribers, views: ch.views, videoCount: ch.videoCount, videos, origin: 'external', fetchedAt: this.deps.now().toISOString() } };
      } catch (err) {
        throw new YouTubeError(`De kanaalcijfers konden niet worden opgehaald: ${(err as Error).message}`, 424);
      }
    }
    const check = await this.deps.youtube.check();
    if (check.state !== 'connected' && check.state !== 'demo') return { connected: false, detail: check.detail };
    try {
      const stats = await this.deps.youtube.stats();
      if (!stats) return { connected: false, detail: check.detail };
      return { connected: true, stats };
    } catch (err) {
      throw new YouTubeError(`De kanaalcijfers konden niet worden opgehaald: ${(err as Error).message}`, 424);
    }
  }

  /** The model reads only the numbers and titles; the answer says what it is based on. */
  async analyze() {
    const res = await this.stats();
    if (!res.connected) throw new YouTubeError(`Geen kanaalcijfers: ${res.detail} Zonder officiële koppeling wordt er niets geanalyseerd of verzonnen.`, 409);
    const s = res.stats;
    const rows = s.videos.map((v) => `- ${v.isShort ? 'Short' : 'Video'} "${v.title}" (${v.publishedAt.slice(0, 10)}, ${v.duration ?? '?'}): ${v.views} weergaven, ${v.likes ?? '?'} likes, ${v.comments ?? '?'} reacties`);
    try {
      const g = await this.deps.model.generate({
        tier: 'deep',
        system:
          'Je analyseert YouTube-kanaalcijfers in het Nederlands, alleen op basis van de cijfers die je krijgt. Verzin geen cijfers of oorzaken die je niet kunt zien; zeg wat je niet kunt weten (bijvoorbeeld kijkduur of CTR, die zitten niet in deze cijfers). Geef: wat opvalt, wat goed werkt (lange video’s vs Shorts), drie concrete vervolgstappen.',
        prompt: `Kanaalanalyse voor "${s.title}"\nAbonnees: ${s.subscribers ?? 'verborgen'}\nTotaal weergaven: ${s.views}\nAantal video’s: ${s.videoCount}\n\nRecente video’s:\n${rows.join('\n')}`,
        maxTokens: 1500,
      });
      return { text: g.text, origin: g.demo ? ('demo' as const) : ('model' as const), model: g.model, basedOn: { videos: s.videos.length, statsOrigin: s.origin, fetchedAt: s.fetchedAt } };
    } catch (err) {
      throw new YouTubeError(`Het taalmodel kon de cijfers niet analyseren: ${(err as Error).message}`, 424);
    }
  }
}
