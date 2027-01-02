import { setup } from './helpers';

describe('agent tools (integration with mock adapters)', () => {
  it('memory.save then memory.search', async () => {
    const { registry } = setup();
    await registry.execute('memory.save', { kind: 'idea', title: 'Podcast over AI' });
    const found = await registry.execute<unknown[]>('memory.search', { q: 'Podcast' });
    expect(found.status === 'ok' && found.data).toHaveLength(1);
  });

  it('projects.create and tasks.create link task to project', async () => {
    const { registry, memory } = setup();
    const project = await registry.execute<{ id: string }>('projects.create', { title: 'Website', goal: 'Meer leads' });
    const projectId = project.status === 'ok' ? project.data.id : '';
    await registry.execute('tasks.create', { title: 'Wireframes', projectId, dueDate: '2026-12-20' });
    const task = memory.items.find((e) => e.kind === 'task');
    expect(task?.relations).toEqual([{ targetId: projectId, type: 'part_of' }]);
    expect(task?.meta.dueDate).toBe('2026-12-20');
    expect(memory.items.find((e) => e.kind === 'project')?.meta.goal).toBe('Meer leads');
  });

  it('content.draft stores a versioned draft with rationale and demo origin', async () => {
    const { registry, deps } = setup();
    const result = await registry.execute<{ id: string; versions: { rationale: string; source: { origin: string } }[] }>('content.draft', {
      idea: 'Focus',
      goal: 'Inspireren',
      audience: 'Makers',
      style: 'Persoonlijk',
      format: 'linkedin_post',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.origin).toBe('demo');
    expect(result.data.versions[0].rationale).toMatch(/LinkedIn/);
    expect(result.data.versions[0].source.origin).toBe('demo');
    expect(await deps.content.get(result.data.id)).toBeDefined();
  });

  it('content.repurpose creates one derived draft per format', async () => {
    const { registry } = setup();
    const first = await registry.execute<{ id: string }>('content.draft', { idea: 'X', goal: 'G', audience: 'A', style: 'S', format: 'linkedin_post' });
    const id = first.status === 'ok' ? first.data.id : '';
    const result = await registry.execute<{ derivedFrom: string; brief: { format: string } }[]>('content.repurpose', {
      draftId: id,
      formats: ['x_post', 'carousel'],
    });
    expect(result.status === 'ok' && result.data.map((d) => d.brief.format)).toEqual(['x_post', 'carousel']);
    expect(result.status === 'ok' && result.data.every((d) => d.derivedFrom === id)).toBe(true);
  });

  it('content.repurpose fails cleanly for unknown drafts', async () => {
    const { registry } = setup();
    const result = await registry.execute('content.repurpose', { draftId: 'nope', formats: ['x_post'] });
    expect(result).toMatchObject({ status: 'error' });
  });

  it('video.prepare returns suggestions without rendering', async () => {
    const { registry, videoJobs } = setup();
    const result = await registry.execute('video.prepare', { topic: 'Ochtendroutine', operation: 'hooks_titles', projectId: 'vpr_1' });
    expect(result.status).toBe('ok');
    expect(videoJobs.started).toEqual([]);
    expect(videoJobs.suggestions).toMatchObject([{ projectId: 'vpr_1', field: 'hooks' }]);
  });

  it('graphify.query and graphify.impact label demo data when unconfigured', async () => {
    const { registry } = setup();
    const q = await registry.execute('graphify.query', { question: 'Waar zit de router?' });
    const i = await registry.execute('graphify.impact', { target: 'src/a.ts' });
    expect(q.status === 'ok' && q.origin).toBe('demo');
    expect(i.status === 'ok' && i.origin).toBe('demo');
  });

  it('github.read reads a file and refuses path traversal', async () => {
    const { registry } = setup({ 'src/a.ts': 'export const a = 1;' });
    expect((await registry.execute('github.read', { path: 'src/a.ts' })).status).toBe('ok');
    expect((await registry.execute('github.read', { path: '../etc/passwd' })).status).toBe('error');
    expect((await registry.execute('github.read', { path: 'missing.ts' })).status).toBe('error');
  });

  it('github.prepare_change builds diff, impact, risks and changelog without writing', async () => {
    const { registry, github } = setup({ 'src/a.ts': 'export const a = 1;\n' });
    const result = await registry.execute<{ id: string; diff: string; risks: string[]; changelog: string; files: { before: string }[] }>(
      'github.prepare_change',
      {
        title: 'Verhoog a',
        summary: 'a wordt 2',
        files: [
          { path: 'src/a.ts', action: 'modify', after: 'export const a = 2;\n', reason: 'nieuwe waarde' },
          { path: 'src/b.ts', action: 'create', after: 'export const b = 1;\n', reason: 'nieuw bestand' },
        ],
      },
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.data.files[0].before).toBe('export const a = 1;\n');
    expect(result.data.diff).toContain('+export const a = 2;');
    expect(result.data.diff).toContain('--- /dev/null');
    expect(result.data.risks.join(' ')).toMatch(/Graphify/);
    expect(result.data.changelog).toContain('src/b.ts');
    expect(github.createdPullRequests).toHaveLength(0);
  });

  it('github.prepare_change refuses .env files', async () => {
    const { registry } = setup();
    const result = await registry.execute('github.prepare_change', {
      title: 'Secrets',
      summary: '',
      files: [{ path: '.env', action: 'create', after: 'X=1', reason: 'nope' }],
    });
    expect(result.status).toBe('error');
  });

  it('github.create_pull_request needs approval, never targets main, and opens the PR after approval', async () => {
    const { registry, github } = setup({ 'src/a.ts': 'a' });
    const change = await registry.execute<{ id: string }>('github.prepare_change', {
      title: 'Wijzig a',
      summary: 's',
      files: [{ path: 'src/a.ts', action: 'modify', after: 'b', reason: 'test' }],
    });
    const changeSetId = change.status === 'ok' ? change.data.id : '';

    expect((await registry.execute('github.create_pull_request', { changeSetId, branch: 'main' })).status).toBe('error');

    const pending = await registry.execute('github.create_pull_request', { changeSetId, branch: 'feat/a' });
    expect(pending.status).toBe('pending_approval');
    expect(github.createdPullRequests).toHaveLength(0);

    const approvalId = pending.status === 'pending_approval' ? pending.approvalId : '';
    const done = await registry.approveAndRun(approvalId);
    expect(done.status).toBe('ok');
    expect(github.createdPullRequests[0]).toMatchObject({ branch: 'feat/a', base: 'main' });
  });

  it('github.create_pull_request refuses when the file moved on GitHub after preparing, and writes nothing', async () => {
    const { registry, github, deps } = setup({ 'src/a.ts': 'a' });
    const change = await registry.execute<{ id: string; files: { baseSha?: string }[] }>('github.prepare_change', {
      title: 'Wijzig a',
      summary: 's',
      files: [{ path: 'src/a.ts', action: 'modify', after: 'b', reason: 'test' }],
    });
    if (change.status !== 'ok') throw new Error('prepare failed');
    expect(change.data.files[0].baseSha).toMatch(/^[0-9a-f]{40}$/);
    const pending = await registry.execute('github.create_pull_request', { changeSetId: change.data.id, branch: 'feat/a' });
    github.setFile('src/a.ts', 'iemand anders was eerder');
    const done = await registry.approveAndRun(pending.status === 'pending_approval' ? pending.approvalId : '');
    expect(done.status).toBe('error');
    expect(done.status === 'error' && done.error).toMatch(/src\/a\.ts.*opnieuw voor/);
    expect(github.createdPullRequests).toHaveLength(0);
    expect((await deps.changes.get(change.data.id))?.status).not.toBe('pr_opened');
  });

  it('github.create_pull_request can delete a file and records the opened PR on the change', async () => {
    const { registry, github, deps } = setup({ 'old.ts': 'weg' });
    const change = await registry.execute<{ id: string }>('github.prepare_change', {
      title: 'Opruimen',
      summary: '',
      files: [{ path: 'old.ts', action: 'delete', after: '', reason: 'niet meer gebruikt' }],
    });
    if (change.status !== 'ok') throw new Error('prepare failed');
    // Without the separate tick for removing code, nothing is written, even after approval.
    const unconfirmed = await registry.execute('github.create_pull_request', { changeSetId: change.data.id, branch: 'chore/zonder' });
    const refused = await registry.approveAndRun(unconfirmed.status === 'pending_approval' ? unconfirmed.approvalId : '');
    expect(refused.status === 'error' && refused.error).toMatch(/verwijdert code/);
    expect(github.createdPullRequests).toHaveLength(0);

    const pending = await registry.execute('github.create_pull_request', { changeSetId: change.data.id, branch: 'chore/opruimen', confirmRemovals: true });
    expect((await registry.approveAndRun(pending.status === 'pending_approval' ? pending.approvalId : '')).status).toBe('ok');
    expect(github.createdPullRequests[0].files).toEqual([{ path: 'old.ts', delete: true, expectedSha: expect.stringMatching(/^[0-9a-f]{40}$/) }]);
    expect(await deps.changes.get(change.data.id)).toMatchObject({ status: 'pr_opened', branch: 'chore/opruimen', pullRequest: { number: 1, demo: true } });
  });

  it('github.prepare_change checks that the action fits the repository', async () => {
    const { registry } = setup({ 'src/a.ts': 'a' });
    const modifyMissing = await registry.execute('github.prepare_change', { title: 'x x x', summary: '', files: [{ path: 'src/nope.ts', action: 'modify', after: 'b', reason: 'test' }] });
    expect(modifyMissing.status === 'error' && modifyMissing.error).toMatch(/bestaat niet/);
    const createExisting = await registry.execute('github.prepare_change', { title: 'x x x', summary: '', files: [{ path: 'src/a.ts', action: 'create', after: 'b', reason: 'test' }] });
    expect(createExisting.status === 'error' && createExisting.error).toMatch(/bestaat al/);
  });

  it('notifications.prepare only stores a draft', async () => {
    const { registry, deps } = setup();
    const result = await registry.execute('notifications.prepare', { channel: 'email', to: 'team', body: 'Hoi' });
    expect(result.status === 'ok' && (result.data as { status: string }).status).toBe('draft');
    expect(await deps.notifications.list()).toHaveLength(1);
  });
});

describe('provenance', () => {
  it('marks items stored from demo input as demo and tags them', async () => {
    const { registry, memory } = setup();
    await registry.execute('memory.save', { kind: 'idea', title: 'demo idee' }, { sourceOrigin: 'demo' });
    await registry.execute('tasks.create', { title: 'demo taak' }, { sourceOrigin: 'demo' });
    for (const e of memory.items) {
      expect(e.source.origin).toBe('demo');
      expect(e.tags).toContain('demo');
    }
  });

  it('an automation cannot save to memory directly; it only writes drafts', async () => {
    const { registry, memory } = setup();
    const r = await registry.execute('memory.save', { kind: 'note', title: 'auto' }, { requestedBy: 'automation' });
    expect(r).toMatchObject({ status: 'error', error: expect.stringContaining('alleen concepten') });
    expect(memory.items).toHaveLength(0);
  });
});
