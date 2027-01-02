# Setup-handleiding

## 1. Vereisten

- Node.js 22.13 of nieuwer (getest met 26.15 LTS): `node -v`
- macOS, Linux of Windows

## 2. Installeren

```bash
git clone https://github.com/tristanvanzuidenclde0303/tristanvanzuiden.git
cd tristanvanzuiden
npm install
cp .env.example .env
```

`npm install` meldt mogelijk dat de install-scripts van `esbuild` en `fsevents` niet zijn uitgevoerd. Alles werkt zonder die scripts.

## 3. Starten: Live Mode en Demo Mode

```bash
npm run dev
```

- Dashboard: http://127.0.0.1:5173
- API: http://127.0.0.1:8787/api/health

| | Live Mode (standaard) | Demo Mode |
|---|---|---|
| Data | alleen je eigen items, in `data/live.sqlite` | voorbeelddata, in `data/demo.sqlite` |
| Providers | echt als ze zijn ingesteld, anders "niet geconfigureerd" | lokale mocks, gelabeld `DEMO DATA` |
| Stem | alleen browser-spraak, na toestemming | demo-stem zonder microfoon |

Wisselen doe je onder Settings → "Demo Mode of Live Mode". Je keuze wordt bewaard in `data/mode.json`. Wil je een startmodus vastleggen, zet dan `APP_MODE` in `.env`; een keuze uit het dashboard gaat daar wel voor.

Omdat elke modus een eigen databasebestand heeft, kan demodata nooit in Live Mode terechtkomen.

Had je al een `data/brain.sqlite` van een eerdere versie? Die wordt niet automatisch gebruikt, omdat er demodata in kan zitten. Hernoem het bestand naar `data/live.sqlite` als het je eigen gegevens zijn. Bij het openen wordt het automatisch naar het nieuwe schema gemigreerd.

Opnieuw beginnen: Memory → "Alles wissen", of verwijder het databasebestand van die modus.

## 4. Echte providers koppelen (optioneel, één voor één)

Zet de variabelen in `.env` en herstart met `npm run dev`. Onder Settings → Verbindingen zie je wat live is.

### Taalmodel (Claude)

```
MODEL_PROVIDER=anthropic
```

Settings → Verbindingen toont daarna "verbonden" zodra de inlog werkt. De controle vraagt alleen de modelgegevens op en kost geen tokens.

- **Inloggen:** de SDK gebruikt `ant auth login` (een browser-login, zonder sleutel) of `ANTHROPIC_API_KEY` uit `.env`.
- **Model:** standaard `claude-opus-5-5`. Overschrijf het met `ANTHROPIC_MODEL`.
- **Weigeringen:** server-side fallback is aangezet (`fallbacks: "default"`). Als het model een verzoek weigert, wordt het automatisch opnieuw geprobeerd op een fallbackmodel.

### Graphify

```
GRAPHIFY_MCP_URL=<de MCP-URL van je Graphify-workspace>
GRAPHIFY_MCP_TOKEN=<token>
GRAPHIFY_REPOSITORY=tristanvanzuidenclde0303/tristanvanzuiden
```

De client praat MCP over HTTP en gebruikt alleen leestools: `graph_stats` (index-status), `graphify_rank_files`, `graphify_find`, `graphify_node`, `graphify_callers`, `graphify_file_neighbors`, `graphify_tests_for`, `graphify_impact` en `query_graph`. De parsers zijn getest met echte antwoorden van Graphify. De HTTP-verbinding zelf is getest met een nagebootste server: controleer na het invullen in de Code Lab of de index verschijnt.

In de Code Lab zie je de repository, de geïndexeerde commit, wanneer die geïndexeerd is, wanneer de app voor het laatst heeft gesynchroniseerd en het aantal nodes. De index heet **verouderd** als GitHub (met `GITHUB_TOKEN`) of je lokale checkout op een andere commit staat, of als de index ouder is dan 7 dagen. **Vernieuwen** haalt de nieuwste index op; opnieuw indexeren doet Graphify zelf na een push.

### GitHub

```
GITHUB_TOKEN=<fine-grained token: Contents en Pull requests read/write, alleen voor deze repo>
GITHUB_REPOSITORY=tristanvanzuidenclde0303/tristanvanzuiden
```

Pull requests worden pas geopend na goedkeuring in het Approval Center, en nooit naar `main` of `master`.

### Video

