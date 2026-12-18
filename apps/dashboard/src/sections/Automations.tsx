import { AUTOMATION_NEVER, type AutomationDefinition, type AutomationRun, type AutomationTrigger } from '@sbos/types';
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
function NeverPanel() {
  return (
    <section className="trading-rules" aria-label="Wat een automation nooit doet">
      <p>
        <strong>Automations staan standaard uit en maken alleen concepten.</strong> Een achtergrondtaak doet nooit:
      </p>
      <ul>
        {AUTOMATION_NEVER.map((n) => (
          <li key={n.id}>
            <b>{n.label}</b>: {n.detail}
          </li>
        ))}
      </ul>
      <p className="muted small">De app weigert elke andere tool voor een achtergrondtaak, en controleert bij het opstarten dat de toegestane tools geen goedkeuring nodig hebben.</p>
    </section>
  );
}

const DAYS = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const TRIGGER: Record<AutomationTrigger, string> = { schedule: 'gepland', catch_up: 'ingehaald', manual: 'handmatig' };
const DRAFT_TONE: Record<string, 'amber' | 'mint' | 'neutral'> = { draft: 'amber', open: 'mint', verwijderd: 'neutral' };
const DRAFT_LABEL: Record<string, string> = { draft: 'concept', open: 'behouden', verwijderd: 'weggegooid' };

export function Automations({ navigate }: SectionProps) {
  const data = useApi(() => api.automations(), [], 15_000);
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
        intro="Achtergrondtaken die op vaste tijden concepten voor je klaarzetten: een briefing, een weekplanning, contentideeën, conceptposts. Alles staat standaard uit. Jij zet een taak aan en beslist per concept of je het houdt."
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
      <div className="card-grid">
        {data.data?.automations.map((a) => <AutomationCard key={a.id} a={a} plannerOn={!!s?.running} onChange={data.reload} />)}
      </div>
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

function AutomationCard({ a, plannerOn, onChange }: { a: AutomationDefinition; plannerOn: boolean; onChange: () => void }) {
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
        </div>
        <dl className="run__plan small">
          <dt>Mag gebruiken</dt>
          <dd>{a.tools.length ? a.tools.map((t) => TOOL_LABEL[t] ?? t).join(', ') : 'alleen je eigen gegevens lezen en een conceptnotitie maken'}</dd>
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
        </div>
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
            </li>
          ))}
        </ul>
      )}
      {decide.error && <ErrorState error={decide.error} />}
    </li>
  );
}
