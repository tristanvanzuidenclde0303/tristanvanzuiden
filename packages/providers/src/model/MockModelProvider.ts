import type { ProviderCheck } from '@sbos/types';
import type { GenerateRequest, GenerateResult, ModelProvider, ResearchRequest, ResearchResult } from './ModelProvider';

const TAG = '[DEMO DATA — mock model]';

/**
 * Deterministic offline provider for Demo Mode and tests.
 * Every text starts with the DEMO DATA label so it is never mistaken for model output.
 * For content formats it returns the shape the real prompt asks for (slides, hooks,
 * a calendar table…), so the Content Studio views can be tried without a model.
 */
export class MockModelProvider implements ModelProvider {
  readonly id = 'mock';
  readonly demo = true;

  async check(): Promise<ProviderCheck> {
    return { state: 'demo', id: this.id, detail: 'Lokale demo-generator (alleen Demo Mode).' };
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const firstLine = request.prompt.split('\n').find((l) => l.trim().length > 0) ?? '';
    const topic = (firstLine.split(/ over: /)[1] ?? firstLine).slice(0, 120);
    return { text: shaped(request.prompt, topic) ?? `${TAG} ${firstLine.slice(0, 280)}`, model: 'mock', demo: true };
  }

  /** No internet: a clearly labelled example so the Research screens can be tried. */
  async research(request: ResearchRequest): Promise<ResearchResult> {
    const q = request.question.split('\n')[0].slice(0, 160);
    return {
      text: `${TAG} Voorbeeldantwoord op "${q}". Er is niet echt gezocht. [1]\n\nSamenvatting:\n${TAG} een korte samenvatting van het voorbeeldantwoord.\n\nKerninzichten:\n- DEMO DATA: eerste inzicht [1]\n- DEMO DATA: tweede inzicht\n\nTegenstrijdigheden:\n- DEMO DATA: geen, er is maar één voorbeeldbron.\n\nAannames:\n- DEMO DATA: de vraag gaat over de situatie van nu.\n\nOnzekerheden:\n- DEMO DATA: zonder echte zoekopdracht is niets hiervan gecontroleerd.\n\nVervolgstappen:\n- DEMO DATA: zoek echt na zodra er een taalmodel is ingesteld.`,
      sources: [{ url: 'https://example.com/demo-bron', title: 'DEMO DATA: voorbeeldbron', quote: 'DEMO DATA: geen echte bron.', pageAge: 'DEMO DATA: onbekend' }],
      queries: [`DEMO DATA: ${q.slice(0, 60)}`],
      searches: 0,
      model: 'mock',
      demo: true,
    };
  }
}

