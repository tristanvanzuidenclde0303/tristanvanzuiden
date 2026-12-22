import type { BrainStore } from '../store/BrainStore';
import { isWeightyStep, speechIsUnclear, type ApprovalRequest, type ChangeSet, type CommandRun, type PlanSource, type DataOrigin, type ProviderKind, type ResultLink, type RunResult, type RunStep, type SpeechCheck, type ToolName } from '@sbos/types';
import { newId, planCommand, type ToolRegistry } from '@sbos/agent-core';
import type { SkillLibrary } from '@sbos/skills';
import type { StatusService } from './status';
import type { AgentId } from '@sbos/types';
import { withUsage } from './usage';
import { isChat } from './jarvis';

export const RUNS = 'command_runs';

const PROVIDER_LABEL: Record<ProviderKind, string> = { model: 'Het taalmodel', graphify: 'Graphify', github: 'GitHub', video: 'De videoprovider', youtube: 'YouTube' };

const SENDS: Partial<Record<ToolName, string>> = {
  'content.draft': 'De tekst van je idee (en de notitie van het gekozen item) gaat naar het taalmodel.',
  'content.repurpose': 'Het bestaande concept gaat naar het taalmodel.',
  'planning.feature_plan': 'De feature en de notitie van het gekozen item gaan naar het taalmodel.',
  'github.recent_changes': 'Een leesverzoek naar GitHub. Er gaat geen data van jou mee.',
  'github.read': 'Een leesverzoek naar GitHub. Er gaat geen data van jou mee.',
  'graphify.query': 'Je vraag gaat naar Graphify.',
  'graphify.impact': 'De naam van het symbool of bestand gaat naar Graphify.',
  'graphify.lookup': 'Je zoekterm (een bestand, symbool of vraag over de code) gaat naar Graphify.',
  'assistant.write': 'Je opdracht (en de notitie van het gekozen item) gaat naar het taalmodel.',
  'files.summarize': 'De tekst van de gekoppelde bronnen en notities gaat naar het taalmodel.',
  'code.analyze_change': 'De diff van de wijziging gaat naar het taalmodel.',
  'code.explain': 'De code van het gekozen bestand (geheimen verborgen), de context uit Graphify en je foutmelding gaan naar het taalmodel.',
  'youtube.report': 'Een leesverzoek naar YouTube voor openbare cijfers van je eigen kanaal. Er gaat verder geen data van jou mee.',
  'github.branches': 'Een leesverzoek naar GitHub. Er gaat geen data van jou mee.',
};

export interface CommandDeps {
  store: BrainStore;
  registry: ToolRegistry;
  skills: SkillLibrary;
  status: StatusService;
  approvals: { get(id: string): Promise<ApprovalRequest | undefined> };
  now: () => Date;
  demoMode: boolean;
  /** Which agent a command belongs to, so its model costs land on that agent. */
  agentFor?: (intent: string) => AgentId;
}

/**
 * Commands go through two steps: plan (nothing happens yet, everything is shown) and run.
 * Each run is stored, so the Command Center keeps a paper trail.
 */
export class CommandService {
  private readonly running = new Map<string, Promise<CommandRun>>();

  constructor(private readonly deps: CommandDeps) {}

