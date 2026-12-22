import { useEffect, useState, type FormEvent } from 'react';
import type { AlertKind, KillSwitch, PriceAlert, RiskAlert, RiskPolicy, TradingLogEntry } from '@sbos/types';
import { Button, Chip, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api, type MarketQuoteView } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';

/** Fired when the kill switch changes, so the status bar and Trading Lab agree at once. */
export const KILL_CHANGED = 'sbos:kill-changed';

const nf = (n: number | undefined, d = 2) => (n === undefined ? '—' : n.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }));

/** One button that stops every trading action at once. Only you can switch it off again, by typing HERVAT. */
export function KillSwitchPanel({ kill, onChanged }: { kill: KillSwitch; onChanged: () => void }) {
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const set = useAction((body: Parameters<typeof api.setKillSwitch>[0]) => api.setKillSwitch(body));
  const done = () => {
    setConfirm('');
    setReason('');
    window.dispatchEvent(new Event(KILL_CHANGED));
    onChanged();
  };
  return (
    <section className={`kill ${kill.on ? 'kill--on' : ''}`} aria-labelledby="kill-title">
      <div>
        <h2 id="kill-title" className="kill__title">
          Kill switch {kill.on ? 'staat AAN' : 'staat uit'}
        </h2>
        <p className="small">
          {kill.on
            ? `Sinds ${formatDate(kill.at)}${kill.reason ? ` · ${kill.reason}` : ''}. Geen nieuwe trades en geen analyses tot jij hem uitzet. De bot blijft kijken, schrijft alles op en bewaakt de stops van lopende paper trades.`
            : 'Stopt meteen alle trading-acties, ook paper trading en analyses. Uitzetten kan alleen met bevestiging.'}
        </p>
      </div>
      {kill.on ? (
        <form
          className="inline-actions"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await set.run({ on: false, confirm: confirm.trim() })) done();
          }}
        >
          <label className="small">
            Typ HERVAT om uit te zetten{' '}
            <input className="ui-input ui-input--inline" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </label>
          <Button type="submit" disabled={set.busy || confirm.trim() !== 'HERVAT'}>
            Kill switch uitzetten
          </Button>
        </form>
      ) : (
        <form
          className="inline-actions"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await set.run({ on: true, reason: reason.trim() || undefined })) done();
          }}
        >
          <label className="sr-only" htmlFor="kill-reason">
            Reden (optioneel)
          </label>
          <input id="kill-reason" className="ui-input ui-input--inline" placeholder="Reden (optioneel)" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
          <Button type="submit" variant="danger" disabled={set.busy}>
            STOP ALLE TRADING
          </Button>
        </form>
      )}
      {set.error && <ErrorState error={set.error} />}
    </section>
  );
}

const ALERT_TONE: Record<RiskAlert['level'], 'rose' | 'amber' | 'cyan'> = { error: 'rose', warning: 'amber', info: 'cyan' };

export function RiskAlerts({ alerts }: { alerts: RiskAlert[] }) {
  if (!alerts.length) return null;
  return (
    <ul className="plain-list risk-alerts" aria-label="Risicomeldingen">
      {alerts.map((a, i) => (
        <li key={i}>
          <Chip tone={ALERT_TONE[a.level]}>{a.level === 'error' ? 'stop' : a.level === 'warning' ? 'let op' : 'info'}</Chip> {a.text}
        </li>
      ))}
    </ul>
  );
}

const optNum = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

