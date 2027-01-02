import { RestGitHubClient, StaleChangeError } from '../src';

type Call = { method: string; path: string; body?: Record<string, unknown> };

function client(files: Record<string, string>, opts: { branchExists?: boolean } = {}) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const path = url.replace('https://api.github.com/repos/o/r', '');
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    const content = path.match(/^\/contents\/([^?]+)/);
    if (content && method === 'GET') {
      const sha = files[decodeURIComponent(content[1])];
      return sha ? json({ content: Buffer.from('x').toString('base64'), sha }) : json({}, 404);
    }
    if (path === '/git/ref/heads/main') return json({ object: { sha: 'base' } });
    if (path === '/git/refs') return opts.branchExists ? json({ message: 'Reference already exists' }, 422) : json({}, 201);
    if (path === '/pulls') return json({ html_url: 'https://github.com/o/r/pull/7', number: 7 }, 201);
    return json({}, 200);
  }) as unknown as typeof fetch;
  return { gh: new RestGitHubClient({ token: 'tok', repository: 'o/r', fetchImpl }), calls };
}
const writes = (calls: Call[]) => calls.filter((c) => c.method !== 'GET');

describe('RestGitHubClient.createPullRequest', () => {
  const pr = { title: 'T', body: 'B', branch: 'feat/x', base: 'main' };

  it('refuses before writing anything when a file moved since the diff', async () => {
    const { gh, calls } = client({ 'a.ts': 'sha-new' });
    await expect(gh.createPullRequest({ ...pr, files: [{ path: 'a.ts', content: 'y', expectedSha: 'sha-old' }] })).rejects.toBeInstanceOf(StaleChangeError);
    expect(writes(calls)).toEqual([]);
  });

  it('refuses to "create" a file that already exists', async () => {
    const { gh, calls } = client({ 'a.ts': 'sha' });
    await expect(gh.createPullRequest({ ...pr, files: [{ path: 'a.ts', content: 'y' }] })).rejects.toThrow(/a\.ts/);
    expect(writes(calls)).toEqual([]);
  });

  it('never reuses an existing branch', async () => {
    const { gh, calls } = client({ 'a.ts': 'sha' }, { branchExists: true });
    await expect(gh.createPullRequest({ ...pr, files: [{ path: 'a.ts', content: 'y', expectedSha: 'sha' }] })).rejects.toThrow(/feat\/x bestaat al/);
    expect(writes(calls).map((c) => c.path)).toEqual(['/git/refs']);
  });

  it('writes to a new branch only: update with the known sha, delete, then the pull request', async () => {
    const { gh, calls } = client({ 'a.ts': 'sha-a', 'old.ts': 'sha-old' });
    const res = await gh.createPullRequest({ ...pr, files: [{ path: 'a.ts', content: 'y', expectedSha: 'sha-a' }, { path: 'old.ts', delete: true, expectedSha: 'sha-old' }] });
    expect(res).toEqual({ url: 'https://github.com/o/r/pull/7', number: 7, demo: false });
    expect(writes(calls).map((c) => `${c.method} ${c.path}`)).toEqual(['POST /git/refs', 'PUT /contents/a.ts', 'DELETE /contents/old.ts', 'POST /pulls']);
    expect(writes(calls)[1].body).toMatchObject({ branch: 'feat/x', sha: 'sha-a' });
    expect(writes(calls)[2].body).toMatchObject({ branch: 'feat/x', sha: 'sha-old' });
    expect(writes(calls).every((c) => c.body?.branch !== 'main')).toBe(true);
  });
});

describe('RestGitHubClient read-only branch and CI views', () => {
  it('lists branches with the default and protected ones marked, and reads check runs without writing', async () => {
    const calls: { method: string; path: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit = {}) => {
      const path = url.replace('https://api.github.com/repos/o/r', '');
      calls.push({ method: init.method ?? 'GET', path });
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (path === '') return json({ default_branch: 'main' });
      if (path.startsWith('/branches')) return json([{ name: 'main', commit: { sha: 'a' }, protected: true }, { name: 'feat/x', commit: { sha: 'b' }, protected: false }]);
      if (path.startsWith('/commits/feat%2Fx/check-runs')) return json({ check_runs: [{ name: 'test', status: 'completed', conclusion: 'failure', html_url: 'https://github.com/o/r/runs/1' }] });
      return json({}, 404);
    }) as unknown as typeof fetch;
    const gh = new RestGitHubClient({ token: 'tok', repository: 'o/r', fetchImpl });
    expect(await gh.listBranches()).toEqual([
      { name: 'main', sha: 'a', protected: true, default: true },
      { name: 'feat/x', sha: 'b', protected: false, default: false },
    ]);
    expect(await gh.checkRuns('feat/x')).toEqual([{ name: 'test', status: 'completed', conclusion: 'failure', url: 'https://github.com/o/r/runs/1', completedAt: undefined }]);
    expect(await gh.checkRuns('onbekend')).toEqual([]);
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });
});

describe('GITHUB_REPOSITORY check', () => {
  it('explains a value that still contains the variable name, without contacting GitHub', async () => {
    const fetchImpl = vi.fn();
    const gh = new RestGitHubClient({ token: 'tok', repository: 'GITHUB_REPOSITORY=o/r', fetchImpl: fetchImpl as unknown as typeof fetch });
    const check = await gh.check();
    expect(check.state).toBe('error');
    expect(check.detail).toMatch(/bevat zelf nog "GITHUB_REPOSITORY="/);
    expect(check.detail).toMatch(/GITHUB_REPOSITORY=o\/r/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