Uploaden, bewerkplannen (trimmen, clips, beeldformaat, ondertitels, thumbnail) en hooks werken altijd. Om echt te renderen kies je een provider:

**Lokaal met FFmpeg (aanbevolen, er gaat niets naar buiten)**

```bash
brew install ffmpeg
```

Zet daarna in `.env`:

```
VIDEO_PROVIDER=ffmpeg
```

Staan `ffmpeg` en `ffprobe` niet op je PATH, zet dan ook `FFMPEG_PATH` en `FFPROBE_PATH`. Ondertitels in het beeld branden kan alleen als je FFmpeg met libass is gebouwd (Homebrew doet dat); Video Studio toont dit bij de provider. Een apart ondertitelspoor en een `.srt`-bestand werken altijd.

**Een online of AI-videoprovider (`VIDEO_PROVIDER=http`)**

De algemene HTTP-adapter praat met elke dienst die dit contract volgt (of met een kleine brug ervoor):

| Aanroep | Doel |
|---|---|
| `GET {VIDEO_API_URL}/health` | Verbinding controleren |
| `PUT {VIDEO_STORAGE_URL}/{sha256}/{naam}` | Je video uploaden (antwoord mag `{ url }` bevatten) |
| `POST {VIDEO_API_URL}/jobs` met `{ kind, spec, input }` | Job starten, antwoord `{ id }` |
| `GET {VIDEO_API_URL}/jobs/{id}` | Status: `{ status, progress, error?, outputs?: [{ url, name, mime, role }] }` |
| `DELETE {VIDEO_API_URL}/jobs/{id}` | Annuleren |

`VIDEO_API_KEY` gaat als `Authorization: Bearer` mee. Resultaten worden alleen gedownload van de API- of opslaghost. Je video verlaat dan je computer; het Approval Center laat bij elke render zien wat er waarheen gaat.

Een eigen adapter voor één specifieke dienst: implementeer `VideoProvider` in `packages/providers/src/video/` en voeg hem toe in `config.ts`.

### Stem

Settings → Spraak → kies "Browser-spraak" en geef toestemming. Dit werkt in Chrome, Edge en Safari. Lees eerst wat er met de audio gebeurt in [privacy.md](privacy.md).

### Automations

Zet in Automations de planner aan ("Planner aanzetten") en kies per taak "Inplannen". De planner start daarna ook weer na een herstart. Wil je hem altijd aan, ongeacht de knop, zet dan:

```
AUTOMATIONS_ENABLED=true
```

### API-token (aanrader als je de API ooit buiten localhost draait)

```
API_TOKEN=<lange willekeurige string>
```

Vul hetzelfde token in onder Settings → API-token.

## 5. Installeren als laptop-app (PWA)

| Modus | Commando | Wat je krijgt |
| --- | --- | --- |
| Ontwikkelen | `npm run dev` | Manifest en iconen worden geserveerd, maar er is bewust geen service worker: niets wordt gecachet, je ziet altijd de nieuwste code. Een oude service worker van een eerdere preview wordt automatisch verwijderd. |
| Bouwen | `npm run build` | `dist/` met `sw.js`, gegenereerd met de exacte lijst gebouwde bestanden en een versie die bij elke build verandert. |
| Preview | `npm run preview` | Bouwt, start de API en serveert `dist/` op http://127.0.0.1:4173. Installeerbaar en offline te openen. |

Installeren doe je vanuit de preview (of een eigen productie-build).

```bash
npm run preview
```

Open daarna http://127.0.0.1:4173 en installeer:

- **Chrome / Edge:** het installatie-icoon rechts in de adresbalk, of het menu → "App installeren".
- **Safari (macOS):** Archief → "Zet in Dock".

Daarna start Second Brain OS in een eigen venster, met een eigen icoon.

- **Offline:** de app-shell laadt ook zonder netwerk. Je gegevens komen altijd live van de API en worden nooit in de browsercache bewaard. Zonder API zie je een duidelijke melding.
- **Updates:** na een nieuwe `npm run build` verschijnt bovenin "Er is een nieuwe versie". "Nu bijwerken" laadt de nieuwe versie. Er wordt nooit stilletjes iets vervangen terwijl je werkt.
- **Settings → Laptop-app** laat zien of de app geïnstalleerd draait, welke offline-versie actief is, en heeft knoppen voor "Installeren als app" (Chrome/Edge), "Nu bijwerken" en "Offline-kopie verwijderen".
- **De API moet draaien.** De geïnstalleerde app praat met de lokale API. Start die met `npm run start -w @sbos/api`, of gebruik `npm run preview`, dat beide start.
- **Andere poort of host?** Zet de origin in `DASHBOARD_ORIGINS` en de hostnaam in `API_ALLOWED_HOSTS`. Anders weigert de API de verzoeken.

