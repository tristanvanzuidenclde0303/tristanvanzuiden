import { useState, type FormEvent } from 'react';
import { AGENT_IDS, JOB_PRIORITIES, type AgentId, type AgentState, type Job, type JobPriority } from '@sbos/types';
import { Button, ErrorState, LoadingState, OriginBadge, RiskBadge, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { useHashItem } from '../hashItem';
import { SectionHeader } from '../components/common';
import { Progress } from './AgentCard';
import { FinalReport } from './FinalReport';
import { JOB_STATUS, PRIORITY, usageLine, when } from './labels';
import '../home/home.css';
import './company.css';

const FILTERS = [
  { id: 'open', label: 'Open', match: (j: Job) => !['completed', 'failed', 'cancelled'].includes(j.status) },
  { id: 'waiting', label: 'Wacht op jou', match: (j: Job) => j.status === 'awaiting_approval' || j.status === 'draft' || j.status === 'blocked' },
  { id: 'done', label: 'Afgerond', match: (j: Job) => ['completed', 'failed', 'cancelled'].includes(j.status) },
  { id: 'all', label: 'Alles', match: () => true },
] as const;

/** Local "yyyy-mm-ddThh:mm" from a datetime-local field → ISO with offset. */
const toIso = (local: string) => (local ? new Date(local).toISOString() : undefined);

export function TaskQueue({ mode, navigate }: SectionProps) {
  const jobs = useApi(() => api.jobs({ limit: 300 }), [mode], 3000);
  const agents = useApi(() => api.agents(), [mode], 15_000);
  const company = useApi(() => api.company(), [mode], 10_000);
  const selected = useHashItem();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('open');
  const names = new Map(agents.data?.map((a) => [a.id, a.name]));
  const top = jobs.data?.filter((j) => !j.parentId) ?? [];
  const visible = top.filter(FILTERS.find((f) => f.id === filter)!.match).sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
  const runner = useAction((on: boolean) => api.setRunner(on));
  const runnerOn = company.data?.runnerOn ?? true;

  return (
    <div className="company">
      <SectionHeader
        title="Task Queue"
        intro="Jarvis zet opdrachten hier neer, wijst ze toe aan een agent en voert ze stap voor stap uit. Een concept start pas als jij op Starten drukt. Stappen die iets naar buiten sturen of wijzigen, wachten in het Approval Center."
        actions={
          <Button
            onClick={async () => {
              await runner.run(!runnerOn);
              company.reload();
            }}
            disabled={runner.busy || !company.data}
            title="Zet de wachtrij stil: er starten dan geen nieuwe opdrachten (een stap die al loopt, maakt zich af)"
          >
            {runnerOn ? 'Wachtrij stilzetten' : 'Wachtrij aanzetten'}
          </Button>
        }
      />
      {!runnerOn && (
        <p className="app-notice" role="status">
          De wachtrij staat stil. Opdrachten blijven staan tot je hem weer aanzet.
        </p>
      )}

      <NewJob agents={agents.data} onCreated={(j) => (jobs.reload(), navigate('queue', j.id))} />

      <div className="queue-layout">
        <section className="glass" aria-labelledby="q-list">
          <div className="queue-head">
            <h2 id="q-list" className="home__heading">
              Opdrachten
            </h2>
            <div className="seg" role="group" aria-label="Filter">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" className={`seg__btn ${filter === f.id ? 'is-on' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label} <span className="mono small">{top.filter(f.match).length}</span>
                </button>
              ))}
            </div>
          </div>
          {jobs.loading && <LoadingState />}
          {jobs.error && !jobs.data && <ErrorState error={jobs.error} onRetry={jobs.reload} />}
          {jobs.stale && <StaleNotice updatedAt={jobs.updatedAt} onRetry={jobs.reload} />}
          {jobs.data && visible.length === 0 && <p className="muted small">Hier staat niets. Geef hierboven een opdracht, of vanuit het Command Center met "In wachtrij zetten".</p>}
          <ul className="job-list">
            {visible.map((j) => (
              <li key={j.id} className={`sig--${JOB_STATUS[j.status].signal} ${j.id === selected ? 'is-current' : ''}`}>
                <a className="job-row" href={`#/queue/${j.id}`} aria-current={j.id === selected ? 'true' : undefined}>
                  <span className="sig-dot" aria-hidden="true" />
                  <span className="job-row__title">{j.title}</span>
                  <span className="job-row__meta small">
                    {names.get(j.agentId) ?? j.agentId} · {JOB_STATUS[j.status].label} · <span className={`sig-text--${PRIORITY[j.priority].signal}`}>{PRIORITY[j.priority].label}</span>
                    {j.status === 'scheduled' && ` · ${when(j.scheduledFor)}`}
                    {j.childIds.length > 0 && ` · ${j.childIds.length} deeltaken`}
                  </span>
                  {['running', 'awaiting_approval', 'paused'].includes(j.status) && <Progress value={j.progress} />}
                </a>
              </li>
            ))}
          </ul>
        </section>

        {selected ? <JobDetail key={selected} id={selected} agents={agents.data} onChanged={jobs.reload} navigate={navigate} /> : <p className="muted small queue-hint">Kies een opdracht om de stappen, het plan en het logboek te zien.</p>}
      </div>
    </div>
  );
}

