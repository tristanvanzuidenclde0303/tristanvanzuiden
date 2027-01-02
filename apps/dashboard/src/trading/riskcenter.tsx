import { useState, type FormEvent } from 'react';
import { LIVE_TRADING_CONDITIONS, type BacktestResult, type LiveCondition } from '@sbos/types';
import { Button, Chip, ErrorState, LoadingState, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';
import { money } from './panels';

/** Instruments you follow. Prices only from the official read-only source, and only when you ask. */
export function WatchlistPanel({ marketConfigured }: { marketConfigured: boolean }) {
  const list = useApi(() => api.watchlist(), []);
  const add = useAction(api.addWatch);
  const remove = useAction(async (id: string) => (await api.removeWatch(id), list.reload()));
  const quotes = useAction(api.watchQuotes);
  const [quoteData, setQuoteData] = useState<Awaited<ReturnType<typeof api.watchQuotes>>>();
  const [symbol, setSymbol] = useState('');
  const onAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (symbol.trim() && (await add.run({ symbol: symbol.trim() }))) (setSymbol(''), list.reload());
  };
  const bySymbol = new Map((quoteData?.items ?? []).map((i) => [i.symbol, i]));
  return (
    <Panel label="alleen lezen" title="Watchlist">
      <form className="inline-actions" onSubmit={(e) => void onAdd(e)}>
        <label className="sr-only" htmlFor="watch-symbol">
          Symbool
        </label>
        <input id="watch-symbol" className="ui-input ui-input--inline" placeholder="bijv. AAPL of XBTEUR" value={symbol} maxLength={30} onChange={(e) => setSymbol(e.target.value)} />
        <Button type="submit" disabled={add.busy || !symbol.trim()}>
          Volgen
        </Button>
        <Button onClick={async () => setQuoteData((await quotes.run()) ?? quoteData)} disabled={quotes.busy || !marketConfigured || !list.data?.length} title={marketConfigured ? undefined : 'Geen marktdata verbonden'}>
          Koersen ophalen
        </Button>
      </form>
      {!marketConfigured && <p className="small muted">Geen marktdata verbonden: je ziet hier geen koersen tot je een officiële bron instelt.</p>}
      {add.error && <ErrorState error={add.error} />}
      {quotes.error && <ErrorState error={quotes.error} />}
      {list.loading && !list.data && <LoadingState />}
      {list.data?.length === 0 && <p className="muted small">Nog niets op je watchlist.</p>}
      <ul className="watch">
        {list.data?.map((w) => {
          const q = bySymbol.get(w.symbol);
          return (
            <li key={w.id} className="watch__row">
              <strong>{w.symbol}</strong>
              {q?.quote ? (
                <span className="small">
                  {q.quote.price.toLocaleString('nl-NL')} {q.quote.currency ?? ''} · {q.quote.source} · stand {q.quote.asOf}
                  {q.quote.delayed && ' · vertraagd'}
                  {q.quote.origin === 'demo' && <Chip tone="amber">DEMO DATA</Chip>}
                </span>
              ) : q?.error ? (
                <span className="small tone-danger">{q.error}</span>
              ) : (
                <span className="small muted">geen koers opgehaald</span>
              )}
              <Button small aria-label={`${w.symbol} niet meer volgen`} onClick={() => void remove.run(w.id)}>
                ✕
              </Button>
            </li>
          );
        })}
      </ul>
      {quoteData && <p className="small muted">Bron: {quoteData.source} · opgehaald {formatDate(new Date().toISOString())}</p>}
    </Panel>
  );
}

/** Today on paper, in a few numbers, with what is missing. */
export function DailyReportPanel({ currency, version }: { currency: string; version: string }) {
  const r = useApi(() => api.tradingReport(), [version]);
  const d = r.data;
  return (
    <Panel label="paper · nepgeld" title="Dagrapport zelf oefenen">
      {r.loading && !d && <LoadingState />}
      {r.error && <ErrorState error={r.error} onRetry={r.reload} />}
      {d && (
        <div className="stack-s">
          <div className="chips">
            <Chip tone="violet">paper</Chip>
            <Chip>live trading uit</Chip>
            {d.killSwitch && <Chip tone="rose">kill switch aan</Chip>}
            <Chip tone={d.market.configured ? 'nav' : 'amber'}>{d.market.configured ? `marktdata: ${d.market.label}` : 'geen marktdata'}</Chip>
          </div>
          <dl className="report-grid">
            <div>
              <dt>Geopend</dt>
              <dd>{d.opened}</dd>
            </div>
            <div>
              <dt>Gesloten</dt>
              <dd>{d.closed}</dd>
            </div>
            <div>
              <dt>Resultaat vandaag</dt>
              <dd className={d.realisedPnl > 0 ? 'tone-ok' : d.realisedPnl < 0 ? 'tone-danger' : ''}>{money(d.realisedPnl, currency)}</dd>
            </div>
            <div>
              <dt>Open posities</dt>
              <dd>{d.openPositions}</dd>
            </div>
            <div>
              <dt>Geweigerd</dt>
              <dd>{d.blocked}</dd>
            </div>
            <div>
              <dt>Alerts</dt>
              <dd>{d.alertsTriggered}</dd>
            </div>
          </dl>
          {d.market.lastQuoteAt && <p className="small muted">Laatste koers opgehaald {formatDate(d.market.lastQuoteAt)}</p>}
          <Facts title="Ontbreekt" items={d.missing} tone="amber" />
          <Facts title="Aannames" items={d.assumptions} />
          <Facts title="Onzekerheden" items={d.uncertainties} />
        </div>
      )}
    </Panel>
  );
}

