import type { GraphifyIndexInfo, GraphifyLookup, GraphifyLookupData, GraphifyLookupResult, GraphifySymbolRef, ImpactReport, ProviderCheck } from '@sbos/types';
import type { GraphifyAnswer, GraphifyClient, GraphifyStatus } from './GraphifyClient';

const REPO = 'demo/voorbeeld-repo (DEMO DATA)';
const COMMIT = '0000000demo000000000000000000000000000000';
const INDEXED_AT = '2026-01-01T00:00:00.000Z';

/** A small, made-up code graph. Every answer is labelled demo; this client exists only in Demo Mode. */
const SYMBOLS: GraphifySymbolRef[] = [
  { id: 'app_main', label: 'main()', path: 'src/main.ts', loc: 'L1', kind: 'code' },
  { id: 'router_route', label: 'route()', path: 'src/router.ts', loc: 'L12', kind: 'code' },
  { id: 'notes_save', label: 'saveNote()', path: 'src/notes.ts', loc: 'L8', kind: 'code' },
  { id: 'notes_test', label: 'notes.test.ts', path: 'test/notes.test.ts', loc: 'L1', kind: 'code' },
];
const CALLS: [string, string][] = [
  ['app_main', 'router_route'],
  ['router_route', 'notes_save'],
  ['notes_test', 'notes_save'],
];
const byId = (id: string) => SYMBOLS.find((s) => s.id === id)!;
const match = (q: string) => SYMBOLS.find((s) => s.id === q.trim() || s.label.replace('()', '').toLowerCase() === q.replace('()', '').trim().toLowerCase() || s.path === q.trim());

export class MockGraphifyClient implements GraphifyClient {
  readonly demo = true;

  async check(): Promise<ProviderCheck> {
    return { state: 'demo', id: 'mock', detail: 'Demo-antwoorden, geen echte code-index (alleen Demo Mode).', meta: { repository: REPO, commitSha: COMMIT, indexedAt: INDEXED_AT, nodes: SYMBOLS.length } };
  }

  async status(): Promise<GraphifyStatus> {
    return { configured: false, demo: true };
  }

  async overview(): Promise<GraphifyIndexInfo> {
    return { repository: REPO, commitSha: COMMIT, indexedAt: INDEXED_AT, nodes: SYMBOLS.length, edges: CALLS.length, communities: 1 };
  }

  async lookup(kind: GraphifyLookup, query: string): Promise<GraphifyLookupResult> {
    const hit = match(query);
    const callersOf = (id: string) => CALLS.filter(([, to]) => to === id).map(([from]) => ({ ...byId(from), relation: 'calls' }));
    const calleesOf = (id: string) => CALLS.filter(([from]) => from === id).map(([, to]) => ({ ...byId(to), relation: 'calls' }));
    let data: GraphifyLookupData;
    switch (kind) {
      case 'files':
        data = { kind, files: [...new Set(SYMBOLS.map((s) => s.path))].map((path) => ({ path, symbols: SYMBOLS.filter((s) => s.path === path).map((s) => s.label) })) };
        break;
      case 'find': {
        const matches = SYMBOLS.filter((s) => s.label.toLowerCase().includes(query.toLowerCase()));
        data = { kind, total: matches.length, matches };
        break;
      }
      case 'symbol':
        data = { kind, symbol: hit, exact: !!hit, body: hit ? `// DEMO DATA: voorbeeldcode van ${hit.label}` : undefined, callers: hit ? callersOf(hit.id!) : [], callees: hit ? calleesOf(hit.id!) : [] };
        break;
      case 'callers':
        data = { kind, symbol: hit?.label ?? query, total: hit ? callersOf(hit.id!).length : 0, callers: hit ? callersOf(hit.id!) : [] };
        break;
      case 'file': {
        const own = SYMBOLS.filter((s) => s.path === query.trim());
        const ids = new Set(own.map((s) => s.id));
        const paths = new Map<string, 'in' | 'out'>();
        for (const [from, to] of CALLS) {
          if (ids.has(from) && !ids.has(to)) paths.set(byId(to).path, 'out');
          if (ids.has(to) && !ids.has(from)) paths.set(byId(from).path, 'in');
        }
        data = { kind, path: query, symbols: own, neighbors: [...paths].map(([path, direction]) => ({ path, direction, relations: ['calls'] })) };
        break;
      }
      case 'tests':
        data = { kind, target: query, tests: hit ? callersOf(hit.id!).filter((s) => s.path.startsWith('test/')) : [], weak: [] };
        break;
    }
    return { lookup: kind, query, data, commitSha: COMMIT, indexedAt: INDEXED_AT, note: 'DEMO DATA: een verzonnen voorbeeldgraaf, niet je eigen code.', origin: 'demo' };
  }

  async query(question: string): Promise<GraphifyAnswer> {
    return {
      text: `[DEMO DATA] Dit is een voorbeeldantwoord, geen echte code-index. In Live Mode beantwoordt Graphify: "${question}"`,
      commitSha: COMMIT,
      origin: 'demo',
    };
  }

  async impact(target: string): Promise<ImpactReport> {
    const hit = match(target);
    const affected = hit
      ? [{ path: hit.path, symbol: hit.label, reason: 'het doel zelf' }, ...CALLS.filter(([, to]) => to === hit.id).map(([from]) => ({ path: byId(from).path, symbol: byId(from).label, reason: 'calls, gebruikt het doel' }))]
      : [{ path: target, reason: '[DEMO DATA] niet gevonden in de voorbeeldgraaf' }];
    return { affected, tests: affected.filter((a) => a.path.startsWith('test/')).map((a) => a.path), untested: [], commitSha: COMMIT, origin: 'demo' };
  }
}
