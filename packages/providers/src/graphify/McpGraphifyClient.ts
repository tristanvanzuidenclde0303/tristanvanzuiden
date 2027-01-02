import type { GraphifyIndexInfo, GraphifyLookup, GraphifyLookupData, GraphifyLookupResult, ImpactReport, ProviderCheck } from '@sbos/types';
import type { GraphifyAnswer, GraphifyClient, GraphifyStatus } from './GraphifyClient';
import { ambiguity, parseEnvelope, toCallers, toFile, toFind, toFiles, toIndexInfo, toImpact, toSymbol, toTests, type GraphifyEnvelope } from './parse';

/** Which Graphify tool answers which lookup, and how its answer is read. */
const LOOKUPS: Record<GraphifyLookup, { tool: string; args: (q: string) => Record<string, unknown>; read: (env: GraphifyEnvelope, q: string) => GraphifyLookupData }> = {
  files: { tool: 'graphify_rank_files', args: (q) => ({ question: q, limit: 20 }), read: toFiles },
  find: { tool: 'graphify_find', args: (q) => ({ term: q, limit: 50 }), read: toFind },
  symbol: { tool: 'graphify_node', args: (q) => ({ symbol: q, limit: 25 }), read: toSymbol },
  callers: { tool: 'graphify_callers', args: (q) => ({ symbol: q, limit: 50 }), read: toCallers },
  file: { tool: 'graphify_file_neighbors', args: (q) => ({ file: q, limit: 100 }), read: toFile },
  tests: { tool: 'graphify_tests_for', args: (q) => ({ target: q, limit: 50 }), read: toTests },
};

/** Where the bearer token comes from: Graphify's OAuth sign-in (refreshable). */
export interface GraphifyTokenSource {
  accessToken(): Promise<string | undefined>;
  refresh(): Promise<string | undefined>;
}

export interface McpGraphifyOptions {
  url: string;
  /** A workspace API token (headless use). Leave out to use the OAuth sign-in. */
  token?: string;
  oauth?: GraphifyTokenSource;
  repository: string;
  fetchImpl?: typeof fetch;
  /** Per request; default 15 s. */
  timeoutMs?: number;
}

/** A failure talking to Graphify, with a message that says what to check. Never contains the token. */
export class GraphifyUnavailableError extends Error {
  constructor(
    message: string,
    readonly reason: 'unreachable' | 'timeout' | 'auth' | 'not_found' | 'server' | 'garbled' | 'not_connected',
  ) {
    super(message);
  }
}

interface JsonRpcResponse {
  result?: { content?: { type: string; text?: string }[]; isError?: boolean };
  error?: { message: string };
}

/**
 * Talks to a Graphify MCP endpoint over Streamable HTTP (JSON-RPC 2.0) and
 * calls its documented tools: graph_stats, query_graph, graphify_impact.
 */
export class McpGraphifyClient implements GraphifyClient {
  readonly demo = false;
  private sessionId: string | undefined;
  private requestId = 0;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: McpGraphifyOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async check(): Promise<ProviderCheck> {
    try {
      const info = await this.overview();
      return {
        state: 'connected',
        id: 'mcp',
        detail: info.commitSha ? `Index op commit ${info.commitSha.slice(0, 7)}` : 'Verbonden',
        meta: {
          repository: this.options.repository,
          ...(info.commitSha ? { commitSha: info.commitSha } : {}),
          ...(info.indexedAt ? { indexedAt: info.indexedAt } : {}),
          ...(info.nodes !== undefined ? { nodes: info.nodes } : {}),
          ...(info.edges !== undefined ? { edges: info.edges } : {}),
        },
      };
    } catch (err) {
      this.sessionId = undefined;
      if (err instanceof GraphifyUnavailableError && err.reason === 'not_connected')
        return { state: 'not_configured', id: 'mcp', detail: err.message, meta: { repository: this.options.repository } };
      return { state: 'error', id: 'mcp', detail: err instanceof Error ? err.message : 'Graphify niet bereikbaar.', meta: { repository: this.options.repository } };
    }
  }

  async status(): Promise<GraphifyStatus> {
    await this.callTool('graph_stats', { repository_id: this.options.repository });
    return { configured: true, repository: this.options.repository, demo: false };
  }

  async overview(): Promise<GraphifyIndexInfo> {
    const payload = await this.callTool('graph_stats', { repository_id: this.options.repository });
    return toIndexInfo(this.options.repository, parseEnvelope(payload.text));
  }

  async lookup(kind: GraphifyLookup, query: string): Promise<GraphifyLookupResult> {
    const spec = LOOKUPS[kind];
    const payload = await this.callTool(spec.tool, { repository_id: this.options.repository, ...spec.args(query) });
    const env = parseEnvelope(payload.text);
    const unclear = ambiguity(env);
    if (unclear) throw new Error(unclear);
    return { lookup: kind, query, data: spec.read(env, query), commitSha: env.commitSha, indexedAt: env.indexedAt, note: env.note, origin: 'graphify' };
  }

  async query(question: string): Promise<GraphifyAnswer> {
    const payload = await this.callTool('query_graph', {
      repository_id: this.options.repository,
      question,
      budget: 4000,
    });
    return { text: payload.text, commitSha: payload.commitSha, origin: 'graphify' };
  }

