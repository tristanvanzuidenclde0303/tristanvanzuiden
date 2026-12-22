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
  SF_WIDTH,
  commercialUse,
  type Asset,
  type SfCheck,
  type SfGrip,
  type SfMarket,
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
export const isWeak = (s: NonNullable<SfGrip['scores']>): boolean => gripTotal(s) < GRIP_GOOD || (s.clarity ?? 4) < 4 || s.hook < 3 || s.tension < 3 || s.payoff < 3;

const HISTORIC = /\b(histor\w*|medieval|middle ages|ancient|victorian|kings?|queens?|emperors?|pharaohs?|popes?|knights?|vikings?|pirates?|sailors?|romans?|rome|egypt\w*|castles?|napoleon\w*|century|1[0-9]{3})\b/i;
const OTHER = /roblox|minecraft|miku|gacha|anime|\bkids\b|kahani|hindi|nursery|bollywood|reaction|trailer/i;
/** A broad search also returns games and children's stories: only English titles about history teach something here. */
export function historyShorts(videos: SfMarket['videos']): SfMarket['videos'] {
  const seen = new Set<string>();
  return videos.filter((v) => HISTORIC.test(v.title) && !OTHER.test(v.title) && !/[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}\p{M}\p{Cf}]/u.test(v.title) && (v.seconds ?? 60) <= 90 && !seen.has(v.id) && !!seen.add(v.id));
}

const DAY = 86_400_000;
const perDay = (v: { views: number; publishedAt: string }, now: number) => Math.round(v.views / Math.max(1, (now - Date.parse(v.publishedAt)) / DAY));

/** What the numbers say, for the model that thinks up and writes. Views per day, or an old video always wins. */
export function whatWorks(trends: SfMarket | undefined, own: SfRun['own'], now: number): string {
  const parts: string[] = [];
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
  return parts.join('\n\n');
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
    c('silence', 'Stiltes', !spoken ? 'warn' : mix.longestSilenceSec > 1.5 ? 'warn' : 'ok', !spoken ? 'Geen stem, alleen muziek en effecten.' : `Langste stilte ${nl1(mix.longestSilenceSec)} seconde.`),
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
  const firstSec = first?.durationSec ?? 0;
  const last = s.scenes.at(-1);
  const fastest = Math.max(0, ...s.captions.map((x) => x.text.length / Math.max(0.1, x.end - x.start)));
  const hosts = new Set(s.sources.map((n) => run.sources[n - 1]?.url).filter(Boolean));
  const strong = s.sources.some((n) => run.sources[n - 1]?.strength === 'strong');
  const foreign = s.scenes.some((x) => x.picture);
  const spoken = s.voice.state === 'done';
  const badTitle = title.length > 70 ? 'De titel is langer dan 70 tekens.' : title === title.toUpperCase() && /[A-Z]{6}/.test(title) ? 'De titel staat helemaal in hoofdletters.' : !s.descriptions[0] ? 'De beschrijving ontbreekt.' : s.hashtags.length < 3 || s.hashtags.length > 8 ? 'Gebruik 3 tot 8 hashtags.' : words(s.thumbnailText) > 4 ? 'De thumbnailtekst is langer dan 4 woorden.' : undefined;
  const badOpening = !first ? 'Er is geen opening.' : GREETING.test(first.line) ? 'De Short begint met een begroeting of inleiding.' : words(first.line) > 14 ? 'De hook is langer dan 14 woorden.' : firstSec > 5.5 ? `De hook duurt ${nl1(firstSec)} seconden.` : undefined;
  const places = new Set(s.scenes.map((x) => x.setting)).size;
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
    c('opening', 'Eerste seconden', badOpening ? 'warn' : 'ok', badOpening ?? `De hook begint meteen en duurt ${nl1(firstSec)} seconden.`),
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
