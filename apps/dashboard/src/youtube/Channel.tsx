import { useEffect, useState } from 'react';
import { YT_PERIODS, type ChannelDashboard, type ChannelSignal, type Metric, type YouTubeConnection, type YtPeriod } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';

const nl = (n: number) => Math.round(n).toLocaleString('nl-NL');
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const isLocal = () => /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);

const SOURCE: Record<YouTubeConnection['source'], { label: string; tone: 'mint' | 'amber' | 'blue' | 'neutral' }> = {
  oauth: { label: 'Aangemeld met Google', tone: 'mint' },
  api_key: { label: 'Alleen openbare cijfers', tone: 'blue' },
  demo: { label: 'DEMO DATA', tone: 'amber' },
  none: { label: 'Niet geconfigureerd', tone: 'neutral' },
};

/** Who you are signed in as, what this app may do, and the buttons to change that. */
export function ConnectionPanel({ connection, onChanged }: { connection?: YouTubeConnection; onChanged: () => void }) {
  const signIn = useAction((ask: { upload?: boolean; publish?: boolean }) => api.ytSignIn({ returnTo: window.location.origin, ...ask }));
  const signOut = useAction(() => api.ytSignOut());
  const [note] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('google'));
  if (!connection) return null;
  const c = connection;
  const go = async (ask: { upload?: boolean; publish?: boolean }) => {
    const res = await signIn.run(ask);
    if (res) window.location.assign(res.authorizeUrl);
  };
  return (
    <Panel title="YouTube-koppeling" actions={<Chip tone={SOURCE[c.source].tone}>{SOURCE[c.source].label}</Chip>}>
      <div className="yt-connection" role="status" aria-label="YouTube-koppeling">
        <p className={c.source === 'none' ? 'yt-connection__off' : 'small'}>{c.detail}</p>
        {note === 'connected' && <p className="small">Aangemeld bij Google.</p>}
        {note === 'error' && <p className="small yt-warn">De aanmelding bij Google is niet gelukt. Probeer het opnieuw.</p>}
        {c.source !== 'demo' && (
          <div className="inline-actions">
            {!c.signedIn && (
              <Button variant="primary" disabled={!c.oauthConfigured || signIn.busy || !isLocal()} onClick={() => void go({})}>
                Inloggen met Google
              </Button>
            )}
            {c.signedIn && !c.canUpload && (
              <Button disabled={signIn.busy || !isLocal()} onClick={() => void go({ upload: true })}>
                Uploads toestaan (privé)…
              </Button>
            )}
            {c.signedIn && c.canUpload && !c.canPublish && (
              <Button disabled={signIn.busy || !isLocal()} onClick={() => void go({ publish: true })}>
                Publiceren toestaan…
              </Button>
            )}
            {c.signedIn && (
              <Button variant="danger" disabled={signOut.busy} onClick={async () => window.confirm('Afmelden bij Google? De toegang wordt ingetrokken en de tokens op deze computer gewist.') && (await signOut.run()) && onChanged()}>
                Afmelden
              </Button>
            )}
          </div>
        )}
        {c.source !== 'demo' && !isLocal() && !c.signedIn && <p className="muted small">Inloggen kan alleen op de computer waar de app draait (op localhost), niet via je telefoon.</p>}
        {!c.oauthConfigured && c.source !== 'demo' && (
          <p className="muted small">
            Eerst eenmalig: maak in Google Cloud een OAuth-client aan en zet <code>YOUTUBE_OAUTH_CLIENT_ID</code> en <code>YOUTUBE_OAUTH_CLIENT_SECRET</code> in <code>.env</code>. De stappen staan in <code>.env.example</code>.
          </p>
        )}
        <p className="muted small">
          Inloggen geeft alleen leesrechten (kanaal en Analytics). Voor uploaden en voor openbaar maken vraagt Google elk apart om toestemming. Elke upload en elke publicatie keur je eerst zelf goed. Zonder jouw goedkeuring wordt nooit iets openbaar. Openbaar maken kan ook altijd zelf in YouTube Studio; dan is deze extra toestemming niet nodig.
        </p>
        {(signIn.error || signOut.error) && <ErrorState error={(signIn.error ?? signOut.error)!} />}
      </div>
    </Panel>
  );
}

function change(m: Metric): { text: string; tone: 'up' | 'down' | 'flat' } | undefined {
  if (m.value === undefined || m.previous === undefined || m.previous === 0) return undefined;
  const p = Math.round(((m.value - m.previous) / Math.abs(m.previous)) * 100);
  return { text: `${p > 0 ? '+' : ''}${p}%`, tone: p > 2 ? 'up' : p < -2 ? 'down' : 'flat' };
}