  async impact(target: string): Promise<ImpactReport> {
    const payload = await this.callTool('graphify_impact', {
      repository_id: this.options.repository,
      target,
      include_risk: true,
    });
    const env = parseEnvelope(payload.text);
    const unclear = ambiguity(env);
    if (unclear) throw new Error(unclear);
    const { affected, tests, untested } = toImpact(env, target);
    return { affected, tests, untested, commitSha: env.commitSha, indexedAt: env.indexedAt, origin: 'graphify' };
  }

  private async callTool(name: string, args: Record<string, unknown>): Promise<{ text: string; commitSha?: string }> {
    if (!this.sessionId) await this.initialize();
    const response = await this.rpc('tools/call', { name, arguments: args });
    if (response.error) throw new Error(`Graphify: ${response.error.message}`);
    if (response.result?.isError) {
      const why = (response.result.content ?? []).map((c) => c.text ?? '').join(' ').trim().slice(0, 300);
      throw new Error(why ? `Graphify: ${why}` : 'Graphify gaf een fout terug.');
    }
    const text = (response.result?.content ?? []).map((c) => c.text ?? '').join('\n');
    const commitSha = (safeJson(text) as { commitSha?: string } | undefined)?.commitSha;
    return { text, commitSha };
  }

  private async initialize(): Promise<void> {
    await this.rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'second-brain-os', version: '0.1.0' },
    });
    await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' });
  }

  private async rpc(method: string, params: unknown, retried = false): Promise<JsonRpcResponse> {
    try {
      const body = await this.post({ jsonrpc: '2.0', id: ++this.requestId, method, params });
      try {
        return parseRpcBody(body);
      } catch {
        throw new GraphifyUnavailableError('Graphify gaf een onleesbaar antwoord. Klopt GRAPHIFY_MCP_URL (het MCP-adres, niet de website)?', 'garbled');
      }
    } catch (err) {
      // An expired MCP session answers 404: start a new session once and try again.
      if (!retried && method !== 'initialize' && err instanceof GraphifyUnavailableError && err.reason === 'not_found' && this.sessionId) {
        this.sessionId = undefined;
        await this.initialize();
        return this.rpc(method, params, true);
      }
      throw err;
    }
  }

  private async bearer(): Promise<string> {
    if (this.options.token) return this.options.token;
    const t = await this.options.oauth?.accessToken();
    if (!t) throw new GraphifyUnavailableError('Nog niet ingelogd bij Graphify. Klik in Settings op "Inloggen met Graphify".', 'not_connected');
    return t;
  }

  private async post(message: unknown, retriedAuth = false): Promise<string> {
    const host = safeHost(this.options.url);
    const token = await this.bearer();
    const timeoutMs = this.options.timeoutMs ?? 15_000;
    let res: Response;
    try {
      res = await this.fetchImpl(this.options.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          authorization: `Bearer ${token}`,
          ...(this.sessionId ? { 'mcp-session-id': this.sessionId } : {}),
        },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === 'TimeoutError' || name === 'AbortError') throw new GraphifyUnavailableError(`Graphify (${host}) reageerde niet binnen ${Math.round(timeoutMs / 1000)} seconden.`, 'timeout');
      throw new GraphifyUnavailableError(`Graphify is niet bereikbaar op ${host}. Staat de dienst aan en klopt GRAPHIFY_MCP_URL?`, 'unreachable');
    }
    const session = res.headers.get('mcp-session-id');
    if (session) this.sessionId = session;
    // An expired OAuth token: refresh once and try again.
    if (res.status === 401 && !retriedAuth && !this.options.token && (await this.options.oauth?.refresh())) return this.post(message, true);
    if (res.status === 401 || res.status === 403) throw new GraphifyUnavailableError(`Graphify weigert de toegang (${res.status}). Log opnieuw in bij Graphify (Settings) of controleer GRAPHIFY_MCP_TOKEN, en of je bij deze repository mag.`, 'auth');
    if (res.status === 404) throw new GraphifyUnavailableError(`Graphify vond dit adres niet (404). Controleer GRAPHIFY_MCP_URL.`, 'not_found');
    if (!res.ok) throw new GraphifyUnavailableError(`Graphify gaf een serverfout (${res.status}). Probeer het later opnieuw.`, 'server');
    return res.text();
  }
}

/** Accepts a plain JSON body or an SSE stream with `data:` lines. */
export function parseRpcBody(body: string): JsonRpcResponse {
  const trimmed = body.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{')) return JSON.parse(trimmed) as JsonRpcResponse;
  const dataLines = trimmed
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim());
  const last = dataLines.at(-1);
  if (!last) throw new SyntaxError('Geen JSON-RPC-antwoord.');
  return JSON.parse(last) as JsonRpcResponse;
}

function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'het ingestelde adres';
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}


/** Reads commit and size from graph_stats output, whatever its exact shape. */
export function parseGraphStats(text: string): { commitSha?: string; nodes?: number; edges?: number } {
  const info = toIndexInfo('', parseEnvelope(text));
  return { commitSha: info.commitSha, nodes: info.nodes, edges: info.edges };
}
