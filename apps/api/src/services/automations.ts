import { automationToolProblems } from '@sbos/types';
import { withUsage } from './usage';
import { AUTOMATION_TOOLS } from '@sbos/types';
import type { AutomationDefinition, AutomationDraftRef, AutomationRun, AutomationTrigger, BrainEntity, SchedulerState } from '@sbos/types';
import { newId, type ToolRegistry } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { COLLECTIONS } from '../store/documentAdapters';
import { dailyBriefing, findStale } from './insights';

type Definition = Omit<AutomationDefinition, 'enabled' | 'nextRunAt' | 'lastRunAt' | 'running'>;

export const AUTOMATIONS: Definition[] = [
  { id: 'daily-briefing', name: 'Dagelijkse briefing', description: 'Zet elke ochtend je briefing klaar als conceptnotitie.', schedule: { time: '07:00' }, draftsOnly: true, tools: [] },
  { id: 'weekly-planning', name: 'Wekelijkse planning', description: 'Maandagochtend een conceptplanning met open taken en stilliggende items.', schedule: { time: '08:00', weekdays: [1] }, draftsOnly: true, tools: [] },
  { id: 'collect-content-ideas', name: 'Contentideeën verzamelen', description: 'Bundelt ideeën met tag "content" tot een conceptlijst.', schedule: { time: '09:00', weekdays: [2, 4] }, draftsOnly: true, tools: [] },
  { id: 'open-tasks-summary', name: 'Openstaande taken samenvatten', description: 'Conceptoverzicht van alle open taken per project.', schedule: { time: '17:30' }, draftsOnly: true, tools: [] },
  { id: 'repo-changes', name: 'Repository-wijzigingen controleren', description: 'Vraagt Graphify om een actueel repo-overzicht en bewaart dat als concept.', schedule: { time: '08:30' }, draftsOnly: true, tools: ['graphify.query'], sends: 'Een vaste vraag over je repository naar Graphify.' },
  { id: 'draft-posts', name: 'Conceptposts klaarzetten', description: 'Schrijft concepten voor open contentconcepten. Publiceert niets.', schedule: { time: '10:00', weekdays: [1, 3, 5] }, draftsOnly: true, tools: ['content.draft'], sends: 'Titel en tekst van maximaal 3 open contentconcepten naar je taalmodel.' },
  { id: 'video-suggestions', name: 'Videosuggesties voorbereiden', description: 'Hooks en titels voor open contentconcepten. Rendert niets.', schedule: { time: '11:00', weekdays: [5] }, draftsOnly: true, tools: ['video.prepare'], sends: 'Titels van maximaal 3 open contentconcepten naar je taalmodel.' },
];

/** "YYYY-MM-DD" in local time (the schedule is in local time too). */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function at(day: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
}

const onDay = (a: Definition, d: Date) => !a.schedule.weekdays || a.schedule.weekdays.includes(d.getDay());

/** Next time this schedule fires after `now`, skipping a day that already ran. */
export function nextRun(a: Definition, now: Date, lastDay?: string): Date | undefined {
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (!onDay(a, d) || localDay(d) === lastDay) continue;
    const t = at(d, a.schedule.time);
    if (i > 0 || t >= now) return t;
  }
  return undefined;
}

export class AutomationBusyError extends Error {
  readonly status = 409;
}

interface ScheduleState {
  id: 'automations';
  enabled: string[];
  /** Per automation: the local day it last ran (or was skipped). */
  lastDay?: Record<string, string>;
  scheduler?: boolean;
}

/**
 * Runs background jobs. Every run only creates drafts (status "draft"). The
 * ToolRegistry refuses any tool outside AUTOMATION_TOOLS for an automation, so
 * a job can never publish, send, delete, upload, touch GitHub or spend money;
 * that stays with you, via the Approval Center.
 *
 * Missed runs (laptop asleep or API off at the scheduled time) are caught up
 * once later that day. The day a job last ran is stored, so a restart never
 * runs it twice.
 */
export class AutomationService {
  private timer: NodeJS.Timeout | undefined;
  private readonly inFlight = new Set<string>();
  private state: ScheduleState;

