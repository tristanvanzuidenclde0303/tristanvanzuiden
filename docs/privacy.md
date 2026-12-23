# Privacy en veiligheid

## Waar data staat

| Data | Waar | Verlaat je machine? |
|---|---|---|
| Bijgevoegde bestanden (inhoud) | `data/live-files/`, `data/demo-files/` (lokaal, in `.gitignore`) | Nee |
| Second Brain-items, concepten, transcripties, logs, audit-geschiedenis | `data/live.sqlite`; demodata apart in `data/demo.sqlite` (lokaal, in `.gitignore`) | Nee |
| Codevragen en -zoekopdrachten | Graphify, alleen als `GRAPHIFY_MCP_*` is ingesteld | Alleen je vraag, de bestandsnaam of de symboolnaam die je intypt of aanklikt |
| Index-status | Graphify en (met `GITHUB_TOKEN`) GitHub | Niets van jou: alleen de repositorynaam, om de commit op te vragen |
| Tekst voor concepten | Taalmodel, alleen als `MODEL_PROVIDER=anthropic` | Alleen de brief en eerdere versie |
| Pull requests | GitHub, alleen na goedkeuring | Alleen de goedgekeurde bestanden |
| Geüploade video's | Niets: blijven in `data/<modus>-video/` op deze computer | Niets |
| Renders met `VIDEO_PROVIDER=ffmpeg` | Niets: FFmpeg draait lokaal | Niets |
| Renders met `VIDEO_PROVIDER=http` | Je videoprovider en de opslag uit `VIDEO_STORAGE_URL`, alleen na goedkeuring | De video zelf en de bewerkinstructies (het Approval Center toont wat en waarheen) |
| Hooks en captions voor een video | Taalmodel | Alleen de titel van het videoproject |
| Wekwoorden ("Hey Jarvis") | Je eigen Mac, alleen als je het aanzet | Niets |
| Stem (browser-spraak) | Spraakdienst van je browser, alleen opt-in en alleen terwijl je de knop ingedrukt houdt | Ja, zie hieronder |

Graphify wordt nooit gebruikt als persoonlijke database.

## Regels die in de code afgedwongen worden

- **Geen secrets in de repo.** `.env` staat in `.gitignore`, en `.env.example` bevat alleen namen.
- **Geen sleutels in logs.** `redact()` verwijdert velden als `apiKey`, `token`, `authorization` en `password`, en waarden die eruitzien als sleutels (`sk-…`, `ghp_…`, `AKIA…`).
- **Geen sleutels naar de browser.** `/api/health` geeft alleen terug of een provider live of demo is.
- **Externe acties vereisen goedkeuring.** Dit wordt afgedwongen in `ToolRegistry`, niet alleen in de UI.
- **Automations maken alleen concepten.**
- **Codewijzigingen:** paden moeten relatief zijn, zonder `..`, en mogen niet naar `.env` wijzen. Er wordt nooit direct naar `main` of `master` geschreven.
- **API alleen lokaal.** De API luistert standaard op `127.0.0.1`. Met `API_TOKEN` is elke aanroep beveiligd met een bearer token.
- **Geen aanvallen via andere websites.** Elk verzoek wordt eerst gecontroleerd:
  - De Host-header moet localhost zijn, of in `API_ALLOWED_HOSTS` staan. Dat blokkeert DNS rebinding.
  - Een verzoek uit de browser moet van het dashboard komen: `Origin` moet in `DASHBOARD_ORIGINS` staan, en `Sec-Fetch-Site: cross-site` wordt geweigerd.
  - Een wijzigend verzoek met inhoud moet `application/json` zijn. Een "simpele" form- of tekstpost van een andere site komt dus niet door.
  - Antwoorden hebben `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy: same-origin` en een strikte CSP.
- **Demodata en echte data zijn gescheiden.** Elke modus heeft een eigen databasebestand. In Live Mode bestaan geen mock-providers en geen demo-stem: een dienst zonder configuratie geeft een foutmelding en nooit nep-uitvoer.
- **Audit-geschiedenis.** Elke wijziging aan een item wordt vastgelegd: wat er veranderde, wanneer en door wie (jij, een automation, een tool). De geschiedenis staat in de export, en "Alles wissen" verwijdert haar ook.
- **Bijgevoegde bestanden blijven lokaal.** De inhoud staat in `data/live-files/` of `data/demo-files/`, opgeslagen onder de SHA-256 van de inhoud. In de database staan alleen naam, type, grootte en hash.
  - Verwijder je een bestand of het item waar het bij hoort, dan wordt de inhoud ook van schijf gewist, tenzij een ander item exact hetzelfde bestand heeft. "Alles wissen" wist de hele map.
  - Downloaden levert altijd een download op (`Content-Disposition: attachment`, CSP `sandbox`). Typen die niet op de veilige lijst staan, zoals HTML, gaan als `application/octet-stream` de deur uit. Een geüpload bestand kan dus nooit als pagina op de API draaien.
  - De export bevat de metadata van de bestanden, niet de inhoud. Die kopieer je zelf uit de map.
