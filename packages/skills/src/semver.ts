const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

export function isSemver(v: string): boolean {
  return SEMVER.test(v);
}

export function compareSemver(a: string, b: string): number {
  const pa = a.match(SEMVER)!.slice(1).map(Number);
  const pb = b.match(SEMVER)!.slice(1).map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

export function bumpSemver(v: string, part: 'major' | 'minor' | 'patch'): string {
  const [major, minor, patch] = v.match(SEMVER)!.slice(1).map(Number);
  if (part === 'major') return `${major + 1}.0.0`;
  if (part === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}
