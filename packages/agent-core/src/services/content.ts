import {
  CHANNEL_LABELS,
  channelOf,
  type BrandContext,
  type Platform,
  CONTENT_FORMAT_LABELS,
  type ContentBrief,
  type ContentDraft,
  type ContentFormat,
  type ContentSource,
  type ContentVersion,
  type ContentVersionKind,
  type DataOrigin,
} from '@sbos/types';
import type { ModelProvider } from '@sbos/providers';
import { newId } from '../ids';
import { parseStructure } from './contentStructure';

/** Channel conventions. Used in the prompt and recorded as the rationale. */
export const FORMAT_GUIDELINES: Record<ContentFormat, string> = {
  instagram_post: 'Sterke eerste regel, korte alinea’s, eindig met een vraag of call-to-action, 3–8 relevante hashtags.',
  linkedin_post: 'Hook in de eerste twee regels, persoonlijk inzicht, witregels, één duidelijke les, geen hashtag-spam.',
  x_post: 'Maximaal 280 tekens per post, één punt per post, optioneel een korte thread van max 5 posts.',
  script: 'Hook (0–3s), probleem, waarde, call-to-action; gesproken taal, met regie-aanwijzingen tussen [haken].',
  newsletter: 'Onderwerpregel + preheader, persoonlijke opening, 2–3 secties met tussenkoppen, één hoofd-CTA.',
  caption: 'Kort, past bij beeld, één emotie of inzicht, CTA aan het eind.',
  hooks: 'Tien varianten van één openingszin: nieuwsgierigheid, contrast, cijfer, vraag, stelling.',
  carousel: 'Slide 1 hook, slides 2–8 één idee per slide, laatste slide samenvatting + CTA.',
  content_calendar: 'Planning per dag en kanaal met onderwerp, format, doel voor de komende 2 weken.',
  campaign: 'Doel, kernboodschap, fasen (teaser, launch, follow-up), kanalen, meetpunten.',
  short_script: 'Verticale video van 30–60 seconden voor TikTok, YouTube Shorts of Reels: hook in de eerste 2 seconden, één boodschap, snelle beeldwissels, tekst op beeld, eindig met een vraag of CTA.',
  social_post: 'Eén post die past bij het platform: hook in de eerste regel, één boodschap, een duidelijke call-to-action.',
  ad: 'Advertentie: primaire tekst, kop (max 40 tekens), beschrijving, call-to-action-knop en een beeldidee. Geen beloftes die je niet kunt waarmaken; houd je aan de advertentieregels van het platform.',
  hashtags: 'Een mix van 15–25 hashtags: breed bereik, niche en merkgebonden, gegroepeerd, zonder verboden of misleidende tags.',
  content_strategy: 'Doelgroep en hun vragen, 3–5 contentpijlers, formats en frequentie per kanaal, tone of voice, KPI’s en een eerste maand als voorbeeld.',
  video_ideas: 'Tien ideeën voor lange YouTube-video’s: per idee een werktitel, de vraag die de kijker heeft, waarom nu, en de hook voor de eerste 30 seconden.',
  shorts_ideas: 'Tien ideeën voor YouTube Shorts (max 60 s, verticaal): per idee de hook in 1–2 seconden, de ene boodschap en de visuele vorm.',
  yt_titles: 'Tien titelvarianten van max 70 tekens: nieuwsgierigheid zonder clickbait, het belangrijkste woord vooraan, beloof alleen wat de video waarmaakt.',
  yt_description: 'Eerste twee regels met de kern en zoekwoorden, daarna samenvatting, hoofdstukken als de tijdcodes bekend zijn, links-placeholders [LINK] en 3 hashtags.',
  chapters: 'Hoofdstukken als "00:00 Titel", beginnend bij 00:00, minstens 3, elk minstens 10 seconden. Gebruik alleen tijdcodes die in de tekst staan; staan ze er niet, zet dan [CHECK: tijd] in plaats van een tijd te verzinnen.',
  thumbnail: 'Drie thumbnailconcepten: tekst op de thumbnail (max 4 woorden), compositie, gezichtsuitdrukking of object, kleuren volgens de huisstijl, en een korte beeldprompt. Moet passen bij de titel, niet misleiden.',
  subtitles: 'Ondertitels in SRT-formaat.',
  series: 'Een contentserie: naam, belofte aan de kijker, 6–10 afleveringen met titel en kern, vaste opbouw per aflevering, en hoe afleveringen naar elkaar verwijzen.',
  channel_strategy: 'Kanaalstrategie: positionering, doelgroep, 3–4 contentpijlers, mix van lange video’s en Shorts, uploadfrequentie, titel- en thumbnailstijl, en meetpunten (CTR, kijkduur, abonnees per video).',
  upload_plan: 'Uploadplanning voor de komende 4 weken: per week de lange video’s en Shorts met datum, onderwerp en doel. Houd het haalbaar.',
};

