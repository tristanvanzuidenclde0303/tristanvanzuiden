import { isSecretPath, maskSecrets, findSecrets, SECRET_MASK } from '../src/secrets';
import { lineStats } from '../src/tools/github';
import { ALL_TOOLS } from '../src/tools';
import { isProtectedBranch, removalsIn, isDeployFile } from '@sbos/types';

describe('secret paths', () => {
  it.each(['.env', 'apps/api/.env.local', '.env.production', 'deploy/server.pem', 'keys/id_rsa', 'id_ed25519.pub', '.npmrc', 'config/credentials.json', 'secrets.yaml', '.aws/credentials', 'home/.ssh/config', 'infra/terraform.tfstate', 'gcp/service-account-prod.json', '.claude/settings.local.json'])('refuses %s', (p) => {
    expect(isSecretPath(p)).toBe(true);
  });
  it.each(['.env.example', 'apps/api/.env.sample', 'src/env.ts', 'README.md', 'src/secrets/README.md', 'docs/keys.md', 'src/auth/token.ts'])('allows %s', (p) => {
    expect(isSecretPath(p)).toBe(false);
  });
});

describe('secret values', () => {
  it('masks keys and tokens, and reports only their kind', () => {
    const fake = ['sk-ant-', 'api03-', 'A'.repeat(24)].join('');
    const gh = ['ghp_', 'b'.repeat(36)].join('');
    const dashes = '-'.repeat(5);
    const pem = `${dashes}BEGIN RSA PRIVATE KEY${dashes}\nabc\n${dashes}END RSA PRIVATE KEY${dashes}`;
    const code = `const a = "${fake}";\nconst apiKey = "${'x9'.repeat(10)}";\nfetch(url, { headers: { Authorization: "Bearer ${gh}" } });\n${pem}\npostgres://user:hunter22@db/x`;
    const r = maskSecrets(code);
    expect(r.text).not.toContain(fake);
    expect(r.text).not.toContain(gh);
    expect(r.text).not.toContain('x9x9');
    expect(r.text).not.toContain('hunter22');
    expect(r.text).not.toContain('abc\n-----END');
    expect(r.text).toContain(SECRET_MASK);
    expect(r.found).toEqual(expect.arrayContaining(['Anthropic-sleutel', 'GitHub-token', 'privésleutel', 'geheime waarde', 'wachtwoord in URL']));
    expect(JSON.stringify(r.found)).not.toContain(fake);
  });
  it('leaves placeholders and env lookups alone', () => {
    expect(findSecrets('const apiKey = process.env.ANTHROPIC_API_KEY;\nconst token = "your-token-here-please";\nAPI_KEY="xxxxxxxxxxxxxxxx"')).toEqual([]);
  });
});

describe('change rules', () => {
  it('counts added and removed lines', () => {
    expect(lineStats('a\nb\nc\n', 'a\nB\nc\nd\n')).toEqual({ added: 2, removed: 1 });
    expect(lineStats('', 'x\ny')).toEqual({ added: 2, removed: 0 });
  });
  it('protects main, the default branch and production branches', () => {
    for (const b of ['main', 'Master', 'production', 'release', 'release/1.2', 'hotfix/x', 'gh-pages']) expect(isProtectedBranch(b)).toBe(true);
    expect(isProtectedBranch('trunk-dev')).toBe(false);
    expect(isProtectedBranch('feat/login')).toBe(false);
    expect(isProtectedBranch('dev', 'dev')).toBe(true);
  });
  it('flags deletions, emptied files and big removals', () => {
    const f = (path: string, action: 'create' | 'modify' | 'delete', added = 0, removed = 0, after = 'x') => ({ path, action, added, removed, after });
    expect(removalsIn([f('a', 'delete'), f('b', 'modify', 1, 30), f('c', 'modify', 10, 12), f('d', 'modify', 0, 3, ''), f('e', 'create', 5)])).toEqual(['a', 'b', 'd']);
  });
  it('recognises CI and deploy files', () => {
    expect(isDeployFile('.github/workflows/ci.yml')).toBe(true);
    expect(isDeployFile('Dockerfile')).toBe(true);
    expect(isDeployFile('src/app.ts')).toBe(false);
  });
  it('has no tool that merges, deploys, releases or pushes', () => {
    expect(ALL_TOOLS.map((t) => t.name).filter((n) => /merge|deploy|release|publish_code|push/i.test(n))).toEqual([]);
    const github = ALL_TOOLS.filter((t) => t.name.startsWith('github.') && t.name !== 'github.read' && t.name !== 'github.branches' && t.name !== 'github.recent_changes' && t.name !== 'github.prepare_change');
    expect(github.map((t) => [t.name, t.policy])).toEqual([['github.create_pull_request', 'approval']]);
  });
});
