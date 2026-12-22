import type { SfFigure, SfIdea, SfScene, SfSource } from '@sbos/types';

/**
 * The test order: ready-made example text (DEMO DATA), so the whole workflow can be tried without a model, a web
 * search or costs. The events are real; the pages below are where you can read about them. Nothing is looked up.
 */
type Fig = [SfFigure['role'], SfFigure['expression'], SfFigure['action'], SfFigure['side'], SfFigure['prop']?];
const scene = (line: string, text: string, visual: string, setting: SfScene['setting'], camera: SfScene['camera'], sfx: SfScene['sfx'], ...figs: Fig[]): SfScene => ({
  line,
  text,
  visual,
  setting,
  camera,
  sfx,
  figures: figs.map(([role, expression, action, side, prop]) => ({ role, expression, action, side, prop: prop ?? 'none' })),
});

export interface DemoShort {
  titles: string[];
  hooks: { text: string; score: number; why: string }[];
  scenes: SfScene[];
  descriptions: string[];
  hashtags: string[];
  thumbnailText: string;
  why: string;
  source: number;
}

export const DEMO_SOURCES: SfSource[] = [
  { title: 'War of the Bucket (Wikipedia)', url: 'https://en.wikipedia.org/wiki/War_of_the_Bucket', strength: 'reference' },
  { title: 'Cadaver Synod (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Cadaver_Synod', strength: 'reference' },
  { title: 'Animal trial (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Animal_trial', strength: 'reference' },
  { title: 'Erfurt latrine disaster (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Erfurt_latrine_disaster', strength: 'reference' },
];

