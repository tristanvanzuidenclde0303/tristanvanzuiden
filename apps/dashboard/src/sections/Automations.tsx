import { useState } from 'react';
import { AUTOMATION_NEVER, NIGHT_SHIFT_ALLOWED, NIGHT_SHIFT_NEVER, type AutomationDefinition, type AutomationRun, type AutomationTrigger, type MorningReport } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader, formatDate } from '../components/common';

/** Plain-language names for the tools a job may use. */
const TOOL_LABEL: Record<string, string> = {
  'graphify.query': 'Graphify vragen (lezen)',
  'content.draft': 'conceptpost schrijven',
  'video.prepare': 'videosuggesties schrijven',
};

/** Always visible: what a background job can never do. */
export function NeverPanel() {
  return (
    <section className="trading-rules night-rules" aria-label="Wat een automation nooit doet">
      <p>
        <strong>Standaard uit. Alleen concepten.</strong>
      </p>
      <div className="night-rules__cols">
        <div>
          <h3 className="night-rules__title tone-ok">Mag ’s nachts</h3>
          <ul>
            {NIGHT_SHIFT_ALLOWED.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="night-rules__title tone-danger">Nooit</h3>
          <ul>
            {AUTOMATION_NEVER.map((n) => (
              <li key={n.id}>
                <b>{n.label}</b>: {n.detail}
              </li>
            ))}
            {NIGHT_SHIFT_NEVER.map((n) => (
              <li key={n}>
                <b>{n}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="muted small">De app weigert elke andere tool voor een achtergrondtaak, en controleert bij het opstarten dat de toegestane tools geen goedkeuring nodig hebben.</p>
    </section>
  );
}

const DAYS = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const TRIGGER: Record<AutomationTrigger, string> = { schedule: 'gepland', catch_up: 'ingehaald', manual: 'handmatig' };
const DRAFT_TONE: Record<string, 'amber' | 'mint' | 'neutral'> = { draft: 'amber', open: 'mint', verwijderd: 'neutral' };
const DRAFT_LABEL: Record<string, string> = { draft: 'concept', open: 'behouden', verwijderd: 'weggegooid' };

const HIDDEN_KEY = 'sbos:automations-hidden';
const readHidden = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/**
 * Hide an automation you don't use from this page. Nothing is deleted and it can always come back.
 * Only a switched-off automation can be hidden, so nothing runs out of sight.
 */
function useHidden() {
  const [hidden, setHidden] = useState<string[]>(readHidden);
  const save = (next: string[]) => {
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {
      /* private mode: only for this visit */
    }
  };
  return { hidden, hide: (id: string) => save([...new Set([...hidden, id])]), show: (id: string) => save(hidden.filter((h) => h !== id)) };
}

export function Automations({ navigate }: SectionProps) {
  const { hidden, hide, show } = useHidden();
  const data = useApi(() => api.automations(), [], 15_000);
  const agents = useApi(() => api.agents(), []);
  const agentName = new Map<string, string>((Array.isArray(agents.data) ? agents.data : []).map((a) => [a.id, a.name]));
  const disableAgent = useAction(api.disableAgentAutomations);
  // Grouped per agent, in the order the agents first appear.
  const groups = new Map<string, AutomationDefinition[]>();
  // an automation that is switched on is never hidden, whatever was saved
  const isHidden = (a: AutomationDefinition) => !a.enabled && hidden.includes(a.id);
  for (const a of data.data?.automations ?? []) if (!isHidden(a)) groups.set(a.agentId, [...(groups.get(a.agentId) ?? []), a]);
  const hiddenList = (data.data?.automations ?? []).filter(isHidden);
  const scheduler = useAction(api.setScheduler);
  const stopAll = useAction(api.stopAllAutomations);
  const anyOn = !!data.data?.automations.some((a) => a.enabled) || !!data.data?.scheduler.enabled;
  const names = new Map(data.data?.automations.map((a) => [a.id, a.name]));
  const s = data.data?.scheduler;
  const open = data.data?.runs.flatMap((r) => r.drafts ?? []).filter((d) => d.status === 'draft').length ?? 0;
  return (
    <div className="stack">
      <SectionHeader
        title="Automations"
        intro="Taken die op vaste tijden concepten voor je klaarzetten. Alles staat standaard uit; jij beslist per concept of je het houdt."
      />
      <NeverPanel />
      {data.loading && <LoadingState />}
      {!!s?.problems?.length && (
        <p role="alert" className="text-rose">
          Automations staan geblokkeerd door de veiligheidscontrole: {s.problems.join(' ')}
        </p>
      )}
      {data.error && <ErrorState error={data.error} onRetry={data.reload} />}
      {s && (
        <Panel label="planner" title="Planner">
          <div className="row-between">
            <div className="stack-xs">
              <div className="chips">
                <Chip tone={s.running ? 'mint' : 'neutral'}>{s.running ? 'draait' : 'staat uit'}</Chip>
                {s.fromEnv && <Chip tone="cyan">aangezet via AUTOMATIONS_ENABLED</Chip>}
                {open > 0 && <Chip tone="amber">{open} concept(en) wachten op jou</Chip>}
              </div>
              <p className="muted small">
                {s.running
                  ? 'Taken die aan staan, lopen op hun tijd. Was je laptop of de app uit op dat moment, dan wordt de taak dezelfde dag één keer ingehaald.'
                  : 'Zolang de planner uit staat, lopen taken alleen als je op "Nu uitvoeren" klikt.'}
              </p>
            </div>
            <div className="row">
              {!s.fromEnv && (
                <Button variant={s.running ? undefined : 'primary'} disabled={scheduler.busy || !!s.problems?.length} onClick={async () => (await scheduler.run(!s.enabled)) && data.reload()}>
                  {s.enabled ? 'Planner uitzetten' : 'Planner aanzetten'}
                </Button>
              )}
              {anyOn && (
                <Button variant="danger" disabled={stopAll.busy} onClick={async () => (await stopAll.run()) && data.reload()}>
                  Alles uitzetten
                </Button>
              )}
            </div>
          </div>
          {s.fromEnv && <p className="muted small">De planner staat aan via AUTOMATIONS_ENABLED=true in .env. "Alles uitzetten" zet alle taken uit; zet die waarde op false om ook de planner zelf uit te zetten.</p>}
          {(scheduler.error ?? stopAll.error) && <ErrorState error={(scheduler.error ?? stopAll.error)!} />}
        </Panel>
      )}
      {disableAgent.error && <ErrorState error={disableAgent.error} />}
      {[...groups].map(([agentId, list]) => (
        <section key={agentId} className="agent-automations" aria-labelledby={`auto-${agentId}`}>
          <div className="row-between">
            <h2 id={`auto-${agentId}`} className="agent-automations__title">
              {agentName.get(agentId) ?? agentId} <span className="muted small">· {list.length} automation{list.length === 1 ? '' : 's'}, kosten op deze agent</span>
            </h2>
            {list.some((a) => a.enabled) && (
              <Button small variant="danger" disabled={disableAgent.busy} onClick={async () => (await disableAgent.run(agentId)) && data.reload()}>
                Alles van deze agent uit
              </Button>
            )}
          </div>
          <div className="card-grid">
            {list.map((a) => (
              <AutomationCard key={a.id} a={a} plannerOn={!!s?.running} runs={(data.data?.runs ?? []).filter((r) => r.automationId === a.id)} onChange={data.reload} onHide={() => hide(a.id)} />
            ))}
          </div>
        </section>
      ))}
      {hiddenList.length > 0 && (
        <details className="hidden-automations">
          <summary>Verborgen ({hiddenList.length})</summary>
          <ul className="plain-list">
            {hiddenList.map((a) => (
              <li key={a.id} className="row-between">
                <span>{a.name}</span>
                <Button small onClick={() => show(a.id)} aria-label={`${a.name} weer tonen`}>
                  Weer tonen
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Panel title="Recente runs">
        {data.data?.runs.length === 0 && <EmptyState title="Nog geen runs">Klik op “Nu uitvoeren” om een taak te proberen. Er ontstaan alleen concepten.</EmptyState>}
        <ul className="run-list">
          {data.data?.runs.map((r) => (
            <RunRow key={r.id} run={r} name={names.get(r.automationId) ?? r.automationId} onChange={data.reload} navigate={navigate} />
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function AutomationCard({ a, plannerOn, runs, onChange, onHide }: { a: AutomationDefinition; plannerOn: boolean; runs: AutomationRun[]; onChange: () => void; onHide: () => void }) {
  const run = useAction(api.runAutomation);
  const toggle = useAction(api.setAutomationEnabled);
  return (
    <Panel title={a.name} actions={<Chip tone={a.enabled ? 'mint' : 'neutral'}>{a.enabled ? 'ingepland' : 'uit'}</Chip>}>
      <div className="stack-s">
        <p>{a.description}</p>
        <div className="chips">
          <Chip tone="cyan">
            {a.schedule.weekdays ? a.schedule.weekdays.map((d) => DAYS[d]).join(', ') : 'dagelijks'} {a.schedule.time}
          </Chip>
          <Chip tone="amber">alleen concepten</Chip>
          {a.running && <Chip tone="blue">draait nu</Chip>}
          {a.lastStatus === 'error' && <Chip tone="rose">laatste run mislukt</Chip>}
        </div>
        {!!a.errorStreak && a.errorStreak > 1 && (
          <p className="small tone-danger" role="status">
            {a.errorStreak} mislukte runs op rij. Bij de limiet (onder Kosten) gaat hij vanzelf uit.
          </p>
        )}
        <dl className="run__plan small">
          <dt>Mag gebruiken</dt>
          <dd>{a.tools.length ? a.tools.map((t) => TOOL_LABEL[t] ?? t).join(', ') : a.sends ? 'alleen lezen (zie hieronder) en een conceptnotitie maken' : 'alleen je eigen gegevens lezen en een conceptnotitie maken'}</dd>
          <dt>Bronnen</dt>
          <dd>{a.sources?.join(', ') ?? '—'}</dd>
          <dt>Verwachte kosten</dt>
          <dd>{a.expectedCost ?? '—'}</dd>
          <dt>Wat het verstuurt</dt>
          <dd>{a.sends ?? 'Niets: werkt alleen met je eigen gegevens op deze computer.'}</dd>
          <dt>Volgende keer</dt>
          <dd>{a.enabled ? (plannerOn ? (a.nextRunAt ? formatDate(a.nextRunAt) : '—') : 'pas als de planner aan staat') : 'niet ingepland'}</dd>
          {a.lastRunAt && (
            <>
              <dt>Laatst</dt>
              <dd>{formatDate(a.lastRunAt)}</dd>
            </>
          )}
        </dl>
        <div className="row">
          <Button small variant="primary" disabled={run.busy || a.running} onClick={async () => (await run.run(a.id)) && onChange()}>
            Nu uitvoeren
          </Button>
          <Button small onClick={async () => (await toggle.run(a.id, !a.enabled)) && onChange()}>
            {a.enabled ? 'Uitzetten' : 'Inplannen'}
          </Button>
          <Button
            small
            disabled={a.enabled}
            onClick={onHide}
            aria-label={`Verberg ${a.name}`}
            title={a.enabled ? 'Zet hem eerst uit; een automation die aan staat blijft altijd zichtbaar' : 'Verbergen van deze pagina. Er wordt niets verwijderd; je haalt hem terug onder "Verborgen".'}
          >
            Verbergen
          </Button>
        </div>
        {runs.length > 0 && (
          <details className="section-head__more">
            <summary>Runlog ({runs.length})</summary>
            <ul className="plain-list small">
              {runs.slice(0, 8).map((r) => (
                <li key={r.id}>
                  <span className="mono muted">{formatDate(r.startedAt)}</span> {r.status === 'ok' ? 'klaar' : r.status === 'error' ? 'mislukt' : 'bezig'}
                  {r.costUsd ? ` · $${r.costUsd.toFixed(3)}` : ''} · {r.error ?? r.summary}
                </li>
              ))}
            </ul>
          </details>
        )}
        {a.configurable?.includes('topics') && <TopicsForm a={a} onSaved={onChange} />}
        {(run.error ?? toggle.error) && <ErrorState error={(run.error ?? toggle.error)!} />}
      </div>
    </Panel>
  );
}

function RunRow({ run, name, onChange, navigate }: { run: AutomationRun; name: string; onChange: () => void; navigate: SectionProps['navigate'] }) {
  const decide = useAction(api.decideAutomationDraft);
  return (
    <li className="run-list__item">
      <div className="row-between">
        <span>
          <b>{name}</b> <span className="muted">{run.summary || run.error}</span>
        </span>
        <span className="chips">
          <Chip tone={run.status === 'ok' ? 'mint' : run.status === 'error' ? 'rose' : 'cyan'}>{run.status === 'ok' ? 'klaar' : run.status === 'error' ? 'mislukt' : 'bezig'}</Chip>
          {run.trigger && <Chip>{TRIGGER[run.trigger]}</Chip>}
          <span className="mono muted small">{formatDate(run.startedAt)}</span>
        </span>
      </div>
      {!!run.drafts?.length && (
        <ul className="mini-list">
          {run.drafts.map((d) => (
            <li key={d.id} className="row-between">
              <button type="button" className="link-btn" onClick={() => navigate(d.section, d.id)}>
                {d.title}
              </button>
              <span className="row">
                <Chip tone={DRAFT_TONE[d.status ?? 'draft'] ?? 'neutral'}>{DRAFT_LABEL[d.status ?? 'draft'] ?? d.status}</Chip>
                {d.section === 'brain' && d.status === 'draft' && (
                  <>
                    <Button small variant="approve" onClick={async () => (await decide.run(run.id, d.id, true)) && onChange()}>
                      Behouden
                    </Button>
                    <Button small variant="danger" onClick={async () => (await decide.run(run.id, d.id, false)) && onChange()}>
                      Weggooien
                    </Button>
                  </>
                )}
                {d.section === 'content' && d.status === 'draft' && <span className="muted small">beoordelen in Content Studio</span>}
              </span>
              {!!d.proposals?.length && <Proposals questions={d.proposals} navigate={navigate} />}
            </li>
          ))}
        </ul>
      )}
      {decide.error && <ErrorState error={decide.error} />}
    </li>
  );
}

/** Scheduled research only proposes: you send a question to the Approval Center yourself, where the search still waits for you. */
function Proposals({ questions, navigate }: { questions: string[]; navigate: SectionProps['navigate'] }) {
  const ask = useAction(api.askResearch);
  const [sent, setSent] = useState<Record<number, boolean>>({});
  return (
    <ul className="plain-list proposals" aria-label="Voorgestelde onderzoeksvragen">
      {questions.map((q, i) => (
        <li key={i} className="row-between">
          <span className="small">{q}</span>
          {sent[i] ? (
            <Button small onClick={() => navigate('approvals')}>
              Naar goedkeuringen
            </Button>
          ) : (
            <Button small disabled={ask.busy} onClick={async () => (await ask.run({ question: q, purpose: 'general' })) && setSent({ ...sent, [i]: true })}>
              Ter goedkeuring aanbieden
            </Button>
          )}
        </li>
      ))}
      <li className="muted small">Er wordt pas gezocht (en betaald) als jij de zoekopdracht in de Approval Center goedkeurt.</li>
      {ask.error && <ErrorState error={ask.error} />}
    </ul>
  );
}

function TopicsForm({ a, onSaved }: { a: AutomationDefinition; onSaved: () => void }) {
  const [text, setText] = useState((a.settings?.topics ?? []).join('\n'));
  const save = useAction(api.setAutomationSettings);
  const topics = text
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean);
  return (
    <form
      className="stack-xs"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await save.run(a.id, { topics })) onSaved();
      }}
    >
      <label className="small" htmlFor={`topics-${a.id}`}>
        Onderwerpen (één per regel, maximaal 5; leeg = je actieve projecten)
      </label>
      <textarea id={`topics-${a.id}`} className="ui-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row">
        <Button small type="submit" disabled={save.busy || topics.length > 5 || topics.some((t) => t.length < 2 || t.length > 120)}>
          Onderwerpen opslaan
        </Button>
        {topics.length > 5 && <span className="small text-rose">Maximaal 5 onderwerpen.</span>}
      </div>
      {save.error && <ErrorState error={save.error} />}
    </form>
  );
}

/** What happened since yesterday evening: runs, agents, drafts, videos, errors, approvals and costs. */
export function MorningReportPanel({ version, navigate }: { version: string; navigate: SectionProps['navigate'] }) {
  const r = useApi(() => api.morningReport(), [version]);
  const d: MorningReport | undefined = r.data && Array.isArray(r.data.runs) ? r.data : undefined;
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!d) return r.loading ? <LoadingState /> : null;
  const failed = d.runs.filter((x) => x.status === 'error').length;
  return (
    <Panel label={`sinds ${formatDate(d.since)}`} title="Ochtendrapport">
      <div className="stack-s">
        {d.paused && (
          <p className="notice notice--warn small" role="status">
            Alles staat op pauze{d.pausedAt ? ` sinds ${formatDate(d.pausedAt)}` : ''}: geen modelaanroepen, geen nieuwe automations en geen externe acties.
            {d.rendersRunning > 0 ? ` ${d.rendersRunning} render(s) lopen nog en mogen afmaken; annuleren kan in Video Studio.` : ' Er loopt niets meer.'}
          </p>
        )}
        <dl className="report-grid">
          <div>
            <dt>Runs</dt>
            <dd>
              {d.runs.length}
              {failed > 0 && <span className="tone-danger"> · {failed} mislukt</span>}
            </dd>
          </div>
          <div>
            <dt>Concepten</dt>
            <dd>{d.drafts.length}</dd>
          </div>
          <div>
            <dt>Video’s klaar</dt>
            <dd>{d.videosReady.length}</dd>
          </div>
          <div>
            <dt>Goedkeuringen</dt>
            <dd>{d.approvalsPending}</dd>
          </div>
          <div>
            <dt>API-kosten</dt>
            <dd>
              ${d.costUsd.toFixed(2)}
              {!d.costKnown && <span className="muted small"> (deels onbekend)</span>}
            </dd>
          </div>
          <div>
            <dt>Renders bezig</dt>
            <dd>{d.rendersRunning}</dd>
          </div>
        </dl>
        {d.runs.length === 0 ? (
          <p className="muted small">Vannacht is er niets gedraaid{d.scheduler.running ? '.' : ': de planner staat uit.'}</p>
        ) : (
          <ul className="plain-list small">
            {d.runs.map((x) => (
              <li key={x.id}>
                <b>{x.name}</b> <span className="muted">({x.agentId})</span> · {x.status === 'ok' ? `${x.drafts} concept(en)` : x.status === 'error' ? <span className="tone-danger">mislukt</span> : 'bezig'}
                {x.sources.length > 0 && <span className="muted"> · bronnen: {x.sources.join(', ')}</span>}
              </li>
            ))}
          </ul>
        )}
        {d.videosReady.length > 0 && (
          <p className="small">
            Klaar om zelf te publiceren of goedgekeurd: {d.videosReady.map((v) => v.name).join(', ')}.{' '}
            <button type="button" className="link-btn" onClick={() => navigate('video')}>
              Naar Video Studio
            </button>
          </p>
        )}
        {d.errors.length > 0 && (
          <div>
            <h3 className="facts__title tone-danger">Fouten</h3>
            <ul className="plain-list small">
              {d.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        {d.approvalsPending > 0 && (
          <Button small onClick={() => navigate('approvals')}>
            {d.approvalsPending} goedkeuring(en) bekijken
          </Button>
        )}
      </div>
    </Panel>
  );
}
