import {
  SF_CONFIRM,
  SF_CRITERIA,
  SF_GRIP_CRITERIA,
  SF_HEIGHT,
  SF_HOOK_CRITERIA,
  SF_MAX_SEC,
  SF_MIN_SEC,
  SF_MIN_SOURCES,
  SF_RISKS,
  SF_SERIES,
  SF_WIDTH,
  commercialUse,
  type Asset,
  type SfCheck,
  type SfGrip,
  type SfMarket,
  type SfOutlier,
  type SfOwnVideo,
  type SfSeries,
  type SfSeriesScore,
  type SfStudy,
  type SfTempo,
  type SfConfirm,
  type SfHook,
  type SfIdea,
  type SfLayer,
  type SfRight,
  type SfRun,
  type SfShort,
} from '@sbos/types';
import { overlap } from './youtubeFactory';

/** What the Short Factory can work out itself: scores, checks, rights and the points YouTube looks at. */

/** Funny first, but only with a source: ideaProblem drops an unreliable idea whatever its score. */
const IDEA_WEIGHT: Partial<Record<keyof SfIdea['scores'], number>> = { humor: 3, worldwide: 3, curiosity: 2, reliability: 2 };
const HOOK_WEIGHT: Partial<Record<keyof NonNullable<SfHook['scores']>, number>> = { humor: 2, curiosity: 2 };

/** 0–100 over the scores that are there, weighted. For risks a low number is good. */
export function ideaTotal(s: Partial<SfIdea['scores']>): number {
  let sum = 0;
  let max = 0;
  for (const c of SF_CRITERIA) {
    const v = s[c];
    if (v === undefined) continue;
    const weight = IDEA_WEIGHT[c] ?? 1;
    sum += (SF_RISKS.includes(c) ? 6 - v : v) * weight;
    max += 5 * weight;
  }
  return max ? Math.round((sum / max) * 100) : 0;
}

/** Why an idea may not be made, whatever its score. */
export function ideaProblem(i: Pick<SfIdea, 'scores' | 'sources'>): string | undefined {
  if (!i.sources.length) return 'Geen bron';
  if (i.scores.reliability < 3) return 'Te onzeker of het klopt';
  if (i.scores.copyrightRisk > 3) return 'Rechtenrisico te hoog';
  if (i.scores.monetizationRisk > 4) return 'Past waarschijnlijk niet bij de regels van YouTube';
  return undefined;
}

/** 0–100 over the seven hook scores; humour and curiosity count double. */
export function hookTotal(scores: NonNullable<SfHook['scores']>): number {
  const weight = (c: (typeof SF_HOOK_CRITERIA)[number]) => HOOK_WEIGHT[c] ?? 1;
  const max = SF_HOOK_CRITERIA.reduce((n, c) => n + 5 * weight(c), 0);
  return Math.round((SF_HOOK_CRITERIA.reduce((n, c) => n + scores[c] * weight(c), 0) / max) * 100);
}

export const tempoText = (t: SfTempo): string => {
  const speed = (n: number) => n.toFixed(1).replace('.', ',');
  if (t.factor <= 1) return `${t.chosen ? 'Door jou op normaal gezet' : 'Versnellen is niet nodig'}: ${speed(t.from)} woorden per seconde.`;
  return `${t.chosen ? 'Door jou' : 'Automatisch'} ${Math.round((t.factor - 1) * 100)}% versneld: van ${speed(t.from)} naar ${speed(t.to)} woorden per seconde.`;
};

/** 0–100; being clear, the first line, the tension and the surprise count double. */
export function gripTotal(s: NonNullable<SfGrip['scores']>): number {
  const weight = (k: (typeof SF_GRIP_CRITERIA)[number]) => (k === 'stakes' || k === 'humor' ? 1 : 2);
  return Math.round((SF_GRIP_CRITERIA.reduce((n, k) => n + (s[k] ?? 3) * weight(k), 0) / SF_GRIP_CRITERIA.reduce((n, k) => n + 5 * weight(k), 0)) * 100);
}
export const GRIP_GOOD = 70;
/** One bad link lets people go, however good the rest is. */
export const isWeak = (s: NonNullable<SfGrip['scores']>): boolean => gripTotal(s) < GRIP_GOOD || (s.clarity ?? 4) < 4 || s.hook < 4 || s.tension < 3 || s.payoff < 3;

const HISTORIC = /\b(histor\w*|medieval|middle ages|ancient|victorian|kings?|queens?|emperors?|pharaohs?|popes?|knights?|vikings?|pirates?|sailors?|romans?|rome|egypt\w*|castles?|napoleon\w*|century|1[0-9]{3})\b/i;
const OTHER = /roblox|minecraft|miku|gacha|anime|\bkids\b|kahani|hindi|nursery|bollywood|reaction|trailer/i;
/** A broad search also returns games and children's stories: only English titles about history teach something here. */
export function historyShorts(videos: SfMarket['videos']): SfMarket['videos'] {
  const seen = new Set<string>();
  return videos.filter((v) => HISTORIC.test(v.title) && !OTHER.test(v.title) && !/[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}\p{M}\p{Cf}]/u.test(v.title) && (v.seconds ?? 60) <= 90 && !seen.has(v.id) && !!seen.add(v.id));
}

/** Channels with drawn history or true stories, small and large, chosen on 23 December 2026. Only public titles and numbers are read. */
export const STUDY_CHANNELS = ['UC-9LEzn38mjOFwdDJABTLhw', 'UCLQLU_8A2AJ4N1gnmSif4YA', 'UC-38JI0OlEmUmtHFqTH2Lqg', 'UCCODtTcd5M1JavPCOr_Uydg', 'UCLjooAUFeibnAfuTcQ3KWIA', 'UCL3rV5PZK_5UYAwmwvyuSqw', 'UCjFilePYOT8stDzOJHfM2UA', 'UC6SMANr0NH7I8wsHGkF-oKw', 'UCoZd78hRUdxxsuGiABuHF_A', 'UCbEzjODN1hfNlCkSdYTYt1g', 'UCJfX3mIPduoHBCh10BpXYsA', 'UCQ_hFsYjyFx_AKO1_uhmIyQ', 'UCNbIrZujPFPbOMJh3_j09sg', 'UC8A5Lj_HMspOWxWYjzmEBqA'];