export const DEMO_SHORTS: DemoShort[] = [
  {
    titles: ['De oorlog om een emmer (echt gebeurd)', 'Duizenden soldaten vochten… en dan die emmer', '1325: de domste trofee ooit', 'Waarom Modena een emmer bewaart', 'Deze emmer overleefde een oorlog'],
    hooks: [
      { text: 'Deze houten emmer werd de beroemdste oorlogsbuit van Italië.', score: 88, why: 'Een gewoon ding met een absurd grote status: je wilt weten waarom.' },
      { text: 'Stel je voor: je wint een oorlog en neemt een emmer mee.', score: 82, why: 'Zet de kijker zelf in de scène.' },
      { text: 'Twee steden, duizenden soldaten en één emmer.', score: 79, why: 'Kort contrast, maar iets minder verrassend.' },
    ],
    scenes: [
      scene('', '1 EMMER', 'Een ridder houdt trots een emmer omhoog.', 'castle', 'zoom_in', 'sting', ['knight', 'smug', 'jump', 'center', 'bucket']),
      scene('Italië, dertienhonderdvijfentwintig. Bologna en Modena kunnen elkaar niet uitstaan.', 'ITALIË, 1325', 'Twee stadsbewoners schreeuwen naar elkaar.', 'village', 'pan_right', 'pop', ['merchant', 'angry', 'point', 'left'], ['peasant', 'angry', 'fight', 'right']),
      scene('De ene stad steunt de paus, de andere de keizer. Gezellig is anders.', 'PAUS OF KEIZER?', 'Een monnik en een koning kijken elkaar boos aan.', 'church', 'static', 'bell', ['monk', 'angry', 'point', 'left', 'scroll'], ['king', 'smug', 'idle', 'right']),
      scene('Bij Zappolino botsen de legers. Bologna heeft veel meer soldaten.', 'SLAG BIJ ZAPPOLINO', 'Soldaten rennen op elkaar af.', 'battlefield', 'shake', 'drum', ['soldier', 'angry', 'run', 'left', 'sword'], ['knight', 'scared', 'fight', 'right', 'sword']),
      scene('En toch wint Modena! Bologna rent in paniek helemaal terug naar huis.', 'OEPS', 'De verliezer rent in paniek weg, de winnaar danst.', 'battlefield', 'pan_left', 'whoosh', ['soldier', 'scared', 'panic', 'left'], ['knight', 'happy', 'dance', 'right']),
      scene('Voor de stadspoort pakken de winnaars een emmer uit een waterput. Als aandenken.', 'SOUVENIR!', 'Een soldaat sluipt weg met de emmer.', 'castle', 'zoom_in', 'splash', ['soldier', 'smug', 'walk', 'center', 'bucket']),
      scene('Later ging het verhaal dat de hele oorlog om die emmer begon. Dat klopt waarschijnlijk niet.', 'MYTHE!', 'Een geleerde schudt zijn hoofd bij een boek.', 'laboratory', 'static', 'boing', ['scholar', 'confused', 'think', 'left', 'book'], ['jester', 'happy', 'laugh', 'right']),
      scene('Maar Modena bewaart nog altijd een oude houten emmer. Zou jij hem na al die jaren teruggeven?', 'TERUGGEVEN?', 'De ridder knuffelt de emmer, de burger smeekt.', 'street', 'zoom_out', 'pop', ['knight', 'smug', 'idle', 'left', 'bucket'], ['merchant', 'sad', 'wave', 'right']),
    ],
    descriptions: [
      'In 1325 won Modena van Bologna en nam een emmer mee. Hoe een houten emmer beroemder werd dan de oorlog zelf.',
      'Een oorlog, een waterput en de vreemdste trofee van Italië. Zou jij de emmer teruggeven?',
      'De slag bij Zappolino in minder dan een minuut, met emmer.',
    ],
    hashtags: ['#geschiedenis', '#middeleeuwen', '#shorts', '#grappig', '#italie'],
    thumbnailText: 'OORLOG OM DIT?',
    why: 'Titel en hook noemen allebei het gekste detail: de emmer. De mythe wordt in de video eerlijk rechtgezet.',
    source: 1,
  },
  {
    titles: ['De dode paus die terecht moest staan', '897: een rechtszaak tegen een lijk', 'De vreemdste rechtszaak uit de middeleeuwen', 'Schuldig! (hij was al maanden dood)', 'Deze paus werd na zijn dood aangeklaagd'],
    hooks: [
      { text: 'Deze man moest naar de rechter. Klein probleem: hij was al maanden dood.', score: 93, why: 'De omslag in de tweede zin maakt meteen nieuwsgierig.' },
      { text: 'Hoe verdedig je jezelf als je dood bent?', score: 85, why: 'Een vraag waar iedereen het antwoord op wil.' },
      { text: 'De gekste rechtszaak ooit had een lijk als verdachte.', score: 81, why: 'Duidelijk, maar geeft de grap al weg.' },
    ],
    scenes: [
      scene('', 'VERDACHTE: DOOD', 'Een dode paus met kruisjes als ogen staat voor de rechter.', 'courtroom', 'zoom_in', 'sting', ['pope', 'dizzy', 'idle', 'center']),
      scene('Rome, het jaar achthonderdzevenennegentig. Paus Stefanus is woedend op zijn voorganger.', 'ROME, 897', 'De paus loopt rood aan van woede.', 'rome', 'pan_right', 'pop', ['pope', 'angry', 'panic', 'center', 'scroll']),
      scene('Die voorganger heet Formosus. Stefanus laat hem gewoon weer opgraven.', 'OPGRAVEN?!', 'Een knecht met fakkel schrikt zich rot.', 'dungeon', 'shake', 'thud', ['peasant', 'shocked', 'panic', 'left', 'torch'], ['pope', 'smug', 'point', 'right']),
      scene('Het lichaam krijgt pauselijke kleren aan en wordt op een troon gezet.', 'NETJES AANGEKLEED', 'De dode paus wiebelt voor de troon.', 'throne_room', 'zoom_in', 'boing', ['pope', 'dizzy', 'idle', 'center']),
      scene('Stefanus schreeuwt zijn vragen. Een bange diaken moet namens de dode antwoorden.', 'EH… GEEN COMMENTAAR', 'De aanklager wijst, de diaken bibbert.', 'courtroom', 'pan_left', 'drum', ['judge', 'angry', 'point', 'left'], ['monk', 'scared', 'talk', 'right']),
      scene('Het oordeel? Schuldig, natuurlijk. Zijn lichaam eindigt in de rivier de Tiber.', 'SCHULDIG!', 'De rechter slaat, iets plonst in het water.', 'sea', 'static', 'splash', ['judge', 'smug', 'jump', 'center', 'scroll']),
      scene('Maar het volk vindt dit veel te ver gaan. Nog hetzelfde jaar belandt Stefanus zelf in de cel.', 'KARMA', 'Stefanus zit beteuterd in een kelder.', 'dungeon', 'zoom_out', 'thud', ['pope', 'sad', 'idle', 'left'], ['soldier', 'happy', 'laugh', 'right']),
      scene('Later werd het hele proces ongeldig verklaard. Beter laat dan nooit, toch?', 'OEPS, FOUTJE', 'Een geleerde haalt zijn schouders op.', 'church', 'static', 'bell', ['scholar', 'confused', 'wave', 'center', 'book']),
    ],
    descriptions: [
      'In 897 stond paus Formosus terecht. Hij was toen al maanden dood. Dit is de Kadaversynode.',
      'Een troon, een aanklager en een verdachte die niets terugzei: de vreemdste rechtszaak van de middeleeuwen.',
      'Kun je na je dood nog schuldig zijn? In Rome dachten ze in 897 van wel.',
    ],
    hashtags: ['#geschiedenis', '#middeleeuwen', '#shorts', '#rome', '#vreemdefeiten'],
    thumbnailText: 'SCHULDIG… MAAR DOOD',
    why: 'De hook draait om één onmogelijk detail. De titel belooft precies wat de video laat zien.',
    source: 2,
  },
  {
    titles: ['De haan die terechtstond voor een ei', '1474: een haan voor de rechter', 'Deze haan legde een ei en kreeg straf', 'Het gevaarlijkste ei uit de middeleeuwen', 'Haan. Ei. Rechtszaak.'],
    hooks: [
      { text: 'Een haan legt een ei. De stad roept meteen de rechter erbij.', score: 90, why: 'Twee korte zinnen, twee keer verbazing.' },
      { text: 'Dit ei maakte een hele stad bang.', score: 84, why: 'Klein ding, groot gevolg.' },
      { text: 'Kan een kip de wet overtreden? In 1474 wel.', score: 80, why: 'Leuke vraag, maar een haan is net iets anders.' },
    ],
    scenes: [
      scene('', 'EEN HAAN. EEN EI.', 'Een haan kijkt geschrokken naar zichzelf.', 'village', 'zoom_in', 'pop', ['chicken', 'shocked', 'jump', 'center']),
      scene('Bazel, veertienhonderdvierenzeventig. Voor ons een raar verhaal, voor hen een ramp.', 'BAZEL, 1474', 'Bewoners rennen in paniek rond.', 'market', 'pan_right', 'bell', ['peasant', 'scared', 'panic', 'left'], ['merchant', 'shocked', 'run', 'right']),
      scene('Want uit een hanenei kon volgens het volksgeloof een basilisk komen.', 'BASILISK?!', 'Een geleerde leest bibberend voor.', 'laboratory', 'zoom_in', 'sting', ['scholar', 'scared', 'point', 'center', 'book']),
      scene('Dat is een monster dat je met één blik kan doden. Handig is anders.', 'NIET AANKIJKEN', 'Een ridder houdt zijn hoofd vast.', 'dungeon', 'shake', 'drum', ['knight', 'scared', 'panic', 'left', 'sword'], ['chicken', 'confused', 'idle', 'right']),
      scene('Dus komt er een echte rechtszaak. Met een haan als verdachte.', 'DE VERDACHTE', 'De haan staat voor een strenge rechter.', 'courtroom', 'pan_left', 'thud', ['judge', 'angry', 'point', 'left', 'scroll'], ['chicken', 'scared', 'idle', 'right']),
      scene('De verdediging probeert het nog: de haan deed het toch niet expres? En van een afspraak met de duivel is niets gebleken.', 'NIET EXPRES!', 'De advocaat zwaait met zijn armen.', 'courtroom', 'static', 'boing', ['scholar', 'happy', 'talk', 'left', 'scroll'], ['judge', 'confused', 'think', 'right']),
      scene('Het helpt niet. Haan en ei worden allebei veroordeeld tot de brandstapel.', 'SCHULDIG', 'De rechter blijft streng, de menigte juicht.', 'market', 'zoom_out', 'drum', ['judge', 'smug', 'idle', 'left'], ['peasant', 'happy', 'jump', 'right', 'torch']),
      scene('Waarschijnlijk was het gewoon een kip die op een haan leek. Dus eigenlijk stond de verkeerde vogel terecht. Sorry, kip.', 'SORRY, KIP', 'Een kip kijkt boos in de camera.', 'village', 'zoom_in', 'pop', ['chicken', 'angry', 'idle', 'center']),
    ],
    descriptions: [
      'In 1474 werd in Bazel een haan berecht omdat hij een ei had gelegd. De angst: een basilisk.',
      'Dierenprocessen bestonden echt. Deze haan kreeg een rechter, een verdediging en een vonnis.',
      'Een ei, een haan en een hele stad in paniek. Middeleeuwse logica in minder dan een minuut.',
    ],
    hashtags: ['#geschiedenis', '#middeleeuwen', '#shorts', '#dieren', '#grappig'],
    thumbnailText: 'HAAN = SCHULDIG?',
    why: 'De hook is in één tel te begrijpen, ook zonder geluid. De titel herhaalt het raadsel zonder de afloop te verklappen.',
    source: 3,
  },
  {
    titles: ['De vergadering die in de beerput viel', '1184: de vloer die het niet hield', 'De smerigste ramp uit de middeleeuwen', 'Koning overleeft instortende vloer', 'Waarom je altijd bij het raam moet zitten'],
    hooks: [
      { text: 'Deze vergadering ging zó slecht dat de vloer het begaf.', score: 91, why: 'Iedereen kent slechte vergaderingen; dit is de overtreffende trap.' },
      { text: 'Waarom zat deze koning liever bij het raam? Het redde zijn leven.', score: 86, why: 'Een klein besluit met een groot gevolg.' },
      { text: 'Onder deze vloer zat iets waar je echt niet in wilt vallen.', score: 83, why: 'Spanning, met een vies vermoeden.' },
    ],
    scenes: [
      scene('', 'KRAAK…', 'Edellieden voelen de vloer trillen.', 'castle', 'shake', 'thud', ['king', 'shocked', 'fall', 'left'], ['queen', 'scared', 'panic', 'right']),
      scene('Erfurt, elfhonderdvierentachtig. Koning Hendrik wil een ruzie tussen twee machtige mannen oplossen.', 'ERFURT, 1184', 'De koning staat tussen twee ruziemakers.', 'throne_room', 'pan_right', 'bell', ['king', 'smug', 'talk', 'left', 'scroll'], ['merchant', 'angry', 'fight', 'right']),
      scene('Zijn edelen komen allemaal kijken, tot de zaal helemaal vol staat. En ze zijn niet bepaald licht.', 'VOLLE ZAAL', 'De zaal wordt steeds voller.', 'throne_room', 'zoom_out', 'drum', ['knight', 'happy', 'walk', 'left'], ['queen', 'smug', 'wave', 'right']),
      scene('Dan breekt de houten vloer. Bijna iedereen valt met veel kabaal naar beneden.', 'DAAR GAAN ZE', 'De edelen vallen met zwaaiende armen.', 'dungeon', 'shake', 'whoosh', ['knight', 'shocked', 'fall', 'left'], ['merchant', 'scared', 'fall', 'right']),
      scene('En onder het gebouw? Daar zit de beerput. Ja. Die beerput.', 'O NEE', 'Een boer knijpt zijn neus dicht.', 'dungeon', 'zoom_in', 'splash', ['peasant', 'dizzy', 'point', 'center']),
      scene('Rond de zestig mensen kwamen om, vertellen de kronieken. Een echte ramp dus.', 'ECHTE RAMP', 'Een monnik schrijft het somber op.', 'church', 'static', 'bell', ['monk', 'sad', 'think', 'center', 'book']),
      scene('De koning overleefde het. Hij zat in een stenen nis, bij het raam.', 'BESTE PLEK', 'De koning zit veilig in zijn nis.', 'castle', 'zoom_in', 'pop', ['king', 'shocked', 'idle', 'center']),
      scene('De les van vandaag? Kies bij een vergadering altijd de plek bij het raam.', 'BIJ HET RAAM!', 'De koning zwaait opgelucht.', 'street', 'zoom_out', 'boing', ['king', 'happy', 'wave', 'left'], ['jester', 'happy', 'laugh', 'right']),
    ],
    descriptions: [
      'In 1184 stortte in Erfurt de vloer in tijdens een vergadering van de koning. Eronder zat de beerput.',
      'Koning Hendrik overleefde een van de smerigste rampen van de middeleeuwen, dankzij zijn zitplaats.',
      'Vergadering, volle zaal, houten vloer. Wat kan er misgaan?',
    ],
    hashtags: ['#geschiedenis', '#middeleeuwen', '#shorts', '#koning', '#vreemdefeiten'],
    thumbnailText: 'DE VLOER BRAK',
    why: 'De hook is herkenbaar voor iedereen met een baan. De titel is grappig, maar de video noemt de slachtoffers met respect.',
    source: 4,
  },
];

