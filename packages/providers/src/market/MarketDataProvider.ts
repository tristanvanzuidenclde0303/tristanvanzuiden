import type { Candle, DataOrigin, ProviderCheck } from '@sbos/types';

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

/** Price with bid, ask and volume: what the bot needs to judge spread and liquidity. */
export interface MarketSnapshot extends MarketQuote {
  bid: number;
  ask: number;
  /** Traded in the last 24 hours, in the quote currency. */
  volume24h: number;
  changePct?: number;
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
  /** Only sources with live prices and history have these two; the bot cannot watch without them. */
  snapshot?(symbol: string): Promise<MarketSnapshot>;
  /** Finished candles, oldest first. */
  candles?(symbol: string, minutes: number): Promise<Candle[]>;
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
  private async get<T>(path: string, pair: string): Promise<[string, T]> {
    let body: { error?: string[]; result?: Record<string, T> };
    try {
      const res = await this.fetchImpl(`https://api.kraken.com/0/public/${path}${TOKENIZED[pair] ? '&asset_class=tokenized_asset' : ''}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new MarketDataError(`Kraken gaf HTTP ${res.status}.`);
      body = (await res.json()) as typeof body;
    } catch (err) {
      if (err instanceof MarketDataError) throw err;
      throw new MarketDataError('Kraken is niet bereikbaar.');
    }
    if (body.error?.length) throw new MarketDataError(/Unknown asset pair/i.test(body.error.join(' ')) ? `Kraken kent het paar "${pair}" niet (bijvoorbeeld XBTEUR of ETHEUR).` : `Kraken: ${body.error.join(', ')}`, 404);
    const found = Object.entries(body.result ?? {}).find(([k]) => k !== 'last');
    if (!found) throw new MarketDataError(`Geen koers gevonden voor "${pair}" bij Kraken.`, 404);
    return found;
  }

  async quote(symbol: string): Promise<MarketQuote> {
    const { bid: _bid, ask: _ask, volume24h: _volume, changePct: _change, ...quote } = await this.snapshot(symbol);
    return quote;
  }

  async snapshot(symbol: string): Promise<MarketSnapshot> {
    const pair = pairOf(symbol);
    const [, t] = await this.get<{ a?: string[]; b?: string[]; c?: string[]; v?: string[]; p?: string[]; o?: string }>(`Ticker?pair=${encodeURIComponent(TOKENIZED[pair] ?? pair)}`, pair);
    const price = Number(t?.c?.[0]);
    if (!Number.isFinite(price) || price <= 0) throw new MarketDataError(`Geen koers gevonden voor "${pair}" bij Kraken.`, 404);
    const open = Number(t.o);
    const now = this.now().toISOString();
    return {
      symbol: pair,
      price,
      bid: Number(t.b?.[0]) || price,
      ask: Number(t.a?.[0]) || price,
      volume24h: (Number(t.v?.[1]) || 0) * (Number(t.p?.[1]) || price),
      changePct: open > 0 ? (price / open - 1) * 100 : undefined,
      currency: /EUR$/.test(pair) ? 'EUR' : /USD$/.test(pair) ? 'USD' : undefined,
      asOf: now,
      source: 'Kraken (laatste transactie)',
      delayed: false,
      origin: 'external',
      fetchedAt: now,
    };
  }

  async candles(symbol: string, minutes: number): Promise<Candle[]> {
    const pair = pairOf(symbol);
    const [, rows] = await this.get<[number, string, string, string, string, string, string, number][]>(`OHLC?pair=${encodeURIComponent(TOKENIZED[pair] ?? pair)}&interval=${minutes}`, pair);
    if (!Array.isArray(rows)) throw new MarketDataError(`Geen historie gevonden voor "${pair}" bij Kraken.`, 404);
    return finished(
      rows.map((r) => ({ time: new Date(r[0] * 1000).toISOString(), open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[6] })),
      minutes,
      this.now(),
    );
  }
}

/** Kraken keeps tokens that follow a fund in their own class, with a lower-case x in the name. */
const TOKENIZED: Record<string, string> = { QQQXUSD: 'QQQxUSD' };
const pairOf = (symbol: string) => symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** The running candle still changes, so it never counts. Broken rows are left out. */
const finished = (list: Candle[], minutes: number, now: Date) =>
  list.filter((c) => [c.open, c.high, c.low, c.close].every((n) => Number.isFinite(n) && n > 0) && Date.parse(c.time) + minutes * 60_000 <= now.getTime());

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

  /** A made-up but steady price line: slow waves with a bit of noise. */
  private line(symbol: string, at: number): number {
    const seed = [...symbol.toUpperCase()].reduce((n, c) => n + c.charCodeAt(0), 0);
    const day = at / 86_400_000 + seed;
    const noise = Math.sin(day * 97.3) * Math.sin(day * 41.7);
    return (50 + (seed % 200)) * (1 + 0.14 * Math.sin(day / 9) + 0.05 * Math.sin(day / 1.7) + 0.01 * noise);
  }
  async snapshot(symbol: string): Promise<MarketSnapshot> {
    const at = this.now().getTime();
    const price = this.line(symbol, at);
    return { ...(await this.quote(symbol)), price, bid: price * 0.9998, ask: price * 1.0002, volume24h: 25_000_000, changePct: (price / this.line(symbol, at - 86_400_000) - 1) * 100 };
  }
  async candles(symbol: string, minutes: number): Promise<Candle[]> {
    const step = minutes * 60_000;
    const end = Math.floor(this.now().getTime() / step) * step;
    return Array.from({ length: 720 }, (_, i) => {
      const t = end - (720 - i) * step;
      const [open, mid, close] = [0, 0.5, 1].map((f) => this.line(symbol, t + step * f));
      return { time: new Date(t).toISOString(), open, close, high: Math.max(open, mid, close) * 1.002, low: Math.min(open, mid, close) * 0.998, volume: 100 * (1 + 0.6 * Math.abs(Math.sin(t / step))) };
    });
  }
}

/** Your source from .env, or Kraken's free public prices once you switch them on in Trading Lab. */
export class SwitchableMarketData implements MarketDataProvider {
  constructor(private readonly main: MarketDataProvider, private readonly free: MarketDataProvider, private readonly on: () => boolean) {}
  private get active(): MarketDataProvider {
    return !this.main.configured && this.on() ? this.free : this.main;
  }
  get id() {
    return this.active.id;
  }
  get label() {
    return this.active.label;
  }
  get configured() {
    return this.active.configured;
  }
  check() {
    return this.active.check();
  }
  quote(symbol: string) {
    return this.active.quote(symbol);
  }
  /** The source for the bot: it needs live prices and history, which not every source has. */
  get live(): MarketDataProvider | undefined {
    return this.main.candles ? this.main : this.on() ? this.free : undefined;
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