/** Seen on 23 December 2026 in 731 Shorts of 16 channels and the first eight seconds of eight of them. */
export const OPENING_RULES: { rule: string; proof: string; en: string }[] = [
  { rule: 'Het eerste beeld toont al iets vreemds of gevaarlijks, met een voorwerp dat je herkent.', proof: 'Een hand boven een kokende ketel: 2,4 miljoen views op een kanaal met 2.060 abonnees. Een postbode die over een steen struikelt, van hetzelfde kanaal: 1.144.', en: 'The very first picture already shows the strange or dangerous act itself, with one object everybody recognises (a boiling cauldron, a hat being cut open). Something harmless, or people who only stand and talk, makes viewers swipe.' },
  { rule: 'De eerste zin zegt wat er gebeurt, met een werkwoord. Geen jaartal, plaats of inleiding vooraf.', proof: '“She cut the top off her hat”: 7,5 miljoen views, 160 keer zoveel als normaal op dat kanaal.', en: 'The first sentence tells what somebody does or has to do, with a strong verb, in the present. Never start with a year, a place, a name nobody knows or an introduction; those come second.' },
  { rule: 'Wat de zin zegt, zie je op hetzelfde moment.', proof: 'Bij de bekeken toppers hoort elk beeld bij het woord dat je hoort.', en: 'Everything the first sentence names is visible at that moment. If it cannot be drawn with the words in the list, choose another first sentence.' },
  { rule: 'Het beeld verandert snel: bij jou nu na 1,2 seconde.', proof: 'Bij vijf van de zes bekeken toppers verandert het beeld binnen 2,6 seconden. Een Short die ruim drie seconden stilstond, haalde een zesde van normaal.', en: 'Within three seconds there is a second surprise: the person who demands it, what it costs, or an absurd detail.' },
  { rule: 'Verklap het einde niet.', proof: 'De misser met de postbode laat na drie seconden al het eindresultaat zien.', en: 'Never show or tell the outcome in the opening. The viewer has to wonder: how does this end?' },
  { rule: 'Kies iemand of iets dat iedereen kent.', proof: 'Titels met een bekende naam, land of oorlog deden het 1,3 keer zo goed als normaal. De vorm van de titel (vraag, “Why”, getal) maakte bijna niets uit.', en: 'Prefer a person, country or war everybody knows. The form of the title (question, "why", a number) hardly matters, the subject does.' },
];

