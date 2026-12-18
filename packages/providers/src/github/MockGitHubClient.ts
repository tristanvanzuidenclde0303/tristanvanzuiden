import type { CheckRun, ProviderCheck, RepoBranch } from '@sbos/types';
import { createHash } from 'node:crypto';
import { StaleChangeError, type GitHubClient, type PullRequestInput, type PullRequestResult, type RepoCommit, type RepoFile } from './GitHubClient';

/** Same as git: sha1 of "blob <size>\0<content>". */
export function blobSha(content: string): string {
  const body = Buffer.from(content, 'utf8');
  return createHash('sha1').update(`blob ${body.length}\0`).update(body).digest('hex');
}

/** DEMO DATA: a tiny made-up repository so Code Lab can be tried in Demo Mode. */
export const DEMO_REPO_FILES: Record<string, string> = {
  'README.md': '# Voorbeeldproject (DEMO DATA)\n\nDit is een verzonnen repository om de Code Lab mee uit te proberen.\n',
  'src/notes.ts': '// DEMO DATA\nexport function saveNote(title: string) {\n  return { title, savedAt: new Date().toISOString() };\n}\n',
  'test/notes.test.ts': "// DEMO DATA\nimport { saveNote } from '../src/notes';\n\ntest('saves', () => expect(saveNote('x').title).toBe('x'));\n",
};

/** In-memory repository for local development. Never touches the network. */
export class MockGitHubClient implements GitHubClient {
  readonly demo = true;
  readonly repository = 'demo/voorbeeld-repo (DEMO DATA)';
  readonly createdPullRequests: PullRequestInput[] = [];

  async check(): Promise<ProviderCheck> {
    return { state: 'demo', id: 'mock', detail: 'In-memory demo-repository (alleen Demo Mode).' };
  }

  constructor(private readonly files: Record<string, string> = {}) {}

  async readFile(path: string): Promise<RepoFile | undefined> {
    const content = this.files[path];
    return content === undefined ? undefined : { path, content, sha: blobSha(content) };
  }

  /** DEMO DATA: a fixed, clearly labelled history. */
  async listCommits(limit: number): Promise<RepoCommit[]> {
    const commits: RepoCommit[] = [
      { sha: 'demo0003', message: 'DEMO DATA: knowledge graph labels niet meer overlappend', author: 'demo', date: '2026-12-16T15:00:00Z' },
      { sha: 'demo0002', message: 'DEMO DATA: approval center toont diffs', author: 'demo', date: '2026-12-15T11:30:00Z' },
      { sha: 'demo0001', message: 'DEMO DATA: eerste versie van Second Brain OS', author: 'demo', date: '2026-12-14T09:00:00Z' },
    ];
    return commits.slice(0, limit);
  }

  /** DEMO DATA: main plus the branches of pull requests made here. */
  async listBranches(): Promise<RepoBranch[]> {
    return [
      { name: 'main', sha: 'demo0003', protected: true, default: true },
      ...this.createdPullRequests.map((p) => ({ name: p.branch, sha: `demo-${p.branch}`, protected: false, default: false })),
    ];
  }

  /** DEMO DATA: a demo PR branch gets one passing check, labelled as demo. Other refs have none. */
  async checkRuns(ref: string): Promise<CheckRun[]> {
    return this.createdPullRequests.some((p) => p.branch === ref) ? [{ name: 'DEMO DATA: tests', status: 'completed', conclusion: 'success' }] : [];
  }

  /** For tests and demos: change a file "on GitHub" after a change was prepared. */
  setFile(path: string, content: string | undefined): void {
    if (content === undefined) delete this.files[path];
    else this.files[path] = content;
  }

  async createPullRequest(input: PullRequestInput): Promise<PullRequestResult> {
    const moved = input.files.filter((f) => (this.files[f.path] === undefined ? undefined : blobSha(this.files[f.path])) !== f.expectedSha).map((f) => f.path);
    if (moved.length) throw new StaleChangeError(moved);
    this.createdPullRequests.push(input);
    return { url: `demo://pull/${this.createdPullRequests.length}`, number: this.createdPullRequests.length, demo: true };
  }
}
