import type { ReactNode } from "react";
import type { AgentState } from "@sbos/types";
import { OriginBadge } from "@sbos/ui";
import {
  AGENT_STATUS,
  JOB_STATUS,
  TOOL_STATE,
  lastActivity,
  usageLine,
  when,
} from "./labels";

/** Short card for grids: who, status and what it is doing now. */
export function AgentTile({
  agent,
  href,
}: {
  agent: AgentState;
  href: string;
}) {
  const s = AGENT_STATUS[agent.status];
  return (
    <a className={`agent-tile sig--${s.signal}`} href={href}>
      <span className="agent-tile__head">
        <span className="agent-tile__name">{agent.name}</span>
        <span className="sig-dot" aria-hidden="true" />
        <span className="agent-tile__status">{s.label}</span>
      </span>
      <span className="agent-tile__role">{agent.role}</span>
      <span className="agent-tile__now">
        {agent.activeJob ? (
          <>
            {agent.activeJob.step ?? agent.activeJob.title}
            <Progress value={agent.progress ?? 0} />
          </>
        ) : agent.queued ? (
          `${agent.queued} in de wachtrij`
        ) : (
          "Geen actieve taak"
        )}
      </span>
    </a>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <span
      className="progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-label={`Voortgang ${value}%`}
    >
      <span
        className="progress__bar"
        style={{ width: `${Math.max(2, value)}%` }}
      />
    </span>
  );
}

