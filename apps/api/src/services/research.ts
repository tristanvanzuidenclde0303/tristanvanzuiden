import { newId } from '@sbos/agent-core';
import type { ResearchPurpose, ResearchReport, SavedSource, ToolResult } from '@sbos/types';
import type { ToolRegistry } from '@sbos/agent-core';
import type { BrainStore } from '../store/BrainStore';
import { withUsage } from './usage';

export const RESEARCH = 'research_reports';
export const RESEARCH_SOURCES = 'research_sources';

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
  constructor(private readonly deps: { store: BrainStore; registry: ToolRegistry; now?: () => Date }) {}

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

  // ---- saved sources ----
  /** Your saved pages; a summary made for one is linked by its address. */
  listSources(): SavedSource[] {
    const summaries = this.list().filter((r) => r.purpose === 'source_summary');
    return this.deps.store
      .listDocuments<SavedSource>(RESEARCH_SOURCES, 1000)
      .map((s) => ({ ...s, summaryReportId: summaries.find((r) => r.question.includes(s.url))?.id }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addSource(input: Omit<SavedSource, 'id' | 'createdAt' | 'summaryReportId'>): SavedSource {
    if (this.deps.store.listDocuments<SavedSource>(RESEARCH_SOURCES, 1000).some((s) => s.url === input.url)) throw new ResearchError('Deze bron staat al in je lijst.', 409);
    const at = (this.deps.now?.() ?? new Date()).toISOString();
    return this.deps.store.putDocument<SavedSource>(RESEARCH_SOURCES, { ...input, id: newId('src'), createdAt: at });
  }

  deleteSource(id: string): { deleted: boolean } {
    return { deleted: this.deps.store.deleteDocument(RESEARCH_SOURCES, id) };
  }

  /** A summary of one saved page: an ordinary research that waits for your approval (the address leaves this computer). */
  async summarizeSource(id: string): Promise<ToolResult> {
    const source = this.deps.store.getDocument<SavedSource>(RESEARCH_SOURCES, id);
    if (!source) throw new ResearchError('Deze bron bestaat niet (meer).', 404);
    return this.request({ question: `Vat deze bron samen: ${source.url}\nTitel: ${source.title}`, purpose: 'source_summary', maxSearches: 2 });
  }

  /** Queues a web search for your approval. Returns the approval id; nothing leaves the computer yet. */
  async request(input: { question: string; purpose?: ResearchPurpose; maxSearches?: number; rationale?: string }): Promise<ToolResult> {
    const purpose = input.purpose ?? 'general';
    return withUsage({ agentId: purpose.startsWith('youtube_') ? 'youtube' : purpose === 'marketing' ? 'marketing' : 'research', purpose: `Research: ${input.question.slice(0, 80)}` }, () =>
      this.deps.registry.execute('web.search', { question: input.question, purpose, maxSearches: input.maxSearches }, {
        requestedBy: 'user',
        rationale: input.rationale ?? (purpose.startsWith('youtube_') ? 'Je vroeg om actuele onderwerpen en trends voor je kanaal.' : 'Je stelde deze vraag op de Research-pagina.'),
      }),
    );
  }
}