  constructor(
    private readonly store: BrainStore,
    private readonly registry: ToolRegistry,
    private readonly now: () => Date,
    private readonly fromEnv = false,
    /** Cost controls: global pause and the most runs per day. */
    private readonly limits: { paused: () => boolean; maxRunsPerDay: () => number } = { paused: () => false, maxRunsPerDay: () => 12 },
  ) {
    this.state = { id: 'automations', enabled: [], lastDay: {}, ...store.getDocument<ScheduleState>(COLLECTIONS.settings, 'automations') };
    this.problems = automationToolProblems(registry.describe());
    for (const a of AUTOMATIONS) for (const t of a.tools) if (!(AUTOMATION_TOOLS as readonly string[]).includes(t)) this.problems.push(`${a.name} gebruikt ${t}, dat niet is toegestaan.`);
  }

  /** Safety check at start-up. When it finds anything, no automation runs, not even by hand. */
  readonly problems: string[];

  private assertSafe() {
    if (this.problems.length) throw Object.assign(new Error(`Automations staan geblokkeerd door een veiligheidscontrole: ${this.problems.join(' ')}`), { status: 503 });
  }

  /** Emergency stop: planner off and every automation off. Runs in progress finish, but only make drafts. */
  stopAll(): SchedulerState {
    this.state.enabled = [];
    this.state.scheduler = false;
    this.save();
    if (!this.fromEnv) this.stop();
    return this.scheduler();
  }

  private save() {
    this.state = this.store.putDocument(COLLECTIONS.settings, this.state);
  }

  private def(id: string): Definition {
    const a = AUTOMATIONS.find((x) => x.id === id);
    if (!a) throw Object.assign(new Error(`Automation ${id} bestaat niet.`), { status: 404 });
    return a;
  }

  list(): AutomationDefinition[] {
    const now = this.now();
    const lastRuns = new Map<string, string>();
    for (const r of this.runs()) if (!lastRuns.has(r.automationId)) lastRuns.set(r.automationId, r.startedAt);
    return AUTOMATIONS.map((a) => {
      const enabled = this.state.enabled.includes(a.id);
      return {
        ...a,
        enabled,
        nextRunAt: enabled ? nextRun(a, now, this.state.lastDay?.[a.id])?.toISOString() : undefined,
        lastRunAt: lastRuns.get(a.id),
        running: this.inFlight.has(a.id),
      };
    });
  }

  setEnabled(id: string, enabled: boolean): AutomationDefinition {
    const a = this.def(id);
    if (enabled) this.assertSafe();
    const set = new Set(this.state.enabled);
    if (enabled && !set.has(id)) {
      set.add(id);
      // Switching on after today's time has passed must not fire a "catch-up" run right away.
      const now = this.now();
      if (onDay(a, now) && at(now, a.schedule.time) < now) this.state.lastDay = { ...this.state.lastDay, [id]: localDay(now) };
    } else if (!enabled) set.delete(id);
    this.state.enabled = [...set];
    this.save();
    return this.list().find((x) => x.id === id)!;
  }

  runs(): AutomationRun[] {
    return this.store.listDocuments<AutomationRun>(COLLECTIONS.automationRuns, 100).map((r) => ({
      ...r,
      drafts: r.drafts?.map((d) => ({ ...d, status: this.draftStatus(d) })),
    }));
  }

  private draftStatus(d: AutomationDraftRef): string {
    if (d.section === 'brain') return this.store.get(d.id)?.status ?? 'verwijderd';
    return this.store.getDocument<{ status: string }>(COLLECTIONS.content, d.id)?.status ?? 'verwijderd';
  }

  get running(): boolean {
    return this.timer !== undefined;
  }

  /** True when the scheduler should run: turned on in the app, or by AUTOMATIONS_ENABLED=true. */
  get wanted(): boolean {
    return this.fromEnv || !!this.state.scheduler;
  }

  scheduler(): SchedulerState {
    return { running: this.running, enabled: !!this.state.scheduler, fromEnv: this.fromEnv, problems: this.problems };
  }

