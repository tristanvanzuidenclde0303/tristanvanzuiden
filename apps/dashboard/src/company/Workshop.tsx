import { useEffect, useRef, useState } from "react";
import type {
  AgentId,
  AgentState,
  AgentStatus,
  Orchestration,
} from "@sbos/types";
import { AGENT_STATUS } from "./labels";

/** One small sign per agent on its chest (the same glyphs as the sidebar). */
const GLYPH: Record<AgentId, string> = {
  jarvis: "◎",
  work: "▦",
  marketing: "◈",
  youtube: "▶",
  video: "▷",
  social: "❖",
  research: "⌕",
  memory: "⛁",
  code: "⌥",
  trading: "◬",
  automation: "↻",
  approval: "✓",
  "asset-rights": "©",
  analytics: "◔",
  quality: "☑",
  finance: "€",
};

const BUBBLE: Record<AgentStatus, string | undefined> = {
  working: "…",
  waiting: "?",
  error: "!",
  paused: "z",
  idle: undefined,
};

/** A little robot at its desk. How it moves says what the agent is doing; nothing is invented. */
export function Bot({
  status,
  glyph,
  big = false,
}: {
  status: AgentStatus;
  glyph: string;
  big?: boolean;
}) {
  const bubble = BUBBLE[status];
  return (
    <svg
      className={`bot bot--${status} ${big ? "bot--big" : ""}`}
      viewBox="0 0 160 130"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="80" cy="120" rx="60" ry="7" className="bot__shadow" />
      {/* chair */}
      <rect
        x="44"
        y="50"
        width="40"
        height="48"
        rx="12"
        className="bot__chair"
      />
      {/* the robot */}
      <g className="bot__body">
        <g className="bot__head">
          <line x1="64" y1="24" x2="64" y2="15" className="bot__antenna" />
          <circle cx="64" cy="13" r="3.4" className="bot__led" />
          <rect
            x="46"
            y="24"
            width="36"
            height="31"
            rx="13"
            className="bot__skull"
          />
          <rect
            x="51"
            y="33"
            width="26"
            height="12"
            rx="6"
            className="bot__visor"
          />
          <g className="bot__eyes">
            <rect
              x="56"
              y="36.5"
              width="5"
              height="5"
              rx="2.5"
              className="bot__eye"
            />
            <rect
              x="67"
              y="36.5"
              width="5"
              height="5"
              rx="2.5"
              className="bot__eye"
            />
          </g>
        </g>
        <rect
          x="45"
          y="58"
          width="38"
          height="34"
          rx="14"
          className="bot__torso"
        />
        <circle cx="64" cy="73" r="7.5" className="bot__badge" />
        <text x="64" y="76.6" textAnchor="middle" className="bot__glyph">
          {glyph}
        </text>
        <rect
          x="34"
          y="78"
          width="16"
          height="8"
          rx="4"
          className="bot__arm bot__arm--left"
        />
        <rect
          x="76"
          y="78"
          width="16"
          height="8"
          rx="4"
          className="bot__arm bot__arm--right"
        />
      </g>
      {/* desk, keyboard, screen and cup */}
      <rect x="16" y="86" width="128" height="9" rx="4" className="bot__desk" />
      <rect
        x="24"
        y="95"
        width="112"
        height="20"
        rx="5"
        className="bot__desk-front"
      />
      <rect
        x="40"
        y="82.5"
        width="40"
        height="4"
        rx="2"
        className="bot__keys"
      />
      <rect
        x="104"
        y="80"
        width="6"
        height="7"
        rx="1.5"
        className="bot__stand"
      />
      <rect
        x="92"
        y="54"
        width="44"
        height="28"
        rx="4"
        className="bot__monitor"
      />
      <rect
        x="95"
        y="57"
        width="38"
        height="22"
        rx="2.5"
        className="bot__screen"
      />
      <g className="bot__lines">
        <rect x="99" y="61" width="22" height="2.4" rx="1.2" />
        <rect x="99" y="66" width="28" height="2.4" rx="1.2" />
        <rect x="99" y="71" width="16" height="2.4" rx="1.2" />
      </g>
      <rect x="22" y="76" width="9" height="10" rx="2" className="bot__cup" />
      <g className="bot__steam">
        <path d="M24.5 73c-2-3 2-4 0-7" />
        <path d="M28.5 73c-2-3 2-4 0-7" />
      </g>
      {bubble && (
        <g className="bot__bubble">
          <rect x="84" y="8" width="30" height="22" rx="11" />
          <path d="M90 29l-4 6 9-6z" />
          <text x="99" y="23.5" textAnchor="middle">
            {bubble}
          </text>
        </g>
      )}
    </svg>
  );
}

