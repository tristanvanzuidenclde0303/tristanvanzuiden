# Architectuur

## Lagen en afhankelijkheden

```
apps/dashboard ──► packages/ui ──► packages/types
      │                                 ▲
      └── HTTP /api ──► apps/api ───────┤
                          │             │
                          ├──► packages/agent-core ──► packages/providers
                          ├──► packages/skills
                          └──► node:sqlite (data/brain.sqlite)
```

Elke pakketgrens is een echte import, zodat Graphify er een zinvolle dependency graph van kan maken.

| Pakket | Verantwoordelijkheid | Belangrijkste bestanden |
|---|---|---|
| `packages/types` | Gedeelde domeintypes: entiteiten, herkomst, approvals, tools, skills, content, video, code, automations, voice | `src/*.ts` |
| `packages/providers` | Wisselbare adapters achter interfaces; mock + live | `model/`, `video/`, `graphify/`, `github/`, `config.ts` |
| `packages/agent-core` | `ToolRegistry` (validatie, logging, redactie, approvals), 14 tools, `routeCommand`, content-service, diff | `registry.ts`, `tools/`, `router.ts` |
| `packages/skills` | Leest, controleert en bewaart skillbestanden (`SkillLibrary`, `checkSkillFile`, semver) | `library.ts`, `skillFile.ts` |
| `skills/` | De 11 meegeleverde skills als bestanden: `<naam>/<versie>.skill.json`, plus `skill.schema.json` | zie `skills/README.md` |
| `packages/ui` | Thema, componenten, `KnowledgeGraph` | `theme.css`, `components.tsx` |
| `apps/api` | Composition root, SQLite-opslag, inzichten, automations, HTTP | `app.ts`, `store/`, `services/`, `http/` |
| `apps/dashboard` | 11 secties, API-client, voice-laag | `App.tsx`, `sections/`, `voice/` |

## Tool-aanroep

1. Een opdracht (tekst, stem of knop) komt binnen via `POST /api/command` of `POST /api/tools/:name`.
2. `routeCommand` kiest een tool en de bijbehorende skill. De API controleert dat die skill actief is en de tool mag gebruiken.
3. `ToolRegistry.execute` valideert de invoer met zod.
4. **Policy `auto`**: de tool draait direct. Dit geldt alleen voor interne, omkeerbare of alleen-lezen acties.
5. **Policy `approval`**: er komt een `ApprovalRequest` in de wachtrij, met samenvatting, reden, risico en preview. Na goedkeuring voert `approveAndRun` exact de goedgekeurde invoer uit. Wijkt de invoer af, dan wordt de aanroep geblokkeerd.
6. Elke aanroep wordt gelogd met status, duur en herkomst. Geheimen in de invoer worden geredigeerd.

| Tool | Policy | Extern |
|---|---|---|
| memory.search, memory.save, projects.create, tasks.create | auto | nee |
| content.draft, content.repurpose, video.prepare, notifications.prepare | auto (alleen concepten) | nee |
| graphify.query, graphify.impact, github.read | auto (alleen lezen) | ja |
| github.prepare_change | auto (schrijft niets naar GitHub) | nee |
| **video.render** | **approval** | ja |
| **github.create_pull_request** | **approval** (nooit naar main/master) | ja |

## Commando's: eerst een plan, dan uitvoeren

De commandobalk is de hoofdingang. Een commando gaat in twee stappen:

1. **Plan** (`POST /api/command/plan`, met optioneel `contextId`). `planCommand` (`packages/agent-core/src/planner.ts`) begrijpt het commando zonder taalmodel. Het resultaat is dus voorspelbaar en direct zichtbaar. Het plan bevat:
   - de bedoeling en de skill (met versie);
   - het item waar het over gaat: het geopende item, een naam in de tekst, of bij "mijn nieuwe project" het nieuwste project;
   - de stappen, met per stap de tool, het beleid, of hij extern is, welke verbindingen hij nodig heeft en wat er naar buiten gaat;
   - het verwachte resultaat, de aannames en of er goedkeuring nodig is.

   Ontbreekt er iets, dan wordt het plan `blocked` met een uitleg en is er niets uitgevoerd. Dat gebeurt bij een onbekend item, een uitgeschakelde skill, een tool die de skill niet mag gebruiken, of een niet-geconfigureerde verbinding.
