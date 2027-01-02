import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

/** Google's documented OAuth 2.0 endpoints for installed apps (developers.google.com/identity/protocols/oauth2/native-app). */
export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

/** Reading channel and analytics numbers. Nothing here can change or upload. */
export const YT_READ_SCOPES = ['https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'];
/** Asked for separately, only when you choose to allow uploads. */
export const YT_UPLOAD_SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
/** Changing a video, such as making it public. Google has no smaller permission for that, so it is asked for last. */
export const YT_PUBLISH_SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl';

export interface YouTubeTokens {
  accessToken?: string;
  refreshToken?: string;
  /** Epoch ms. */
  expiresAt?: number;
  scopes: string[];
  connectedAt?: string;
}

export interface YouTubeTokenStore {
  load(): YouTubeTokens | undefined;
  save(t: YouTubeTokens): void;
  clear(): void;
}

export class MemoryYouTubeTokenStore implements YouTubeTokenStore {
  private value: YouTubeTokens | undefined;
  load() {
    return this.value;
  }
  save(t: YouTubeTokens) {
    this.value = t;
  }
  clear() {
    this.value = undefined;
  }
}

/** A JSON file only you can read (0600) in DATA_DIR: never in the database, the export or GitHub. */
export class FileYouTubeTokenStore implements YouTubeTokenStore {
  constructor(private readonly path: string) {}
  load(): YouTubeTokens | undefined {
    if (!existsSync(this.path)) return undefined;
    try {
      return JSON.parse(readFileSync(this.path, 'utf8')) as YouTubeTokens;
    } catch {
      return undefined;
    }
  }
  save(t: YouTubeTokens) {
    writeFileSync(this.path, JSON.stringify(t), { mode: 0o600 });
    chmodSync(this.path, 0o600);
  }
  clear() {
    rmSync(this.path, { force: true });
  }
}

export class YouTubeOAuthError extends Error {}

export interface YouTubeOAuthOptions {
  clientId?: string;
  clientSecret?: string;
  redirectUri: string;
  store: YouTubeTokenStore;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

interface Pending {
  verifier: string;
  returnTo: string;
  createdAt: number;
}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const PENDING_MS = 10 * 60_000;

/**
 * Official Google sign-in for YouTube: OAuth 2.0 authorization code with PKCE, loopback redirect.
 * You sign in and agree on Google's own page; this app never sees your password.
 * Tokens are kept in their own file and never logged or returned by the API.
 */
export class YouTubeOAuth {
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly pending = new Map<string, Pending>();
  private refreshing: Promise<string | undefined> | undefined;

  constructor(private readonly options: YouTubeOAuthOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
  }

  get configured(): boolean {
    return !!(this.options.clientId && this.options.clientSecret);
  }

  get redirectUri(): string {
    return this.options.redirectUri;
  }

  status(): { signedIn: boolean; scopes: string[]; canUpload: boolean; canPublish: boolean; connectedAt?: string } {
    const t = this.options.store.load();
    const scopes = t?.scopes ?? [];
    return { signedIn: !!(t?.accessToken || t?.refreshToken), scopes, canUpload: scopes.includes(YT_UPLOAD_SCOPE), canPublish: scopes.includes(YT_PUBLISH_SCOPE), connectedAt: t?.connectedAt };
  }

  /** The Google sign-in address. upload and publish each ask for one extra permission, never on their own. */
  start(returnTo: string, upload = false, publish = false): { authorizeUrl: string } {
    if (!this.configured) throw new YouTubeOAuthError('Zet eerst YOUTUBE_OAUTH_CLIENT_ID en YOUTUBE_OAUTH_CLIENT_SECRET in .env en herstart de app.');
    for (const [k, p] of this.pending) if (this.now() - p.createdAt > PENDING_MS) this.pending.delete(k);
    const state = b64url(randomBytes(24));
    const verifier = b64url(randomBytes(32));
    this.pending.set(state, { verifier, returnTo, createdAt: this.now() });
    const url = new URL(GOOGLE_AUTH_URL);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: this.options.clientId!,
      redirect_uri: this.options.redirectUri,
      scope: [...YT_READ_SCOPES, ...(upload || publish ? [YT_UPLOAD_SCOPE] : []), ...(publish ? [YT_PUBLISH_SCOPE] : [])].join(' '),
      state,
      code_challenge: b64url(createHash('sha256').update(verifier).digest()),
      code_challenge_method: 'S256',
      access_type: 'offline',
      include_granted_scopes: 'true',
      prompt: 'consent',
    }).toString();
    return { authorizeUrl: url.toString() };
  }

  /** Google's redirect back: checks the one-time state, then swaps the code for tokens. */
  async finish(params: URLSearchParams): Promise<{ returnTo: string }> {
    const state = params.get('state') ?? '';
    const p = this.pending.get(state);
    if (!p || this.now() - p.createdAt > PENDING_MS) throw new YouTubeOAuthError('Deze aanmelding is verlopen of niet vanuit deze app gestart. Probeer opnieuw vanuit YouTube Studio.');
    this.pending.delete(state);
    const fail = (msg: string) => Object.assign(new YouTubeOAuthError(msg), { returnTo: p.returnTo });
    if (params.get('error')) throw fail(params.get('error') === 'access_denied' ? 'Je hebt geen toestemming gegeven.' : `Google: ${params.get('error')}`);
    const code = params.get('code');
    if (!code) throw fail('Google gaf geen code terug.');
    try {
      await this.tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: this.options.redirectUri, code_verifier: p.verifier });
    } catch (err) {
      throw fail((err as Error).message);
    }
    return { returnTo: p.returnTo };
  }

  private async tokenRequest(grant: Record<string, string>): Promise<string> {
    const res = await this.fetchImpl(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({ ...grant, client_id: this.options.clientId ?? '', client_secret: this.options.clientSecret ?? '' }).toString(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new YouTubeOAuthError(`Google weigerde de aanmelding (${res.status}). Log opnieuw in.`);
    const body = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };
    if (!body.access_token) throw new YouTubeOAuthError('Google gaf geen toegangstoken terug.');
    const saved = this.options.store.load();
    this.options.store.save({
      accessToken: body.access_token,
      refreshToken: body.refresh_token ?? saved?.refreshToken,
      expiresAt: body.expires_in ? this.now() + body.expires_in * 1000 : undefined,
      scopes: body.scope ? body.scope.split(' ').filter(Boolean) : (saved?.scopes ?? []),
      connectedAt: saved?.connectedAt ?? new Date(this.now()).toISOString(),
    });
    return body.access_token;
  }

  /** A valid access token, refreshed when (nearly) expired. Undefined when you are not signed in. */
  async accessToken(): Promise<string | undefined> {
    const t = this.options.store.load();
    if (!t?.accessToken && !t?.refreshToken) return undefined;
    if (t.accessToken && (!t.expiresAt || t.expiresAt - 60_000 > this.now())) return t.accessToken;
    this.refreshing ??= (async () => {
      if (!t.refreshToken) return undefined;
      try {
        return await this.tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refreshToken });
      } catch {
        this.options.store.clear();
        return undefined;
      }
    })().finally(() => (this.refreshing = undefined));
    return this.refreshing;
  }

  /** Signs out: asks Google to revoke the token (best effort) and deletes it here. */
  async disconnect(): Promise<void> {
    const t = this.options.store.load();
    try {
      const token = t?.refreshToken ?? t?.accessToken;
      if (token)
        await this.fetchImpl(GOOGLE_REVOKE_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token }).toString(),
          signal: AbortSignal.timeout(10_000),
        }).catch(() => undefined);
    } finally {
      this.options.store.clear();
    }
  }
}
