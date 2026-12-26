import type { GraphifyIndexInfo, GraphifyLookup, GraphifyLookupResult, ImpactReport, ProviderCheck } from '@sbos/types';

export interface GraphifyAnswer {
  text: string;
  commitSha?: string;
  origin: 'graphify' | 'demo';
}

export interface GraphifyStatus {
  configured: boolean;
  repository?: string;
  demo: boolean;
}

/**
 * Code intelligence only. Graphify answers questions about the repository;
 * personal information never goes here — it lives in the Second Brain store.
 */
export interface GraphifyClient {
  readonly demo: boolean;
  /** Real connection check: repository, indexed commit and node count when available. */
  check(): Promise<ProviderCheck>;
  status(): Promise<GraphifyStatus>;
  /** Index state: repository, indexed commit, time and size. Throws when unreachable. */
  overview(): Promise<GraphifyIndexInfo>;
  /** One structured question about the code (files, symbols, callers, dependencies, tests). */
  lookup(kind: GraphifyLookup, query: string): Promise<GraphifyLookupResult>;
  query(question: string): Promise<GraphifyAnswer>;
  impact(target: string): Promise<ImpactReport>;
}
