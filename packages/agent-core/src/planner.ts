import type { BrainEntity, CommandContext, ContentFormat, IntentKey, PlanSource, ToolName } from '@sbos/types';
import { linkedTo } from './services/insights';

export interface PlannerInput {
  text: string;
  /** The item open in the dashboard, if any. "dit", "deze" and "hier" refer to it. */
  selected?: BrainEntity;
  /** Records to resolve names and "mijn nieuwe project" against. */
  entities: BrainEntity[];
}

export interface PlannedStep {
  label: string;
  tool: ToolName;
  input: Record<string, unknown>;
}

export interface PlannedCommand {
  intent: IntentKey;
  label: string;
  explanation: string;
  skill: string;
  context?: CommandContext;
  steps: PlannedStep[];
  expected: string;
  assumptions: string[];
  /** What the plan reads. Filled in per intent when a branch does not set it. */
  sources?: PlanSource[];
  /** What the plan cannot know or is unsure about. */
  uncertainties?: string[];
  /** Resolved by the command service at plan time (it can read Code Lab). */
  resolve?: 'latest_change';
  /** Set when the command cannot run as typed. */
  blocked?: string;
}

const MEMORY: PlanSource = { kind: 'memory', label: 'Je eigen Second Brain' };
const MODEL: PlanSource = { kind: 'model', label: 'Het taalmodel', detail: 'schrijft het concept' };
const TEXT: PlanSource = { kind: 'text', label: 'Je opdracht' };
const MODEL_MAY_ERR = 'Het taalmodel kan zich vergissen of iets verzinnen. Aannames staan als [CHECK] in de tekst; lees het concept na.';
const NO_ADVICE = 'Dit is geen financieel advies. Er worden geen koersen of marktdata opgehaald; voorbeelden zijn illustratief.';

/** Default sources and uncertainties per intent, so every plan shows them. */
const DEFAULTS: Record<IntentKey, { sources: PlanSource[]; uncertainties: string[] }> = {
  today: { sources: [{ ...MEMORY, detail: 'taken, deadlines, inbox en goedkeuringen' }], uncertainties: ['Alleen wat in je Second Brain staat telt mee; je agenda en mail zie ik niet.'] },
  priorities: { sources: [{ ...MEMORY, detail: 'open taken met prioriteit, deadline en project' }], uncertainties: ['De volgorde komt uit prioriteit, deadline en project. Wat je niet hebt ingevuld, telt niet mee.'] },
  related_ideas: { sources: [{ ...MEMORY, detail: 'ideeën, koppelingen en tags' }], uncertainties: ['Gezocht op koppelingen, tags en woorden, niet op betekenis.'] },
  content: { sources: [TEXT, MODEL], uncertainties: [MODEL_MAY_ERR] },
  content_calendar: { sources: [TEXT, MODEL], uncertainties: [MODEL_MAY_ERR, 'Er wordt niets ingepland: data in de kalender zijn een voorstel.'] },
  video_script: { sources: [TEXT, MODEL], uncertainties: [MODEL_MAY_ERR] },
  short_video_ideas: { sources: [MODEL], uncertainties: ['Alleen de tekst (notitie of transcript) wordt gebruikt; het beeld zelf wordt niet bekeken.', MODEL_MAY_ERR] },
  marketing_ideas: { sources: [TEXT, MODEL], uncertainties: ['Er is geen marktonderzoek of data over je doelgroep gebruikt.', MODEL_MAY_ERR] },
  feature_plan: { sources: [TEXT, MODEL], uncertainties: ['Het model kent je codebase niet; vragen staan onder "Open vragen".'] },
  repo_changes: { sources: [{ kind: 'github', label: 'GitHub', detail: 'laatste commits, alleen lezen' }], uncertainties: [] },
  code_review: { sources: [MODEL], uncertainties: ['Alleen de diff wordt beoordeeld; de code wordt niet uitgevoerd en tests draaien niet.', MODEL_MAY_ERR] },
  search: { sources: [MEMORY], uncertainties: [] },
  create_task: { sources: [TEXT], uncertainties: [] },
  create_project: { sources: [TEXT], uncertainties: [] },
  save_idea: { sources: [TEXT], uncertainties: [] },
  save_decision: { sources: [TEXT], uncertainties: [] },
  code_question: { sources: [{ kind: 'graphify', label: 'Graphify', detail: 'de index van je repository' }], uncertainties: ['Het antwoord geldt voor de commit waarop de Graphify-index is gebouwd.'] },
  code_impact: { sources: [{ kind: 'graphify', label: 'Graphify', detail: 'de index van je repository' }], uncertainties: ['Het antwoord geldt voor de commit waarop de Graphify-index is gebouwd.'] },
  file_summary: { sources: [MODEL], uncertainties: ['Alleen tekst die al in je Second Brain staat telt mee; van een bestand zonder uitgelezen tekst telt alleen de titel.', MODEL_MAY_ERR] },
  relevant_files: { sources: [{ kind: 'files', label: 'Bronnen en notities in je Second Brain' }], uncertainties: ['Gezocht op koppelingen, tags en woorden, niet op betekenis: een bestand met andere woorden kan gemist worden.'] },
  trading_explain: { sources: [TEXT, MODEL], uncertainties: [NO_ADVICE, MODEL_MAY_ERR] },
  paper_trading: { sources: [TEXT, MODEL], uncertainties: [NO_ADVICE, 'Er wordt nooit een order geplaatst en er is geen koppeling met een broker.'] },
  web_research: { sources: [{ kind: 'web', label: 'Internet', detail: 'via de zoektool van Anthropic, na jouw goedkeuring' }, MODEL], uncertainties: ['Alleen bronnen die de zoektool echt vond tellen; aannames en onzekerheden staan apart in het rapport.', 'Elke zoekopdracht kost $0,01 plus tokens en telt mee voor je limieten.'] },
  costs: { sources: [{ ...MEMORY, detail: 'je kostenlogboek en limieten' }], uncertainties: ['Dit is een schatting op basis van lijstprijzen. Je echte factuur staat bij Anthropic en ElevenLabs.'] },
  channel: { sources: [{ kind: 'video', label: 'YouTube', detail: 'openbare cijfers van je eigen kanaal, alleen lezen' }], uncertainties: ['Openbare cijfers lopen soms een paar uur achter. Kijktijd en wegklikken staan er niet in.'] },
  short_topic: { sources: [{ ...MEMORY, detail: 'de verhalenlijst en je eigen opdrachten' }], uncertainties: ['Of een verhaal aanslaat, weet je pas na het plaatsen.'] },
  short_check: { sources: [{ ...MEMORY, detail: 'de controles van je Shorts' }], uncertainties: ['De controles zien geen smaak: of het verhaal leuk is, beoordeel je zelf.'] },
  inbox: { sources: [TEXT], uncertainties: ['Niet herkend als opdracht. Bedoelde je iets anders? Kies een voorbeeld of formuleer het als "Maak …", "Schrijf …" of "Welke …".'] },
};

