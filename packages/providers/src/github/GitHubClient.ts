import type { CheckRun, ProviderCheck, RepoBranch } from '@sbos/types';

export interface RepoFile {
  path: string;
  content: string;
  sha?: string;
}

export interface PullRequestFile {
  path: string;
  /** New content; omitted when the file is deleted. */
  content?: string;
  delete?: boolean;
  /**
   * Blob SHA the change was based on. undefined means the file must not exist yet.
   * The PR is refused when GitHub has a different version, so nobody's work is overwritten.
   */
  expectedSha?: string;
}

export interface PullRequestInput {
  title: string;
  body: string;
  branch: string;
  base: string;
  files: PullRequestFile[];
}

/** The repository moved since the change was prepared. */
export class StaleChangeError extends Error {
  constructor(readonly paths: string[]) {
    super(`Deze bestanden zijn op GitHub veranderd sinds je de wijziging voorbereidde: ${paths.join(', ')}. Bereid de wijziging opnieuw voor; er is niets naar GitHub geschreven.`);
    this.name = 'StaleChangeError';
  }
}

export interface PullRequestResult {
  url: string;
  number: number;
  demo: boolean;
}

export interface RepoCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  url?: string;
}

/** Repository access. Writes happen only through approved tool calls. */
export interface GitHubClient {
  readonly demo: boolean;
  /** "owner/name", when known. Shown in approvals as the target. */
  readonly repository?: string;
  check(): Promise<ProviderCheck>;
  readFile(path: string, ref?: string): Promise<RepoFile | undefined>;
  /** Newest commits on the default branch (read-only). */
  listCommits(limit: number): Promise<RepoCommit[]>;
  /** Branches (read-only). */
  listBranches(): Promise<RepoBranch[]>;
  /** CI results for a branch or commit (read-only). */
  checkRuns(ref: string): Promise<CheckRun[]>;
  createPullRequest(input: PullRequestInput): Promise<PullRequestResult>;
}
