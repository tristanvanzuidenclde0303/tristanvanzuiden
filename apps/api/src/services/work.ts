import { z } from 'zod';
import type { BrainEntity, DataOrigin, ProposedChange, Relation, WorkProposal } from '@sbos/types';
import type { ModelProvider } from '@sbos/providers';
import { ISO_DATE, dayPlan, localDate, newId, nextOccurrence, ruleProposals, taskMeta, weekPlan, weekStartOf, wouldCreateCycle } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';

export const PROPOSALS = 'work_proposals';
const WORK_KINDS = ['task', 'project', 'goal', 'note'] as const;

export class WorkError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const date = z.string().regex(ISO_DATE);
const fieldsSchema = z
  .object({
    title: z.string().min(1).max(300).optional(),
    content: z.string().max(5000).optional(),
    status: z.enum(['open', 'active', 'waiting', 'done']).optional(),
    priority: z.enum(['none', 'low', 'medium', 'high']).optional(),
    dueDate: date.nullable().optional(),
    scheduledFor: date.nullable().optional(),
    estimateMinutes: z.number().int().min(1).max(10_000).optional(),
    projectId: z.string().max(100).optional(),
    blockedBy: z.array(z.string().max(100)).max(10).optional(),
    recurrence: z.object({ every: z.enum(['day', 'week', 'month']), interval: z.number().int().min(1).max(52).optional() }).nullable().optional(),
  })
  .strip();
const modelChange = z.object({
  op: z.enum(['create', 'update', 'delete']),
  entityId: z.string().max(100).optional(),
  kind: z.enum(WORK_KINDS).optional(),
  title: z.string().min(1).max(300),
  fields: fieldsSchema.optional(),
  reason: z.string().min(1).max(600),
});
const modelAnswer = z.object({ summary: z.string().max(600), changes: z.array(z.unknown()).max(20) });

const SYSTEM = `Je bent een nuchtere planningsassistent voor werk en projecten. Je doet alleen voorstellen; de gebruiker bevestigt elke wijziging zelf.
Antwoord met alleen JSON, zonder uitleg eromheen, in deze vorm:
{"summary": "één zin", "changes": [{"op": "create"|"update"|"delete", "entityId": "id uit de lijst (bij update/delete)", "kind": "task"|"project"|"goal"|"note" (bij create), "title": "titel", "fields": {"status"?, "priority"?: "none"|"low"|"medium"|"high", "dueDate"?: "JJJJ-MM-DD", "scheduledFor"?: "JJJJ-MM-DD", "estimateMinutes"?, "projectId"?, "blockedBy"?: [ids], "recurrence"?: {"every": "day"|"week"|"month", "interval"?}}, "reason": "waarom"}]}
Regels: hoogstens 10 wijzigingen. Gebruik alleen ids uit de lijst. Stel "delete" alleen voor als de gebruiker om opruimen of verwijderen vraagt. Verzin geen deadlines zonder reden; zeg in "reason" waarop je je baseert.`;

/** Plans, recurring tasks, dependencies, and proposals that change nothing until you accept them. */
export class WorkService {
  constructor(private readonly deps: { store: BrainStore; model: ModelProvider; now: () => Date; demo: boolean }) {}

  today(): string {
    return localDate(this.deps.now());
  }

  day(date = this.today(), capacityMin = 360) {
    if (!ISO_DATE.test(date)) throw new WorkError('Gebruik een datum als JJJJ-MM-DD.');
    return dayPlan(this.deps.store.all(), date, this.deps.now(), capacityMin);
  }

  week(start?: string) {
    if (start && !ISO_DATE.test(start)) throw new WorkError('Gebruik een datum als JJJJ-MM-DD.');
    return weekPlan(this.deps.store.all(), weekStartOf(start ?? this.today()), this.deps.now());
  }

  /** Marks a task done. A recurring task gets its next occurrence as a new open task. */
  complete(id: string): { task: BrainEntity; next?: BrainEntity } {
    const { store } = this.deps;
    const task = this.task(id);
    if (task.status === 'done') return { task };
    return store.transaction(() => {
      const done = store.update(id, { status: 'done' }, this.actor());
      const fields = nextOccurrence(task, this.today());
      if (!fields) return { task: done };
      const next = store.create({ kind: 'task', status: 'open', ...fields, source: { origin: this.actor(), detail: `herhaling van ${task.id}` } }, { allowDuplicate: true });
      return { task: done, next };
    });
  }

  /** "blocker blokkeert task", or removes that link. Loops are refused. */
  setDependency(taskId: string, blockerId: string, remove = false): BrainEntity {
    const { store } = this.deps;
    this.task(taskId);
    const blocker = this.task(blockerId);
    if (!remove && wouldCreateCycle(blockerId, taskId, store.all())) throw new WorkError('Dat maakt een kring: deze taken zouden op elkaar wachten.');
    const others = blocker.relations.filter((r) => !(r.type === 'blocks' && r.targetId === taskId));
    store.update(blockerId, { relations: remove ? others : [...others, { targetId: taskId, type: 'blocks' }] }, this.actor());
    return store.get(taskId)!;
  }