2. **Uitvoeren** (`POST /api/command/runs/:id/start`). `CommandService` (`apps/api/src/services/commands.ts`) voert de stappen op de achtergrond uit via het `ToolRegistry`, dus met de gewone logs en goedkeuringen. Het dashboard volgt `GET /api/command/runs/:id`.
   - Een stap met beleid `approval` laat de run wachten (`awaiting_approval`). Na goedkeuring of afwijzing in het Approval Center werkt de run zichzelf bij.
   - Elke run wordt bewaard (`command_runs`) en vormt zo de geschiedenis van opdrachten.

Push-to-talk gebruikt `POST /api/command`. Bestaat het plan alleen uit tools die lezen (`READ_ONLY_TOOLS`), dan wordt het meteen uitgevoerd. Maakt of wijzigt het iets, dan komt alleen het plan terug (`needsConfirmation: true`); dat draait pas na `POST /api/command/runs/:id/execute`, als jij op "Uitvoeren" hebt gedrukt. Zo kan een verkeerd verstane zin nooit ongezien iets opslaan. Stappen die goedkeuring nodig hebben, wachten daarna nog steeds in het Approval Center.

### Spraak

- Push-to-talk voor opdrachten (de wekwoorden staan los hiervan, zie `apps/dashboard/src/wake`): de microfoon is open zolang je de knop (of spatie/Enter) ingedrukt houdt. Hij sluit bij loslaten, Esc, "Stop", wisselen van tabblad of venster, en uiterlijk na 60 seconden.
- Zolang een echte microfoon open is, staat "Microfoon aan" in de statusbalk en in de titel van het tabblad (`voice/activity.ts`). De demo-stem gebruikt geen microfoon en toont dat dus niet.
- Echte spraak (Web Speech API) is opt-in via Settings, met toestemming en taalkeuze. Audio wordt niet bewaard; alleen de tekst van het gesprek, die je kunt wissen.
- Er is geen altijd-luisteren-modus.
- Na het loslaten verschijnt eerst het transcript in een bewerkbaar veld. Er gaat niets naar de planner tot je op Bevestigen drukt (of Enter). Opnieuw gooit het transcript weg, Annuleren stopt alles.
- De browser geeft per zin een zekerheid (0–1). Onder 0,75, of bij maar één woord, is de spraak *onduidelijk* (`speechIsUnclear` in `@sbos/types`). Dan moet je de tekst aanpassen of "De tekst klopt" aanvinken. De server controleert dit opnieuw: een plan met een stap die iets verstuurt, publiceert of goedkeuring vraagt (`isWeightyStep`), wordt bij onduidelijke spraak geblokkeerd, en ook execute weigert het (409). Alleen lezen mag wel.
- Microfoonrechten worden bij de eerste druk gecontroleerd (`prepare()`). De druk die de vraag van Chrome oproept, neemt niet op. Bij weigering staat er hoe je het in Chrome en in macOS (Privacy en beveiliging → Microfoon) aanzet.
- Chrome stopt de herkenning soms zelf bij een pauze. Zolang je de knop vasthoudt, start hij opnieuw, zodat één druk één opname blijft.
- Voorlezen gaat per zin (Chrome breekt lange teksten af) en kiest bij voorkeur een lokale stem in de gekozen taal. Een knop Voorlezen staat bij elk antwoord; automatisch voorlezen en het bewaren van de tekstgeschiedenis zet je aan of uit onder "Spraak en privacy".

| Voorbeeld | Bedoeling | Tool | Nodig |
|---|---|---|---|
| Wat moet ik vandaag doen? | `today` | `brain.today` | niets, je eigen data |
| Welke ideeën horen bij dit project? | `related_ideas` | `brain.related_ideas` | een item |
| Maak een LinkedIn-post over mijn nieuwe project | `content` | `content.draft` | taalmodel |
| Maak hier een contentkalender van | `content_calendar` | `content.draft` | item, taalmodel |
| Maak een video-script van deze notitie | `video_script` | `content.draft` | item, taalmodel |
| Maak een plan voor deze feature | `feature_plan` | `planning.feature_plan` | item of feature, taalmodel |
| Analyseer wat er in mijn repository veranderd is | `repo_changes` | `github.recent_changes` | GitHub (alleen lezen) |

Wat de planner niet herkent, gaat naar de inbox. Er wordt niets geraden.

## Content: versies en goedkeuring

