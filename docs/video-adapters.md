# Videoproviders als adapters

Video Studio praat nooit rechtstreeks met een videodienst. Elke dienst is een **adapter**: een klasse die `VideoProvider` implementeert (`packages/providers/src/video/VideoProvider.ts`) en één regel in `VIDEO_ADAPTERS` (`packages/providers/src/video/adapters.ts`). Je kiest de adapter met `VIDEO_PROVIDER` in `.env`.

| `VIDEO_PROVIDER` | Wat                                                    | Naar buiten? |
| ---------------- | ------------------------------------------------------ | ------------ |
| `ffmpeg`         | Rendert op deze computer met FFmpeg                    | Nee          |
| `http`           | Algemene HTTP-videodienst (`VIDEO_API_URL`, `VIDEO_API_KEY`, `VIDEO_STORAGE_URL`) | Ja |
| `none`           | Geen renderen; uploaden en bewerkplannen werken wel    | Nee          |

De demo-simulatie bestaat alleen in Demo Mode en is gelabeld `DEMO DATA`.

## Een AI-videodienst toevoegen

1. Maak `packages/providers/src/video/<Naam>VideoProvider.ts` met een klasse die `VideoProvider` implementeert:
   - `id`, `external` (`true` als je video of prompt de computer verlaat) en `supports` (de bewerkingen die de dienst echt kan, zoals `generate`, `trim` en `vertical`);
   - `check()`: een echte, alleen-lezen controle van de verbinding. Zonder sleutel `not_configured`, en nooit een verzonnen `connected`;
   - `describeTransfer()`: in gewone taal wat er naar buiten gaat. Dit staat in het Approval Center;
   - `start()` begint het werk en geeft het job-id van de dienst terug. `poll()` geeft de echte status;
   - `completed` alleen als de dienst zegt dat het werk gelukt is én er een uitvoer is (`outputs` met `url` of `path`). Anders `failed` met de foutmelding van de dienst;
   - `download(url)` haalt uitvoer alleen op bij de eigen hosts van de dienst.
2. Voeg een regel toe aan `VIDEO_ADAPTERS` met de `env`-namen die de adapter leest. `create(env)` geeft `undefined` als er instellingen ontbreken: de app toont dan "niet geconfigureerd".
3. Zet de sleutels alleen in je eigen `.env` en voeg lege voorbeelden toe aan `.env.example`. Log nooit een sleutel.

De rest blijft zoals het is: jobs, goedkeuring (`video.render` vraagt altijd toestemming), voortgang, opslag van resultaten en downloaden. Geen enkele adapter publiceert of uploadt naar sociale media.
