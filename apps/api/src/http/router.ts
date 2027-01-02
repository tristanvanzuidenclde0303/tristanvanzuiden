import { createReadStream } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';

export interface RequestContext {
  req: IncomingMessage;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  /** Raw request bytes, only for routes registered with { rawBody }. */
  raw?: Buffer;
}

/** Return this from a handler to send bytes instead of JSON (file downloads). */
export class RawResponse {
  constructor(
    readonly data: Buffer,
    readonly headers: Record<string, string>,
  ) {}
}

/** Return this to stream a file from disk, with Range support (video playback). */
export class FileResponse {
  constructor(
    readonly path: string,
    readonly size: number,
    readonly headers: Record<string, string>,
  ) {}
}

export interface RouteOptions {
  /** Accept the body as raw bytes up to this size instead of JSON. */
  rawBody?: { maxBytes: number };
  /** Leave the body unread: the handler streams it from ctx.req (large uploads). */
  streamBody?: boolean;
}

/** Runs around every request; the costs of an action are shown and approved here. */
export type Around = (ctx: RequestContext & { res: ServerResponse; method: string; path: string }, next: () => Promise<unknown>) => Promise<unknown>;

export type Handler = (ctx: RequestContext) => Promise<unknown> | unknown;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Extra fields next to "error" in the answer. */
    readonly data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
  options: RouteOptions;
}

const MAX_BODY = 2 * 1024 * 1024;

/** Tiny dependency-free router: JSON in, JSON out, consistent errors. */
export class Router {
  private readonly routes: Route[] = [];
  around?: Around;

  on(method: string, path: string, handler: Handler, options: RouteOptions = {}): this {
    const keys: string[] = [];
    const pattern = new RegExp(
      `^${path.replace(/\//g, '\\/').replace(/:([A-Za-z]+)/g, (_m, key: string) => {
        keys.push(key);
        return '([^/]+)';
      })}$`,
    );
    this.routes.push({ method, pattern, keys, handler, options });
    return this;
  }

  get(path: string, h: Handler) {
    return this.on('GET', path, h);
  }
  head(path: string, h: Handler) {
    return this.on('HEAD', path, h);
  }
  post(path: string, h: Handler, options?: RouteOptions) {
    return this.on('POST', path, h, options);
  }
  patch(path: string, h: Handler) {
    return this.on('PATCH', path, h);
  }
  delete(path: string, h: Handler) {
    return this.on('DELETE', path, h);
  }

  async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      const route = this.routes.find((r) => r.method === req.method && r.pattern.test(url.pathname));
      if (!route) throw new HttpError(404, `Niet gevonden: ${req.method} ${url.pathname}`);
      const match = url.pathname.match(route.pattern)!;
      const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]));
      const hasBody = req.method !== 'GET' && req.method !== 'DELETE';
      const raw = hasBody && route.options.rawBody ? await readRaw(req, route.options.rawBody.maxBytes) : undefined;
      const body = hasBody && !route.options.rawBody && !route.options.streamBody ? await readJson(req) : undefined;
      const ctx = { req, params, query: url.searchParams, body, raw };
      const next = async () => route.handler(ctx);
      const result = await (this.around ? this.around({ ...ctx, res, method: route.method, path: url.pathname }, next) : next());
      if (result instanceof RawResponse) return sendRaw(res, result);
      if (result instanceof FileResponse) return sendFile(req, res, result);
      send(res, result === undefined ? 204 : 200, result);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : (err as { status?: number }).status ?? (isValidation(err) ? 400 : 500);
      const message = isValidation(err) ? `Ongeldige invoer: ${z.prettifyError(err as z.ZodError)}` : err instanceof Error ? err.message : 'Onbekende fout';
      if (status >= 500) console.error(`[api] ${req.method} ${url.pathname}: ${message}`);
      send(res, status, { ...(err instanceof HttpError ? err.data : undefined), error: status >= 500 ? 'Interne fout. Zie serverlog.' : message });
    }
  }
}

function isValidation(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { name?: string }).name === 'ZodError';
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('cross-origin-resource-policy', 'same-origin');
  res.setHeader('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
  if (status === 204) {
    res.end();
    return;
  }
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function sendRaw(res: ServerResponse, r: RawResponse): void {
  res.statusCode = 200;
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('cross-origin-resource-policy', 'same-origin');
  // A downloaded file can never run as a page on the API's origin.
  res.setHeader('content-security-policy', "default-src 'none'; sandbox");
  for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  res.setHeader('content-length', String(r.data.length));
  res.end(r.data);
}

function sendFile(req: IncomingMessage, res: ServerResponse, f: FileResponse): void {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('cross-origin-resource-policy', 'same-origin');
  res.setHeader('content-security-policy', "default-src 'none'; sandbox");
  res.setHeader('accept-ranges', 'bytes');
  for (const [k, v] of Object.entries(f.headers)) res.setHeader(k, v);
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
  let start = 0;
  let end = f.size - 1;
  if (range && f.size > 0) {
    start = range[1] ? Number(range[1]) : Math.max(0, f.size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(Number(range[2]), f.size - 1) : f.size - 1;
    if (start > end || start >= f.size) {
      res.statusCode = 416;
      res.setHeader('content-range', `bytes */${f.size}`);
      res.end();
      return;
    }
    res.statusCode = 206;
    res.setHeader('content-range', `bytes ${start}-${end}/${f.size}`);
  } else res.statusCode = 200;
  res.setHeader('content-length', String(f.size === 0 ? 0 : end - start + 1));
  if (f.size === 0 || req.method === 'HEAD') return void res.end();
  createReadStream(f.path, { start, end }).on('error', () => res.destroy()).pipe(res);
}

async function readRaw(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > maxBytes) throw new HttpError(413, `Bestand te groot (max ${Math.round(maxBytes / 1024 / 1024)} MB).`);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) throw new HttpError(413, `Bestand te groot (max ${Math.round(maxBytes / 1024 / 1024)} MB).`);
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request te groot.');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Ongeldige JSON.');
  }
}
