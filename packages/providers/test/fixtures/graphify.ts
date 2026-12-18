/** Trimmed copies of real Graphify answers (repository and tenant ids replaced). */
const base = { repositoryId: 'repo-1', commitSha: '5697b9c7971c9ccbe5a5ecf5892757a64eb35ff7' };
const freshness = { indexed_at: '2026-12-17T08:15:16.571870Z', age: '4h ago', commit: '5697b9c' };

export const GRAPH_STATS = { ...base, tool: 'graph_stats', result: { format_version: 5, n_nodes: 43, n_edges: 47, n_communities: 10, freshness } };

export const RANK_FILES = {
  ...base,
  result: { ranked_files: [{ src: 'main.jsx', score: 1.78, n_nodes: 6, top_nodes: ['App()', 'model', 'main.jsx'] }, { src: 'package.json', score: 1.6, n_nodes: 7, top_nodes: ['type'] }], freshness },
};

export const FIND = { ...base, result: { term: 'a', n: 27, returned: 1, matches: [{ id: 'main_app', label: 'App()', src: 'main.jsx', loc: 'L9', file_type: 'code', sig: 'function App(){' }], freshness } };

export const NODE = {
  ...base,
  result: {
    symbol: 'createDashboardModel()',
    id: 'dashboardmodel_createdashboardmodel',
    src: 'dashboardModel.js',
    loc: 'L1',
    resolved: 'exact',
    body: 'export function createDashboardModel(){…}',
    callees: [],
    callers: [
      { label: 'main.jsx', id: 'main', src: 'main.jsx', loc: 'L1', rel: 'calls', call_site: 'L7' },
      { label: 'repositoryHealth.test.js', id: 'repositoryhealth_test', src: 'repositoryHealth.test.js', loc: 'L1', rel: 'calls', call_site: 'L2' },
    ],
    freshness,
  },
};

export const CALLERS = { ...base, result: { symbol: 'createDashboardModel()', callers: NODE.result.callers, n: 2, n_total: 2, truncated: false, freshness } };

export const FILE_NEIGHBORS = {
  ...base,
  result: {
    file: 'main.jsx',
    symbols: [{ id: 'main_app', label: 'App()', src: 'main.jsx', loc: 'L9' }],
    neighbor_files: [
      { src: 'dashboardModel.js', weight: 2, edges: [{ from: 'main.jsx', to: 'dashboardModel.js', rel: 'imports_from', dir: 'out' }, { from: 'main.jsx', to: 'createDashboardModel()', rel: 'calls', dir: 'out' }] },
    ],
    freshness,
  },
};

export const TESTS_FOR = {
  ...base,
  result: { target: 'dashboardModel.js', tests: [], n: 0, weak: [{ id: 'repositoryhealth_test', label: 'repositoryHealth.test.js', src: 'repositoryHealth.test.js', loc: 'L1', rel: 'imports_from', match: 'weak' }], freshness },
};

export const IMPACT = {
  ...base,
  tool: 'impact_and_risk',
  result: {
    target: 'createDashboardModel',
    impact: { files: [{ src: 'dashboardModel.js', nodes: [{ label: 'createDashboardModel()', src: 'dashboardModel.js', loc: 'L1', call_site: '', rel: 'seed', dir: 'self' }] }], n: 1 },
    tests: [{ id: 'repositoryhealth_test', label: 'repositoryHealth.test.js', src: 'repositoryHealth.test.js', rel: 'calls', dir: 'in' }],
    untested_hotspots: [{ src: 'dashboardModel.js', score: 1, has_tests: false }],
    freshness,
  },
};

export const AMBIGUOUS = { ...base, result: { error: 'ambiguous', candidates: [{ id: 'a_run', label: 'run()', src: 'a.ts' }, { id: 'b_run', label: 'run()', src: 'b.ts' }] } };