  setScheduler(on: boolean): SchedulerState {
    if (on) this.assertSafe();
    this.state.scheduler = on;
    this.save();
    if (on) this.start();
    else if (!this.fromEnv) this.stop();
    return this.scheduler();
  }

  start(intervalMs = 30_000): void {
    this.stop();
    if (this.problems.length) return;
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref();
    void this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Runs every enabled job whose time today has come and that has not run today. */
  async tick(): Promise<void> {
    if (this.limits.paused()) return;
    const now = this.now();
    const today = localDay(now);
    for (const a of AUTOMATIONS) {
      if (!this.state.enabled.includes(a.id) || !onDay(a, now)) continue;
      if (this.state.lastDay?.[a.id] === today || this.inFlight.has(a.id)) continue;
      const due = at(now, a.schedule.time);
      if (due > now) continue;
      this.state.lastDay = { ...this.state.lastDay, [a.id]: today };
      this.save();
      const late = now.getTime() - due.getTime() > 5 * 60_000;
      await this.run(a.id, late ? 'catch_up' : 'schedule');
    }
  }

  async run(id: string, trigger: AutomationTrigger = 'manual'): Promise<AutomationRun> {
    this.def(id);
    this.assertSafe();
    if (this.inFlight.has(id)) throw new AutomationBusyError('Deze automation draait al. Wacht tot hij klaar is.');
    if (this.limits.paused()) throw Object.assign(new Error('Second Brain OS staat op pauze. Automations draaien pas weer als je hervat.'), { status: 423 });
    const today = localDay(this.now());
    const ranToday = this.runs().filter((r) => localDay(new Date(r.startedAt)) === today).length;
    if (ranToday >= this.limits.maxRunsPerDay()) throw Object.assign(new Error(`Vandaag zijn al ${ranToday} automations gedraaid; het maximum is ${this.limits.maxRunsPerDay()} per dag (instelling onder Kosten).`), { status: 429 });
    this.inFlight.add(id);
    const run: AutomationRun = { id: newId('run'), automationId: id, trigger, startedAt: this.now().toISOString(), status: 'running', createdDrafts: [], drafts: [], summary: '' };
    this.store.putDocument(COLLECTIONS.automationRuns, run);
    try {
      // Booked on the Automation Agent, so its costs show up separately.
      const { drafts, summary } = await withUsage({ agentId: 'automation', purpose: `Automation ${this.def(id).name}` }, () => this.execute(id));
      Object.assign(run, { status: 'ok', createdDrafts: drafts.map((d) => d.id), drafts, summary, finishedAt: this.now().toISOString() });
    } catch (err) {
      Object.assign(run, { status: 'error', error: err instanceof Error ? err.message : String(err), finishedAt: this.now().toISOString() });
    } finally {
      this.inFlight.delete(id);
    }
    return this.store.putDocument(COLLECTIONS.automationRuns, run);
  }

  /** Keep a draft (note becomes "open") or throw it away. Content drafts are handled in Content Studio. */
  decideDraft(runId: string, draftId: string, keep: boolean): AutomationDraftRef {
    const run = this.store.getDocument<AutomationRun>(COLLECTIONS.automationRuns, runId);
    const ref = run?.drafts?.find((d) => d.id === draftId);
    if (!ref) throw Object.assign(new Error('Dit concept hoort niet bij deze run.'), { status: 404 });
    if (ref.section !== 'brain') throw Object.assign(new Error('Contentconcepten beoordeel je in Content Studio.'), { status: 400 });
    const entity = this.store.get(draftId);
    if (!entity) throw Object.assign(new Error('Dit concept bestaat niet meer.'), { status: 404 });
    if (entity.status !== 'draft') throw Object.assign(new Error('Over dit concept is al beslist.'), { status: 409 });
    if (keep) this.store.update(draftId, { status: 'open' });
    else this.store.delete(draftId);
    return { ...ref, status: keep ? 'open' : 'verwijderd' };
  }

  private draftNote(title: string, content: string, tags: string[], origin: 'automation' | 'graphify' = 'automation'): AutomationDraftRef {
    const note = this.store.create({ kind: 'note', title, content, tags: ['automation', ...tags], status: 'draft', source: { origin, detail: 'automation' } });
    return { id: note.id, title: note.title, section: 'brain' };
  }

  private async execute(id: string): Promise<{ drafts: AutomationDraftRef[]; summary: string }> {
    const now = this.now();
    const all = this.store.all();
    const day = localDay(now);
    const list = (items: BrainEntity[]) => items.map((e) => `- ${e.title}`).join('\n') || '- (geen)';
    const openTasks = all.filter((e) => e.kind === 'task' && ['open', 'active', 'waiting'].includes(e.status));
    const concepts = all.filter((e) => e.kind === 'content_concept' && e.status === 'open').slice(0, 3);

    switch (id) {
      case 'daily-briefing': {
        const pending = this.store.listDocuments<{ status: string }>(COLLECTIONS.approvals).filter((a) => a.status === 'pending').length;
        const b = dailyBriefing(all, now, pending);
        const body = `${b.summary}\n\nFocus:\n${list(b.focus)}\n\nDeadlines:\n${list(b.dueSoon)}\n\nLigt stil:\n${list(b.stale)}`;
        return { drafts: [this.draftNote(`Briefing ${day}`, body, ['briefing'])], summary: b.summary };
      }
      case 'weekly-planning': {
        const body = `Open taken:\n${list(openTasks)}\n\nLigt stil:\n${list(findStale(all, now))}`;
        return { drafts: [this.draftNote(`Weekplanning ${day}`, body, ['planning'])], summary: `${openTasks.length} open taken` };
      }
      case 'collect-content-ideas': {
        const ideas = all.filter((e) => (e.kind === 'idea' || e.kind === 'inbox') && e.tags.includes('content'));
        return { drafts: [this.draftNote(`Contentideeën ${day}`, list(ideas), ['content'])], summary: `${ideas.length} ideeën gebundeld` };
      }
      case 'open-tasks-summary': {
        return { drafts: [this.draftNote(`Open taken ${day}`, list(openTasks), ['taken'])], summary: `${openTasks.length} open taken` };
      }
      case 'repo-changes': {
        const result = await this.registry.execute<{ text: string; origin: string }>(
          'graphify.query',
          { question: 'Geef een kort overzicht van de belangrijkste modules en recente structuur van deze repository.' },
          { requestedBy: 'automation' },
        );
        if (result.status !== 'ok') throw new Error(result.status === 'error' ? result.error : 'Onverwachte status');
        const origin = result.origin === 'graphify' ? 'graphify' : 'automation';
        return { drafts: [this.draftNote(`Repo-overzicht ${day}`, result.data.text, ['repo'], origin)], summary: `Bron: ${result.origin}` };
      }
      case 'draft-posts': {
        const drafts: AutomationDraftRef[] = [];
        for (const c of concepts) {
          const r = await this.registry.execute<{ id: string; title?: string }>(
            'content.draft',
            { idea: `${c.title}\n${c.content}`, goal: String(c.meta.goal ?? 'Waarde geven'), audience: String(c.meta.audience ?? 'Mijn volgers'), style: String(c.meta.style ?? 'Persoonlijk'), format: String(c.meta.format ?? 'linkedin_post') },
            { requestedBy: 'automation' },
          );
          if (r.status === 'ok') drafts.push({ id: r.data.id, title: r.data.title ?? c.title, section: 'content' });
          else if (r.status === 'error') throw new Error(r.error);
        }
        return { drafts, summary: `${drafts.length} conceptposts klaargezet` };
      }
      case 'video-suggestions': {
        const drafts: AutomationDraftRef[] = [];
        for (const c of concepts) {
          const r = await this.registry.execute<{ suggestions: string }>('video.prepare', { topic: c.title, operation: 'hooks_titles' }, { requestedBy: 'automation' });
          if (r.status === 'ok') drafts.push(this.draftNote(`Videosuggesties: ${c.title}`, r.data.suggestions, ['video'], 'automation'));
          else if (r.status === 'error') throw new Error(r.error);
        }
        return { drafts, summary: `${drafts.length} videosuggesties` };
      }
      default:
        throw new Error(`Automation ${id} heeft geen implementatie.`);
    }
  }
}
