/**
 * Graphify is used for code only: repository structure, symbols, callers,
 * dependencies, tests and impact. Personal information never goes there.
 */
export const GRAPHIFY_LOOKUPS = ['files', 'find', 'symbol', 'callers', 'file', 'tests'] as const;
export type GraphifyLookup = (typeof GRAPHIFY_LOOKUPS)[number];

export const GRAPHIFY_LOOKUP_LABELS: Record<GraphifyLookup, string> = {
  files: 'Relevante bestanden bij een vraag',
  find: 'Waar staat een symbool',
  symbol: 'Symbool met callers en callees',
  callers: 'Wie roept dit aan',
  file: 'Dependencies van een bestand',
  tests: 'Tests bij een bestand of symbool',
};

/** Where the index stands: the facts every Graphify answer is tied to. */
export interface GraphifyIndexInfo {
  repository: string;
  commitSha?: string;
  indexedAt?: string;
  nodes?: number;
  edges?: number;
  communities?: number;
}

export interface GraphifySymbolRef {
  id?: string;
  label: string;
  path: string;
  loc?: string;
  /** e.g. calls, imports_from, contains */
  relation?: string;
  signature?: string;
  kind?: string;
}

export interface GraphifyRankedFile {
  path: string;
  score?: number;
  nodes?: number;
  symbols: string[];
}

export interface GraphifyFileNeighbor {
  path: string;
  /** out: this file uses it; in: it uses this file */
  direction: 'out' | 'in' | 'both';
  relations: string[];
}

export type GraphifyLookupData =
  | { kind: 'files'; files: GraphifyRankedFile[] }
  | { kind: 'find'; total: number; matches: GraphifySymbolRef[] }
  | { kind: 'symbol'; symbol?: GraphifySymbolRef; exact: boolean; body?: string; callers: GraphifySymbolRef[]; callees: GraphifySymbolRef[] }
  | { kind: 'callers'; symbol: string; total: number; callers: GraphifySymbolRef[] }
  | { kind: 'file'; path: string; symbols: GraphifySymbolRef[]; neighbors: GraphifyFileNeighbor[] }
  | { kind: 'tests'; target: string; tests: GraphifySymbolRef[]; weak: GraphifySymbolRef[] };

export interface GraphifyLookupResult {
  lookup: GraphifyLookup;
  query: string;
  data: GraphifyLookupData;
  commitSha?: string;
  indexedAt?: string;
  /** Graphify's own note on coverage, e.g. "n=0 means no edge was indexed". */
  note?: string;
  origin: 'graphify' | 'demo';
}

/** What the dashboard shows about the index and how current it is. */
export interface GraphifyOverview {
  configured: boolean;
  demo: boolean;
  state: 'connected' | 'not_configured' | 'error' | 'demo';
  detail: string;
  index?: GraphifyIndexInfo;
  /** When this app last asked Graphify for the index state. */
  lastSyncAt?: string;
  /** Newest commit on the default branch on GitHub, when GitHub is connected. */
  remoteHead?: string;
  /** HEAD of the local checkout, when the app runs inside one. */
  localHead?: string;
  stale: boolean;
  staleReasons: string[];
}
