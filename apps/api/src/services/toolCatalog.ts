import type { AgentDefinition, AgentId, ConnectionStatus, ProviderKind, RiskLevel, ToolDescriptor, ToolName, ToolRegistryEntry, ToolRegistryStatus } from '@sbos/types';

/** One connection or capability in the Tool Registry, with the tools that belong to it. */
interface CatalogItem {
  id: string;
  name: string;
  description: string;
  tools: ToolName[];
  /** Also include every tool that needs this provider. */
  provider?: ProviderKind;
  /** Connected, but only ever reads. */
  readOnly?: boolean;
  /** Agents that use it even without a tool (voice, research, data). */
  agents?: AgentId[];
  sends: string;
  /** Fixed status when there is no live check (not built yet, or browser permission). */
  fixed?: { status: ToolRegistryStatus; detail: string };
}

const CATALOG: CatalogItem[] = [
  {
    id: 'model',
    name: 'Taalmodel (Anthropic)',
    description: 'Schrijft, vat samen en analyseert. Haiku voor eenvoudig werk, Sonnet voor gewone opdrachten, Opus voor complexe analyses en code.',
    tools: [],
    provider: 'model',
    sends: 'De tekst die een stap nodig heeft gaat naar Anthropic. Je ziet vooraf in het plan wat er meegaat.',
  },
  {
    id: 'web',
    name: 'Web research',
    description: 'Zoeken op internet met bronvermelding; aannames en onzekerheden apart. Via de zoektool van Anthropic.',
    tools: ['web.search'],
    sends: 'Alleen je zoekvraag, naar de zoektool van Anthropic ($0,01 per zoekopdracht plus tokens).',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    description: 'Kanaalcijfers lezen (met Google-aanmelding ook kijktijd en retentie). Uploaden alleen privé of gepland, nadat je titel, beschrijving, thumbnail, video en de upload zelf apart hebt goedgekeurd. Openbaar maken vraagt nog een aparte goedkeuring.',
    tools: ['youtube.report', 'youtube.approve_part', 'youtube.upload', 'youtube.publish'],
    provider: 'youtube',
    agents: ['youtube'],
    sends: 'Leesverzoeken naar de YouTube Data API en YouTube Analytics API; na jouw goedkeuring de video, titel, beschrijving en thumbnail, en daarna de zichtbaarheid.',
  },
  {
    id: 'social',
    name: 'Social media',
    description: 'Posts, captions en planning als concept. Publiceren doe je zelf.',
    tools: ['content.draft', 'content.repurpose', 'content.approve', 'content.schedule'],
    agents: ['social', 'marketing'],
    sends: 'Niets naar sociale netwerken: er is geen koppeling. Alleen de concepttekst gaat naar het taalmodel.',
    fixed: { status: 'not_connected', detail: 'Alleen concepten. Officiële koppelingen (Meta, LinkedIn, TikTok, X) vragen een eigen developer-app en review; die zijn er nog niet.' },
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Je repository lezen; wijzigingen en pull requests alleen na jouw goedkeuring, nooit naar main.',
    tools: ['github.read', 'github.recent_changes', 'github.branches', 'github.prepare_change', 'github.create_pull_request'],
    provider: 'github',
    sends: 'Leesverzoeken naar GitHub; schrijven pas na goedkeuring in het Approval Center.',
  },
  {
    id: 'graphify',
    name: 'Graphify',
    description: 'Code-index van je repository: structuur, aanroepen en impact. Nooit voor persoonlijke gegevens.',
    tools: ['graphify.query', 'graphify.impact', 'graphify.lookup'],
    provider: 'graphify',
    readOnly: true,
    sends: 'Je vraag over de code gaat naar Graphify.',
  },
  {
    id: 'video',
    name: 'Video (FFmpeg)',
    description: 'Knippen, 9:16, ondertitels en export, lokaal op je Mac.',
    tools: ['video.prepare', 'video.render'],
    provider: 'video',
    sends: 'Niets: video wordt lokaal verwerkt.',
  },
  {
    id: 'files',
    name: 'Bestanden en geheugen',
    description: 'Je geüploade bestanden, gekoppelde mappen en Second Brain. Alleen lezen; er wordt nooit iets van je schijf verwijderd.',
    tools: ['files.relevant', 'files.summarize', 'memory.search', 'memory.save', 'brain.related_ideas'],
    readOnly: true,
    sends: 'Niets, behalve de tekst die je laat samenvatten (naar het taalmodel).',
  },
  {
    id: 'voice',
    name: 'Spraak',
    description: 'Push-to-talk en voorlezen in de browser. Nooit continu luisteren, geen opnames bewaard.',
    tools: [],
    agents: ['jarvis'],
    sends: 'Spraakherkenning gebeurt door je browser.',
    fixed: { status: 'permission', detail: 'De browser vraagt toestemming voor de microfoon. Je houdt de knop zelf ingedrukt.' },
  },
  {
    id: 'trading',
    name: 'Tradingdata',
    description: 'Koersen uit een officiële bron, alleen lezen, voor analyses, alerts en paper trading. Nooit echte orders.',
    tools: ['market.read', 'trading.change'],
    sends: 'Alleen het symbool (bijvoorbeeld AAPL of XBTEUR) naar de gekozen databron.',
  },
  {
    id: 'planning',
    name: 'Planning en agenda',
    description: 'Taken, projecten, prioriteiten en je agenda (alleen lezen).',
    tools: ['brain.today', 'brain.priorities', 'tasks.create', 'projects.create', 'planning.feature_plan', 'notifications.prepare'],
    sends: 'Niets voor planning; de agenda wordt alleen gelezen via je eigen iCal-links.',
  },
  {
    id: 'reports',
    name: 'Overzichten zonder AI',
    description: 'Je kosten en limieten, je Shorts nakijken en het volgende verhaal. Uit je eigen gegevens, dus zonder tokens.',
    tools: ['costs.report', 'shorts.next', 'shorts.check'],
    readOnly: true,
    sends: 'Niets.',
  },
  {
    id: 'code',
    name: 'Code-analyse',
    description: 'Code uitleggen en wijzigingen beoordelen met Graphify en het taalmodel.',
    tools: ['code.explain', 'code.analyze_change'],
    sends: 'Code (geheimen verborgen) gaat naar het taalmodel.',
  },
  {
    id: 'writing',
    name: 'Schrijfassistent',
    description: 'Marketingideeën, korte video-ideeën en uitleg over tradingstrategieën als concept.',
    tools: ['assistant.write'],
    sends: 'Je opdracht gaat naar het taalmodel.',
  },
];

