import type { DataOrigin, ProviderCheck } from '@sbos/types';

/** One price, always with its source and the moment it is valid for. */
export interface MarketQuote {
  symbol: string;
  price: number;
  currency?: string;
  /** When the price is from (last trade, or last trading day for end-of-day sources). */
  asOf: string;
  /** Plain-language source, e.g. "Alpha Vantage (laatste handelsdag)". */
  source: string;
  /** True when the source gives end-of-day or delayed prices. */
  delayed: boolean;
  origin: Extract<DataOrigin, 'external' | 'demo'>;
  fetchedAt: string;
}

/**
 * Read-only market data. Implementations can only read prices: there is no method to place
 * an order, move money or change an account, and none will be added here.
 */
export interface MarketDataProvider {
  readonly id: string;
  readonly label: string;
  /** False when nothing is configured: the app then shows "geen marktdata verbonden". */
  readonly configured: boolean;
  check(): Promise<ProviderCheck>;
  quote(symbol: string): Promise<MarketQuote>;
}

export class MarketDataError extends Error {
  constructor(message: string, readonly status = 424) {
    super(message);
  }
}

type Fetch = typeof fetch;
interface Options {
  fetchImpl?: Fetch;
  now?: () => Date;
}

export class NoMarketData implements MarketDataProvider {
  readonly id = 'none';
  readonly label = 'Geen marktdata';
  readonly configured = false;
  async check(): Promise<ProviderCheck> {
    return { state: 'not_configured', id: this.id, detail: 'Geen marktdata verbonden. Kies een officiële bron met MARKET_DATA_PROVIDER in .env (alphavantage of kraken).' };
  }
  async quote(): Promise<MarketQuote> {
    throw new MarketDataError('Geen marktdata verbonden. Kies eerst een officiële bron (MARKET_DATA_PROVIDER in .env).', 409);
  }
}

