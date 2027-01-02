# Implementatieplan en status

## Uitgangssituatie

Graphify-index op commit `5697b9c`, gelijk aan `main`:

- 9 bestanden, plat in de hoofdmap, React/Vite in JavaScript;
- `getRepositoryHealth()` gaf een vaste `score: 92` terug terwijl de footer "NO MOCKED METRICS" zei;
- er was geen `.gitignore` en geen `.env.example`.

Deze bestanden zijn vervangen door de monorepo hieronder. De nepmetrics zijn weg.

## Fasen

| # | Fase | Status |
|---|---|---|
| 1 | Monorepo, types, `.gitignore`, `.env.example` | klaar |
| 2 | Dashboard-shell en UI-pakket (11 secties, responsive, toegankelijk) | klaar |
| 3 | Second Brain-opslag (SQLite), inzichten, export en verwijderen | klaar |
| 4 | Agent core: 14 tools, schema's, logging, redactie, approval policies | klaar |
| 5 | Skills: 11 versioned skills, voorstel-flow zonder auto-installatie | klaar |
| 6 | Approval Center | klaar |
| 7 | Content Studio: versies, redenen, hergebruik | klaar |
| 8 | Videolaag: interface, mock-adapter, render- en downloadstatus | klaar (alleen mock-adapter) |
| 9 | Push-to-talk-stem: wisselbare provider, geen always-on | klaar |
| 10 | Graphify- en GitHub-adapters | klaar; getest met nagebootste servers, nog niet live |
| 11 | Automations: zeven workflows, alleen concepten | klaar |
| 12 | Docs en setup-handleiding | klaar |

## Tweede ronde (audit van 17 december 2026)

| Fase | Inhoud | Status |
|---|---|---|
| 1 | Demo/Live Mode met gescheiden databases, echte verbindingsstatus, herkomstbadges, schema-migraties met audit-geschiedenis, ontdubbelen, de knowledge graph gerepareerd, PWA, de API afgeschermd tegen cross-site-aanvallen en DNS rebinding | klaar |
| 2 | Relaties als eigen tabel met foreign keys en migratie, gevalideerde velden per recordtype, bronbestanden (upload, download, verwijderen, ontdubbeld op inhoud), Second Brain-detail met bewerken, relaties in twee richtingen en bestanden | klaar |
| 3 | Commandobalk als hoofdingang: deterministische planner voor de zeven voorbeeldcommando's, eerst een plan (bedoeling, skill, tools, verwacht resultaat, goedkeuring, wat naar buiten gaat), dan uitvoeren met voortgang en bewaard resultaat. Nieuwe tools: brain.today, brain.related_ideas, planning.feature_plan, github.recent_changes | klaar |
| 4 | Content Studio: kanaal, doelgroep, doel, toon en bronnen per concept; brief per versie; versies op feedback, nieuwe brief of eigen tekst; vergelijken; gestructureerde weergave (slides, hooks, thread, nieuwsbrief, kalender met concept per rij); goedkeuren via het Approval Center (`content.approve`); "gepubliceerd" alleen als markering door jou | klaar |
| 5 | Video Studio: uploads op schijf (streaming, Range), bewerkplannen (trim, clips, 9:16/1:1/16:9, ondertitels, thumbnail), hooks en caption per project, renderjobs met zes statussen die een herstart overleven, adapters `ffmpeg` (lokaal) en `http` (algemeen contract voor online en AI-providers), alles via het Approval Center | klaar; FFmpeg-render alleen getest als FFmpeg geïnstalleerd is |
| 6 | Graphify: index-status (repo, commit, geïndexeerd op, laatste sync, nodes, verouderd t.o.v. GitHub en lokale HEAD), Vernieuwen, zoeken op bestanden/symbolen/callers/callees/dependencies/tests/impact via `graphify.lookup`, parsers getest op echte antwoorden, laatst bekende index bij storingen | klaar |
| 7 | Code Lab: huidige inhoud laden, diff + Graphify-impact, statussen per wijziging, PR alleen na goedkeuring, controle op verschoven bestanden vóór elke schrijfactie, nooit een bestaande branch of main, verwijderen via PR, wijzigingen wissen | klaar |
| 8 | Skills als bestanden met semver: 11 meegeleverde skills in `skills/`, eigen skills en versies in de datamap, controle bij laden, activeren/vergelijken/terugzetten, import en export, naar de repository via de Code Lab | klaar |
| 9 | Push-to-talk: lezen meteen, schrijven pas na bevestiging; zichtbare "Microfoon aan", automatisch stoppen (loslaten, Esc, tabblad weg, 60 s); taalkeuze | klaar |
| 10 | Planner die alleen concepten maakt: harde tool-grens voor achtergrondtaken, inhalen van gemiste runs, geen dubbele runs, planner aan/uit in de app, concepten behouden of weggooien | klaar |
| 11 | Approval Center: per verzoek actie, doel, wat er verstuurd wordt, bestanden, risico en reden; goedkeuren, afwijzen, bewerken (alleen toegestane velden) en opnieuw proberen (opnieuw goedkeuren nodig) | klaar |
| 12 | Laptop-app (PWA) in dev, build en preview: service-workerbouwer getest (nooit `/api/`, offline shell, oude versies opruimen, wachten op "Nu bijwerken"), Settings → Laptop-app met installeren, bijwerken en offline-kopie verwijderen | klaar |
| 13 | Kwaliteit: koppenstructuur (één h1 per scherm, geen sprongen), contrast AA voor alle tekstkleuren, sneltoetsen met overzicht (`?`), mobiel zonder horizontaal scrollen in alle 11 secties, Unicode-bewust ontdubbelen in opslag en graaf, Graphify-storingen (onbereikbaar, time-out, token, adres, onleesbaar, verlopen sessie, lege index), test op geheimen, `.gitignore` en `.env.example` | klaar |

## Bewuste keuzes

- **Geen externe fonts of CDN's:** er gaan geen netwerkverzoeken naar derden bij het laden.
- **`node:sqlite`** in plaats van een ORM: geen native build-stap en één lokaal bestand.
- **Command-router zonder model:** de router is deterministisch en voorspelbaar. Herkent hij een opdracht niet, dan gaat die naar de inbox; hij gokt niet.
- **Approval wordt afgedwongen in de registry, niet in de UI.** Een vervalste of gewijzigde goedkeuring wordt geblokkeerd.

## Volgende stappen

- De video-adapters (`ffmpeg` en `http`) testen met een echte FFmpeg-installatie en een echte provider.
- De Graphify MCP-client verifiëren tegen de echte endpoint.
- Spraakherkenning op de eigen laptop in plaats van de spraakdienst van de browser.
- Eigen tijden per automation.
- Een model-gebaseerde router als optionele laag bovenop de huidige, met dezelfde skill- en approval-controles.
- Versleuteling van de database bij opslag (bijvoorbeeld SQLCipher), als de schijf zelf niet versleuteld is.