function Tile({ label, metric, format = nl }: { label: string; metric: Metric; format?: (n: number) => string }) {
  const c = change(metric);
  return (
    <div className={`yt-tile ${metric.value === undefined ? 'yt-tile--missing' : ''}`}>
      <dt>{label}</dt>
      <dd>
        {metric.value !== undefined ? <span className="yt-tile__value">{format(metric.value)}</span> : <span className="yt-tile__value yt-tile__value--none">niet beschikbaar</span>}
        {c && (
          <span className={`yt-tile__change yt-tile__change--${c.tone}`} title={`Vorige periode: ${format(metric.previous!)}`}>
            {c.text}
          </span>
        )}
      </dd>
      {metric.missing && <p className="yt-tile__note">{metric.missing}</p>}
    </div>
  );
}

/** Daily views as small bars; the tallest day is labelled. */
function DailyBars({ daily }: { daily: ChannelDashboard['daily'] }) {
  if (daily.length < 2) return null;
  const max = Math.max(...daily.map((d) => d.views), 1);
  const w = 100 / daily.length;
  const best = daily.reduce((a, d) => (d.views > a.views ? d : a), daily[0]);
  return (
    <figure className="yt-daily">
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={`Weergaven per dag, ${daily[0].date} tot ${daily.at(-1)!.date}. Beste dag ${best.date}: ${nl(best.views)}.`}>
        {daily.map((d, i) => (
          <rect key={d.date} x={i * w + w * 0.15} width={w * 0.7} y={30 - (d.views / max) * 28} height={(d.views / max) * 28} className={d === best ? 'yt-daily__best' : undefined} />
        ))}
      </svg>
      <figcaption className="small muted">
        Weergaven per dag · beste dag {new Date(`${best.date}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}: {nl(best.views)}
      </figcaption>
    </figure>
  );
}

function Signals({ title, items, empty }: { title: string; items: ChannelSignal[]; empty: string }) {
  return (
    <section className="yt-signals" aria-label={title}>
      <h3 className="small">{title}</h3>
      {items.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <ul className="plain-list">
          {items.map((s) => (
            <li key={s.title} className={`yt-signal ${s.severity === 'warn' ? 'yt-signal--warn' : ''}`}>
              <strong>{s.title}</strong>
              <span className="small">{s.detail}</span>
              <span className="small muted">Op basis van: {s.basis}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The channel dashboard: only numbers YouTube gives; what is missing says why. */
export function ChannelPanel() {
  const [period, setPeriod] = useState<YtPeriod>(28);
  const connection = useApi(() => api.ytConnection(), []);
  const dash = useApi(() => api.ytDashboard(period), [period, connection.data?.signedIn]);
  const analyze = useAction(api.youtubeAnalyze);
  const [analysis, setAnalysis] = useState<Awaited<ReturnType<typeof api.youtubeAnalyze>>>();
  useEffect(() => setAnalysis(undefined), [period]);
  const d = dash.data;

  return (
    <div className="stack">
      <ConnectionPanel connection={connection.data} onChanged={connection.reload} />
      {connection.error && <ErrorState error={connection.error} onRetry={connection.reload} />}
      {dash.loading && !d && <LoadingState label="Kanaalcijfers ophalen" />}
      {dash.error && !d && (
        <Panel title="Kanaal-dashboard">
          <EmptyState title="Geen kanaalcijfers">
            <span>{dash.error}</span>
          </EmptyState>
        </Panel>
      )}
      {d && (
        <Panel
          title={d.channel.title}
          actions={
            <span className="inline-actions">
              <span role="radiogroup" aria-label="Periode" className="yt-period">
                {YT_PERIODS.map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={period === p} className={`yt-period__btn ${period === p ? 'is-on' : ''}`} onClick={() => setPeriod(p)}>
                    {p} dagen
                  </button>
                ))}
              </span>
              <OriginBadge origin={d.origin} detail={`opgehaald ${formatDate(d.fetchedAt)}`} />
            </span>
          }
        >
          <p className="muted small">
            {d.source === 'oauth' || d.source === 'demo'
              ? `${new Date(`${d.startDate}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })} t/m ${new Date(`${d.endDate}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })}, vergeleken met de ${d.period} dagen ervoor. YouTube Analytics loopt ongeveer twee dagen achter.`
              : 'Openbare cijfers van je laatste uploads. Voor cijfers per periode log je in met Google.'}
          </p>
          <dl className="yt-tiles">
            <Tile label="Abonnees" metric={{ value: d.channel.subscribers, missing: d.channel.subscribers === undefined ? 'Verborgen op je kanaal.' : undefined }} />
            <Tile label="Netto nieuwe abonnees" metric={d.metrics.subscribersNet} />
            <Tile label="Weergaven" metric={d.metrics.views} />
            <Tile label="Shorts-weergaven" metric={d.metrics.shortsViews} />
            <Tile label="Kijktijd (uren)" metric={{ ...d.metrics.watchMinutes, value: d.metrics.watchMinutes.value !== undefined ? d.metrics.watchMinutes.value / 60 : undefined, previous: d.metrics.watchMinutes.previous !== undefined ? d.metrics.watchMinutes.previous / 60 : undefined }} />
            <Tile label="Gem. kijkduur" metric={d.metrics.avgViewDuration} format={mmss} />
            <Tile label="Retentie (gem. % bekeken)" metric={d.metrics.retention} format={(n) => `${Math.round(n)}%`} />
            <Tile label="Likes" metric={d.metrics.likes} />
            <Tile label="Reacties" metric={d.metrics.comments} />
          </dl>
          <DailyBars daily={d.daily} />
          {d.gaps.length > 0 && (
            <div className="yt-gaps" role="note">
              <strong className="small">Niet opgehaald</strong>
              <ul className="small">
                {d.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}
      {d && (
        <div className="yt-two">
          <Panel title="Wat werkt en wat groeit">
            <Signals title="Nieuwe trends op je kanaal" items={d.trends} empty="Nog niets dat opvalt in deze periode." />
          </Panel>
          <Panel title="Zwakke punten">
            <Signals title="Waar je kijkers of groei verliest" items={d.weakPoints} empty="Geen zwakke punten gevonden in deze cijfers." />
          </Panel>
        </div>
      )}
      {d && d.topVideos.length > 0 && (
        <Panel title="Best presterende video’s">
          <div className="yt-table-wrap">
            <table className="yt-table">
              <thead>
                <tr>
                  <th scope="col">Video</th>
                  <th scope="col">Soort</th>
                  <th scope="col">Weergaven</th>
                  <th scope="col">Retentie</th>
                  <th scope="col">Gem. kijkduur</th>
                  <th scope="col">Likes</th>
                  <th scope="col">Reacties</th>
                  <th scope="col">Abonnees</th>
                </tr>
              </thead>
              <tbody>
                {d.topVideos.map((v) => (
                  <tr key={v.id}>
                    <td>{v.title}</td>
                    <td>{v.isShort === undefined ? '–' : v.isShort ? <Chip tone="violet">Short</Chip> : <Chip>lang</Chip>}</td>
                    <td className="mono">{nl(v.views)}</td>
                    <td className="mono">{v.avgViewPercentage !== undefined ? `${Math.round(v.avgViewPercentage)}%` : '–'}</td>
                    <td className="mono">{v.avgViewDuration !== undefined ? mmss(v.avgViewDuration) : '–'}</td>
                    <td className="mono">{v.likes !== undefined ? nl(v.likes) : '–'}</td>
                    <td className="mono">{v.comments !== undefined ? nl(v.comments) : '–'}</td>
                    <td className="mono">{v.subscribersGained !== undefined ? `+${nl(v.subscribersGained)}` : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.source === 'api_key' && <p className="muted small">Retentie, kijkduur en abonnees per video staan alleen in YouTube Analytics.</p>}
        </Panel>
      )}
      {d && (
        <Panel title="Analyse door het taalmodel" actions={analysis && <OriginBadge origin={analysis.origin} detail={analysis.model} />}>
          <p className="muted small">Stuurt alleen de titels, datums en aantallen van je recente uploads naar het taalmodel. Het model mag geen oorzaken of cijfers verzinnen.</p>
          <Button
            disabled={analyze.busy}
            onClick={async () => {
              const a = await analyze.run();
              if (a) setAnalysis(a);
            }}
          >
            {analyze.busy ? 'Analyseren…' : analysis ? 'Opnieuw analyseren' : 'Analyseer mijn recente uploads'}
          </Button>
          {analyze.error && <ErrorState error={analyze.error} />}
          {analysis && (
            <>
              <p className="yt-analysis">{analysis.text}</p>
              <p className="muted small">
                Gebaseerd op {analysis.basedOn.videos} video’s, cijfers {analysis.basedOn.statsOrigin === 'demo' ? 'uit Demo Mode' : 'van YouTube'}, opgehaald {formatDate(analysis.basedOn.fetchedAt)}.
              </p>
            </>
          )}
        </Panel>
      )}
    </div>
  );
}
