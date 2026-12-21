import { z } from 'zod';
import type { GraphifyLookupResult } from '@sbos/types';
import { defineTool } from '../defineTool';
import { SECRET_PATH_REFUSAL, isSecretPath, maskSecrets } from '../secrets';
import { HONEST, saveConcept } from './assistant';

export const CODE_EXPLAIN_MODES = ['explain', 'error', 'improve'] as const;
export type CodeExplainMode = (typeof CODE_EXPLAIN_MODES)[number];

const MODE: Record<CodeExplainMode, { title: string; system: string }> = {
  explain: {
    title: 'Code-uitleg',
    system: 'Je legt code uit aan de eigenaar van het project, in het Nederlands, met de kopjes "Wat doet dit", "Hoe werkt het", "Waar hangt het van af", "Waar moet je op letten" en "Onzeker".',
  },
  error: {
    title: 'Foutanalyse',
    system:
      'Je analyseert een foutmelding, in het Nederlands, met de kopjes "Wat betekent de fout", "Waarschijnlijke oorzaak" (met bestand en regel als die in het materiaal staan), "Hoe controleer je dat", "Mogelijke oplossing" en "Onzeker". Noem het als de oorzaak niet uit het materiaal blijkt.',
  },
  improve: {
    title: 'Verbetervoorstellen',
    system:
      'Je doet voorstellen om code te verbeteren, in het Nederlands, met de kopjes "Voorstellen" (genummerd; per voorstel: wat, waarom, risico, welke test het bewaakt), "Niet doen" en "Onzeker". Het zijn voorstellen: je wijzigt niets en schrijft geen volledige bestanden.',
  },
};

const repoPath = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((p) => !p.startsWith('/') && !p.split('/').includes('..'), 'Pad moet relatief zijn en mag geen .. bevatten.')
  .refine((p) => !isSecretPath(p), SECRET_PATH_REFUSAL);

export interface CodeSource {
  kind: 'github' | 'graphify' | 'user';
  label: string;
  detail?: string;
}

function lookupText(r: GraphifyLookupResult): string {
  const d = r.data;
  switch (d.kind) {
    case 'files':
      return d.files.map((f) => `- ${f.path}${f.symbols.length ? ` (${f.symbols.slice(0, 6).join(', ')})` : ''}`).join('\n');
    case 'file':
      return [`Symbolen: ${d.symbols.map((s) => s.label).slice(0, 30).join(', ') || 'geen'}`, ...d.neighbors.slice(0, 30).map((n) => `- ${n.direction === 'out' ? 'gebruikt' : n.direction === 'in' ? 'wordt gebruikt door' : 'wederzijds'} ${n.path} (${n.relations.join(', ')})`)].join('\n');
    case 'tests':
      return [...d.tests, ...d.weak].map((t) => `- ${t.label} in ${t.path}`).join('\n') || 'Geen gekoppelde tests.';
    default:
      return '';
  }
}

