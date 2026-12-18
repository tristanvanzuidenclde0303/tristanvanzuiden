import { READ_ONLY_TOOLS } from './command';

export interface Schedule {
  /** 0 = Sunday … 6 = Saturday; omitted = every day. */
  weekdays?: number[];
  /** Local time, "HH:MM". */
  time: string;
}

/**
 * The only tools a background job may call: tools that read, plus tools that
 * write a draft inside this app. Anything else (publishing, sending, deleting,
 * uploading, GitHub, rendering, spending money) is refused for automations,
 * even when it would otherwise queue an approval.
 */
export const AUTOMATION_TOOLS = [...READ_ONLY_TOOLS, 'content.draft', 'video.prepare'] as const;

/** What a background job can never do. Shown in the Automation Center and checked at start-up. */
export const AUTOMATION_NEVER = [
  { id: 'trade', label: 'traden', detail: 'geen orders, geen broker en geen paper trades: Trading Lab is voor automations niet bereikbaar' },
  { id: 'publish', label: 'publiceren of versturen', detail: 'geen posts, video’s, berichten of e-mails' },
  { id: 'delete', label: 'verwijderen', detail: 'geen notities, bestanden, code of concepten' },
  { id: 'pay', label: 'betalen', detail: 'geen aankopen, abonnementen of geld verplaatsen' },
  { id: 'push', label: 'pushen', detail: 'geen branches, commits of pull requests op GitHub' },
  { id: 'accounts', label: 'accounts wijzigen', detail: 'geen instellingen, koppelingen of sleutels' },
] as const;

/** Tool names that would do one of the things above. None may ever be in AUTOMATION_TOOLS. */
export const AUTOMATION_FORBIDDEN_TOOL = /trad|order|broker|publish|upload|send|post\b|delete|remove|pay|purchase|transfer|create_pull_request|push|commit|merge|deploy|account|setting|render/i;

/**
 * Checks the allowed tools against the registry: each must exist, be "auto" (no approval) and not look like a
 * forbidden action. Returns the problems; the API refuses to start automations when there are any.
 */
export function automationToolProblems(registered: { name: string; policy: string }[]): string[] {
  const problems: string[] = [];
  for (const name of AUTOMATION_TOOLS) {
    const tool = registered.find((t) => t.name === name);
    if (!tool) problems.push(`${name} bestaat niet.`);
    else if (tool.policy !== 'auto') problems.push(`${name} vraagt om goedkeuring en mag dus niet in een achtergrondtaak.`);
    if (AUTOMATION_FORBIDDEN_TOOL.test(name)) problems.push(`${name} lijkt op een verboden actie.`);
  }
  return problems;
}

export interface AutomationDefinition {
  id: string;
  name: string;
  description: string;
  schedule: Schedule;
  enabled: boolean;
  /** Automations only ever create drafts; this is always true and shown in the UI. */
  draftsOnly: true;
  /** Tools this job uses; all are in AUTOMATION_TOOLS. Empty = only local notes. */
  tools: string[];
  /** What leaves this computer when it runs, if anything. */
  sends?: string;
  /** Next scheduled run (ISO), when enabled. */
  nextRunAt?: string;
  lastRunAt?: string;
  running?: boolean;
}

export type AutomationTrigger = 'schedule' | 'catch_up' | 'manual';

export interface AutomationDraftRef {
  id: string;
  title: string;
  /** Dashboard section where the draft lives. */
  section: 'brain' | 'content';
  /** Current status, so the list shows what you already kept or threw away. */
  status?: string;
}

export interface AutomationRun {
  id: string;
  automationId: string;
  trigger?: AutomationTrigger;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | 'ok' | 'error';
  createdDrafts: string[];
  drafts?: AutomationDraftRef[];
  summary: string;
  error?: string;
}

export interface SchedulerState {
  running: boolean;
  /** True when you turned it on in the app; it then starts again after a restart. */
  enabled: boolean;
  /** Turned on via AUTOMATIONS_ENABLED=true. */
  fromEnv: boolean;
  /** Safety-check findings; when not empty, nothing runs. */
  problems?: string[];
}
