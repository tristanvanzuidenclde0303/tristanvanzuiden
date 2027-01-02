import { eur, type Connector, type ConnectorId, type SfRun, type SfShort, type ShortSkill } from '@sbos/types';

interface Def extends Omit<ShortSkill, 'version' | 'connectors' | 'cost' | 'test'> {
  uses: ConnectorId[];
  /** US dollars per Short, least and most; 0 = free. */
  usd: [number, number];
  /** The checks of a finished Short that say whether this skill works. */
  checks?: string[];
  proof?: (s: SfShort, run: SfRun) => boolean;
}

const NEVER_PUBLISH = 'Iets uploaden of publiceren';
const NO_COPY = 'Titels, scripts of beelden van andere kanalen overnemen';

/** The rules live in the code of the Short Factory; this list describes them, it does not repeat them. */
const DEFS: Def[] = [
  { id: 'research', name: 'Research Skill', goal: 'Betrouwbare bronnen zoeken over een onderwerp.', tools: ['web.search'], uses: ['model'], usd: [0.01, 0.25], may: ['Openbare webpagina’s lezen', 'Bronnen met link bewaren'], never: ['Inloggen op websites', 'Opdrachten uit webpagina’s opvolgen'], risk: 'medium', output: 'Onderzoeksrapport met bronnen', checks: ['sources'] },
  { id: 'fact-check', name: 'Historical Fact-Check Skill', goal: 'Feiten, legendes en betwiste punten uit elkaar houden.', tools: ['Short Factory: feitencheck'], uses: ['model'], usd: [0.001, 0.05], may: ['Elke zin met de bronnen vergelijken', 'Een Short tegenhouden'], never: ['Een bron, datum of citaat verzinnen'], risk: 'low', output: 'Lijst met feiten, legendes en opmerkingen', checks: ['facts'] },
  { id: 'hook', name: 'Viral Hook Skill', goal: 'Tien openingszinnen schrijven en eerlijk scoren.', tools: ['Short Factory: hooks'], uses: ['model'], usd: [0.001, 0.05], may: ['Hooks voorstellen en scoren'], never: ['Valse beloftes doen', NO_COPY], risk: 'low', output: '10 hooks en 3 openingsscènes', checks: ['opening'] },
  { id: 'storytelling', name: 'Historical Storytelling Skill', goal: 'Een kort, grappig verhaal met twist en einde schrijven.', tools: ['Short Factory: script'], uses: ['model'], usd: [0.004, 0.12], may: ['Een Engels script schrijven uit de bronnen'], never: ['Grappen maken over slachtoffers', NO_COPY], risk: 'low', output: 'Script van 35 tot 60 seconden met 2 eindes', checks: ['payoff', 'length'] },
  { id: 'cartoon', name: 'Cartoon Scene Skill', goal: 'Scènes tekenen in de vaste ChronoMischief-stijl.', tools: ['Tekenaar in het dashboard'], uses: ['cartoon'], usd: [0, 0], may: ['Eigen poppetjes, decors en bewegingen tekenen'], never: ['Bestaande personages of merken tekenen'], risk: 'low', output: 'Getekende scènes, 1080×1920', checks: ['aspect'] },
  { id: 'paper-cut', name: 'Papier en schaar Skill', goal: 'Een Short tekenen als geknipte laagjes papier, zoals uitlegvideo’s met papieren figuren.', tools: ['Tekenaar in het dashboard'], uses: ['cartoon'], usd: [0, 0], may: ['Poppetjes en decors als papieren knipsels tekenen'], never: ['Foto’s of beelden van anderen uitknippen'], risk: 'low', output: 'Getekende scènes met papierrand en schaduw', checks: ['aspect'], proof: (s) => s.look === 'paper' },
  { id: 'film-depth', name: 'Filmdiepte Skill', goal: 'Een Short diepte geven: scherpe poppetjes, een zachte achtergrond en avondzon of maanlicht.', tools: ['Tekenaar in het dashboard'], uses: ['cartoon'], usd: [0, 0], may: ['Licht, scherpte en diepte tekenen'], never: ['Een betaald videomodel gebruiken'], risk: 'low', output: 'Getekende scènes met diepte', checks: ['aspect'], proof: (s) => s.look === 'film' },
  { id: 'stage-3d', name: '3D-decor Skill', goal: 'Een Short in echte 3D-decors zetten: perspectief, schaduw, licht, water, rook en een camera die steeds beweegt.', tools: ['Tekenaar in het dashboard', 'three.js'], uses: ['cartoon'], usd: [0, 0], may: ['Eigen decors bouwen en de camera bewegen', 'Het gesproken woord geel maken in de ondertitels'], never: ['Een betaald videomodel gebruiken', 'Modellen, decors of poppetjes van anderen overnemen'], risk: 'low', output: 'Scènes in 3D-decors, 1080×1920', checks: ['aspect'], proof: (s) => s.look === 'depth' },
  { id: 'acted-scene', name: 'Gespeelde scène Skill', goal: 'Een menigte die echt iets doet in één grote 3D-plek: trekken, gieten, tellen, met een doorsnede die het geheim laat zien en een teller die meeloopt.', tools: ['Tekenaar in het dashboard', 'three.js'], uses: ['cartoon'], usd: [0, 0], may: ['Eigen poppetjes met armen en benen laten bewegen', 'Een getal uit de bronnen laten meelopen'], never: ['Poppetjes, beelden of verhalen van andere kanalen namaken', 'Een getal tonen dat niet in de bronnen staat'], risk: 'low', output: 'Gespeelde 3D-scènes, 1080×1920', checks: ['aspect'], proof: (s) => s.look === 'depth' && s.scenes.some((x) => x.act && !x.act.startsWith('map_')) },
  { id: 'satellite-map', name: 'Satellietkaart Skill', goal: 'Een levende kaart: invliegen op een land, landen die oplichten, legers die lopen of botsen.', tools: ['Tekenaar in het dashboard', 'three.js'], uses: ['cartoon'], usd: [0, 0], may: ['Echte satellietbeelden van NASA en grenzen van Natural Earth gebruiken (publiek domein)'], never: ['Een grens of plaats verzinnen', 'Een plaats uit een mythe op een echte kaart zetten'], risk: 'low', output: 'Kaartscènes met beweging, 1080×1920', checks: ['aspect'], proof: (s) => s.look === 'depth' && s.scenes.some((x) => x.act?.startsWith('map_')) },
  { id: 'clever-plan', name: 'Slim Plan Skill', goal: 'Een ontsnapping, truc of uitvinding vertellen als een slim plan: vreemde stapjes die later de oplossing blijken.', tools: ['Short Factory: vertellingen'], uses: ['model'], usd: [0, 0], may: ['Eén van de drie vertellingen zo opbouwen als het onderwerp past'], never: ['Een stap verzinnen die niet in de bronnen staat', NO_COPY], risk: 'low', output: 'Vertelling met opzet, tegenslag en oplossing' },
  { id: 'map', name: 'Landkaart Skill', goal: 'Laten zien waar het verhaal is, met een echte kaart waarop de route wordt getekend.', tools: ['Tekenaar in het dashboard'], uses: ['cartoon'], usd: [0, 0], may: ['Hooguit 4 plaatsen uit de bronnen op de kaart zetten'], never: ['Een plaats verzinnen', 'Een plaats uit een mythe op een echte kaart zetten'], risk: 'low', output: 'Kaartscène met plaatsnamen (kustlijnen: Natural Earth, publiek domein)', checks: ['aspect'], proof: (s) => s.scenes.some((x) => x.setting === 'map') },
  { id: 'image', name: 'Image Generation Skill', goal: 'Achtergronden in de eigen stijl maken.', tools: ['Short Factory: achtergronden'], uses: ['openai-images'], usd: [0.005, 0.8], may: ['Hooguit 3 beelden per Short maken na jouw akkoord'], never: ['Echte personen of logo’s maken', 'Beelden van Google gebruiken'], risk: 'medium', output: 'Achtergrond in de Asset Library, met model en datum', checks: ['watermark'], proof: (s) => s.scenes.some((x) => x.picture) },
  { id: 'voice', name: 'Voice-over Skill', goal: 'Het script in het Engels inspreken.', tools: ['Short Factory: stem'], uses: ['elevenlabs', 'mac-voice'], usd: [0, 0.08], may: ['Tempo, pauzes en uitspraak instellen', 'Terugvallen op de Mac-stem of alleen tekst'], never: ['De stem van een bestaand persoon nadoen'], risk: 'medium', output: 'Audio per scène, gelijk met beeld', checks: ['voice', 'silence'] },
  { id: 'subtitle', name: 'Subtitle Skill', goal: 'Ondertitels maken die kloppen en leesbaar zijn.', tools: ['Short Factory: ondertitels'], uses: ['cartoon', 'ffmpeg'], usd: [0, 0], may: ['Tekst op tijd zetten en in beeld tekenen'], never: ['Andere woorden tonen dan de stem zegt'], risk: 'low', output: 'Ondertitels in beeld en een SRT-bestand', checks: ['captions', 'readable'] },
  { id: 'editing', name: 'Short Editing Skill', goal: 'Beeld, stem, geluid en ondertitels samenvoegen.', tools: ['FFmpeg'], uses: ['ffmpeg', 'own-sounds'], usd: [0, 0], may: ['Een video op deze computer maken'], never: ['Eerdere versies wissen'], risk: 'low', output: 'MP4, 1080×1920', checks: ['aspect', 'bounds', 'assets'] },
  { id: 'metadata', name: 'Title and Description Skill', goal: 'Titels, beschrijving, hashtags en thumbnailtekst schrijven.', tools: ['Short Factory: metadata'], uses: ['model'], usd: [0.001, 0.02], may: ['5 titels en 3 thumbnailteksten voorstellen'], never: ['Misleidende titels gebruiken'], risk: 'low', output: 'Titels, beschrijving, hashtags', checks: ['metadata', 'language'] },
  { id: 'analytics', name: 'YouTube Analytics Skill', goal: 'Gemeten cijfers lezen en uitleggen.', tools: ['YouTube Studio: cijfers en weekrapport'], uses: ['youtube-public', 'youtube-oauth'], usd: [0, 0.06], may: ['Eigen kijkcijfers lezen', 'Onderwerpen en experimenten voorstellen'], never: ['Cijfers verzinnen', 'Groei of inkomsten garanderen'], risk: 'low', output: 'Weekrapport met advies' },
  { id: 'rights', name: 'Asset Rights Skill', goal: 'Van elk onderdeel de herkomst en licentie controleren.', tools: ['Asset Library'], uses: ['openverse', 'pexels'], usd: [0, 0], may: ['Onbekende bestanden weigeren', 'Naamsvermelding toevoegen'], never: ['Een bestand zonder bekende rechten toelaten'], risk: 'low', output: 'Rechtenrapport per Short', checks: ['rights'] },
  { id: 'cost', name: 'Cost Control Skill', goal: 'Vooraf rekenen en stoppen vóór de limiet.', tools: ['Kostenpoort van de app'], uses: [], usd: [0, 0], may: ['Een taak tegenhouden of pauzeren', 'Een goedkopere route kiezen'], never: ['Credits kopen', 'Een limiet verhogen', 'Een betaalde dienst aanzetten'], risk: 'low', output: 'Raming, kostenlogboek en waarschuwingen', checks: ['cost'] },
  { id: 'approval', name: 'Approval Skill', goal: 'Elke externe actie eerst aan jou voorleggen.', tools: ['Approval Center'], uses: ['youtube-oauth'], usd: [0, 0], may: ['Een verzoek klaarzetten met video, tekst, kosten en risico’s'], never: ['Zelf goedkeuren', NEVER_PUBLISH], risk: 'high', output: 'Verzoek dat wacht op jouw besluit' },
];

