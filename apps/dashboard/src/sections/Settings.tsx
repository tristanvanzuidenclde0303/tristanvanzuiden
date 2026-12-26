import { WakePanel } from '../wake/WakePanel';
import { JarvisButton } from '../voice/JarvisButton';
import { setJarvis, unlockSound, useJarvis } from '../voice/jarvis';
import { playSound, setSoundsOn, soundsOn } from '../voice/sounds';
import { useState } from 'react';
import type { AppMode, ConnectionStatus } from '@sbos/types';
import { Button, Chip, ConnectionBadge, ErrorState, LoadingState, Panel, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { ConnectorCenter } from '../connectors/ConnectorCenter';
import { SectionHeader, formatDate } from '../components/common';
import { useAction, useApi } from '../useApi';
import { PROVIDER_LABEL } from './CommandCenter';
import { LaptopApp } from '../components/LaptopApp';
import { asCalendarView } from '../home/AgendaCard';
import { BrowserVoiceProvider, MockVoiceProvider, VOICE_LANGS, getVoiceLang, getVoiceProviderId, setVoiceLang, setVoiceProviderId, type VoiceProviderId } from '../voice';

export function Settings({ mode, status }: SectionProps) {
  const [voice, setVoice] = useState<VoiceProviderId>(getVoiceProviderId);
  const [consent, setConsent] = useState(voice === 'browser');
  const [lang, setLang] = useState(getVoiceLang);
  const [token, setToken] = useState('');
  const jarvis = useJarvis();
  const [effects, setEffects] = useState(soundsOn);
  const [saved, setSaved] = useState('');
  const browser = new BrowserVoiceProvider();
  const mock = new MockVoiceProvider();
  const switchMode = useAction(async (next: AppMode) => {
    await api.setMode(next);
    window.location.reload();
  });
  const refresh = useAction(async () => {
    await api.status(true);
    status.reload();
  });

  const choose = (id: VoiceProviderId) => {
    if (id === 'browser' && !consent) return;
    setVoice(id);
    setVoiceProviderId(id);
    setSaved(`Stem: ${id === 'browser' ? browser.label : mock.label}. Herlaad de pagina om te activeren.`);
  };

  return (
    <div className="stack">
      <SectionHeader title="Settings" intro="Providers, stem en privacy. Sleutels staan alleen in .env op je eigen machine en worden nooit naar de browser gestuurd." />
      {saved && (
        <p role="status" className="muted">
          {saved}
        </p>
      )}
      <ConnectorCenter />
      <div className="card-grid">
        <Panel label="modus" title="Demo Mode of Live Mode">
          {!mode ? (
            <LoadingState />
          ) : (
            <fieldset className="stack-s plain-fieldset">
              <legend className="sr-only">Modus</legend>
              <label className="radio">
                <input type="radio" name="mode" checked={mode === 'live'} disabled={switchMode.busy} onChange={() => void switchMode.run('live')} />
                <span>
                  <b>Live Mode</b>
                  <small className="muted">Alleen je eigen gegevens en echte verbindingen. Een provider zonder configuratie staat op "niet geconfigureerd" en geeft geen nep-antwoorden.</small>
                </span>
              </label>
              <label className="radio">
                <input type="radio" name="mode" checked={mode === 'demo'} disabled={switchMode.busy} onChange={() => void switchMode.run('demo')} />
                <span>
                  <b>Demo Mode</b>
                  <small className="muted">Voorbeelddata en lokale mock-providers, alles gelabeld als DEMO DATA. Staat in een aparte database (demo.sqlite).</small>
                </span>
              </label>
              {switchMode.error && <ErrorState error={switchMode.error} />}
              <p className="muted small">Elke modus heeft een eigen database, dus demodata kan nooit in Live Mode terechtkomen. Je keuze blijft bewaard na een herstart.</p>
            </fieldset>
          )}
        </Panel>

        <Panel
          label="providers"
          title="Verbindingen"
          actions={
            <Button small onClick={() => void refresh.run()} disabled={refresh.busy}>
              {refresh.busy ? 'Controleren…' : 'Nu controleren'}
            </Button>
          }
        >
          {status.loading && <LoadingState label="Verbindingen controleren" />}
          {status.error && !status.data && <ErrorState error={status.error} onRetry={status.reload} />}
          {status.stale && <StaleNotice updatedAt={status.updatedAt} onRetry={status.reload} />}
          {refresh.error && <ErrorState error={refresh.error} />}
          {status.data && (
            <ul className="connection-list">
              {status.data.providers.map((p) => (
                <ConnectionRow key={p.provider} status={p} />
              ))}
            </ul>
          )}
          <p className="muted small">Instellen doe je in .env en daarna de API herstarten. Sleutels komen nooit in de browser. Zie docs/setup.md.</p>
        </Panel>

        <CalendarSettings />

        <WakePanel />

        <Panel label="stem" title="Spraak">
          <div className="stack-s">
            <label className="radio">
              <input type="radio" name="voice" checked={voice === 'mock'} onChange={() => choose('mock')} />
              <span>
                <b>{mock.label}</b>
                <small className="muted">{mock.privacyNote}</small>
                {mode === 'live' && <small className="muted">In Live Mode staat spraak dan uit: de demo-stem werkt alleen in Demo Mode.</small>}
              </span>
            </label>
            <label className="radio">
              <input type="radio" name="voice" checked={voice === 'browser'} disabled={!consent || !browser.isSupported()} onChange={() => choose('browser')} />
              <span>
                <b>{browser.label}</b>
                <small className="muted">{browser.privacyNote}</small>
                {!browser.isSupported() && <Chip tone="rose">niet ondersteund in deze browser</Chip>}
              </span>
            </label>
            <label className="check">
              <input type="checkbox" checked={consent} onChange={(e) => (setConsent(e.target.checked), !e.target.checked && choose('mock'))} /> Ik begrijp dat mijn browser de opname naar
              zijn spraakdienst kan sturen, alleen zolang ik de microfoonknop ingedrukt houd.
            </label>
            <label className="field-inline">
              <span>Taal van de spraakherkenning</span>
              <select className="ui-input" value={lang} onChange={(e) => (setLang(e.target.value), setVoiceLang(e.target.value))}>
                {VOICE_LANGS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <ul className="mini-list small">
              <li>Bij de microfoonknop gaat de microfoon alleen open zolang je de knop ingedrukt houdt, en sluit vanzelf na 1 minuut of als je van tabblad wisselt.</li>
              <li>Zolang hij open is staat er "Microfoon aan" bovenin en in de titel van het tabblad.</li>
              <li>Vragen die alleen iets opzoeken worden meteen beantwoord. Alles wat iets maakt of wijzigt, toont eerst het plan en wacht op "Uitvoeren".</li>
              <li>Er wordt geen audio bewaard; alleen de tekst van het gesprek, die je hieronder of in het Command Center kunt wissen.</li>
            </ul>
            <div className="stack-s">
              <b>Jarvis-stem</b>
              <p className="muted small">
                Een rustige Britse butler die antwoorden voorleest, met je eigen ElevenLabs-stem. Klik op "Jarvis-stem" bij een antwoord. Hij leest hooguit 600 tekens. De tekst gaat
                dan naar ElevenLabs; het geluid wordt niet bewaard.
              </p>
              <p className="small">
                {jarvis ? 'Jarvis praat mee: hij begroet je en beantwoordt je vragen hardop, ongeveer 1 cent per antwoord.' : 'Jarvis praat nu niet vanzelf mee. Aanzetten doe je met "Praat met Jarvis" onder het brein; je ziet daar eerst wat het kost.'}
              </p>
              {mode === 'live' && (
                <div className="inline-actions">
                  <JarvisButton label="Jarvis laten horen" language="nl" text="Goedenavond. Alle systemen werken naar behoren. Waarmee kan ik u van dienst zijn?" />
                  {jarvis && (
                    <Button small onClick={() => setJarvis(false)}>
                      Jarvis uitzetten
                    </Button>
                  )}
                </div>
              )}
            </div>
            <label className="ptt__toggle">
              <input
                type="checkbox"
                checked={effects}
                onChange={(e) => {
                  setSoundsOn(e.target.checked);
                  setEffects(e.target.checked);
                  unlockSound();
                  playSound('dive');
                }}
              />{' '}
              Zachte geluiden bij het openen en als je door het brein vliegt
            </label>
            <p className="muted small">
              Bij de microfoonknop is de microfoon alleen actief zolang je hem ingedrukt houdt; Esc of “Stop” breekt direct af.
            </p>
          </div>
        </Panel>

        <LaptopApp />

        <Panel label="toegang" title="API-token">
          <div className="stack-s">
            <p className="muted small">Alleen nodig als je API_TOKEN in .env hebt gezet. Wordt bewaard in deze browsersessie en verdwijnt als je het tabblad sluit.</p>
            <input className="ui-input" type="password" aria-label="API-token" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
            <Button small onClick={() => (api.setToken(token), setToken(''), setSaved('Token opgeslagen voor deze sessie.'))}>
              Token gebruiken
            </Button>
          </div>
        </Panel>

        <Panel label="privacy" title="Waar je data staat">
          <ul className="plain-list">
            <li>Persoonlijke data: lokale SQLite-database (data/live.sqlite; demodata apart in data/demo.sqlite), staat in .gitignore.</li>
            <li>Elke wijziging aan een item wordt vastgelegd in de audit-geschiedenis, ook in de export.</li>
            <li>Graphify: alleen vragen over code. Nooit persoonlijke items.</li>
            <li>Taalmodel: alleen de tekst van een opdracht of concept, en alleen als je een echte provider instelt.</li>
            <li>Externe acties (GitHub, video, berichten): pas na goedkeuring.</li>
            <li>Export en volledig wissen: zie Memory.</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

/** Graphify's official sign-in: you sign in on graphify.com; the app gets read-only access (graphify:query). */
/** How to link calendars (private iCal links in .env), and whether each one works. Read-only. */
function CalendarSettings() {
  const cal = useApi(() => api.calendar(7).then(asCalendarView), []);
  const refresh = useAction(async () => cal.reload());
  return (
    <Panel label="agenda" title="Agenda">
      <div className="stack-s">
        <p className="muted small">Je agenda's worden alleen gelezen, nooit gewijzigd. De links zijn geheim: ze staan alleen in .env en komen nooit in de browser.</p>
        {cal.data?.feeds.map((f) => (
          <div key={f.label} className="system small">
            <Chip tone={f.state === 'connected' ? 'mint' : 'rose'}>{f.label}</Chip> <span className="muted">{f.detail}</span>
          </div>
        ))}
        {cal.data && !cal.data.configured && <p className="small">Nog geen agenda gekoppeld.</p>}
        <details>
          <summary className="small">Google Agenda koppelen</summary>
          <ol className="small">
            <li>Open calendar.google.com → tandwiel → Instellingen.</li>
            <li>Kies links je agenda → "Agenda integreren".</li>
            <li>Kopieer "Geheim adres in iCal-indeling".</li>
            <li>Zet in .env: <code>GOOGLE_CALENDAR_ICS_URLS=</code> gevolgd door de link (meerdere links met een spatie ertussen).</li>
          </ol>
        </details>
        <details>
          <summary className="small">Apple Agenda (iCloud) koppelen</summary>
          <ol className="small">
            <li>Open de app Agenda op je Mac, klik rechts op een iCloud-agenda → "Deel agenda…".</li>
            <li>Zet "Openbare agenda" aan en kopieer de link (begint met webcal://). Let op: iedereen die deze lange link heeft, kan de agenda zien.</li>
            <li>Zet in .env: <code>ICLOUD_CALENDAR_ICS_URLS=</code> gevolgd door de link. Een naam ervoor kan: <code>Werk|webcal://…</code></li>
          </ol>
        </details>
        <p className="muted small">Herstart daarna de app (scripts/autostart.sh restart).</p>
        <Button small onClick={() => void refresh.run()} disabled={cal.loading}>
          Opnieuw controleren
        </Button>
      </div>
    </Panel>
  );
}

function GraphifySignIn() {
  const s = useApi(() => api.graphifyOAuth(), []);
  const start = useAction(async () => {
    const { authorizeUrl } = await api.startGraphifyOAuth(window.location.origin);
    window.location.assign(authorizeUrl);
  });
  const disconnect = useAction(async () => (await api.disconnectGraphify(), s.reload()));
  const result = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('graphify');
  const d = s.data;
  if (!d || !d.available) return null;
  return (
    <div className="stack-xs">
      {result === 'connected' && <p className="small text-mint">Ingelogd bij Graphify. De app kan nu je codegraaf lezen.</p>}
      {result === 'error' && <p className="small text-rose" role="alert">Inloggen bij Graphify is niet gelukt. Probeer het opnieuw.</p>}
      {d.usesWorkspaceToken ? (
        <p className="muted small">Verbonden met een workspace API-token uit .env (GRAPHIFY_MCP_TOKEN).</p>
      ) : d.connected ? (
        <div className="row">
          <span className="small">
            Ingelogd met je Graphify-account · alleen lezen ({d.scope ?? 'graphify:query'})
          </span>
          <Button small onClick={() => void disconnect.run()} disabled={disconnect.busy}>
            Uitloggen bij Graphify
          </Button>
        </div>
      ) : (
        <div className="stack-xs">
          <p className="muted small">
            {d.repository
              ? `Log in met je Graphify-account om ${d.repository} te koppelen. Je meldt je aan op graphify.com; de app krijgt alleen leesrechten. Er wordt niets aan GitHub veranderd.`
              : 'Zet eerst GRAPHIFY_REPOSITORY (owner/name) in .env en herstart de API.'}
          </p>
          {d.repository && (
            <div>
              <Button small variant="primary" onClick={() => void start.run()} disabled={start.busy}>
                Inloggen met Graphify
              </Button>
            </div>
          )}
        </div>
      )}
      {(start.error ?? disconnect.error) && <p className="small text-rose" role="alert">{start.error ?? disconnect.error}</p>}
    </div>
  );
}

function ConnectionRow({ status: p }: { status: ConnectionStatus }) {
  const facts = Object.entries(p.meta ?? {}).filter(([k]) => k !== 'localHead' || p.stale);
  return (
    <li className="connection">
      <div className="connection__head">
        <b>{PROVIDER_LABEL[p.provider]}</b>
        <ConnectionBadge state={p.state} stale={p.stale} />
      </div>
      <p className="muted small">{p.detail}</p>
      {p.provider === 'graphify' && <GraphifySignIn />}
      {p.stale && p.provider === 'graphify' && (
        <p className="small" style={{ color: 'var(--amber)' }}>
          De Graphify-index loopt achter op je lokale code. Push je wijzigingen zodat Graphify ze kan indexeren.
        </p>
      )}
      {facts.length > 0 && (
        <dl className="connection__facts mono small">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{FACT_LABEL[k] ?? k}</dt>
              <dd>{k === 'commitSha' || k === 'localHead' ? String(v).slice(0, 7) : String(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="muted small mono">
        gecontroleerd {formatDate(p.checkedAt)}
        {p.lastOkAt && p.lastOkAt !== p.checkedAt ? ` · laatst verbonden ${formatDate(p.lastOkAt)}` : ''}
      </p>
    </li>
  );
}

const FACT_LABEL: Record<string, string> = {
  repository: 'repository',
  commitSha: 'geïndexeerde commit',
  localHead: 'lokale HEAD',
  nodes: 'nodes',
  edges: 'relaties',
  model: 'model',
  defaultBranch: 'standaardbranch',
  pushedAt: 'laatste push',
};