/** Your hard limits. The server refuses any paper trade that breaks one, and logs it. */
export function RiskPolicyPanel({ policy, lossToday, lossThisWeek = 0, tradesToday = 0, currency, onSaved }: { policy: RiskPolicy; lossToday: number; lossThisWeek?: number; tradesToday?: number; currency: string; onSaved: () => void }) {
  const [f, setF] = useState(() => toForm(policy));
  const [saved, setSaved] = useState(false);
  const save = useAction((p: Parameters<typeof api.setRiskPolicy>[0]) => api.setRiskPolicy(p));
  useEffect(() => setF(toForm(policy)), [policy.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const field = (k: keyof ReturnType<typeof toForm>) => ({ value: f[k] as string, onChange: (e: { target: { value: string } }) => (setSaved(false), setF({ ...f, [k]: e.target.value })) });
  const values = {
    maxPositionPct: Number(f.maxPositionPct.replace(',', '.')),
    maxPositionAmount: optNum(f.maxPositionAmount),
    maxRiskPct: Number(f.maxRiskPct.replace(',', '.')),
    dailyLossLimit: optNum(f.dailyLossLimit),
    maxOpenPositions: Number(f.maxOpenPositions),
    allowedInstruments: f.allowed
      .split(/[,\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
    requireStop: f.requireStop,
    weeklyLossLimit: optNum(f.weeklyLossLimit),
    maxTradesPerDay: optNum(f.maxTradesPerDay),
    tradingHours: f.hoursOn ? { start: f.hoursStart, end: f.hoursEnd, weekdaysOnly: f.weekdaysOnly } : null,
  };
  const invalid =
    !(values.maxPositionPct > 0 && values.maxPositionPct <= 100) ||
    !(values.maxRiskPct > 0 && values.maxRiskPct <= 100) ||
    !(Number.isInteger(values.maxOpenPositions) && values.maxOpenPositions >= 1) ||
    (values.maxPositionAmount !== null && !(values.maxPositionAmount > 0)) ||
    (values.dailyLossLimit !== null && !(values.dailyLossLimit > 0)) ||
    (values.weeklyLossLimit !== null && !(values.weeklyLossLimit > 0)) ||
    (values.maxTradesPerDay !== null && !(Number.isInteger(values.maxTradesPerDay) && values.maxTradesPerDay >= 1)) ||
    (f.hoursOn && (!f.hoursStart || !f.hoursEnd || f.hoursStart === f.hoursEnd));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    if (await save.run(values)) (setSaved(true), onSaved());
  };
  return (
    <Panel label="hard afgedwongen" title="Risicobeleid voor zelf oefenen">
      <form className="limits" onSubmit={(e) => void submit(e)}>
        <label className="small">
          Maximale positie (% van je nepkapitaal)
          <input className="ui-input" inputMode="decimal" {...field('maxPositionPct')} />
        </label>
        <label className="small">
          Maximale positie in {currency} (leeg = geen)
          <input className="ui-input" inputMode="decimal" {...field('maxPositionAmount')} />
        </label>
        <label className="small">
          Maximaal risico per trade, instap tot stop (% van kapitaal)
          <input className="ui-input" inputMode="decimal" {...field('maxRiskPct')} />
        </label>
        <label className="small">
          Dagverlieslimiet in {currency} (leeg = geen) · vandaag {nf(lossToday)} verlies
          <input className="ui-input" inputMode="decimal" {...field('dailyLossLimit')} />
        </label>
        <label className="small">
          Weekverlieslimiet in {currency} (leeg = geen) · deze week {nf(lossThisWeek)} verlies
          <input className="ui-input" inputMode="decimal" {...field('weeklyLossLimit')} />
        </label>
        <label className="small">
          Maximaal aantal nieuwe trades per dag (leeg = geen) · vandaag {tradesToday}
          <input className="ui-input" type="number" min={1} max={1000} {...field('maxTradesPerDay')} />
        </label>
        <fieldset className="hours">
          <legend className="small">
            <label className="check">
              <input type="checkbox" checked={f.hoursOn} onChange={(e) => (setSaved(false), setF({ ...f, hoursOn: e.target.checked }))} /> Alleen handelen binnen vaste tijden
            </label>
          </legend>
          {f.hoursOn && (
            <div className="hours__row">
              <label className="small">
                Van
                <input className="ui-input" type="time" {...field('hoursStart')} />
              </label>
              <label className="small">
                Tot
                <input className="ui-input" type="time" {...field('hoursEnd')} />
              </label>
              <label className="small check">
                <input type="checkbox" checked={f.weekdaysOnly} onChange={(e) => (setSaved(false), setF({ ...f, weekdaysOnly: e.target.checked }))} /> Alleen werkdagen
              </label>
            </div>
          )}
        </fieldset>
        <label className="small">
          Maximaal aantal open posities
          <input className="ui-input" type="number" min={1} max={100} {...field('maxOpenPositions')} />
        </label>
        <label className="small">
          Toegestane instrumenten (komma’s; leeg = alle)
          <input className="ui-input" placeholder="bijv. AAPL, MSFT, XBTEUR" {...field('allowed')} />
        </label>
        <label className="small check">
          <input type="checkbox" checked={f.requireStop} onChange={(e) => (setSaved(false), setF({ ...f, requireStop: e.target.checked }))} /> Elke paper trade moet een stop hebben
        </label>
        <div className="inline-actions">
          <Button type="submit" variant="primary" disabled={save.busy || invalid}>
            Opslaan
          </Button>
          {saved && (
            <span className="small sig-text--teal" role="status">
              Opgeslagen
            </span>
          )}
        </div>
        {invalid && <p className="small sig-text--rose">Controleer de getallen: percentages tussen 0 en 100, minstens 1 open positie, en een begin- en eindtijd die verschillen.</p>}
        {save.error && <ErrorState error={save.error} />}
      </form>
    </Panel>
  );
}

function toForm(p: RiskPolicy) {
  return {
    maxPositionPct: String(p.maxPositionPct),
    maxPositionAmount: p.maxPositionAmount?.toString() ?? '',
    maxRiskPct: String(p.maxRiskPct),
    dailyLossLimit: p.dailyLossLimit?.toString() ?? '',
    maxOpenPositions: String(p.maxOpenPositions),
    allowed: p.allowedInstruments.join(', '),
    requireStop: p.requireStop,
    weeklyLossLimit: p.weeklyLossLimit?.toString() ?? '',
    maxTradesPerDay: p.maxTradesPerDay?.toString() ?? '',
    hoursOn: !!p.tradingHours,
    hoursStart: p.tradingHours?.start ?? '09:00',
    hoursEnd: p.tradingHours?.end ?? '17:30',
    weekdaysOnly: p.tradingHours?.weekdaysOnly ?? true,
  };
}

export function QuoteView({ q }: { q: MarketQuoteView }) {
  return (
    <span className="quote">
      <strong className="mono">{q.symbol}</strong> <strong>{nf(q.price, q.price < 10 ? 4 : 2)}</strong>
      {q.currency ? ` ${q.currency}` : ''} <OriginBadge origin={q.origin} detail={q.source} />{' '}
      <span className="small muted">
        {q.source} · {q.delayed ? `koers van ${q.asOf}` : formatDate(q.asOf)}
      </span>
    </span>
  );
}

/** Read-only market data: status, one quote at a time, and price alerts. Checked only while this page is open. */
export function MarketPanel({ market }: { market: { configured: boolean; label: string; check: { state: string; detail: string } } }) {
  const [symbol, setSymbol] = useState('');
  const [quote, setQuote] = useState<MarketQuoteView>();
  const get = useAction((s: string) => api.quote(s));
  return (
    <Panel label="alleen lezen" title="Marktdata">
      <p className="small">
        <Chip tone={market.configured ? (market.check.state === 'error' ? 'rose' : 'mint') : 'neutral'}>{market.configured ? market.label : 'geen marktdata verbonden'}</Chip> <span className="muted">{market.check.detail}</span>
      </p>
      {market.configured && (
        <form
          className="inline-actions"
          onSubmit={async (e) => {
            e.preventDefault();
            const q = await get.run(symbol.trim());
            if (q) setQuote(q);
          }}
        >
          <label className="sr-only" htmlFor="quote-symbol">
            Symbool
          </label>
          <input id="quote-symbol" className="ui-input ui-input--inline" placeholder="bijv. AAPL of XBTEUR" value={symbol} maxLength={30} onChange={(e) => setSymbol(e.target.value)} />
          <Button type="submit" disabled={get.busy || !symbol.trim()}>
            Koers lezen
          </Button>
        </form>
      )}
      {quote && (
        <p role="status">
          <QuoteView q={quote} />
        </p>
      )}
      {get.error && <ErrorState error={get.error} />}
      <Alerts configured={market.configured} />
    </Panel>
  );
}

function Alerts({ configured }: { configured: boolean }) {
  const alerts = useApi(() => api.priceAlerts(), []);
  const [instrument, setInstrument] = useState('');
  const [kind, setKind] = useState<AlertKind>('price_above');
  const [price, setPrice] = useState('');
  const create = useAction((a: Parameters<typeof api.createPriceAlert>[0]) => api.createPriceAlert(a));
  const check = useAction(() => api.checkPriceAlerts());
  const [result, setResult] = useState<string>();
  const act = useAction(async (id: string, what: 'dismiss' | 'delete') => (what === 'dismiss' ? api.dismissPriceAlert(id) : api.deletePriceAlert(id)));
  const active = (Array.isArray(alerts.data) ? alerts.data : []).filter((a) => a.status === 'active').length;

  // While this page is open: check active alerts once a minute. Never in the background.
  useEffect(() => {
    if (!configured || !active) return;
    const id = window.setInterval(() => void check.run().then((r) => r && alerts.reload()), 60_000);
    return () => window.clearInterval(id);
  }, [configured, active]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack-s alerts">
      <h3 className="small">Prijsalerts</h3>
      {!configured ? (
        <p className="small muted">Geen marktdata verbonden: prijsalerts werken pas met een officiële bron.</p>
      ) : (
        <>
          <form
            className="inline-actions"
            onSubmit={async (e) => {
              e.preventDefault();
              const p = Number(price.replace(',', '.'));
              if (instrument.trim() && p > 0 && (await create.run({ instrument: instrument.trim(), kind, price: p }))) {
                setPrice('');
                alerts.reload();
              }
            }}
          >
            <input className="ui-input ui-input--inline" aria-label="Instrument" placeholder="Symbool" value={instrument} maxLength={30} onChange={(e) => setInstrument(e.target.value)} />
            <select className="ui-select" aria-label="Soort alert" value={kind} onChange={(e) => setKind(e.target.value as AlertKind)}>
              <option value="price_above">stijgt tot of boven</option>
              <option value="price_below">daalt tot of onder</option>
            </select>
            <input className="ui-input ui-input--inline" aria-label="Prijs" inputMode="decimal" placeholder="Prijs" value={price} onChange={(e) => setPrice(e.target.value)} />
            <Button type="submit" disabled={create.busy || !instrument.trim() || !(Number(price.replace(',', '.')) > 0)}>
              Alert toevoegen
            </Button>
            <Button
              disabled={check.busy || !active}
              onClick={async () => {
                const r = await check.run();
                if (r) {
                  setResult(`${r.checked} ${r.checked === 1 ? 'instrument' : 'instrumenten'} gecontroleerd, ${r.triggered.length} afgegaan.${r.errors.length ? ` ${r.errors.join(' ')}` : ''}`);
                  alerts.reload();
                }
              }}
            >
              Nu controleren
            </Button>
          </form>
          <p className="small muted">Alerts worden alleen gecontroleerd als je op "Nu controleren" klikt, of elke minuut zolang deze pagina open is. Staat monitoring aan, dan kijkt de bot ook.</p>
        </>
      )}
      {result && (
        <p className="small" role="status">
          {result}
        </p>
      )}
      {(create.error || check.error || act.error) && <ErrorState error={(create.error ?? check.error ?? act.error)!} />}
      {alerts.loading && !alerts.data && <LoadingState />}
      {Array.isArray(alerts.data) && alerts.data.length > 0 && (
        <ul className="plain-list alert-list">
          {alerts.data.map((a: PriceAlert) => (
            <li key={a.id} className={`alert-row alert-row--${a.status}`}>
              <span>
                <strong className="mono">{a.instrument}</strong> {a.kind === 'price_above' ? '≥' : '≤'} {nf(a.price)}{' '}
                <Chip tone={a.status === 'triggered' ? 'amber' : a.status === 'active' ? 'cyan' : 'neutral'}>{a.status === 'triggered' ? 'afgegaan' : a.status === 'active' ? 'actief' : 'gesloten'}</Chip>
                {a.triggeredBy && (
                  <span className="small muted">
                    {' '}
                    op {nf(a.triggeredBy.price)} · {a.triggeredBy.source} · {a.triggeredBy.asOf.length > 10 ? formatDate(a.triggeredBy.asOf) : a.triggeredBy.asOf}
                  </span>
                )}
                {!a.triggeredBy && a.lastChecked && (
                  <span className="small muted">
                    {' '}
                    laatst {nf(a.lastChecked.price)} ({formatDate(a.lastChecked.at)})
                  </span>
                )}
              </span>
              <span className="inline-actions">
                {a.status === 'triggered' && (
                  <Button small onClick={async () => (await act.run(a.id, 'dismiss')) && alerts.reload()}>
                    Gezien
                  </Button>
                )}
                <Button small variant="danger" onClick={async () => (await act.run(a.id, 'delete')) && alerts.reload()}>
                  Verwijderen
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const LOG_LABEL: Record<TradingLogEntry['kind'], string> = {
  analysis: 'analyse',
  order_intent: 'paper order',
  blocked: 'geblokkeerd',
  kill_switch: 'kill switch',
  policy: 'beleid',
  alert: 'alert',
  quote: 'koers',
  signal: 'signaal',
  paper_trade: 'paper trade',
  backtest: 'backtest',
  monitor: 'monitoring',
};
const LOG_TONE: Record<TradingLogEntry['kind'], 'rose' | 'amber' | 'violet' | 'cyan' | 'neutral' | 'mint'> = {
  analysis: 'violet',
  order_intent: 'mint',
  blocked: 'rose',
  kill_switch: 'rose',
  policy: 'neutral',
  alert: 'amber',
  quote: 'cyan',
  signal: 'violet',
  paper_trade: 'mint',
  backtest: 'violet',
  monitor: 'cyan',
};

/** Everything that happened in Trading Lab, newest first, with sources. */
export function TradingLogPanel({ version }: { version: string }) {
  const log = useApi(() => api.tradingLog(100), [version]);
  return (
    <Panel label="volledig" title="Logboek">
      {log.loading && !log.data && <LoadingState />}
      {log.error && <ErrorState error={log.error} onRetry={log.reload} />}
      {Array.isArray(log.data) && log.data.length === 0 && <p className="muted small">Nog niets gebeurd.</p>}
      <ol className="log-list trading-log">
        {(Array.isArray(log.data) ? log.data : []).map((e) => (
          <li key={e.id} className="log-row">
            <span className="mono small muted">{formatDate(e.at)}</span>
            <span className="small">
              <Chip tone={LOG_TONE[e.kind]}>{LOG_LABEL[e.kind]}</Chip> {e.text}
              {e.sources?.length ? <span className="muted"> · bron: {e.sources.join(', ')}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
