/** Minimal unified diff (LCS based) for previews in Code Lab and approvals. */
export function unifiedDiff(path: string, before: string, after: string, context = 3): string {
  const a = before === '' ? [] : before.split('\n');
  const b = after === '' ? [] : after.split('\n');
  const ops = diffLines(a, b);
  const header = `--- ${before === '' ? '/dev/null' : `a/${path}`}\n+++ ${after === '' ? '/dev/null' : `b/${path}`}`;
  if (ops.every((op) => op.type === 'same')) return `${header}\n(no changes)`;

  const hunks: string[] = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].type === 'same') {
      i++;
      continue;
    }
    const start = Math.max(0, i - context);
    let end = i;
    while (end < ops.length) {
      if (ops[end].type !== 'same') {
        end++;
        continue;
      }
      let run = 0;
      while (end + run < ops.length && ops[end + run].type === 'same') run++;
      if (run > context * 2 || end + run >= ops.length) break;
      end += run;
    }
    const stop = Math.min(ops.length, end + context);
    const slice = ops.slice(start, stop);
    const aStart = slice.find((op) => op.aLine !== undefined)?.aLine ?? 0;
    const bStart = slice.find((op) => op.bLine !== undefined)?.bLine ?? 0;
    const aLen = slice.filter((op) => op.type !== 'add').length;
    const bLen = slice.filter((op) => op.type !== 'del').length;
    const lines = slice.map((op) => (op.type === 'same' ? ' ' : op.type === 'add' ? '+' : '-') + op.text);
    hunks.push(`@@ -${aStart + 1},${aLen} +${bStart + 1},${bLen} @@\n${lines.join('\n')}`);
    i = stop;
  }
  return `${header}\n${hunks.join('\n')}`;
}

interface Op {
  type: 'same' | 'add' | 'del';
  text: string;
  aLine?: number;
  bLine?: number;
}

function diffLines(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: 'same', text: a[i], aLine: i, bLine: j });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      ops.push({ type: 'del', text: a[i], aLine: i });
      i++;
    } else {
      ops.push({ type: 'add', text: b[j], bLine: j });
      j++;
    }
  }
  while (i < n) ops.push({ type: 'del', text: a[i], aLine: i++ });
  while (j < m) ops.push({ type: 'add', text: b[j], bLine: j++ });
  return ops;
}
