import { automationToolProblems } from '@sbos/types';
import { currentTask, withUsage } from './usage';
import { AUTOMATION_TOOLS } from '@sbos/types';
import type { AgentId, AutomationDefinition, AutomationDraftRef, AutomationRun, AutomationSettings, AutomationTrigger, BrainEntity, ChannelStats, ContentDraft, PlannedVideo, ResearchReport, SchedulerState } from '@sbos/types';
import { newId, type Report, type ReportsPort, type ToolRegistry } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { COLLECTIONS } from '../store/documentAdapters';
import { dailyBriefing, findStale } from './insights';

type Definition = Omit<AutomationDefinition, 'enabled' | 'nextRunAt' | 'lastRunAt' | 'running' | 'settings'>;

export const AUTOMATIONS: Definition[] = [
  { id: 'daily-briefing', agentId: 'work', name: 'Dagelijkse briefing', description: 'Zet elke ochtend je briefing klaar als conceptnotitie.', schedule: { time: '07:00' }, draftsOnly: true, tools: [] },
  { id: 'weekly-planning', agentId: 'work', name: 'Wekelijkse planning', description: 'Maandagochtend een conceptplanning met open taken en stilliggende items.', schedule: { time: '08:00', weekdays: [1] }, draftsOnly: true, tools: [] },
  { id: 'collect-content-ideas', agentId: 'marketing', name: 'Contentideeën verzamelen', description: 'Bundelt ideeën met tag "content" tot een conceptlijst.', schedule: { time: '09:00', weekdays: [2, 4] }, draftsOnly: true, tools: [] },
  { id: 'open-tasks-summary', agentId: 'work', name: 'Openstaande taken samenvatten', description: 'Conceptoverzicht van alle open taken per project.', schedule: { time: '17:30' }, draftsOnly: true, tools: [] },
  { id: 'repo-changes', agentId: 'code', name: 'Repository-wijzigingen controleren', description: 'Vraagt Graphify om een actueel repo-overzicht en bewaart dat als concept.', schedule: { time: '08:30' }, draftsOnly: true, tools: ['graphify.query'], sends: 'Een vaste vraag over je repository naar Graphify.' },
  { id: 'draft-posts', agentId: 'marketing', name: 'Conceptposts klaarzetten', description: 'Schrijft concepten voor open contentconcepten. Publiceert niets.', schedule: { time: '10:00', weekdays: [1, 3, 5] }, draftsOnly: true, tools: ['content.draft'], sends: 'Titel en tekst van maximaal 3 open contentconcepten naar je taalmodel.' },
  { id: 'video-suggestions', agentId: 'video', name: 'Videosuggesties voorbereiden', description: 'Hooks en titels voor open contentconcepten. Rendert niets.', schedule: { time: '11:00', weekdays: [5] }, draftsOnly: true, tools: ['video.prepare'], sends: 'Titels van maximaal 3 open contentconcepten naar je taalmodel.' },
  // ---- phase 5: one job per agent, all drafts ----
  {
    id: 'youtube-analysis',
    agentId: 'youtube',
    name: 'YouTube-analyse',
    description: 'Wekelijks een conceptanalyse van je kanaal: best bekeken video’s, lang tegenover Shorts, en wat er in je contentkalender staat. Alleen lezen.',
    schedule: { time: '09:30', weekdays: [1] },
    draftsOnly: true,
    tools: [],
    sends: 'Je kanaal-id naar de officiële YouTube Data API (alleen lezen). Niets naar een taalmodel.',
  },
  {
    id: 'scheduled-research',
    agentId: 'research',
    name: 'Geplande research',
    description: 'Wekelijks een conceptvoorstel met onderzoeksvragen over jouw onderwerpen. Zoekt zelf niets: elke zoekopdracht stuur jij naar de Approval Center.',
    schedule: { time: '08:00', weekdays: [5] },
    draftsOnly: true,
    tools: [],
    configurable: ['topics'],
  },
  { id: 'project-updates', agentId: 'work', name: 'Projectupdates', description: 'Vrijdagmiddag per actief project een conceptupdate: wat af is, wat open staat, wat te laat is of stilligt.', schedule: { time: '16:00', weekdays: [5] }, draftsOnly: true, tools: [] },
  {
    id: 'marketing-report',
    agentId: 'marketing',
    name: 'Marketingrapport',
    description: 'Maandag een conceptrapport over je content: wat klaarstaat, wat goedgekeurd of ingepland is, je videokalender en recente research.',
    schedule: { time: '10:00', weekdays: [1] },
    draftsOnly: true,
    tools: [],
  },
  // ---- the daily round of the channel: figures the app already has, no model ----
  { id: 'channel-daily', agentId: 'youtube', name: 'Dagelijkse kanaalronde', description: 'Elke ochtend één concept: hoe je Shorts lopen, of je kanaal er nog netjes uitziet en welk verhaal je hierna kunt maken. Verandert of plaatst zelf niets.', schedule: { time: '09:00' }, draftsOnly: true, tools: [], sends: 'Je kanaal-id naar de officiële YouTube Data API (alleen lezen). Niets naar een taalmodel.' },
  { id: 'shorts-check', agentId: 'quality', name: 'Shorts nakijken', description: 'Kijkt elke middag of er Shorts op je wachten en wat er nog niet goed is. Je krijgt alleen een concept als er iets te doen is.', schedule: { time: '15:00' }, draftsOnly: true, tools: [] },
  { id: 'cost-watch', agentId: 'finance', name: 'Kosten bewaken', description: 'Kijkt elke avond wat er is uitgegeven. Je krijgt alleen een concept als je 80% van een limiet hebt gebruikt.', schedule: { time: '20:30' }, draftsOnly: true, tools: [] },
];