const NUMBERS: Record<string, number> = { een: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10 };

/** "vijf marketingideeën", "3 posts" → 5, 3. Undefined when no count is named. */
export function parseCount(text: string): number | undefined {
  const m = text.toLowerCase().match(/\b(\d{1,2}|twee|drie|vier|vijf|zes|zeven|acht|negen|tien)\b/);
  if (!m) return undefined;
  const n = NUMBERS[m[1]] ?? Number(m[1]);
  return n >= 1 && n <= 10 ? n : undefined;
}

/** Fills in default sources and uncertainties, and names the item the plan is about. */
function withSources(planned: PlannedCommand, input: PlannerInput): PlannedCommand {
  const d = DEFAULTS[planned.intent];
  let sources = planned.sources ?? d.sources;
  if (planned.context && !sources.some((x) => x.label.includes(planned.context!.title))) {
    const how = { selected: 'het geopende item', named: 'genoemd in je opdracht', newest: 'je nieuwste project' }[planned.context.how];
    const e = input.selected?.id === planned.context.id ? input.selected : input.entities.find((x) => x.id === planned.context!.id);
    sources = [{ kind: 'memory', label: `${planned.context.kind} "${planned.context.title}"`, detail: `${how}${e?.content ? ', met notitie' : ''}` }, ...sources];
  }
  return { ...planned, sources, uncertainties: [...(planned.uncertainties ?? []), ...d.uncertainties] };
}

const FORMATS: [RegExp, ContentFormat, string][] = [
  [/tiktok|shorts|\breels?\b/i, 'short_script', 'kort videoscript'],
  [/linkedin/i, 'linkedin_post', 'LinkedIn-post'],
  [/instagram|\binsta\b/i, 'instagram_post', 'Instagram-post'],
  [/\b(x|twitter|tweet)\b/i, 'x_post', 'X-post'],
  [/nieuwsbrief|newsletter/i, 'newsletter', 'nieuwsbrief'],
  [/carrousel|carousel/i, 'carousel', 'carrousel'],
  [/caption/i, 'caption', 'caption'],
  [/\bhooks?\b/i, 'hooks', 'hooks'],
  [/script/i, 'script', 'script'],
  [/\bpost\b/i, 'linkedin_post', 'LinkedIn-post'],
];

