import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../../..');
const SKIP = new Set(['node_modules', 'dist', '.git', 'data', 'coverage']);

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name === '.env') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(ts|tsx|js|mjs|json|md|css|html|webmanifest|example)$/.test(name)) out.push(p);
  }
  return out;
}

const SECRET = /(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{32,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[baprs]-[A-Za-z0-9-]{10,})/;

describe('repository hygiene', () => {
  it('has no secrets outside the redaction tests (which use fake ones on purpose)', () => {
    const hits = files(ROOT)
      .filter((f) => !/\/test\/(redact|registry)\.test\.ts$/.test(f))
      .filter((f) => SECRET.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(ROOT.length + 1));
    expect(hits).toEqual([]);
  });

  it('.gitignore keeps .env, databases, data and keys out of git, but not .env.example', () => {
    const ignore = readFileSync(join(ROOT, '.gitignore'), 'utf8').split('\n');
    for (const rule of ['.env', '.env.*', '!.env.example', 'data/', '*.sqlite', '*.pem', '*.key']) expect(ignore).toContain(rule);
  });

  it('every environment variable the code reads is explained in .env.example, and it holds no values for secrets', () => {
    const used = new Set<string>();
    for (const f of files(join(ROOT, 'apps/api/src')).concat(files(join(ROOT, 'packages/providers/src')), [join(ROOT, 'apps/dashboard/vite.config.ts')])) {
      for (const m of readFileSync(f, 'utf8').matchAll(/env\.([A-Z][A-Z0-9_]+)/g)) used.add(m[1]);
    }
    const example = readFileSync(join(ROOT, '.env.example'), 'utf8');
    const documented = new Set([...example.matchAll(/^#? ?([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]));
    expect([...used].filter((v) => !documented.has(v))).toEqual([]);
    const filledSecrets = [...example.matchAll(/^([A-Z0-9_]*(TOKEN|KEY|SECRET|PASSWORD)[A-Z0-9_]*)=(.+)$/gm)].map((m) => m[1]);
    expect(filledSecrets).toEqual([]);
  });
});
