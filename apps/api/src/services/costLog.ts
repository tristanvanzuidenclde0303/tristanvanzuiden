import { maskSecrets, newId } from '@sbos/agent-core';
import { COST_LOG_STATUS, PRODUCTION_MODE_LABELS, eur, type AgentId, type AutomationRun, type CostLogEntry, type CostLogRow, type CostLogStatus, type CostPlan, type Job, type SfRun, type UsageRecord } from '@sbos/types';
import type { BrainStore } from '../store/BrainStore';
import { COLLECTIONS } from '../store/documentAdapters';
import { JOBS } from './jobs';
import { SHORT_FACTORY } from './shortFactory';
import type { UsageService } from './usage';

const COST_LOG = 'cost_log';
const KEEP = 2000;

const JOB_STATUS: Record<Job['status'], CostLogStatus> = { draft: 'waiting', queued: 'waiting', scheduled: 'waiting', awaiting_approval: 'waiting', blocked: 'stopped', running: 'running', paused: 'paused', completed: 'done', failed: 'failed', cancelled: 'stopped' };
const SF_STATUS: Record<SfRun['status'], CostLogStatus> = { clarify: 'waiting', awaiting_approval: 'waiting', running: 'running', render: 'running', review: 'done', done: 'done', stopped: 'paused', failed: 'failed' };

/** What every task was expected to cost, what it did cost, and why it stopped. Never holds keys or payment details. */
export class CostLog {
  constructor(private readonly deps: { store: BrainStore; usage: UsageService; now: () => Date }) {}

  private save(e: CostLogEntry): CostLogEntry {
    return this.deps.store.putDocument(COST_LOG, e);
  }

  /** A task you started, with the costs you agreed to. The same order started again keeps one line. */
  open(id: string, plan: CostPlan, approval: string, parts?: string[], inPlan = false): CostLogEntry {
    // Costs that were already part of the plan of this task are not counted twice.
    const before = this.deps.store.getDocument<CostLogEntry>(COST_LOG, id);
    if (before && inPlan) return this.save({ ...before, approval, status: 'running' });
    return this.save({
      id,
      at: before?.at ?? this.deps.now().toISOString(),
      action: maskSecrets(plan.action).text,
      agents: [...new Set([...(before?.agents ?? []), ...plan.agents])],
      connectors: [...new Set([...(before?.connectors ?? []), ...plan.connectors])],
      mode: plan.mode,
      images: (before?.images ?? 0) + plan.images,
      audioSec: (before?.audioSec ?? 0) + plan.audioSec,
      videoSec: (before?.videoSec ?? 0) + plan.videoSec,
      lowUsd: (before?.lowUsd ?? 0) + plan.low,
      highUsd: (before?.highUsd ?? 0) + plan.high,
      status: 'running',
      approval,
      fallbacks: [],
      parts: parts?.length ? parts : before?.parts,
    });
  }

  move(from: string, to: string, parts: string[]): void {
    const e = this.deps.store.getDocument<CostLogEntry>(COST_LOG, from);
    if (!e) return;
    this.deps.store.deleteDocument(COST_LOG, from);
    this.save({ ...e, id: to, parts });
  }

  close(id: string, status: CostLogStatus, reason?: string): void {
    const e = this.deps.store.getDocument<CostLogEntry>(COST_LOG, id);
    if (e) this.save({ ...e, status, reason: reason ? maskSecrets(reason).text.slice(0, 300) : undefined });
  }

  /** Free work on this computer: written down as €0,00. */
  free(action: string, connector: string, error?: string): void {
    this.save({ id: newId('act'), at: this.deps.now().toISOString(), action, agents: [], connectors: [connector], images: 0, audioSec: 0, videoSec: 0, lowUsd: 0, highUsd: 0, status: error ? 'failed' : 'done', reason: error && maskSecrets(error).text.slice(0, 300), approval: 'Niet nodig: gratis', fallbacks: [] });
  }