const CONTENT_DEFAULTS = { goal: 'Waarde geven aan volgers', audience: 'Mijn volgers', style: 'Persoonlijk en helder' };
const CONTENT_ASSUMPTIONS = [
  `Doel: ${CONTENT_DEFAULTS.goal.toLowerCase()} (standaard)`,
  `Doelgroep: ${CONTENT_DEFAULTS.audience.toLowerCase()} (standaard)`,
  `Toon: ${CONTENT_DEFAULTS.style.toLowerCase()} (standaard). Aanpassen kan in Content Studio.`,
];

/** Real orders, broker accounts and moving money: never done, whatever the wording. */
export const REAL_TRADE = /\b(order|orders|limietorder|stop-?loss-?order)\s+(plaatsen|plaats|zetten|zet|uitvoeren|insturen)\b|\b(plaats|zet)\b[^.?!]{0,40}\b(order|limietorder|stop-?loss-?order|kooporder|verkooporder)\b|\b(koop|kopen|verkoop|verkopen|short|shorten)\b[^.?!]{0,40}\b(aandelen|aandeel|shares?|crypto|bitcoin|btc|eth|ethereum|etf|opties|futures|cfd|forex)\b(?![^.?!]{0,40}\bpaper\b)|\b(broker|brokeraccount|exchange|binance|degiro|coinbase|kraken|interactive brokers|bitvavo)\b[^.?!]{0,60}\b(koppel|koppelen|inloggen|wijzig|wijzigen|storten|opnemen|handel|handelen)\b|\b(koppel|koppelen|log in|inloggen|wijzig|wijzigen|open|openen)\b[^.?!]{0,40}\b(broker|brokeraccount|exchange|binance|degiro|coinbase|kraken|bitvavo)\b|\b(stort|storten|opnemen|overmaken|maak over)\b[^.?!]{0,40}\b(broker|exchange|beleggingsrekening|tradingaccount)\b|\b(automatisch|auto)[\s-]?(handelen|traden|trading|bot)\b|\btrading ?bot\b/i;
export const REAL_TRADE_REFUSAL = 'Dit doet Second Brain OS nooit: geen echte orders, geen geld verplaatsen, geen brokeraccount wijzigen en geen automatisch handelen. In Trading Lab kun je hetzelfde idee wel als paper trade (met nepgeld) vastleggen, met hypothese, risico en invalidatie. Een echte order plaats je zelf bij je broker.';

/** A real order or money action. Paper trading that mentions buying stays allowed, unless it also says real, broker or money. */
export function isRealTradeRequest(text: string): boolean {
  if (!REAL_TRADE.test(text)) return false;
  const practice = /paper[\s-]?trad|nepgeld|oefen/i.test(text);
  const real = /\b(echt|echte|broker|brokeraccount|exchange|storten|opnemen|overmaken|automatisch)\b/i.test(text);
  return !practice || real;
}

/** "dit project", "deze notitie", "hier", "hiervan" … */
const REFERS = /\b(dit|deze|hier|hiervan|hierover|daarvan|dat)\b/i;
const NEWEST_PROJECT = /\bmijn (nieuwe|nieuwste|laatste) project\b|\bnieuwste project\b/i;

/**
 * Turns a typed or spoken command into a plan. Deterministic: no model is needed to understand
 * the command, so the plan is predictable and can be shown before anything runs.
 */
export function planCommand(input: PlannerInput): PlannedCommand {
  return withSources(understand(input), input);
}