  async plan(text: string, options: { contextId?: string; source?: CommandRun['source']; speech?: SpeechCheck } = {}): Promise<CommandRun> {
    const { store, registry, skills } = this.deps;
    const selected = options.contextId ? store.get(options.contextId) : undefined;
    if (options.contextId && !selected) throw Object.assign(new Error('Het gekozen item bestaat niet meer.'), { status: 404 });
    const planned = planCommand({ text, selected, entities: store.all() });
    let sources: PlanSource[] = [...(planned.sources ?? [])];
    if (planned.resolve === 'latest_change') {
      const change = store
        .listDocuments<ChangeSet>('change_sets', 200)
        .filter((c) => (c.status ?? 'draft') !== 'rejected')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!change) planned.blocked = 'Er is nog geen voorbereide codewijziging. Bereid er een voor in Code Lab, of plak een diff na je opdracht.';
      else {
        planned.steps = [{ label: `Wijziging "${change.title}" beoordelen`, tool: 'code.analyze_change', input: { changeId: change.id } }];
        sources = [{ kind: 'code', label: `Codewijziging "${change.title}"`, detail: `de nieuwste in Code Lab, ${change.files.length} ${change.files.length === 1 ? 'bestand' : 'bestanden'}` }, ...sources];
      }
    }
    const skill = skills.get(planned.skill);
    const steps: RunStep[] = planned.steps.map((s, i) => {
      const tool = registry.get(s.tool);
      if (!tool) throw new Error(`Onbekende tool ${s.tool}`);
      const descriptor = registry.describe().find((d) => d.name === s.tool)!;
      return {
        id: `s${i + 1}`,
        label: s.label,
        tool: s.tool,
        input: s.input,
        policy: tool.policy,
        risk: tool.risk,
        external: tool.external,
        requires: descriptor.requires,
        sends: tool.external || descriptor.requires.length ? SENDS[s.tool] : undefined,
        status: 'pending',
      };
    });

    let blocked = planned.blocked;
    const notAllowed = steps.find((s) => !skills.isToolAllowed(planned.skill, s.tool));
    if (!blocked && skill && skill.status !== 'active') blocked = `De skill ${planned.skill} staat uit. Zet hem aan onder Skills om dit te laten doen.`;
    else if (!blocked && notAllowed) blocked = `De skill ${planned.skill} mag ${notAllowed.tool} niet gebruiken.`;
    const assumptions = [...planned.assumptions];
    const uncertainties = [...(planned.uncertainties ?? [])];
    const needed = [...new Set(steps.flatMap((s) => s.requires))];
    if (!blocked && needed.length) {
      const connections = await this.deps.status.get();
      for (const kind of needed) {
        const c = connections.find((x) => x.provider === kind);
        if (c?.state === 'not_configured') {
          blocked = c.detail || `${PROVIDER_LABEL[kind]} is niet geconfigureerd.`;
          break;
        }
        if (c?.state === 'error') uncertainties.unshift(`${PROVIDER_LABEL[kind]} gaf bij de laatste controle een fout: ${c.detail.replace(/\.+$/, '')}. De opdracht kan daardoor mislukken.`);
        if (c?.state === 'demo') uncertainties.unshift(`${PROVIDER_LABEL[kind]} is in Demo Mode een lokale simulatie. De uitkomst is DEMO DATA.`);
      }
    }

