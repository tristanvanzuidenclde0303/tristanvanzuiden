# Rapport: Second Brain OS

Stand op 17 december 2026, branch `feat/second-brain-os`. Niets is gecommit of gepusht en er is niets naar GitHub geschreven.

## In het kort

De oude repository had 9 losse JavaScript-bestanden en een dashboard met een vaste, verzonnen "health score" van 92. Die bestanden zijn vervangen door een TypeScript-monorepo:

| Onderdeel | Wat het is |
|---|---|
| `apps/api` | Lokale API (Node, SQLite) met alle opslag, tools, goedkeuringen en automations |
| `apps/dashboard` | Het dashboard (React + Vite), ook te installeren als laptop-app |
| `packages/types` | Gedeelde types en invoercontroles |
| `packages/agent-core` | Tool-register met logging, afscherming van geheimen en goedkeuringsregels |
| `packages/providers` | Koppelingen met model, Graphify, GitHub en video, met nagebootste versies voor Demo Mode |
| `packages/skills` | Laden en controleren van skills |
| `packages/ui` | De bouwstenen en het thema van het dashboard |
| `skills/` | 11 skills als bestanden met versienummers |
| `docs/` | Setup, gebruik, architectuur, privacy, plan en dit rapport |

Ongeveer 18.000 regels TypeScript. Er zijn 43 testbestanden met 273 tests: 272 slagen en 1 wordt overgeslagen (echte FFmpeg-render; FFmpeg is niet geïnstalleerd). De typecontrole en de build slagen.

## Wat er per fase is gebouwd

### Eerste ronde: de basis

1. Monorepo, types, `.gitignore` en `.env.example`.
2. De dashboard-shell met 11 secties: Command Center, Second Brain, Content Studio, Video Studio, Code Lab, Projects, Skills, Automations, Memory, Settings en Approval Center.
3. Second Brain-opslag in SQLite, met export en verwijderen.
4. Agent core: tools met schema's, logging, het weglaten van geheimen en goedkeuringsregels.
5. Skills met versies; een nieuwe skill wordt alleen voorgesteld, nooit vanzelf geïnstalleerd.
6. Approval Center.
7. Content Studio met versies.
8. Videolaag.
9. Push-to-talk, zonder always-on.
10. Graphify- en GitHub-koppelingen.
11. Automations die alleen concepten maken.
12. Documentatie en een setup-handleiding.

### Tweede ronde: de 13 fases

| Fase | Wat er nu werkt |
|---|---|
| 1 | Demo Mode en Live Mode, elk met een eigen database. Live gebruikt nooit nepdata. Echte verbindingsstatus per koppeling. Badges die laten zien of iets uit Graphify, je eigen geheugen of een model komt. De API is afgeschermd tegen aanvallen van andere websites. |
| 2 | Relaties tussen items in twee richtingen. Gecontroleerde velden per soort item. Bronbestanden uploaden, downloaden en verwijderen. |
| 3 | De commandobalk is de hoofdingang. Een opdracht krijgt eerst een plan (wat, welke skill, welke tools, wat er naar buiten gaat) en wordt pas daarna uitgevoerd. |
| 4 | Content Studio met kanaal, doelgroep, doel, toon en bronnen. Versies vergelijken. Goedkeuren via het Approval Center. "Gepubliceerd" zet je zelf. |
| 5 | Video Studio met uploads, bewerkplannen (inkorten, clips, beeldformaten, ondertitels, thumbnail) en renderjobs die een herstart overleven. Renderen kan lokaal met FFmpeg of via een online provider, altijd na goedkeuring. |
| 6 | Graphify: de status van de index, Vernieuwen, en zoeken naar bestanden, functies, aanroepers, afhankelijkheden, tests en impact. Bij een storing blijft de laatst bekende index zichtbaar. |
| 7 | Code Lab: de huidige code laden, de diff en de impact zien, en een pull request openen, alleen na goedkeuring. Nooit direct naar `main`. |
| 8 | Skills als bestanden met versienummers: activeren, vergelijken, terugzetten, importeren en exporteren. |
| 9 | Push-to-talk: vragen worden meteen beantwoord, iets wijzigen pas na je bevestiging. Een zichtbare melding "Microfoon aan". De microfoon stopt bij loslaten, Esc, een ander tabblad of na 60 seconden. Taalkeuze. |
| 10 | Een planner voor automations die alleen concepten maakt, met een harde grens in de code. Gemiste runs worden ingehaald, maar nooit dubbel uitgevoerd. Je kiest per concept of je het behoudt of weggooit. |
| 11 | Approval Center: per verzoek de actie, het doel, wat er verstuurd wordt, welke bestanden het raakt en het risico. Goedkeuren, afwijzen, bewerken of opnieuw proberen; opnieuw proberen vraagt weer om goedkeuring. |
| 12 | Laptop-app (PWA): installeren, bijwerken en de offline-kopie verwijderen. Je gegevens worden nooit offline bewaard. |
| 13 | Kwaliteit: <ul><li>koppenstructuur en kleurcontrast volgens de toegankelijkheidsnorm;</li><li>sneltoetsen (`?` voor het overzicht);</li><li>mobiel zonder zijwaarts scrollen;</li><li>ontdubbelen dat ook met accenten werkt;</li><li>duidelijke Graphify-foutmeldingen;</li><li>een automatische test op geheimen.</li></ul> |

