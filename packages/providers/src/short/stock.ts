import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { StockItem } from '@sbos/types';

/** Only licences that allow commercial use and changes without conditions on your own video. BY-SA is left out on purpose. */
const OK_LICENCES: Record<string, string> = { cc0: 'CC0 (publiek domein)', pdm: 'Publiek domein', by: 'CC BY' };

export interface StockFile extends StockItem {
  /** Where the file itself is; never sent to the browser. */
  fileUrl: string;
}

export interface StockProvider {
  readonly id: StockItem['provider'];
  check(): Promise<string>;
  search(q: string, kind: StockItem['kind']): Promise<StockFile[]>;
  /** Looked up again at the source, so the licence that is stored is the source's own. */
  get(id: string, kind: StockItem['kind']): Promise<StockFile>;
}

type OvItem = { id: string; title?: string; creator?: string; foreign_landing_url?: string; url?: string; license?: string; license_version?: string; license_url?: string; attribution?: string; duration?: number; mature?: boolean };

/** Openverse (WordPress Foundation): free pictures, music and sounds with open licences. No key needed. */
export class OpenverseStock implements StockProvider {
  readonly id = 'openverse' as const;
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  private async json<T>(path: string): Promise<T> {
    const res = await this.fetchImpl(`https://api.openverse.org/v1/${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    if (res.status === 429) throw new Error('Openverse: je zoekopdrachten zonder account zijn op voor vandaag. Probeer het morgen opnieuw.');
    if (!res.ok) throw new Error(`Openverse antwoordde met HTTP ${res.status}.`);
    return (await res.json()) as T;
  }

  /** The statistics address does not count as a search. */
  async check(): Promise<string> {
    await this.json('images/stats/');
    return 'Openverse is bereikbaar. Geen sleutel nodig.';
  }

  async search(q: string, kind: StockItem['kind']): Promise<StockFile[]> {
    const params = new URLSearchParams({ q, license: Object.keys(OK_LICENCES).join(','), page_size: '20', mature: 'false' });
    const r = await this.json<{ results?: OvItem[] }>(`${kind === 'audio' ? 'audio' : 'images'}/?${params}`);
    return (r.results ?? []).flatMap((x) => this.item(x, kind) ?? []);
  }

  async get(id: string, kind: StockItem['kind']): Promise<StockFile> {
    const item = this.item(await this.json<OvItem>(`${kind === 'audio' ? 'audio' : 'images'}/${encodeURIComponent(id)}/`), kind);
    if (!item) throw new Error('Dit bestand heeft geen licentie die veilig is voor YouTube. Het is niet toegevoegd.');
    return item;
  }

  private item(x: OvItem, kind: StockItem['kind']): StockFile | undefined {
    const licence = OK_LICENCES[x.license ?? ''];
    if (!licence || !x.url || !x.license_url || !x.foreign_landing_url || x.mature) return undefined;
    return {
      id: x.id,
      provider: this.id,
      kind,
      title: x.title || 'Zonder titel',
      creator: x.creator || undefined,
      licence: x.license === 'by' ? `${licence} ${x.license_version ?? ''}`.trim() : licence,
      licenceUrl: x.license_url,
      sourceUrl: x.foreign_landing_url,
      credit: x.license === 'by' ? `"${x.title || 'Untitled'}" by ${x.creator || 'unknown'}, ${licence} ${x.license_version ?? ''}, ${x.foreign_landing_url}` : undefined,
      seconds: x.duration ? Math.round(x.duration / 1000) : undefined,
      fileUrl: x.url,
    };
  }
}

type PxPhoto = { id: number; url: string; photographer: string; alt?: string; src: { portrait?: string; large2x?: string; original: string } };

/** Pexels photos: free, but needs your own (free) key. */
export class PexelsStock implements StockProvider {
  readonly id = 'pexels' as const;
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async json<T>(path: string): Promise<T> {
    const res = await this.fetchImpl(`https://api.pexels.com/v1/${path}`, { headers: { authorization: this.apiKey }, signal: AbortSignal.timeout(20_000) });
    if (res.status === 401 || res.status === 403) throw new Error('Pexels weigert de sleutel. Controleer PEXELS_API_KEY in .env.');
    if (res.status === 429) throw new Error('Pexels: de limiet van 200 aanvragen per uur is bereikt.');
    if (!res.ok) throw new Error(`Pexels antwoordde met HTTP ${res.status}.`);
    return (await res.json()) as T;
  }

  async check(): Promise<string> {
    await this.json('search?query=castle&per_page=1');
    return 'Pexels is verbonden.';
  }

  async search(q: string, kind: StockItem['kind']): Promise<StockFile[]> {
    if (kind !== 'image') return [];
    const r = await this.json<{ photos?: PxPhoto[] }>(`search?${new URLSearchParams({ query: q, orientation: 'portrait', per_page: '20' })}`);
    return (r.photos ?? []).map((p) => this.item(p));
  }

  async get(id: string): Promise<StockFile> {
    return this.item(await this.json<PxPhoto>(`photos/${encodeURIComponent(id)}`));
  }

  private item(p: PxPhoto): StockFile {
    return {
      id: String(p.id),
      provider: this.id,
      kind: 'image',
      title: p.alt || `Foto van ${p.photographer}`,
      creator: p.photographer,
      licence: 'Pexels-licentie',
      licenceUrl: 'https://www.pexels.com/license/',
      sourceUrl: p.url,
      credit: `Photo by ${p.photographer} on Pexels, ${p.url}`,
      fileUrl: p.src.large2x ?? p.src.portrait ?? p.src.original,
    };
  }
}

/** Addresses inside your own computer or network are never fetched, whatever a stock service answers. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168);
  }
  return /^(::1?$|f[cd]|fe[89ab]|ff)/i.test(ip);
}

const MAGIC: [string, (b: Buffer) => boolean][] = [
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', (b) => b.toString('latin1', 1, 4) === 'PNG'],
  ['image/webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
  ['audio/wav', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE'],
  ['audio/ogg', (b) => b.toString('latin1', 0, 4) === 'OggS'],
  ['audio/mpeg', (b) => b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && b[1] !== 0xd8)],
];

/** Downloads one file: https only, no private addresses (also not after a redirect), with a size limit, and only real pictures or sound. */
export async function downloadStock(url: string, kind: StockItem['kind'], opts: { fetchImpl?: typeof fetch; resolve?: (host: string) => Promise<string[]>; maxBytes?: number } = {}): Promise<{ data: Buffer; mime: string }> {
  const resolve = opts.resolve ?? (async (host) => (await lookup(host, { all: true })).map((a) => a.address));
  const max = opts.maxBytes ?? 40 * 1024 * 1024;
  let at = new URL(url);
  for (let hop = 0; hop < 4; hop++) {
    if (at.protocol !== 'https:') throw new Error('Dit bestand staat niet op een veilig (https) adres. Het is niet gedownload.');
    const host = at.hostname.replace(/^\[|\]$/g, '');
    const ips = isIP(host) ? [host] : await resolve(host);
    if (!ips.length || ips.some(isPrivateAddress)) throw new Error('Dit adres wordt niet vertrouwd. Er is niets gedownload.');
    const res = await (opts.fetchImpl ?? fetch)(at, { redirect: 'manual', signal: AbortSignal.timeout(60_000) });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (next) {
      at = new URL(next, at);
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`Downloaden lukte niet (HTTP ${res.status}).`);
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      if ((size += chunk.length) > max) throw new Error('Dit bestand is te groot. Het is niet bewaard.');
      parts.push(chunk);
    }
    const data = Buffer.concat(parts);
    const mime = MAGIC.find(([, is]) => is(data))?.[0];
    if (!mime?.startsWith(`${kind}/`)) throw new Error('Dit is geen gewoon beeld- of geluidsbestand. Het is niet bewaard.');
    return { data, mime };
  }
  throw new Error('Te veel doorverwijzingen. Er is niets gedownload.');
}
