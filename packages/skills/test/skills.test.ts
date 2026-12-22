import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { APPROVAL_TOOLS, MemorySkillState, REPO_SKILLS_DIR, SkillLibrary, checkSkillFile, compareSemver, skillFileSchema } from '../src';

const tmp = () => mkdtempSync(join(tmpdir(), 'skills-test-'));
const shipped = () => new SkillLibrary({ localDir: tmp() });

function fileFor(name: string, version: string, extra: object = {}) {
  return {
    name,
    version,
    description: 'Een skill om mee te testen.',
    instructions: '## Doel\nTesten.',
    allowedTools: ['memory.search'],
    risk: 'low',
    approval: { requireApprovalFor: [], notes: [] },
    inputSchema: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] },
    outputSchema: { type: 'object', properties: { answer: { type: 'string' } } },
    tests: [{ name: 'vraag', input: { q: 'x' }, expectOutputKeys: ['answer'] }],
    changelog: 'test',
    ...extra,
  };
}

describe('shipped skill files', () => {
  it('loads the 16 starter skills from skills/ without problems', () => {
    const lib = shipped();
    expect(lib.loadProblems).toEqual([]);
    expect(lib.list().map((s) => s.name)).toEqual([
      'code-builder',
      'code-reviewer',
      'content-writer',
      'cost-saver',
      'daily-planner',
      'graphify-analyst',
      'idea-organizer',
      'marketing-planner',
      'project-manager',
      'research-assistant',
      'short-checker',
      'social-media-strategist',
      'story-scout',
      'trading-analyst',
      'video-editor',
      'youtube-coach',
    ]);
    expect(lib.list().every((s) => s.status === 'active' && s.source === 'repo' && s.instructions.startsWith('## Doel'))).toBe(true);
  });

  it('every shipped skill that may use an approval tool lists it under approval', () => {
    for (const s of shipped().list()) for (const t of s.allowedTools) if (APPROVAL_TOOLS.includes(t)) expect(s.approval.requireApprovalFor).toContain(t);
  });

  it('skill.schema.json matches the file format', () => {
    const schema = JSON.parse(readFileSync(join(REPO_SKILLS_DIR, 'skill.schema.json'), 'utf8'));
    expect(schema).toEqual(JSON.parse(JSON.stringify(z.toJSONSchema(skillFileSchema, { io: 'input' }))));
  });
});

describe('checking a skill file', () => {
  it('accepts a valid file', () => {
    expect(checkSkillFile(JSON.stringify(fileFor('test-skill', '1.0.0'))).ok).toBe(true);
  });

  it('explains every problem in plain words', () => {
    const bad = checkSkillFile(
      fileFor('test-skill', '1.0.0', {
        allowedTools: ['memory.search', 'video.render'],
        tests: [{ name: 'fout', input: { q: 3 }, expectOutputKeys: ['nope'] }],
      }),
    );
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.problems).toEqual([
      'video.render schrijft naar buiten of kost geld: zet hem in approval.requireApprovalFor',
      'testgeval "fout" past niet bij inputSchema',
      'testgeval "fout" verwacht "nope", maar dat staat niet in outputSchema',
    ]);
    expect(checkSkillFile('{niet json').ok).toBe(false);
    const wrong = checkSkillFile(fileFor('Test Skill', '1.0', { allowedTools: ['bestaat.niet'] }));
    expect(!wrong.ok && wrong.problems.join(' ')).toMatch(/kebab-case.*semver|semver.*kebab-case/s);
  });
});

describe('versions', () => {
  it('a new version is saved as a file, is inert until activated, and the choice survives a restart', () => {
    const local = tmp();
    const state = new MemorySkillState();
    const lib = new SkillLibrary({ localDir: local, state });
    const current = lib.getVersion('content-writer', lib.get('content-writer')!.version)!;
    const next = { ...current.file, version: lib.nextVersion('content-writer', 'minor'), allowedTools: ['content.draft'], changelog: 'minder tools' };

    expect(() => lib.save({ ...next, version: '0.0.1' }, 'new_version')).toThrow(/moet hoger zijn/);
    const saved = lib.save(next, 'new_version');
    expect(saved.versions.map((v) => [v.version, v.source])).toEqual([
      ['1.1.0', 'local'],
      ['1.0.0', 'repo'],
    ]);
    expect(saved.activeVersion).toBe('1.0.0');
    expect(JSON.parse(readFileSync(join(local, 'content-writer', '1.1.0.skill.json'), 'utf8')).changelog).toBe('minder tools');
    expect(lib.isToolAllowed('content-writer', 'memory.search')).toBe(true);

    lib.activate('content-writer', '1.1.0');
    expect(lib.isToolAllowed('content-writer', 'memory.search')).toBe(false);

    const again = new SkillLibrary({ localDir: local, state });
    expect(again.get('content-writer')).toMatchObject({ version: '1.1.0', status: 'active' });

    expect(() => again.deleteLocal('content-writer', '1.1.0')).toThrow(/Activeer eerst een andere versie/);
    expect(() => again.deleteLocal('content-writer', '1.0.0')).toThrow(/codewijziging/);
    again.activate('content-writer', '1.0.0');
    again.deleteLocal('content-writer', '1.1.0');
    expect(again.summary('content-writer')!.versions).toHaveLength(1);
  });

  it('a new or proposed skill is off until you activate it', () => {
    const lib = shipped();
    const made = lib.save(fileFor('my-skill', '1.0.0'), 'new_skill');
    expect(made).toMatchObject({ status: 'proposed', source: 'local' });
    expect(lib.isToolAllowed('my-skill', 'memory.search')).toBe(false);
    expect(() => lib.save(fileFor('my-skill', '1.0.0'), 'new_skill')).toThrow(/bestaat al/);
    lib.activate('my-skill', '1.0.0');
    expect(lib.isToolAllowed('my-skill', 'memory.search')).toBe(true);

    const proposed = lib.propose({ name: 'pr-helper', description: 'Helpt met pull requests.', allowedTools: ['github.create_pull_request'], risk: 'high', reason: 'vaak nodig' });
    expect(proposed).toMatchObject({ status: 'proposed', approval: { requireApprovalFor: ['github.create_pull_request'] } });
    expect(lib.isToolAllowed('pr-helper', 'github.create_pull_request')).toBe(false);
  });

  it('disabled skills may not use their tools', () => {
    const lib = shipped();
    lib.setStatus('content-writer', 'disabled');
    expect(lib.isToolAllowed('content-writer', 'content.draft')).toBe(false);
  });

  it('reports broken files instead of ignoring them', () => {
    const local = tmp();
    mkdirSync(join(local, 'kapot'));
    writeFileSync(join(local, 'kapot', '1.0.0.skill.json'), '{"name":"kapot"}');
    mkdirSync(join(local, 'verkeerd'));
    writeFileSync(join(local, 'verkeerd', '2.0.0.skill.json'), JSON.stringify(fileFor('verkeerd', '1.0.0')));
    const lib = new SkillLibrary({ localDir: local });
    expect(lib.loadProblems.map((p) => p.path)).toEqual(['lokaal/kapot/1.0.0.skill.json', 'lokaal/verkeerd/2.0.0.skill.json']);
    expect(lib.get('kapot')).toBeUndefined();
  });

  it('compares versions numerically', () => {
    expect(compareSemver('1.10.0', '1.9.9')).toBeGreaterThan(0);
  });
});