/** Platform conventions, used when a brief names a platform. */
export const PLATFORM_GUIDELINES: Record<Platform, string> = {
  instagram: 'Instagram: visueel, sterke eerste regel vóór "meer", korte alinea’s, emoji met mate, 3–8 relevante hashtags aan het eind.',
  tiktok: 'TikTok: gesproken en informeel, hook in 1–2 seconden, verticaal, trends alleen als ze passen, korte caption met 3–5 hashtags.',
  linkedin: 'LinkedIn: professioneel en persoonlijk, hook in de eerste twee regels, witregels, één les, maximaal 3 hashtags.',
  facebook: 'Facebook: gemeenschap en gesprek, iets langer mag, stel een vraag, weinig hashtags, link mag in de post.',
  youtube: 'YouTube: titel (max 70 tekens), beschrijving met de belangrijkste woorden in de eerste 2 regels, hoofdstukken met tijdcodes, thumbnail-tekst van max 4 woorden.',
  newsletter: 'Nieuwsbrief: onderwerpregel en preheader, persoonlijk, scanbaar met tussenkoppen, één hoofd-CTA.',
};

/** Output shape, so the app can show slides, hooks, threads and calendar rows separately. */
const OUTPUT_SHAPE: Partial<Record<ContentFormat, string>> = {
  carousel: 'Schrijf elke slide als een eigen regel die begint met "Slide N:".',
  hooks: 'Geef een genummerde lijst (1. … t/m 10. …), één hook per regel.',
  x_post: 'Is het een thread, begin elke post met "1/", "2/" enzovoort.',
  newsletter: 'Begin met de regels "Onderwerp: …" en "Preheader: …".',
  short_script: 'Geef per scène een regel: "[0–2s] beeld | tekst op beeld | gesproken tekst".',
  ad: 'Gebruik de kopjes "Primaire tekst:", "Kop:", "Beschrijving:", "Knop:" en "Beeldidee:".',
  hashtags: 'Geef de hashtags per groep op een eigen regel: "Breed: …", "Niche: …", "Merk: …".',
  yt_titles: 'Geef een genummerde lijst (1. … t/m 10. …), één titel per regel, met het aantal tekens tussen haakjes.',
  chapters: 'Geef alleen de hoofdstukregels, één per regel.',
  upload_plan: 'Geef een Markdown-tabel met de kolommen | Datum | Kanaal | Onderwerp | Format | Doel |. Gebruik als kanaal YouTube.',
  content_calendar: 'Geef een Markdown-tabel met de kolommen | Datum | Kanaal | Onderwerp | Format | Doel |. Gebruik als format een van: Instagram-post, LinkedIn-post, X-post, Script, Nieuwsbrief, Caption, Hooks, Carrousel.',
};

