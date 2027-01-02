import { DEMO_REPO_FILES, MockGitHubClient } from '@sbos/providers';
import { demoVideoJob, startServer } from './helpers';

type Approval = { id: string; status: string; input: Record<string, string>; preview?: string; details?: { action: string; target: string; sends: string; files: { path: string; change: string }[] }; editable?: { key: string }[]; history?: { kind: string; error?: string }[]; error?: string };

async function requestPr(s: Awaited<ReturnType<typeof startServer>>) {
  const prep = await s.call('POST', '/api/tools/github.prepare_change', {
    input: { title: 'README bijwerken', summary: 'tekst', files: [{ path: 'README.md', action: 'modify', after: '# Nieuw (DEMO DATA)\n', reason: 'duidelijker' }] },
  });
  const req = await s.call('POST', `/api/code/changes/${prep.json.data.id}/request`, { branch: 'docs/readme' });
  const approvals = (await s.call('GET', '/api/approvals?status=pending')).json as Approval[];
  return { changeId: prep.json.data.id as string, approval: approvals.find((a) => a.id === req.json.approvalId)! };
}

describe('Approval Center', () => {
  it('every approval shows action, target, what is sent, files and risk', async () => {
    const s = await startServer();
    try {
      const { approval } = await requestPr(s);
      expect(approval.details).toEqual({
        action: expect.stringContaining('pull request naar "main"'),
        target: 'demo/voorbeeld-repo (DEMO DATA) · docs/readme → main',
        sends: expect.stringContaining('naar GitHub'),
        files: [{ path: 'README.md', change: 'wijzigen' }],
      });
      expect(approval.editable?.map((f) => f.key)).toEqual(['branch', 'base']);

      const { job } = demoVideoJob(s.app, 'thumbnail');
      const v = await s.call('POST', '/api/tools/video.render', { input: { jobId: job.id } });
      const video = ((await s.call('GET', '/api/approvals')).json as Approval[]).find((a) => a.id === v.json.approvalId)!;
      expect(video.details?.sends).toMatch(/Niets/);
      expect(video.details?.target).toMatch(/DEMO DATA/);
    } finally {
      await s.close();
    }
  });

  it('edit: only allowed fields, re-validated, preview rebuilt, still pending', async () => {
    const s = await startServer();
    try {
      const { approval } = await requestPr(s);
      const edited = (await s.call('POST', `/api/approvals/${approval.id}/edit`, { changes: { branch: 'docs/readme-v2' }, note: 'betere naam' })).json as Approval;
      expect(edited).toMatchObject({ status: 'pending', input: { branch: 'docs/readme-v2' }, history: [{ kind: 'edited' }] });
      expect(edited.preview).toContain('Nieuwe branch docs/readme-v2');
      expect(edited.details?.target).toContain('docs/readme-v2 → main');
      expect((await s.call('GET', `/api/code/changes/${edited.input.changeSetId}`)).json.branch).toBe('docs/readme-v2');

      expect((await s.call('POST', `/api/approvals/${approval.id}/edit`, { changes: { changeSetId: 'iets-anders' } })).status).toBe(400);
      expect((await s.call('POST', `/api/approvals/${approval.id}/edit`, { changes: { branch: 'main' } })).status).toBe(400);

      await s.call('POST', `/api/approvals/${approval.id}/approve`, {});
      expect((await s.call('POST', `/api/approvals/${approval.id}/edit`, { changes: { branch: 'x' } })).status).toBe(409);
    } finally {
      await s.close();
    }
  });

  it('retry: a failed request goes back in the queue, needs approval again, and the change waits again', async () => {
    const github = new MockGitHubClient({ ...DEMO_REPO_FILES });
    const s = await startServer({}, { providers: { github } });
    try {
      const { approval, changeId } = await requestPr(s);
      const original = DEMO_REPO_FILES['README.md'];
      github.setFile('README.md', 'iemand anders veranderde dit\n');
      await s.call('POST', `/api/approvals/${approval.id}/approve`, {});
      const failed = ((await s.call('GET', '/api/approvals?status=failed')).json as Approval[])[0];
      expect(failed.id).toBe(approval.id);
      expect((await s.call('GET', `/api/code/changes/${changeId}`)).json.status).toBe('failed');

      expect((await s.call('POST', `/api/approvals/${approval.id}/retry`)).json).toMatchObject({ status: 'pending', history: [{ kind: 'retried', error: failed.error }] });
      expect((await s.call('GET', `/api/code/changes/${changeId}`)).json.status).toBe('awaiting_approval');
      expect((await s.call('POST', `/api/approvals/${approval.id}/retry`)).status).toBe(409);
      // Nothing ran on its own.
      expect((await s.call('GET', `/api/code/changes/${changeId}`)).json.pullRequest).toBeUndefined();

      github.setFile('README.md', original);
      await s.call('POST', `/api/approvals/${approval.id}/approve`, {});
      expect((await s.call('GET', `/api/code/changes/${changeId}`)).json.status).toBe('pr_opened');
    } finally {
      await s.close();
    }
  });
});