function rank(j: Job) {
  return ['running', 'awaiting_approval', 'blocked', 'draft', 'queued', 'paused', 'scheduled'].indexOf(j.status) + 1 || 99;
}

function NewJob({ agents, onCreated }: { agents?: AgentState[]; onCreated: (j: Job) => void }) {
  const [text, setText] = useState('');
  const [agentId, setAgentId] = useState<AgentId | ''>('');
  const [priority, setPriority] = useState<JobPriority>('normal');
  const [at, setAt] = useState('');
  const create = useAction((start: boolean) => api.createJob({ text: text.trim(), agentId: agentId || undefined, priority, scheduledFor: toIso(at), start }));
  const submit = async (e: FormEvent, start = false) => {
    e.preventDefault();
    if (text.trim().length < 2) return;
    const job = await create.run(start);
    if (job) {
      setText('');
      setAt('');
      onCreated(job);
    }
  };
  return (
    <form className="glass new-job" onSubmit={(e) => void submit(e)} aria-label="Nieuwe opdracht">
      <label className="sr-only" htmlFor="job-text">
        Opdracht
      </label>
      <input id="job-text" className="ui-input" placeholder="Nieuwe opdracht voor Jarvis, bijvoorbeeld: Schrijf drie LinkedIn-posts over de lancering" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      <div className="new-job__row">
        <label className="small">
          Agent
          <select className="ui-select" value={agentId} onChange={(e) => setAgentId(e.target.value as AgentId | '')}>
            <option value="">Jarvis kiest</option>
            {AGENT_IDS.filter((a) => a !== 'jarvis' && a !== 'approval').map((a) => (
              <option key={a} value={a}>
                {agents?.find((x) => x.id === a)?.name ?? a}
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Prioriteit
          <select className="ui-select" value={priority} onChange={(e) => setPriority(e.target.value as JobPriority)}>
            {JOB_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].label}
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Inplannen (optioneel)
          <input type="datetime-local" className="ui-input" value={at} onChange={(e) => setAt(e.target.value)} />
        </label>
        <Button type="submit" disabled={create.busy || text.trim().length < 2}>
          Plan maken
        </Button>
        <Button variant="primary" disabled={create.busy || text.trim().length < 2} onClick={(e) => void submit(e as unknown as FormEvent, true)}>
          Plan maken en in wachtrij
        </Button>
      </div>
      {create.error && <ErrorState error={create.error} />}
    </form>
  );
}

function JobDetail({ id, agents, onChanged, navigate }: { id: string; agents?: AgentState[]; onChanged: () => void; navigate: SectionProps['navigate'] }) {
  const detail = useApi(() => api.job(id), [id], 2000);
  const act = useAction((a: 'start' | 'pause' | 'resume' | 'cancel') => api.jobAction(id, a));
  const patch = useAction((p: { priority?: JobPriority; agentId?: AgentId; scheduledFor?: string | null }) => api.updateJob(id, p));
  const split = useAction((parts: { text: string }[]) => api.splitJob(id, parts));
  const [parts, setParts] = useState('');
  const job = detail.data?.job;
  const name = (a: string) => agents?.find((x) => x.id === a)?.name ?? a;
  const done = job ? ['completed', 'failed', 'cancelled'].includes(job.status) : true;
  const after = async (p: Promise<unknown>) => {
    await p;
    detail.reload();
    onChanged();
  };

  if (detail.error && !job) return <ErrorState error={detail.error} onRetry={detail.reload} />;
  if (!job) return <LoadingState />;
  const s = JOB_STATUS[job.status];
  const waiting = job.steps.find((st) => st.status === 'awaiting_approval');

  return (
    <article className={`glass job-detail sig--${s.signal}`} aria-labelledby="job-title">
      <header className="agent-detail__head">
        <div>
          <h2 id="job-title" className="agent-detail__name">
            {job.title}
          </h2>
          <p className="small muted">
            {name(job.agentId)} · {job.intent?.label ?? 'opdracht'} · aangemaakt {when(job.createdAt)} door {job.source === 'voice' ? 'spraak' : job.source === 'jarvis' ? 'Jarvis' : job.source === 'automation' ? 'een automation' : 'jou'}
          </p>
        </div>
        <span className="sig-pill">
          <span className="sig-dot" aria-hidden="true" /> {s.label}
        </span>
      </header>

      {job.parentId && (
        <p className="small">
          Deeltaak van{' '}
          <a href={`#/queue/${job.parentId}`} className="link-button">
            de hoofdopdracht
          </a>
          .
        </p>
      )}
      {job.blocked && (
        <p className="run__blocked" role="alert">
          {job.blocked}
        </p>
      )}
      {waiting && (
        <p className="app-notice" role="status">
          Stap "{waiting.label}" wacht op jouw goedkeuring.{' '}
          <button type="button" className="link-button" onClick={() => navigate('approvals', waiting.approvalId)}>
            Naar Approval Center
          </button>
        </p>
      )}

      <div className="inline-actions">
        {job.status === 'draft' && (
          <Button variant="primary" disabled={act.busy} onClick={() => void after(act.run('start'))}>
            {job.scheduledFor ? 'Inplannen' : 'Starten'}
          </Button>
        )}
        {['queued', 'scheduled', 'running', 'awaiting_approval'].includes(job.status) && (
          <Button disabled={act.busy} onClick={() => void after(act.run('pause'))}>
            Pauzeren
          </Button>
        )}
        {job.status === 'paused' && (
          <Button variant="primary" disabled={act.busy} onClick={() => void after(act.run('resume'))}>
            Hervatten
          </Button>
        )}
        {!done && (
          <Button disabled={act.busy} onClick={() => void after(act.run('cancel'))}>
            Annuleren
          </Button>
        )}
      </div>
      {act.error && <ErrorState error={act.error} />}

      {!done && (
        <div className="new-job__row">
          <label className="small">
            Prioriteit
            <select className="ui-select" value={job.priority} onChange={(e) => void after(patch.run({ priority: e.target.value as JobPriority }))}>
              {JOB_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY[p].label}
                </option>
              ))}
            </select>
          </label>
          {job.childIds.length === 0 && (
            <label className="small">
              Agent
              <select className="ui-select" value={job.agentId} onChange={(e) => void after(patch.run({ agentId: e.target.value as AgentId }))}>
                {AGENT_IDS.map((a) => (
                  <option key={a} value={a}>
                    {name(a)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="small">
            Ingepland
            <input
              type="datetime-local"
              className="ui-input"
              defaultValue={job.scheduledFor ? localInput(job.scheduledFor) : ''}
              onBlur={(e) => {
                const v = e.target.value;
                if ((toIso(v) ?? null) !== (job.scheduledFor ?? null)) void after(patch.run({ scheduledFor: toIso(v) ?? null }));
              }}
            />
          </label>
        </div>
      )}
      {patch.error && <ErrorState error={patch.error} />}

      {job.expected && (
        <p className="small">
          <strong>Verwacht resultaat:</strong> {job.expected}
        </p>
      )}

      {job.steps.length > 0 && (
        <section aria-label="Stappen">
          <h3 className="small">Stappen</h3>
          <Progress value={job.progress} />
          <ol className="step-list">
            {job.steps.map((st) => (
              <li key={st.id} className={`step step--${st.status}`}>
                <span className="small">{st.label}</span>
                <span className="mono small muted">{st.tool}</span>
                <RiskBadge risk={st.risk} />
                {st.policy === 'approval' && <span className="small sig-text--gold">vraagt goedkeuring</span>}
                {st.sends && <span className="small muted block">Gaat naar buiten: {st.sends}</span>}
                {st.error && <span className="small sig-text--rose block">{st.error}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {detail.data!.children.length > 0 && (
        <section aria-label="Deeltaken">
          <h3 className="small">Deeltaken (op volgorde)</h3>
          <ul className="job-list">
            {detail.data!.children.map((c) => (
              <li key={c.id} className={`sig--${JOB_STATUS[c.status].signal}`}>
                <a className="job-row" href={`#/queue/${c.id}`}>
                  <span className="sig-dot" aria-hidden="true" />
                  <span className="job-row__title">{c.title}</span>
                  <span className="job-row__meta small">
                    {name(c.agentId)} · {JOB_STATUS[c.status].label}
                  </span>
                  <Progress value={c.progress} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {['draft', 'queued', 'scheduled', 'blocked'].includes(job.status) && job.childIds.length === 0 && !job.parentId && (
        <details className="split">
          <summary className="small">Opdelen in deeltaken</summary>
          <p className="small muted">Eén deel per regel. Elk deel krijgt een eigen plan en agent, en ze lopen na elkaar.</p>
          <textarea className="ui-input" rows={3} value={parts} onChange={(e) => setParts(e.target.value)} placeholder={'Zoek bronnen over de lancering\nSchrijf drie LinkedIn-posts'} />
          <Button
            small
            disabled={split.busy || parts.split('\n').filter((l) => l.trim().length > 1).length < 2}
            onClick={() => void after(split.run(parts.split('\n').filter((l) => l.trim().length > 1).map((text) => ({ text: text.trim() })))).then(() => setParts(''))}
          >
            Opdelen
          </Button>
          {split.error && <ErrorState error={split.error} />}
        </details>
      )}

      {(job.assumptions.length > 0 || job.uncertainties.length > 0) && (
        <section aria-label="Aannames en onzekerheden" className="small">
          {job.assumptions.length > 0 && (
            <>
              <h3 className="small">Aannames</h3>
              <ul className="plain-list">
                {job.assumptions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </>
          )}
          {job.uncertainties.length > 0 && (
            <>
              <h3 className="small">Onzekerheden</h3>
              <ul className="plain-list">
                {job.uncertainties.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {job.sources.length > 0 && (
        <section aria-label="Bronnen" className="small">
          <h3 className="small">Bronnen</h3>
          <ul className="plain-list">
            {job.sources.map((src, i) => (
              <li key={i}>
                {src.label}
                {src.detail && <span className="muted"> · {src.detail}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {job.report && (
        <>
          {job.result && <OriginBadge origin={job.result.origin} />}
          <FinalReport report={job.report} title={job.childIds.length ? 'Eindrapport van Jarvis' : 'Eindrapport'} />
          {job.result?.links.length ? (
            <div className="inline-actions">
              {job.result.links.map((l) => (
                <Button key={l.label} small onClick={() => navigate(l.section as Parameters<typeof navigate>[0], l.id)}>
                  {l.label}
                </Button>
              ))}
            </div>
          ) : null}
        </>
      )}
      {!job.report && job.result && (
        <section className="run__result" aria-label="Rapport">
          <h3 className="small">Rapport</h3>
          <OriginBadge origin={job.result.origin} />
          <p>{job.result.summary}</p>
          {job.result?.links.length ? (
            <div className="inline-actions">
              {job.result.links.map((l) => (
                <Button key={l.label} small onClick={() => navigate(l.section as Parameters<typeof navigate>[0], l.id)}>
                  {l.label}
                </Button>
              ))}
            </div>
          ) : null}
        </section>
      )}
      {job.error && <p className="small sig-text--rose">{job.error}</p>}
      <p className="small muted">Gebruik: {usageLine(job.usage)}</p>

      <section aria-label="Logboek">
        <h3 className="small">Logboek</h3>
        <ol className="log-list">
          {[...job.log].reverse().map((l, i) => (
            <li key={i} className={`log-row log-row--${l.level ?? 'info'}`}>
              <span className="mono small muted">{when(l.at)}</span>
              <span className="small">
                <strong>{l.by === 'jij' || l.by === 'systeem' ? l.by : name(l.by)}:</strong> {l.text}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}

function localInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