## Privacy en veiligheid

- **Geen geheimen in git.** `.env`, databases, de datamap en sleutelbestanden staan in `.gitignore`. Een test controleert dit bij elke testrun, en controleert ook dat er geen echte sleutels in de code staan.
- **Geen sleutels in logs.** Tokens en API-sleutels worden weggelaten uit logs en foutmeldingen.
- **Goedkeuring vóór alles wat naar buiten gaat.** Dit geldt voor publiceren, codewijzigingen, uploads, berichten en renders. De controle zit in de API, niet alleen in het scherm.
- **Automations maken alleen concepten.** Andere tools worden in de code geweigerd.
- **Graphify alleen voor code.** Persoonlijke gegevens staan in je eigen Second Brain-database.
- **Je beheert je eigen data.** Je kunt alles exporteren, en bronnen, herinneringen of alles tegelijk verwijderen.
- **Microfoon alleen terwijl je de knop vasthoudt.** Er is geen always-on-modus.
- **Demo-data is altijd gemarkeerd.** Ze krijgt het label DEMO DATA en staat in een aparte database.

## Laatste reparatie: "het dashboard opent niet"

**Oorzaak:** na het herstarten van de API opende het browservenster `localhost:8787`. Dat is het adres van de API, niet van het dashboard. Daar stond alleen een kale foutmelding: `404 Niet gevonden`.

**Oplossing:** wie de API in een browser opent, krijgt nu een korte pagina met een link naar het dashboard. Die pagina bevat geen gegevens. Een test controleert dit.

Het dashboard staat op **http://localhost:5173**.

## Wat je zelf nog moet doen

1. **Vul `.env` in** voor wat je wilt gebruiken (zie `docs/setup.md`):
   - Model: `MODEL_PROVIDER`, `ANTHROPIC_API_KEY`
   - Graphify: `GRAPHIFY_MCP_URL`, `GRAPHIFY_MCP_TOKEN`, `GRAPHIFY_REPOSITORY`
   - GitHub: `GITHUB_TOKEN`, `GITHUB_REPOSITORY`
   - Video: `VIDEO_PROVIDER` (`ffmpeg` na het installeren van FFmpeg, of `http` met `VIDEO_API_URL` en `VIDEO_API_KEY`)
2. **Herstart de API** na het aanpassen van `.env`.
3. **Probeer de echte microfoon** en het installeren als app in Chrome. Die twee kon ik niet zelf testen.
4. **Beslis zelf over committen en pushen.** Alles staat klaar op `feat/second-brain-os`.

## Beperkingen

- De koppelingen met Graphify, GitHub en de videoprovider zijn getest met nagebootste servers, nog niet met de echte diensten.
- Echte spraakherkenning gebruikt de spraakdienst van je browser (bij Chrome is dat een dienst van Google), niet je eigen laptop.
- Automations draaien op vaste tijden; eigen tijden instellen kan nog niet.
- De API start niet vanzelf als je laptop opstart.
- De database is niet apart versleuteld; zet schijfversleuteling (FileVault) aan.