/** How three very big Shorts are built, studied on 23 December 2026. Only the way of building; never their story, figures or pictures. */
export const BUILD_RULES: { rule: string; proof: string; en: string }[] = [
  { rule: 'Eén vraag, en de hele Short werkt naar dat ene antwoord toe.', proof: 'Een Short over één samoerai die alles kan doorsnijden: 9,4 miljoen views op een kanaal met 16.600 abonnees.', en: 'One question that the first ten seconds make unavoidable. Every scene is a step to that answer; everything else goes out.' },
  { rule: 'Laat het eerst twee keer mislukken, elke keer anders.', proof: 'In dezelfde Short proberen de smeden het scherper en zwaarder. Beide mislukken, en daarna wil je weten hoe het wel moet.', en: 'Before the answer come two visible attempts that fail, each in another way: too little, then too much. The viewer thinks along.' },
  { rule: 'Laat het geheim zien terwijl het gebeurt: een doorsnede, pijlen of een kaart die verandert.', proof: 'De bamboe van dichtbij met pijlen; een satellietkaart met legertjes: 16,5 miljoen views.', en: 'Show the secret while it happens, never as a talk: a cut through the thing, an arrow, a map that changes, a number that runs.' },
  { rule: 'Poppetjes doen iets met een echt voorwerp. Nooit alleen staan praten.', proof: 'Je eigen Trophy hield 19% vast; daar stonden de poppetjes vooral te praten.', en: 'In every scene the figures do something to a real object: pull, pour, cut, count. Nobody only stands and talks.' },
  { rule: 'Eén grote plek vol mensen, en een camera die erdoorheen reist.', proof: 'De les van Einstein speelt in één klaslokaal: 34,4 miljoen views.', en: 'One big place full of people that the viewer learns to know beats a new place in every scene. Come back to it, and let something in it change. This goes before the rule about three different places.' },
  { rule: 'Geen uitleg na de opening: in seconde 3 tot 8 gebeurt meteen het volgende.', proof: 'Gemeten op 25 december bij vijf Shorts, tussen seconde 4 en 8: Egypte verloor 27 punten en hield 69,6% vast, met een tweede zin die iets groters liet zien. Caesar, Soep, Kerst en het oorlogsschip begonnen daar met een naam, plaats of jaartal en verloren 36 tot 44 punten.', en: 'The second sentence is the next event, never an explanation of who somebody is, when it was or why. A name, a year or a reason only comes along inside something that happens. Never start it with a year or a place: make the strange picture from the first sentence bigger instead.' },
  { rule: 'Mik op 35 tot 42 seconden, hooguit 50 bij een groot verhaal.', proof: 'Van je Short van 42 seconden werd 69% bekeken, van die van 58 seconden ongeveer 50%. Drie Shorts is nog weinig bewijs. De toppers van 26 december duren 60 tot 75 seconden, maar op een groot verhaal.', en: 'Aim for 35 to 42 seconds, and at most 50 for a story with a real race in it. Take out every sentence the story survives without.' },
  { rule: 'Eén verhaal per Short.', proof: 'Dit is een keuze van ons, nog niet gemeten: de oude Nero-Short had twee verhalen en is daarom van de planning gehaald.', en: 'One event from start to finish. A second story about the same person is another Short.' },
  { rule: 'Laat de figuren zelf iets zeggen: korte, brutale woorden in een tekstballon, terwijl de verteller doorgaat.', proof: 'Bestudeerd op 24 december: in een Short over Rusland en Alaska (19,5 miljoen views, 40 keer zoveel als normaal op dat kanaal) maken de landen zelf ruzie, met maar ongeveer 50 woorden.', en: 'The figures talk back: one to four cheeky words in a bubble, that never repeat the narrator. Two people who want opposite things are better than one who explains.' },
  { rule: 'Zet iemand die iedereen kent tegenover iemand met niets, of tegenover een dier.', proof: 'Bestudeerd op 24 december: Alexander de Grote tegenover een dakloze filosoof haalde 69 keer zoveel views als normaal op dat kanaal.', en: 'Put a famous or powerful person against a nobody, an animal or a thing that does not listen. The powerful one loses.' },
  { rule: 'Iets reusachtigs beweegt door beeld in de eerste halve seconde, en iemand schrikt ervan.', proof: 'Bestudeerd op 24 december: "Why the Mayor Hated This Road" (11,5 miljoen views in 20 dagen) begint met een weg die als een rol door beeld dendert, met een trap en een knal.', en: 'The very first picture is already in the middle of something big that moves: it falls, rolls or crashes through the frame within half a second, somebody jumps, and then the camera flies back and shows the whole strange place.' },
  { rule: 'Begin met iemand die iets doet dat dom lijkt. Pas later blijkt het slim.', proof: 'In dezelfde Short maakt een man bochten in een weg over vlak land. Iedereen lacht hem uit, daarna wint juist hij. De uitleg komt pas na seconde 45.', en: 'Open with somebody doing something that looks stupid and is sure of it. Others laugh or complain. The reason comes late, in one short sentence that a child understands.' },
  { rule: 'De camera zwiept van plek naar plek, en elke 2 tot 3 seconden is er iets nieuws te zien.', proof: 'Dezelfde Short heeft bijna geen harde wissels: de camera draait met bewegingsonscherpte door naar de volgende plek en vliegt van dichtbij naar hoog in de lucht.', en: 'Never a still picture. Go from a face to high in the air and back, swing to the next place, and show something new every two or three seconds. One place seen from far, near and above counts as new.' },
  { rule: 'Laat één klein ding steeds terugkomen, en elke keer erger worden.', proof: 'De "noedel" en het gouden standbeeld komen in die Short telkens terug, tot de burgemeester er zelf doorheen rijdt.', en: 'One small funny thing or animal comes back at least three times and goes a step further each time. It takes part in the ending.' },
  { rule: 'Het laatste beeld is het eerste beeld opnieuw, zodat de Short rond loopt.', proof: 'Diezelfde Short eindigt met een nieuwe weg die uitrolt, precies zoals hij begon. Wie blijft kijken, kijkt ongemerkt nog een keer.', en: 'The last line is the surprise, and the last picture is the first picture happening again, from the same spot, so the Short runs in a circle. No goodbye.' },
  { rule: 'Eén gewone man doet iets geks met iets duurs. De titel begint met “Why he…”.', proof: 'Bestudeerd op 26 december: alle zes de bekeken toppers (2,4 tot 36,9 miljoen views) werken zo. Losse weetjes, zoals de dief van de Mona Lisa of de verkochte Eiffeltoren, bleven op dezelfde soort kanalen meestal onder de 35.000.', en: 'Choose a story where one stubborn nobody does something absurd to something valuable, on purpose, and turns out to be right. Prefer that to a loose funny fact. The title is that act: "Why He [did the absurd thing]".' },
  { rule: 'Zin twee begint met “You see,” en vertelt meteen wat er op het spel staat.', proof: 'Dezelfde zes Shorts: na de gekke daad volgt direct de race, het geld of het gevaar, nooit een jaartal of een naam.', en: 'The second sentence may start with "You see," and shows the danger or the prize in one picture: what is lost when this fails. No year, no place, no name.' },
  { rule: 'De baas wordt paars van woede, en de anderen lijken eerst te winnen.', proof: 'In de meeste van die zes Shorts komt dezelfde boze baas terug en loopt de concurrent voor, tot het plan ineens blijkt te kloppen.', en: 'One boss gets so angry that the face turns purple, with one short line in a bubble. The normal way seems to win first and then fails; only then the odd plan works.' },
  { rule: 'Open met iets wat expres verkeerd lijkt: “Hij bouwde een brug die te kort is. Expres.”', proof: 'Bestudeerd op 28 december: de brugvideo van You Change History heeft 15 miljoen views, terwijl dat kanaal 19.200 abonnees heeft en de meeste Shorts daar tussen 20.000 en 100.000 blijven. Dezelfde maker plaatst elke dag twee Shorts, rond 19:30 en 00:15 onze tijd. Niet elke video wordt groot, ook daar niet.', en: 'Open with something that looks like a mistake and is done on purpose, in one sentence of at most ten words. The viewer stays to hear why. Give the reason only in the last third.' },
  { rule: 'Zet een rivaal naast de held. Eerst wint de rivaal, iedereen lacht, en dan laat een proef zien wie gelijk had.', proof: 'Zo is de brugvideo gebouwd: baas moppert, krant lacht, de ander opent eerst, en op de heetste dag draait alles om. Bij The Job Nobody Wants in Japan (20 miljoen) ben “jij” de hoofdpersoon en verdwijnt je collega halverwege: een tweede vraag houdt je vast.', en: 'Give the hero a rival with the obvious solution. The rival wins first, the boss and the newspaper laugh, then one fair test shows who was right. Halfway, open a second question. Explain the idea in one plain sentence that people can repeat. When the people are made up but the science is real, the description says so.' },
  { rule: 'Een bekend weetje opnieuw vertellen blijft hangen. Vertel het vanuit “jij” of “jouw dier”.', proof: 'Bestudeerd op 28 december: tientallen Shorts over Wojtek de beer, postkatten en de hond van de Seine staan allemaal rond 1.200 views, net als de onze. Een kanaal dat elke keer een vraag over “your dog” stelt, zat bij 8 van de 16 Shorts boven de 180.000. Of dat bij ons ook werkt, wordt getest vanaf 1 januari.', en: 'A known fact told once more stays small. Ask a question about the life of the viewer ("Why does your dog...") and tell it to "you", from the eyes of the animal. Say what is proven, and call a theory a theory.' },
  { rule: 'Eerst lachen, dan een brok in de keel. Eindig met iets wat je aan iemand wilt doorsturen.', proof: 'Op 28 december was nog geen enkele Short van ons gedeeld, en er waren bijna geen reacties. De toppers over huisdieren eindigen met een klein gebaar van het dier.', en: 'Start funny and end warm: the last third shows one small thing that somebody does out of love. The last line makes the viewer think of one person or pet, or asks one question that everybody can answer in three words.' },
  { rule: 'Laag licht van opzij: lange schaduwen door het hele beeld, warme kleuren, geen grijze waas.', proof: 'Bestudeerd op 29 december: een maker die beelden van toppers opmeet, vond daar bijna drie keer zoveel schaduw als in vlakke Shorts. De tekencode doet dit sindsdien vanzelf in nieuwe Shorts. Of het meer kijkers vasthoudt, wordt getest met de honden-Shorts van 1 en 2 januari.', en: 'Think of the light in every place: a low sun or one window from the side, long shadows across the floor, one warm and one cool colour. Choose places where that light makes sense.' },
  { rule: 'Zakt de kijklijn in twee Shorts op hetzelfde soort moment? Maak daar één nieuwe regel van.', proof: 'Dit is een werkwijze, geen gemeten resultaat: uit de TikToks van 29 december. Eén losse Short kan toeval zijn. Een nieuwe regel gaat pas in nadat jij hem goedkeurt.', en: 'Look at where viewers left in our own earlier Shorts. When the same kind of moment lost them twice, leave that moment out or make it a new event.' },
  { rule: 'Eén keuze die iedereen raakt, ook te volgen zonder geluid. Een stem vertelt het in korte zinnen, met ondertiteling.', proof: 'Bestudeerd op 29 december: NEVER STOP (alle 38 Shorts boven 100.000 views), Sticky Stories (17 miljoen), Grit Club (8,6 miljoen) en Stick To It (4,8 miljoen) vertellen bijna zonder woorden. Zo volgt iemand uit elk land het. We bekeken alleen toppers, dus het is geen bewijs dat het altijd werkt. Een stem erbij is de keuze van de maker, op 29 december. Wij testen het vanaf die dag.', en: 'When the story allows, plan it so that the pictures are clear with the sound off: one choice between helping and walking on. The narrator adds short sentences, never describes what is already visible, and leaves pauses. At most six words on screen at a time. Never copy a story, a figure or the music of another channel.' },
  { rule: 'Eén lichte held in een grijze menigte, met zijn probleem boven zijn hoofd.', proof: 'In dezelfde toppers zie je in de eerste seconde om wie het gaat en wat er misgaat: een kleur, een teller of één woord boven het hoofd.', en: 'The hero is the only bright figure in a dark crowd, with one recurring colour. A label or a counter above the head shows the problem in the first second.' },
  { rule: 'Van donker naar licht: rond driekwart verandert één gebaar de hele wereld van kleur. Eindig met een vraag.', proof: 'Sticky Stories en Grit Club doen dit allebei, met een nieuw shot om de 2 à 3 seconden en aan het eind een vraag aan de kijker. Dat laatste geeft mensen een reden om te reageren.', en: 'First refuse the hero two or three times, each time worse. Around three quarters one small act of somebody with little turns the dark world bright and colourful. New shot every two to three seconds. The last picture asks the viewer one question that fits in three words of answer.' },
  { rule: 'Landen als echte dingen in één proef: op een weegschaal, onder water, door een gat. Zonder poppetjes.', proof: 'Bestudeerd op 29 december: World Ji Ke haalt gewoonlijk 2 miljoen views per Short, Geoberry 849.000, en een kanaal met 183 abonnees haalde 931.000 met landen die van een berg rollen. Losse kaartjes in een vast sjabloon en vlaggenraces bleven meestal onder de 1.500. We bekeken vooral toppers, dus het is geen bewijs dat het bij ons werkt. Wij testen het vanaf 29 december met zes Shorts.', en: 'A second kind of Short that may take turns with stories: countries as thick 3D plates with their flag, in a place that looks real, doing one physical experiment that a child understands in one sentence. Real numbers from a named source run along on screen. A new country every two seconds, and a winner or loser nobody expects. No figures. Always invent our own experiment; never repeat one of another channel.' },
  { rule: 'Laat de kijker zijn eigen land zoeken. De laatste zin is: “En dat van jou?”', proof: 'Bij de bekeken landen-toppers noemt bijna elke reactie het eigen land. Bij onze Shorts waren er tot nu toe bijna geen reacties. Of dit helpt, zien we na 48 uur: vergelijk met 1.200 views en 60% die blijft kijken.', en: 'In a Short about countries, show as many flags as possible in the first and the last picture, and end with one short question about the own country of the viewer ("So, is yours on the pile?"), so that people look again and answer. When a number depends on how you measure it, the description says so.' },
  { rule: 'Geen gaten in de stem: elke zin sluit meteen aan op de vorige. Langer dan 0,7 seconde stil is te lang.', proof: 'Gemeten op 29 december: tien nieuwe Shorts hadden tussen de zinnen vaak 1 tot 2 seconden stilte, één zelfs 3,3. De oudere Shorts bleven onder 0,7. De tien zijn opnieuw gemaakt zonder gaten. Of er nu meer mensen blijven kijken, moet nog blijken.', en: 'Leave no gaps in the narration: each line starts right after the one before, and the picture follows the voice instead of the voice waiting for the picture. No silence longer than 0.7 seconds, except where the story needs one short breath before the turn.' },
  { rule: 'Blijf tot seconde 8 bij hetzelfde ding als in de opening, en maak het groter. Niet terug naar vroeger.', proof: 'Gemeten op 29 december: bij de meeste Shorts haakt 25 tot 43% af tussen seconde 4 en 7, precies waar het verhaal terugspringt naar een jaartal, plaats of nieuw persoon. De lift verloor daar 14% en het ijs 18%: die bleven bij hetzelfde ding. Het is een verband, geen bewijs.', en: 'Until second eight, stay with the same object in the same place as the first sentence and make it bigger, fuller or more dangerous. No flashback, no year, no new place and no new person before that.' },
  { rule: 'Loopt één Short duidelijk beter? Maak binnen een dag een vervolg met hetzelfde ding, en doe wat kijkers in de reacties vragen.', proof: 'Gemeten op 30 december: de weegschaal met India haalde binnen een dag ongeveer 4.800 views en 76% bleef kijken, terwijl de meeste andere Shorts rond 1.200 stopten. Kijkers vroegen zelf om Rusland en China. De eerste twee vervolgen staan op 30 en 31 december om 20:00. Of een vervolg ook werkt, weten we pas na 48 uur.', en: 'When one of our own Shorts did clearly better than the rest, prefer a sequel over a new subject: the same object and place, one new question that viewers asked for in the comments, and a bigger ending. It must be a new story with new numbers, never the same Short again.' },
  { rule: 'Zet in het eerste beeld de vraag én alle deelnemers. Zonder geluid moet je meteen zien: wie tegen wie?', proof: 'Gemeten op 30 december om 13:01: India op de weegschaal houdt 77% vast. Het gat van Texas, waarbij je eerst moet begrijpen wat er gebeurt, hield in de eerste 1.000 views 60% vast. Twee Shorts naast elkaar is een vermoeden, geen bewijs.', en: 'The first picture shows the question as text and every contender at once, so a viewer without sound sees within one second who is up against whom. Never open with a statement that needs explaining, and never keep a contender off screen until later.' },
  { rule: 'Bedenk eerst drie verschillende opbouwen en kies dan pas. Het eerste idee is meestal het idee dat iedereen al heeft.', proof: 'Bestudeerd op 30 december bij Lemo Opuscar, een gratis verzameling van 99 filmstijlen. Het is een werkwijze van filmmakers, nog niet gemeten op ons kanaal.', en: 'Before writing, silently think of three different ways to build this story (for example a duel, a countdown, a journey) and take the one a viewer has seen least. The first idea is usually the cliché.' },
  { rule: 'Eén beeld dat je onthoudt, op het spannendste moment.', proof: 'Bestudeerd op 30 december bij Lemo Opuscar, een gratis verzameling van 99 filmstijlen. Bij ons is dat bijvoorbeeld het kleine Togo dat de weegschaal laat kantelen. Nog niet gemeten.', en: 'Plan one signature picture at the emotional peak: something that can only happen in animation, such as a country tipping a scale. It fills the screen, and nothing else happens at that moment.' },
  { rule: 'Alles wat je ziet bewegen, klinkt als het materiaal waarvan het is: hout, steen, water, metaal.', proof: 'Bestudeerd op 30 december bij Lemo Opuscar, een gratis verzameling van 99 filmstijlen. Daar telt geluid zwaarder dan mooi beeld. Of het bij ons meer kijkers vasthoudt, is nog niet gemeten.', en: 'Choose actions that make a clear sound of their own: a stone plate that lands, water that splashes, metal that creaks. Prefer something that falls, breaks or tips over something that only appears.' },
  { rule: 'Het onderwerp vult minstens een derde van de hoogte. Eén grap die je ook in het klein ziet, is beter dan drie kleine.', proof: 'Bestudeerd op 30 december bij Lemo Opuscar, een gratis verzameling van 99 filmstijlen. Een te klein onderwerp staat daar bovenaan de lijst met fouten. In een Short op een telefoon telt dat extra; nog niet gemeten.', en: 'At every key moment the subject fills at least a third of the picture height, with a clear outline and no clutter around it. One joke that reads at thumbnail size beats three small ones; if a picture needs explaining, take it out.' },
  { rule: 'Kies vaker een groot, trots land dan een verhaal uit de geschiedenis.', proof: 'Gemeten op 1 januari 2027: vier landen-Shorts haalden 16.000 tot 28.000 views, terwijl geschiedenis en verhalen bijna altijd rond 1.200 stopten. Niet elk land werkt: Rusland tegen Bangladesh bleef ook op 1.200 staan.', en: 'Strongly prefer a question about large, well-known countries over a story from history. Put a country with many proud viewers online (India, the USA, Indonesia, Pakistan) in the title and in the first picture.' },
  { rule: 'Zelfde wereld, steeds een andere proef. Nooit twee keer dezelfde opbouw achter elkaar.', proof: 'Op ons kanaal werkten drie verschillende vormen: de weegschaal (28.000), het gat (20.000) en iedereen in één land (16.000). YouTube wil geen reeks die steeds hetzelfde is. Sinds 1 januari wisselen we af met een bak die volloopt en een verhuizing.', en: 'Never use the same experiment twice in a row: switch between weighing, falling through a hole, filling up, covering and moving house. Same look, new action, new numbers.' },
  { rule: 'Reken elk getal in de stem na met precies de landen die dan in beeld staan.', proof: 'Op 1 januari telde een land in beeld nog mee, terwijl de stem een getal noemde zonder dat land. Het werd vóór het plaatsen gevonden.', en: 'Every total, difference and percentage in the narration must equal the sum of exactly the countries that are on screen at that moment. If one is swapped or removed, say so and recompute.' },
  { rule: 'Zoek elk idee eerst op YouTube op. Staat het er al een paar keer? Dan een ander idee.', proof: 'Op 1 januari 2027 bleken drie ideeën al te bestaan: hand in hand naar de maan, alle oceanen op één land en landen zo groot als hun bevolking. Veel van die video’s bleven tussen 1.000 en 12.000 views. Een land van nu tegen de hele wereld van vroeger vonden we in twee zoekopdrachten niet.', en: 'Assume that the obvious country ideas (holding hands to the Moon, every ocean on one country, countries sized by population) already exist many times over. Look for the angle only this channel has: time. Put a country of today against the past.' },
  { rule: 'Doel: 70% blijft kijken én 89% van de video wordt bekeken.', proof: 'Gemeten op 1 januari over alle openbare Shorts: de vier die op allebei zo hoog zaten, haalden 15.000 tot 28.000 views. Daaronder bleef bijna alles rond 1.200; alleen Nieuwjaar kwam met 67,5% op 6.600. Een video die loopt krijgt ook betere kijkers, dus het is een verband en geen bewijs.', en: 'Aim for a Short of 24 to 28 seconds in which every two seconds something changes, so that seven in ten viewers stay and nearly all of it is watched.' },
];

