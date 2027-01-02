import { ALL_TOOLS, ToolRegistry } from '../src';
import { setup } from './helpers';

describe('ToolRegistry', () => {
  it('registers all 38 tools with schema, policy and required connections', () => {
    const { registry } = setup();
    const tools = registry.describe();
    expect(tools).toHaveLength(38);
    expect(tools.find((t) => t.name === 'content.draft')?.requires).toEqual(['model']);
    expect(tools.find((t) => t.name === 'brain.today')?.requires).toEqual([]);
    for (const t of tools) {
      expect(t.inputSchema).toBeTypeOf('object');
      expect(['auto', 'approval']).toContain(t.policy);
    }
  });

  it('requires approval for external write tools', () => {
    const { registry } = setup();
    const approvalTools = registry.describe().filter((t) => t.policy === 'approval').map((t) => t.name);
    expect(approvalTools.sort()).toEqual(['content.approve', 'content.schedule', 'github.create_pull_request', 'trading.change', 'video.render', 'web.search', 'youtube.approve_part', 'youtube.publish', 'youtube.upload']);
  });

  it('rejects invalid input and logs the error', async () => {
    const { registry, logs } = setup();
    const result = await registry.execute('memory.save', { kind: 'nope', title: '' });
    expect(result.status).toBe('error');
    expect(logs.entries.at(-1)?.status).toBe('error');
  });

  it('rejects unknown tools', async () => {
    const { registry } = setup();
    expect((await registry.execute('shell.exec', {})).status).toBe('error');
  });

  it('runs auto tools immediately and logs with origin', async () => {
    const { registry, logs } = setup();
    const result = await registry.execute('tasks.create', { title: 'Schrijf docs', priority: 'high' });
    expect(result.status).toBe('ok');
    expect(logs.entries.at(-1)).toMatchObject({ tool: 'tasks.create', status: 'ok', origin: 'memory' });
  });

  it('queues approval tools and only runs them after approval', async () => {
    const { registry, approvals, videoJobs } = setup();
    const pending = await registry.execute('video.render', { jobId: 'vjb_1', label: 'Render: intro' }, { rationale: 'test' });
    expect(pending.status).toBe('pending_approval');
    expect(videoJobs.started).toEqual([]);

    const approvalId = pending.status === 'pending_approval' ? pending.approvalId : '';
    const stored = await approvals.get(approvalId);
    expect(stored).toMatchObject({ status: 'pending', toolName: 'video.render', rationale: 'test' });
    expect(stored?.preview).toContain('Provider: mock');

    const done = await registry.approveAndRun(approvalId);
    expect(done.status).toBe('ok');
    expect(videoJobs.started).toEqual(['vjb_1']);
    expect((await approvals.get(approvalId))?.status).toBe('executed');
  });

  it('blocks execution with a forged or mismatched approval', async () => {
    const { registry } = setup();
    const pending = await registry.execute('video.render', { jobId: 'vjb_2' });
    const approvalId = pending.status === 'pending_approval' ? pending.approvalId : '';
    // not yet approved
    expect((await registry.execute('video.render', { jobId: 'vjb_other' }, { approvalId })).status).toBe('error');
    // unknown id
    expect((await registry.execute('video.render', { jobId: 'vjb_2' }, { approvalId: 'apr_fake' })).status).toBe('error');
  });

  it('the global pause wins over an approval: external actions stay pending, local ones still run', async () => {
    const { deps, approvals, logs, videoJobs } = setup();
    let paused = true;
    const registry = new ToolRegistry(deps, approvals, logs, () => paused);
    for (const tool of ALL_TOOLS) registry.register(tool);
    const pending = await registry.execute('video.render', { jobId: 'vjb_3' });
    const id = pending.status === 'pending_approval' ? pending.approvalId : '';
    await expect(registry.approveAndRun(id)).rejects.toMatchObject({ status: 423, message: expect.stringMatching(/op pauze/) });
    expect(videoJobs.started).toEqual([]);
    expect((await approvals.get(id))?.status).toBe('pending');
    paused = false;
    expect((await registry.approveAndRun(id)).status).toBe('ok');
    expect(videoJobs.started).toEqual(['vjb_3']);
  });

  it('rejected approvals cannot be run', async () => {
    const { registry } = setup();
    const pending = await registry.execute('video.render', { jobId: 'vjb_2' });
    const approvalId = pending.status === 'pending_approval' ? pending.approvalId : '';
    await registry.reject(approvalId, 'nee');
    await expect(registry.approveAndRun(approvalId)).rejects.toThrow(/rejected/);
  });

  it('redacts secrets in logs', async () => {
    const { registry, logs } = setup();
    await registry.execute('memory.save', { kind: 'note', title: 'x', meta: { apiKey: 'sk-ant-secretsecretsecret' } });
    expect(JSON.stringify(logs.entries.at(-1))).not.toContain('secretsecret');
  });
});