/** Everything about one agent: skills, tools, task, sources, result, error and log. */
export function AgentDetail({
  agent,
  onOpenJob,
  onApprovals,
  actions,
}: {
  agent: AgentState;
  onOpenJob: (id: string) => void;
  onApprovals?: () => void;
  actions?: ReactNode;
}) {
  const s = AGENT_STATUS[agent.status];
  return (
    <article
      className={`agent-detail glass sig--${s.signal}`}
      aria-labelledby={`agent-${agent.id}`}
    >
      <header className="agent-detail__head">
        <div>
          <h2 id={`agent-${agent.id}`} className="agent-detail__name">
            {agent.name}
          </h2>
          <p className="agent-detail__role">{agent.role}</p>
        </div>
        <span className="sig-pill">
          <span className="sig-dot" aria-hidden="true" /> {s.label}
        </span>
      </header>
      <p className="agent-detail__desc">{agent.description}</p>
      {actions && <div className="agent-detail__actions">{actions}</div>}
      {agent.paused && (
        <p className="small muted">
          Gepauzeerd{agent.pausedAt ? ` sinds ${when(agent.pausedAt)}` : ""}:
          zijn taken en automations wachten tot je hem hervat.
        </p>
      )}

      <section className="agent-plan" aria-label="Plan">
        <h3 className="small">Plan</h3>
        {agent.plan.length === 0 ? (
          <p className="muted small">
            Geen plan: deze agent heeft nu geen taak. Bij een nieuwe opdracht
            maakt hij eerst een plan dat jij ziet voordat er iets gebeurt.
          </p>
        ) : (
          <ol className="orch-plan">
            {agent.plan.map((p, i) => (
              <li
                key={i}
                className={`orch-plan__step orch-plan__step--${p.status}`}
              >
                <span className="orch-plan__mark" aria-hidden="true">
                  {p.status === "done"
                    ? "✓"
                    : p.status === "failed"
                      ? "✕"
                      : p.status === "awaiting_approval"
                        ? "!"
                        : "·"}
                </span>
                <span>{p.label}</span>
                <span className="mono small muted">{p.tool}</span>
                {p.needsApproval && (
                  <span className="orch-plan__approval">
                    via Approval Center
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        {agent.plan.some((p) => p.status === "awaiting_approval") &&
          onApprovals && (
            <button
              type="button"
              className="ui-btn ui-btn--primary ui-btn--small"
              onClick={onApprovals}
            >
              Naar Approval Center
            </button>
          )}
      </section>

      <dl className="agent-facts">
        <div>
          <dt>Laatste activiteit</dt>
          <dd>{lastActivity(agent)}</dd>
        </div>
        <div>
          <dt>Volgende stap</dt>
          <dd>
            {agent.plan.find(
              (p) => p.status !== "done" && p.status !== "failed",
            )?.label ?? <span className="muted">Geen</span>}
          </dd>
        </div>
        <div>
          <dt>Goedkeuringen</dt>
          <dd>
            {agent.plan.filter((p) => p.status === "awaiting_approval")
              .length ? (
              <span className="tone-activity">
                {
                  agent.plan.filter((p) => p.status === "awaiting_approval")
                    .length
                }{" "}
                wacht op jou
              </span>
            ) : (
              <span className="muted">Niets open</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Actieve taak</dt>
          <dd>
            {agent.activeJob ? (
              <>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => onOpenJob(agent.activeJob!.id)}
                >
                  {agent.activeJob.title}
                </button>
                <span className="muted small">
                  {" "}
                  · {JOB_STATUS[agent.activeJob.status].label}
                </span>
                {agent.activeJob.step && (
                  <span className="small block">
                    Stap: {agent.activeJob.step}
                  </span>
                )}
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
          <dt>Skills</dt>
          <dd>
            {agent.skills.length === 0 && (
              <span className="muted">Geen eigen skills</span>
            )}
            <ul className="tag-list">
              {agent.activeSkills.map((k) => (
                <li key={k} className="tag sig--teal">
                  {k}
                </li>
              ))}
              {agent.missingSkills.map((k) => (
                <li
                  key={k}
                  className="tag sig--silver"
                  title="Staat uit of ontbreekt onder Skills"
                >
                  {k} (uit)
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt>Tools</dt>
          <dd>
            {agent.tools_.length === 0 && (
              <span className="muted">
                Geen tools: deze agent voert zelf niets uit
              </span>
            )}
            <ul className="tag-list">
              {agent.tools_.map((t) => (
                <li
                  key={t.name}
                  className={`tag sig--${TOOL_STATE[t.state].signal}`}
                  title={`${TOOL_STATE[t.state].label}${t.needsApproval ? " · vraagt goedkeuring" : ""}${t.external ? " · stuurt data naar buiten" : ""}`}
                >
                  <span className="mono">{t.name}</span>
                  {t.needsApproval && (
                    <span aria-label="vraagt goedkeuring"> ✓?</span>
                  )}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt>Gebruikte bronnen</dt>
          <dd>
            {agent.sources.length === 0 ? (
              <span className="muted">Nog geen</span>
            ) : (
              <ul className="plain-list small">
                {agent.sources.slice(0, 6).map((src, i) => (
                  <li key={i}>
                    {src.label}
                    {src.detail && (
                      <span className="muted"> · {src.detail}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div>
          <dt>Resultaat</dt>
          <dd>
            {agent.lastResult ? (
              <>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => onOpenJob(agent.lastResult!.jobId)}
                >
                  {agent.lastResult.title}
                </button>
                <OriginBadge origin={agent.lastResult.origin} />
                <span className="small block">{agent.lastResult.summary}</span>
                <span className="muted small">{when(agent.lastResult.at)}</span>
              </>
            ) : (
              <span className="muted">Nog geen</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Kosten</dt>
          <dd>
            <span className="block small">
              Vandaag: {usageLine(agent.cost.today)}
            </span>
            <span className="block small muted">
              Deze maand: {usageLine(agent.cost.month)}
            </span>
          </dd>
        </div>
        <div>
          <dt>Foutmelding</dt>
          <dd>
            {agent.lastError ? (
              <span className="sig-text--rose">
                {agent.lastError.title}: {agent.lastError.error}
              </span>
            ) : (
              <span className="muted">Geen</span>
            )}
          </dd>
        </div>
      </dl>

      <section className="agent-never" aria-label="Wat deze agent nooit doet">
        <h3 className="small">Doet nooit</h3>
        <ul className="plain-list small">
          {agent.never.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>

      <section aria-label="Logboek">
        <h3 className="small">Logboek</h3>
        {agent.log.length === 0 ? (
          <p className="muted small">Nog niets gebeurd.</p>
        ) : (
          <ol className="log-list">
            {agent.log.map((l, i) => (
              <li key={i} className={`log-row log-row--${l.level ?? "info"}`}>
                <span className="mono small muted">{when(l.at)}</span>
                <span className="small">{l.text}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}