/** Stocks, ETFs and more through Alpha Vantage (GLOBAL_QUOTE). Prices are from the last trading day. */
export class AlphaVantageMarketData implements MarketDataProvider {
  readonly id = 'alphavantage';
  readonly label = 'Alpha Vantage';
  readonly configured = true;
  private readonly fetchImpl: Fetch;
  private readonly now: () => Date;
  constructor(private readonly apiKey: string, options: Options = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? (() => new Date());
  }
  async check(): Promise<ProviderCheck> {
    // A check must not use the (small, free) daily request allowance: only report what is set.
    return { state: 'connected', id: this.id, detail: 'Alpha Vantage ingesteld (alleen lezen, koersen van de laatste handelsdag). De sleutel wordt pas gebruikt als je een koers opvraagt.' };
  }
  async quote(symbol: string): Promise<MarketQuote> {
    const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(this.apiKey)}`;
    let body: Record<string, unknown>;
    try {
      const res = await this.fetchImpl(url, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new MarketDataError(`Alpha Vantage gaf HTTP ${res.status}.`);
      body = (await res.json()) as Record<string, unknown>;
    } catch (err) {
      if (err instanceof MarketDataError) throw err;
      throw new MarketDataError('Alpha Vantage is niet bereikbaar.');
    }
    if (typeof body.Note === 'string' || typeof body.Information === 'string') throw new MarketDataError('Alpha Vantage: het gratis maximum aan aanvragen is bereikt. Probeer het later opnieuw.', 429);
    if (typeof body['Error Message'] === 'string') throw new MarketDataError(`Alpha Vantage kent het symbool "${symbol}" niet.`, 404);
    const q = body['Global Quote'] as Record<string, string> | undefined;
    const price = Number(q?.['05. price']);
    if (!q || !Number.isFinite(price) || price <= 0) throw new MarketDataError(`Geen koers gevonden voor "${symbol}" bij Alpha Vantage.`, 404);
    return {
      symbol: q['01. symbol'] ?? symbol,
      price,
      asOf: q['07. latest trading day'] ?? this.now().toISOString().slice(0, 10),
      source: 'Alpha Vantage (laatste handelsdag)',
      delayed: true,
      origin: 'external',
      fetchedAt: this.now().toISOString(),
    };
  }
}

/** Crypto prices from Kraken's public ticker (no key, no account). The last trade price. */
export class KrakenMarketData implements MarketDataProvider {
  readonly id = 'kraken';
  readonly label = 'Kraken (publiek)';
  readonly configured = true;
  private readonly fetchImpl: Fetch;
  private readonly now: () => Date;
  constructor(options: Options = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? (() => new Date());
  }
  async check(): Promise<ProviderCheck> {
    return { state: 'connected', id: this.id, detail: 'Kraken publieke koersen (alleen lezen, geen account of sleutel). Gebruik paren zoals XBTEUR of ETHEUR.' };
  }
  async quote(symbol: string): Promise<MarketQuote> {
    const pair = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let body: { error?: string[]; result?: Record<string, { c?: [string, string] }> };
    try {
      const res = await this.fetchImpl(`https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(pair)}`, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new MarketDataError(`Kraken gaf HTTP ${res.status}.`);
      body = (await res.json()) as typeof body;
    } catch (err) {
      if (err instanceof MarketDataError) throw err;
      throw new MarketDataError('Kraken is niet bereikbaar.');
    }
    if (body.error?.length) throw new MarketDataError(/Unknown asset pair/i.test(body.error.join(' ')) ? `Kraken kent het paar "${pair}" niet (bijvoorbeeld XBTEUR of ETHEUR).` : `Kraken: ${body.error.join(', ')}`, 404);
    const [key, t] = Object.entries(body.result ?? {})[0] ?? [];
    const price = Number(t?.c?.[0]);
    if (!key || !Number.isFinite(price) || price <= 0) throw new MarketDataError(`Geen koers gevonden voor "${pair}" bij Kraken.`, 404);
    const now = this.now().toISOString();
    return { symbol: pair, price, currency: /EUR$/.test(pair) ? 'EUR' : /USD$/.test(pair) ? 'USD' : undefined, asOf: now, source: 'Kraken (laatste transactie)', delayed: false, origin: 'external', fetchedAt: now };
  }
}

/** Demo Mode only: fixed example prices, labelled DEMO DATA. */
export class DemoMarketData implements MarketDataProvider {
  readonly id = 'demo';
  readonly label = 'DEMO DATA';
  readonly configured = true;
  constructor(private readonly now: () => Date = () => new Date()) {}
  async check(): Promise<ProviderCheck> {
    return { state: 'demo', id: this.id, detail: 'DEMO DATA: vaste voorbeeldkoersen, geen echte markt.' };
  }
  async quote(symbol: string): Promise<MarketQuote> {
    const s = symbol.toUpperCase();
    const price = 50 + ([...s].reduce((n, c) => n + c.charCodeAt(0), 0) % 200);
    const now = this.now().toISOString();
    return { symbol: s, price, asOf: now, source: 'DEMO DATA (voorbeeldkoers)', delayed: false, origin: 'demo', fetchedAt: now };
  }
}

/** MARKET_DATA_PROVIDER = none (default) | alphavantage (needs MARKET_DATA_API_KEY) | kraken. */
export function createMarketData(env: Record<string, string | undefined>, mode: 'demo' | 'live', now?: () => Date): MarketDataProvider {
  if (mode === 'demo') return new DemoMarketData(now);
  switch ((env.MARKET_DATA_PROVIDER || 'none').toLowerCase()) {
    case 'alphavantage':
      return env.MARKET_DATA_API_KEY ? new AlphaVantageMarketData(env.MARKET_DATA_API_KEY, { now }) : new NoMarketData();
    case 'kraken':
      return new KrakenMarketData({ now });
    case 'none':
      return new NoMarketData();
    default:
      throw new Error(`Unknown MARKET_DATA_PROVIDER "${env.MARKET_DATA_PROVIDER}". Use "none", "alphavantage" or "kraken".`);
  }
}
