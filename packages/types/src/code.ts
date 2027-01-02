export interface FileChange {
  path: string;
  action: 'create' | 'modify' | 'delete';
  reason: string;
  before: string;
  after: string;
  /** Git blob SHA of the file on GitHub when the change was prepared; the PR refuses to run if it moved. */
  baseSha?: string;
  /** Lines added and removed, from the diff. */
  added?: number;
  removed?: number;
}

/** Branch names Code Lab never writes to: it only creates new branches for a pull request. */
export const PROTECTED_BRANCHES = ['main', 'master', 'production', 'prod', 'release', 'live', 'stable', 'gh-pages', 'develop', 'trunk'] as const;

export function isProtectedBranch(name: string, defaultBranch?: string): boolean {
  const b = name.trim().toLowerCase();
  if (defaultBranch && b === defaultBranch.toLowerCase()) return true;
  return (PROTECTED_BRANCHES as readonly string[]).includes(b) || /^(release|hotfix|prod(uction)?|deploy)\//.test(b);
}

/** Files whose change can reach production after a merge (CI, deploy, containers). */
export function isDeployFile(path: string): boolean {
  return /(^|\/)(\.github\/workflows\/|\.gitlab-ci|Dockerfile|docker-compose|vercel\.json|netlify\.toml|fly\.toml|render\.yaml|Procfile|app\.ya?ml$|\.circleci\/|deploy)/i.test(path);
}

/**
 * Removing code needs its own tick before a pull request is offered: a deleted file, an emptied file,
 * or a change that removes at least 20 more lines than it adds.
 */
export function removalsIn(files: Pick<FileChange, 'path' | 'action' | 'after' | 'added' | 'removed'>[]): string[] {
  return files
    .filter((f) => f.action === 'delete' || (f.action === 'modify' && (f.after.trim() === '' || (f.removed ?? 0) - (f.added ?? 0) >= 20)))
    .map((f) => f.path);
}

export interface RepoBranch {
  name: string;
  sha: string;
  protected: boolean;
  default: boolean;
}

/** A CI result from GitHub (check runs). Read-only; Code Lab never runs code itself. */
export interface CheckRun {
  name: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion?: 'success' | 'failure' | 'neutral' | 'cancelled' | 'skipped' | 'timed_out' | 'action_required' | 'stale' | null;
  url?: string;
  completedAt?: string;
}

export interface ChangeChecks {
  /** "not_run": no branch exists yet, so nothing has been tested. Never guessed. */
  state: 'not_run' | 'pending' | 'passed' | 'failed' | 'no_checks' | 'unavailable';
  detail: string;
  ref?: string;
  runs: CheckRun[];
  demo: boolean;
}

export interface RepoOverview {
  repository?: string;
  demo: boolean;
  github: { state: string; detail: string; defaultBranch?: string; pushedAt?: string };
  branches: RepoBranch[];
  commits: { sha: string; message: string; author: string; date: string; url?: string }[];
  graphify: { configured: boolean; commitSha?: string; indexedAt?: string; nodes?: number; edges?: number; files?: number; error?: string; demo: boolean };
  /** True when the newest commit is not the one Graphify indexed. */
  indexBehind?: boolean;
}

export interface ImpactReport {
  /** Files/symbols that depend on the changed files, from Graphify. */
  affected: { path: string; symbol?: string; reason: string }[];
  tests: string[];
  /** Affected files that no test is linked to (Graphify's risk ranking). */
  untested?: string[];
  commitSha?: string;
  indexedAt?: string;
  origin: 'graphify' | 'demo';
}

export const CHANGE_STATUSES = ['draft', 'awaiting_approval', 'pr_opened', 'rejected', 'failed'] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];
export const CHANGE_STATUS_LABELS: Record<ChangeStatus, string> = {
  draft: 'concept',
  awaiting_approval: 'wacht op goedkeuring',
  pr_opened: 'pull request geopend',
  rejected: 'afgewezen',
  failed: 'mislukt',
};

export interface ChangeSet {
  id: string;
  /** Missing on changes saved before statuses existed: treat as draft. */
  status?: ChangeStatus;
  approvalId?: string;
  branch?: string;
  base?: string;
  pullRequest?: { url: string; number: number; demo: boolean };
  /** Rejection note or failure reason. */
  decisionNote?: string;
  updatedAt?: string;
  title: string;
  summary: string;
  files: FileChange[];
  diff: string;
  impact: ImpactReport;
  testsToAdd: string[];
  risks: string[];
  changelog: string;
  createdAt: string;
}