type S7 = [number, number, number, number, number, number, number];
const idea = (title: string, angle: string, s: S7, sources: number[]): Omit<SfIdea, 'id' | 'total'> => ({
  title,
  angle,
  scores: { curiosity: s[0], clarity: s[1], humor: s[2], visual: s[3], reliability: s[4], shortFit: s[5], copyrightRisk: s[6] },
  sources,
});

/** The first four match DEMO_SHORTS by position. */
export const DEMO_IDEAS: Omit<SfIdea, 'id' | 'total'>[] = [
  idea('De oorlogsemmer van Modena', 'Een trofee die beroemder werd dan de oorlog', [5, 5, 5, 5, 4, 5, 1], [1]),
  idea('De dode paus voor de rechter', 'Een rechtszaak waarin de verdachte niets terugzegt', [5, 5, 5, 5, 4, 5, 1], [2]),
  idea('De haan met het ei', 'Een stad in paniek om een ontbijtje', [5, 5, 5, 5, 4, 5, 1], [3]),
  idea('De vloer van Erfurt', 'De slechtste vergadering ooit', [5, 5, 4, 4, 4, 5, 1], [4]),
  idea('Dieren met een advocaat', 'Hoe een dierenproces verliep, stap voor stap', [4, 4, 4, 4, 4, 3, 1], [3]),
  idea('De slag bij Zappolino', 'Hoe de kleinste legermacht toch won', [3, 4, 3, 4, 4, 4, 1], [1]),
  idea('Wie was Formosus?', 'Het leven van de paus vóór het proces', [3, 3, 2, 3, 4, 3, 1], [2]),
  idea('Wat is een basilisk?', 'Het monster uit een hanenei', [4, 4, 4, 5, 3, 4, 1], [3]),
  idea('Waarom beerputten onder zalen zaten', 'Middeleeuwse bouwkunst met een luchtje', [4, 4, 4, 3, 3, 4, 1], [4]),
  idea('De diaken die voor een lijk moest praten', 'De ergste baan van het jaar 897', [4, 4, 5, 4, 3, 4, 1], [2]),
];
