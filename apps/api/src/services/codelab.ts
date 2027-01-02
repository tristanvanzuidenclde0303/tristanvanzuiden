import type { ChangeChecks, ChangeSet, GraphifyOverview, RepoOverview } from '@sbos/types';
import type { GitHubClient } from '@sbos/providers';

export interface CodeLabDeps {
  github: GitHubClient;
  graphifyOverview: () => Promise<GraphifyOverview>;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Read-only views for Code Lab: what the repository looks like and what CI said about a change.
 * Nothing here writes to GitHub or runs code; every value comes from GitHub or Graphify, or is reported as missing.
 */
export class CodeLabService {
  constructor(private readonly deps: CodeLabDeps) {}

  async overview(): Promise<RepoOverview> {
    const { github } = this.deps;
    const [check, branches, commits, graphify] = await Promise.all([
      github.check(),
      github.listBranches().catch(() => []),
      github.listCommits(10).catch(() => []),
      this.deps.graphifyOverview().catch((err): GraphifyOverview => ({ configured: false, demo: false, state: 'error', detail: message(err), stale: false, staleReasons: [] })),
    ]);
    const meta = (check.meta ?? {}) as Record<string, string>;
    const head = commits[0]?.sha;
    const indexed = graphify.index?.commitSha;
    return {
      repository: github.repository,
      demo: github.demo,
      github: { state: check.state, detail: check.detail, defaultBranch: meta.defaultBranch ?? branches.find((b) => b.default)?.name, pushedAt: meta.pushedAt },
      branches,
      commits: commits.map((c) => ({ ...c, message: c.message.split('\n')[0] })),
      graphify: {
        configured: graphify.configured,
        demo: graphify.demo,
        commitSha: indexed,
        indexedAt: graphify.index?.indexedAt,
        nodes: graphify.index?.nodes,
        edges: graphify.index?.edges,
        error: graphify.state === 'error' ? graphify.detail : undefined,
      },
      indexBehind: head && indexed ? !(head.startsWith(indexed) || indexed.startsWith(head)) : undefined,
    };
  }

  /** CI results for a change. Before a pull request exists nothing has been tested, and that is what it says. */
  async checks(change: ChangeSet): Promise<ChangeChecks> {
    const demo = this.deps.github.demo;
    if (change.status !== 'pr_opened' || !change.branch) {
      return {
        state: 'not_run',
        detail: 'Nog niet getest. Code Lab voert zelf geen code uit; de tests draaien in CI op GitHub nadat de pull request bestaat.',
        runs: [],
        demo,
      };
    }
    try {
      const runs = await this.deps.github.checkRuns(change.branch);
      if (runs.length === 0) return { state: 'no_checks', detail: `GitHub meldt geen CI-resultaten voor ${change.branch}. Misschien draait er nog niets, of heeft de repository geen CI.`, ref: change.branch, runs, demo };
      const failed = runs.filter((r) => r.status === 'completed' && r.conclusion && !['success', 'neutral', 'skipped'].includes(r.conclusion));
      const pending = runs.filter((r) => r.status !== 'completed');
      if (failed.length) return { state: 'failed', detail: `${failed.length} van ${runs.length} controles mislukt.`, ref: change.branch, runs, demo };
      if (pending.length) return { state: 'pending', detail: `${pending.length} van ${runs.length} controles lopen nog.`, ref: change.branch, runs, demo };
      return { state: 'passed', detail: `Alle ${runs.length} controles geslaagd.`, ref: change.branch, runs, demo };
    } catch (err) {
      return { state: 'unavailable', detail: `CI-resultaten konden niet worden opgehaald: ${message(err)}`, ref: change.branch, runs: [], demo };
    }
  }
}