    const speech = options.speech ? { ...options.speech, unclear: speechIsUnclear(text, options.speech) } : undefined;
    const weighty = steps.filter(isWeightyStep);
    if (!blocked && speech?.unclear && weighty.length) {
      blocked = `Ik heb je niet duidelijk genoeg verstaan om "${weighty[0].label ?? weighty[0].tool}" te doen. Controleer of verbeter de tekst, of typ de opdracht.`;
    }
    const approvalSteps = steps.filter((s) => s.policy === 'approval');
    const sending = steps.filter((s) => s.sends && s.policy !== 'approval');
    const at = this.deps.now().toISOString();
    const run: CommandRun = {
      id: newId('run'),
      text,
      status: blocked ? 'blocked' : 'planned',
      intent: { key: planned.intent, label: planned.label, explanation: planned.explanation },
      ...(isChat(planned.intent, text) ? { chat: true } : {}),
      skill: { name: planned.skill, version: skill?.version ?? '?', description: skill?.description ?? '' },
      context: planned.context,
      expected: planned.expected,
      assumptions,
      sources,
      uncertainties,
      approval: approvalSteps.length
        ? { required: true, reason: `${approvalSteps.map((s) => s.label).join(', ')} wacht eerst op jouw goedkeuring in het Approval Center.` }
        : sending.length
          ? { required: false, reason: 'Geen goedkeuring nodig: het resultaat is een concept in je eigen opslag en er wordt niets gepubliceerd of verstuurd. Wel gaat er tekst naar buiten, zoals bij de actie staat; dat gebeurt pas na "Uitvoeren".' }
          : { required: false, reason: 'Geen goedkeuring nodig: alleen lezen of een concept in je eigen opslag. Er gaat niets naar buiten.' },
      blocked,
      steps,
      source: options.source ?? 'command_bar',
      ...(speech ? { speech } : {}),
      createdAt: at,
      updatedAt: at,
    };
    return this.save(run);
  }

  /** Starts a planned run in the background and returns it as "running". */
  async start(id: string, sourceOrigin: Extract<DataOrigin, 'user' | 'demo'>): Promise<CommandRun> {
    const run = this.get(id);
    if (!run) throw Object.assign(new Error('Deze opdracht bestaat niet.'), { status: 404 });
    if (run.status === 'blocked') throw Object.assign(new Error(run.blocked ?? 'Deze opdracht kan niet worden uitgevoerd.'), { status: 409 });
    if (run.status !== 'planned') throw Object.assign(new Error('Deze opdracht is al uitgevoerd. Typ hem opnieuw voor een nieuwe poging.'), { status: 409 });
    const started = this.save({ ...run, status: 'running' });
    const promise = this.execute(started, sourceOrigin).finally(() => this.running.delete(id));
    this.running.set(id, promise);
    return started;
  }

  /** Waits for a run that is executing (used by voice and tests). */
  async wait(id: string): Promise<CommandRun> {
    return (await this.running.get(id)) ?? this.get(id)!;
  }

  get(id: string): CommandRun | undefined {
    return this.deps.store.getDocument<CommandRun>(RUNS, id);
  }

  /** Brings runs that waited for approval up to date. */
  async refresh(id: string): Promise<CommandRun | undefined> {
    const run = this.get(id);
    if (!run || run.status !== 'awaiting_approval') return run;
    const step = run.steps.find((s) => s.status === 'awaiting_approval');
    const approval = step?.approvalId ? await this.deps.approvals.get(step.approvalId) : undefined;
    if (!step || !approval || approval.status === 'pending' || approval.status === 'approved') return run;
    const at = this.deps.now().toISOString();
    if (approval.status === 'executed') {
      const done: RunStep = { ...step, status: 'done', finishedAt: at };
      const steps = run.steps.map((s) => (s.id === step.id ? done : s));
      return this.save({ ...run, steps, status: 'completed', result: describe(done, approval.result, 'user') });
    }
    const failed: RunStep = { ...step, status: 'failed', finishedAt: at, error: approval.status === 'rejected' ? 'Afgewezen in het Approval Center.' : approval.error };
    return this.save({
      ...run,
      steps: run.steps.map((s) => (s.id === step.id ? failed : s.status === 'pending' ? { ...s, status: 'skipped' } : s)),
      status: 'failed',
      result: { summary: failed.error ?? 'Mislukt.', origin: 'user', links: [{ label: 'Approval Center', section: 'approvals' }] },
    });
  }

  list(limit = 20): CommandRun[] {
    return this.deps.store.listDocuments<CommandRun>(RUNS, limit).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private async execute(initial: CommandRun, sourceOrigin: Extract<DataOrigin, 'user' | 'demo'>): Promise<CommandRun> {
    let run = initial;
    const update = (step: RunStep, patch: Partial<RunStep>) => {
      run = this.save({ ...run, steps: run.steps.map((s) => (s.id === step.id ? { ...s, ...patch } : s)) });
      return run.steps.find((s) => s.id === step.id)!;
    };
    let last: { step: RunStep; data: unknown; origin: DataOrigin } | undefined;
    for (const original of initial.steps) {
      const step = update(original, { status: 'running', startedAt: this.deps.now().toISOString() });
      const result = await withUsage({ agentId: this.deps.agentFor?.(run.intent.key), purpose: `Command Center: "${run.text.slice(0, 80)}"` }, () =>
        this.deps.registry.execute(step.tool, step.input, { requestedBy: 'user', rationale: `Opdracht: "${run.text}"`, sourceOrigin }),
      );
      const finishedAt = this.deps.now().toISOString();
      if (result.status === 'pending_approval') {
        update(step, { status: 'awaiting_approval', approvalId: result.approvalId, logId: result.logId });
        return this.save({
          ...run,
          status: 'awaiting_approval',
          result: { summary: 'Wacht op jouw goedkeuring in het Approval Center.', origin: 'user', links: [{ label: 'Naar Approval Center', section: 'approvals', id: result.approvalId }] },
        });
      }
      if (result.status === 'error') {
        update(step, { status: 'failed', finishedAt, error: result.error, logId: result.logId });
        run = this.save({ ...run, steps: run.steps.map((s) => (s.status === 'pending' ? { ...s, status: 'skipped' } : s)) });
        return this.save({ ...run, status: 'failed', result: { summary: result.error, origin: 'user', links: [] } });
      }
      last = { step: update(step, { status: 'done', finishedAt, origin: result.origin, logId: result.logId }), data: result.data, origin: result.origin };
    }
    return this.save({ ...run, status: 'completed', result: last ? describe(last.step, last.data, last.origin) : { summary: 'Klaar.', origin: 'user', links: [] } });
  }

  private save(run: CommandRun): CommandRun {
    return this.deps.store.putDocument(RUNS, { ...run, updatedAt: this.deps.now().toISOString() });
  }
}

