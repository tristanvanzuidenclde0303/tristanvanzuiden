import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

/** The MCP address Graphify itself gives for agents ("Connect this agent to https://api.graphify.com/mcp"). */
export const GRAPHIFY_MCP_DEFAULT_URL = 'https://api.graphify.com/mcp';
/** Read-only: the only Graphify scope there is for querying, plus a refresh token so you do not sign in every hour. */
export const GRAPHIFY_SCOPES = 'graphify:query offline_access';

/** What is kept after you sign in. Stored in its own file (0600), never in the database or the data export. */
export interface GraphifyOAuthTokens {
  issuer: string;
  clientId: string;
  redirectUri: string;
  accessToken?: string;
  refreshToken?: string;
  /** Epoch ms. */
  expiresAt?: number;
  scope?: string;
  connectedAt?: string;
}

export interface TokenStore {
  load(): GraphifyOAuthTokens | undefined;
  save(tokens: GraphifyOAuthTokens): void;
  clear(): void;
}

export class MemoryTokenStore implements TokenStore {
  private value: GraphifyOAuthTokens | undefined;
  load() {
    return this.value;
  }
  save(t: GraphifyOAuthTokens) {
    this.value = t;
  }
  clear() {
    this.value = undefined;
  }
}

/** A JSON file only you can read (mode 0600), in DATA_DIR, which is in .gitignore. */
export class FileTokenStore implements TokenStore {
  constructor(private readonly path: string) {}
  load(): GraphifyOAuthTokens | undefined {
    if (!existsSync(this.path)) return undefined;
    try {
      return JSON.parse(readFileSync(this.path, 'utf8')) as GraphifyOAuthTokens;
    } catch {
      return undefined;
    }
  }
  save(t: GraphifyOAuthTokens) {
    writeFileSync(this.path, JSON.stringify(t), { mode: 0o600 });
    chmodSync(this.path, 0o600);
  }
  clear() {
    rmSync(this.path, { force: true });
  }
}

interface ServerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  revocation_endpoint?: string;
}

interface Pending {
  verifier: string;
  returnTo: string;
  createdAt: number;
}

export class GraphifyOAuthError extends Error {}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const PENDING_MS = 10 * 60_000;

export interface GraphifyOAuthOptions {
  mcpUrl: string;
  redirectUri: string;
  store: TokenStore;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

/**
 * Official Graphify sign-in for this local app: OAuth 2.1 authorization code with PKCE (S256) and dynamic client
 * registration, as Graphify's MCP server advertises in its WWW-Authenticate header and
 * /.well-known metadata. Nothing is hard-coded except the MCP address; every endpoint is discovered.
 */
export class GraphifyOAuth {
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly pending = new Map<string, Pending>();
  private metadata: ServerMetadata | undefined;
  private refreshing: Promise<string | undefined> | undefined;

  constructor(private readonly options: GraphifyOAuthOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
  }

  get mcpUrl() {
    return this.options.mcpUrl;
  }

  status(): { connected: boolean; scope?: string; expiresAt?: string; connectedAt?: string; canRefresh: boolean } {
    const t = this.options.store.load();
    return {
      connected: !!t?.accessToken,
      scope: t?.scope,
      expiresAt: t?.expiresAt ? new Date(t.expiresAt).toISOString() : undefined,
      connectedAt: t?.connectedAt,
      canRefresh: !!t?.refreshToken,
    };
  }

