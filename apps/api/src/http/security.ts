import type { IncomingMessage } from 'node:http';
import { timingSafeEqual } from 'node:crypto';

export interface SecurityOptions {
  apiToken?: string;
  /** Extra host names the API may be reached under (API_ALLOWED_HOSTS). */
  allowedHosts?: string[];
  /** Browser origins allowed to call the API (DASHBOARD_ORIGINS). */
  allowedOrigins?: string[];
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** The only routes that take raw bytes. application/octet-stream is not a "simple" type, so other sites still need a (refused) preflight. */
export const FILE_UPLOAD_PATH = /^\/api\/(entities\/[^/]+\/files|video\/(?:assets|layers)|library\/upload|screen\/sessions\/[^/]+\/read|wake\/(?:hear|stream)|assets\/[^/]+\/file|short-factory\/[^/]+\/shorts\/[^/]+\/frames)$/;

export const DEFAULT_DASHBOARD_ORIGINS = ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173'];

export interface Rejection {
  status: number;
  error: string;
}

/**
 * Blocks the attacks a local API is exposed to:
 * - DNS rebinding: the Host header must be loopback or explicitly allowed;
 * - cross-site requests: browser requests must come from the dashboard's origin;
 * - "simple" form/text posts: state-changing requests with a body must be JSON;
 * - optional bearer token.
 */
export function checkRequest(req: IncomingMessage, options: SecurityOptions): Rejection | undefined {
  const host = checkHost(req, options);
  if (host) return host;

  if (req.headers['sec-fetch-site'] === 'cross-site') return { status: 403, error: 'Verzoeken van andere websites zijn niet toegestaan.' };
  const origin = req.headers.origin;
  if (origin !== undefined) {
    const allowed = options.allowedOrigins ?? DEFAULT_DASHBOARD_ORIGINS;
    if (!allowed.includes(origin)) return { status: 403, error: 'Deze herkomst mag de API niet aanroepen. Zie DASHBOARD_ORIGINS.' };
  }

  if (UNSAFE.has(req.method ?? '')) {
    const length = Number(req.headers['content-length'] ?? 0);
    const chunked = req.headers['transfer-encoding'] !== undefined;
    const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    const path = (req.url ?? '').split('?')[0];
    const allowed = req.method === 'POST' && FILE_UPLOAD_PATH.test(path) ? 'application/octet-stream' : 'application/json';
    if ((length > 0 || chunked) && type !== allowed) return { status: 415, error: `Alleen ${allowed} wordt geaccepteerd.` };
  }

  if (options.apiToken && !tokenMatches(req.headers.authorization, options.apiToken)) return { status: 401, error: 'Niet geautoriseerd.' };
  return undefined;
}

/** Only the DNS-rebinding check. Used alone for Graphify's OAuth redirect, which arrives as a cross-site navigation. */
export function checkHost(req: IncomingMessage, options: SecurityOptions): Rejection | undefined {
  const host = hostname(req.headers.host);
  if (!host || !(LOOPBACK.has(host) || options.allowedHosts?.includes(host))) {
    return { status: 421, error: 'Onbekende host. Voeg hem toe aan API_ALLOWED_HOSTS als dit klopt.' };
  }
  return undefined;
}

function hostname(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const h = header.trim().toLowerCase();
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1);
  return h.split(':')[0];
}

function tokenMatches(header: string | undefined, token: string): boolean {
  const expected = Buffer.from(`Bearer ${token}`);
  const actual = Buffer.from(header ?? '');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function parseList(value: string | undefined): string[] | undefined {
  const items = value?.split(',').map((s) => s.trim()).filter(Boolean);
  return items?.length ? items : undefined;
}
