import { useCallback } from 'react';
import type { AgentState, Job, UsageOverview } from '@sbos/types';
import { api } from '../api';
import { useAction } from '../useApi';
import { money } from './labels';

/** The numbers on top of the Agents page, and the three buttons you need most. Everything comes from the API. */
export function DeckStats({ agents, jobs, usage, onChanged, onNew }: { agents: AgentState[]; jobs: Job[] | undefined; usage: UsageOverview | undefined; onChanged: () => void; onNew: () => void }) {
  const active = agents.filter((a) => a.status === 'working').length;
  const waitingJobs = jobs ? jobs.filter((j) => ['queued', 'scheduled', 'awaiting_approval', 'paused'].includes(j.status)).length : undefined;
  const errors = agents.filter((a) => a.status === 'error').length;
  const cost = usage?.today.costUsd;
  const paused = usage?.settings.paused ?? false;
  const toggle = useAction(useCallback(() => api.setPaused(!paused), [paused]));

  return (
    <section className="deck" aria-label="Overzicht van je team">
      <dl className="deck__stats">
        <div className={`deck__stat ${active ? 'is-ai' : ''}`}>
          <dt>Actief</dt>
          <dd>{active}</dd>
        </div>
        <div className={`deck__stat ${waitingJobs ? 'is-activity' : ''}`}>
          <dt>Wachtende taken</dt>
          <dd>{waitingJobs ?? '–'}</dd>
        </div>
        <div className={`deck__stat ${errors ? 'is-danger' : ''}`}>
          <dt>Fouten</dt>
          <dd>{errors}</dd>
        </div>
        <div className="deck__stat">
          <dt>API-kosten vandaag</dt>
          <dd>{usage ? (cost === undefined ? 'onbekend' : money(cost)) : '–'}</dd>
        </div>
      </dl>
      <div className="deck__actions">
        <button
          type="button"
          className={`ui-btn ${paused ? 'ui-btn--primary' : ''}`}
          aria-pressed={paused}
          disabled={toggle.busy || !usage}
          onClick={async () => {
            if (await toggle.run()) onChanged();
          }}
          title={paused ? 'Alles hervatten' : 'Geen modelaanroepen, geen nieuwe opdrachten, geen automations en geen externe acties'}
        >
          {paused ? '▶ Hervatten' : '❚❚ Alles pauzeren'}
        </button>
        <a className="ui-btn" href="#/nightshift">
          ☾ Night Shift
        </a>
        <button type="button" className="ui-btn ui-btn--primary" onClick={onNew}>
          + Nieuwe opdracht
        </button>
      </div>
      {paused && (
        <p className="deck__paused" role="status">
          Alles staat op pauze: er gaan geen modelaanroepen, automations of externe acties uit tot je op Hervatten klikt.
        </p>
      )}
      {toggle.error && (
        <p role="alert" className="small sig-text--rose">
          {toggle.error}
        </p>
      )}
    </section>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

/** What really happened, newest first: the log lines of the latest tasks. Nothing is made up. */
export function ActivityStream({ jobs, agents, error }: { jobs: Job[] | undefined; agents: AgentState[]; error?: boolean }) {
  const name = (by: string) => agents.find((a) => a.id === by)?.name ?? (by === 'jij' ? 'Jij' : by === 'systeem' ? 'Systeem' : by);
  const events = (jobs ?? [])
    .flatMap((j) => j.log.map((l) => ({ ...l, job: j.title, agentId: j.agentId })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 12);
  return (
    <section className="activity" aria-labelledby="activity-title">
      <h2 id="activity-title" className="activity__title">
        Live activiteit
      </h2>
      {error && !jobs ? (
        <p className="small sig-text--rose">De activiteit kon niet geladen worden.</p>
      ) : !jobs ? (
        <p className="small muted">Laden…</p>
      ) : events.length === 0 ? (
        <p className="activity__empty">Alle agents zijn in rust. Geef Jarvis een opdracht.</p>
      ) : (
        <ol className="activity__list" aria-live="polite">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} className={`activity__row activity__row--${e.level ?? 'info'}`} data-agent={e.agentId}>
              <time className="activity__time" dateTime={e.at}>
                {time(e.at)}
              </time>
              <span className="activity__who">{name(e.by)}</span>
              <span className="activity__text">{e.text}</span>
              <span className="activity__job">{e.job}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