/** Five prompts the maker chose on 23 December 2026, fitted to a Short of 45 seconds: a payoff that is given away at once would end the story. */
export const GROWTH_PROMPTS: Record<'idea' | 'script' | 'hook' | 'cover' | 'description', { name: string; does: string; en: string }> = {
  idea: { name: 'Ideeën vinden', does: 'Zoekt onderwerpen waar mensen nu naar kijken en die weinig kanalen goed vertellen, elk met één eigen invalshoek.', en: 'Think as a YouTube strategist for funny history and myths: prefer what people look for right now and few channels tell well. In every angle also say the one thing that makes this version different from what is already out there. If it is told often and nothing is different, competition is a 5.' },
  script: { name: 'Script schrijven', does: 'Belooft meteen iets, vertelt in duidelijke stappen met korte zinnen en gewone woorden, en eindigt met een natuurlijke vraag. De clou blijft bewaard voor het einde.', en: 'The hook makes a clear promise, and the story keeps it in clear steps, each with one thing to see. Short sentences, everyday words, the way somebody really talks. The question at the end follows from the story; never beg for likes or subscribers.' },
  hook: { name: 'Hooks bedenken', does: 'Maakt openingszinnen in drie soorten: nieuwsgierig maken, een verrassend feit, of iets omdraaien wat iedereen denkt te weten.', en: 'Spread the hooks over three kinds: make curious, state a surprising confirmed fact, or challenge something the viewer already believes. No greeting, never "in this video", never who we are.' },
  cover: { name: 'Titel en omslag', does: 'Bedenkt 8 titels en bij elke titel een omslag met hooguit 3 woorden en een beschreven beeld. Samen doen ze één eerlijke belofte. Een beroemde naam of plaats staat in de titel zelf.', en: 'The title earns a tap without promising more than the Short shows. If a famous person or place is in the story, most titles name it: "Nero Locked the Doors", not "He Locked the Doors". covers: one for every title, in the same order: text of at most 3 words that adds to the title instead of repeating it, and picture: one line on what the cover shows, one or two characters and one object. Title, text and picture promise the same Short and never show the ending.' },
  description: { name: 'Beschrijving', does: 'Begint met twee zinnen met de belangrijkste zoekwoorden, dan kort wat je ziet in de goede volgorde, en 5 hashtags: eerst het onderwerp, #shorts als laatste, want YouTube toont er maar drie.', en: 'Each description: two sentences that naturally hold the main words people search for, then 3 short lines starting with "- " on what the Short covers, in that order and without the ending, then a question for the comments. 5 hashtags: YouTube shows only the first three, so start with #history or #mythology and the name of the subject, and put #shorts last.' },
};

