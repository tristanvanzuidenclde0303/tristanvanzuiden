import { unifiedDiff } from '../src/diff';

describe('unifiedDiff', () => {
  it('shows additions and removals with headers', () => {
    const diff = unifiedDiff('a.ts', 'one\ntwo\nthree', 'one\n2\nthree\nfour');
    expect(diff).toContain('--- a/a.ts');
    expect(diff).toContain('+++ b/a.ts');
    expect(diff).toContain('-two');
    expect(diff).toContain('+2');
    expect(diff).toContain('+four');
  });

  it('uses /dev/null for new files', () => {
    expect(unifiedDiff('new.ts', '', 'x')).toContain('--- /dev/null');
  });

  it('reports no changes', () => {
    expect(unifiedDiff('a', 'same', 'same')).toContain('(no changes)');
  });
});
