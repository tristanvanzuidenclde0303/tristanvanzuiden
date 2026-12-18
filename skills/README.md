# Skills

Elke skill is een bestand: `skills/<naam>/<versie>.skill.json`. Een nieuwe versie is een nieuw bestand; oude versies blijven staan, zodat je kunt zien wat er veranderde en terug kunt.

| Veld | Betekenis |
|---|---|
| `name` | kebab-case, gelijk aan de mapnaam |
| `version` | semver, gelijk aan de bestandsnaam; elke wijziging is een hogere versie |
| `description`, `instructions` | wat de skill doet en hoe (Markdown) |
| `allowedTools` | de enige tools die de skill mag gebruiken |
| `risk` | low, medium, high of critical |
| `approval` | tools die altijd goedkeuring vragen, en regels in gewone taal |
| `inputSchema`, `outputSchema` | JSON Schema |
| `tests` | minstens één voorbeeld dat aan `inputSchema` voldoet |
| `changelog` | wat er in deze versie veranderde |

Skills die je in de app maakt of aanpast komen in de datamap van de app (`data/<modus>-skills/`), niet hier. Wil je er een in de repository zetten, gebruik dan "Voorbereiden als codewijziging": dat gaat via de Code Lab en het Approval Center.