- **De PWA bewaart geen persoonlijke data.** De service worker cachet alleen de app-shell (HTML, JS, CSS, iconen) en nooit `/api/*`.

## Stem

- **Standaard:** een demo-stem zonder microfoon. Wat die opslaat, wordt gelabeld als `DEMO DATA`.
- **Browser-spraak (opt-in, met toestemming in Settings):** Chrome en Edge sturen de opname naar de spraakdienst van Google of Microsoft, Safari naar Apple. Dit gebeurt alleen terwijl je de knop ingedrukt houdt, en nooit langer dan 60 seconden per keer. Wissel je van tabblad, dan stopt de opname. Zolang de microfoon open is, staat er "Microfoon aan" in beeld. Wat je zegt en iets maakt of wijzigt, wordt eerst als plan getoond en pas na "Uitvoeren" gedaan.
- **Jarvis praat mee (staat uit tot je hem zelf aanzet):** bij een gewone vraag gaan je vraag, de laatste vier vragen en antwoorden, en de titels van je focus, deadlines en Shorts naar Claude; het antwoord gaat naar ElevenLabs. Je akkoord bij het aanzetten geldt per antwoord tot 4 dollarcent en binnen je limieten. Het geluid van "Hello boss" zit vast in de app.
- **Jarvis-stem per antwoord (betaald, alleen na jouw klik en akkoord op de kosten):** de tekst van dat ene antwoord gaat naar ElevenLabs, hooguit 600 tekens. Het geluid gaat naar je browser en wordt niet bewaard.
- **Wakker maken met je stem (staat uit tot je het zelf aanzet in Settings):** je kiest zelf of de microfoon open blijft zolang het dashboard open is, of altijd. Bovenin staat dan "Microfoon luistert naar Jarvis", met een knop om hem uit te zetten; de globale pauze zet hem ook uit.
  - Twee klappen openen alleen je dashboard; dat kun je uitzetten, dan moeten de woorden erbij. Klappen worden in de pagina zelf herkend. Elk stukje spraak gaat naar de API op je eigen Mac, die er met de dicteerfunctie van macOS tekst van maakt. Er gaat geen geluid naar internet.
  - Het geluid staat heel even in een tijdelijk bestand, dat meteen wordt gewist. Een zin zonder wekwoord wordt niet bewaard, gelogd of teruggestuurd.
  - Kies je "Altijd, ook als mijn dashboard dicht is", dan luistert een klein programma in de menubalk ("Jarvis"). Het geeft het geluid alleen door aan de API op deze Mac, die hooguit de zin van dat moment in het werkgeheugen houdt. Met jouw toestemming bij Toegankelijkheid zet het ook het venster van je dashboard-app op volledig scherm als die opent; het leest of bedient niets anders. Het start mee met je Mac tot je het uitzet, in de menubalk of in Settings. Verwijderen: zet het uit en gooi `~/Library/Application Support/SecondBrainOS` weg.
  - Met je stem start het meekijken nooit en wordt er niets verstuurd. Je vraag wordt alleen klaargezet; stoppen en pauzeren kan wel met je stem.
- Esc of de stopknop breekt een opname met de microfoonknop direct af.
- Je kunt de transcriptgeschiedenis wissen vanuit het Command Center of via Memory.

## Exporteren en verwijderen

- **Memory → "Alles exporteren"**, of `GET /api/export`: een volledige JSON-export.
- Losse items en bronnen verwijder je in Memory of Second Brain. Relaties naar een verwijderd item worden ook opgeruimd.
- **Memory → "Alles wissen"** (typ WISSEN ter bevestiging), of `DELETE /api/data?confirm=DELETE-ALL`. Dit kan niet ongedaan worden gemaakt.

## Screen Copilot

- Meekijken start nooit vanzelf. Je browser vraagt elke keer welk venster je deelt en toont dat zelf ook. De app kan je scherm niet zonder die keuze zien, en leest geen toetsaanslagen.
- Er wordt pas een beeld gemaakt als je iets vraagt of op "Analyseer scherm" klikt. De tekst wordt op je eigen Mac gelezen met de tekstherkenning van macOS.
- Een beeld staat hooguit vijf minuten in het werkgeheugen. Voor het lezen staat het heel even in een tijdelijk bestand, dat meteen wordt gewist. Opslaan gebeurt alleen als je op "Bewaar beeld" klikt, met een einddatum.
- Voor uitleg door Claude gaat één beeld naar Anthropic, na de controle op gevoelige gegevens, jouw akkoord en de kosten. De controle kan iets missen: kijk zelf naar het beeld.
- Vragen en antwoorden staan in het sessielog en kun je per sessie wissen. "Alles verwijderen" wist ook bewaarde beelden.
- Er is geen functie die klikt, typt, verstuurt of een order plaatst.