export const codeExplain = defineTool({
  name: 'code.explain',
  description: 'Leg code uit, analyseer een foutmelding of doe verbetervoorstellen, op basis van een bestand uit GitHub en de codegraaf van Graphify. Bewaart het als conceptnotitie; wijzigt geen code.',
  risk: 'low',
  policy: 'auto',
  external: true,
  requires: ['model'],
  input: z
    .object({
      mode: z.enum(CODE_EXPLAIN_MODES),
      path: repoPath.optional(),
      errorText: z.string().max(20_000).optional(),
      question: z.string().max(2000).optional(),
    })
    .refine((v) => (v.mode === 'error' ? !!v.errorText?.trim() : !!v.path), 'Geef een bestand op (of bij foutanalyse: de foutmelding).'),
  summarize: (input) => `${MODE[input.mode].title}${input.path ? `: ${input.path}` : ''}`,
  async run(input, deps) {
    const sources: CodeSource[] = [];
    const parts: string[] = [];
    const notes: string[] = [];
    let demo = false;

    if (input.path) {
      const file = await deps.github.readFile(input.path);
      if (!file) throw new Error(`${input.path} bestaat niet in de repository.`);
      demo ||= deps.github.demo;
      const masked = maskSecrets(file.content);
      if (masked.found.length) notes.push(`In ${input.path} zijn geheimen verborgen (${masked.found.join(', ')}); die gaan niet naar het taalmodel.`);
      const cut = masked.text.length > 30_000;
      parts.push(`Bestand ${input.path}${cut ? ' (ingekort tot de eerste 30.000 tekens)' : ''}:\n\`\`\`\n${masked.text.slice(0, 30_000)}\n\`\`\``);
      sources.push({ kind: 'github', label: input.path, detail: `${deps.github.demo ? 'DEMO DATA' : (deps.github.repository ?? 'GitHub')}${file.sha ? ` · versie ${file.sha.slice(0, 7)}` : ''}` });
    }

    let errorText = '';
    if (input.errorText?.trim()) {
      const masked = maskSecrets(input.errorText);
      if (masked.found.length) notes.push('In de foutmelding zijn geheimen verborgen; die gaan niet naar het taalmodel.');
      errorText = masked.text;
      parts.push(`Foutmelding (door jou geplakt):\n\`\`\`\n${errorText.slice(0, 15_000)}\n\`\`\``);
      sources.push({ kind: 'user', label: 'Geplakte foutmelding' });
    }

    // Context from the code graph. Missing Graphify is said, not hidden.
    const lookups: [string, Promise<GraphifyLookupResult>][] = [];
    if (input.path) {
      lookups.push([`Afhankelijkheden van ${input.path}`, deps.graphify.lookup('file', input.path)]);
      lookups.push([`Tests bij ${input.path}`, deps.graphify.lookup('tests', input.path)]);
    }
    if (errorText) lookups.push(['Bestanden die bij de fout passen', deps.graphify.lookup('files', errorText.slice(0, 400))]);
    for (const [label, promise] of lookups) {
      try {
        const r = await promise;
        demo ||= r.origin === 'demo';
        const text = lookupText(r);
        if (text) parts.push(`${label} (Graphify${r.commitSha ? `, commit ${r.commitSha.slice(0, 7)}` : ''}):\n${text}`);
        sources.push({ kind: 'graphify', label, detail: r.origin === 'demo' ? 'DEMO DATA' : r.commitSha ? `index op commit ${r.commitSha.slice(0, 7)}` : 'Graphify' });
      } catch (err) {
        notes.push(`Graphify gaf geen antwoord voor "${label}": ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (input.question?.trim()) parts.push(`Vraag: ${input.question.trim()}`);

    const generated = await deps.model.generate({
      tier: 'deep',
      system: `${MODE[input.mode].system} Baseer je alleen op het materiaal hieronder en noem bestanden bij naam. ${HONEST}`,
      prompt: parts.join('\n\n'),
      maxTokens: 2000,
    });
    demo ||= generated.demo;
    const sourceList = sources.map((s) => `- ${s.label}${s.detail ? ` (${s.detail})` : ''}`).join('\n');
    const content = `${generated.text}\n\n## Bronnen\n${sourceList}${notes.length ? `\n\n## Let op\n${notes.map((n) => `- ${n}`).join('\n')}` : ''}`;
    const title = `${MODE[input.mode].title}: ${input.path ?? errorText.split('\n')[0].slice(0, 80)}`;
    const note = await saveConcept(deps, title, content, ['code', input.mode], demo, generated.model);
    return { data: { note, text: generated.text, sources, notes, model: generated.model }, origin: demo ? 'demo' : 'model' };
  },
});

export const githubBranches = defineTool({
  name: 'github.branches',
  description: 'Toon de branches van de repository (alleen lezen).',
  risk: 'low',
  policy: 'auto',
  external: true,
  input: z.object({}),
  summarize: () => 'Branches lezen',
  async run(_input, deps) {
    return { data: await deps.github.listBranches(), origin: deps.github.demo ? 'demo' : 'github' };
  },
});