### Automatisch starten bij inloggen (macOS)

Wil je geen Terminal open laten? Laat de API en het dashboard starten zodra je inlogt:

```bash
scripts/autostart.sh install
```

Dit bouwt het dashboard en zet twee achtergronddiensten (LaunchAgents) aan: de API op http://127.0.0.1:8787 en het dashboard op http://127.0.0.1:4173. Ze luisteren alleen op je eigen computer en herstarten vanzelf als ze vastlopen. Logs staan in `~/Library/Logs/SecondBrainOS/`.

| Commando | Wat het doet |
| --- | --- |
| `scripts/autostart.sh status` | laat zien of beide diensten draaien |
| `scripts/autostart.sh restart` | bouwt opnieuw en herstart (na codewijzigingen of een aangepaste `.env`) |
| `scripts/autostart.sh uninstall` | zet het uit en verwijdert de autostart |

Gebruik je daarnaast `npm run dev` of `npm run preview`, zet de autostart dan eerst uit: die gebruiken dezelfde poorten.

## 6. Controleren

```bash
npm run typecheck
npm test
npm run build
```

## 7. Problemen oplossen

| Symptoom | Oplossing |
|---|---|
| "API offline" in de statusbalk | Draai `npm run dev:api` en kijk in de terminal naar foutmeldingen. |
| `Unknown MODEL_PROVIDER` | Gebruik `mock` of `anthropic`. |
| De microfoon doet niets | Kies Browser-spraak in Settings, sta de microfoon toe in je browser en houd de knop ingedrukt. |
| 401 van de API | Vul `API_TOKEN` in onder Settings → API-token. |
| 403 "Deze herkomst mag de API niet aanroepen" | Je opent het dashboard op een andere poort of host. Voeg die toe aan `DASHBOARD_ORIGINS`. |
| 421 "Onbekende host" | Je benadert de API via een andere hostnaam dan localhost. Voeg die toe aan `API_ALLOWED_HOSTS`. |
| Statusbalk: "niet geconfigureerd" | Dit klopt in Live Mode zolang die dienst niet in `.env` staat. Zie stap 4. |
| Graphify: "verouderd" | Graphify heeft een oudere commit geïndexeerd dan je lokale code. Push je wijzigingen. |

### Mappen en agenda koppelen

- **Mappen** (Memory → Bestanden → Gekoppelde mappen): Documenten, Bureaublad, Google Drive (via "Google Drive voor desktop") of een eigen map. Bestanden worden lokaal gelezen en elk half uur bijgewerkt; de app schrijft nooit in je mappen. De projectmap en `data/` worden overgeslagen. Bestanden die alleen in iCloud staan, worden pas gelezen als ze op de Mac zijn gedownload (Finder: rechtsklik → Download nu).
- **Agenda** (alleen lezen): zet de privé iCal-links in `.env` (`GOOGLE_CALENDAR_ICS_URLS`, `ICLOUD_CALENDAR_ICS_URLS`, `CALENDAR_ICS_URLS`) en voer `scripts/autostart.sh restart` uit. De links zijn geheim en komen nooit in de browser of in logs.

### Op je iPhone (via Tailscale)

1. Installeer Tailscale op Mac en iPhone en log op beide in met hetzelfde account.
2. Zet in `.env` je Tailscale-adres erbij: `API_ALLOWED_HOSTS=<naam>.<tailnet>.ts.net` en voeg `https://<naam>.<tailnet>.ts.net` toe aan `DASHBOARD_ORIGINS` (naast de standaard 127.0.0.1/localhost-adressen). Voer `scripts/autostart.sh restart` uit.
3. `/Applications/Tailscale.app/Contents/MacOS/Tailscale serve --bg --https=443 http://127.0.0.1:4173` — alleen apparaten in je eigen tailnet kunnen het adres openen; het blijft bewaard na een herstart.
4. Open `https://<naam>.<tailnet>.ts.net` in Safari op je iPhone → Deel → Zet op beginscherm.

De Mac moet aan staan en wakker zijn. Stoppen: `Tailscale serve --https=443 off`.