Een concept (`ContentDraft`) bewaart elke versie met de brief waarvoor die geschreven is (doel, doelgroep, toon), de soort versie (eerste, op feedback, nieuwe brief, zelf bewerkt), de herkomst en de reden. Bronnen uit de Second Brain staan als `sources` op het concept.

`parseStructure` (agent-core) leest uit de tekst de vorm per kanaal: slides, hooks, een thread met tekentelling, de onderwerpregel van een nieuwsbrief, of kalenderrijen. Kalenderrijen kunnen elk een eigen concept worden (`derivedFrom` wijst terug naar de kalender).

Statussen: concept → klaar voor review → wacht op goedkeuring → goedgekeurd of afgewezen → gepubliceerd. "Ter goedkeuring aanbieden" maakt een verzoek voor de tool `content.approve` in het Approval Center. Pas na goedkeuring wordt die versie vastgelegd als goedgekeurd. Een afwijzing komt met reden terug in Content Studio. "Gepubliceerd" is alleen een markering die jij zet nadat je zelf hebt gepubliceerd; de app publiceert niets.

## Approval Center

Elke tool met beleid `approval` maakt een verzoek in plaats van iets te doen. Een verzoek toont altijd dezelfde vaste gegevens (`ApprovalDetails`, gemaakt door de tool zelf via `details()`):

| Veld | Voorbeeld (pull request) |
| --- | --- |
| Actie | Nieuwe branch maken, bestanden erop zetten, pull request openen |
| Doel | `owner/repo · docs/readme → main` |
| Wat er verstuurd wordt | De nieuwe inhoud van 1 bestand, titel en beschrijving, naar GitHub |
| Bestanden | `README.md` (wijzigen) |
| Risico, reden, aangevraagd door | uit het verzoek |

Daaronder staan het voorbeeld (diff of tekst) en de exacte invoer.

- **Goedkeuren** voert de tool uit met precies de goedgekeurde invoer (de registry vergelijkt die). **Afwijzen** bewaart je reden; het bijbehorende item (concept, wijziging, render) krijgt die terug.
- **Bewerken** kan alleen bij een verzoek dat wacht, en alleen voor velden die de tool als `editable` markeert (branch en doelbranch bij een PR, de naam bij een render). Waar het verzoek bij hoort, kun je niet wijzigen. De invoer wordt opnieuw gecontroleerd, het voorbeeld en de details worden opnieuw opgebouwd, en de oude invoer staat in de geschiedenis.
- **Opnieuw proberen** kan alleen bij een mislukt verzoek. Het gaat terug naar "wacht" (het voert dus niet vanzelf uit), het voorbeeld wordt opnieuw opgebouwd en het bijbehorende item wacht weer. De vorige fout staat in de geschiedenis.
- Filters: wacht op jou, mislukt, alles.

## Automations: alleen concepten

- `AutomationService` draait 7 vaste achtergrondtaken. Elke taak maakt alleen concepten: notities met status `draft` of contentconcepten.
- **Harde grens in de ToolRegistry:** een aanroep met `requestedBy: 'automation'` mag alleen tools uit `AUTOMATION_TOOLS` gebruiken (lezen, `content.draft`, `video.prepare`). Al het andere wordt geweigerd en als `blocked` gelogd, ook tools die anders een goedkeuring zouden aanvragen. Een achtergrondtaak kan dus niet publiceren, versturen, verwijderen, uploaden, GitHub wijzigen, renderen of geld uitgeven.
- **Planner:** aan/uit in de app (bewaard per modus) of altijd aan via `AUTOMATIONS_ENABLED=true`. Een taak die is gemist omdat de laptop sliep, wordt dezelfde dag één keer ingehaald. Wie een taak aanzet nadat de tijd van vandaag voorbij is, krijgt geen directe inhaalrun. De dag van de laatste run staat in de database, dus een herstart laat niets dubbel lopen. Dezelfde taak kan niet twee keer tegelijk draaien.
- **Beoordelen:** elke run toont zijn concepten. Een notitie houd je ("open") of gooi je weg; een contentconcept gaat via Content Studio en het Approval Center.

## Skills: bestanden met versies