/** Jobs that call the language model (and so can cost money). The rest only read and write locally. */
const USES_MODEL = new Set(['draft-posts', 'video-suggestions']);

/** Where each job reads from, shown per automation. */
const SOURCES: Record<string, string[]> = {
  'daily-briefing': ['taken', 'agenda', 'notities'],
  'weekly-planning': ['taken', 'projecten'],
  'collect-content-ideas': ['ideeën met tag "content"'],
  'open-tasks-summary': ['taken', 'projecten'],
  'repo-changes': ['Graphify (alleen lezen)'],
  'draft-posts': ['open contentconcepten', 'taalmodel'],
  'video-suggestions': ['open contentconcepten', 'taalmodel'],
  'youtube-analysis': ['YouTube Data API (alleen lezen)', 'contentkalender'],
  'scheduled-research': ['jouw onderwerpen', 'open projecten'],
  'project-updates': ['projecten', 'taken'],
  'marketing-report': ['Content Studio', 'videokalender', 'research'],
  'channel-daily': ['YouTube Data API (alleen lezen)', 'verhalenlijst'],
  'shorts-check': ['controles van de Short Factory'],
  'cost-watch': ['kostenlogboek', 'limieten'],
};

const reportLines = (r: Report) => r.lines.map((l) => `- ${l.title}: ${l.detail}`).join('\n') || '- (geen)';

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
  settings?: Record<string, AutomationSettings>;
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
    private readonly limits: {
      paused: () => boolean;
      maxRunsPerDay: () => number;
      agentPaused?: (agentId: string) => boolean;
      /** Estimated model cost booked on one run. */
      costOf?: (runId: string) => number | undefined;
      /** Failures in a row before an automation is switched off. */
      errorLimit?: () => number;
    } = { paused: () => false, maxRunsPerDay: () => 12 },
    /** Read-only sources for the per-agent jobs, and each agent's tool list for the safety check. */
    private readonly sources: AutomationSources = {},
  ) {
    this.state = { id: 'automations', enabled: [], lastDay: {}, ...store.getDocument<ScheduleState>(COLLECTIONS.settings, 'automations') };
    this.problems = automationToolProblems(registry.describe());
    for (const a of AUTOMATIONS) for (const t of a.tools) if (!(AUTOMATION_TOOLS as readonly string[]).includes(t)) this.problems.push(`${a.name} gebruikt ${t}, dat niet is toegestaan.`);
    // A job may only use tools its own agent may use.
    if (sources.agentTools)
      for (const a of AUTOMATIONS) {
        const tools = sources.agentTools(a.agentId);
        if (!tools) this.problems.push(`${a.name} hoort bij onbekende agent ${a.agentId}.`);
        else for (const t of a.tools) if (!tools.includes(t)) this.problems.push(`${a.name} gebruikt ${t}, maar agent ${a.agentId} mag dat niet.`);
      }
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
    const lastRuns = new Map<string, AutomationRun>();
    for (const r of this.runs()) if (!lastRuns.has(r.automationId)) lastRuns.set(r.automationId, r);
    return AUTOMATIONS.map((a) => {
      const enabled = this.state.enabled.includes(a.id);
      return {
        ...a,
        ...(a.configurable ? { settings: this.state.settings?.[a.id] ?? {} } : {}),
        enabled,
        nextRunAt: enabled ? nextRun(a, now, this.state.lastDay?.[a.id])?.toISOString() : undefined,
        lastRunAt: lastRuns.get(a.id)?.startedAt,
        lastStatus: lastRuns.get(a.id)?.status,
        errorStreak: this.errorStreak(a.id),
        running: this.inFlight.has(a.id),
        expectedCost: USES_MODEL.has(a.id) ? 'enkele centen per run (taalmodel, binnen je limiet per taak)' : 'geen modelkosten',
        sources: SOURCES[a.id] ?? ['je eigen Second Brain'],
      };
    });
  }

  /** Failed runs in a row for one automation, newest first. */
  errorStreak(id: string): number {
    let n = 0;
    for (const r of this.runs()) {
      if (r.automationId !== id || r.status === 'running') continue;
      if (r.status !== 'error') break;
      n++;
    }
    return n;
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

  /** Changes the settings of one automation (only the ones it has). */
  setSettings(id: string, settings: AutomationSettings): AutomationDefinition {
    const a = this.def(id);
    if (!a.configurable?.length) throw Object.assign(new Error(`${a.name} heeft geen instellingen.`), { status: 400 });
    const topics = [...new Set((settings.topics ?? []).map((t) => t.trim()).filter(Boolean))].slice(0, 5);
    this.state.settings = { ...this.state.settings, [id]: { topics } };
    this.save();
    return this.list().find((x) => x.id === id)!;
  }

  /** Turns off every automation of one agent. */
  disableAgent(agentId: string): AutomationDefinition[] {
    const ids = AUTOMATIONS.filter((a) => a.agentId === agentId).map((a) => a.id);
    if (!ids.length) throw Object.assign(new Error(`Agent ${agentId} heeft geen automations.`), { status: 404 });
    this.state.enabled = this.state.enabled.filter((id) => !ids.includes(id));
    this.save();
    return this.list().filter((a) => a.agentId === agentId);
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
      // A paused agent's automations wait; they are not counted as run today.
      if (this.limits.agentPaused?.(a.agentId)) continue;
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
    if (this.limits.agentPaused?.(this.def(id).agentId)) throw Object.assign(new Error('De agent van deze automation is gepauzeerd. Hervat de agent onder Agents.'), { status: 423 });
    const today = localDay(this.now());
    const ranToday = this.runs().filter((r) => localDay(new Date(r.startedAt)) === today).length;
    if (ranToday >= this.limits.maxRunsPerDay()) throw Object.assign(new Error(`Vandaag zijn al ${ranToday} automations gedraaid; het maximum is ${this.limits.maxRunsPerDay()} per dag (instelling onder Kosten).`), { status: 429 });
    this.inFlight.add(id);
    const run: AutomationRun = { id: currentTask() ?? newId('run'), automationId: id, trigger, startedAt: this.now().toISOString(), status: 'running', createdDrafts: [], drafts: [], summary: '' };
    this.store.putDocument(COLLECTIONS.automationRuns, run);
    try {
      // Booked on the agent the job works for, so each agent's costs include its automations.
      // The run id is the job id, so the token and cost limits per task apply to each run.
      const { drafts, summary } = await withUsage({ agentId: this.def(id).agentId as AgentId, jobId: run.id, purpose: `Automation ${this.def(id).name}` }, () => this.execute(id));
      Object.assign(run, { status: 'ok', createdDrafts: drafts.map((d) => d.id), drafts, summary, finishedAt: this.now().toISOString() });
    } catch (err) {
      Object.assign(run, { status: 'error', error: err instanceof Error ? err.message : String(err), finishedAt: this.now().toISOString() });
    } finally {
      this.inFlight.delete(id);
    }
    const cost = this.limits.costOf?.(run.id);
    if (cost) run.costUsd = cost;
    if (run.status === 'error') {
      const limit = this.limits.errorLimit?.() ?? 3;
      const streak = 1 + this.errorStreak(id);
      if (limit > 0 && streak >= limit && this.state.enabled.includes(id)) {
        this.state.enabled = this.state.enabled.filter((x) => x !== id);
        this.save();
        run.autoDisabled = true;
        run.error = `${run.error} · Uitgezet na ${streak} mislukte runs op rij. Zet hem weer aan als het probleem is opgelost.`;
      }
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

  private draftNote(title: string, content: string, tags: string[], origin: 'automation' | 'graphify' | 'external' | 'demo' = 'automation'): AutomationDraftRef {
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
      case 'youtube-analysis':
        return this.youtubeAnalysis(day);
      case 'scheduled-research':
        return this.researchProposal(all, day);
      case 'project-updates':
        return this.projectUpdates(all, now, day);
      case 'marketing-report':
        return this.marketingReport(all, now, day);
      case 'channel-daily': {
        const [channel, next] = [await this.reports.channel(), await this.reports.nextShort()];
        // The look is an extra: when YouTube refuses it, the figures still come through.
        const look = await this.sources.youtubeLook?.().catch((err: Error): Report => ({ answer: `Kon niet nakijken hoe je kanaal eruitziet: ${err.message}`, lines: [] }));
        const tidy = look ? `\n\nZo ziet je kanaal eruit:\n${look.answer}${look.lines.length ? `\n${reportLines(look)}` : ''}` : '';
        const body = `${channel.answer}\n\n${reportLines(channel)}${tidy}\n\nVolgende Short:\n${next.answer}`;
        return { drafts: [this.draftNote(`Kanaalronde ${day}`, body, ['youtube'], channel.origin)], summary: [channel.answer, look?.answer].filter(Boolean).join(' ') };
      }
      case 'shorts-check': {
        const r = await this.reports.checkShorts();
        return { drafts: r.problems ? [this.draftNote(`Shorts nakijken ${day}`, `${r.answer}\n\n${reportLines(r)}`, ['youtube'])] : [], summary: r.answer };
      }
      case 'cost-watch': {
        const r = await this.reports.costs();
        const high = (this.sources.budgetLevel?.() ?? 0) >= 80;
        return { drafts: high ? [this.draftNote(`Kosten ${day}`, `${r.answer}\n\n${reportLines(r)}`, ['kosten'])] : [], summary: r.answer };
      }
      default:
        throw new Error(`Automation ${id} heeft geen implementatie.`);
    }
  }

  private get reports(): ReportsPort {
    if (!this.sources.reports) throw new Error('Dit overzicht is hier niet beschikbaar.');
    return this.sources.reports;
  }

  // ---- phase 5: per-agent jobs. They read your own data or an official read-only source and write one draft. ----

  private async youtubeAnalysis(day: string): Promise<{ drafts: AutomationDraftRef[]; summary: string }> {
    if (!this.sources.youtubeStats) throw new Error('YouTube is niet verbonden: geen analyse gemaakt.');
    const r = await this.sources.youtubeStats();
    // No connection, no numbers: never example figures in Live Mode.
    if (!r.connected) throw new Error(`YouTube is niet verbonden: geen analyse gemaakt. ${r.detail}`);
    const st = r.stats;
    const nf = (n: number) => n.toLocaleString('nl-NL');
    const since = Date.now() - 90 * 86_400_000;
    const recent = st.videos.filter((v) => Date.parse(v.publishedAt) >= since);
    const avg = (vs: typeof st.videos) => (vs.length ? Math.round(vs.reduce((n, v) => n + v.views, 0) / vs.length) : undefined);
    const shorts = recent.filter((v) => v.isShort);
    const long = recent.filter((v) => !v.isShort);
    const top = [...st.videos].sort((a, b) => b.views - a.views).slice(0, 5);
    const upcoming = (this.sources.plannedVideos?.() ?? []).filter((p) => p.date >= day).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
    const source = st.origin === 'demo' ? 'DEMO DATA (voorbeeldkanaal, geen echte cijfers)' : `YouTube Data API (officieel, alleen lezen), opgehaald ${st.fetchedAt.slice(0, 16).replace('T', ' ')}`;
    const body = [
      `Bron: ${source}.`,
      '',
      `Kanaal: ${st.title}${st.subscribers !== undefined ? ` · ${nf(st.subscribers)} abonnees` : ''} · ${nf(st.views)} weergaven · ${st.videoCount} video’s`,
      '',
      'Best bekeken (van de opgehaalde video’s):',
      ...(top.length ? top.map((v) => `- ${v.title}: ${nf(v.views)} weergaven${v.isShort ? ' (Short)' : ''}`) : ['- (geen video’s opgehaald)']),
      '',
      'Laatste 90 dagen:',
      `- lange video’s: ${long.length}${avg(long) !== undefined ? `, gemiddeld ${nf(avg(long)!)} weergaven` : ''}`,
      `- Shorts: ${shorts.length}${avg(shorts) !== undefined ? `, gemiddeld ${nf(avg(shorts)!)} weergaven` : ''}`,
      '',
      'In je contentkalender:',
      ...(upcoming.length ? upcoming.map((p) => `- ${p.date} ${p.title} (${p.format === 'short' ? 'Short' : 'lang'}, ${p.stage})`) : ['- (niets ingepland)']),
      '',
      'Let op: dit zijn alleen de cijfers die de API geeft (geen kijktijd of doorklikratio). Een verschil tussen video’s kan ook toeval of timing zijn.',
    ].join('\n');
    return { drafts: [this.draftNote(`YouTube-analyse ${day}`, body, ['youtube'], st.origin === 'demo' ? 'demo' : 'external')], summary: `${st.videos.length} video’s gelezen (${st.origin === 'demo' ? 'DEMO DATA' : 'YouTube Data API'})` };
  }

  private researchProposal(all: BrainEntity[], day: string): { drafts: AutomationDraftRef[]; summary: string } {
    const own = this.state.settings?.['scheduled-research']?.topics ?? [];
    const projects = all.filter((e) => e.kind === 'project' && ['open', 'active'].includes(e.status)).slice(0, 3);
    const topics = own.length ? own : projects.map((p) => p.title);
    if (!topics.length) throw new Error('Geen onderwerpen: stel onderwerpen in bij deze automation, of maak een actief project aan.');
    const reports = this.sources.researchReports?.() ?? [];
    const lastAbout = (t: string) => reports.filter((r) => r.question.toLowerCase().includes(t.toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const proposals = topics.map((t) => `Wat is er de afgelopen weken nieuw of veranderd rond "${t}", en welke bronnen zijn betrouwbaar?`);
    const body = [
      own.length ? 'Onderwerpen: door jou ingesteld.' : 'Onderwerpen: je actieve projecten (stel eigen onderwerpen in bij de automation).',
      'Er is niets gezocht en er zijn geen kosten gemaakt. Stuur een vraag zelf naar de Approval Center als je hem wilt laten uitzoeken; daar zie je eerst wat er verstuurd wordt.',
      '',
      ...topics.map((t, i) => {
        const last = lastAbout(t);
        return `${i + 1}. ${proposals[i]}\n   Laatste research hierover: ${last ? last.createdAt.slice(0, 10) : 'nog geen'}`;
      }),
    ].join('\n');
    const ref = this.draftNote(`Researchvoorstel ${day}`, body, ['research']);
    return { drafts: [{ ...ref, proposals }], summary: `${proposals.length} onderzoeksvragen voorgesteld, niets gezocht` };
  }

  private projectUpdates(all: BrainEntity[], now: Date, day: string): { drafts: AutomationDraftRef[]; summary: string } {
    const projects = all.filter((e) => e.kind === 'project' && ['open', 'active', 'waiting'].includes(e.status));
    if (!projects.length) return { drafts: [], summary: 'Geen actieve projecten: geen update gemaakt.' };
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
    const stale = new Set(findStale(all, now).map((e) => e.id));
    const byId = new Map(all.map((e) => [e.id, e]));
    const sections = projects.map((p) => {
      const linked = new Set([...p.relations.map((r) => r.targetId), ...all.filter((e) => e.relations.some((r) => r.targetId === p.id)).map((e) => e.id)]);
      const tasks = [...linked].map((id) => byId.get(id)).filter((e): e is BrainEntity => !!e && e.kind === 'task');
      const done = tasks.filter((t) => t.status === 'done' && t.updatedAt >= weekAgo);
      const open = tasks.filter((t) => ['open', 'active', 'waiting'].includes(t.status));
      const late = open.filter((t) => typeof t.meta.dueDate === 'string' && (t.meta.dueDate as string) < day);
      const still = open.filter((t) => stale.has(t.id));
      const line = (es: BrainEntity[]) => (es.length ? es.map((e) => `  - ${e.title}`).join('\n') : '  - (geen)');
      return [`## ${p.title}${stale.has(p.id) ? ' (ligt stil)' : ''}`, `Afgerond deze week (${done.length}):`, line(done), `Open (${open.length}):`, line(open), `Te laat (${late.length}):`, line(late), `Ligt stil (${still.length}):`, line(still)].join('\n');
    });
    const body = ['Bron: je eigen projecten en taken in Second Brain OS. Niets verstuurd.', '', ...sections].join('\n\n');
    return { drafts: [this.draftNote(`Projectupdates ${day}`, body, ['projecten'])], summary: `${projects.length} projecten bijgewerkt` };
  }

  private marketingReport(all: BrainEntity[], now: Date, day: string): { drafts: AutomationDraftRef[]; summary: string } {
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
    const in14 = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14));
    const content = this.store.listDocuments<ContentDraft>(COLLECTIONS.content, 1000);
    const byStatus = new Map<string, number>();
    for (const c of content) byStatus.set(c.status, (byStatus.get(c.status) ?? 0) + 1);
    const newThisWeek = content.filter((c) => (c as { createdAt?: string }).createdAt && (c as { createdAt: string }).createdAt >= weekAgo).length;
    const planned = (this.sources.plannedVideos?.() ?? []).filter((p) => p.date >= day && p.date <= in14).sort((a, b) => a.date.localeCompare(b.date));
    const research = (this.sources.researchReports?.() ?? []).filter((r) => r.createdAt >= weekAgo);
    const ideas = all.filter((e) => (e.kind === 'idea' || e.kind === 'content_concept') && e.status === 'open').length;
    const body = [
      'Bron: je eigen content, kalender en research in Second Brain OS. Geen bereik- of klikcijfers: er is geen social-media-koppeling, dus die ontbreken.',
      '',
      'Content per status:',
      ...(byStatus.size ? [...byStatus].map(([s, n]) => `- ${s}: ${n}`) : ['- (nog geen content)']),
      `Nieuw deze week: ${newThisWeek}`,
      `Open ideeën en concepten: ${ideas}`,
      '',
      'Video’s de komende 14 dagen:',
      ...(planned.length ? planned.map((p) => `- ${p.date} ${p.title} (${p.stage})`) : ['- (niets ingepland)']),
      '',
      'Research deze week:',
      ...(research.length ? research.map((r) => `- ${r.question} (${r.sources.length} bronnen)`) : ['- (geen)']),
    ].join('\n');
    return { drafts: [this.draftNote(`Marketingrapport ${day}`, body, ['marketing'])], summary: `${content.length} contentstukken, ${planned.length} video’s ingepland` };
  }
}

/** Read-only inputs for the per-agent automations. All optional: a missing source means "not connected". */
export interface AutomationSources {
  reports?: ReportsPort;
  /** Highest level reached of the day, week and month limits, in percent. */
  budgetLevel?: () => number;
  youtubeStats?: () => Promise<{ connected: false; detail: string } | { connected: true; stats: ChannelStats }>;
  /** What is missing on the public channel; undefined when there is no read-only YouTube key. */
  youtubeLook?: () => Promise<Report | undefined>;
  plannedVideos?: () => PlannedVideo[];
  researchReports?: () => ResearchReport[];
  /** The tools an agent may use, for the start-up safety check. */
  agentTools?: (agentId: string) => readonly string[] | undefined;
}
