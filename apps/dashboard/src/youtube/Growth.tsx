import { useState } from 'react';
import { SF_NO_GUARANTEE, WEEKLY_LABELS, WEEKLY_LISTS, type MonetizationGoal, type VideoInsight, type WeeklyReport } from '@sbos/types';
import { Button, EmptyState, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { formatDate } from '../components/common';
import { useAction, useApi } from '../useApi';

const nl = (n: number) => Math.round(n).toLocaleString('nl-NL');
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const signed = (n: number) => `${n > 0 ? '+' : ''}${nl(n)}`;

function Goal({ goal }: { goal: MonetizationGoal }) {
  const pct = goal.have === undefined ? 0 : Math.min(100, (goal.have / goal.need) * 100);
  return (
    <li className="yt-goal">
      <span>{goal.label}</span>
      <span className="yt-goal__num">{goal.have === undefined ? goal.missing : `${nl(goal.have)} van ${nl(goal.need)}`}</span>
      <span className="yt-goal__bar" role="progressbar" aria-label={goal.label} aria-valuemin={0} aria-valuemax={goal.need} aria-valuenow={goal.have === undefined ? undefined : Math.min(goal.have, goal.need)}>
        <span className={pct >= 100 ? 'is-full' : undefined} style={{ width: `${pct}%` }} />
      </span>
    </li>
  );
}

function MonetizationPanel() {
  const state = useApi(() => api.ytMonetization(), []);
  const m = state.data;
  return (
    <Panel title="Op weg naar monetization" actions={m && <OriginBadge origin={m.origin} />}>
      {!m ? (
        state.error ? (
          <ErrorState error={state.error} onRetry={state.reload} />
        ) : (
          <LoadingState />
        )
      ) : (
        <div className="stack-s">
          <p>
            <strong>{m.channel}</strong>
          </p>
          {m.growth.length > 0 && (
            <dl className="yt-tiles">
              {m.growth.map((g) => (
                <div key={g.period} className="yt-tile">
                  <dt>Afgelopen {g.period}</dt>
                  <dd>
                    <span className="yt-tile__value">{g.subscribers === undefined ? '–' : signed(g.subscribers)}</span>
                    <span className="yt-tile__note"> abonnees, {g.views === undefined ? '–' : nl(g.views)} weergaven</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <div className="yt-tiers">
            {m.tiers.map((t) => (
              <section key={t.id} aria-label={t.name}>
                <h4>{t.name}</h4>
                <p className="muted small">{t.gives}</p>
                <ul className="plain-list">
                  {t.all.map((g) => (
                    <Goal key={g.id} goal={g} />
                  ))}
                </ul>
                <p className="small">En één van deze twee:</p>
                <ul className="plain-list">
                  {t.oneOf.map((g) => (
                    <Goal key={g.id} goal={g} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <h4>Scenario’s</h4>
          <dl className="yt-scenarios">
            {m.scenarios.map((s) => (
              <div key={s.name}>
                <dt>{s.name}</dt>
                <dd>{s.detail}</dd>
              </div>
            ))}
          </dl>
          {m.warnings.length > 0 && (
            <>
              <h4>Let op bij YouTube</h4>
              <ul className="small">
                {m.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </>
          )}
          {m.gaps.length > 0 && <p className="muted small">{m.gaps.join(' ')}</p>}
          <p className="small">{SF_NO_GUARANTEE}</p>
        </div>
      )}
    </Panel>
  );
}

/** Retention as one line, with the moment viewers left. */
function Curve({ insight }: { insight: VideoInsight }) {
  const { curve, drop } = insight;
  const top = Math.max(1, ...curve.map((p) => p.watching));
  const x = (at: number) => at * 100;
  const y = (w: number) => 40 - (w / top) * 38;
  const last = curve.at(-1)!;
  return (
    <figure className="yt-curve">
      <svg viewBox="0 0 100 42" preserveAspectRatio="none" role="img" aria-label={`Retentie: aan het einde kijkt nog ${Math.round(last.watching * 100)}%.${drop ? ` Grootste daling op ${Math.round(drop.at * 100)}% van de video.` : ''}`}>
        <line x1="0" x2="100" y1={y(1)} y2={y(1)} className="yt-curve__full" />
        {drop && <line x1={x(drop.at)} x2={x(drop.at)} y1="0" y2="42" className="yt-curve__drop" />}
        <polyline points={curve.map((p) => `${x(p.at)},${y(p.watching)}`).join(' ')} />
      </svg>
      <figcaption className="small muted">Van begin tot eind. De stippellijn boven is 100% van de kijkers{drop ? ', de staande lijn is het grootste afhaakmoment' : ''}.</figcaption>
    </figure>
  );
}

function InsightPanel() {
  const videos = useApi(() => api.youtubeStats(), []);
  const [id, setId] = useState('');
  const load = useAction(api.ytInsight);
  const [insight, setInsight] = useState<VideoInsight>();
  const list = videos.data?.connected ? videos.data.stats.videos : [];
  const open = (videoId: string) => {
    setId(videoId);
    setInsight(undefined);
    if (videoId) void load.run(videoId).then(setInsight);
  };
  const i = insight;
  const facts: [string, string | undefined][] = i
    ? [
        ['Weergaven', i.views === undefined ? undefined : nl(i.views)],
        ['Kijktijd gemiddeld', i.avgViewSec === undefined ? undefined : mmss(i.avgViewSec)],
        ['Retentie', i.retention === undefined ? undefined : `${Math.round(i.retention)}%`],
        ['Likes', i.likes === undefined ? undefined : nl(i.likes)],
        ['Reacties', i.comments === undefined ? undefined : nl(i.comments)],
        ['Shares', i.shares === undefined ? undefined : nl(i.shares)],
        ['Nieuwe abonnees', i.subscribers === undefined ? undefined : nl(i.subscribers)],
      ]
    : [];
  return (
    <Panel title="Eén video uitgelegd" actions={i && <OriginBadge origin={i.origin} />}>
      {videos.loading ? (
        <LoadingState />
      ) : !list.length ? (
        <EmptyState title="Nog geen video’s om uit te leggen">Zodra er een Short openbaar is, zie je hier waar kijkers blijven en waar ze afhaken.</EmptyState>
      ) : (
        <div className="stack-s">
          <Field label="Video">
            {(fid) => (
              <select id={fid} className="ui-select" value={id} onChange={(e) => open(e.target.value)}>
                <option value="">Kies een video</option>
                {list.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {load.busy && <LoadingState label="Cijfers ophalen" />}
          {load.error && <ErrorState error={load.error} />}
          {i && (
            <>
              <dl className="yt-tiles">
                {facts.map(([label, value]) => (
                  <div key={label} className={`yt-tile ${value === undefined ? 'yt-tile--missing' : ''}`}>
                    <dt>{label}</dt>
                    <dd className={`yt-tile__value ${value === undefined ? 'yt-tile__value--none' : ''}`}>{value ?? 'onbekend'}</dd>
                  </div>
                ))}
              </dl>
              {i.curve.length > 1 && <Curve insight={i} />}
              {i.best && (
                <p>
                  <strong>Beste scène:</strong> {i.best.scene + 1}. {i.best.line}
                </p>
              )}
              {i.drop && (
                <p>
                  <strong>Afhaakmoment:</strong> {i.drop.atSec === undefined ? `op ${Math.round(i.drop.at * 100)}% van de video` : `na ${mmss(i.drop.atSec)}`}, {Math.round(i.drop.lost * 100)}% van de kijkers.{i.drop.line ? ` Scène ${(i.drop.scene ?? 0) + 1}: ${i.drop.line}` : ''}
                </p>
              )}
              {i.made && (
                <dl className="yt-scenarios">
                  {(
                    [
                      ['Hook', i.made.hook],
                      ['Onderwerp', i.made.topic],
                      ['Lengte', i.made.lengthSec === undefined ? 'onbekend' : `${Math.round(i.made.lengthSec)} seconden`],
                      ['Stem', i.made.voice ?? 'geen'],
                      ['Beeldstijl', i.made.style],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {i.gaps.length > 0 && <p className="muted small">{i.gaps.join(' ')}</p>}
            </>
          )}
        </div>
      )}
    </Panel>
  );
}

function Report({ r }: { r: WeeklyReport }) {
  return (
    <div className="stack-s">
      <p className="muted small">
        {formatDate(r.at)}. Gebaseerd op: {r.basis.join(' ')}
      </p>
      <div className="yt-weekly">
        {WEEKLY_LISTS.filter((k) => r.lists[k].length).map((k) => (
          <section key={k} aria-label={WEEKLY_LABELS[k]}>
            <h4>{WEEKLY_LABELS[k]}</h4>
            <ol>
              {r.lists[k].map((x) => (
                <li key={x.title}>
                  {x.title} <span className="muted small">{x.why}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

function WeeklyPanel() {
  const reports = useApi(() => api.ytWeekly(), []);
  const make = useAction(api.ytMakeWeekly);
  const latest = reports.data?.[0];
  return (
    <Panel title="Weekrapport" actions={latest && <OriginBadge origin={latest.origin} />}>
      <div className="stack-s">
        {latest ? <Report r={latest} /> : reports.error ? <ErrorState error={reports.error} onRetry={reports.reload} /> : reports.loading ? <LoadingState /> : <EmptyState title="Nog geen weekrapport">Het rapport gebruikt je eigen cijfers en je opgeslagen ideeën.</EmptyState>}
        <div className="inline-actions">
          <Button disabled={make.busy} onClick={() => void make.run().then((r) => r && reports.reload())}>
            {make.busy ? 'Rapport maken…' : 'Maak een nieuw rapport'}
          </Button>
          <span className="small muted">Gebruikt het taalmodel één keer, binnen je budget. Het zijn suggesties, geen zekerheden.</span>
        </div>
        {make.error && <ErrorState error={make.error} />}
      </div>
    </Panel>
  );
}

export function GrowthPanel() {
  return (
    <>
      <MonetizationPanel />
      <InsightPanel />
      <WeeklyPanel />
    </>
  );
}
