import { startServer } from './helpers';

async function prepared(s: Awaited<ReturnType<typeof startServer>>) {
  const r = await s.call('POST', '/api/tools/github.prepare_change', {
    input: { title: 'README bijwerken', summary: 'kleine tekst', files: [{ path: 'README.md', action: 'modify', after: '# Nieuw (DEMO DATA)\n', reason: 'duidelijker' }] },
  });
  expect(r.json.status).toBe('ok');
  return r.json.data as { id: string };
}

describe('Code Lab changes', () => {
  it('draft → awaiting approval → pull request opened, only after approval', async () => {
    const s = await startServer();
    try {
      const change = await prepared(s);
      expect((await s.call('GET', `/api/code/changes/${change.id}`)).json.status).toBe('draft');
      const req = await s.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'docs/readme' });
      expect(req.json).toMatchObject({ status: 'awaiting_approval', branch: 'docs/readme', base: 'main' });
      expect((await s.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'docs/readme' })).status).toBe(409);
      expect((await s.call('DELETE', `/api/code/changes/${change.id}`)).status).toBe(409);

      const approval = ((await s.call('GET', '/api/approvals?status=pending')).json as { id: string; preview: string }[]).find((a) => a.id === req.json.approvalId)!;
      expect(approval.preview).toContain('+# Nieuw (DEMO DATA)');
      expect(approval.preview).toContain('Nieuwe branch docs/readme vanaf main');

      await s.call('POST', `/api/approvals/${req.json.approvalId}/approve`, {});
      expect((await s.call('GET', `/api/code/changes/${change.id}`)).json).toMatchObject({ status: 'pr_opened', pullRequest: { number: 1, demo: true } });
    } finally {
      await s.close();
    }
  });

  it('a rejection comes back with the reason, after which it can be offered again or deleted', async () => {
    const s = await startServer();
    try {
      const change = await prepared(s);
      const req = await s.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'docs/readme' });
      await s.call('POST', `/api/approvals/${req.json.approvalId}/reject`, { note: 'eerst tests' });
      expect((await s.call('GET', '/api/code/changes')).json[0]).toMatchObject({ status: 'rejected', decisionNote: 'eerst tests' });
      expect((await s.call('DELETE', `/api/code/changes/${change.id}`)).status).toBe(204);
      expect((await s.call('GET', `/api/code/changes/${change.id}`)).status).toBe(404);
    } finally {
      await s.close();
    }
  });

  it('refuses main as the branch', async () => {
    const s = await startServer();
    try {
      const change = await prepared(s);
      const r = await s.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'main' });
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.json)).toMatch(/main/);
    } finally {
      await s.close();
    }
  });

  it('refuses production branches, an existing branch name, and the base itself', async () => {
    const s = await startServer();
    try {
      const change = await prepared(s);
      for (const branch of ['production', 'release/2.0', 'gh-pages']) {
        const r = await s.call('POST', `/api/code/changes/${change.id}/request`, { branch });
        expect(r.status).toBe(400);
        expect(JSON.stringify(r.json)).toMatch(/productie- of releasebranch/);
      }
      expect((await s.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'feat/x', base: 'feat/x' })).status).toBe(400);
    } finally {
      await s.close();
    }
  });

  it('never reads or writes secret files, and hides secret values in code it reads', async () => {
    const s = await startServer();
    try {
      for (const path of ['.env', 'config/credentials.json', 'id_rsa']) {
        const read = await s.call('POST', '/api/tools/github.read', { input: { path } });
        expect(read.status).toBe(400);
        expect(read.json.error).toMatch(/geheimen/);
      }
      const prep = await s.call('POST', '/api/tools/github.prepare_change', { input: { title: 'Sleutel', summary: '', files: [{ path: 'src/x.ts', action: 'create', after: `export const k = "${['sk-ant-', 'api03-', 'Z'.repeat(30)].join('')}";`, reason: 'test reden' }] } });
      expect(prep.status).toBeGreaterThanOrEqual(400);
      expect(prep.json.error).toMatch(/geheim/);
      const masked = await s.call('POST', '/api/tools/github.prepare_change', { input: { title: 'Masker', summary: '', files: [{ path: 'src/y.ts', action: 'create', after: 'const a = "[GEHEIM VERBORGEN]";', reason: 'test reden' }] } });
      expect(masked.json.error).toMatch(/verborgen geheim/);
    } finally {
      await s.close();
    }
  });

  it('a change that removes code needs its own confirmation, and shows line counts, risks and test state', async () => {
    const s = await startServer();
    try {
      const r = await s.call('POST', '/api/tools/github.prepare_change', {
        input: { title: 'Notes opruimen', summary: '', files: [{ path: 'src/notes.ts', action: 'delete', after: '', reason: 'niet meer gebruikt' }], testsToAdd: [] },
      });
      const change = r.json.data;
      expect(change.files[0]).toMatchObject({ action: 'delete', added: 0, removed: 5 });
      expect(change.risks.join(' ')).toMatch(/apart bevestigen/);
      expect((await s.call('GET', `/api/code/changes/${change.id}/checks`)).json).toMatchObject({ state: 'not_run', runs: [] });

      const refused = await s.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'chore/opruimen' });
      expect(refused.status).toBe(400);
      expect(JSON.stringify(refused.json)).toMatch(/verwijdert code/);

      const req = await s.call('POST', `/api/code/changes/${change.id}/request`, { branch: 'chore/opruimen', confirmRemovals: true });
      expect(req.json.status).toBe('awaiting_approval');
      const approval = ((await s.call('GET', '/api/approvals?status=pending')).json as { id: string; preview: string }[]).find((a) => a.id === req.json.approvalId)!;
      expect(approval.preview).toMatch(/Verwijdert code in: src\/notes.ts \(door jou bevestigd: ja\)/);
      expect(approval.preview).toMatch(/Tests: nog niet gedraaid/);
      await s.call('POST', `/api/approvals/${req.json.approvalId}/approve`, {});
      const checks = (await s.call('GET', `/api/code/changes/${change.id}/checks`)).json;
      expect(checks).toMatchObject({ state: 'passed', demo: true, ref: 'chore/opruimen' });
    } finally {
      await s.close();
    }
  });

  it('shows a read-only repository overview', async () => {
    const s = await startServer();
    try {
      const o = (await s.call('GET', '/api/code/overview')).json;
      expect(o).toMatchObject({ demo: true, github: { state: 'demo' } });
      expect(o.branches[0]).toMatchObject({ name: 'main', default: true, protected: true });
      expect(o.commits.length).toBeGreaterThan(0);
    } finally {
      await s.close();
    }
  });

  it('explains code with GitHub and Graphify as sources, and saves it as a concept note', async () => {
    const s = await startServer();
    try {
      const r = await s.call('POST', '/api/tools/code.explain', { input: { mode: 'explain', path: 'src/notes.ts' } });
      expect(r.json.status).toBe('ok');
      expect(r.json.origin).toBe('demo');
      expect(r.json.data.sources.map((x: { kind: string }) => x.kind)).toEqual(expect.arrayContaining(['github', 'graphify']));
      expect(r.json.data.note.title).toBe('Code-uitleg: src/notes.ts');
      const err = await s.call('POST', '/api/tools/code.explain', { input: { mode: 'error', errorText: 'TypeError: x is undefined\n    at saveNote (src/notes.ts:2:10)' } });
      expect(err.json.status).toBe('ok');
      expect(err.json.data.sources[0]).toMatchObject({ kind: 'user' });
      const secret = await s.call('POST', '/api/tools/code.explain', { input: { mode: 'improve', path: '.env' } });
      expect(secret.status).toBe(400);
      expect(secret.json.error).toMatch(/geheimen/);
    } finally {
      await s.close();
    }
  });
});
