import type { GraphifyIndexInfo, GraphifyOverview } from '@sbos/types';
import { ProviderNotConfiguredError, type GitHubClient, type GraphifyClient } from '@sbos/providers';
import type { BrainStore } from '../store/BrainStore';

const COLLECTION = 'graphify_sync';
const STALE_AFTER_DAYS = 7;

interface SyncRecord {
  id: 'state';
  index?: GraphifyIndexInfo;
  lastSyncAt: string;
  remoteHead?: string;
  localHead?: string;
  state: GraphifyOverview['state'];
  detail: string;
}

export interface GraphifyServiceDeps {
  store: BrainStore;
  graphify: GraphifyClient;
  github: GitHubClient;
  localHead?: () => Promise<string | undefined>;
  now: () => Date;
}

const sameCommit = (a: string, b: string) => a.startsWith(b) || b.startsWith(a);
const short = (sha: string) => sha.slice(0, 7);

/**
 * Keeps track of what Graphify has indexed and whether that is still current.
 * Only real answers from Graphify are stored; when it fails, the last real
 * index stays visible with its sync time, never a made-up one.
 */
export class GraphifyService {
  constructor(private readonly deps: GraphifyServiceDeps) {}

  /** Last known state, without contacting Graphify (syncs once when nothing is known yet). */
  async overview(): Promise<GraphifyOverview> {
    const saved = this.deps.store.getDocument<SyncRecord>(COLLECTION, 'state');
    return this.present(saved ?? (await this.refresh()));
  }

  /** Asks Graphify, GitHub and the local checkout again. */
  async refresh(): Promise<SyncRecord> {
    const { graphify, github, store, now } = this.deps;
    const previous = store.getDocument<SyncRecord>(COLLECTION, 'state');
    const [index, remoteHead, localHead] = await Promise.all([
      graphify.overview().then(
        (info) => ({ ok: true as const, info }),
        (err: unknown) => ({ ok: false as const, err }),
      ),
      github.demo ? Promise.resolve(undefined) : github.listCommits(1).then((c) => c[0]?.sha, () => undefined),
      (this.deps.localHead?.() ?? Promise.resolve(undefined)).catch(() => undefined),
    ]);
    const record: SyncRecord = index.ok
      ? { id: 'state', index: index.info, lastSyncAt: now().toISOString(), remoteHead, localHead, state: graphify.demo ? 'demo' : 'connected', detail: graphify.demo ? 'Demo-index: verzonnen voorbeeldcode (DEMO DATA).' : 'Verbonden met Graphify.' }
      : {
          id: 'state',
          // keep the last real index so you can still see what was indexed, with when we last reached it
          index: previous?.index,
          lastSyncAt: previous?.lastSyncAt ?? now().toISOString(),
          remoteHead,
          localHead,
          state: index.err instanceof ProviderNotConfiguredError ? 'not_configured' : 'error',
          detail: index.err instanceof Error ? index.err.message : 'Graphify gaf geen antwoord.',
        };
    store.putDocument(COLLECTION, record);
    return record;
  }

  wipe(): void {
    this.deps.store.clearCollection(COLLECTION);
  }

  private present(r: SyncRecord): GraphifyOverview {
    const reasons: string[] = [];
    const commit = r.index?.commitSha;
    if (r.state === 'connected' && commit) {
      if (r.remoteHead && !sameCommit(r.remoteHead, commit)) reasons.push(`GitHub staat op ${short(r.remoteHead)}, de index op ${short(commit)}. Graphify indexeert opnieuw na een push; antwoorden kunnen achterlopen.`);
      if (r.localHead && !sameCommit(r.localHead, commit)) reasons.push(`Je lokale checkout staat op ${short(r.localHead)}, de index op ${short(commit)}. Lokale wijzigingen staan niet in de graaf.`);
    }
    if (r.state === 'connected' && r.index?.indexedAt) {
      const days = (this.deps.now().getTime() - Date.parse(r.index.indexedAt)) / 86_400_000;
      if (days > STALE_AFTER_DAYS) reasons.push(`De index is ${Math.floor(days)} dagen oud.`);
    }
    if (r.state === 'error' && r.index) reasons.push('Graphify is nu niet bereikbaar; je ziet de laatst bekende index.');
    if (r.index && r.index.nodes === 0) reasons.push('De index bevat nog geen code (0 knooppunten). Laat Graphify de repository eerst indexeren.');
    return {
      configured: r.state !== 'not_configured',
      demo: r.state === 'demo',
      state: r.state,
      detail: r.detail,
      index: r.index,
      lastSyncAt: r.lastSyncAt,
      remoteHead: r.remoteHead,
      localHead: r.localHead,
      stale: reasons.length > 0,
      staleReasons: reasons,
    };
  }
}