- Een skill is een bestand `<naam>/<versie>.skill.json` met instructies, toegestane tools, risico, goedkeuringsregels, JSON Schema voor in- en uitvoer, testgevallen en een changelog. Elke wijziging is een nieuw bestand met een hoger versienummer; oude versies blijven.
- Meegeleverde skills staan in `skills/` en worden nooit door de app beschreven. Skills en versies die je in de app maakt, komen in `data/<modus>-skills/`. Welke versie actief is en of een skill aan staat, staat in de database (`skill_state`), zodat het een herstart overleeft.
- Elk bestand wordt bij het laden gecontroleerd (`checkSkillFile`): naam en versie gelijk aan map en bestandsnaam, bestaande tools, tools die naar buiten schrijven moeten onder goedkeuring staan, tests moeten bij het inputschema passen. Een kapot bestand wordt getoond, niet stil overgeslagen.
- Een nieuwe skill of versie staat uit tot je hem activeert. De Command Center gebruikt alleen de actieve versie en alleen de tools van die versie.
- Een lokale versie in de repository zetten gaat via `github.prepare_change` en dus via de Code Lab en het Approval Center.

## Code Lab: wijzigingen en pull requests

- `github.prepare_change` leest de huidige bestanden van GitHub, maakt de diff, vraagt Graphify om impact en tests, en bewaart een `ChangeSet` met per bestand de blob-SHA waarop de diff gebaseerd is. Er wordt niets geschreven.
- Statussen: concept → wacht op goedkeuring → pull request geopend, of afgewezen / mislukt (met reden). `POST /api/code/changes/:id/request` vraagt goedkeuring aan voor `github.create_pull_request`; het Approval Center toont de volledige diff, de branch en de basis.
- Na goedkeuring controleert de GitHub-client eerst of elk bestand op GitHub nog dezelfde SHA heeft. Zo niet, dan stopt hij vóór er iets geschreven is (`StaleChangeError`). Daarna: nieuwe branch (nooit een bestaande, nooit `main`/`master`), één commit per bestand (ook verwijderen), dan de pull request. Mergen doet de app nooit.

## Graphify: alleen code

- `GraphifyClient` (`packages/providers/src/graphify/`) heeft `overview()` voor de index en `lookup(soort, zoekterm)` voor bestanden, symbolen, callers/callees, dependencies en tests, plus `query` en `impact`. `parse.ts` leest de echte antwoordvormen; een naam die meerdere keren voorkomt wordt een leesbare fout met de kandidaten.
- `GraphifyService` (`apps/api/src/services/graphify.ts`) bewaart de laatste echte index met de synchronisatietijd en bepaalt of die verouderd is (GitHub-commit, lokale HEAD, leeftijd). Faalt Graphify, dan blijft de laatst bekende echte index zichtbaar met de fout erbij; er wordt nooit een graaf verzonnen. Routes: `GET /api/graphify/overview`, `POST /api/graphify/refresh`.
- Zoekopdrachten lopen via de tool `graphify.lookup` (auto, laag risico) en komen dus in het logboek. Persoonlijke data gaat nooit naar Graphify.
- In Demo Mode is er een kleine verzonnen voorbeeldgraaf, overal gemarkeerd als DEMO DATA.

## Video: bestanden, bewerkplannen en renderjobs

- **Bestanden** (`VideoAsset`): uploads worden gestreamd naar `data/<modus>-video/` (op SHA-256, dubbele uploads één keer), tot `VIDEO_MAX_MB`. Afspelen gaat met Range-requests; het bestand wordt alleen inline geserveerd als het video of een afbeelding is, altijd met een sandbox-CSP.
- **Bewerkplan** (`VideoProject`): trim of clips, beeldformaat (origineel, 9:16, 1:1, 16:9), ondertitels (SRT of eigen regels, apart spoor of ingebrand), moment voor de thumbnail, en hooks en caption van het taalmodel.
- **Renderjobs** (`VideoJob`) worden in de eigen database bewaard met de statussen concept → wacht op goedkeuring → in de wachtrij → bezig → klaar of mislukt. "Goedkeuring aanvragen" maakt een verzoek voor `video.render`; pas na goedkeuring roept `VideoService.start` de provider aan. Resultaten worden als nieuwe bestanden bewaard.
- **Adapters** (`VideoProvider`, gekozen met `VIDEO_PROVIDER`): `ffmpeg` (lokaal, argumenten als array, nooit via een shell), `http` (algemeen contract, zie setup.md) en `mock` (alleen Demo Mode). Elke adapter zegt in `describeTransfer` wat er naar buiten gaat; dat staat in het Approval Center.
- Na een herstart worden lokale renders die bezig waren als mislukt gemarkeerd; bij een online provider loopt het opvragen van de status gewoon door.

## Modi en runtime

