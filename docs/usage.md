# Gebruik

## Command Center (homepage)

De homepage heeft vier delen:

- **Midden: het glazen brein.** Het laat zien hoe het systeem ervoor staat:
  - **Klaar:** alles in orde;
  - **Bezig:** er wordt een opdracht gepland of uitgevoerd, of er wordt geluisterd. Het brein licht dan op;
  - **Aandacht nodig:** er wacht iets op je goedkeuring, een opdracht mislukte of een verbinding geeft een fout;
  - **Offline:** de API is niet bereikbaar.

  Onder het brein verschijnt het plan van je opdracht.
- **Links: gebieden.** Inbox, Vandaag, Volgende acties, Werk, Projecten, Content, Video, YouTube, Social Media, Trading en Bestanden, elk met het aantal open items. Een klik opent de gefilterde lijst.
  - **Werk, YouTube, Social Media en Trading** werken met tags: geef een item in Second Brain de tag `werk`, `youtube`, `social` of `trading`.
  - **Tellingen:** een streepje betekent dat het aantal (nog) niet bekend is; er wordt nooit een getal verzonnen.
- **Rechts: overzicht.** Doelen, openstaande goedkeuringen, recente activiteit en de echte status van Anthropic, GitHub, Graphify en video.
- **Onder: de commandobalk.** Je kunt:
  - een opdracht typen;
  - een voorbeeld aanklikken;
  - de microfoonknop ingedrukt houden;
  - met "Nieuwe opdracht" opnieuw beginnen.

  Ctrl/⌘+K brengt je er vanaf elk scherm naartoe.

De kennisgraaf staat nu onderaan in Second Brain.

Wat je kunt typen of zeggen:

| Je zegt of typt | Wat er gebeurt |
|---|---|
| `taak: offerte sturen` | Er wordt een taak gemaakt (skill project-manager). |
| `project Nieuwe website` | Er wordt een project gemaakt. |
| `idee podcast over AI` | Het idee wordt opgeslagen. |
| `besluit: geen meetings op vrijdag` | De beslissing wordt vastgelegd. |
| `zoek focus` | Er wordt gezocht in je memory. |
| `schrijf een linkedin post over focus` | Er wordt een concept gemaakt in Content Studio. |
| `hoe werkt de approval flow` | De vraag gaat naar Graphify. |
| `impact van apps/api/src/app.ts` | Je krijgt een impactanalyse via Graphify. |
| `Maak mijn planning voor vandaag` | Briefing en volgende beste actie uit je eigen data. |
| `Welke taken zijn het belangrijkst?` | Al je open taken op volgorde, met reden per taak. |
| `Maak vijf marketingideeën` | Vijf ideeën als conceptnotitie (tag #marketing). |
| `Schrijf drie Instagram-posts` | Eén concept met drie varianten in Content Studio. |
| `Maak een LinkedIn-versie van dit idee` | Concept op basis van het geopende idee. |
| `Maak een TikTok- of YouTube Shorts-script` | Kort verticaal videoscript in Content Studio. |
| `Zet deze lange video om in drie korte video-ideeën` | Ideeën uit de geopende notitie of het transcript (tag #youtube). |
| `Maak een contentkalender voor volgende week` | Conceptkalender; er wordt niets ingepland. |
| `Vat mijn bestanden over dit project samen` | Samenvatting van de bronnen en notities die aan het project gekoppeld zijn. |
| `Welke bestanden zijn relevant voor deze opdracht?` | Lokale zoektocht op koppelingen, tags en woorden; er gaat niets naar buiten. |
| `Analyseer deze codewijziging` | Review van de nieuwste wijziging in Code Lab (of een geplakte diff). De code blijft ongewijzigd. |
| `Leg deze tradingstrategie uit` | Uitleg als conceptnotitie (tag #trading). Geen financieel advies. |
| `Maak een paper-tradingplan` | Oefenplan met nepgeld. Er wordt nooit een order geplaatst. |
| iets anders | Het komt in je inbox. Er wordt niet gegokt. |

Voordat er iets gebeurt, laat elk plan zien:

- **Begrepen als:** wat het systeem van je opdracht heeft gemaakt.
- **Bronnen:** waar de informatie vandaan komt, met een label: eigen memory, bestanden, Code Lab, Graphify, GitHub of model.
- **Voorgestelde actie:** de stappen, de skill en wat er naar buiten gaat.
- **Resultaat:** wat je krijgt.
- **Onzeker:** wat het systeem niet weet, verbindingen die een fout geven, en aannames.
- **Goedkeuring:** of die nodig is en waarom.

Pas na "Uitvoeren" gebeurt er iets. Het resultaat is altijd een concept in je eigen opslag. Publiceren, versturen, uploaden, codewijzigingen en trades gebeuren nooit automatisch; acties die naar buiten schrijven wachten in het Approval Center.

Mist er informatie (bijvoorbeeld "dit project" terwijl er niets geopend is), dan zegt het plan wat er ontbreekt en wordt er niets uitgevoerd.

## Second Brain

Zoeken en filteren werkt op type, status en tag. Klik een item open om de status te wijzigen, relaties te leggen of het item te verwijderen.

Onder "Vraag je Second Brain" vind je vijf vragen:

- dagelijkse briefing;
- wat is mijn volgende beste actie (met de reden erbij);
- wat heb ik te lang laten liggen (meer dan 14 dagen niet aangeraakt);
- welke ideeën horen bij elkaar (gedeelde tags);
- wat heb ik eerder besloten.

## Werk & projecten (Projects)

Vijf tabbladen:

- **Vandaag:** je dagplanning. Wat gepland staat, te laat is of die dag af moet, komt eerst. Daarna je belangrijkste taken tot je werktijd vol is (4, 6 of 8 uur). Taken die op een andere taak wachten staan apart, met waarop. Wat niet meer past, staat onder "Past er niet meer in".
- **Week:** maandag tot en met zondag. Taken staan op hun planningsdag of deadline, en wat te laat is op vandaag. Een terugkerende taak laat zijn volgende keren zien als "komt terug"; die worden pas echt aangemaakt als je de vorige afrondt. Onder "Nog in te plannen" kies je een dag voor belangrijke taken zonder datum.
- **Projecten:** elk project met voortgang, status, open taken en notities. Een project kan bijdragen aan een doel.
- **Doelen:** elk doel met zijn projecten en de voortgang van hun taken.
- **Voorstellen:** de assistent doet voorstellen; jij beslist per wijziging.

Een taak bewerk je door op de titel te klikken:

- status, prioriteit en deadline;
- gepland op (de dag waarop je eraan werkt) en geschatte tijd;
- herhalen (elke dag, week of maand, of elke n dagen, weken of maanden): rond je een terugkerende taak af, dan komt de volgende als nieuwe open taak;
- project en notitie;
- **Wacht op:** de taken die eerst af moeten. Een kring (A wacht op B en B op A) wordt geweigerd.

**Voorstellen:**

- **Controleer mijn planning:** vaste controles op je eigen data, zonder model. Er gaat niets naar buiten. Je krijgt voorstellen voor verlopen deadlines, taken met een deadline binnen 2 dagen maar zonder prioriteit, en projecten waarvan alle taken klaar zijn.
- **Vraag het taalmodel:** bijvoorbeeld "Verdeel dit project in kleine taken". Voordat je vraagt, zie je wat er naar het model gaat: titels, soort, status, prioriteit, deadlines, planning en projectkoppeling van je open werk. Geen notities of bestanden.
- **Bevestigen:** een voorstel verandert niets. Elke wijziging (nieuw, wijzigen of archiveren) accepteer of wijs je apart af. "Verwijderen" archiveert: je kunt het terughalen in Second Brain. In de geschiedenis van het item staat of de wijziging uit een vaste controle, het model of Demo Mode kwam.

## Content Studio

1. Vul idee, doel, doelgroep, stijl en kanaal in.
2. Klik "Concept schrijven". Bij elke versie staat de reden achter de keuzes.
3. Geef feedback voor een nieuwe versie. Alle versies blijven bewaard.
4. Gebruik "Hergebruik" om van één idee concepten in meerdere formats te maken.

## Marketing Studio en Social Media Studio

Beide studio’s maken gewone concepten, dezelfde als in Content Studio. Ze volgen ook dezelfde goedkeuring.

**Merk.** Bovenaan staat welke Brand-bestanden worden gebruikt (categorie Brand in Geheugen & bestanden, plus geheugen met de tag `merk`). Laat je doelgroep of toon leeg, dan komen die uit deze bestanden. Elk concept vermeldt welke Brand-bestanden in de prompt zaten. Een stuk van hun tekst (max. 8000 tekens) gaat mee naar het taalmodel.

**Marketing Studio:** campagnes, contentstrategieën, advertenties (per platform, met varianten), nieuwsbrieven en contentkalenders. Het tabblad Contentkalender toont ook je eigen planning.

**Social Media Studio:**

- **Maken:** posts, captions, hooks, hashtags, korte videoscripts (TikTok, Shorts, Reels), scripts en carrousels, voor Instagram, TikTok, LinkedIn, Facebook en YouTube. Kies je meerdere platforms, dan krijg je één concept per platform, geschreven volgens de regels van dat platform.
- **Hergebruiken:** maak nieuwe content van een bestaand concept of van een bestand uit je bibliotheek, bijvoorbeeld een blog in de categorie Content. De kern blijft hetzelfde.
- **Variaties per platform:** bij elk concept kun je met één klik variaties voor andere platforms maken.
- **Planning:** je eigen contentkalender.

**Preview en goedkeuring.** Elk concept toont een preview in een kader van het platform, met de tekst "preview, niet geplaatst". Daarna:

1. **Ter goedkeuring aanbieden:** je beslist in het Approval Center.
2. **Pas na goedkeuring** verschijnen deze knoppen:
   - **Exporteren…** vraagt eerst om bevestiging en downloadt alleen de goedgekeurde versie, als Markdown of tekst.
   - **Inplannen…** vraagt opnieuw goedkeuring in het Approval Center, met de tekst, datum en platform erbij. Daarna staat het in je eigen kalender. Er wordt niets geplaatst: op die dag publiceer je het zelf.
   - **Ik heb het gepubliceerd…** legt vast dat jij het hebt geplaatst.
3. **Een nieuwe versie** (bijvoorbeeld via feedback in Content Studio) moet opnieuw worden goedgekeurd en haalt een oude planning weg.

De app publiceert nooit zelf en heeft geen koppeling met de platforms.

## YouTube Studio

Alles rond je kanaal: video- en Shorts-ideeën, contentseries, scripts, hooks, titels, beschrijvingen, hoofdstukken, thumbnailconcepten, ondertitels, uploadplanning en kanaalstrategie. Tone of voice en doelgroep komen uit je Brand-bestanden.

- **Shorts uit lange video.** Plak het transcript, kies een bestand uit je bibliotheek of een videoproject met ondertitels. Het taalmodel maakt 2–8 Shorts-concepten; elk wordt een apart concept met het fragment dat het gebruikt. Tijdcodes die niet in de tekst staan, achteruit lopen of langer dan 60 seconden zijn, worden weggehaald en gemarkeerd met [CHECK].
- **Ondertitels (SRT)** worden op deze computer gemaakt, zonder taalmodel. Met tijdcodes in de tekst kloppen de tijden; zonder tijdcodes worden ze geschat en staat dat erbij. Na goedkeuring exporteer je een `.srt`-bestand.
- **Hoofdstukken** gebruiken alleen tijdcodes uit je tekst; ontbreken die, dan staat er [CHECK: tijd].
- **Statistieken** alleen via de officiële YouTube Data API: zet `YOUTUBE_API_KEY` en `YOUTUBE_CHANNEL_ID` in `.env`. Die koppeling leest alleen openbare cijfers (weergaven, likes, reacties, abonnees) en kan niets uploaden. Zonder koppeling worden er geen cijfers getoond of verzonnen. De analyse stuurt alleen titels, datums en aantallen naar het taalmodel en zegt wat er niet in de cijfers zit (kijkduur, CTR).
- **Uploaden en publiceren doe je altijd zelf in YouTube.** Deze app heeft geen uploadfunctie. Exporteren en inplannen werkt zoals in de andere studio's: alleen na goedkeuring in het Approval Center.

## Video Studio

Renderen gebeurt lokaal met FFmpeg (`VIDEO_PROVIDER=ffmpeg` in `.env`, macOS: `brew install ffmpeg`). Er gaat niets van je computer af.

1. **Uploaden en bekijken.** Upload een mp4, mov of webm. De speler toont de video in het gekozen beeldformaat.
2. **Bewerkplan maken:**
   - **Begin en einde knippen**, of **clips** kiezen. Clips voeg je samen tot één video, of je maakt van elke clip een losse video (meerdere clips uit één video).
   - **Beeldformaat**: origineel, 9:16, 1:1 of 16:9. Het beeld wordt gevuld en in het midden bijgesneden.
   - **Ondertitels**: plak SRT of eenvoudige regels. Tijden gelden voor de originele video en worden bij knippen en clips omgerekend. Kies "in het beeld branden" of een apart ondertitelspoor; je krijgt er altijd ook een `.srt` bij.
   - **Tekstlagen**: tekst op het beeld met plaats, grootte, stijl, kleur en eigen tijden. Optioneel ook op de thumbnail.
   - **Thumbnail**: een moment uit de video, in het beeldformaat, met de gekozen tekstlagen.
   - **Titels en beschrijving**: schrijf ze zelf of laat hooks, titels, een beschrijving of captions voorstellen. Alleen de titel en je beschrijving gaan naar het taalmodel, de video niet.
3. **Render klaarzetten → Goedkeuring aanvragen.** Er draait niets voordat je in het Approval Center goedkeurt.
4. **Voortgang en resultaat.** Je ziet de voortgang in procenten. Een render heet pas **klaar** als FFmpeg zonder fouten is gestopt én elk gemaakt bestand met ffprobe te lezen is. Anders staat er "Render mislukt" met de melding van FFmpeg (bijvoorbeeld "De schijf is vol"), en is er niets opgeslagen.
5. **Bekijken en downloaden.** Bekijk het resultaat in de app en download de video, de thumbnail of de `.srt`. Er wordt nooit iets gepubliceerd of geüpload.

Tekstlagen en ingebrande ondertitels worden in je browser getekend als transparante afbeeldingen. FFmpeg legt die over de video met het standaardfilter `overlay`. Zo werkt het ook met een FFmpeg zonder `drawtext` of libass, zoals de huidige Homebrew-versie.

**Andere videoproviders** zijn losse adapters (zie `docs/video-adapters.md`). Een AI-videodienst toevoegen verandert niets aan goedkeuring, voortgang of opslag.

## Kosten

Vóór elke actie die geld kan kosten, laat de app zien wat er gebeurt: agents, connectors, tokens, beelden, lengte, het laagste en hoogste bedrag en wat er nog over is van je budget. Pas na **Akkoord, starten** gebeurt er iets. Gratis werk start meteen en staat als €0,00 in het logboek. Is een prijs niet bekend, dan start de actie niet.

- **Limieten** (`#/costs`): standaard €5 per opdracht, €20 per dag, €75 per week en €200 per maand. Wat jij hebt opgeslagen, gaat voor. De app verhoogt een limiet nooit zelf.
- **Boven de taaklimiet** kies je zelf: goedkopere modus, eenmalig goedkeuren of annuleren. Eenmalig goedkeuren geldt alleen voor die taak, en nooit boven je dag-, week- of maandlimiet.
- **Budget op tijdens een taak:** de lopende stap wordt afgemaakt, daarna pauzeert de taak. Je ziet wat klaar is en wat wacht.
- **Modus:** Gratis (goedkoopste model, Wikipedia, eigen tekeningen, Mac-stem; kost hooguit centen), Budget (standaard, hooguit één Short per opdracht) of Volledige productie (tot drie Shorts, alle diensten die jij hebt aangezet).
- **Kostenlogboek:** geschat en werkelijk bedrag per taak, met een CSV-export zonder sleutels.
- **Betalen** doe je altijd zelf bij de aanbieder. De app koopt nooit tegoed.

Bedragen zijn ramingen op basis van prijslijsten. Je echte rekening staat bij de aanbieder.

## Short Factory

Eén opdracht, tot drie verticale geschiedenis-Shorts met getekende poppetjes (`#/shorts`).

1. Typ je opdracht (de Shorts worden standaard Engels) en kies eerst **Test met één Short**. Lukt die, dan maakt **Bekijk plan en kosten** er tot drie tegelijk. Je ziet per Short de geschatte kosten in euro, je daglimiet en je resterende budget. Ontbreekt het onderwerp, dan komt er één vraag.
2. **Vraag goedkeuring aan** en keur de research goed in het Approval Center. Daarna loopt het vanzelf: ideeën, scripts, feitencheck, stem en montage. De opdracht pauzeert bij je kostenlimiet; met **Hervatten** gaat hij verder zonder klare stappen opnieuw te betalen.
3. Laat de pagina open tijdens **Montage**: je browser tekent de scènes, FFmpeg maakt de video.
4. Bekijk en keur elke Short. Je kunt een andere hook, opening, titel, thumbnailtekst, achtergrond of muziek kiezen, of alleen dat onderdeel opnieuw maken. Kost iets geld, dan noemt de app eerst het bedrag.
5. Vink onder **Controle** aan wat alleen jij kunt beoordelen, keur goed en kies **Klaarzetten voor YouTube**. De Short staat dan bij YouTube Studio → Goedkeuring. Daar keur je de onderdelen, de upload (privé of gepland) en het openbaar maken elk apart goed.

Een **testopdracht** is gratis en gebruikt vaste voorbeeldverhalen (DEMO DATA). De stem van je Mac is alleen voor previews: Apple staat publiceren niet toe. Voor uploaden is Google OAuth nodig en een stem met commerciële rechten.

**Connector Setup Center** (Settings): elke dienst met status, kosten, limiet, test en schakelaar, en een uitleg in tien stappen. Betaalde diensten staan uit tot jij ze aanzet. Zonder extra diensten tekent de app alles zelf.

**Groei** (YouTube Studio): de weg naar monetization, retentie per video en een weekrapport. Scenario's zijn nooit een garantie.

## Code Lab

Code Lab werkt met GitHub (lezen, en na goedkeuring een pull request) en Graphify (de codegraaf). Alles wat je ziet, komt uit een van die twee, of het staat erbij dat het ontbreekt.

- **Repository**: hoofdbranch, branches (beveiligde gemarkeerd), recente commits, en of de Graphify-index achterloopt op de nieuwste commit.
- **Zoeken, afhankelijkheden en impact** (Codegraaf): relevante bestanden bij een vraag, waar een symbool staat, wie iets aanroept, de afhankelijkheden van een bestand, gekoppelde tests en impact.
- **Code-assistent**: code uitleggen, een foutmelding analyseren of verbeteringen voorstellen. Het bestand komt van GitHub, de samenhang uit Graphify. Naar het taalmodel gaan alleen de code (met verborgen geheimen), die context en je vraag. Het resultaat is een conceptnotitie met de bronnen erbij; er wordt geen code gewijzigd.
- **Wijziging voorbereiden**: per bestand nieuw, wijzigen of verwijderen, met een reden. Je ziet per wijziging welke bestanden veranderen, wat (+/− regels), waarom, de risico’s, de testresultaten, de diff en de impact.
- **Testresultaten**: Code Lab voert zelf geen code uit. Voor een pull request staat er eerlijk "nog niet getest"; daarna toont het de echte CI-resultaten van GitHub voor de branch.
- **Pull request**: kies een nieuwe branchnaam en een doelbranch, en bied hem ter goedkeuring aan. Pas na "Goedkeuren" in het Approval Center maakt de app de branch en de pull request. Er wordt nooit gemerged of gedeployed.

Wat Code Lab nooit vanzelf doet:

- naar main, master, de hoofdbranch of een productie- of releasebranch schrijven (`release/…`, `hotfix/…`, `production`, `gh-pages`, …), of een bestaande branch overschrijven;
- code verwijderen: een verwijderd of geleegd bestand, of een wijziging die 20 regels of meer netto weghaalt, moet je apart aanvinken; zonder dat vinkje weigert de server, ook na goedkeuring;
- secrets uitlezen: `.env`-bestanden (behalve `.env.example`), sleutels (`.pem`, `id_rsa`, …), `.npmrc`, credentials- en secrets-bestanden worden geweigerd. Sleutels en tokens in gewone code worden vervangen door `[GEHEIM VERBORGEN]` voordat iets getoond, bewaard of naar een model gestuurd wordt. Een wijziging met een geheim erin wordt geweigerd;
- productiecode publiceren: er is geen merge-, deploy- of releasefunctie. Wijzigingen aan CI- of deploybestanden krijgen een apart risico;
- een pull request openen zonder jouw goedkeuring.


## Trading Lab

Trading Lab is uitsluitend voor analyse, educatie en paper trading (oefenen met nepgeld). Er is geen koppeling met een broker of exchange en geen live marktdata: elke koers komt van jou. Sneltoets: `g` en dan `t`.

- **Paper-account**: je eigen nepstartkapitaal, valuta en grens voor risico per trade (standaard 10.000 EUR en 1%).
- **Trade vastleggen**: een paper trade (nu openen met nepgeld) of een eerdere trade (zelf overgetypt, om van te leren). Bij elke trade schrijf je een hypothese, aannames en een invalidatie (wanneer je idee fout is). Vóór het opslaan zie je het risico tot de stop, de mogelijke opbrengst, de verhouding, waarschuwingen (stop aan de verkeerde kant, risico boven je grens) en wat er ontbreekt.
- **Handelslogboek**: notities per trade, sluiten tegen een koers die jij typt, en een terugblik: plan gevolgd, uitkomst van de hypothese en de les.
- **Evaluatie**: winst en verlies, gemiddelde R, profit factor, grootste terugval, resultaten per strategie, plan gevolgd en hypotheses. Altijd met de onzekerheden (te weinig trades, paper trading kent geen slippage of echte emoties, het verleden voorspelt niets) en de ontbrekende gegevens.
- **Analyses** (taalmodel): marktanalyse, strategie, scenario's of evaluatie van eerdere trades. Elke analyse toont risico's, aannames, onzekerheden en ontbrekende gegevens, ook als het model ze vergat. Formuleert het model iets als zekerheid ("zal zeker stijgen"), dan krijg je een waarschuwing. Naar het model gaan alleen het onderwerp, jouw gegevens en je vraag.

Wat Trading Lab nooit doet: echte orders plaatsen, geld verplaatsen, een brokeraccount wijzigen of automatisch handelen. Daarvoor bestaat geen functie, en een opdracht als "koop 10 aandelen Apple" of "koppel mijn broker" wordt in het Command Center geweigerd. Een voorspelling wordt nooit als zekerheid gepresenteerd. Alles staat in je lokale database: het zit in de data-export en wordt meegewist bij "Alles verwijderen"; trades en analyses kun je los verwijderen.

## Skills

Elke skill heeft een versie, schema's, toegestane tools, een risiconiveau, goedkeuringsregels en testgevallen. Je kunt skills uitschakelen. Onder **Skills voor Shorts** staan de zeventien vaste skills van de Short Factory, met wat ze mogen, nooit mogen, kosten en of ze bij je laatste echte Short werkten.

Een nieuwe skill voorstellen levert een voorbereid bestand op, maar dat wordt niet geïnstalleerd. Om het te activeren:

1. Zet het bestand in `packages/skills/src/skills`.
2. Voeg het toe aan `catalog.ts`.
3. Draai `npm test`.

## Automations

Met "Nu uitvoeren" test je een taak. Met "Inplannen" zet je hem aan; hij loopt dan op zijn tijd zolang de planner aan staat. Was je laptop uit, dan wordt hij die dag één keer ingehaald. Automations maken alleen concepten: bij elke run zie je de concepten en kies je "Behouden" of "Weggooien". Contentconcepten beoordeel je in Content Studio.

## Geheugen & bestanden (Memory)

Vier tabbladen: **Bestanden**, **Vragen**, **Geheugen** en **Beheer**.

**Bestanden**

- **Uploaden** in een categorie: Inbox, Knowledge, Brand, Content, Projects, Trading of Archive, met tags. Bestanden blijven op deze computer.
- **Tekst lezen:** bij PDF, Word (.docx), tekst, Markdown, CSV, JSON en HTML wordt de tekst lokaal gelezen, zonder externe dienst. Bij afbeeldingen, video en gescande PDF's lukt dat niet; dat staat er dan bij. Het bestand zelf is wel bewaard.
- **Zoeken** in titels, tags, samenvattingen en tekst. Je ziet het stukje tekst waarin de woorden staan.
- **Filteren** op categorie, soort bestand en tag.
- **Bekijken:** klik op een bestand voor de inhoud, de categorie, de tags en de acties.
- **Samenvatten** stuurt de tekst van dat ene bestand naar het taalmodel. De samenvatting toont of hij van het model of van Demo Mode komt, met 3 tot 5 belangrijke punten.
- **Bewaar als geheugen:** een belangrijk punt of je eigen zin wordt een geheugen, gekoppeld aan het bestand.
- **Downloaden** geeft altijd het originele bestand.
- **Verwijderen** vraagt eerst om bevestiging. Daarna zijn het bestand, de gelezen tekst en de samenvatting definitief weg, ook als je het bronitem in Second Brain verwijdert. Opgeslagen geheugen blijft.

**Vragen**

1. Je stelt een vraag. Er wordt eerst alleen op deze computer gezocht, in alle categorieën behalve Archive en in je geheugen, of in één categorie die je kiest.
2. **Niets gevonden:** je krijgt "Dit staat niet in je bestanden." Er gaat niets naar een taalmodel en er wordt niets verzonnen.
3. **Wel iets gevonden:** je ziet welke stukken naar het taalmodel zouden gaan, en pas na "Vraag het taalmodel" worden ze verstuurd.
4. Het model mag alleen uit die stukken antwoorden en verwijst met [1], [2]. Staat het antwoord er niet in, dan zegt het dat.
5. Onder **Gebruikte bronnen** staan de bestanden en geheugens waarop het antwoord rust, met categorie, het fragment en een downloadknop. Een goed antwoord kun je bewaren als geheugen.

**Geheugen:** alles wat je hebt bewaard, met de herkomst en het bestand waar het uit komt. Je kunt zelf iets toevoegen of verwijderen, en verwijderen vraagt eerst om bevestiging.

**Beheer:** alle items per herkomst, het tool-log en alles wissen. "Alles exporteren (JSON)" staat bovenaan de sectie.

## Approval Center

Per verzoek zie je de verwachte kosten, de connector, of de rechten zijn gecontroleerd, de risico's, de actie, het doel, wat er van je computer af gaat, welke bestanden het raakt, het risico en de reden, met daaronder een voorbeeld of diff en de exacte invoer. Je kunt goedkeuren (dan wordt precies dat uitgevoerd), afwijzen met een notitie, bewerken (alleen velden zoals de branchnaam) of een mislukt verzoek opnieuw proberen. Opnieuw proberen zet het terug in de wachtrij: het voert pas uit als je het opnieuw goedkeurt. Filter op "Wacht op jou", "Mislukt" of "Alles".

## Sneltoetsen

Druk op `?` voor het overzicht. Sneltoetsen werken niet terwijl je in een tekstveld typt, behalve Ctrl/⌘+K.

| Toets | Wat |
| --- | --- |
| Ctrl/⌘+K of `/` | Naar de commandobalk |
| `g` dan `c` · `b` · `s` · `v` · `l` · `p` · `k` · `a` · `m` · `i` · `g` | Command Center · Second Brain · Content Studio · Video Studio · Code Lab · Projects · Skills · Automations · Memory · Settings · Approval Center |
| Spatie ingedrukt op de microfoonknop | Push-to-talk |
| Esc | Dialoog sluiten, spraak stoppen |