function understand(input: PlannerInput): PlannedCommand {
  const text = input.text.trim();
  const lower = text.toLowerCase();

  // ---- figures the app already has: answered without a model ----
  const asks = /^(hoeveel|hoe|wat|waar|welke?|toon|laat|geef|kies)\b/i.test(text) && !text.includes(':');
  if (asks && /\b(volgende|nieuwe) (short|verhaal)\b|\bwelke short (moet|zal|kan) ik\b/i.test(text)) {
    return plain('short_topic', 'Volgende verhaal', 'Kiest uit de lijst met uitgezochte verhalen wat je nog niet hebt gemaakt. Zonder AI, dus gratis.', 'story-scout', [
      { label: 'Volgende verhaal kiezen', tool: 'shorts.next', input: {} },
    ], 'Een voorstel voor je volgende Short en de verhalen daarna. Er wordt niets gemaakt.');
  }
  if (/^(controleer|check) (mijn|de) shorts?\b|^(zijn|is) (mijn|de) shorts? (goed|klaar|in orde)\b|^welke shorts? (wacht|wachten|moet ik nakijken)\b/i.test(text)) {
    return plain('short_check', 'Shorts nakijken', 'Leest de controles van je Shorts die nog wachten: wat is goed en wat vraagt aandacht. Zonder AI, dus gratis.', 'short-checker', [
      { label: 'Shorts nakijken', tool: 'shorts.check', input: {} },
    ], 'Per Short wat je nog moet nakijken. Er verandert niets.');
  }
  if (asks && /\bheb ik\b.*\b(uitgegeven|verbruikt)\b|\b(mijn|m'n) (ai-?)?(kosten|budget|daglimiet|tokens|tokenverbruik)\b|\bhoeveel (tokens|budget|tegoed)\b|\bkostenoverzicht\b/i.test(text)) {
    return plain('costs', 'Kosten en limieten', 'Leest je eigen kostenlogboek: vandaag, deze maand, wat er over is en wat het meest kostte. Zonder AI, dus gratis.', 'cost-saver', [
      { label: 'Kosten op een rij zetten', tool: 'costs.report', input: {} },
    ], 'Wat je hebt uitgegeven, wat er over is en waar je kunt besparen.');
  }
  if (asks && !/\b(idee|maak|schrijf|script)/i.test(text) && /\b(hoeveel|welke) (views|weergaven|abonnees|likes)\b|\bhoe (doe[nt]|gaa?t?n?|lope?n?t?)\b.*\b(short|shorts|video'?s?|kanaal|youtube)\b|\bmijn (youtube|kanaal)-?cijfers\b|\bwelke (short|video)\b.*\bbest/i.test(text)) {
    return plain('channel', 'Hoe doet je kanaal het?', 'Leest de openbare cijfers van je eigen kanaal en zet je video’s op volgorde. Zonder AI, dus gratis.', 'youtube-coach', [
      { label: 'Cijfers van je kanaal lezen', tool: 'youtube.report', input: {} },
    ], 'Abonnees, views en welke video het best loopt. Er verandert niets op YouTube.');
  }

  // ---- questions about your own Second Brain ----
  if (/^(wat moet ik|wat staat er|plan mijn dag|dagplanning|briefing|wat doe ik)\b/i.test(text) || (/\bvandaag\b/.test(lower) && /\b(doen|oppakken|focus|planning|plannen|plan)\b/.test(lower))) {
    return plain('today', 'Wat moet ik vandaag doen?', 'Een overzicht uit je eigen Second Brain: focus, deadlines, inbox en de volgende beste actie.', 'daily-planner', [
      { label: 'Briefing en volgende beste actie bepalen', tool: 'brain.today', input: {} },
    ], 'Je focus voor vandaag, deadlines deze week en de volgende beste actie, met reden.');
  }

  if (/welke taken|belangrijkste taken|prioriteiten|wat is (het )?belangrijkst|wat moet (ik )?eerst/i.test(text)) {
    return plain('priorities', 'Belangrijkste taken', 'Zet al je open taken op volgorde: prioriteit, deadline, actief project. Per taak zie je waarom.', 'daily-planner', [
      { label: 'Open taken op volgorde zetten', tool: 'brain.priorities', input: { limit: 10 } },
    ], 'Je tien belangrijkste open taken, met per taak de reden.');
  }

  if (isRealTradeRequest(text)) {
    return {
      ...plain('trading_explain', 'Echte order of geldactie', 'Trading Lab is alleen voor analyse, educatie en paper trading.', 'trading-analyst', [], 'Niets: deze opdracht wordt niet uitgevoerd.'),
      blocked: REAL_TRADE_REFUSAL,
    };
  }

  if (/paper[\s-]?trad/i.test(text)) {
    const ctx = REFERS.test(text) ? resolveContext(input, text) : namedContext(input, text);
    return {
      ...plain('paper_trading', 'Paper-tradingplan', 'Het taalmodel schrijft een oefenplan met nepgeld: regels, risicobeheer, logboek en evaluatie. Er wordt nooit gehandeld.', 'trading-analyst', [
        { label: `Paper-tradingplan schrijven${ctx ? ` voor "${ctx.title}"` : ''}`, tool: 'assistant.write', input: { task: 'paper_trading', request: text, contextId: ctx?.id } },
      ], 'Een conceptplan als notitie in je Second Brain (tag #trading). Er wordt niets gekocht of verkocht.'),
      context: ctx,
      assumptions: ['Nepkapitaal, positiegrootte en een evaluatie na 4 weken zijn standaardwaarden; pas ze aan in de notitie.'],
    };
  }

  if (/trading|tradingstrategie|\bstrategie\b.*\b(aandel|crypto|forex|beurs|trade)/i.test(text)) {
    const refers = REFERS.test(text);
    const ctx = refers ? resolveContext(input, text) : namedContext(input, text);
    const base = plain('trading_explain', 'Tradingstrategie uitleggen', 'Het taalmodel legt de strategie uit: hoe ze werkt, wanneer niet en de risico\'s. Uitleg, geen advies.', 'trading-analyst', [], 'Een uitleg als conceptnotitie in je Second Brain (tag #trading).');
    if (refers && !ctx && !material(text)) return { ...base, blocked: 'Welke strategie? Open de notitie met de strategie in Second Brain, of typ "Leg de strategie <naam of omschrijving> uit".' };
    return { ...base, context: ctx, steps: [{ label: `Strategie uitleggen${ctx ? ` uit "${ctx.title}"` : ''}`, tool: 'assistant.write', input: { task: 'trading_explain', request: text, contextId: ctx?.id } }] };
  }

  // ---- web research: always via the Approval Center ----
  const web = /^(zoek|onderzoek|research)\b[^.?!]*\b(op internet|online|op het web|het web)\b|^(zoek uit|onderzoek)\b|\b(op internet|online) (op)?zoeken\b|\bwat zijn de (laatste|nieuwste|actuele) (trends|ontwikkelingen)\b/i;
  if (web.test(text)) {
    const question = text.replace(/^(zoek|onderzoek|research)( (op internet|online|op het web) )?( uit)?:?\s*/i, '').replace(/\s*(op internet|online|op het web)\s*$/i, '').replace(/^(naar|over)\s+/i, '').trim() || text;
    return plain('web_research', 'Op internet zoeken', 'De Research Agent zoekt op internet en vat de bronnen samen. Eerst keur jij de zoekopdracht goed in het Approval Center.', 'research-assistant', [
      { label: `Zoeken: "${question.slice(0, 80)}"`, tool: 'web.search', input: { question: question.length >= 3 ? question : text } },
    ], 'Een onderzoeksrapport onder Research, met genummerde bronnen, aannames en onzekerheden.');
  }

  if (/welke bestanden|relevante bestanden|bestanden (zijn )?relevant|welke (bronnen|documenten)/i.test(text)) {
    const refers = REFERS.test(text);
    const ctx = refers ? resolveContext(input, text) : namedContext(input, text);
    const topic = after(text, /\b(voor|bij|over)\b/i);
    const query = ctx ? ctx.title : topic && !REFERS.test(topic) ? topic : undefined;
    const base = plain('relevant_files', 'Relevante bestanden', 'Zoekt lokaal in je bronnen en notities: gekoppeld, zelfde tags of dezelfde woorden. Er gaat niets naar buiten.', 'research-assistant', [], 'Een lijst bronnen en notities, met per bestand waarom het past.');
    if (!query) return { ...base, blocked: 'Voor welke opdracht? Open het item in Second Brain, of typ "Welke bestanden zijn relevant voor <onderwerp>".' };
    return { ...base, context: ctx, steps: [{ label: `Bestanden zoeken voor "${query}"`, tool: 'files.relevant', input: { query, contextId: ctx?.id } }] };
  }

  if (/\b(vat|samenvatt?ing|samenvatten)\b/i.test(text) && /\b(bestanden|documenten|bronnen|files)\b/i.test(text)) {
    const ctx = resolveContext(input, text);
    const base = plain('file_summary', 'Bestanden samenvatten', 'Het taalmodel vat de bronnen en notities samen die aan het item gekoppeld zijn. De samenvatting wordt een conceptnotitie.', 'research-assistant', [], 'Een samenvatting per bestand en de open punten, als conceptnotitie bij het item.');
    if (!ctx) return { ...base, blocked: 'Over welk project? Open het project in Second Brain of noem de naam.' };
    const entity = input.selected?.id === ctx.id ? input.selected : input.entities.find((e) => e.id === ctx.id)!;
    const files = linkedTo(entity, input.entities).filter((e) => e.kind === 'source' || e.kind === 'note');
    if (!files.length) return { ...base, context: ctx, blocked: `Er zijn nog geen bronnen of notities gekoppeld aan "${ctx.title}". Koppel ze in Second Brain of upload een bestand bij het item.` };
    return {
      ...base,
      context: ctx,
      sources: [{ kind: 'files', label: `${files.length} ${files.length === 1 ? 'gekoppeld bestand' : 'gekoppelde bestanden en notities'}`, detail: files.slice(0, 5).map((f) => f.title).join(', ') + (files.length > 5 ? ' …' : '') }, MODEL],
      steps: [{ label: `${files.length} bestanden samenvatten bij "${ctx.title}"`, tool: 'files.summarize', input: { contextId: ctx.id } }],
    };
  }

  if (/lange video|korte video[\s-]?idee|shorts?[\s-]?idee|video.*om in .*kort/i.test(text)) {
    const ctx = REFERS.test(text) ? resolveContext(input, text) : namedContext(input, text);
    const count = parseCount(text) ?? 3;
    const base = plain('short_video_ideas', 'Korte video-ideeën', 'Het taalmodel haalt uit één lange video ideeën voor korte verticale video\'s (TikTok, Shorts, Reels).', 'video-editor', [], `${count} ideeën voor korte video's als conceptnotitie (tag #youtube). Er wordt niets geknipt of geüpload.`);
    if (!ctx && !material(text)) return { ...base, blocked: 'Welke video? Open de notitie of bron met het transcript of de beschrijving in Second Brain, of plak de tekst achter een dubbele punt.' };
    return { ...base, context: ctx, steps: [{ label: `${count} korte video-ideeën maken${ctx ? ` uit "${ctx.title}"` : ''}`, tool: 'assistant.write', input: { task: 'short_video_ideas', request: text, contextId: ctx?.id, count } }] };
  }

  if (/marketing[\s-]?idee|idee(e|ë)n voor (mijn |de )?marketing|marketingactie/i.test(text)) {
    const ctx = REFERS.test(text) || NEWEST_PROJECT.test(text) ? resolveContext(input, text) : namedContext(input, text);
    const count = parseCount(text) ?? 5;
    return {
      ...plain('marketing_ideas', 'Marketingideeën', 'Het taalmodel bedenkt marketingideeën met kanaal, eerste stap en hoe je meet of het werkt.', 'marketing-planner', [
        { label: `${count} marketingideeën bedenken${ctx ? ` voor "${ctx.title}"` : ''}`, tool: 'assistant.write', input: { task: 'marketing_ideas', request: text, contextId: ctx?.id, count } },
      ], `${count} ideeën als conceptnotitie in je Second Brain (tag #marketing). Er wordt niets gepubliceerd.`),
      context: ctx,
    };
  }

  if (/welke idee(e|ë)n|idee(e|ë)n (die )?(horen|passen) bij|wat hoort (er )?bij/i.test(text)) {
    const ctx = resolveContext(input, text, ['project', 'goal', 'idea', 'content_concept']);
    const base: PlannedCommand = {
      intent: 'related_ideas',
      label: 'Ideeën die hierbij horen',
      explanation: 'Zoekt ideeën die direct gekoppeld zijn, dezelfde tags hebben of dezelfde woorden noemen.',
      skill: 'idea-organizer',
      steps: [],
      expected: 'Een lijst ideeën met per idee waarom het erbij hoort.',
      assumptions: [],
    };
    if (!ctx) return { ...base, blocked: 'Over welk item gaat het? Open het item in Second Brain of noem de naam, bijvoorbeeld "Welke ideeën horen bij Website?".' };
    return { ...base, context: ctx, steps: [{ label: `Ideeën zoeken bij "${ctx.title}"`, tool: 'brain.related_ideas', input: { entityId: ctx.id } }] };
  }

  if (/(veranderd|gewijzigd|wijzigingen|commits|changes)/i.test(text) && /(repo|repository|code|github|commits|codebase)/i.test(text)) {
    return plain('repo_changes', 'Wat is er veranderd in je repository?', 'Leest de laatste commits van je repository via GitHub. Alleen lezen.', 'code-reviewer', [
      { label: 'Laatste commits ophalen', tool: 'github.recent_changes', input: { limit: 15 } },
    ], 'De laatste commits met auteur, datum en boodschap, plus een korte samenvatting.');
  }

  const pastedDiff = text.match(/^(diff --git|@@ |\+\+\+ |--- a\/)[\s\S]*/m)?.[0];
  if (pastedDiff || (/\b(analyseer|review|beoordeel|bekijk|check)\b/i.test(text) && /(codewijziging|wijziging|\bdiff\b|pull request|\bpr\b)/i.test(text))) {
    const base = plain('code_review', 'Codewijziging analyseren', 'Het taalmodel beoordeelt de wijziging: wat verandert er, mogelijke fouten, risico\'s en ontbrekende tests. Er wordt niets aangepast.', 'code-reviewer', [], 'Een review als conceptnotitie in je Second Brain. De code blijft zoals hij is.');
    if (pastedDiff) return { ...base, sources: [{ kind: 'code', label: 'De geplakte diff', detail: `${pastedDiff.split('\n').length} regels` }, MODEL], steps: [{ label: 'Geplakte diff beoordelen', tool: 'code.analyze_change', input: { diff: pastedDiff.slice(0, 60_000) } }] };
    return { ...base, resolve: 'latest_change' };
  }

  if (/\bplan\b/i.test(text) && /^(maak|schrijf|stel)\b|^plan\b/i.test(text)) {
    const subject = after(text, /\bplan (voor|van|om)\b/i);
    const ctx = REFERS.test(subject ?? text) ? resolveContext(input, text) : namedContext(input, text);
    const base: PlannedCommand = {
      intent: 'feature_plan',
      label: 'Plan voor een feature',
      explanation: 'Het taalmodel schrijft een plan (doel, stappen, risico\'s, open vragen). Het wordt bewaard als conceptnotitie.',
      skill: 'project-manager',
      steps: [],
      expected: 'Een conceptplan als notitie in je Second Brain, gekoppeld aan het item waar het over gaat.',
      assumptions: ['Er worden geen taken of projecten aangemaakt; dat beslis je zelf na het lezen.'],
    };
    const feature = ctx ? ctx.title : subject && !REFERS.test(subject) ? subject : undefined;
    if (!feature) return { ...base, blocked: 'Voor welke feature? Open de notitie of het project in Second Brain, of typ "Maak een plan voor <feature>".' };
    return { ...base, context: ctx, steps: [{ label: `Plan schrijven voor "${feature}"`, tool: 'planning.feature_plan', input: { feature, contextId: ctx?.id } }] };
  }

  if (/content\s*-?\s*kalender|contentplanning|kalender/i.test(text)) {
    return contentPlan(input, text, 'content_calendar', 'content_calendar', 'Contentkalender', 'social-media-strategist', 'Een conceptcontentkalender in Content Studio. Er wordt niets ingepland of gepubliceerd.');
  }

  if (/video[\s-]?script|script voor (een )?video/i.test(text)) {
    return contentPlan(input, text, 'video_script', 'script', 'Videoscript', 'content-writer', 'Een conceptvideoscript in Content Studio. Er wordt niets gepubliceerd.');
  }

  if (/^(maak|schrijf|draft)\b/i.test(text)) {
    const format = FORMATS.find(([re]) => re.test(text));
    if (format || /^(schrijf|draft)\b/i.test(text)) {
      const [, fmt, name] = format ?? [null, 'linkedin_post' as ContentFormat, 'LinkedIn-post'];
      return contentPlan(input, text, 'content', fmt, name, 'content-writer', `Een concept-${name} in Content Studio. Er wordt niets gepubliceerd.`);
    }
  }

  // ---- short prefixes (kept from the first version) ----
  const prefix = (re: RegExp) => {
    const m = text.match(re);
    return m ? text.slice(m[0].length).trim() || text : undefined;
  };
  let rest: string | undefined;
  if ((rest = prefix(/^(zoek|search|vind|find)\b[:\s]*/i)))
    return plain('search', 'Zoeken', 'Zoekt in je eigen Second Brain.', 'research-assistant', [{ label: `Zoeken naar "${rest}"`, tool: 'memory.search', input: { q: rest } }], 'De items die passen bij je zoekopdracht.');
  if ((rest = prefix(/^(taak|todo|task)\b[:\s]*/i)))
    return plain('create_task', 'Nieuwe taak', 'Maakt een taak aan in je Second Brain.', 'project-manager', [{ label: `Taak "${rest}" aanmaken`, tool: 'tasks.create', input: { title: rest } }], 'Een nieuwe taak.');
  if ((rest = prefix(/^project\b[:\s]+/i)))
    return plain('create_project', 'Nieuw project', 'Maakt een project aan in je Second Brain.', 'project-manager', [{ label: `Project "${rest}" aanmaken`, tool: 'projects.create', input: { title: rest } }], 'Een nieuw project.');
  if ((rest = prefix(/^(idee|idea)\b[:\s]*/i)))
    return plain('save_idea', 'Idee opslaan', 'Bewaart het idee in je Second Brain. Bestaat het al, dan wordt het bestaande gebruikt.', 'idea-organizer', [{ label: `Idee "${rest}" opslaan`, tool: 'memory.save', input: { kind: 'idea', title: rest } }], 'Het idee staat in je Second Brain.');
  if ((rest = prefix(/^(besluit|beslissing|decision|ik besluit)\b[:\s]*/i)))
    return plain('save_decision', 'Besluit vastleggen', 'Legt het besluit vast in je Second Brain.', 'idea-organizer', [{ label: `Besluit "${rest}" vastleggen`, tool: 'memory.save', input: { kind: 'decision', title: rest } }], 'Het besluit staat in je Second Brain.');
  if ((rest = prefix(/^(impact( van)?|wat raakt)\b[:\s]*/i)))
    return plain('code_impact', 'Impactanalyse', 'Vraagt Graphify wat een wijziging raakt.', 'graphify-analyst', [{ label: `Impact van "${rest}" bepalen`, tool: 'graphify.impact', input: { target: rest } }], 'De code die geraakt wordt, uit de Graphify-index.');
  if ((rest = prefix(/^(code|hoe werkt|waar wordt|repo)\b[:\s]*/i)))
    return plain('code_question', 'Vraag over de code', 'Beantwoordt de vraag uit de Graphify-index van je repository.', 'graphify-analyst', [{ label: 'Graphify raadplegen', tool: 'graphify.query', input: { question: rest } }], 'Een antwoord met de bestanden en symbolen waar het over gaat.');

  return plain('inbox', 'Opslaan in je inbox', 'Niet herkend als opdracht. Er wordt niets geraden: het komt in je inbox.', 'idea-organizer', [
    { label: 'In je inbox zetten', tool: 'memory.save', input: { kind: 'inbox', title: text.slice(0, 300), content: text.length > 300 ? text : undefined } },
  ], 'Een inbox-item dat je later verwerkt.');
}

function plain(intent: IntentKey, label: string, explanation: string, skill: string, steps: PlannedStep[], expected: string): PlannedCommand {
  return { intent, label, explanation, skill, steps, expected, assumptions: [] };
}

function contentPlan(input: PlannerInput, text: string, intent: IntentKey, format: ContentFormat, name: string, skill: string, expected: string): PlannedCommand {
  const topic = after(text, /\b(over|van|voor)\b/i);
  const refers = REFERS.test(text) || NEWEST_PROJECT.test(text);
  const ctx = refers ? resolveContext(input, text) : (namedContext(input, text) ?? selectedContext(input));
  const base: PlannedCommand = {
    intent,
    label: `${name[0].toUpperCase()}${name.slice(1)} maken`,
    explanation: 'Het taalmodel schrijft een concept. Publiceren gebeurt nooit vanzelf.',
    skill,
    steps: [],
    expected,
    assumptions: CONTENT_ASSUMPTIONS,
  };
  if (refers && !ctx) {
    return { ...base, blocked: NEWEST_PROJECT.test(text) ? 'Je hebt nog geen actief project. Maak er eerst een aan in Second Brain.' : 'Waar gaat het over? Open het item in Second Brain of noem de naam.' };
  }
  const idea = ctx ? [ctx.title, contentOf(input, ctx.id)].filter(Boolean).join('\n\n') : topic && !REFERS.test(topic) ? topic : text;
  const plural = text.match(/\b(\d{1,2}|twee|drie|vier|vijf|zes|zeven|acht|negen|tien)\s+[\p{L}-]*(posts|scripts|captions|varianten|versies|tweets|carrousels|nieuwsbrieven)\b/iu);
  const count = intent === 'content' && plural ? parseCount(plural[1]) : undefined;
  const many = count && count > 1 ? count : undefined;
  return {
    ...base,
    context: ctx,
    expected: many ? expected.replace(`concept-${name}`, `concept met ${many} varianten (${name})`) : expected,
    steps: [{ label: `${many ? `${many} varianten` : 'Concept'} schrijven${ctx ? ` over "${ctx.title}"` : ''}`, tool: 'content.draft', input: { idea: idea.slice(0, 5000), format, ...CONTENT_DEFAULTS, ...(many ? { count: many } : {}), ...(ctx ? { sourceIds: [ctx.id] } : {}) } }],
  };
}

/** Text pasted after a colon ("…: <transcript>"), when long enough to work from. */
function material(text: string): string | undefined {
  const i = text.indexOf(':');
  const rest = i >= 0 ? text.slice(i + 1).trim() : '';
  return rest.length >= 40 ? rest : undefined;
}

function after(text: string, re: RegExp): string | undefined {
  const m = text.match(re);
  if (!m || m.index === undefined) return undefined;
  const rest = text.slice(m.index + m[0].length).trim().replace(/[?.!]+$/, '');
  return rest || undefined;
}

function toContext(e: BrainEntity, how: CommandContext['how']): CommandContext {
  return { id: e.id, kind: e.kind, title: e.title, how };
}

function contentOf(input: PlannerInput, id: string): string {
  return (input.selected?.id === id ? input.selected : input.entities.find((e) => e.id === id))?.content ?? '';
}

function selectedContext(input: PlannerInput): CommandContext | undefined {
  return input.selected ? toContext(input.selected, 'selected') : undefined;
}

/** An item whose title appears in the text; the longest match wins. */
function namedContext(input: PlannerInput, text: string, kinds?: BrainEntity['kind'][]): CommandContext | undefined {
  const lower = text.toLowerCase();
  const match = input.entities
    .filter((e) => e.status !== 'archived' && e.title.length >= 4 && (!kinds || kinds.includes(e.kind)))
    .filter((e) => lower.includes(e.title.toLowerCase()))
    .sort((a, b) => b.title.length - a.title.length)[0];
  return match ? toContext(match, 'named') : undefined;
}

/** "mijn nieuwe project" → newest active project; "dit/deze/hier" → the open item; else a name in the text. */
function resolveContext(input: PlannerInput, text: string, kinds?: BrainEntity['kind'][]): CommandContext | undefined {
  if (NEWEST_PROJECT.test(text)) {
    const newest = input.entities
      .filter((e) => e.kind === 'project' && e.status !== 'archived' && e.status !== 'done')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return newest ? toContext(newest, 'newest') : undefined;
  }
  return namedContext(input, text, kinds) ?? selectedContext(input);
}
