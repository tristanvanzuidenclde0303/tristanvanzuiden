import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AgendaCard } from '../home/AgendaCard';
import { ENTITY_LABELS, type CommandRun, type ConnectionStatus, type ToolCallStatus } from '@sbos/types';
import { Button, ConnectionBadge, ErrorState, LoadingState, RiskBadge, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { PushToTalk } from '../voice/PushToTalk';
import { CommandRunView, RUN_LABEL } from '../components/CommandRunView';
import { BrainCore, type BrainState } from '../home/BrainCore';
import { buildAreas } from '../home/areas';
import '../home/home.css';

/** Four short examples under the command bar; one click puts it in the field. */
const EXAMPLES = ['Maak mijn planning voor vandaag', 'Welke taken zijn het belangrijkst?', 'Maak vijf marketingideeën', 'Schrijf drie Instagram-posts', 'Zet deze lange video om in drie korte video-ideeën', 'Maak een paper-tradingplan'];

export const PROVIDER_LABEL = { model: 'Anthropic', graphify: 'Graphify', github: 'GitHub', video: 'Video', youtube: 'YouTube' } as const;
const PROVIDER_ORDER = ['model', 'github', 'graphify', 'video'] as const;

const LOG_LABEL: Record<ToolCallStatus, string> = { ok: 'gedaan', error: 'fout', pending_approval: 'wacht op jou', blocked: 'geblokkeerd' };

const time = (iso: string) => new Date(iso).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

export function CommandCenter({ mode, status, navigate, offline }: SectionProps) {
  const briefing = useApi(() => api.briefing(), [mode], 30_000);
  const items = useApi(() => api.entities({ limit: 1000 }), [mode], 30_000);
  const drafts = useApi(() => api.drafts(), [mode], 60_000);
  const videos = useApi(() => api.videoProjects(), [mode], 60_000);
  const approvals = useApi(() => api.approvals('pending'), [mode], 10_000);
  const logs = useApi(() => api.logs(5), [mode], 8000);
  const recent = useApi(() => api.runs(4), [mode]);
  // Agents and their status light up the brain's areas (from the real task queue).
  const agents = useApi(() => api.agents(), [mode], 5000);
  const [text, setText] = useState('');
  const [contextId, setContextId] = useState('');
  const [run, setRun] = useState<CommandRun | null>(null);
  const [tick, setTick] = useState(0);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const plan = useAction((t: string, c?: string) => api.planCommand(t, c));
  const start = useAction((id: string) => api.startRun(id));
  const queue = useAction((id: string) => api.jobFromRun(id, { start: true }));
  const [queued, setQueued] = useState<{ id: string; title: string; agentId: string } | null>(null);

  const refreshAll = useCallback(() => {
    briefing.reload();
    items.reload();
    approvals.reload();
    logs.reload();
    recent.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow a running command until it finishes (or waits for approval).
  const runId = run?.id;
  const runStatus = run?.status;
  useEffect(() => {
    if (!runId || (runStatus !== 'running' && runStatus !== 'awaiting_approval')) return;
    const t = setTimeout(
      async () => {
        try {
          const next = await api.run(runId);
          setRun(next);
          if (next.status !== 'running' && next.status !== 'awaiting_approval') refreshAll();
        } catch {
          /* the next tick retries */
        }
        setTick((n) => n + 1);
      },
      runStatus === 'running' ? 400 : 5000,
    );
    return () => clearTimeout(t);
  }, [runId, runStatus, tick, refreshAll]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await plan.run(text.trim(), contextId || undefined);
    if (res) {
      setRun(res);
      recent.reload();
    }
  };

  const execute = async () => {
    if (!run) return;
    const res = await start.run(run.id);
    if (res) {
      setRun(res);
      setText('');
    }
  };

  const toQueue = async () => {
    if (!run) return;
    const job = await queue.run(run.id);
    if (job) {
      setQueued({ id: job.id, title: job.title, agentId: job.agentId });
      setRun(null);
      setText('');
    }
  };

  const newCommand = () => {
    setQueued(null);
    setRun(null);
    setText('');
    setContextId('');
    input.current?.focus();
  };

  const pickExample = (example: string) => {
    setText(example);
    input.current?.focus();
  };

  // ---- the brain's state, from real signals only ----
  const pendingCount = approvals.data?.length ?? 0;
  const workingAgents = (Array.isArray(agents.data) ? agents.data : []).filter((a) => a.status === 'working');
  const failing = status.data?.providers.filter((p) => p.state === 'error') ?? [];
  let brain: BrainState = 'ready';
  let detail = 'Klaar voor je volgende opdracht.';
  if (offline || (status.error && !status.data)) {
    brain = 'offline';
    detail = 'De API is niet bereikbaar. Start de API en probeer het opnieuw.';
  } else if (plan.busy || start.busy || runStatus === 'running' || voiceBusy) {
    brain = 'busy';
    detail = plan.busy ? 'Plan maken…' : voiceBusy ? 'Luistert en denkt na…' : `Bezig met: ${run?.text ?? 'je opdracht'}`;
  } else if (workingAgents.length > 0) {
    brain = 'busy';
    detail = `${workingAgents.map((a) => a.name).join(', ')} ${workingAgents.length === 1 ? 'is' : 'zijn'} aan het werk.`;
  } else if (runStatus === 'awaiting_approval' || pendingCount > 0) {
    brain = 'attention';
    detail = pendingCount === 1 ? '1 verzoek wacht op je goedkeuring.' : `${pendingCount || 1} verzoeken wachten op je goedkeuring.`;
  } else if (runStatus === 'failed' || runStatus === 'blocked') {
    brain = 'attention';
    detail = 'Je laatste opdracht kon niet worden uitgevoerd. Bekijk het plan hieronder.';
  } else if (failing.length > 0) {
    brain = 'attention';
    detail = `${failing.map((p) => PROVIDER_LABEL[p.provider]).join(' en ')} ${failing.length === 1 ? 'geeft' : 'geven'} een fout.`;
  }

  const areas = buildAreas({ items: items.data, todayCount: briefing.data?.focus.length, drafts: drafts.data, videos: videos.data });
  const allGoals = items.data?.filter((e) => e.kind === 'goal' && e.status !== 'done' && e.status !== 'archived');
  const goals = allGoals?.slice(0, 5);
  const counts: Record<string, number | undefined> = { ...Object.fromEntries(areas.map((a) => [a.id, a.count])), goals: allGoals?.length };
  const focusCommand = () => {
    input.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input.current?.focus({ preventScroll: true });
  };
  const focusVoice = () => {
    const mic = document.querySelector<HTMLElement>('.home__dock .ptt__mic');
    (mic ?? input.current)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    (mic ?? input.current)?.focus({ preventScroll: true });
  };
  const providers = PROVIDER_ORDER.map((id) => status.data?.providers.find((p) => p.provider === id)).filter((p): p is ConnectionStatus => !!p);

  return (
    <div className="home">
      <h1 className="sr-only">Command Center</h1>

      <div className="home__center">
        <BrainCore state={brain} detail={detail} counts={counts} agents={Array.isArray(agents.data) ? agents.data : undefined} onCommand={focusCommand} onVoice={focusVoice} />
      </div>

      <section className="home__dock glass" aria-label="Commandobalk">
        <form className="dock__form" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="cmd">
            Opdracht
          </label>
          <input
            id="cmd"
            ref={input}
            className="ui-input dock__input"
            placeholder="Wat wil je doen?"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            aria-describedby="cmd-help"
          />
          <Button type="submit" variant="primary" disabled={plan.busy || !text.trim()}>
            {plan.busy ? 'Plannen…' : 'Plan maken'}
          </Button>
          <Button onClick={newCommand}>Nieuwe opdracht</Button>
        </form>
        <div className="dock__meta">
          <div className="dock__context">
            <label htmlFor="cmd-context" className="small muted">
              Over
            </label>
            <select id="cmd-context" className="ui-select" value={contextId} onChange={(e) => setContextId(e.target.value)}>
              <option value="">geen item (of noem de naam)</option>
              {items.data?.map((e) => (
                <option key={e.id} value={e.id}>
                  {ENTITY_LABELS[e.kind]}: {e.title}
                </option>
              ))}
            </select>
          </div>
          <ul className="dock__examples" aria-label="Voorbeelden">
            {EXAMPLES.map((x) => (
              <li key={x}>
                <button type="button" className="example" onClick={() => pickExample(x)}>
                  {x}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p id="cmd-help" className="muted small">
          Je ziet eerst wat er gaat gebeuren. Pas na "Uitvoeren" wordt er iets gedaan.
        </p>
        {mode && <PushToTalk key={mode} mode={mode} compact onCommandDone={refreshAll} onBusyChange={setVoiceBusy} />}
      </section>

      {(plan.error || start.error || queue.error || run || queued) && (
        <div className="home__result">
          {plan.error && <ErrorState error={plan.error} />}
          {start.error && <ErrorState error={start.error} />}
          {queue.error && <ErrorState error={queue.error} />}
          {queued && !run && (
            <div className="glass home__run queued-note" role="status">
              <p>
                Jarvis heeft <strong>{queued.title}</strong> in de wachtrij gezet. De agent begint zodra hij aan de beurt is; acties die goedkeuring nodig hebben, wachten op jou.
              </p>
              <div className="inline-actions">
                <Button small variant="primary" onClick={() => navigate('queue', queued.id)}>
                  Volgen in Task Queue
                </Button>
                <Button small onClick={() => setQueued(null)}>
                  Sluiten
                </Button>
              </div>
            </div>
          )}
          {run && (
            <div className="glass home__run">
              <CommandRunView run={run} busy={start.busy || queue.busy} onRun={() => void execute()} onQueue={() => void toQueue()} onDismiss={() => setRun(null)} navigate={navigate} />
            </div>
          )}
        </div>
      )}

      <nav className="home__areas glass" aria-label="Gebieden">
        <h2 className="home__heading">Gebieden</h2>
        {items.error && !items.data && <ErrorState error={items.error} onRetry={items.reload} />}
        <ul className="areas">
          {areas.map((a) => (
            <li key={a.id}>
              <a className="area" href={a.href}>
                <span className="area__text">
                  <span className="area__label">{a.label}</span>
                  {a.hint && <span className="area__hint">{a.hint}</span>}
                </span>
                <span className="area__count mono" aria-label={a.count === undefined ? 'aantal onbekend' : `${a.count} ${a.count === 1 ? 'item' : 'items'}`}>
                  {a.count ?? '–'}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <aside className="home__side" aria-label="Overzicht">
        <AgendaCard />

        <section className="glass side-card" aria-labelledby="goals-title">
          <h2 id="goals-title" className="home__heading">
            Doelen
          </h2>
          {items.loading && <LoadingState />}
          {goals?.length === 0 && <p className="muted small">Nog geen doelen. Maak er een in Second Brain met type Doel.</p>}
          <ul className="side-list">
            {goals?.map((g) => (
              <li key={g.id}>
                <a href={`#/brain/${encodeURIComponent(g.id)}`}>{g.title}</a>
              </li>
            ))}
          </ul>
        </section>

        <section className="glass side-card" aria-labelledby="approvals-title">
          <h2 id="approvals-title" className="home__heading">
            Goedkeuringen <span className={`side-count ${pendingCount ? 'is-pending' : ''}`}>{approvals.data ? pendingCount : '–'}</span>
          </h2>
          {approvals.error && !approvals.data && <ErrorState error={approvals.error} onRetry={approvals.reload} />}
          {approvals.data?.length === 0 && <p className="muted small">Niets wacht op je goedkeuring.</p>}
          <ul className="side-list">
            {approvals.data?.slice(0, 3).map((a) => (
              <li key={a.id} className="side-list__row">
                <span>{a.summary}</span>
                <RiskBadge risk={a.risk} />
              </li>
            ))}
          </ul>
          {pendingCount > 0 && (
            <Button small onClick={() => navigate('approvals')}>
              Naar Approval Center
            </Button>
          )}
        </section>

        <section className="glass side-card" aria-labelledby="activity-title">
          <h2 id="activity-title" className="home__heading">
            Recente activiteit
          </h2>
          {logs.loading && recent.loading && <LoadingState />}
          {recent.data?.length === 0 && logs.data?.length === 0 && <p className="muted small">Nog geen activiteit. Je opdrachten en tool-acties verschijnen hier.</p>}
          <ul className="side-list">
            {recent.data?.map((r) => (
              <li key={r.id} className="side-list__row">
                <button type="button" className="link-button" onClick={() => setRun(r)}>
                  {r.text}
                </button>
                <span className="muted small">{RUN_LABEL[r.status]}</span>
              </li>
            ))}
            {logs.data?.map((l) => (
              <li key={l.id} className={`side-list__row trail-row trail-row--${l.status}`}>
                <span className="mono small">
                  {time(l.at)} · {l.tool}
                </span>
                <span className="small">{LOG_LABEL[l.status]}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="glass side-card" aria-labelledby="systems-title">
          <h2 id="systems-title" className="home__heading">
            Verbindingen
          </h2>
          {status.loading && <LoadingState label="Verbindingen controleren" />}
          {status.error && !status.data && <ErrorState error={status.error} onRetry={status.reload} />}
          {status.stale && <StaleNotice updatedAt={status.updatedAt} onRetry={status.reload} />}
          <ul className="side-list">
            {providers.map((p) => (
              <li key={p.provider} className="system">
                <span className="side-list__row">
                  <span>{PROVIDER_LABEL[p.provider]}</span>
                  <ConnectionBadge state={p.state} stale={p.stale} />
                </span>
                <span className="system__detail">{p.detail}</span>
              </li>
            ))}
          </ul>
          {providers.some((p) => p.state === 'not_configured') && (
            <button type="button" className="link-button small" onClick={() => navigate('settings')}>
              Instellen in Settings
            </button>
          )}
        </section>
      </aside>

    </div>
  );
}
