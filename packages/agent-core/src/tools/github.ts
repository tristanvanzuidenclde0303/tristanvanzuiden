import { z } from 'zod';
import { isDeployFile, isProtectedBranch, removalsIn, type ChangeSet, type FileChange, type ImpactReport } from '@sbos/types';
import { defineTool } from '../defineTool';
import { unifiedDiff } from '../diff';
import { newId } from '../ids';
import type { ToolDeps } from '../ports';
import { SECRET_MASK, SECRET_PATH_REFUSAL, findSecrets, isSecretPath, maskSecrets } from '../secrets';

const repoPath = z
  .string()
  .min(1)
  .max(500)
  .refine((p) => !p.startsWith('/') && !p.split('/').includes('..'), 'Pad moet relatief zijn en mag geen .. bevatten.')
  .refine((p) => !isSecretPath(p), SECRET_PATH_REFUSAL);

const branchName = z
  .string()
  .regex(/^[A-Za-z0-9._/-]{1,100}$/, 'Gebruik alleen letters, cijfers en . _ / -')
  .refine((b) => !b.startsWith('/') && !b.endsWith('/') && !b.includes('..'), 'Ongeldige branchnaam.')
  .refine((b) => !isProtectedBranch(b), 'Code Lab schrijft nooit naar main, master of een productie- of releasebranch. Kies een nieuwe featurebranch.');

export const githubRead = defineTool({
  name: 'github.read',
  description: 'Lees een bestand uit de repository.',
  risk: 'low',
  policy: 'auto',
  external: true,
  input: z.object({ path: repoPath, ref: z.string().max(200).optional() }),
  summarize: (input) => `Lees ${input.path}`,
  async run(input, deps) {
    const file = await deps.github.readFile(input.path, input.ref);
    if (!file) throw new Error(`${input.path} bestaat niet.`);
    // Secret-looking values never leave this tool.
    const masked = maskSecrets(file.content);
    return { data: { ...file, content: masked.text, maskedSecrets: masked.found }, origin: deps.github.demo ? 'demo' : 'github' };
  },
});

export const githubPrepareChange = defineTool({
  name: 'github.prepare_change',
  description:
    'Bereid een codewijziging voor: diff, geraakte dependencies (Graphify), benodigde tests, risico’s en changelog. Schrijft niets naar GitHub.',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: z.object({
    title: z.string().min(3).max(200),
    summary: z.string().max(5000),
    files: z
      .array(
        z.object({
          path: repoPath,
          action: z.enum(['create', 'modify', 'delete']),
          after: z.string().max(500_000),
          reason: z.string().min(3).max(1000),
        }),
      )
      .min(1)
      .max(50),
    testsToAdd: z.array(z.string().max(500)).max(50).default([]),
  }),
  summarize: (input) => `Wijziging voorbereiden: ${input.title}`,
  async run(input, deps) {
    const change = await buildChangeSet(input, deps);
    await deps.changes.save(change);
    return { data: change, origin: change.impact.origin === 'demo' ? 'demo' : deps.github.demo ? 'demo' : 'github' };
  },
});