/** Hits and flops, each compared with the usual number of views of its own channel. */
export function studyOf(perChannel: SfMarket['videos'][], now: number): SfStudy {
  const all: SfOutlier[] = [];
  let channels = 0;
  for (const list of perChannel) {
    // A new Short is still growing.
    const settled = list.filter((v) => now - Date.parse(v.publishedAt) >= 5 * DAY && !OTHER.test(v.title));
    if (settled.length < 8) continue;
    channels++;
    const usual = Math.max(1, settled.map((v) => v.views).sort((a, b) => a - b)[Math.floor(settled.length / 2)]);
    all.push(...settled.map((v) => ({ ...v, times: Math.round((v.views / usual) * 100) / 100 })));
  }
  all.sort((a, b) => b.times - a.times);
  const few = (list: SfOutlier[]) => {
    const seen = new Map<string, number>();
    return list.filter((v) => (seen.set(v.channel, (seen.get(v.channel) ?? 0) + 1), seen.get(v.channel)! <= 2)).slice(0, 12);
  };
  return { best: few(all.filter((v) => v.times >= 2)), worst: few(all.filter((v) => v.times <= 0.5).reverse()), channels, shorts: all.length, at: new Date(now).toISOString() };
}

/** Own yardsticks, not YouTube's: Caesar kept 52% and was watched for 69%, the bucket 19% and 39%. */
const STAYED_LOW = 45;
const WATCHED_LOW = 55;
export const SERIES_TRIES = 4;
const SERIES_GAP = 15;

const watchedPart = (v: Pick<SfOwnVideo, 'avgSec' | 'seconds'>): number | undefined => (v.avgSec !== undefined && v.seconds ? Math.round((v.avgSec / v.seconds) * 100) : undefined);

/** The opening decides who stays, the middle decides how long. */
export function lostAt(v: SfOwnVideo): SfOwnVideo['lost'] {
  if (v.stayed === undefined) return undefined;
  if (v.stayed < STAYED_LOW) return 'opening';
  const part = watchedPart(v);
  return part === undefined ? undefined : part < WATCHED_LOW ? 'middle' : 'nowhere';
}

const middle = (list: number[]): number | undefined => {
  const s = [...list].sort((a, b) => a - b);
  const half = s.length >> 1;
  return s.length ? (s.length % 2 ? s[half] : (s[half - 1] + s[half]) / 2) : undefined;
};

/** Four tries show a clear loser, not a sure winner: only a big gap pauses a series. */
export function seriesScores(own: SfOwnVideo[]): SfSeriesScore[] {
  const rows = (Object.keys(SF_SERIES) as SfSeries[]).map((series) => {
    const list = own.filter((v) => v.series === series && v.stayed !== undefined);
    return { series, count: list.length, stayed: middle(list.map((v) => v.stayed!)), watched: middle(list.flatMap((v) => watchedPart(v) ?? [])) };
  });
  const ready = rows.filter((r) => r.count >= SERIES_TRIES);
  const top = Math.max(...ready.map((r) => r.stayed!));
  return rows.map((r) => ({ ...r, verdict: !ready.includes(r) || ready.length < 2 ? 'testing' : r.stayed === top ? 'best' : top - r.stayed! >= SERIES_GAP ? 'pause' : 'go_on' }));
}

