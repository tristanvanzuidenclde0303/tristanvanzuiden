import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ENTITY_LABELS, type CommandRun } from '@sbos/types';
import { Button, ErrorState } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { PushToTalk } from '../voice/PushToTalk';
import { speakJarvis, unlockSound, useJarvis } from '../voice/jarvis';
import { CommandRunView } from '../components/CommandRunView';
import { BrainCore, type BrainState } from '../home/BrainCore';
import { buildAreas } from '../home/areas';
import '../home/home.css';
import '../home/brainview.css';

/** Four short examples under the command bar; one click puts it in the field. */
const EXAMPLES = ['Maak mijn planning voor vandaag', 'Welke taken zijn het belangrijkst?', 'Hoe doen mijn Shorts het?', 'Wat wordt mijn volgende Short?', 'Hoeveel heb ik uitgegeven?', 'Maak vijf marketingideeën', 'Schrijf drie Instagram-posts', 'Zet deze lange video om in drie korte video-ideeën', 'Maak een paper-tradingplan'];

export const PROVIDER_LABEL = { model: 'Anthropic', graphify: 'Graphify', github: 'GitHub', video: 'Video', youtube: 'YouTube' } as const;



export function CommandCenter({ mode, status, navigate, offline }: SectionProps) {
  const briefing = useApi(() => api.briefing(), [mode], 30_000);
  const items = useApi(() => api.entities({ limit: 1000 }), [mode], 30_000);
  const drafts = useApi(() => api.drafts(), [mode], 60_000);
  const videos = useApi(() => api.videoProjects(), [mode], 60_000);
  const approvals = useApi(() => api.approvals('pending'), [mode], 10_000);
  // Agents and their status light up the brain's areas (from the real task queue).
  const agents = useApi(() => api.agents(), [mode], 5000);
  const [text, setText] = useState('');
  const [contextId, setContextId] = useState('');
  const [run, setRun] = useState<CommandRun | null>(null);
  const [tick, setTick] = useState(0);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const jarvis = useJarvis() && mode === 'live';
  const [question, setQuestion] = useState<{ id: string; text: string }>();
  const input = useRef<HTMLInputElement>(null);
  const plan = useAction((t: string, c?: string) => api.planCommand(t, c));
  const start = useAction((id: string) => api.startRun(id));
  const queue = useAction((id: string) => api.jobFromRun(id, { start: true }));
  const [queued, setQueued] = useState<{ id: string; title: string; agentId: string } | null>(null);

  const refreshAll = useCallback(() => {
    briefing.reload();
    items.reload();
    approvals.reload();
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
          // The result is on your screen anyway, so a missed voice is not an error.
          if (jarvis && runStatus === 'running' && next.status !== 'running' && next.result) void speakJarvis(next.result.summary).catch(() => undefined);
        } catch {
          /* the next tick retries */
        }
        setTick((n) => n + 1);
      },
      runStatus === 'running' ? 400 : 5000,
    );
    return () => clearTimeout(t);
  }, [runId, runStatus, tick, refreshAll, jarvis]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (jarvis) unlockSound();
    const res = await plan.run(text.trim(), contextId || undefined);
    if (!res) return;
    if (jarvis && res.chat) {
      setRun(null);
      setQuestion({ id: res.id, text: res.text });
      setText('');
      return;
    }
    setRun(res);
    if (jarvis && res.blocked) void speakJarvis(res.blocked).catch(() => undefined);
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
  const counts: Record<string, number | undefined> = { ...Object.fromEntries(areas.map((a) => [a.id, a.count])), goals: allGoals?.length };
  const focusCommand = () => input.current?.focus();
  const focusVoice = () => (document.querySelector<HTMLElement>('.bv-command .ptt__mic') ?? input.current)?.focus();
  const agentList = Array.isArray(agents.data) ? agents.data : undefined;

  // ---- "Wat vraagt vandaag aandacht?": at most three things, from real data only ----
  const attention: { key: string; text: string; tone: 'rose' | 'teal' | 'gold' | 'silver'; go: () => void }[] = [];
  for (const a of (agentList ?? []).filter((x) => x.status === 'error')) attention.push({ key: `err-${a.id}`, text: `${a.name} gaf een fout`, tone: 'rose', go: () => navigate('queue') });
  for (const p of failing) attention.push({ key: `p-${p.provider}`, text: `${PROVIDER_LABEL[p.provider]} geeft een fout`, tone: 'rose', go: () => navigate('settings') });
  if (pendingCount > 0) attention.push({ key: 'approvals', text: pendingCount === 1 ? '1 verzoek wacht op je goedkeuring' : `${pendingCount} verzoeken wachten op je goedkeuring`, tone: 'teal', go: () => navigate('approvals') });
  for (const e of briefing.data?.dueSoon ?? []) attention.push({ key: `due-${e.id}`, text: `Deadline: ${e.title}`, tone: 'gold', go: () => navigate('brain', e.id) });
  for (const e of briefing.data?.focus ?? []) if (!attention.some((x) => x.key === `due-${e.id}`)) attention.push({ key: `focus-${e.id}`, text: e.title, tone: 'silver', go: () => navigate('brain', e.id) });
  const shown = attention.slice(0, 3);
  const showResult = !!(plan.error || start.error || queue.error || run || queued);

  return (
    <div className="bv">
      <h1 className="sr-only">Brain View</h1>
      <BrainCore state={brain} detail={detail} counts={counts} agents={agentList} onCommand={focusCommand} onVoice={focusVoice} />

      <section className="bv-zone bv-zone--attention" aria-labelledby="bv-attention">
        <h2 id="bv-attention" className="bv-zone__title">
          Wat vraagt vandaag aandacht?
        </h2>
        {briefing.error && !briefing.data ? (
          <p className="bv-zone__empty">Kon je dag niet laden.</p>
        ) : !briefing.data ? (
          <p className="bv-zone__empty">Laden…</p>
        ) : shown.length === 0 ? (
          <p className="bv-zone__empty">Niets dringends.</p>
        ) : (
          <ul className="bv-zone__list">
            {shown.map((a) => (
              <li key={a.key}>
                <button type="button" className="bv-item" onClick={a.go}>
                  <span className={`sig-dot sig--${a.tone}`} aria-hidden="true" />
                  <span className="bv-item__text">{a.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {attention.length > 3 && (
          <button type="button" className="bv-zone__more" onClick={() => navigate('company')}>
            Nog {attention.length - 3} in Overview
          </button>
        )}
      </section>

      <section className="bv-zone bv-zone--team" aria-label="Je digitale team">
        <button type="button" className="bv-stat" onClick={() => navigate('agents')}>
          <span className={`bv-stat__num ${workingAgents.length ? 'is-gold' : ''}`}>{agentList ? workingAgents.length : '–'}</span>
          <span className="bv-stat__label">Agents actief</span>
        </button>
        <button type="button" className="bv-stat" onClick={() => navigate('approvals')}>
          <span className={`bv-stat__num ${pendingCount ? 'is-teal' : ''}`}>{approvals.data ? pendingCount : '–'}</span>
          <span className="bv-stat__label">Goedkeuringen nodig</span>
        </button>
        <p className={`bv-sys bv-sys--${brain === 'offline' ? 'down' : failing.length ? 'warn' : 'ok'}`} role="status">
          <span className="bv-sys__dot" aria-hidden="true" />
          {brain === 'offline' ? 'API offline' : failing.length ? `${failing.length} koppeling${failing.length === 1 ? '' : 'en'} met fout` : status.data ? 'Systeem in orde' : 'Status laden…'}
        </p>
      </section>

      {showResult && (
        <div className="bv-result" role="region" aria-label="Je opdracht">
          {plan.error && <ErrorState error={plan.error} />}
          {start.error && <ErrorState error={start.error} />}
          {queue.error && <ErrorState error={queue.error} />}
          {queued && !run && (
            <div className="queued-note" role="status">
              <p>
                Jarvis heeft <strong>{queued.title}</strong> in de wachtrij gezet. Acties die goedkeuring nodig hebben, wachten op jou.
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
          {run && <CommandRunView run={run} busy={start.busy || queue.busy} onRun={() => void execute()} onQueue={() => void toQueue()} onDismiss={() => setRun(null)} navigate={navigate} />}
        </div>
      )}

      <section className="bv-command" aria-label="Commandobalk">
        <form className="bv-command__form" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="cmd">
            Opdracht voor je digitale team
          </label>
          <input
            id="cmd"
            ref={input}
            className="bv-command__input"
            placeholder={jarvis ? 'Stel een vraag of geef een opdracht' : 'Wat wil je dat je digitale team doet?'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            aria-describedby="cmd-help"
            list="cmd-examples"
          />
          <datalist id="cmd-examples">
            {EXAMPLES.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
          {mode && <PushToTalk key={mode} mode={mode} compact onCommandDone={refreshAll} onBusyChange={setVoiceBusy} typed={question} />}
          <button type="submit" className="bv-command__go" disabled={plan.busy || !text.trim()}>
            {plan.busy ? (jarvis ? 'Even kijken…' : 'Plannen…') : jarvis ? 'Vraag' : 'Plan maken'}
          </button>
        </form>
        <div className="bv-command__meta">
          <span id="cmd-help" className="sr-only">Je ziet eerst het plan; er gebeurt pas iets na "Uitvoeren".</span>
          <label className="bv-command__context">
            <span className="sr-only">Over een item</span>
            <select className="ui-select" value={contextId} onChange={(e) => setContextId(e.target.value)} aria-label="Over een item">
              <option value="">over: geen item</option>
              {items.data?.map((e) => (
                <option key={e.id} value={e.id}>
                  {ENTITY_LABELS[e.kind]}: {e.title}
                </option>
              ))}
            </select>
          </label>
          {(run || queued || text) && (
            <button type="button" className="link-btn" onClick={newCommand}>
              Nieuwe opdracht
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