export const githubCreatePullRequest = defineTool({
  name: 'github.create_pull_request',
  description: 'Open een pull request met een eerder voorbereide wijziging. Vereist altijd goedkeuring.',
  risk: 'high',
  policy: 'approval',
  external: true,
  input: z.object({
    changeSetId: z.string(),
    branch: branchName,
    base: z.string().regex(/^[A-Za-z0-9._/-]{1,100}$/).default('main'),
    /** You ticked that files are deleted or code is removed. Required when the change removes code. */
    confirmRemovals: z.boolean().default(false),
  }).refine((v) => v.branch !== v.base, 'De nieuwe branch moet anders heten dan de doelbranch.'),
  summarize: (input) => `Pull request openen vanaf ${input.branch}`,
  editable: [
    { key: 'branch', label: 'Naam van de nieuwe branch' },
    { key: 'base', label: 'Doelbranch van de pull request' },
  ],
  async preview(input, deps) {
    const change = await deps.changes.get(input.changeSetId);
    if (!change) return 'Onbekende wijziging.';
    return [
      `# ${change.title}`,
      `Nieuwe branch ${input.branch} vanaf ${input.base}, daarna een pull request naar ${input.base}. Er wordt niets direct op ${input.base} gezet.`,
      'Vlak voor het schrijven controleert de app of de bestanden op GitHub nog dezelfde versie hebben als in deze diff. Zo niet, dan gebeurt er niets.',
      change.summary,
      `\nBestanden:\n${change.files.map((f) => `- ${f.action} ${f.path} — ${f.reason}`).join('\n')}`,
      `\nRisico’s:\n${change.risks.map((r) => `- ${r}`).join('\n') || '- geen bekend'}`,
      removalsIn(change.files).length ? `\nVerwijdert code in: ${removalsIn(change.files).join(', ')} (door jou bevestigd: ${input.confirmRemovals ? 'ja' : 'nee'})` : '',
      `\nTests: nog niet gedraaid. CI op GitHub draait pas nadat de pull request bestaat; de uitslag zie je daarna in Code Lab. Gekoppelde tests (Graphify): ${change.impact.tests.join(', ') || 'geen'}.`,
      'Er wordt niets gemerged, gedeployed of gepubliceerd.',
      `\n${change.diff}`,
    ].join('\n');
  },
  async details(input, deps) {
    const change = await deps.changes.get(input.changeSetId);
    const repo = deps.github.repository ?? 'de ingestelde repository (GITHUB_REPOSITORY)';
    return {
      action: `Nieuwe branch "${input.branch}" maken, de bestanden daarop zetten en een pull request naar "${input.base}" openen`,
      target: `${repo} · ${input.branch} → ${input.base}`,
      sends: change
        ? `De nieuwe inhoud van ${change.files.length} bestand(en), de titel en beschrijving van de pull request, naar GitHub.`
        : 'De wijziging naar GitHub.',
      files: (change?.files ?? []).map((f) => ({ path: f.path, change: f.action === 'create' ? 'nieuw' : f.action === 'delete' ? 'verwijderen' : 'wijzigen' })),
    };
  },
  async run(input, deps) {
    const change = await deps.changes.get(input.changeSetId);
    if (!change) throw new Error(`Wijziging ${input.changeSetId} bestaat niet.`);
    // Checked again right before writing, whatever the approval said.
    const branches = await deps.github.listBranches().catch(() => []);
    const defaultBranch = branches.find((b) => b.default)?.name;
    if (isProtectedBranch(input.branch, defaultBranch) || branches.some((b) => b.name === input.branch && b.protected)) {
      throw new Error(`Branch ${input.branch} is een hoofd-, productie- of beveiligde branch. Code Lab maakt alleen nieuwe branches; er is niets geschreven.`);
    }
    if (branches.some((b) => b.name === input.branch)) throw new Error(`Branch ${input.branch} bestaat al op GitHub. Kies een andere naam; er is niets geschreven.`);
    const removals = removalsIn(change.files);
    if (removals.length && !input.confirmRemovals) throw new Error(`Deze wijziging verwijdert code (${removals.join(', ')}). Bevestig dat eerst in Code Lab; er is niets geschreven.`);
    const leaked = change.files.flatMap((f) => (f.action === 'delete' ? [] : findSecrets(f.after)));
    if (leaked.length || change.files.some((f) => isSecretPath(f.path) || f.after.includes(SECRET_MASK))) {
      throw new Error('De wijziging bevat een geheim of een geheimbestand. Code Lab zet nooit geheimen in een pull request; er is niets geschreven.');
    }
    const pr = await deps.github.createPullRequest({
      title: change.title,
      body: `${change.summary}\n\n## Changelog\n${change.changelog}\n\n## Tests\n${change.testsToAdd.map((t) => `- ${t}`).join('\n') || '- geen opgegeven'}\n\n_Voorbereid en goedgekeurd in Second Brain OS._`,
      branch: input.branch,
      base: input.base,
      files: change.files.map((f) => (f.action === 'delete' ? { path: f.path, delete: true, expectedSha: f.baseSha } : { path: f.path, content: f.after, expectedSha: f.baseSha })),
    });
    const now = deps.now().toISOString();
    await deps.changes.save({ ...change, status: 'pr_opened', branch: input.branch, base: input.base, pullRequest: pr, decisionNote: undefined, updatedAt: now });
    return { data: pr, origin: pr.demo ? 'demo' : 'github' };
  },
});

interface ChangeInput {
  title: string;
  summary: string;
  files: { path: string; action: FileChange['action']; after: string; reason: string }[];
  testsToAdd: string[];
}