  // ---- proposals ----

  list(): WorkProposal[] {
    return this.deps.store.listDocuments<WorkProposal>(PROPOSALS, 50).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id: string): WorkProposal {
    const p = this.deps.store.getDocument<WorkProposal>(PROPOSALS, id);
    if (!p) throw new WorkError('Dit voorstel bestaat niet meer.', 404);
    return p;
  }

  dismiss(id: string): void {
    this.get(id);
    this.deps.store.deleteDocument(PROPOSALS, id);
  }

  fromRules(): WorkProposal {
    const { summary, changes } = ruleProposals(this.deps.store.all(), this.deps.now());
    return this.save({ request: 'Controle van je planning', origin: 'rules', summary, changes });
  }

  /** What would go to the model, so the dashboard can say so before you ask. */
  context(projectId?: string): BrainEntity[] {
    const all = this.deps.store.all();
    const open = all.filter((e) => (WORK_KINDS as readonly string[]).includes(e.kind) && e.status !== 'archived' && e.status !== 'done' && e.kind !== 'note');
    if (!projectId) return open.slice(0, 150);
    const project = this.deps.store.get(projectId);
    if (!project) throw new WorkError('Dat project bestaat niet meer.', 404);
    return [project, ...open.filter((e) => e.relations.some((r) => r.targetId === projectId))].slice(0, 150);
  }

