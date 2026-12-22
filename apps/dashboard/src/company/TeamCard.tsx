import { useCallback } from "react";
import type { AgentState } from "@sbos/types";
import { Button } from "@sbos/ui";
import { api } from "../api";
import { useAction } from "../useApi";
import { Progress } from "./AgentCard";
import { AGENT_STATUS, lastActivity, money } from "./labels";

/** Pause or resume one agent. Its running job stops after the current step; nothing is undone. */
export function PauseButton({
  agent,
  onChanged,
  small = true,
}: {
  agent: AgentState;
  onChanged: () => void;
  small?: boolean;
}) {
  const act = useAction(
    useCallback(
      async () =>
        agent.paused ? api.resumeAgent(agent.id) : api.pauseAgent(agent.id),
      [agent.id, agent.paused],
    ),
  );
  return (
    <>
      <Button
        small={small}
        onClick={async () => {
          if (await act.run()) onChanged();
        }}
        disabled={act.busy}
        aria-pressed={agent.paused}
        aria-label={`${agent.paused ? "Hervat" : "Pauzeer"} ${agent.name}`}
        title={
          agent.paused
            ? "Hervat deze agent en de taken die met hem gepauzeerd zijn"
            : "Pauzeer deze agent: zijn taak stopt na de huidige stap, zijn wachtrij en automations wachten"
        }
      >
        {agent.paused ? "▶ Hervatten" : "❚❚ Pauzeren"}
      </Button>
      {act.error && (
        <span role="alert" className="small sig-text--rose">
          {act.error}
        </span>
      )}
    </>
  );
}

export { lastActivity } from "./labels";

/** One agent on the team overview: everything at a glance, details one click away. */
export function TeamCard({
  agent,
  onDetails,
  onChanged,
}: {
  agent: AgentState;
  onDetails: () => void;
  onChanged: () => void;
}) {
  const s = AGENT_STATUS[agent.status];
  const tools = agent.tools_;
  return (
    <article
      className={`team-card sig--${s.signal}`}
      data-agent={agent.id}
      aria-labelledby={`team-${agent.id}`}
    >
      <header className="team-card__head">
        <h3 id={`team-${agent.id}`} className="team-card__name">
          {agent.name}
        </h3>
        <span className="sig-pill small">
          <span className="sig-dot" aria-hidden="true" /> {s.label}
        </span>
      </header>
      <p className="team-card__role">{agent.role}</p>

      <dl className="team-facts">
        <div className="team-facts__wide">
          <dt>Actieve taak</dt>
          <dd>
            {agent.activeJob ? (
              <>
                <span className="team-facts__task">
                  {agent.activeJob.step ?? agent.activeJob.title}
                </span>
                <Progress value={agent.progress ?? 0} />
              </>
            ) : (
              <span className="muted">
                Geen{agent.queued ? ` · ${agent.queued} in de wachtrij` : ""}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Tools</dt>
          <dd title={tools.map((t) => t.name).join(", ")}>
            {tools.length ? (
              <>
                {tools.length}{" "}
                <span className="muted">
                  · {tools.filter((t) => t.needsApproval).length} met
                  goedkeuring
                </span>
              </>
            ) : (
              <span className="muted">Geen</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Bronnen</dt>
          <dd title={agent.sources.map((x) => x.label).join(", ")}>
            {agent.sources.length ? (
              `${agent.sources.length} · ${agent.sources[0].label}`
            ) : (
              <span className="muted">Nog geen</span>
            )}
          </dd>
        </div>
        <div className="team-facts__wide">
          <dt>Laatste resultaat</dt>
          <dd className="team-facts__clamp">
            {agent.lastResult ? (
              agent.lastResult.summary
            ) : (
              <span className="muted">Nog geen</span>
            )}
          </dd>
        </div>
        {agent.lastError && (
          <div className="team-facts__wide">
            <dt>Foutmelding</dt>
            <dd className="team-facts__clamp sig-text--rose">
              {agent.lastError.error}
            </dd>
          </div>
        )}
        <div className="team-facts__wide">
          <dt>Kosten</dt>
          <dd>
            {money(agent.cost.today.costUsd)} vandaag{" "}
            <span className="muted">
              · {money(agent.cost.month.costUsd)} deze maand
            </span>
          </dd>
        </div>
      </dl>

      <p className="team-card__last small muted">
        Laatste activiteit: {lastActivity(agent)}
      </p>
      <footer className="team-card__actions">
        <PauseButton agent={agent} onChanged={onChanged} />
        <Button
          small
          variant="primary"
          onClick={onDetails}
          aria-label={`Details van ${agent.name}`}
        >
          Details
        </Button>
      </footer>
    </article>
  );
}
