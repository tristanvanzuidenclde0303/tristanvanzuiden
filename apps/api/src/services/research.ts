import type { ResearchPurpose, ResearchReport, ToolResult } from '@sbos/types';
import type { ToolRegistry } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { withUsage } from './usage';

export const RESEARCH = 'research_reports';

export class ResearchError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/**
 * Web research reports. Asking only creates an approval request: nothing is searched until you approve it
 * in the Approval Center or on the Research page. Reports can be deleted at any time.
 */
export class ResearchService {
  constructor(private readonly deps: { store: BrainStore; registry: ToolRegistry }) {}

  save(report: ResearchReport): ResearchReport {
    return this.deps.store.putDocument(RESEARCH, report);
  }

  list(): ResearchReport[] {
    return this.deps.store.listDocuments<ResearchReport>(RESEARCH, 500).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id: string): ResearchReport {
    const r = this.deps.store.getDocument<ResearchReport>(RESEARCH, id);
    if (!r) throw new ResearchError('Dit onderzoek bestaat niet (meer).', 404);
    return r;
  }

  delete(id: string): { deleted: boolean } {
    return { deleted: this.deps.store.deleteDocument(RESEARCH, id) };
  }

  /** Queues a web search for your approval. Returns the approval id; nothing leaves the computer yet. */
  async request(input: { question: string; purpose?: ResearchPurpose; maxSearches?: number }): Promise<ToolResult> {
    const purpose = input.purpose ?? 'general';
    return withUsage({ agentId: purpose === 'youtube_topics' ? 'youtube' : 'research', purpose: `Research: ${input.question.slice(0, 80)}` }, () =>
      this.deps.registry.execute('web.search', { question: input.question, purpose, maxSearches: input.maxSearches }, {
        requestedBy: 'user',
        rationale: purpose === 'youtube_topics' ? 'Je vroeg om actuele onderwerpen en trends voor je kanaal.' : 'Je stelde deze vraag op de Research-pagina.',
      }),
    );
  }
}
