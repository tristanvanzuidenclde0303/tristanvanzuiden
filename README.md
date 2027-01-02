# Second Brain OS

Een persoonlijke AI-werkplek om te praten, denken, plannen, creëren, coderen en projecten te beheren, in een rustige command-center-interface.

- **Second Brain**: inbox, ideeën, projecten, doelen, taken, beslissingen, notities, bronnen, contacten, contentconcepten, routines en voorkeuren. Allemaal met tags, relaties, status, timestamps en bron.
- **Command Center**: de commandobalk is de hoofdingang. Je ziet eerst wat er gaat gebeuren (bedoeling, skill, tools, verwacht resultaat, goedkeuring) en pas na "Uitvoeren" gebeurt het, met zichtbare voortgang. Verder: knowledge graph, ops board, telemetry, paper trail en push-to-talk.
- **Content Studio en Video Studio**: concepten met versiegeschiedenis en de reden achter keuzes, plus een videolaag die met elke provider werkt.
- **Code Lab**: impact via Graphify, een diff, tests en risico's. Alles vóór goedkeuring.
- **Skills, Automations en het Approval Center**: niets externs gebeurt zonder jouw akkoord.

Persoonlijke data blijft lokaal (SQLite). Graphify wordt alleen voor code gebruikt.

## Snel starten

```bash
cp .env.example .env
npm install
npm run dev
```

Open http://127.0.0.1:5173. De app start in **Live Mode**: alleen je eigen gegevens, en elke dienst die je nog niet hebt ingesteld staat op "niet geconfigureerd". Wil je eerst rondkijken met voorbeelddata, kies dan **Demo Mode** onder Settings. Die gebruikt een aparte database.

De app is te installeren als laptop-app (PWA). Zie [docs/setup.md](docs/setup.md) voor de volledige handleiding.

## Structuur

```
apps/dashboard        React/Vite dashboard (11 secties)
apps/api              HTTP-API, SQLite-opslag, inzichten, automations
packages/agent-core   tool registry, 14 tools, approval policies, router
packages/skills       skillbestanden lezen, controleren en versies bewaren
skills/               de 11 meegeleverde skills als <naam>/<versie>.skill.json
packages/providers    model-, video-, Graphify- en GitHub-adapters (mock + live)
packages/ui           gedeelde componenten en thema
packages/types        gedeelde types
docs/                 architectuur, privacy, gebruik, setup
```

## Scripts

| Commando | Wat |
|---|---|
| `npm run dev` | API + dashboard |
| `npm test` | alle unit-, integratie- en UI-tests |
| `npm run typecheck` | TypeScript-controle |
| `npm run build` | productiebuild van het dashboard (met service worker) |
| `npm run preview` | bouwt en start de productieversie op http://127.0.0.1:4173, met de API |
| `npm run icons` | app-iconen opnieuw genereren |

Er staan geen wachtwoorden, API-sleutels of echte gebruikersgegevens in deze repository.