  async fromModel(request: string, projectId?: string): Promise<WorkProposal> {
    const items = this.context(projectId);
    const lines = items.map((e) => {
      const m = taskMeta(e);
      const project = e.relations.find((r) => r.type === 'part_of')?.targetId;
      return [e.id, e.kind, JSON.stringify(e.title), e.status, e.priority, m.dueDate && `deadline ${m.dueDate}`, m.scheduledFor && `gepland ${m.scheduledFor}`, m.recurrence && `herhaalt elke ${m.recurrence.interval} ${m.recurrence.every}`, project && `project ${project}`]
        .filter(Boolean)
        .join(' | ');
    });
    let generated: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      generated = await this.deps.model.generate({
        tier: 'standard',
        system: SYSTEM,
        prompt: [`Werkvoorstel`, `Vandaag: ${this.today()}`, `Verzoek: ${request}`, `Open werk (${items.length}):`, ...lines].join('\n'),
        maxTokens: 2000,
      });
    } catch (err) {
      throw new WorkError(`Het taalmodel kon geen voorstel maken: ${(err as Error).message} De vaste controle werkt wel zonder model.`, 424);
    }
    const { summary, changes, dropped } = this.parse(generated.text, items);
    return this.save({
      request,
      origin: generated.demo ? 'demo' : 'model',
      model: generated.model,
      summary: dropped ? `${summary} (${dropped} ${dropped === 1 ? 'voorstel' : 'voorstellen'} weggelaten: onbekend item of ongeldige velden.)` : summary,
      changes,
    });
  }

  /** You confirmed this change: apply it now. */
  accept(proposalId: string, changeId: string): WorkProposal {
    const proposal = this.get(proposalId);
    const change = proposal.changes.find((c) => c.id === changeId);
    if (!change) throw new WorkError('Deze wijziging staat niet in het voorstel.', 404);
    if (change.status !== 'pending') throw new WorkError('Over deze wijziging is al besloten.', 409);
    let patch: Partial<ProposedChange>;
    try {
      patch = { status: 'accepted', resultId: this.apply(change, proposal.origin) };
    } catch (err) {
      patch = { status: 'failed', error: (err as Error).message };
    }
    return this.saveChange(proposal, changeId, patch);
  }

  reject(proposalId: string, changeId: string): WorkProposal {
    const proposal = this.get(proposalId);
    const change = proposal.changes.find((c) => c.id === changeId);
    if (!change) throw new WorkError('Deze wijziging staat niet in het voorstel.', 404);
    if (change.status !== 'pending') throw new WorkError('Over deze wijziging is al besloten.', 409);
    return this.saveChange(proposal, changeId, { status: 'rejected' });
  }

  // ---- internals ----

  private actor(): DataOrigin {
    return this.deps.demo ? 'demo' : 'user';
  }

  private task(id: string): BrainEntity {
    const e = this.deps.store.get(id);
    if (!e || e.kind !== 'task') throw new WorkError('Die taak bestaat niet meer.', 404);
    return e;
  }

  private parse(text: string, items: BrainEntity[]): { summary: string; changes: ProposedChange[]; dropped: number } {
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    let answer: z.infer<typeof modelAnswer>;
    try {
      answer = modelAnswer.parse(JSON.parse(json));
    } catch {
      throw new WorkError('Het taalmodel gaf geen bruikbaar voorstel terug. Probeer het opnieuw of formuleer je verzoek anders.', 422);
    }
    const known = new Set(this.deps.store.all().map((e) => e.id));
    const listed = new Set(items.map((e) => e.id));
    const changes: ProposedChange[] = [];
    let dropped = 0;
    for (const raw of answer.changes) {
      const c = modelChange.safeParse(raw);
      const ok =
        c.success &&
        (c.data.op === 'create' ? !!c.data.kind : !!c.data.entityId && listed.has(c.data.entityId)) &&
        (!c.data.fields?.projectId || known.has(c.data.fields.projectId)) &&
        (c.data.fields?.blockedBy ?? []).every((id) => known.has(id));
      if (!ok) {
        dropped++;
        continue;
      }
      const target = c.data.entityId ? this.deps.store.get(c.data.entityId) : undefined;
      changes.push({ id: newId('chg'), status: 'pending', ...c.data, title: target?.title ?? c.data.title });
    }
    return { summary: answer.summary || 'Voorstel van het taalmodel.', changes, dropped };
  }

  private apply(change: ProposedChange, origin: WorkProposal['origin']): string {
    const { store } = this.deps;
    const actor: DataOrigin = origin === 'demo' ? 'demo' : origin === 'model' ? 'model' : 'automation';
    const f = change.fields ?? {};
    const meta = (current: Record<string, unknown> = {}) => {
      const next: Record<string, unknown> = { ...current };
      if (f.dueDate !== undefined) next.dueDate = f.dueDate ?? undefined;
      if (f.scheduledFor !== undefined) next.scheduledFor = f.scheduledFor ?? undefined;
      if (f.estimateMinutes !== undefined) next.estimateMinutes = f.estimateMinutes;
      if (f.recurrence !== undefined) {
        next.repeatEvery = f.recurrence?.every;
        next.repeatInterval = f.recurrence ? (f.recurrence.interval ?? 1) : undefined;
      }
      return next;
    };
    const blockers = (id: string) => {
      for (const b of f.blockedBy ?? []) {
        if (wouldCreateCycle(b, id, store.all())) throw new WorkError('Die afhankelijkheid zou een kring maken.');
        const blocker = store.get(b);
        if (blocker && !blocker.relations.some((r) => r.type === 'blocks' && r.targetId === id)) store.update(b, { relations: [...blocker.relations, { targetId: id, type: 'blocks' }] }, actor);
      }
    };
    if (change.op === 'create') {
      const relations: Relation[] = f.projectId ? [{ targetId: f.projectId, type: 'part_of' }] : [];
      const created = store.create({
        kind: change.kind ?? 'task',
        title: f.title ?? change.title,
        content: f.content,
        status: f.status ?? (change.kind === 'project' || change.kind === 'goal' ? 'active' : 'open'),
        priority: f.priority,
        relations,
        meta: meta(),
        tags: this.deps.demo ? ['demo'] : undefined,
        source: { origin: actor, detail: 'voorstel geaccepteerd' },
      });
      blockers(created.id);
      return created.id;
    }
    const current = store.get(change.entityId!);
    if (!current || current.status === 'archived') throw new WorkError('Dit item bestaat niet meer of is al gearchiveerd.');
    if (change.op === 'delete') {
      // Least destructive: archived, not erased. You can bring it back in Second Brain.
      store.update(current.id, { status: 'archived' }, actor);
      return current.id;
    }
    const relations = f.projectId ? [...current.relations.filter((r) => r.type !== 'part_of'), { targetId: f.projectId, type: 'part_of' as const }] : undefined;
    store.update(current.id, { ...(f.title ? { title: f.title } : {}), ...(f.content !== undefined ? { content: f.content } : {}), ...(f.status ? { status: f.status } : {}), ...(f.priority ? { priority: f.priority } : {}), ...(relations ? { relations } : {}), meta: meta(current.meta) }, actor);
    blockers(current.id);
    return current.id;
  }

  private save(p: Omit<WorkProposal, 'id' | 'createdAt' | 'updatedAt'>): WorkProposal {
    const at = this.deps.now().toISOString();
    return this.deps.store.putDocument(PROPOSALS, { id: newId('wp'), ...p, createdAt: at, updatedAt: at });
  }

  private saveChange(p: WorkProposal, changeId: string, patch: Partial<ProposedChange>): WorkProposal {
    return this.deps.store.putDocument(PROPOSALS, { ...p, changes: p.changes.map((c) => (c.id === changeId ? { ...c, ...patch } : c)), updatedAt: this.deps.now().toISOString() });
  }
}
