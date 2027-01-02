# Second Brain OS → AI Company OS: architectuuroverzicht

Status: **voorstel** (21 december 2026). Nog niets gebouwd. Niets wordt verwijderd: elk bestaand onderdeel krijgt een plek in de nieuwe opzet.

## 1. Het idee in één plaatje

```
                         ┌──────────────────────────────┐
   jij (typen / spraak) →│  Jarvis (CEO-agent)          │
                         │  begrijpt → deelt op →       │
                         │  prioriteert → wijst toe     │
                         └──────────────┬───────────────┘
                                        ▼
                         ┌──────────────────────────────┐
                         │  Task Queue (opdrachten)     │  plannen · pauzeren · hervatten
                         │  boom: opdracht → deeltaken  │  annuleren · rapport
                         └──────────────┬───────────────┘
              ┌───────────┬─────────────┼─────────────┬────────────┐
              ▼           ▼             ▼             ▼            ▼
          Work       Marketing      YouTube        Video       Research …   (12 agents)
          Agent      Agent          Agent          Agent       Agent
              │  elke agent = rol + toegestane skills + toegestane tools
              ▼
   ┌─────────────────────┐   ┌──────────────────────┐   ┌──────────────────┐
   │  Skill Registry     │   │  Tool Registry       │   │  Approval Center │
   │  (instructies, geen │   │  (connectors met     │   │  (alles wat      │
   │  code; alleen       │   │  status + risico)    │   │  gevoelig is)    │
   │  vertrouwde actief) │   │                      │   │                  │
   └─────────────────────┘   └──────────┬───────────┘   └──────────────────┘
                                        ▼
        Anthropic · FFmpeg · GitHub · Graphify · bestanden · agenda · YouTube · web · marktdata …
                                        ▼
                   Logboek + Kosten & gebruik + Audit (alles wat een agent deed)
```

Belangrijkste ontwerpkeuzes:

1. **Agents zijn configuratie, geen losse programma's.** Een agent is een vastgelegde combinatie van rol, skills en tools (`agents/<naam>.agent.json`, net als skills nu). Zo kan een agent nooit meer dan de tools die hij expliciet mag gebruiken, en elke wijziging aan een agent is een gewone code-review.
2. **Eén uitvoerder, één poort.** Alle agents voeren stappen uit via de bestaande `ToolRegistry`. Die kent al risico's en goedkeuringsregels. Er komt dus geen tweede route naar buiten.
3. **De Task Queue is het hart.** De status, voortgang, bronnen, resultaten, fouten en het logboek van een agent komen allemaal uit zijn opdrachten in de wachtrij. Er is geen apart, verzonnen "agent-geheugen".
4. **Geen nepdata.** Een agent zonder verbonden tool laat "niet verbonden" zien en doet niets alsof. Demo Mode blijft gescheiden en gelabeld `DEMO DATA`.
5. **"Opdracht" in plaats van "taak".** Je bestaande Werk-taken (je to-do's) blijven taken. Wat Jarvis aan agents geeft, heet *opdracht*, zodat de twee nooit door elkaar lopen.

## 2. De twaalf agents

| Agent | Rol | Skills (bestaand / nieuw) | Tools | Breingebied |
|---|---|---|---|---|
| **Jarvis (CEO)** | Begrijpt je opdracht, deelt op, kiest agents, bewaakt voortgang, schrijft het eindrapport | alle intenties van de command planner | `planning.*`, `brain.*` | midden |
| **Work Agent** | Dag- en weekplanning, projecten, deadlines, briefing, voortgangsrapport | daily-planner, project-manager | `tasks.create`, `projects.create`, `brain.today`, `brain.priorities`, agenda (lezen) | linkerzijde |
| **Marketing Agent** | Campagnes, doelgroep, positionering, rapporten | marketing-planner | `content.draft`, `assistant.write`, `files.relevant` | rechterzijde |
| **Social Media Agent** | Eén idee → versies per platform, captions, hooks, hashtags, planning (concepten) | social-media-strategist, content-writer | `content.repurpose`, `content.draft`, `content.schedule`* | rechterzijde |
| **YouTube Agent** | Kanaalanalyse, onderwerpen, Shorts, scripts, titels/beschrijvingen, contentkalender | content-writer, *nieuw: youtube-strategist* | YouTube (alleen lezen), `content.*`, research | bovenkant |
| **Video Agent** | Knippen, clips, 9:16, ondertitels, thumbnails, export (lokaal FFmpeg) | video-editor | `video.prepare`, `video.render`* | rechter voorkant |
| **Research Agent** | Bronnen zoeken en vergelijken, trends, aannames markeren, bronverwijzingen | research-assistant | *nieuw: `web.search`, `web.read`*, `files.relevant`, `memory.search` | achterkant |
| **Memory Agent** | Bestanden, kennis en geheugen ordenen; antwoorden met bronnen | idea-organizer | `memory.search`, `memory.save`*, `files.*` | achterkant |
| **Code Agent** | Code uitleggen, wijzigingen analyseren, PR voorbereiden | code-builder, code-reviewer, graphify-analyst | `code.*`, `github.*`*, `graphify.*` | linkerzijde |
| **Trading Analyst** | Analyses, strategieën, paper trading, logboek, risico, alerts | trading-analyst | *nieuw: `market.read`*, paper trading | linker voorkant |
| **Automation Agent** | Geplande, terugkerende opdrachten (alleen concepten) | — | alleen tools op de automation-whitelist | onderkant |
| **Approval Agent** | Bundelt wat op jou wacht, legt risico uit, herinnert. **Keurt nooit zelf goed.** | — | Approval Center (lezen) | onderkant |

\* = tool vraagt altijd jouw goedkeuring.

Per agent toont de app: naam, rol, skills, tools (met de status van elke tool), actieve opdracht, status (*inactief / bezig / wacht op jou / gepauzeerd / fout*), voortgang (stap x van y), gebruikte bronnen, laatste resultaat, laatste foutmelding en een logboek. Alles komt uit de Task Queue en het tool-logboek.

## 3. Task Queue (nieuw)

```
Opdracht {
  id, titel, omschrijving, bron: 'jij' | 'spraak' | 'automation' | 'jarvis'
  ouder?: opdracht-id            ← opdelen in deeltaken
  agent: agent-id                ← toewijzen
  prioriteit: kritiek | hoog | normaal | laag
  status: wachtrij | gepland | bezig | gepauzeerd | wacht_op_goedkeuring
          | klaar | mislukt | geannuleerd
  gepland_op?, deadline?
  stappen[]: { tool, invoer, status, resultaat, fout, goedkeuring-id? }
  voortgang: 0–100 (afgeleid van stappen)
  bronnen[]: { soort, titel, link }   ← memory, bestanden, Graphify, GitHub, model, web
  resultaat?: { samenvatting, links, rapport }
  fout?: tekst in gewone taal
  kosten: { tokens_in, tokens_uit, geschatte_euro, zoekopdrachten }
  logboek[]: { tijd, wie, wat }
}
```

- **Jarvis plant**, met de bestaande command planner als basis: van intentie naar skill en stappen. Nieuw is dat hij opdeelt in deeltaken per agent, en dat je dat plan eerst ziet en kunt aanpassen.
- **De uitvoerder** voert opdrachten één voor één uit, of twee tegelijk als je dat instelt. Hij voert stap voor stap uit via de `ToolRegistry`. Pauzeren en hervatten werken tussen stappen. Annuleren stopt vóór de volgende stap.
- **Goedkeuring:** een stap met risico zet de opdracht op *wacht op goedkeuring* en maakt een verzoek in het Approval Center. Er is geen andere route.
- **Rapport:** bij afronding schrijft Jarvis een kort rapport. Daarin staat wat er gedaan is, de bronnen, wat er onzeker is en de kosten.
- **Plannen:** een geplande opdracht gaat naar de bestaande automation-scheduler. Daarvoor gelden dezelfde verboden als nu (zie §8).
- De bestaande *CommandRun* (command bar + spraak) wordt een opdracht van Jarvis. Oude runs blijven leesbaar.

## 4. Company Dashboard (homepage)

```
┌──────┬────────────────────────────────────────────────────────────────────┐
│ rail │  statusbalk: klok · LIVE · systeemstatus · kosten vandaag · ✓ 2      │
│ (64) ├───────────────────────────────────────────────┬────────────────────┤
│      │                                               │ Actieve agents     │
│      │          HET BREIN (centrale navigatie)       │ In uitvoering      │
│      │   gebieden = agents · gloed = agent werkt     │ Wacht op jou       │
│      │   klik → agentkaart → "open werkruimte"       │ Gepland            │
│      │                                               │ Recente resultaten │
│      ├───────────────────────────────────────────────┤ Fouten/waarschuw.  │
│      │  Jarvis-balk: typen of push-to-talk           │ Kosten & gebruik   │
│      │                                               │ Doelen & voortgang │
└──────┴───────────────────────────────────────────────┴────────────────────┘
```

**Kleuren zijn functioneel, niet decoratief.** De basis is zwart, wit en zilver (dark glass). Accentkleuren hebben elk één betekenis:

| Kleur | Betekenis |
|---|---|
| turquoise `#2EE6D6` | verbonden / gezond / klaar |
| paars `#9B6BFF` | een AI-model denkt of schrijft |
| goud `#F5C451` | activiteit en aandacht: agent bezig, iets wacht op jou |
| roze-rood `#FF5C7A` | fout / geblokkeerd / kill switch |
| zilver `#C9D1DC` | inactief / niet verbonden / alleen lezen |
| wit | tekst en kerninformatie |

Prioriteit gebruikt dezelfde schaal: kritiek = rood, hoog = goud, normaal = wit, laag = zilver.

**Het brein:** blijft groot (70–85% van het scherm) en blijft draaien, zoomen en klikbaar. De bestaande 8 gebieden worden gekoppeld aan de 12 agents (zie tabel §2). Werkt een agent, dan pulseert zijn gebied zacht in goud of paars. Bij *reduced motion* staat er dan een statisch label. Een klik opent een agentkaart met status, actieve opdracht en de knop "open werkruimte".

**Zijbalk** (64 px, inklapbaar, op mobiel een uitschuifmenu), in vijf groepen:

- **Company:** Overzicht · Agents · Task Queue · Command Center
- **Studio's:** Marketing · Content · Video · YouTube · Social media
- **Labs:** Trading · Code
- **Kennis:** Memory · Files · Projects
- **Systeem:** Skills · Tools · Automations · Approvals · Settings

Alle huidige 15 secties blijven bestaan. Files krijgt een eigen ingang; nu zit het onder Memory, en daar blijft het ook.

## 5. Skill Registry (uitbreiding van wat er is)

Skills zijn al **instructies plus een lijst toegestane tools, geen uitvoerbare code**. Dat blijft zo. Het is de belangrijkste veiligheidsgrens.

Toevoegingen:

- Een `requirements`-blok per skill: welke **tools/connectors**, **bestanden**, **packages** (altijd leeg voor skills; packages komen alleen via een code-review) en **rechten** de skill nodig heeft.
- **Vertrouwen:**
  - *vertrouwd* = staat in de repository en is via review binnengekomen;
  - *voorstel* = in de app gemaakt, door jou of door een agent voorgesteld;
  - *onbekend* = van buiten.
- Alleen vertrouwde skills, en voorstellen die jij expliciet activeert, kunnen draaien. Onbekende code wordt nooit geïnstalleerd.
- Zoeken en filteren op agent, risico, tool en status. Een agent kan alleen een skill *voorstellen*; die komt dan in het Approval Center.

## 6. Tool Registry (nieuw scherm; bundelt providers en tools)

| Tool | Nu | Status straks | Wat nodig is |
|---|---|---|---|
| Video (FFmpeg) | ✅ werkt | verbonden | — |
| Web research | ❌ ontbreekt | niet verbonden | web-search-tool via de Anthropic API (kost per zoekopdracht, toestemming nodig) |
| YouTube | ✅ code klaar | niet verbonden → alleen lezen | `YOUTUBE_API_KEY` + kanaal-ID; voor kijkcijfers per video ook YouTube Analytics (OAuth) |
| Social media | ❌ geen koppeling | alleen concepten | officiële API's (Meta, LinkedIn, TikTok, X) vragen een developer-app en review; tot dan alleen concepten |
| GitHub | ✅ verbonden | verbonden (schrijven = goedkeuring) | — |
| Graphify | ✅ verbonden | verbonden, alleen lezen | index bijwerken (staat op een oude commit) |
| Bestanden | ✅ gekoppelde mappen | alleen lezen | iCloud-bestanden downloaden; Google Drive voor desktop |
| Voice | ✅ push-to-talk + voorlezen | verbonden (browser) | — |
| Tradingdata | ❌ ontbreekt | niet verbonden | officiële bron naar keuze, alleen lezen (zie §7) |
| Planning / agenda | ✅ code klaar | niet verbonden → alleen lezen | agendalinks in `.env` |
| Taalmodel (Anthropic) | ✅ verbonden | verbonden | gebruik en kosten bijhouden (nieuw) |

Statussen: **verbonden · niet verbonden · toestemming nodig · fout · alleen lezen**. Elke tool toont ook het risico, of hij gegevens naar buiten stuurt, en welke agents hem gebruiken.

## 7. Trading: eerst alleen lezen en paper trading

Er bestaat al: paper-account, handelslogboek, hypotheses, analyses met scenario's en aannames, evaluatie per strategie, en Trading Lab is voor automations niet bereikbaar.

Nieuw in **fase 4**, nog steeds zonder echt geld:

- **Risicobeleid** (server-side, hard afgedwongen): maximale positiegrootte (% van het account en in bedrag), dagverlieslimiet, maximaal aantal open posities, toegestane instrumenten.
- **Kill switch:** één knop, altijd zichtbaar in Trading Lab en de statusbalk. Stopt meteen alle trading-acties, ook paper. Alleen jij kunt hem weer uitzetten, met bevestiging.
- **Alerts:** prijs- en risico-alerts, alleen als er een officiële databron verbonden is. Anders staat er "geen marktdata verbonden".
- **Marktdata alleen lezen** via een officiële bron die jij kiest (broker-API met alleen-lezen-sleutel, of een databron). Elke koers toont de bron en het tijdstip.
- **Volledige logging:** elke analyse, elke order-intentie en elke limiet-blokkade, met bronnen.

**Echte trading (later, aparte beslissing, aparte module):**

- de broker-koppeling start in *alleen lezen*;
- voor orders zijn nodig: een aparte risicomodule, harde limieten, brokerrechten, kill switch, en bij **elke order** jouw expliciete bevestiging in het Approval Center (risico: kritiek);
- **agents mogen analyseren en een order voorstellen, maar nooit zelf een echte order plaatsen.** Automations kunnen nooit bij trading.

Dit sluit aan bij je eigen eerdere regels ("nooit automatisch handelen") en houdt je geld veilig als een model zich vergist.

## 8. Wat nooit automatisch mag (blijft hard in de code)

Echte trades plaatsen · geld verplaatsen · content publiceren · bestanden verwijderen · code pushen of een PR openen · accounts of sleutels wijzigen · betaalde diensten activeren.

Een agent of automation kan dit hoogstens **voorstellen**. Het voorstel komt dan in het Approval Center, met een preview en uitleg van het risico.

## 9. Bestaat al / ontbreekt

| Onderdeel | Bestaat | Ontbreekt |
|---|---|---|
| Jarvis / command planner | intentie → skill → stappen, plan vóór uitvoering, spraak | opdelen in deeltaken, toewijzen aan agents, rapport |
| Agents | — (alleen skills) | agent-definities, agentstatus, agentpagina |
| Task Queue | CommandRun (één opdracht, één skill) | wachtrij, prioriteit, plannen, pauzeren/hervatten/annuleren, boomstructuur |
| Company Dashboard | home met brein, doelen, goedkeuringen, activiteit, verbindingen | actieve agents, opdrachten, gepland, fouten, kosten, groepering |
| Kosten & gebruik | — | tokens per aanroep, geschatte kosten, dag-/maandbudget met waarschuwing |
| Skill Registry | versies, actief/voorstel/uit, tests, risico, goedkeuringsregels | vereisten, vertrouwensniveau, zoeken, voorstel via Approval Center |
| Tool Registry | ToolRegistry (risico + beleid), providerstatus | één scherm, statussen "toestemming nodig" en "alleen lezen", koppeling tool ↔ agent |
| YouTube | kanaalcijfers (alleen lezen), analyse, Shorts, ondertitels | onderwerpen/trends (heeft research nodig), contentkalender-weergave, thumbnailvoorbereiding |
| Social media | herschrijven per platform, concepten, inplannen met goedkeuring | prestaties (heeft connectors nodig) |
| Video | upload, trim, clips, 9:16, ondertitels, lagen, thumbnails, export, FFmpeg | adapter-interface voor toekomstige AI-video |
| Werk | dag-/weekplanning, projecten, deadlines, prioriteiten, briefing, agenda | voortgangsrapport per project |
| Research | skill research-assistant | web-search-tool, bronnen vergelijken, aannames apart tonen |
| Memory / files | bibliotheek, vragen met bronnen, gekoppelde mappen | — |
| Trading | paper, logboek, analyses, evaluatie | risicobeleid, kill switch, alerts, marktdata-connector |
| Automations | 7 automations, alleen concepten, verboden lijst | nieuwe automations per agent (YouTube-analyse, research, projectupdates) |
| Approvals | volledig (bewerken, afwijzen, opnieuw, risico) | bundelen per agent/opdracht |
| Voice | push-to-talk, transcript vóór uitvoering, bevestigen/bewerken/opnieuw/annuleren, voorlezen, nooit altijd luisteren, geen audio opgeslagen | — (komt al overeen met je wensen) |

## 10. Bouwvolgorde

Elke fase is apart te gebruiken, te testen en goed te keuren. Na elke fase laat ik eerst een preview zien. Committen en pushen gebeurt alleen op jouw "ja".

| Fase | Wat | Waarom eerst |
|---|---|---|
| **1. Fundament** | agent-definities (12), Task Queue + uitvoerder, kosten & gebruik, Company Dashboard, brein → agents, nieuwe kleuren, gegroepeerde zijbalk, pagina's Agents en Task Queue | alles hierna bouwt hierop |
| **2. Registries** | Tool Registry-scherm, Skill Registry met vereisten en vertrouwen | maakt zichtbaar wat elke agent kan en mag |
| **3. Research + YouTube** | web-search-tool (met toestemming en kostenlimiet), Research Agent, onderwerpen/trends, contentkalender, thumbnails voorbereiden | grootste inhoudelijke winst voor je kanaal |
| **4. Trading-risico** | risicobeleid, kill switch, alerts, marktdata-connector (alleen lezen) — paper | veilig fundament vóór er ooit echt geld bij komt |
| **5. Automations per agent** | YouTube-analyse, geplande research, projectupdates, marketingrapport (allemaal concepten) | als agents en queue stabiel zijn |
| **6. (Later, aparte keuze)** | echte broker-koppeling met risicomodule | alleen na expliciet besluit |

### Bestanden per fase (fase 1 in detail)

- **Nieuw:**
  - `agents/*.agent.json` + `agents/agent.schema.json`
  - `packages/types/src/agents.ts`, `jobs.ts`, `usage.ts`
  - `packages/agent-core/src/agents/registry.ts`
  - `apps/api/src/services/jobs.ts` (queue + uitvoerder), `usage.ts`
  - `apps/dashboard/src/company/*` (Overview, Agents, TaskQueue, AgentCard)
  - tests (zie §12)
- **Aangepast:**
  - `packages/providers/src/model/*` (tokens teruggeven)
  - `apps/api/src/app.ts`, `http/routes.ts`, `services/commands.ts` (Jarvis → opdrachten), `services/automations.ts` (opdrachten plannen)
  - `apps/dashboard/src/App.tsx` (groepen + nieuwe secties)
  - `home/brainModel.ts` en `BrainCanvas.tsx` (agents, actieve gloed, kleuren)
  - `sections/CommandCenter.tsx` (Company Dashboard)
  - `packages/ui/src/theme.css` (functionele kleuren)
  - `layout.css`, `docs/`
- **Niet aangeraakt:** de studios, Trading Lab, Video Studio en Memory werken zoals nu. Ze worden alleen bereikbaar als werkruimte van een agent.

## 11. Connectoren

| Connector | Nodig voor | Wie regelt het | Kosten/risico |
|---|---|---|---|
| Anthropic (heb je al) | alle agents | — | tokens; komt in Kosten & gebruik |
| Web search (Anthropic API-tool) | Research, YouTube-trends | ik bouw, jij zet aan | betaald per zoekopdracht; dagelijks maximum |
| YouTube Data API | kanaalcijfers, onderwerpen | jij: sleutel in `.env` | gratis quotum; alleen lezen |
| YouTube Analytics (OAuth) | prestaties per video | later, jij logt in | alleen lezen |
| Google/iCloud-agenda | planning | jij: links in `.env` | alleen lezen |
| Google Drive voor desktop | bestanden | jij: installeren | alleen lezen |
| Social-media-API's | prestaties, ooit publiceren | later; vereist developer-apps | publiceren altijd met goedkeuring |
| Marktdata (officieel) | trading-analyse, alerts | jij kiest de bron | alleen lezen |
| Broker (echte orders) | fase 6 | aparte beslissing | **hoog risico**: elke order apart bevestigen |

## 12. Acties met risico

| Risico | Actie | Bescherming |
|---|---|---|
| Kritiek | echte order, geld verplaatsen | niet gebouwd; later alleen per order bevestigd, met limieten en kill switch |
| Hoog | publiceren, PR openen, pushen, bestanden verwijderen, accounts wijzigen | Approval Center met preview; nooit vanuit automations |
| Middel | data naar een model of zoekdienst sturen, skill activeren, video renderen | toont vooraf wat er verstuurd wordt; kostenlimiet; skills alleen als vertrouwd of door jou geactiveerd |
| Laag | lezen, samenvatten, concepten maken, paper trades | gelogd, met bronvermelding |

## 13. Tests

- **Agents:** elke agent-definitie is geldig, gebruikt alleen bestaande skills en tools, en kan geen tool gebruiken buiten zijn lijst.
- **Task Queue:** aanmaken, opdelen, prioriteren, toewijzen, plannen, pauzeren/hervatten tussen stappen, annuleren vóór de volgende stap, goedkeuring blokkeert tot jouw besluit, rapport bij afronding, herstel na een herstart van de app.
- **Veiligheid:** automations kunnen geen verboden actie in de wachtrij zetten; een agent kan geen goedkeuring geven; de kill switch blokkeert alle trading-routes; limieten worden server-side afgedwongen.
- **Kosten:** tokens worden per aanroep opgeslagen; het budget blokkeert boven het maximum met een duidelijke melding; er is geen kostenschatting zonder echte tokens.
- **Geen nepdata:** Live Mode zonder connector toont "niet verbonden", nooit voorbeeldcijfers.
- **UI:** het brein toont actieve agents, een klik navigeert naar de juiste module, de zijbalkgroepen werken (ook mobiel en met toetsenbord), en de kleuren hebben voldoende contrast.
- Alle bestaande **489 tests** blijven slagen.
