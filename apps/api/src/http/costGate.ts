import { newId } from '@sbos/agent-core';
import { FREE_TASKS, PAID_ACTIONS, PRODUCTION_MODES, eur, pathMatches, type CostPlan, type Job } from '@sbos/types';
import type { App } from '../app';
import { withUsage } from '../services/usage';
import { HttpError, type Around } from './router';

/** Asks again when the costs went up by more than this since you said yes. */
const SLACK = 1.05;

/**
 * The one door every paid action goes through. The first request gets the costs back (428) and nothing happens; the
 * dashboard shows them, and only the request with your yes for that amount is carried out. Free work goes straight on.
 */
export function costGate(app: App): Around {
  return async ({ req, res, params, body, method, path }, next) => {
    const free = FREE_TASKS.find((t) => t.method === method && pathMatches(t.path, path));
    if (free && !app.demoMode) {
      try {
        const out = await next();
        app.costLog.free(free.label, free.connector);
        return out;
      } catch (err) {
        app.costLog.free(free.label, free.connector, (err as Error).message);
        throw err;
      }
    }
    const action = PAID_ACTIONS.find((a) => a.method === method && pathMatches(a.path, path));
    // Demo Mode has no paid services at all.
    if (!action || app.demoMode) return next();

    const header = (name: string) => String(req.headers[name] ?? '').trim();
    const chosen = PRODUCTION_MODES.find((m) => m === header('x-cost-mode'));
    // An unknown id or wrong input fails here with its own message, before anything can be spent.
    const plan = await app.costs.plan(action.key, params, body, chosen);
    const { taskId, ...shown } = plan;
    if (plan.high === 0 && !plan.unknown) {
      res.setHeader('x-cost-free', '1');
      return next();
    }
    const ask = (why: string): never => {
      throw new HttpError(428, why, { cost: shown satisfies CostPlan });
    };
    if (plan.unknown) return ask(plan.unknown);
    if (plan.blocked) return ask(plan.blocked);
    const ok = Number(header('x-cost-ok'));
    if (!(ok > 0) || plan.high > ok * SLACK) return ask(`Dit kost ongeveer ${eur(plan.low, plan.eurPerUsd)} tot ${eur(plan.high, plan.eurPerUsd)}. Geef eerst je akkoord.`);
    const once = header('x-cost-once') === '1';
    if (plan.overLimit && !once) return ask('Let op: de maximale schatting ligt boven de taaklimiet.');

    // The yes was for these costs, so the question inside the Short Factory is answered too.
    if (action.key.startsWith('short.') && body && typeof body === 'object') (body as { costOk?: boolean }).costOk = true;
    const order = action.key === 'approval' ? app.shortFactory.jobFor(params.id) : undefined;
    if (order && chosen) await app.shortFactory.setMode(order, chosen);
    if (action.key === 'job.start' && chosen) app.jobs.setMode(params.id, chosen);

    // Switching an automation on spends nothing yet; every run gets its own line later.
    if (action.key === 'automation.enable') return next();
    const id = taskId ?? newId(action.key === 'automation.run' ? 'run' : 'act');
    const approval = `Akkoord tot ${eur(ok, plan.eurPerUsd)}${plan.overLimit ? ' (eenmalig boven de taaklimiet)' : ''}`;
    const spent = app.usage.totalsForJob(id).costUsd ?? 0;
    const allow = (task: string) => plan.overLimit && app.usage.allow(task, spent + plan.high);
    const parts = action.key === 'job.start' ? app.jobs.get(id).childIds : [];
    [id, ...parts].forEach(allow);
    app.costLog.open(id, shown, approval, parts, action.key === 'approval');
    try {
      const out = await withUsage({ jobId: id, mode: plan.mode, purpose: plan.action }, next);
      const job = action.key === 'job.create' || action.key === 'job.fromRun' ? (out as Job) : undefined;
      if (job) {
        // The task turned out to be a new job: its line moves to that job before it starts working.
        app.costLog.move(id, job.id, job.childIds);
        [job.id, ...job.childIds].forEach(allow);
        app.jobs.setMode(job.id, plan.mode);
      } else if (action.key === 'command.start') {
        // A command works on in the background; its line closes when it is really done.
        void app.commands.wait(params.id).then((run) => app.costLog.close(id, run.status === 'failed' ? 'failed' : 'done', run.status === 'failed' ? run.result?.summary : undefined), () => undefined);
      } else if (!taskId) app.costLog.close(id, 'done');
      return out;
    } catch (err) {
      app.costLog.close(id, 'failed', (err as Error).message);
      throw err;
    }
  };
}