/** Replays your own trades under your current policy. No market data, no forecast. */
export function BacktestPanel({ currency, strategies }: { currency: string; strategies: string[] }) {
  const run = useAction(api.tradingBacktest);
  const [result, setResult] = useState<BacktestResult>();
  const onRun = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? '').trim() || undefined;
    void run.run({ strategy: v('strategy'), from: v('from'), to: v('to'), kind: (v('kind') as 'paper' | 'past' | 'all') ?? 'all' }).then((r) => r && setResult(r));
  };
  return (
    <Panel label="jouw eigen trades" title="Backtest op je beleid">
      <p className="small muted">Wat als je huidige risicobeleid toen al gold? Geen historische marktdata en geen voorspelling.</p>
      <form className="backtest-form" onSubmit={onRun}>
        <label className="small">
          Strategie
          <select className="ui-input" name="strategy" defaultValue="">
            <option value="">Alle</option>
            {strategies.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="small">
          Soort
          <select className="ui-input" name="kind" defaultValue="all">
            <option value="all">Alles</option>
            <option value="paper">Paper</option>
            <option value="past">Eerdere trades</option>
          </select>
        </label>
        <label className="small">
          Van
          <input className="ui-input" type="date" name="from" />
        </label>
        <label className="small">
          Tot
          <input className="ui-input" type="date" name="to" />
        </label>
        <Button type="submit" variant="primary" disabled={run.busy}>
          Backtest draaien
        </Button>
      </form>
      {run.error && <ErrorState error={run.error} />}
      {result && <BacktestView r={result} currency={currency} />}
    </Panel>
  );
}

function BacktestView({ r, currency }: { r: BacktestResult; currency: string }) {
  return (
    <div className="stack-s" aria-live="polite">
      <dl className="report-grid">
        <div>
          <dt>Echt</dt>
          <dd>
            {r.actual.count} trades · {money(r.actual.pnl, currency)}
          </dd>
        </div>
        <div>
          <dt>Met je beleid</dt>
          <dd>
            {r.underPolicy.count} trades · {money(r.underPolicy.pnl, currency)}
          </dd>
        </div>
        <div>
          <dt>Geweigerd</dt>
          <dd>{r.underPolicy.blocked}</dd>
        </div>
      </dl>
      {r.trades.some((t) => t.blocks.length) && (
        <ul className="plain-list small">
          {r.trades
            .filter((t) => t.blocks.length)
            .slice(0, 20)
            .map((t) => (
              <li key={t.id}>
                <strong>{t.instrument}</strong> {t.openedAt.slice(0, 10)} {t.pnl !== undefined && `(${money(t.pnl, currency)})`}: {t.blocks.join(', ')}
              </li>
            ))}
        </ul>
      )}
      <Facts title="Ontbreekt" items={r.missing} tone="amber" />
      <Facts title="Aannames" items={r.assumptions} />
    </div>
  );
}

/** Live trading is off and has no adapter. This only lists what would have to be true first. */
/** Live trading stays off. The checklist shows, from real state, what would have to be true before a broker adapter is even built. */
export function LiveTradingPanel({ conditions }: { conditions?: LiveCondition[] }) {
  const met = conditions?.filter((c) => c.met).length ?? 0;
  return (
    <Panel label="uit · geen broker" title="Live trading">
      <p className="small">
        <Chip>uit</Chip> Er is geen koppeling met een broker en die wordt niet automatisch gemaakt. Trading Lab plaatst geen echte orders en verplaatst geen geld.
      </p>
      {conditions && (
        <section aria-label="Voorwaarden voor een broker-koppeling">
          <p className="small muted">
            Voorwaarden voor een broker-koppeling: {met} van {conditions.length} gehaald. Pas als alles gehaald is, kan er over een koppeling gepraat worden.
          </p>
          <ul className="plain-list live-checklist">
            {conditions.map((c) => (
              <li key={c.label} className={c.met ? 'is-met' : 'is-open'}>
                <span className="live-checklist__mark" aria-hidden="true">
                  {c.met ? '✓' : '○'}
                </span>
                <span>
                  <strong>{c.label}</strong>
                  <span className="sr-only">{c.met ? ': gehaald' : ': nog niet'}</span>
                  <span className="small muted block">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <details className="section-head__more">
        <summary>Daarnaast nodig</summary>
        <ul className="plain-list small">
          {LIVE_TRADING_CONDITIONS.map((c) => (
            <li key={c}>☐ {c}</li>
          ))}
        </ul>
      </details>
    </Panel>
  );
}

function Facts({ title, items, tone }: { title: string; items: string[]; tone?: 'amber' }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className={`facts__title ${tone === 'amber' ? 'tone-activity' : ''}`}>{title}</h4>
      <ul className="plain-list small">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}
