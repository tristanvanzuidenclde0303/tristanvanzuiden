import { useState } from 'react';
import type { AgentId, AgentState, Orchestration, OrchestrationPhase } from '@sbos/types';
import { JOB_STATUS, when } from './labels';
import { Progress } from './AgentCard';

const PHASE_SIGNAL: Record<OrchestrationPhase['state'], string> = {
  done: 'teal',
  active: 'gold',
  waiting: 'teal',
  pending: 'silver',
  failed: 'rose',
  skipped: 'silver',
};

const PHASE_WORD: Record<OrchestrationPhase['state'], string> = {
  done: 'klaar',
  active: 'bezig',
  waiting: 'wacht op jou',
  pending: 'nog niet',
  failed: 'mislukt',
  skipped: 'overgeslagen',
};

/**
 * Jarvis as Orchestrator: your latest command in six phases (understand, split, assign,
 * monitor, merge, report) and every agent's part with its own plan.
 */
export function OrchestratorPanel({
  items,
  agents,
  error,
  navigate,
}: {
  items: Orchestration[] | undefined;
  agents: AgentState[];
  error?: boolean;
  navigate: (section: string, id?: string) => void;
}) {
  const [pick, setPick] = useState<string>();
  const name = (id: AgentId) => agents.find((a) => a.id === id)?.name ?? id;
  const current = items?.find((o) => o.jobId === pick) ?? items?.[0];

  return (
    <section className="orch glass" aria-labelledby="orch-title">
      <header className="orch__head">
        <div>
          <h2 id="orch-title" className="orch__title">
            Orchestrator <span className="muted">· Jarvis</span>
          </h2>
          <p className="orch__lead small muted">Begrijpt je opdracht, splitst op, wijst toe, bewaakt, voegt samen en schrijft het eindrapport.</p>
        </div>
        {items && items.length > 1 && (
          <label className="orch__pick small">
            <span className="sr-only">Kies een opdracht</span>
            <select className="ui-select" value={current?.jobId} onChange={(e) => setPick(e.target.value)}>
              {items.map((o) => (
                <option key={o.jobId} value={o.jobId}>
                  {o.title} · {JOB_STATUS[o.status].label}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      {error && !items && <p className="small sig-text--rose">De Orchestrator kon niet worden geladen.</p>}
      {!items && !error && <p className="small muted">Laden…</p>}
      {items && !current && (
        <p className="orch__empty small">
          Nog geen opdracht. Geef je team er een via{' '}
          <button type="button" className="link-button" onClick={() => navigate('command')}>
            Brain View
          </button>
          ; je ziet eerst het plan van elke agent.
        </p>
      )}

      {current && (
        <>
          <p className="orch__cmd">
            <span className="orch__quote">“{current.text}”</span>
            <span className="small muted"> · {when(current.updatedAt)}</span>
          </p>
          <ol className="orch-phases" aria-label="Fases">
            {current.phases.map((p, i) => (
              <li key={p.id} className={`orch-phase sig--${PHASE_SIGNAL[p.state]} orch-phase--${p.state}`}>
                <span className="orch-phase__num" aria-hidden="true">
                  {p.state === 'done' ? '✓' : i + 1}
                </span>
                <span className="orch-phase__body">
                  <span className="orch-phase__label">
                    {p.label}
                    <span className="sr-only"> ({PHASE_WORD[p.state]})</span>
                  </span>
                  <span className="orch-phase__detail">{p.detail}</span>
                </span>
              </li>
            ))}
          </ol>

          <ul className="orch-parts" aria-label="Deeltaken per agent">
            {current.parts.map((part, i) => (
              <li key={part.jobId} className={`orch-part sig--${JOB_STATUS[part.status].signal}`}>
                <div className="orch-part__head">
                  <span className="orch-part__agent">
                    {current.parts.length > 1 && <span className="muted">{i + 1}. </span>}
                    {name(part.agentId)}
                  </span>
                  <span className="sig-pill small">
                    <span className="sig-dot" aria-hidden="true" /> {JOB_STATUS[part.status].label}
                  </span>
                </div>
                <Progress value={part.progress} />
                <p className="orch-part__label small muted">Plan van {name(part.agentId)}</p>
                <ol className="orch-plan">
                  {part.plan.map((s, j) => (
                    <li key={j} className={`orch-plan__step orch-plan__step--${s.status}`}>
                      <span className="orch-plan__mark" aria-hidden="true">
                        {s.status === 'done' ? '✓' : s.status === 'failed' ? '✕' : s.status === 'awaiting_approval' ? '!' : '·'}
                      </span>
                      <span>{s.label}</span>
                      {s.needsApproval && <span className="orch-plan__approval">via Approval Center</span>}
                    </li>
                  ))}
                </ol>
                {part.error && <p className="small sig-text--rose">{part.error}</p>}
              </li>
            ))}
          </ul>

          <div className="orch__actions">
            {current.approvalsWaiting > 0 && (
              <button type="button" className="ui-btn ui-btn--primary" onClick={() => navigate('approvals')}>
                Naar Approval Center ({current.approvalsWaiting})
              </button>
            )}
            {current.status === 'draft' && (
              <button type="button" className="ui-btn" onClick={() => navigate('queue', current.jobId)}>
                Plan bekijken en starten
              </button>
            )}
            <button type="button" className="link-button small" onClick={() => navigate('queue', current.jobId)}>
              Open in Task Queue
            </button>
          </div>

          {current.report && (
            <details className="orch-report">
              <summary className="small">
                <strong>Eindrapport</strong> · {current.report.summary}
              </summary>
              {current.report.done.length > 0 && (
                <ul className="plain-list small">
                  {current.report.done.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
              {current.report.uncertainties.length > 0 && (
                <>
                  <h4 className="small muted">Onzeker of open</h4>
                  <ul className="plain-list small">
                    {current.report.uncertainties.map((u) => (
                      <li key={u}>{u}</li>
                    ))}
                  </ul>
                </>
              )}
            </details>
          )}
        </>
      )}
    </section>
  );
}