function shaped(prompt: string, topic: string): string | undefined {
  if (/^Vraag aan je bestanden:/m.test(prompt)) {
    const first = prompt.match(/^\[1\] [^\n]*\n([^\n]+)/m)?.[1] ?? '';
    return `${TAG} Volgens je bestanden: ${first.slice(0, 200)} [1]`;
  }
  if (/^Vat dit bestand samen:/m.test(prompt)) {
    const line = prompt.split('\n').slice(2).find((l) => l.trim()) ?? '';
    return `${TAG} Samenvatting: ${line.slice(0, 200)}\n\nBelangrijk:\n- DEMO DATA: eerste belangrijke punt\n- DEMO DATA: tweede belangrijke punt`;
  }
  if (/^Shorts uit lange video:/m.test(prompt)) {
    const stamps = [...prompt.matchAll(/^\[(\d{1,2}:\d{2})\]/gm)].map((m) => m[1]);
    const n = Math.min(Number(/Maak (\d+) Shorts/.exec(prompt)?.[1] ?? 3), 3);
    return JSON.stringify(
      Array.from({ length: n }, (_, i) => ({
        title: `DEMO DATA: Short ${i + 1}`,
        start: stamps[i * 2],
        end: stamps[i * 2 + 1],
        hook: 'DEMO DATA: wist je dit al?',
        script: '[0–2s] close-up | DEMO DATA | Wist je dit al?\n[2–20s] fragment uit de video | kernpunt | (fragment)',
        onScreen: 'DEMO DATA',
        cta: 'Bekijk de hele video',
        why: 'DEMO DATA: voorbeeld van het mock-model.',
      })),
    );
  }
  if (/^YouTube-onderwerpen over:/m.test(prompt)) {
    const theme = (prompt.match(/^YouTube-onderwerpen over: (.*)$/m)?.[1] ?? '').slice(0, 60);
    const n = Math.min(Number(/Maak (\d+) onderwerpen/.exec(prompt)?.[1] ?? 3), 4);
    const hasResearch = /^Bronnen:/m.test(prompt);
    return JSON.stringify(
      Array.from({ length: n }, (_, i) => ({
        title: `DEMO DATA: onderwerp ${i + 1} over ${theme}`,
        angle: 'DEMO DATA: voorbeeld-invalshoek.',
        why: hasResearch ? 'DEMO DATA: volgt uit het onderzoek [1].' : 'DEMO DATA: voorbeeld van het mock-model.',
        format: i % 2 ? 'short' : 'long',
        basedOn: hasResearch ? ['research'] : ['model'],
        sources: hasResearch ? [1] : [],
        scores: { demand: 4 - (i % 3), channelFit: 3, competition: 2 + (i % 3), originality: 4 },
        reasons: ['DEMO DATA: voorbeeldreden van het mock-model.'],
        unknowns: ['DEMO DATA: zoekvolume is onbekend.'],
        trend: hasResearch ? 'DEMO DATA: trend uit het onderzoek [1].' : '',
      })),
    );
  }
  if (/^Idee: /m.test(prompt)) {
    const idea = (prompt.match(/^Idee: (.*)$/m)?.[1] ?? '').slice(0, 60);
    const angles = [
      ['Mijn eigen test', 'Ik probeer het zelf een week en laat het resultaat zien.'],
      ['De grootste fout', 'Ik laat zien wat bijna iedereen fout doet, met mijn eigen voorbeeld.'],
      ['In 30 seconden uitgelegd', 'Ik leg het uit met één eigen tekening op papier.'],
    ];
    return JSON.stringify(
      angles.map(([label, added], i) => ({
        label,
        addedValue: `DEMO DATA: ${added}`,
        hook: `DEMO DATA: hook ${i + 1} over ${idea}`,
        script: [
          `DEMO DATA. Zeven dagen lang probeer ik ${idea} zelf; elke avond film ik wat lukte en wat tegenviel.`,
          `DEMO DATA. Bijna iedereen begint verkeerd. Hier is mijn eigen misser, en hoe ik die rechtzette.`,
          `DEMO DATA. Pen en papier: één schets maakt het hele principe duidelijk binnen een halve minuut.`,
        ][i],
        voiceover: `DEMO DATA: gesproken tekst ${i + 1}. Dit is een voorbeeld van het mock-model, ${['eerst', 'dan', 'tot slot'][i]} kort en duidelijk.`,
        shotlist: [{ time: '0-3 s', shot: 'DEMO DATA: gezicht in beeld met de hook' }, { time: '3-20 s', shot: 'DEMO DATA: voorbeeld laten zien' }],
        captions: [`DEMO ${i + 1}`, 'Kijk tot het eind'],
        title: `DEMO DATA: ${label} — ${idea}`.slice(0, 90),
        description: 'DEMO DATA: voorbeeldbeschrijving van het mock-model.',
        hashtags: ['#demo', '#shorts', `#idee${i + 1}`],
        thumbnail: { text: `DEMO ${i + 1}`, composition: 'DEMO DATA: gezicht links, tekst rechts', colors: 'DEMO DATA: geel op donker' },
      })),
    );
  }
  if (/^Fragment ".*" uit de video/m.test(prompt)) {
    return JSON.stringify({ youtube: 'DEMO DATA: YouTube-caption #shorts', tiktok: 'DEMO DATA: TikTok-caption #fyp', instagram: 'DEMO DATA: Instagram-caption. Wat vind jij? #reels' });
  }
  if (/^Thumbnail-concepten voor:/m.test(prompt)) {
    return JSON.stringify(
      [1, 2, 3].map((i) => ({ text: `DEMO ${i}`, composition: 'DEMO DATA: gezicht links, tekst rechts', colors: 'DEMO DATA: geel op donkerblauw', emotion: 'verrast', frameHint: '' })),
    );
  }
  if (/^Tradinganalyse/m.test(prompt)) {
    const subject = (prompt.match(/^Onderwerp: (.*)$/m)?.[1] ?? '').slice(0, 80);
    return `${TAG}\n${JSON.stringify({
      summary: `DEMO DATA: voorbeeldanalyse van "${subject}". Geen echte marktdata, geen advies.`,
      scenarios: [
        { name: 'Basisscenario', description: 'DEMO DATA: de prijs blijft binnen de huidige bandbreedte.', conditions: ['DEMO DATA: geen groot nieuws'], signals: ['DEMO DATA: lage volatiliteit'] },
        { name: 'Negatief scenario', description: 'DEMO DATA: de prijs breekt onder de steun.', conditions: ['DEMO DATA: slechter dan verwachte cijfers'], signals: ['DEMO DATA: slot onder het steunniveau'] },
      ],
      risks: ['DEMO DATA: plotseling nieuws kan elke analyse ongeldig maken.'],
      assumptions: ['DEMO DATA: de cijfers die je gaf zijn actueel.'],
      uncertainties: ['DEMO DATA: dit is een voorbeeld van het mock-model.'],
      missingData: ['DEMO DATA: actuele koers en volume'],
      hypotheses: ['DEMO DATA: als de steun houdt, blijft het basisscenario geldig.'],
    })}`;
  }
  if (/^Kanaalanalyse voor/m.test(prompt)) {
    return `${TAG} Analyse van de cijfers: Shorts halen in dit voorbeeld meer weergaven dan lange video's. Kijkduur en CTR zitten niet in deze cijfers.`;
  }
  if (/^Werkvoorstel/m.test(prompt)) {
    const request = (prompt.match(/^Verzoek: (.*)$/m)?.[1] ?? '').slice(0, 80);
    const first = prompt.match(/^(\S+) \| task \| ("(?:[^"\\]|\\.)*")/m);
    const changes = [
      { op: 'create', kind: 'task', title: `DEMO DATA: eerste stap voor "${request}"`, fields: { priority: 'medium', estimateMinutes: 30 }, reason: 'Demo-voorstel: een kleine eerste stap maakt het concreet.' },
      ...(first ? [{ op: 'update', entityId: first[1], title: JSON.parse(first[2]), fields: { priority: 'high' }, reason: 'Demo-voorstel: deze taak staat bovenaan je lijst.' }] : []),
    ];
    return `${TAG}\n${JSON.stringify({ summary: `DEMO DATA: voorstel voor "${request}"`, changes })}`;
  }
  if (/^Schrijf een Carrousel/m.test(prompt)) {
    return [TAG, ...['Hook: waarom dit ertoe doet', `Het probleem rond ${topic}`, 'Eén inzicht', 'Een voorbeeld', 'Samenvatting en vraag aan jou'].map((t, i) => `Slide ${i + 1}: ${t}`)].join('\n');
  }
  if (/^Schrijf een Hooks/m.test(prompt)) {
    return [TAG, ...['Niemand vertelt je dit over', 'Ik deed het jaren verkeerd:', 'Drie dingen die ik leerde over', 'Wat als je stopt met', 'Dit veranderde alles aan'].map((t, i) => `${i + 1}. ${t} ${topic}`)].join('\n');
  }
  if (/^Schrijf een X-post/m.test(prompt)) {
    return `${TAG}\n1/ Korte opening over ${topic}\n2/ Het belangrijkste punt\n3/ Vraag aan jou`;
  }
  if (/^Schrijf een Nieuwsbrief/m.test(prompt)) {
    return `${TAG}\nOnderwerp: Een update over ${topic}\nPreheader: Wat ik deze week leerde\n\nHoi,\n\nDemo-tekst voor de nieuwsbrief.`;
  }
  if (/^Schrijf een Contentkalender/m.test(prompt)) {
    return [
      TAG,
      '| Datum | Kanaal | Onderwerp | Format | Doel |',
      '|---|---|---|---|---|',
      `| Maandag | LinkedIn | Waarom ${topic} | LinkedIn-post | Bekendheid |`,
      `| Woensdag | Instagram | Achter de schermen: ${topic} | Carrousel | Betrokkenheid |`,
      `| Vrijdag | Video | Drie lessen uit ${topic} | Script | Volgers |`,
    ].join('\n');
  }
  return undefined;
}