/** How a wire from Jarvis to an agent looks: light flows while it works, amber while it waits, coral on errors, mint when it just finished. */
export type Wire = "flow" | "wait" | "error" | "done" | "idle";

const DONE_FRESH_MS = 30 * 60 * 1000;

export function wireOf(a: AgentState, now = Date.now()): Wire {
  if (a.status === "working") return "flow";
  if (a.status === "waiting") return "wait";
  if (a.status === "error") return "error";
  if (a.lastResult && now - new Date(a.lastResult.at).getTime() < DONE_FRESH_MS)
    return "done";
  return "idle";
}

const MARK: Record<Wire, string | undefined> = {
  flow: undefined,
  wait: "⏱",
  error: "!",
  done: "✓",
  idle: undefined,
};
const MARK_LABEL: Record<Wire, string> = {
  flow: "aan het werk",
  wait: "wacht",
  error: "fout",
  done: "net klaar",
  idle: "in rust",
};

/** Lines from Jarvis's desk to every agent's desk, measured from the real layout. */
function Wires({
  box,
  hub,
  desks,
  wires,
}: {
  box: React.RefObject<HTMLElement | null>;
  hub: React.RefObject<HTMLElement | null>;
  desks: React.RefObject<Map<AgentId, HTMLElement>>;
  wires: [AgentId, Wire][];
}) {
  const [lines, setLines] = useState<{ id: AgentId; d: string; wire: Wire }[]>(
    [],
  );
  const [size, setSize] = useState({ w: 0, h: 0 });
  const key = wires.map(([id, w]) => `${id}:${w}`).join(",");
  useEffect(() => {
    const measure = () => {
      const b = box.current?.getBoundingClientRect();
      const h = hub.current?.getBoundingClientRect();
      if (!b || !h || !b.width) return;
      const hx = h.left + h.width / 2 - b.left;
      const hc = h.top + h.height / 2 - b.top;
      setSize({ w: b.width, h: b.height });
      setLines(
        wires.flatMap(([id, wire]) => {
          const el = desks.current?.get(id)?.getBoundingClientRect();
          if (!el) return [];
          const x = el.left + el.width / 2 - b.left;
          // Jarvis sits in the middle: desks above get a line from his top, desks below from his bottom
          const above = el.top + el.height / 2 - b.top < hc;
          const hy = above ? h.top - b.top + 2 : h.bottom - b.top - 2;
          const y = above ? el.bottom - 14 - b.top : el.top + 14 - b.top;
          const my = (hy + y) / 2;
          return [
            {
              id,
              wire,
              d: `M${hx.toFixed(1)},${hy.toFixed(1)} C${hx.toFixed(1)},${my.toFixed(1)} ${x.toFixed(1)},${my.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`,
            },
          ];
        }),
      );
    };
    measure();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : undefined;
    if (box.current) ro?.observe(box.current);
    return () => ro?.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!size.w) return null;
  return (
    <svg
      className="workshop__wires"
      width={size.w}
      height={size.h}
      aria-hidden="true"
      focusable="false"
    >
      {lines.map((l) => (
        <g key={l.id} className={`wire wire--${l.wire}`} data-agent={l.id}>
          <path d={l.d} className="wire__base" />
          {l.wire === "flow" && <path d={l.d} className="wire__flow" />}
        </g>
      ))}
    </svg>
  );
}

/**
 * The workshop: your agents as little figures at their desks, with Jarvis (the Orchestrator)
 * in the middle. A click opens an agent's details.
 */
export function Workshop({
  agents,
  current,
  onOpen,
}: {
  agents: AgentState[];
  current?: Orchestration;
  onOpen: (id: AgentId) => void;
}) {
  const jarvis = agents.find((a) => a.id === "jarvis");
  const team = agents.filter((a) => a.id !== "jarvis");
  // Only an orchestration that is still moving hands out work.
  const live =
    current &&
    !["completed", "failed", "cancelled", "blocked"].includes(current.status)
      ? current
      : undefined;
  const partOf = (id: AgentId) =>
    live?.parts.findIndex(
      (p) =>
        p.agentId === id &&
        !["completed", "cancelled", "failed"].includes(p.status),
    ) ?? -1;
  const phase =
    live?.phases.find((p) => p.state === "active" || p.state === "waiting") ??
    live?.phases.find((p) => p.state === "pending");
  const working = agents.filter((a) => a.status === "working").length;
  const box = useRef<HTMLElement>(null);
  const hub = useRef<HTMLDivElement>(null);
  const desks = useRef(new Map<AgentId, HTMLElement>());
  const wires: [AgentId, Wire][] = team.map((a) => [a.id, wireOf(a)]);
  const desk = (a: AgentState) => {
    const s = AGENT_STATUS[a.status];
    const part = partOf(a.id);
    const task = a.activeJob
      ? (a.activeJob.step ?? a.activeJob.title)
      : a.paused
        ? "Gepauzeerd door jou"
        : a.lastError
          ? a.lastError.error
          : a.queued
            ? `${a.queued} in de wachtrij`
            : "Geen taak";
    const wire = wireOf(a);
    return (
      <li
        key={a.id}
        ref={(el) => {
          if (el) desks.current.set(a.id, el);
          else desks.current.delete(a.id);
        }}
      >
        <button
          type="button"
          data-agent={a.id}
          className={`desk desk--${wire} sig--${s.signal}`}
          onClick={() => onOpen(a.id)}
          aria-label={`${a.name}: ${s.label}. ${task}`}
        >
          {MARK[wire] && (
            <span
              className={`desk__mark desk__mark--${wire}`}
              title={MARK_LABEL[wire]}
              aria-hidden="true"
            >
              {MARK[wire]}
            </span>
          )}
          {part >= 0 && live && (
            <span className="desk__ticket" aria-hidden="true">
              Deeltaak {part + 1}/{live.parts.length}
            </span>
          )}
          <Bot status={a.status} glyph={GLYPH[a.id]} />
          <span className="desk__name">{a.name}</span>
          <span className="desk__status">
            <span className="sig-dot" aria-hidden="true" /> {s.label}
          </span>
          <span className="desk__task">{task}</span>
          {a.activeJob && (
            <span className="desk__bar" aria-hidden="true">
              <span style={{ width: `${Math.max(4, a.progress ?? 0)}%` }} />
            </span>
          )}
        </button>
      </li>
    );
  };
  const upper = team.slice(0, Math.ceil(team.length / 2));
  const lower = team.slice(upper.length);

  return (
    <section ref={box} className="workshop" aria-labelledby="workshop-title">
      <Wires box={box} hub={hub} desks={desks} wires={wires} />
      <h2 id="workshop-title" className="sr-only">
        Werkplaats
      </h2>
      <p className="workshop__summary small" aria-live="polite">
        {working === 0
          ? "Iedereen is in rust."
          : working === 1
            ? "1 agent is aan het werk."
            : `${working} agents zijn aan het werk.`}
      </p>

      <ul className="workshop__floor workshop__floor--upper">
        {upper.map(desk)}
      </ul>

      {jarvis && (
        <div className="workshop__hub" ref={hub}>
          <button
            type="button"
            data-agent="jarvis"
            className={`desk desk--hub sig--${AGENT_STATUS[jarvis.status].signal}`}
            onClick={() => onOpen("jarvis")}
            aria-label={`Jarvis, Orchestrator: ${AGENT_STATUS[jarvis.status].label}. ${phase ? `${phase.label}: ${phase.detail}` : "Klaar voor een opdracht."}`}
          >
            <span
              className={`holo ${live ? "holo--on" : ""}`}
              aria-hidden="true"
            >
              <span />
              <span />
              <span />
            </span>
            <Bot
              status={
                live
                  ? phase?.state === "waiting"
                    ? "waiting"
                    : "working"
                  : jarvis.status
              }
              glyph={GLYPH.jarvis}
              big
            />
            <span className="desk__name">Jarvis · Orchestrator</span>
            <span className="desk__task">
              {phase
                ? `${phase.label}: ${phase.detail}`
                : "Klaar voor een opdracht"}
            </span>
          </button>
        </div>
      )}

      <ul className="workshop__floor workshop__floor--lower">
        {lower.map(desk)}
      </ul>
    </section>
  );
}