`apps/api/src/runtime.ts` houdt de app vast voor de huidige modus.

- **Elke modus heeft een eigen composition root** (`createApp`), met een eigen databasebestand (`live.sqlite` of `demo.sqlite`) en eigen providers.
- **Wisselen** (`POST /api/mode`) sluit de ene database en opent de andere. De keuze wordt bewaard in `mode.json`.
- **Providers:** `createProviders(env, mode)` geeft in Demo Mode alleen mocks. In Live Mode krijg je een echte adapter als die is ingesteld, en anders een `Unconfigured*`-provider die een `ProviderNotConfiguredError` (HTTP 503) gooit. Er is in Live Mode geen terugval op mock.

## Verbindingsstatus

Elke provider heeft een `check()`, en `StatusService` (`GET /api/status`, een minuut gecachet, `?refresh=1` dwingt een nieuwe controle af) maakt daar per provider één status van: `verbonden`, `niet geconfigureerd`, `fout` of `demo`, met detail, tijdstip en het laatste succesvolle tijdstip.

| Provider | Echte controle |
|---|---|
| Anthropic | `models.retrieve(model)`, kost geen tokens |
| Graphify | `graph_stats`: repository, geïndexeerde commit, aantal nodes |
| GitHub | `GET /repos/{owner}/{name}`, alleen lezen |

Graphify wordt **verouderd** gemarkeerd als de geïndexeerde commit niet gelijk is aan de lokale `git HEAD`.

## Opslag en migraties

`store/migrations.ts` houdt het schema bij met `PRAGMA user_version`. Een migratie wordt nooit aangepast; er komt altijd een nieuwe bij.

Elk record heeft: id, type (`kind`), title, content, tags, status, priority, createdAt, updatedAt, source, relationships (`relations`) en meta.

- **Relaties** staan sinds schema 3 in een eigen tabel `relations (source_id, target_id, type)`, met foreign keys en `ON DELETE CASCADE`. Een relatie naar een onbekend item of naar zichzelf kan dus niet bestaan. De API levert per item de uitgaande relaties (`entity.relations`) en de binnenkomende (`incoming`).
- **Velden per type** (`packages/types/src/fields.ts`, `KIND_FIELDS`): bijvoorbeeld e-mail en telefoon voor een contact, de frequentie voor een routine, de URL voor een bron. Ze staan in `meta`. De API valideert ze (`store/fields.ts`) en het dashboard maakt er de formulieren van. Onbekende sleutels in `meta` blijven bewaard.
- **Bestanden:** de metadata staat in de tabel `files`, de inhoud in een `BlobStore` (`store/BlobStore.ts`), op schijf onder de SHA-256. Endpoints: `POST /api/entities/:id/files?name=&type=` (body `application/octet-stream`, max `FILES_MAX_MB`), `GET /api/entities/:id/files`, `GET /api/files/:id` en `DELETE /api/files/:id`.
- Schrijfacties die meerdere tabellen raken lopen in één transactie (savepoints).

- **Audit-geschiedenis:** de tabel `audit_history` legt elke create, update en delete vast, met de gewijzigde velden (van en naar) en de actor. Zie `GET /api/entities/:id/history`.
- **Ontdubbelen:** een open item met hetzelfde type en dezelfde titel bestaat maar één keer. Het dashboard krijgt dan 409; agent-tools hergebruiken het bestaande item.
- **Graph:** de knowledge graph (`services/graph.ts`) voegt identieke items samen tot één node met een teller.

## Herkomst

Elk opgeslagen item en elk resultaat heeft een `DataOrigin`: `user`, `memory`, `model`, `graphify`, `github`, `external`, `automation` of `demo`. De UI toont dit overal als badge: "jouw invoer", "lokaal geheugen", "Graphify", "GitHub" of "DEMO DATA".

## Opslag

`BrainStore` gebruikt de ingebouwde `node:sqlite`:

- de tabel `entities` voor het Second Brain;
- de tabel `documents` voor approvals, logs, contentconcepten, change sets, berichten, automation-runs, voice-transcripties en instellingen.

## Nieuwe provider toevoegen

1. Implementeer de interface (`VideoProvider`, `ModelProvider`, `GraphifyClient` of `GitHubClient`) in `packages/providers/src/<soort>/`.
2. Voeg een `case` toe in `config.ts` en lees de configuratie uit env-variabelen.
3. Schrijf tests met een gemockte `fetch`, zoals in `packages/providers/test`.
