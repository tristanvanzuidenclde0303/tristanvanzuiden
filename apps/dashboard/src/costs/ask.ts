import type { CostPlan, ProductionMode } from '@sbos/types';

/** Your answer to the costs of one action. */
export interface CostAnswer {
  /** The amount (US dollars) you agreed to. Empty when only the mode changes: then the new costs are shown first. */
  ok?: number;
  mode?: ProductionMode;
  /** This one task may go above the limit per task. */
  once?: boolean;
}
type Asker = (cost: CostPlan, why: string) => Promise<CostAnswer | undefined>;

let asker: Asker | undefined;
/** The screen that shows costs signs up here; without it nothing paid can start. */
export const setCostAsker = (fn: Asker | undefined): void => void (asker = fn);
export const askCosts = (cost: CostPlan, why: string): Promise<CostAnswer | undefined> => (asker ? asker(cost, why) : Promise.resolve(undefined));

export const FREE_EVENT = 'sbos:free-action';
/** Tells the screen that something free starts, so it can show €0,00. */
export const tellFree = (): void => void window.dispatchEvent(new Event(FREE_EVENT));

export const answerHeaders = (a: CostAnswer): Record<string, string> => ({
  ...(a.ok !== undefined ? { 'x-cost-ok': String(a.ok) } : {}),
  ...(a.mode ? { 'x-cost-mode': a.mode } : {}),
  ...(a.once ? { 'x-cost-once': '1' } : {}),
});