const DAY = 86_400_000;
const perDay = (v: { views: number; publishedAt: string }, now: number) => Math.round(v.views / Math.max(1, (now - Date.parse(v.publishedAt)) / DAY));

const SERIES_EN: Record<SfSeries, string> = { history: 'True history', myth: 'Myths', survival: 'Survival stories' };

/** What the numbers say, for the model that thinks up and writes. Views per day, or an old video always wins. */
export function whatWorks(trends: SfMarket | undefined, own: SfRun['own'], now: number, study?: SfStudy): string {
  const parts: string[] = [];
  if (study?.best.length) {
    const row = (v: SfOutlier) => `- ${v.title} (${v.times} times the usual views of its channel${v.seconds ? `, ${v.seconds} seconds` : ''})`;
    parts.push(`HITS AND FLOPS WITHIN THE SAME CHANNELS (${study.shorts} Shorts; titles and numbers only; learn what kind of subject and promise works, never copy a title, story or format)\nHits:\n${study.best.map(row).join('\n')}\nFlops:\n${study.worst.map(row).join('\n')}`);
  }
  const seen = (trends?.videos ?? []).filter((v) => Number.isFinite(Date.parse(v.publishedAt))).sort((a, b) => perDay(b, now) - perDay(a, now));
  const line = (v: SfMarket['videos'][number]) => `- ${v.title} (${v.views} views, ${perDay(v, now)} a day${v.seconds ? `, ${v.seconds} seconds` : ''})`;
  if (seen.length >= 6) {
    const third = Math.min(8, Math.floor(seen.length / 3));
    parts.push(`FUNNY HISTORY SHORTS OF OTHERS NOW (titles and numbers only; learn what kind of promise works, never copy a title, story or format)\nDoing best:\n${seen.slice(0, third).map(line).join('\n')}\nDoing worst of this list:\n${seen.slice(-third).map(line).join('\n')}`);
  }
  // In the first two days the number says more about the hour of publishing than about the story.
  const settled = (own?.videos ?? []).filter((v) => now - Date.parse(v.publishedAt) > 2 * DAY).sort((a, b) => perDay(b, now) - perDay(a, now));
  if (settled.length)
    parts.push(`OWN SHORTS (measured)\n${settled.slice(0, 15).map((v) => `- ${v.title}: ${v.views} views, ${perDay(v, now)} a day, ${v.likes ?? '?'} likes, ${v.comments ?? '?'} comments`).join('\n')}\n${settled.length < 5 ? 'Too few to draw conclusions: a hint at most.' : 'Do more of what the best ones promise and less of what the weakest ones promise.'}`);
  const watched = (own?.videos ?? []).filter((v) => v.stayed !== undefined).sort((a, b) => b.stayed! - a.stayed!);
  if (watched.length)
    parts.push(`HOW MANY PEOPLE KEPT WATCHING THE OWN SHORTS (the rest swiped away in the first seconds)\n${watched.slice(0, 15).map((v) => `- ${v.stayed}% stayed: ${v.title}${v.hook ? `. First sentence: "${v.hook}"` : ''}${v.avgSec && v.seconds ? `. Watched ${v.avgSec} of ${v.seconds} seconds` : ''}${lostAt(v) === 'middle' ? '. Good opening, but they left halfway: the middle was too weak' : ''}`).join('\n')}\nMake the opening like the ones on top, and unlike the ones at the bottom.`);
  const judged = seriesScores(own?.videos ?? []).filter((r) => r.verdict !== 'testing');
  if (judged.length) parts.push(`SERIES OF THE OWN CHANNEL (half of the Shorts did better)\n${judged.map((r) => `- ${SERIES_EN[r.series]}: ${r.stayed}% stayed${r.verdict === 'pause' ? '. Paused: choose this only when the order asks for it' : ''}`).join('\n')}`);
  return parts.join('\n\n');
}

