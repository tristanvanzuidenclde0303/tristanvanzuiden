import type { CheckRun, ProviderCheck, RepoBranch } from '@sbos/types';
import { StaleChangeError, type GitHubClient, type PullRequestInput, type PullRequestResult, type RepoFile, type RepoCommit } from './GitHubClient';

export interface RestGitHubOptions {
  token: string;
  /** "owner/name" */
  repository: string;
  fetchImpl?: typeof fetch;
}

/** GitHub REST v3. The token is sent only in the Authorization header. */
export class RestGitHubClient implements GitHubClient {
  readonly demo = false;
  private readonly fetchImpl: typeof fetch;

  readonly repository: string;

  constructor(private readonly options: RestGitHubOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.repository = options.repository;
  }

  /** GET /repos/{owner}/{name}: proves the token and repository are valid. Read-only. */
  async check(): Promise<ProviderCheck> {
    const problem = repositoryProblem(this.options.repository);
    if (problem) return { state: 'error', id: 'rest', detail: problem, meta: { repository: this.options.repository } };
    try {
      const res = await this.request('');
      if (res.status === 401) return { state: 'error', id: 'rest', detail: 'Token ongeldig of verlopen.', meta: { repository: this.options.repository } };
      if (res.status === 404) return { state: 'error', id: 'rest', detail: 'Repository niet gevonden of geen toegang.', meta: { repository: this.options.repository } };
      const repo = (await this.ok(res).json()) as { default_branch?: string; pushed_at?: string };
      return {
        state: 'connected',
        id: 'rest',
        detail: `Verbonden — ${this.options.repository}`,
        meta: { repository: this.options.repository, ...(repo.default_branch ? { defaultBranch: repo.default_branch } : {}), ...(repo.pushed_at ? { pushedAt: repo.pushed_at } : {}) },
      };
    } catch (err) {
      return { state: 'error', id: 'rest', detail: err instanceof Error ? err.message : 'GitHub niet bereikbaar.', meta: { repository: this.options.repository } };
    }
  }

  async readFile(path: string, ref?: string): Promise<RepoFile | undefined> {
    const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const res = await this.request(`/contents/${encodePath(path)}${query}`);
    if (res.status === 404) return undefined;
    const json = (await this.ok(res).json()) as { content: string; sha: string };
    return { path, content: Buffer.from(json.content, 'base64').toString('utf8'), sha: json.sha };
  }

  async listCommits(limit: number): Promise<RepoCommit[]> {
    const res = await this.request(`/commits?per_page=${Math.min(Math.max(1, Math.floor(limit)), 100)}`);
    const list = (await this.ok(res).json()) as { sha: string; html_url?: string; commit: { message: string; author?: { name?: string; date?: string } } }[];
    return list.map((c) => ({
      sha: c.sha,
      message: c.commit.message,
      author: c.commit.author?.name ?? 'onbekend',
      date: c.commit.author?.date ?? '',
      url: c.html_url,
    }));
  }

  private defaultBranch?: string;

  async listBranches(): Promise<RepoBranch[]> {
    if (!this.defaultBranch) {
      const repo = (await this.ok(await this.request('')).json()) as { default_branch?: string };
      this.defaultBranch = repo.default_branch;
    }
    const list = (await this.ok(await this.request('/branches?per_page=100')).json()) as { name: string; commit: { sha: string }; protected?: boolean }[];
    return list.map((b) => ({ name: b.name, sha: b.commit.sha, protected: !!b.protected, default: b.name === this.defaultBranch }));
  }

  async checkRuns(ref: string): Promise<CheckRun[]> {
    const res = await this.request(`/commits/${encodeURIComponent(ref)}/check-runs?per_page=100`);
    if (res.status === 404 || res.status === 422) return [];
    const json = (await this.ok(res).json()) as { check_runs: { name: string; status: CheckRun['status']; conclusion: CheckRun['conclusion']; html_url?: string; completed_at?: string }[] };
    return json.check_runs.map((c) => ({ name: c.name, status: c.status, conclusion: c.conclusion, url: c.html_url, completedAt: c.completed_at ?? undefined }));
  }

  async createPullRequest(input: PullRequestInput): Promise<PullRequestResult> {
    // 1. Check every file against the version the diff was made from, before writing anything.
    const moved: string[] = [];
    for (const file of input.files) {
      const current = await this.readFile(file.path, input.base);
      if ((current?.sha ?? undefined) !== file.expectedSha) moved.push(file.path);
    }
    if (moved.length) throw new StaleChangeError(moved);

    // 2. New branch from the base; never reuse an existing one.
    const baseRef = (await this.ok(await this.request(`/git/ref/heads/${encodePath(input.base)}`)).json()) as { object: { sha: string } };
    const created = await this.request('/git/refs', 'POST', { ref: `refs/heads/${input.branch}`, sha: baseRef.object.sha });
    if (created.status === 422) throw new Error(`Branch ${input.branch} bestaat al op GitHub. Kies een andere naam; er is niets geschreven.`);
    this.ok(created);

    // 3. One commit per file on that branch, then the pull request.
    for (const file of input.files) {
      if (file.delete) {
        this.ok(await this.request(`/contents/${encodePath(file.path)}`, 'DELETE', { message: `${input.title}: verwijder ${file.path}`, sha: file.expectedSha, branch: input.branch }));
      } else {
        this.ok(
          await this.request(`/contents/${encodePath(file.path)}`, 'PUT', {
            message: `${input.title}: ${file.path}`,
            content: Buffer.from(file.content ?? '', 'utf8').toString('base64'),
            branch: input.branch,
            ...(file.expectedSha ? { sha: file.expectedSha } : {}),
          }),
        );
      }
    }
    const pr = (await this.ok(await this.request('/pulls', 'POST', { title: input.title, body: input.body, head: input.branch, base: input.base })).json()) as { html_url: string; number: number };
    return { url: pr.html_url, number: pr.number, demo: false };
  }

  private request(path: string, method = 'GET', body?: unknown): Promise<Response> {
    return this.fetchImpl(`https://api.github.com/repos/${this.options.repository}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${this.options.token}`,
        'x-github-api-version': '2022-11-28',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  private ok(res: Response): Response {
    if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
    return res;
  }
}

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

/** GITHUB_REPOSITORY must be "owner/name". Says what is wrong instead of a vague 404. */
export function repositoryProblem(repository: string): string | undefined {
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) return undefined;
  const pasted = repository.match(/^([A-Z_]+)=(.*)$/);
  if (pasted) return `GITHUB_REPOSITORY bevat zelf nog "${pasted[1]}=". Zet in .env alleen de waarde, bijvoorbeeld GITHUB_REPOSITORY=${pasted[2] || 'eigenaar/naam'}, en herstart de app.`;
  return 'GITHUB_REPOSITORY moet de vorm eigenaar/naam hebben (bijvoorbeeld octocat/hello-world). Pas het aan in .env en herstart de app.';
}