const RANK: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2, critical: 3 };

function fromConnection(c: ConnectionStatus | undefined, readOnly: boolean): { status: ToolRegistryStatus; detail: string } {
  if (!c) return { status: 'not_connected', detail: 'Geen status.' };
  if (c.state === 'error') return { status: 'error', detail: c.detail };
  if (c.state === 'not_configured') return { status: 'not_connected', detail: c.detail };
  if (c.state === 'demo') return { status: readOnly ? 'read_only' : 'connected', detail: `${c.detail} (DEMO DATA)` };
  return { status: readOnly ? 'read_only' : 'connected', detail: c.detail };
}

export function buildToolRegistry(input: {
  tools: ToolDescriptor[];
  connections: ConnectionStatus[];
  agents: AgentDefinition[];
  calendarConfigured: boolean;
  folderCount: number;
  webSearch?: { perDay: number; today: number };
  market?: { configured: boolean; label: string; state: string; detail: string };
}): ToolRegistryEntry[] {
  const byName = new Map(input.tools.map((t) => [t.name, t]));
  return CATALOG.map((item) => {
    const names = new Set<ToolName>(item.tools);
    if (item.provider) for (const t of input.tools) if (t.requires.includes(item.provider)) names.add(t.name);
    const tools = [...names].map((n) => byName.get(n)).filter((t): t is ToolDescriptor => !!t);
    let state = item.fixed ?? (item.provider ? fromConnection(input.connections.find((c) => c.provider === item.provider), !!item.readOnly) : { status: (item.readOnly ? 'read_only' : 'connected') as ToolRegistryStatus, detail: 'Werkt lokaal.' });
    if (item.id === 'files') state = { status: 'read_only', detail: input.folderCount ? `${input.folderCount} gekoppelde ${input.folderCount === 1 ? 'map' : 'mappen'}, plus je uploads.` : 'Je uploads. Nog geen mappen gekoppeld (Memory → Bestanden).' };
    if (item.id === 'web') {
      const model = fromConnection(input.connections.find((c) => c.provider === 'model'), false);
      const ws = input.webSearch;
      state =
        model.status !== 'connected'
          ? { status: model.status, detail: `Werkt zodra het taalmodel verbonden is. ${model.detail}` }
          : ws && ws.perDay === 0
            ? { status: 'not_connected', detail: 'Uitgezet onder Kosten (0 zoekopdrachten per dag).' }
            : { status: 'permission', detail: `Elke zoekopdracht vraagt eerst jouw goedkeuring.${ws ? ` Vandaag ${ws.today} van maximaal ${ws.perDay}.` : ''}` };
    }
    if (item.id === 'trading') {
      const m = input.market;
      state = !m || !m.configured
        ? { status: 'not_connected', detail: 'Geen marktdata verbonden. Kies een bron met MARKET_DATA_PROVIDER in .env: alphavantage (aandelen, gratis sleutel) of kraken (crypto, zonder sleutel).' }
        : m.state === 'error'
          ? { status: 'error', detail: m.detail }
          : { status: 'read_only', detail: `${m.label}: ${m.detail}${m.state === 'demo' ? ' (DEMO DATA)' : ''}` };
    }
    if (item.id === 'planning') state = input.calendarConfigured ? { status: 'read_only', detail: 'Planning werkt lokaal; agenda gekoppeld (alleen lezen).' } : { status: 'connected', detail: 'Planning werkt lokaal. Agenda nog niet gekoppeld: zet je iCal-links in .env.' };
    const agents = input.agents.filter((a) => (item.agents ?? []).includes(a.id) || a.tools.some((t) => names.has(t))).map((a) => a.id);
    const risk = tools.reduce<RiskLevel>((r, t) => (RANK[t.risk] > RANK[r] ? t.risk : r), 'low');
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      status: state.status,
      detail: state.detail,
      sends: item.sends,
      risk,
      needsApproval: tools.some((t) => t.policy === 'approval'),
      external: tools.some((t) => t.external) || !!item.provider,
      tools: tools.map((t) => ({ name: t.name, description: t.description, risk: t.risk, policy: t.policy, external: t.external })),
      agents,
    };
  });
}

/** Every tool must belong to some entry (checked by a test). */
export const catalogIds = CATALOG.map((c) => c.id);