/** A year among the first words, in digits or written out for the voice: "Japan, 1936." or "It's nineteen forty-two." */
const YEAR_FIRST = /^(?:[^\s.!?]+\s+){0,4}(?:1\d{3}|(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\s+(?:oh|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twent|thirt|fort|fift|sixt|sevent|eight|ninet)\w*)\b/i;

/** Seconds 3 to 8 lost the most viewers of the Caesar Short: there the story stopped to explain. */
export function secondProblem(second: SfShort['scenes'][number] | undefined): string | undefined {
  if (!second) return undefined;
  if (/,\s*(who|which|whose)\b|^(it('s| is| was)|this is|this was|in|back in)\b[^,.]{0,24}\b(\d{3,4}|century)\b/i.test(second.line)) return 'De tweede zin legt uit in plaats van te vertellen. Laat meteen het volgende gebeuren.';
  if (YEAR_FIRST.test(second.line)) return 'De tweede zin begint met een jaartal. Laat eerst iets gebeuren; het jaartal kan later of in de beschrijving.';
  if (!second.act && second.figures.every((f) => ['idle', 'talk'].includes(f.action))) return 'In de tweede scène staan de poppetjes alleen te praten.';
  return undefined;
}

/** What is wrong with the first seconds, worked out without a model. */
export function openingProblem(first: SfShort['scenes'][number] | undefined): string | undefined {
  if (!first) return 'Er is geen opening.';
  if (GREETING.test(first.line)) return 'De Short begint met een begroeting of inleiding.';
  if (/^(it('s| is| was)|this is|in|on|around|back in)\b[^,.]{0,24}\b(\d{3,4}|century|eve|(nine|eight|seven|six|four)teen|thirteen|fifteen|eighteen|twenty)\b/i.test(first.line)) return 'De Short begint met een jaartal of datum. Begin met wat er gebeurt.';
  if (words(first.line) > 13) return 'De eerste zin is langer dan 13 woorden.';
  if ((first.durationSec ?? 0) > 4.5) return `De eerste zin duurt ${nl1(first.durationSec!)} seconden.`;
  if (first.figures.every((f) => ['idle', 'talk'].includes(f.action) && f.prop === 'none')) return 'In het eerste beeld gebeurt niets: iemand staat of praat alleen.';
  return undefined;
}

const c = (id: string, label: string, state: SfCheck['state'], detail: string): SfCheck => ({ id, label, state, detail });
const nl1 = (n: number) => n.toFixed(1).replace('.', ',');
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const has = (s: SfShort, id: SfConfirm) => !!s.confirmed?.includes(id);

/** What the app really measured in the finished file. */
export function measuredChecks({ short: s, probe, layers, mix }: { short: SfShort; probe: { width?: number; height?: number; durationSec?: number; hasAudio: boolean }; layers: SfLayer[]; mix: { longestSilenceSec: number; voiceLevel: number; durationSec: number } }): SfCheck[] {
  const sec = probe.durationSec ?? 0;
  const spoken = s.scenes.every((x) => x.voiceSha);
  const pace = s.scenes.reduce((n, x) => n + words(x.line), 0) / Math.max(1, sec);
  const outside = layers.filter((l) => l.x * SF_WIDTH - l.width / 2 < 0 || l.x * SF_WIDTH + l.width / 2 > SF_WIDTH || l.y * SF_HEIGHT - l.height / 2 < 0 || l.y * SF_HEIGHT + l.height / 2 > SF_HEIGHT);
  const captioned = s.captions.map((x) => x.text).join(' ') === s.scenes.map((x) => x.line.split(/\s+/).filter(Boolean).join(' ')).join(' ');
  const late = s.captions.some((x) => x.end > sec + 0.15);
  const off = Math.abs(sec - mix.durationSec) > 0.3;
  return [
    c('aspect', 'Beeldverhouding 9:16', probe.width === SF_WIDTH && probe.height === SF_HEIGHT ? 'ok' : 'fail', `${probe.width}×${probe.height}`),
    c('length', 'Lengte', sec >= SF_MIN_SEC && sec <= SF_MAX_SEC ? 'ok' : 'warn', `${Math.round(sec)} seconden (doel ${SF_MIN_SEC}–${SF_MAX_SEC})`),
    c('voice', 'Voice-over', !spoken ? 'warn' : !probe.hasAudio || mix.voiceLevel < 0.02 ? 'fail' : pace > 3.6 ? 'warn' : 'ok', !spoken ? 'Geen stem in deze preview.' : `Hoorbaar, ${nl1(pace)} woorden per seconde.`),
    c('silence', 'Stiltes', !spoken ? 'warn' : mix.longestSilenceSec > 0.7 ? 'warn' : 'ok', !spoken ? 'Geen stem, alleen muziek en effecten.' : `Langste stilte ${nl1(mix.longestSilenceSec)} seconde.`),
    c('captions', 'Ondertitels', captioned && !late ? 'ok' : 'fail', captioned ? (late ? 'Een ondertitel loopt door na het einde.' : 'Woord voor woord gelijk aan het script.') : 'De ondertitels wijken af van het script.'),
    c('bounds', 'Tekst in beeld', outside.length ? 'fail' : 'ok', outside.length ? `${outside.length} ondertitels vallen buiten beeld.` : 'Alle ondertitels passen in het beeld.'),
    c('assets', 'Onderdelen', off ? 'fail' : 'ok', off ? 'De video is korter of langer dan het script.' : `${s.scenes.length} scènes, geluid en ondertitels aanwezig.`),
  ];
}

const DUTCH = /(?<![\p{L}])(het|een|niet|maar|wordt|werd|zijn|voor|naar|waarom|deze|toen|geschiedenis|middeleeuwen|grappig)(?![\p{L}])/giu;
const GREETING = /^(hi|hey|hello|welcome|good (morning|evening)|in this video|today (we|i)|what's up|hallo|welkom|hoi|vandaag)\b/i;

/** Dutch words in text that should be English. One hit can be a name, two is Dutch. */
export const dutchWords = (text: string): string[] => {
  const hits = [...new Set([...text.matchAll(DUTCH)].map((m) => m[1].toLowerCase()))];
  return hits.length > 1 ? hits : [];
};

/** Worked out again after every choice or tick. It says so when only you can judge something. */
export function derivedChecks(run: SfRun, s: SfShort): SfCheck[] {
  const viewerText = [...s.scenes.flatMap((x) => [x.line, x.text]), s.titles[s.titleIndex], s.descriptions[0] ?? '', s.thumbnailText, ...s.hashtags].join(' \n ');
  const dutch = dutchWords(viewerText);
  const title = s.titles[s.titleIndex] ?? '';
  const first = s.scenes[0];
  const last = s.scenes.at(-1);
  const fastest = Math.max(0, ...s.captions.map((x) => x.text.length / Math.max(0.1, x.end - x.start)));
  const hosts = new Set(s.sources.map((n) => run.sources[n - 1]?.url).filter(Boolean));
  const strong = s.sources.some((n) => run.sources[n - 1]?.strength === 'strong');
  const foreign = s.scenes.some((x) => x.picture);
  const spoken = s.voice.state === 'done';
  const badTitle = title.length > 70 ? 'De titel is langer dan 70 tekens.' : title === title.toUpperCase() && /[A-Z]{6}/.test(title) ? 'De titel staat helemaal in hoofdletters.' : !s.descriptions[0] ? 'De beschrijving ontbreekt.' : s.hashtags.length < 3 || s.hashtags.length > 8 ? 'Gebruik 3 tot 8 hashtags.' : words(s.thumbnailText) > 4 ? 'De thumbnailtekst is langer dan 4 woorden.' : undefined;
  const badOpening = openingProblem(first);
  const badSecond = secondProblem(s.scenes[1]);
  // In acted scenes every act is another picture, also in the same place.
  const places = new Set(s.scenes.map((x) => x.act ?? x.setting)).size;
  const factsState: SfCheck['state'] = s.facts.state === 'todo' ? 'todo' : s.facts.state === 'ok' || has(s, 'facts') ? 'ok' : 'warn';
  return [
    c('sources', 'Bronnen', hosts.size >= SF_MIN_SOURCES ? 'ok' : hosts.size ? 'warn' : 'fail', `${hosts.size} ${hosts.size === 1 ? 'bron' : 'bronnen'}${run.test ? ' (voorbeeld)' : hosts.size < SF_MIN_SOURCES ? `, doel is ${SF_MIN_SOURCES}` : strong ? ', waaronder een sterke' : '. Geen museum, archief of universiteit'}.`),
    c('facts', 'Feiten', factsState, s.facts.state === 'todo' ? (run.test ? 'Niet gecontroleerd in een testopdracht.' : 'Nog niet gecontroleerd.') : s.facts.state === 'ok' ? 'Een model vond geen tegenspraak met de bronnen. Lees de bronnen zelf na.' : has(s, 'facts') ? 'Er waren opmerkingen; jij hebt ze nagelezen.' : `${s.facts.issues.length} ${s.facts.issues.length === 1 ? 'punt' : 'punten'} om na te lezen.`),
    ...(s.tempo ? [c('tempo', 'Tempo', 'ok', tempoText(s.tempo))] : []),
    ...(s.grip ? [c('grip', 'Pakkend verhaal', s.grip.scores && !isWeak(s.grip.scores) ? 'ok' : 'warn', s.grip.score === undefined ? (s.grip.state === 'failed' ? 'De strenge kijker gaf geen bruikbaar oordeel. Kijk zelf kritisch.' : 'Na je laatste keuze niet opnieuw beoordeeld.') : `${s.grip.score}/100 van de strenge kijker${s.grip.leaveAt ? `, die bij scène ${s.grip.leaveAt} zou wegvegen` : ', die blijft kijken'}. Inschatting van een model, geen gemeten cijfer.`)] : []),
    c('pronunciation', 'Uitspraak', !spoken ? 'warn' : has(s, 'pronunciation') ? 'ok' : 'todo', !spoken ? 'Geen stem.' : has(s, 'pronunciation') ? 'Door jou beluisterd.' : 'Luister zelf en vink het aan.'),
    c('readable', 'Leesbaar zonder geluid', fastest > 26 ? 'warn' : 'ok', fastest > 26 ? `De snelste ondertitel gaat te snel (${Math.round(fastest)} tekens per seconde).` : 'Groot, met rand, en lang genoeg in beeld.'),
    c('watermark', 'Watermerken', !foreign || has(s, 'watermark') ? 'ok' : 'todo', !foreign ? 'Alle beelden zijn door deze app getekend.' : has(s, 'watermark') ? 'Door jou bekeken.' : 'Er zitten beelden van buiten in. Kijk zelf of er een watermerk of vreemde tekst in staat.'),
    c('language', 'Taal', run.language !== 'en' ? 'warn' : dutch.length ? 'fail' : 'ok', run.language !== 'en' ? 'Je koos Nederlands; het kanaal is Engels.' : dutch.length ? `Er staan Nederlandse woorden in: ${dutch.slice(0, 5).join(', ')}.` : 'Alles wat kijkers zien of horen is Engels.'),
    c('metadata', 'Titel en beschrijving', badTitle ? 'warn' : 'ok', badTitle ?? `Titel ${title.length} tekens, ${s.hashtags.length} hashtags.`),
    c('opening', 'Eerste seconden', badOpening ? 'warn' : 'ok', badOpening ?? `De hook begint meteen en duurt ${nl1(first?.durationSec ?? 0)} seconden.`),
    c('second', 'Seconde 3 tot 8', badSecond ? 'warn' : 'ok', badSecond ?? 'Na de opening gaat het verhaal meteen door.'),
    c('variety', 'Afwisseling', places < 3 ? 'warn' : 'ok', places < 3 ? `Alles speelt zich af op ${places} ${places === 1 ? 'plek' : 'plekken'}. Maak een scène opnieuw op een andere plek.` : `${places} verschillende plekken.`),
    c('payoff', 'Einde', last && /\?/.test(last.line) ? 'ok' : 'warn', last && /\?/.test(last.line) ? 'Eindigt met de clou en een vraag aan de kijker.' : 'Het einde mist een korte vraag aan de kijker.'),
    c('rights', 'Rechten', !s.rights?.length ? 'todo' : s.rights.every((r) => r.ok) ? 'ok' : 'warn', !s.rights?.length ? 'Nog niet bepaald.' : s.rights.every((r) => r.ok) ? 'Alle onderdelen mogen gepubliceerd worden.' : `Niet publiceren met: ${s.rights.filter((r) => !r.ok).map((r) => r.what.toLowerCase()).join(', ')}.`),
  ];
}

/** May this asset go into a video for YouTube? AI output counts as yours; everything else needs a checked licence. */
export function mayUse(a: Asset): boolean {
  return a.status !== 'archived' && (commercialUse(a).safe || (a.source === 'ai' && a.rights === 'commercial'));
}

/** Every ingredient of this Short with its source and licence. */
export function rightsOf(run: SfRun, s: SfShort, asset: (id: string) => Asset | undefined): SfRight[] {
  const out: SfRight[] = [
    { what: 'Script', origin: run.test ? 'Vaste voorbeeldtekst' : 'Eigen script, geschreven met een taalmodel', licence: 'Eigen werk', ok: !run.test, note: run.test ? 'DEMO DATA: niet publiceren.' : undefined },
    { what: 'Poppetjes en decors', origin: 'Getekend door deze app', licence: 'Eigen werk', ok: true },
    { what: 'Geluidseffecten', origin: 'Gemaakt door deze app', licence: 'Eigen werk', ok: true },
    { what: 'Lettertype', origin: 'Sora', licence: 'SIL Open Font License', ok: true },
  ];
  if (s.voice.state === 'done')
    out.push({ what: 'Stem', origin: s.voice.provider ?? 'Onbekend', licence: s.voice.testOnly === false ? 'Commercieel gebruik volgens je abonnement' : 'Alleen persoonlijk gebruik', ok: s.voice.testOnly === false, note: s.voice.testOnly === false ? undefined : 'Teststem: alleen voor de preview.' });
  const add = (what: string, id: string) => {
    const a = asset(id);
    if (!a) return void out.push({ what, origin: 'Niet meer in de Asset Library', licence: 'Onbekend', ok: false });
    const ok = mayUse(a);
    out.push({ what, origin: [a.name, a.maker, a.model].filter(Boolean).join(', '), licence: a.licence ?? 'Onbekend', ok, note: ok ? undefined : commercialUse(a).warning, url: a.downloadUrl, credit: a.credit });
  };
  for (const id of new Set(s.scenes.flatMap((x) => x.picture?.assetId ?? []))) add('Achtergrond', id);
  if (s.music) add('Muziek', s.music.assetId);
  else out.push({ what: 'Muziek', origin: 'Ritme gemaakt door deze app', licence: 'Eigen werk', ok: true });
  return out;
}

/** The points YouTube looks at for monetization. These lower the risk; they promise nothing. */
export function policyChecks(run: SfRun, s: SfShort, others: SfShort[]): SfCheck[] {
  const script = s.scenes.map((x) => x.line).join(' ');
  const twin = others.find((o) => o.id !== s.id && overlap(o.scenes.map((x) => x.line).join(' '), script) > 0.5);
  const near = [...(run.market?.videos ?? []), ...(run.trends?.videos ?? [])].find((v) => overlap(v.title, s.titles[s.titleIndex] ?? '') > 0.6);
  const rightsOk = !!s.rights?.length && s.rights.every((r) => r.ok);
  const facts = derivedChecks(run, s).find((x) => x.id === 'facts')!.state;
  const claims = s.facts.claims ?? [];
  const idea = run.ideas.find((i) => i.id === s.ideaId);
  const risk = idea?.scores.monetizationRisk;
  const own = (id: SfConfirm, label: string) => c(id, label, has(s, id) ? 'ok' : 'todo', has(s, id) ? 'Door jou bevestigd.' : `Alleen jij kunt dit beoordelen. ${SF_CONFIRM[id]}?`);
  return [
    c('original', 'Originele scriptwaarde', twin ? 'warn' : 'ok', twin ? `Lijkt sterk op "${twin.titles[twin.titleIndex]}".` : 'Nieuw script, niet eerder in deze app gemaakt.'),
    c('edit', 'Originele montage', 'ok', 'Eigen tekeningen, bewegingen en geluid.'),
    own('humor', 'Eigen humor'),
    own('explanation', 'Eigen uitleg'),
    c('licensed', 'Gelicentieerde onderdelen', rightsOk ? 'ok' : 'warn', rightsOk ? 'Elke bron en licentie is bekend.' : 'Nog niet alles mag gepubliceerd worden.'),
    c('copied', 'Geen gekopieerde content', near ? 'warn' : run.market ? 'ok' : 'todo', near ? `De titel lijkt op "${near.title}" van ${near.channel}. Kies een andere.` : run.market ? 'De titel lijkt op geen van de gevonden video’s.' : 'Niet vergeleken met andere video’s.'),
    c('mass', 'Geen herhaalde massaproductie', twin ? 'warn' : 'ok', twin ? 'Maak eerst een duidelijk ander verhaal.' : 'Ander verhaal dan je eerdere Shorts.'),
    c('misleading', 'Geen misleidende claims', facts, facts === 'ok' ? `${claims.filter((x) => x.kind === 'legend' || x.kind === 'disputed').length} legendes of omstreden punten staan apart in het factcheck-overzicht.` : 'Hangt af van de feitencheck.'),
    c('copyright', 'Geen auteursrechtproblemen', rightsOk ? 'ok' : 'warn', rightsOk ? 'Geen onderdelen met onbekende rechten.' : 'Zie Rechten.'),
    c('topic', 'Gevoelig onderwerp', risk === undefined ? 'todo' : risk > 2 ? 'warn' : 'ok', risk === undefined ? 'Niet ingeschat.' : risk > 2 ? 'Mogelijk minder geschikt voor adverteerders. Lees de richtlijnen van YouTube.' : 'Laag risico volgens de inschatting bij het idee.'),
  ];
}
