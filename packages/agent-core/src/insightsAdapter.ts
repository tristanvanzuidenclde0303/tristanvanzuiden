import type { BrainEntity } from '@sbos/types';
import type { InsightsPort } from './ports';
import { dailyBriefing, linkedTo, nextBestAction, rankTasks, relatedIdeas, relevantFiles } from './services/insights';

/** Builds the insights port from "all records" and "how many approvals wait". */
export function createInsights(all: () => BrainEntity[] | Promise<BrainEntity[]>, pendingApprovals: () => Promise<number>, now: () => Date): InsightsPort {
  return {
    async get(id) {
      return (await all()).find((e) => e.id === id);
    },
    async today() {
      const entities = await all();
      return { briefing: dailyBriefing(entities, now(), await pendingApprovals()), next: nextBestAction(entities, now()) };
    },
    async relatedIdeas(about) {
      return relatedIdeas(about, await all());
    },
    async priorities() {
      return rankTasks(await all(), now());
    },
    async linked(about) {
      return linkedTo(about, await all());
    },
    async relevantFiles(query, about) {
      return relevantFiles(query, await all(), about);
    },
  };
}