  /** Everything, newest first. Jobs, orders and scheduled automations take their status from where they live. */
  list(limit = 200): CostLogRow[] {
    const { store, usage } = this.deps;
    const entries = new Map(store.listDocuments<CostLogEntry>(COST_LOG, KEEP).map((e) => [e.id, e]));
    const blank = (id: string, at: string, action: string, agents: AgentId[], approval: string): CostLogEntry => ({ id, at, action, agents, connectors: [], images: 0, audioSec: 0, videoSec: 0, status: 'waiting', approval, fallbacks: [] });
    const jobs = new Map(store.listDocuments<Job>(JOBS, KEEP).map((j) => [j.id, j]));
    for (const j of jobs.values()) {
      if (j.parentId || j.status === 'draft' || j.status === 'blocked') continue;
      const e = entries.get(j.id) ?? blank(j.id, j.createdAt, j.title, [j.agentId], 'Gestart zonder betaalde stap');
      const why = j.childIds.map((c) => jobs.get(c)).find((c) => c?.status === 'paused' || c?.status === 'failed') ?? j;
      const reason = j.error ?? (['paused', 'failed'].includes(why.status) ? (why.error ?? why.log.filter((l) => l.level === 'warning').at(-1)?.text) : undefined);
      entries.set(j.id, { ...e, parts: j.childIds, mode: j.mode ?? e.mode, status: JOB_STATUS[why.status === 'paused' ? 'paused' : j.status], reason });
    }
    for (const r of store.listDocuments<SfRun>(SHORT_FACTORY, 500)) {
      if (r.test || !r.estimate) continue;
      const e = entries.get(r.id) ?? { ...blank(r.id, r.createdAt, `Short Factory: ${r.topic}`, ['youtube'], r.researchId ? 'Goedgekeurd in het Approval Center' : 'Nog niet goedgekeurd'), lowUsd: r.estimate.low, highUsd: r.estimate.high };
      entries.set(r.id, {
        ...e,
        mode: r.mode ?? e.mode,
        status: SF_STATUS[r.status],
        reason: r.error,
        images: r.shorts.reduce((n, s) => n + s.scenes.filter((x) => x.picture).length, 0),
        audioSec: Math.round(r.shorts.filter((s) => s.voice.state === 'done').reduce((n, s) => n + s.scenes.reduce((m, x) => m + (x.durationSec ?? 0), 0), 0)),
        videoSec: Math.round(r.shorts.reduce((n, s) => n + (s.render.durationSec ?? 0), 0)),
      });
    }
    for (const r of store.listDocuments<AutomationRun>(COLLECTIONS.automationRuns, 500)) {
      const e = entries.get(r.id) ?? blank(r.id, r.startedAt, `Automation: ${r.automationId}`, [], r.trigger === 'manual' ? 'Door jou gestart' : 'Door jou aangezet volgens schema');
      entries.set(r.id, { ...e, status: r.status === 'ok' ? 'done' : r.status === 'error' ? 'failed' : 'running', reason: r.error });
    }
    const uses = new Map<string, UsageRecord[]>();
    for (const u of usage.records()) if (u.jobId) uses.set(u.jobId, [...(uses.get(u.jobId) ?? []), u]);
    return [...entries.values()]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, limit)
      .map((e) => {
        const ids = [e.id, ...(e.parts ?? [])];
        const used = ids.flatMap((id) => uses.get(id) ?? []);
        const known = used.every((u) => u.costUsd !== undefined);
        return {
          ...e,
          agents: [...new Set([...e.agents, ...used.flatMap((u) => u.agentId ?? [])])],
          fallbacks: ids.flatMap((id) => usage.fallbacksOf(id)),
          models: [...new Set(used.map((u) => u.model))],
          inputTokens: used.reduce((n, u) => n + u.inputTokens, 0),
          outputTokens: used.reduce((n, u) => n + u.outputTokens, 0),
          actualUsd: known ? used.reduce((n, u) => n + (u.costUsd ?? 0), 0) : undefined,
        };
      });
  }

  /** For a spreadsheet. Text that looks like a key is masked, and no cell can start a formula. */
  csv(): string {
    const rate = this.deps.usage.rate;
    const money = (usd?: number) => (usd === undefined ? 'onbekend' : eur(usd, rate));
    const cell = (v: unknown) => {
      const t = maskSecrets(String(v ?? '')).text.replace(/\s+/g, ' ');
      return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
    };
    const head = ['Datum', 'Opdracht', 'Agents', 'Modellen', 'Connectors', 'Modus', 'Tokens in', 'Tokens uit', 'Afbeeldingen', 'Audio (sec)', 'Video (sec)', 'Geschat minimaal', 'Geschat maximaal', 'Werkelijk', 'Status', 'Reden van stoppen', 'Goedkeuring', 'Goedkopere routes'];
    const rows = this.list(KEEP).map((r) => [r.at, r.action, r.agents.join(', '), r.models.join(', '), r.connectors.join(', '), r.mode ? PRODUCTION_MODE_LABELS[r.mode].name : '', r.inputTokens, r.outputTokens, r.images, r.audioSec, r.videoSec, money(r.lowUsd), money(r.highUsd), money(r.actualUsd), COST_LOG_STATUS[r.status], r.reason, r.approval, r.fallbacks.join(' ')]);
    // The mark at the start makes Excel read the euro sign and accents correctly.
    return `\ufeff${[head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
  }
}