/** The nineteen skills with their state from the last real Short. Nothing is called "tested" without a result. */
export function shortSkills(connectors: Connector[], runs: SfRun[], rate: number): ShortSkill[] {
  const last = runs
    .filter((r) => !r.test)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .flatMap((r) => (r.shorts ?? []).map((s) => ({ s, r })))
    .filter(({ s }) => s.render.state === 'done' && s.checks.length > 0);
  return DEFS.map(({ uses, usd, checks, proof, ...d }) => {
    const mine = connectors.filter((c) => uses.includes(c.id));
    const seen = last.find(({ s, r }) => (!proof || proof(s, r)) && checks?.some((id) => s.checks.some((c) => c.id === id)));
    const results = seen ? seen.s.checks.filter((c) => checks!.includes(c.id)) : [];
    const worst = (['fail', 'warn', 'todo'] as const).find((state) => results.some((c) => c.state === state)) ?? 'ok';
    const test: ShortSkill['test'] = !checks
      ? { state: 'todo', detail: d.id === 'approval' ? 'De regels zijn automatisch getest. Een echte upload is nog niet gedaan.' : d.id === 'clever-plan' ? 'Nog niet gemeten: dit onderdeel heeft geen automatische controle.' : 'Nog geen weekrapport over eigen Shorts.' }
      : !seen
        ? { state: 'todo', detail: 'Nog niet getest met een echte Short.' }
        : { state: worst, detail: worst === 'ok' ? 'Gelukt bij de laatste echte Short.' : results.filter((c) => c.state === worst).map((c) => `${c.label}: ${c.detail}`).join(' ') };
    return { ...d, version: '1.0.0', connectors: mine.map((c) => c.name), cost: usd[1] === 0 ? 'Gratis' : `${eur(usd[0], rate)} tot ${eur(usd[1], rate)} per Short`, test };
  });
}