  /** Discovers the authorization server from the MCP resource (RFC 9728 → RFC 8414). */
  private async discover(): Promise<ServerMetadata> {
    if (this.metadata) return this.metadata;
    const mcp = new URL(this.options.mcpUrl);
    let resourceMetadataUrl = `${mcp.origin}/.well-known/oauth-protected-resource${mcp.pathname === '/' ? '' : mcp.pathname}`;
    try {
      const probe = await this.fetchImpl(this.options.mcpUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'ping' }),
        signal: AbortSignal.timeout(15_000),
      });
      const hint = /resource_metadata="([^"]+)"/.exec(probe.headers.get('www-authenticate') ?? '')?.[1];
      if (hint && new URL(hint).origin === mcp.origin) resourceMetadataUrl = hint;
    } catch {
      // Fall back to the well-known path.
    }
    const resource = await this.getJson<{ resource?: string; authorization_servers?: string[] }>(resourceMetadataUrl);
    const issuer = resource.authorization_servers?.[0];
    if (!issuer) throw new GraphifyOAuthError('Graphify noemt geen autorisatieserver voor dit MCP-adres.');
    const issuerUrl = new URL(issuer);
    const meta = await this.getJson<ServerMetadata>(`${issuerUrl.origin}/.well-known/oauth-authorization-server${issuerUrl.pathname === '/' ? '' : issuerUrl.pathname}`);
    if (!meta.authorization_endpoint || !meta.token_endpoint) throw new GraphifyOAuthError('Graphify gaf onvolledige OAuth-gegevens.');
    if (meta.issuer && meta.issuer.replace(/\/$/, '') !== issuer.replace(/\/$/, '')) throw new GraphifyOAuthError('De OAuth-gegevens van Graphify horen niet bij deze server.');
    for (const u of [meta.authorization_endpoint, meta.token_endpoint, meta.registration_endpoint, meta.revocation_endpoint]) {
      if (u && new URL(u).protocol !== 'https:' && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(u)) throw new GraphifyOAuthError('Graphify gaf een OAuth-adres zonder https.');
    }
    this.metadata = { ...meta, issuer: meta.issuer ?? issuer };
    return this.metadata;
  }

  private async getJson<T>(url: string): Promise<T> {
    const res = await this.fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new GraphifyOAuthError(`Graphify-gegevens niet gevonden op ${new URL(url).host} (${res.status}).`);
    return (await res.json()) as T;
  }

  /** Registers this app once (RFC 7591) as a public client; the client id is kept for next time. */
  private async clientId(meta: ServerMetadata): Promise<string> {
    const saved = this.options.store.load();
    if (saved?.clientId && saved.issuer === meta.issuer && saved.redirectUri === this.options.redirectUri) return saved.clientId;
    if (!meta.registration_endpoint) throw new GraphifyOAuthError('Graphify staat geen automatische registratie toe. Gebruik een workspace API-token (GRAPHIFY_MCP_TOKEN).');
    const res = await this.fetchImpl(meta.registration_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        client_name: 'Second Brain OS (lokaal)',
        redirect_uris: [this.options.redirectUri],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: GRAPHIFY_SCOPES,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new GraphifyOAuthError(`Registratie bij Graphify mislukt (${res.status}).`);
    const body = (await res.json()) as { client_id?: string };
    if (!body.client_id) throw new GraphifyOAuthError('Graphify gaf geen client-id terug.');
    this.options.store.save({ issuer: meta.issuer, clientId: body.client_id, redirectUri: this.options.redirectUri });
    return body.client_id;
  }

  /** Builds the Graphify sign-in address. You open it, sign in and agree; nothing happens without that. */
  async start(returnTo: string): Promise<{ authorizeUrl: string }> {
    const meta = await this.discover();
    const clientId = await this.clientId(meta);
    for (const [k, p] of this.pending) if (this.now() - p.createdAt > PENDING_MS) this.pending.delete(k);
    const state = b64url(randomBytes(24));
    const verifier = b64url(randomBytes(32));
    this.pending.set(state, { verifier, returnTo, createdAt: this.now() });
    const url = new URL(meta.authorization_endpoint);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: this.options.redirectUri,
      scope: GRAPHIFY_SCOPES,
      state,
      code_challenge: b64url(createHash('sha256').update(verifier).digest()),
      code_challenge_method: 'S256',
      resource: this.options.mcpUrl,
    }).toString();
    return { authorizeUrl: url.toString() };
  }

  /** Handles Graphify's redirect back: checks state and issuer, then swaps the code for tokens. */
  async finish(params: URLSearchParams): Promise<{ returnTo: string }> {
    const state = params.get('state') ?? '';
    const p = this.pending.get(state);
    if (!p || this.now() - p.createdAt > PENDING_MS) throw new GraphifyOAuthError('Deze aanmelding is verlopen of niet vanuit deze app gestart. Probeer opnieuw vanuit Settings.');
    this.pending.delete(state);
    if (params.get('error')) throw Object.assign(new GraphifyOAuthError(`Graphify: ${params.get('error_description') ?? params.get('error')}`), { returnTo: p.returnTo });
    const meta = await this.discover();
    const iss = params.get('iss');
    if (iss && iss.replace(/\/$/, '') !== meta.issuer.replace(/\/$/, '')) throw Object.assign(new GraphifyOAuthError('Het antwoord kwam niet van Graphify.'), { returnTo: p.returnTo });
    const code = params.get('code');
    if (!code) throw Object.assign(new GraphifyOAuthError('Graphify gaf geen code terug.'), { returnTo: p.returnTo });
    const saved = this.options.store.load();
    if (!saved?.clientId) throw Object.assign(new GraphifyOAuthError('Geen registratie gevonden. Probeer opnieuw.'), { returnTo: p.returnTo });
    await this.tokenRequest(meta, saved, { grant_type: 'authorization_code', code, redirect_uri: this.options.redirectUri, code_verifier: p.verifier });
    return { returnTo: p.returnTo };
  }

  private async tokenRequest(meta: ServerMetadata, saved: GraphifyOAuthTokens, grant: Record<string, string>): Promise<string> {
    const res = await this.fetchImpl(meta.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({ ...grant, client_id: saved.clientId, resource: this.options.mcpUrl }).toString(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new GraphifyOAuthError(`Graphify weigerde de aanmelding (${res.status}). Log opnieuw in vanuit Settings.`);
    const body = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };
    if (!body.access_token) throw new GraphifyOAuthError('Graphify gaf geen toegangstoken terug.');
    this.options.store.save({
      ...saved,
      accessToken: body.access_token,
      refreshToken: body.refresh_token ?? saved.refreshToken,
      expiresAt: body.expires_in ? this.now() + body.expires_in * 1000 : undefined,
      scope: body.scope ?? saved.scope ?? GRAPHIFY_SCOPES,
      connectedAt: saved.connectedAt ?? new Date(this.now()).toISOString(),
    });
    return body.access_token;
  }

  /** A valid access token, refreshed when it is (nearly) expired. Undefined when you have not signed in. */
  async accessToken(): Promise<string | undefined> {
    const t = this.options.store.load();
    if (!t?.accessToken) return undefined;
    if (!t.expiresAt || t.expiresAt - 60_000 > this.now()) return t.accessToken;
    return (await this.refresh()) ?? undefined;
  }

  /** Swaps the refresh token for a new access token; clears the sign-in when Graphify refuses. */
  async refresh(): Promise<string | undefined> {
    this.refreshing ??= (async () => {
      const t = this.options.store.load();
      if (!t?.refreshToken) return undefined;
      try {
        return await this.tokenRequest(await this.discover(), t, { grant_type: 'refresh_token', refresh_token: t.refreshToken });
      } catch {
        this.options.store.save({ issuer: t.issuer, clientId: t.clientId, redirectUri: t.redirectUri });
        return undefined;
      }
    })().finally(() => (this.refreshing = undefined));
    return this.refreshing;
  }

  /** Signs out: asks Graphify to revoke the tokens (best effort) and deletes them here. */
  async disconnect(): Promise<void> {
    const t = this.options.store.load();
    try {
      const meta = t?.refreshToken || t?.accessToken ? await this.discover() : undefined;
      if (meta?.revocation_endpoint && t) {
        for (const [token, hint] of [
          [t.refreshToken, 'refresh_token'],
          [t.accessToken, 'access_token'],
        ] as const) {
          if (token)
            await this.fetchImpl(meta.revocation_endpoint, {
              method: 'POST',
              headers: { 'content-type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ token, token_type_hint: hint, client_id: t.clientId }).toString(),
              signal: AbortSignal.timeout(10_000),
            }).catch(() => undefined);
        }
      }
    } finally {
      this.options.store.clear();
    }
  }
}
