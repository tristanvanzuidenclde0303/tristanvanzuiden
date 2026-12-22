import type {
  AgentState,
  AgentStatus,
  AgentTool,
  JobPriority,
  JobStatus,
  UsageTotals,
} from "@sbos/types";
import { EUR_PER_USD, eur } from "@sbos/types";

/**
 * Functional colours, one meaning each:
 * teal = healthy / done, violet = AI is working, gold = waiting for you / attention,
 * rose = error or stopped, silver = idle, not connected or read-only.
 */
export type Signal = "teal" | "violet" | "gold" | "rose" | "silver";

export const AGENT_STATUS: Record<
  AgentStatus,
  { label: string; signal: Signal }
> = {
  idle: { label: "Rust", signal: "silver" },
  working: { label: "Aan het werk", signal: "violet" },
  waiting: { label: "Wacht op jou", signal: "gold" },
  paused: { label: "Gepauzeerd", signal: "silver" },
  error: { label: "Fout", signal: "rose" },
};

export const JOB_STATUS: Record<JobStatus, { label: string; signal: Signal }> =
  {
    draft: { label: "Concept", signal: "silver" },
    queued: { label: "In wachtrij", signal: "teal" },
    scheduled: { label: "Gepland", signal: "teal" },
    running: { label: "Bezig", signal: "violet" },
    paused: { label: "Gepauzeerd", signal: "silver" },
    awaiting_approval: { label: "Wacht op goedkeuring", signal: "gold" },
    completed: { label: "Klaar", signal: "teal" },
    failed: { label: "Mislukt", signal: "rose" },
    cancelled: { label: "Geannuleerd", signal: "silver" },
    blocked: { label: "Kan niet starten", signal: "rose" },
  };

export const PRIORITY: Record<JobPriority, { label: string; signal: Signal }> =
  {
    critical: { label: "Kritiek", signal: "rose" },
    high: { label: "Hoog", signal: "gold" },
    normal: { label: "Normaal", signal: "teal" },
    low: { label: "Laag", signal: "silver" },
  };

export const TOOL_STATE: Record<
  AgentTool["state"],
  { label: string; signal: Signal }
> = {
  connected: { label: "verbonden", signal: "teal" },
  local: { label: "lokaal", signal: "teal" },
  not_configured: { label: "niet verbonden", signal: "silver" },
  error: { label: "fout", signal: "rose" },
  demo: { label: "demo", signal: "gold" },
};

let rate = EUR_PER_USD;
/** The euro rate you set; the app loads it once and all amounts follow. */
export const setRate = (r: number | undefined) => void (r && (rate = r));
/** Costs are kept in dollars, as providers bill them, and shown in euros. */
export const money = (usd: number | undefined) =>
  usd === undefined ? "onbekend" : eur(usd, rate);
export const tokens = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1).replace(".", ",")} mln`
    : n >= 1000
      ? `${Math.round(n / 1000)}k`
      : String(n);
export const usageLine = (u: UsageTotals) =>
  u.calls
    ? `${u.calls} ${u.calls === 1 ? "modelaanroep" : "modelaanroepen"} · ${tokens(u.inputTokens + u.outputTokens)} tokens · ${money(u.costUsd)}`
    : "Nog geen modelgebruik";

export const when = (iso: string | undefined) =>
  iso
    ? new Date(iso).toLocaleString("nl-NL", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

/** The newest moment this agent did something, from its log, result or error. */
export function lastActivity(agent: AgentState): string {
  const times = [
    ...agent.log.map((l) => l.at),
    agent.lastResult?.at,
    agent.lastError?.at,
  ]
    .filter((t): t is string => !!t)
    .sort();
  const t = times[times.length - 1];
  if (!t) return "nog niets";
  const d = new Date(t);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? `vandaag ${d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}`
    : d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
}
