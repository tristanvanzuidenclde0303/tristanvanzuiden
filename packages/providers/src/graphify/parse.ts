import type { GraphifyFileNeighbor, GraphifyIndexInfo, GraphifyLookupData, GraphifyRankedFile, GraphifySymbolRef } from '@sbos/types';

/** The envelope every Graphify tool answers with. */
export interface GraphifyEnvelope {
  commitSha?: string;
  result: Record<string, unknown>;
  indexedAt?: string;
  note?: string;
  /** Plain text when the tool did not answer in JSON. */
  text: string;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

export function parseEnvelope(text: string): GraphifyEnvelope {
  let json: Obj | undefined;
  try {
    json = obj(JSON.parse(text));
  } catch {
    json = undefined;
  }
  const result = json && 'result' in json ? obj(json.result) : (json ?? {});
  const freshness = obj(result.freshness);
  return {
    text,
    result,
    commitSha: str(json?.commitSha) ?? str(json?.commit_sha) ?? text.match(/\b[0-9a-f]{40}\b/)?.[0],
    indexedAt: str(freshness.indexed_at),
    note: str(result.coverage) ?? (typeof result.coverage === 'object' ? str(obj(result.coverage).note) : undefined),
  };
}

export function toIndexInfo(repository: string, env: GraphifyEnvelope): GraphifyIndexInfo {
  const r = { ...env.result, ...obj(env.result.stats) };
  return {
    repository,
    commitSha: env.commitSha ?? str(r.commit_sha) ?? str(r.commit),
    indexedAt: env.indexedAt,
    nodes: num(r.n_nodes) ?? num(r.nodes) ?? num(r.node_count),
    edges: num(r.n_edges) ?? num(r.edges) ?? num(r.edge_count),
    communities: num(r.n_communities),
  };
}

function ref(v: Obj): GraphifySymbolRef {
  return {
    id: str(v.id),
    label: str(v.label) ?? str(v.name) ?? str(v.symbol) ?? str(v.src) ?? '?',
    path: str(v.src) ?? str(v.path) ?? str(v.file) ?? '',
    loc: str(v.call_site) ? `${str(v.loc) ?? ''} → ${str(v.call_site)}`.replace(/^ → /, '') : str(v.loc),
    relation: str(v.rel),
    signature: str(v.sig),
    kind: str(v.file_type),
  };
}

export function toFiles(env: GraphifyEnvelope): GraphifyLookupData {
  const files: GraphifyRankedFile[] = arr(env.result.ranked_files).map((f) => ({
    path: str(f.src) ?? '?',
    score: num(f.score),
    nodes: num(f.n_nodes),
    symbols: (Array.isArray(f.top_nodes) ? f.top_nodes : []).map(String).filter((s) => s !== str(f.src)),
  }));
  return { kind: 'files', files };
}

export function toFind(env: GraphifyEnvelope): GraphifyLookupData {
  const matches = arr(env.result.matches).map(ref);
  return { kind: 'find', total: num(env.result.n) ?? matches.length, matches };
}

export function toSymbol(env: GraphifyEnvelope): GraphifyLookupData {
  const r = env.result;
  const found = str(r.symbol) ?? str(r.id);
  return {
    kind: 'symbol',
    symbol: found ? ref({ ...r, label: r.symbol }) : undefined,
    exact: r.resolved !== 'semantic',
    body: str(r.body),
    callers: arr(r.callers).map(ref),
    callees: arr(r.callees).map(ref),
  };
}

export function toCallers(env: GraphifyEnvelope, asked: string): GraphifyLookupData {
  const callers = arr(env.result.callers).map(ref);
  return { kind: 'callers', symbol: str(env.result.symbol) ?? asked, total: num(env.result.n_total) ?? callers.length, callers };
}

export function toFile(env: GraphifyEnvelope, asked: string): GraphifyLookupData {
  const neighbors: GraphifyFileNeighbor[] = arr(env.result.neighbor_files).map((n) => {
    const edges = arr(n.edges);
    const dirs = new Set(edges.map((e) => str(e.dir)));
    return {
      path: str(n.src) ?? '?',
      direction: dirs.has('in') && dirs.has('out') ? 'both' : dirs.has('in') ? 'in' : 'out',
      relations: [...new Set(edges.map((e) => str(e.rel)).filter((x): x is string => !!x))],
    };
  });
  return { kind: 'file', path: str(env.result.file) ?? asked, symbols: arr(env.result.symbols).map(ref), neighbors };
}

export function toTests(env: GraphifyEnvelope, asked: string): GraphifyLookupData {
  return { kind: 'tests', target: str(env.result.target) ?? asked, tests: arr(env.result.tests).map(ref), weak: arr(env.result.weak).map(ref) };
}

/** Graphify refuses an ambiguous name and lists candidates; surface that as a readable error. */
export function ambiguity(env: GraphifyEnvelope): string | undefined {
  const c = arr(env.result.candidates);
  if (!c.length) return undefined;
  return `Deze naam komt meerdere keren voor. Kies een van: ${c
    .slice(0, 8)
    .map((x) => `${str(x.id) ?? str(x.label)} (${str(x.src) ?? '?'})`)
    .join(', ')}`;
}

/** graphify_impact with include_risk: affected nodes per file, linked tests and untested hotspots. */
export function toImpact(env: GraphifyEnvelope, target: string): { affected: { path: string; symbol?: string; reason: string }[]; tests: string[]; untested: string[] } {
  const r = env.result;
  const impact = obj(r.impact);
  const affected: { path: string; symbol?: string; reason: string }[] = arr(impact.files).flatMap((f) =>
    arr(f.nodes).map((n) => ({
      path: str(n.src) ?? str(f.src) ?? '?',
      symbol: str(n.label),
      reason: [str(n.rel) === 'seed' ? 'het doel zelf' : str(n.rel), str(n.dir) === 'in' ? 'gebruikt het doel' : str(n.dir) === 'out' ? 'wordt door het doel gebruikt' : undefined, str(n.call_site) ? `regel ${str(n.call_site)}` : undefined]
        .filter(Boolean)
        .join(', '),
    })),
  );
  // Older or other shapes: a flat "affected" list.
  for (const a of arr(r.affected)) affected.push({ path: str(a.src) ?? str(a.path) ?? '?', symbol: str(a.name) ?? str(a.label), reason: str(a.reason) ?? str(a.relation) ?? 'afhankelijk' });
  const tests = [...new Set(arr(r.tests).map((t) => str(t.src) ?? str(t.label) ?? '').filter(Boolean))];
  const untested = arr(r.untested_hotspots).map((h) => str(h.src) ?? '').filter(Boolean);
  if (!affected.length && !env.result.impact) affected.push({ path: target, reason: env.text.slice(0, 500) });
  return { affected, tests, untested };
}