export function buildContentPrompt(brief: ContentBrief, revise?: { previous: string; feedback?: string }, brand?: BrandContext): { system: string; prompt: string } {
  const where = CHANNEL_LABELS[channelOf(brief)];
  return {
    system:
      'Je bent een ervaren content-strateeg. Schrijf in het Nederlands tenzij de toon anders vraagt. ' +
      'Verzin geen feiten, cijfers of quotes; markeer aannames met [CHECK]. Geef alleen de tekst zelf, zonder inleiding.',
    prompt: [
      (brief.count ?? 1) > 1
        ? `Schrijf ${brief.count} verschillende varianten van een ${CONTENT_FORMAT_LABELS[brief.format]} voor ${where} over: ${brief.idea}\nNummer ze als "Variant 1", "Variant 2" enzovoort.`
        : `Schrijf een ${CONTENT_FORMAT_LABELS[brief.format]} voor ${where} over: ${brief.idea}`,
      `Doel: ${brief.goal}`,
      `Doelgroep: ${brief.audience}`,
      `Toon: ${brief.style}`,
      `Conventies voor dit format: ${FORMAT_GUIDELINES[brief.format]}`,
      brief.platform && `Conventies voor dit platform: ${PLATFORM_GUIDELINES[brief.platform]}`,
      brand?.text &&
        `\nMerk (uit de Brand-bestanden van de gebruiker; volg doelgroep, tone of voice en huisstijl hieruit, en gaat de brief erboven, volg dan de brief):\n${brand.text}`,
      OUTPUT_SHAPE[brief.format],
      revise && `\nVorige versie:\n${revise.previous}`,
      revise?.feedback && `\nPas de vorige versie aan op deze feedback: ${revise.feedback}`,
      revise && !revise.feedback && '\nHerschrijf de vorige versie voor het nieuwe doel, de nieuwe doelgroep of de nieuwe toon.',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

function baseRationale(brief: ContentBrief, brand?: BrandContext): string {
  const platform = brief.platform ? ` ${PLATFORM_GUIDELINES[brief.platform]}` : '';
  const fromBrand = brand?.sources.length ? ` Merk volgens: ${brand.sources.map((s) => s.title).join(', ')}.` : ' Geen Brand-bestanden gebruikt.';
  return `${CONTENT_FORMAT_LABELS[brief.format]} voor ${CHANNEL_LABELS[channelOf(brief)]}: ${FORMAT_GUIDELINES[brief.format]}${platform} Afgestemd op doel "${brief.goal}", doelgroep "${brief.audience}" en toon "${brief.style}".${fromBrand}`;
}

export async function generateVersion(
  brief: ContentBrief,
  model: ModelProvider,
  now: Date,
  opts: { kind?: ContentVersionKind; rationale?: string; previous?: string; feedback?: string; brand?: BrandContext } = {},
): Promise<ContentVersion> {
  const { system, prompt } = buildContentPrompt(brief, opts.previous !== undefined ? { previous: opts.previous, feedback: opts.feedback } : undefined, opts.brand);
  const result = await model.generate({ tier: 'standard', system, prompt });
  return {
    id: newId('ver'),
    text: result.text,
    rationale: opts.rationale ?? baseRationale(brief, opts.brand),
    source: { origin: result.demo ? 'demo' : 'model', detail: result.model, capturedAt: now.toISOString() },
    createdAt: now.toISOString(),
    kind: opts.kind ?? 'generated',
    brief,
    feedback: opts.feedback,
    structure: parseStructure(brief.format, result.text),
  };
}

export async function createDraft(
  brief: ContentBrief,
  model: ModelProvider,
  now: Date,
  extra: { derivedFrom?: string; sources?: ContentSource[]; brand?: BrandContext } = {},
): Promise<ContentDraft> {
  const version = await generateVersion(brief, model, now, { brand: extra.brand });
  return {
    id: newId('cnt'),
    brief,
    status: 'draft',
    versions: [version],
    derivedFrom: extra.derivedFrom,
    sources: extra.sources?.length ? extra.sources : undefined,
    brand: extra.brand?.sources.length ? extra.brand.sources : undefined,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export class ContentStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentStateError';
  }
}

export interface RevisionInput {
  feedback?: string;
  /** New goal, audience or tone. The idea and format stay. */
  brief?: Partial<Pick<ContentBrief, 'goal' | 'audience' | 'style'>>;
  /** Your own text: stored as is, no model call. */
  text?: string;
}

/** Adds a version. A new version takes the draft back to "concept"; it never touches an approval in progress. */
export async function reviseDraft(draft: ContentDraft, input: RevisionInput, model: ModelProvider, now: Date, manualOrigin: DataOrigin = 'user', brand?: BrandContext): Promise<ContentDraft> {
  if (draft.status === 'awaiting_approval') {
    throw new ContentStateError('Dit concept wacht op goedkeuring. Keur het goed of wijs het af in het Approval Center voordat je een nieuwe versie maakt.');
  }
  const previous = draft.versions.at(-1)?.text ?? '';
  let version: ContentVersion;
  let brief = draft.brief;
  if (input.text !== undefined) {
    version = {
      id: newId('ver'),
      text: input.text,
      rationale: 'Zelf aangepast.',
      source: { origin: manualOrigin, detail: 'handmatig bewerkt', capturedAt: now.toISOString() },
      createdAt: now.toISOString(),
      kind: 'manual',
      brief,
      structure: parseStructure(brief.format, input.text),
    };
  } else {
    const changes = Object.entries(input.brief ?? {}).filter(([k, v]) => v && v !== brief[k as keyof ContentBrief]);
    if (!changes.length && !input.feedback) throw new ContentStateError('Geef feedback of verander doel, doelgroep of toon.');
    brief = { ...brief, ...Object.fromEntries(changes) };
    const label: Record<string, string> = { goal: 'doel', audience: 'doelgroep', style: 'toon' };
    const why = [
      changes.length && `Aangepast: ${changes.map(([k, v]) => `${label[k]} → "${String(v)}"`).join(', ')}.`,
      input.feedback && `Feedback verwerkt: ${input.feedback}`,
    ]
      .filter(Boolean)
      .join(' ');
    version = await generateVersion(brief, model, now, { kind: changes.length ? 'brief_change' : 'revision', previous, feedback: input.feedback, brand, rationale: `${why} ${baseRationale(brief, brand)}` });
  }
  // A new version is not approved yet, so a calendar slot for an older one is dropped.
  return { ...draft, brief, versions: [...draft.versions, version], status: 'draft', schedule: undefined, brand: brand?.sources.length ? brand.sources : draft.brand, updatedAt: now.toISOString() };
}

export interface RepurposeTarget {
  format: ContentFormat;
  platform?: Platform;
}

/** One new draft per target: other formats, or the same content as variations per platform. */
export async function repurposeDraft(
  source: ContentDraft,
  targets: (ContentFormat | RepurposeTarget)[],
  model: ModelProvider,
  now: Date,
  brand?: BrandContext,
): Promise<ContentDraft[]> {
  const latest = source.versions.find((v) => v.id === source.approvedVersionId) ?? source.versions.at(-1);
  const idea = latest ? `${source.brief.idea.split('\n\nBasisversie:')[0]}\n\nBasisversie:\n${latest.text}` : source.brief.idea;
  return Promise.all(
    targets.map((t) => {
      const { format, platform } = typeof t === 'string' ? { format: t, platform: undefined } : t;
      return createDraft({ ...source.brief, idea, format, platform, count: undefined }, model, now, { derivedFrom: source.id, sources: source.sources, brand });
    }),
  );
}
