import type { JobSummary } from '@sbos/types';
import { Button, ConnectionBadge, ErrorState, LoadingState, OriginBadge, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import { AgentTile, Progress } from './AgentCard';
import { TodayCard } from '../planning/TodayCard';
import { AgendaCard } from '../home/AgendaCard';
import { JOB_STATUS, PRIORITY, usageLine, money, when } from './labels';
import '../home/home.css';
import './company.css';

/** The company at a glance. Every number comes from the queue, approvals, connections and usage ledger. */
export function CompanyOverview({ mode, status, navigate }: SectionProps) {
  const o = useApi(() => api.company(), [mode], 4000);
  const data = o.data;
  const names = new Map(data?.agents.map((a) => [a.id, a.name]));

  const JobList = ({ jobs, empty }: { jobs: JobSummary[]; empty: string }) =>
    jobs.length === 0 ? (
      <p className="muted small">{empty}</p>
    ) : (
      <ul className="job-mini">
        {jobs.slice(0, 6).map((j) => (
          <li key={j.id} className={`sig--${JOB_STATUS[j.status].signal}`}>
            <button type="button" className="job-mini__row" onClick={() => navigate('queue', j.id)}>
              <span className="sig-dot" aria-hidden="true" />
              <span className="job-mini__title">{j.title}</span>
              <span className="job-mini__meta small">
                {names.get(j.agentId)} · {j.status === 'scheduled' ? when(j.scheduledFor) : PRIORITY[j.priority].label}
              </span>
              {(j.status === 'running' || j.status === 'awaiting_approval') && <Progress value={j.progress} />}
            </button>
          </li>
        ))}
      </ul>
    );

  const active = data?.agents.filter((a) => a.status === 'working' || a.status === 'waiting').length ?? 0;

  return (
    <div className="company">
      <SectionHeader
        title="Company Overview"
        intro="Je AI-bedrijf in één oogopslag: wie werkt, wat in de wachtrij staat en wat op jou wacht. Niets gebeurt zonder jouw plan of goedkeuring."
        actions={
          <>
            <Button variant="primary" onClick={() => navigate('command')}>
              Naar Brain View
            </Button>
            <Button onClick={() => navigate('queue')}>Task Queue</Button>
          </>
        }
      />
      {o.loading && <LoadingState label="Bedrijf laden" />}
      {o.error && !data && <ErrorState error={o.error} onRetry={o.reload} />}
      {o.stale && <StaleNotice updatedAt={o.updatedAt} onRetry={o.reload} />}

      {data && (
        <>
          <ul className="kpis" aria-label="Kerncijfers">
            <li className={`kpi sig--${active ? 'violet' : 'silver'}`}>
              <span className="kpi__value">{active}</span>
              <span className="kpi__label">actieve agents</span>
            </li>
            <li className={`kpi sig--${data.running.length ? 'violet' : 'silver'}`}>
              <span className="kpi__value">{data.running.length + data.queued.length}</span>
              <span className="kpi__label">bezig of in wachtrij</span>
            </li>
            <li className="kpi sig--teal">
              <span className="kpi__value">{data.scheduled.length}</span>
              <span className="kpi__label">gepland</span>
            </li>
            <li className={`kpi sig--${data.approvalsPending ? 'gold' : 'silver'}`}>
              <button type="button" className="kpi__btn" onClick={() => navigate('approvals')}>
                <span className="kpi__value">{data.approvalsPending}</span>
                <span className="kpi__label">wachten op goedkeuring</span>
              </button>
            </li>
            <li className={`kpi sig--${data.usage.overBudget ? 'rose' : 'teal'}`}>
              <span className="kpi__value">{money(data.usage.today.costUsd)}</span>
              <span className="kpi__label">modelkosten vandaag{data.usage.dailyBudgetUsd ? ` van ${money(data.usage.dailyBudgetUsd)}` : ''}</span>
            </li>
          </ul>

          {!data.runnerOn && (
            <p className="app-notice" role="status">
              De wachtrij staat stil: er starten geen nieuwe opdrachten. Zet hem aan in Task Queue.
            </p>
          )}

          <div className="company__grid">
            <section className="glass company__agents" aria-labelledby="co-agents">
              <h2 id="co-agents" className="home__heading">
                Agents
              </h2>
              <ul className="agent-grid">
                {data.agents.map((a) => (
                  <li key={a.id}>
                    <AgentTile agent={a} href={`#/agents/${a.id}`} />
                  </li>
                ))}
              </ul>
            </section>

            <section className="glass" aria-labelledby="co-running">
              <h2 id="co-running" className="home__heading">
                In uitvoering
              </h2>
              <JobList jobs={[...data.running, ...data.awaiting, ...data.queued]} empty="Geen opdrachten bezig. Geef Jarvis een opdracht in het Command Center." />
              <h2 className="home__heading company__sub">Gepland</h2>
              <JobList jobs={data.scheduled} empty="Niets gepland." />
            </section>

            <section className="glass" aria-labelledby="co-recent">
              <h2 id="co-recent" className="home__heading">
                Recente resultaten
              </h2>
              {data.recent.length === 0 ? (
                <p className="muted small">Nog geen afgeronde opdrachten deze week.</p>
              ) : (
                <ul className="result-list">
                  {data.recent.map((r) => (
                    <li key={r.id} className={`sig--${JOB_STATUS[r.status].signal}`}>
                      <button type="button" className="link-button" onClick={() => navigate('queue', r.id)}>
                        {r.title}
                      </button>
                      <span className="small muted">
                        {' '}
                        · {names.get(r.agentId)} · {JOB_STATUS[r.status].label}
                      </span>
                      {r.origin && <OriginBadge origin={r.origin} />}
                      {r.summary && <p className="small">{r.summary}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="glass" aria-labelledby="co-warn">
              <h2 id="co-warn" className="home__heading">
                Fouten en waarschuwingen
              </h2>
              {data.warnings.length === 0 ? (
                <p className="muted small">Geen fouten of waarschuwingen.</p>
              ) : (
                <ul className="warn-list">
                  {data.warnings.map((w, i) => (
                    <li key={i} className={`sig--${w.level === 'error' ? 'rose' : w.level === 'info' ? 'teal' : 'gold'}`}>
                      <span className="sig-dot" aria-hidden="true" />
                      <span className="small">{w.text}</span>
                      {w.link && (
                        <button type="button" className="link-button small" onClick={() => navigate(w.link!.section as Parameters<typeof navigate>[0], w.link!.id)}>
                          {w.link.label}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="glass" aria-labelledby="co-system">
              <h2 id="co-system" className="home__heading">
                Systeemstatus
              </h2>
              <ul className="side-list">
                {status.data?.providers.map((p) => (
                  <li key={p.provider} className="side-list__row">
                    <span>{p.provider}</span>
                    <ConnectionBadge state={p.state} stale={p.stale} />
                  </li>
                ))}
              </ul>
            </section>

            <section className="glass" aria-labelledby="co-usage">
              <h2 id="co-usage" className="home__heading">
                Kosten en gebruik
              </h2>
              <p className="small">
                <strong>Vandaag:</strong> {usageLine(data.usage.today)}
              </p>
              <p className="small">
                <strong>Deze maand:</strong> {usageLine(data.usage.month)}
                {data.usage.monthlyBudgetUsd ? ` (budget ${money(data.usage.monthlyBudgetUsd)})` : ''}
              </p>
              {data.usage.byAgent.length > 0 && (
                <ul className="side-list small">
                  {data.usage.byAgent.map((b) => (
                    <li key={b.agentId} className="side-list__row">
                      <span>{b.agentId === 'other' ? 'Studio’s en overig' : names.get(b.agentId)}</span>
                      <span className="mono">{money(b.usage.costUsd)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {!data.usage.dailyBudgetUsd && !data.usage.monthlyBudgetUsd && <p className="muted small">Geen budget ingesteld. Stel onder Kosten een grens in.</p>}
              <p className="muted small">{data.usage.priceNote}</p>
            </section>

            <section className="glass" aria-labelledby="co-goals">
              <h2 id="co-goals" className="home__heading">
                Doelen en voortgang
              </h2>
              {data.goals.length === 0 ? (
                <p className="muted small">Nog geen doelen. Maak er een in Second Brain met type Doel en koppel er taken aan.</p>
              ) : (
                <ul className="side-list">
                  {data.goals.map((g) => (
                    <li key={g.id}>
                      <a href={`#/brain/${encodeURIComponent(g.id)}`}>{g.title}</a>
                      {g.total ? (
                        <>
                          <span className="small muted">
                            {' '}
                            · {g.done} van {g.total} taken klaar
                          </span>
                          <Progress value={Math.round(((g.done ?? 0) / g.total) * 100)} />
                        </>
                      ) : (
                        <span className="small muted"> · nog geen gekoppelde taken</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <TodayCard />
            <AgendaCard />
          </div>
        </>
      )}
    </div>
  );
}
