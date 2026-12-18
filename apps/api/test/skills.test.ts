import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from './helpers';

describe('skills as versioned files over HTTP', () => {
  it('edit → new version (inert) → activate → download → prepare as code change', async () => {
    const s = await startServer();
    try {
      const name = 'content-writer';
      const current = (await s.call('GET', `/api/skills/${name}/versions/1.0.0`)).json;
      expect(current.source).toBe('repo');
      const next = (await s.call('GET', `/api/skills/${name}/next-version?part=minor`)).json.version;
      expect(next).toBe('1.1.0');

      const bad = await s.call('POST', `/api/skills/${name}/versions`, { text: JSON.stringify({ ...current.file, version: next, tests: [] }) });
      expect(bad.status).toBe(400);
      expect(bad.json.error).toContain('minstens één testgeval');
      expect((await s.call('POST', `/api/skills/${name}/versions`, { text: JSON.stringify({ ...current.file, name: 'iets-anders', version: next }) })).status).toBe(400);

      const saved = await s.call('POST', `/api/skills/${name}/versions`, { text: JSON.stringify({ ...current.file, version: next, changelog: 'scherper' }) });
      expect(saved.json).toMatchObject({ activeVersion: '1.0.0', versions: [{ version: '1.1.0', source: 'local' }, { version: '1.0.0', source: 'repo' }] });

      expect((await s.call('POST', `/api/skills/${name}/activate`, { version: '1.1.0' })).json.activeVersion).toBe('1.1.0');

      const file = await fetch(`${s.base}/api/skills/${name}/versions/1.1.0/file`);
      expect(file.headers.get('content-disposition')).toContain('content-writer-1.1.0.skill.json');
      expect(JSON.parse(await file.text()).changelog).toBe('scherper');

      const change = await s.call('POST', `/api/skills/${name}/versions/1.1.0/prepare-change`);
      expect(change.json).toMatchObject({ files: [{ path: 'skills/content-writer/1.1.0.skill.json', action: 'create' }] });
      expect(change.json.diff).toContain('+  "version": "1.1.0"');
      expect((await s.call('POST', `/api/skills/${name}/versions/1.0.0/prepare-change`)).status).toBe(409);

      expect((await s.call('DELETE', `/api/skills/${name}/versions/1.0.0`)).status).toBe(409);
      expect((await s.call('GET', `/api/skills/nope/versions/1.0.0`)).status).toBe(404);
    } finally {
      await s.close();
    }
  });

  it('skills made in the app and their activation survive a restart; wiping data removes them', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'sbos-data-'));
    const file = {
      name: 'podcast-planner',
      version: '1.0.0',
      description: 'Plant podcastafleveringen.',
      instructions: '',
      allowedTools: ['memory.search'],
      risk: 'low',
      approval: { requireApprovalFor: [], notes: [] },
      inputSchema: { type: 'object', properties: {} },
      outputSchema: { type: 'object', properties: {} },
      tests: [{ name: 'leeg', input: {}, expectOutputKeys: [] }],
      changelog: '',
    };
    let s = await startServer({}, { dataDir, mode: 'demo' });
    expect((await s.call('POST', '/api/skills', { text: JSON.stringify(file) })).json.status).toBe('proposed');
    await s.call('POST', '/api/skills/podcast-planner/activate', { version: '1.0.0' });
    await s.close();

    s = await startServer({}, { dataDir, mode: 'demo' });
    try {
      const listed = (await s.call('GET', '/api/skills')).json.skills.find((x: { name: string }) => x.name === 'podcast-planner');
      expect(listed).toMatchObject({ status: 'active', source: 'local' });
      await s.call('DELETE', '/api/data?confirm=DELETE-ALL');
      expect((await s.call('GET', '/api/skills')).json.skills.some((x: { name: string }) => x.name === 'podcast-planner')).toBe(false);
    } finally {
      await s.close();
    }
  });
});

describe('skill state across a restart', () => {
  it('keeps your own versions, the active version and on/off', async () => {
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { createApp } = await import('../src/app');
    const dir = mkdtempSync(join(tmpdir(), 'sbos-skillstate-'));
    const open = () => createApp({ env: {}, mode: 'live', dbPath: join(dir, 'db.sqlite'), skillsDir: join(dir, 'skills') });

    const first = open();
    const current = first.skills.getVersion('code-reviewer', '1.2.0')!;
    const next = { ...JSON.parse(current.text), version: '1.2.1', changelog: 'strenger' };
    first.skills.save(JSON.stringify(next), 'new_version');
    first.skills.activate('code-reviewer', '1.2.1');
    first.skills.setStatus('daily-planner', 'disabled');
    first.close();

    const second = open();
    const reviewer = second.skills.summary('code-reviewer')!;
    expect(reviewer).toMatchObject({ activeVersion: '1.2.1', status: 'active' });
    expect(reviewer.versions.map((v) => v.version)).toContain('1.2.1');
    expect(second.skills.summary('daily-planner')?.status).toBe('disabled');
    second.close();
  });
});