type Rec = Record<string, unknown>;
const CONCEPT_VERB: Partial<Record<ToolName, string>> = {
  'planning.feature_plan': 'Conceptplan bewaard als notitie',
  'assistant.write': 'Concept bewaard als notitie',
  'files.summarize': 'Samenvatting bewaard als conceptnotitie',
  'code.analyze_change': 'Review bewaard als conceptnotitie',
  'code.explain': 'Uitleg bewaard als conceptnotitie',
};
const brief = (e: Rec) => ({ id: e.id, kind: e.kind, title: e.title });

/** A display-ready result for the last step. Large outputs are trimmed. */
export function describe(step: RunStep, data: unknown, origin: DataOrigin): RunResult {
  const d = (data ?? {}) as Rec;
  const links: ResultLink[] = [];
  switch (step.tool) {
    case 'brain.today': {
      const { briefing, next } = d as { briefing: Rec & { focus: Rec[]; dueSoon: Rec[]; summary: string }; next: { entity: Rec | null; reason: string } };
      links.push({ label: 'Naar Second Brain', section: 'brain' });
      return {
        summary: next.entity ? `Begin met "${String(next.entity.title)}" (${next.reason}).` : next.reason,
        origin,
        links,
        data: { summary: briefing.summary, focus: briefing.focus.map(brief), dueSoon: briefing.dueSoon.map((t) => ({ ...brief(t), dueDate: (t.meta as Rec)?.dueDate })), next: next.entity ? { ...brief(next.entity), reason: next.reason } : null },
      };
    }
    case 'brain.related_ideas': {
      const { about, ideas } = d as { about: Rec; ideas: { entity: Rec; reasons: string[] }[] };
      links.push({ label: `Open "${String(about.title)}"`, section: 'brain', id: String(about.id) });
      return {
        summary: ideas.length ? `${ideas.length} ${ideas.length === 1 ? 'idee hoort' : 'ideeën horen'} bij "${String(about.title)}".` : `Nog geen ideeën gevonden bij "${String(about.title)}". Koppel ze of geef ze dezelfde tags.`,
        origin,
        links,
        data: { ideas: ideas.slice(0, 20).map((i) => ({ ...brief(i.entity), reasons: i.reasons })) },
      };
    }
    case 'content.draft': {
      const versions = (d.versions as { text: string }[] | undefined) ?? [];
      links.push({ label: 'Open in Content Studio', section: 'content', id: String(d.id) });
      return { summary: `Concept klaar (${String((d.brief as Rec)?.format)}). Er is niets gepubliceerd.`, origin, links, data: { id: d.id, format: (d.brief as Rec)?.format, text: String(versions.at(-1)?.text ?? '').slice(0, 4000) } };
    }
    case 'brain.priorities': {
      const { total, tasks } = d as { total: number; tasks: { task: Rec; score: number; reasons: string[] }[] };
      const first = tasks[0];
      return {
        summary: first ? `${total} open ${total === 1 ? 'taak' : 'taken'}. Belangrijkst: "${String(first.task.title)}"${first.reasons.length ? ` (${first.reasons.join(', ')})` : ''}.` : 'Je hebt geen open taken.',
        origin,
        links: [{ label: 'Alle taken', section: 'brain' }],
        data: { tasks: tasks.map((t) => ({ ...brief(t.task), reasons: t.reasons.length ? t.reasons : ['geen prioriteit of deadline ingevuld'] })) },
      };
    }
    case 'files.relevant': {
      const { query, files } = d as { query: string; files: { entity: Rec; reasons: string[] }[] };
      return {
        summary: files.length ? `${files.length} ${files.length === 1 ? 'bestand past' : 'bestanden passen'} bij "${query}".` : `Geen bronnen of notities gevonden bij "${query}". Koppel bestanden of geef ze tags.`,
        origin,
        links: [{ label: 'Bronnen in Second Brain', section: 'brain' }],
        data: { files: files.map((f) => ({ ...brief(f.entity), reasons: f.reasons })) },
      };
    }
    case 'assistant.write':
    case 'files.summarize':
    case 'code.analyze_change':
    case 'planning.feature_plan':
    case 'memory.save':
    case 'tasks.create':
    case 'projects.create': {
      links.push({ label: `Open "${String(d.title)}"`, section: 'brain', id: String(d.id) });
      const verb = CONCEPT_VERB[step.tool] ?? 'Opgeslagen';
      return { summary: `${verb}: "${String(d.title)}".`, origin, links, data: { ...brief(d), content: String(d.content ?? '').slice(0, 4000) } };
    }
    case 'memory.search': {
      const list = (Array.isArray(data) ? data : []) as Rec[];
      return { summary: `${list.length} ${list.length === 1 ? 'item' : 'items'} gevonden.`, origin, links: [{ label: 'Naar Second Brain', section: 'brain' }], data: { items: list.slice(0, 20).map(brief) } };
    }
    case 'github.recent_changes': {
      const commits = (d.commits as Rec[]) ?? [];
      const first = commits[0];
      return {
        summary: first ? `${commits.length} recente commits. Laatste: "${String(first.message).split('\n')[0]}" door ${String(first.author)}.` : 'Geen commits gevonden.',
        origin,
        links: [{ label: 'Naar Code Lab', section: 'code' }],
        data: { commits: commits.map((c) => ({ ...c, message: String(c.message).split('\n')[0].slice(0, 200) })) },
      };
    }
    case 'costs.report':
      return { summary: String(d.answer), origin, links: [{ label: 'Naar Settings', section: 'settings' }], data: { lines: d.lines } };
    case 'youtube.report':
      return { summary: String(d.answer), origin, links: [{ label: 'Naar YouTube Studio', section: 'youtube' }], data: { lines: d.lines } };
    case 'shorts.next':
    case 'shorts.check':
      return { summary: String(d.answer), origin, links: [{ label: 'Naar Short Factory', section: 'shorts' }], data: { lines: d.lines } };
    default:
      return { summary: typeof d.answer === 'string' ? d.answer : 'Klaar.', origin, links, data };
  }
}