export async function buildChangeSet(input: ChangeInput, deps: ToolDeps): Promise<ChangeSet> {
  const files: FileChange[] = [];
  for (const f of input.files) {
    if (isSecretPath(f.path)) throw new Error(`${f.path}: ${SECRET_PATH_REFUSAL}`);
    if (f.action !== 'delete') {
      if (f.after.includes(SECRET_MASK)) throw new Error(`${f.path} bevat een verborgen geheim. Code Lab kan dit bestand niet veilig wijzigen; pas het zelf lokaal aan.`);
      const found = findSecrets(f.after);
      if (found.length) throw new Error(`De nieuwe inhoud van ${f.path} lijkt een geheim te bevatten (${found.join(', ')}). Haal het weg en gebruik een omgevingsvariabele; Code Lab zet nooit geheimen in een pull request.`);
    }
    const existing = f.action === 'create' ? undefined : await deps.github.readFile(f.path);
    const beforeMasked = maskSecrets(existing?.content ?? '');
    if (f.action === 'modify' && beforeMasked.found.length) throw new Error(`${f.path} bevat een geheim (${beforeMasked.found.join(', ')}). Code Lab wijzigt zulke bestanden niet; verplaats het geheim eerst naar een omgevingsvariabele.`);
    const after = f.action === 'delete' ? '' : f.after;
    const stats = lineStats(beforeMasked.text, after);
    files.push({
      path: f.path,
      action: f.action,
      reason: f.reason,
      before: beforeMasked.text,
      after,
      baseSha: existing?.sha,
      added: stats.added,
      removed: stats.removed,
    });
    if (f.action === 'modify' && !existing) throw new Error(`${f.path} bestaat niet in de repository. Kies "Nieuw" als je het bestand wilt aanmaken.`);
    if (f.action === 'delete' && !existing) throw new Error(`${f.path} bestaat niet in de repository, dus kan niet worden verwijderd.`);
    if (f.action === 'create' && (await deps.github.readFile(f.path))) throw new Error(`${f.path} bestaat al. Kies "Wijzigen" om het aan te passen.`);
  }

  const impacts: ImpactReport[] = await Promise.all(
    files.filter((f) => f.action !== 'create').map((f) => deps.graphify.impact(f.path)),
  );
  const impact: ImpactReport = {
    affected: impacts.flatMap((r) => r.affected),
    tests: [...new Set(impacts.flatMap((r) => r.tests))],
    commitSha: impacts.find((r) => r.commitSha)?.commitSha,
    origin: impacts.some((r) => r.origin === 'demo') || (impacts.length === 0 && deps.graphify.demo) ? 'demo' : 'graphify',
  };

  return {
    id: newId('chg'),
    title: input.title,
    summary: input.summary,
    files,
    diff: files.map((f) => unifiedDiff(f.path, f.before, f.after)).join('\n\n'),
    impact,
    testsToAdd: input.testsToAdd,
    risks: assessRisks(files, impact, input.testsToAdd),
    changelog: files.map((f) => `- ${f.action === 'create' ? 'Added' : f.action === 'delete' ? 'Removed' : 'Changed'} \`${f.path}\`: ${f.reason}`).join('\n'),
    createdAt: deps.now().toISOString(),
  };
}

/** Lines added and removed, by longest common subsequence on lines (fast path for big files). */
export function lineStats(before: string, after: string): { added: number; removed: number } {
  const a = before ? before.split('\n') : [];
  const b = after ? after.split('\n') : [];
  if (a.length * b.length > 4_000_000) {
    const setA = new Set(a);
    const setB = new Set(b);
    return { added: b.filter((l) => !setA.has(l)).length, removed: a.filter((l) => !setB.has(l)).length };
  }
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  const common = prev[b.length];
  return { added: b.length - common, removed: a.length - common };
}

export function assessRisks(files: FileChange[], impact: ImpactReport, testsToAdd: string[]): string[] {
  const risks: string[] = [];
  if (files.length > 10) risks.push(`Grote wijziging: ${files.length} bestanden.`);
  if (files.some((f) => f.action === 'delete')) risks.push('Er worden bestanden verwijderd. Dat moet je apart bevestigen.');
  const removing = removalsIn(files).filter((p) => !files.some((f) => f.path === p && f.action === 'delete'));
  if (removing.length) risks.push(`Er wordt veel code weggehaald in ${removing.join(', ')}. Dat moet je apart bevestigen.`);
  const deploy = files.filter((f) => isDeployFile(f.path)).map((f) => f.path);
  if (deploy.length) risks.push(`Raakt CI- of deployconfiguratie (${deploy.join(', ')}): na een merge kan dit productie beïnvloeden.`);
  if (impact.affected.length > 5) risks.push(`${impact.affected.length} afhankelijke onderdelen geraakt.`);
  if (impact.tests.length === 0 && testsToAdd.length === 0) risks.push('Geen gekoppelde of nieuwe tests gevonden.');
  if (impact.origin !== 'graphify') risks.push('Impactanalyse komt niet uit Graphify (demo/niet geconfigureerd).');
  if (files.some((f) => /package(-lock)?\.json$/.test(f.path))) risks.push('Dependencies wijzigen.');
  return risks;
}
