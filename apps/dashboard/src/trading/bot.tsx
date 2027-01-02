import { useState, type FormEvent, type ReactNode } from 'react';
import {
  BACKTEST_VERDICT_LABEL,
  BOT_LIMIT_INFO,
  BOT_LIMIT_KEYS,
  BROKERS,
  CONFIDENCE_LABEL,
  PAST_RESULTS,
  SIGNAL_STATUS_LABEL,
  TRADING_AGENTS,
  TRADING_AGENT_GROUPS,
  TRADING_DISCLAIMER,
  instrumentName,
  timeframeLabel,
  type AgentResult,
  type BacktestMetrics,
  type BotAction,
  type BotLimits,
  type BotTrade,
  type SignalStatus,
  type StrategyBacktest,
  type StrategyView,
  type TradeSignal,
  type TradingAgentId,
  type TradingBotOverview,
} from '@sbos/types';
import { Button, Chip, ErrorState, Field, LoadingState, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';
import { money } from './panels';
import { Office, RoadToReal, StartPanel, mainAccount } from './office';

type Tone = 'neutral' | 'cyan' | 'violet' | 'amber' | 'rose' | 'mint';
const nf = (n: number | undefined, d = 2) => (n === undefined || !Number.isFinite(n) ? '—' : n.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (v: FormDataEntryValue | null) => Number(String(v ?? '').replace(',', '.'));
const STATUS_TONE: Record<SignalStatus, Tone> = { research: 'neutral', confirm: 'neutral', paper_possible: 'cyan', approval: 'amber', running: 'violet', blocked: 'rose', done: 'neutral' };
const AGENT_LABEL: Record<AgentResult['status'], { text: string; tone: Tone }> = {
  akkoord: { text: 'akkoord', tone: 'cyan' },
  uitgevoerd: { text: 'klaar', tone: 'cyan' },
  wachten: { text: 'wacht', tone: 'neutral' },
  geen_data: { text: 'geen gegevens', tone: 'neutral' },
  bezwaar: { text: 'houdt tegen', tone: 'rose' },
};
export type BotTab = NonNullable<BotAction['tab']>;

/** The first thing you see: which mode, no real orders, and whether all is well. */
export function ModeBanner({ o }: { o?: TradingBotOverview }) {
  const level = o?.system.level;
  return (
    <section className="tmode" aria-label="Handelsmodus">
      <div className="tmode__item">
        <span>Trading mode</span>
        <strong>{!o ? 'PAPER TRADING / READ-ONLY' : o.mode === 'paper' ? 'PAPER TRADING' : 'READ-ONLY'}</strong>
      </div>
      <div className="tmode__item">
        <span>Real orders</span>
        <strong>DISABLED</strong>
      </div>
      <div className={`tmode__item tmode__item--${level ?? 'attention'}`}>
        <span>System status</span>
        <strong>{o?.system.label ?? 'LADEN'}</strong>
      </div>
      <p className="tmode__text">{o?.system.text ?? 'De bot plaatst nooit een echte order.'}</p>
    </section>
  );
}

function SourceChip({ o }: { o: TradingBotOverview }) {
  const s = o.source.state;
  return s === 'demo' ? <Chip tone="amber">DEMO DATA</Chip> : s === 'on' ? <Chip tone="cyan" title={o.source.label}>LIVE DATA</Chip> : s === 'error' ? <Chip tone="rose">GEEN KOERSEN</Chip> : <Chip>KOERSEN UIT</Chip>;
}

/** The start tab: the bot, its office, what happens now and the road to real money. The rest is folded away. */
export function CommandCenter({ o, reload, go }: { o: TradingBotOverview; reload: () => void; go: (t: BotTab) => void }) {
  const source = useAction(api.setBotSource);
  const monitor = useAction(api.setBotMonitor);
  const tick = useAction(api.runBotTick);
  const read = useAction(api.readBotNotices);
  const act = (a: BotAction) => async () => {
    if (a.do === 'source' && (await source.run(true))) reload();
    if (a.do === 'monitor' && (await monitor.run({ on: true, night: o.monitor.night }))) reload();
    if (a.tab) go(a.tab);
    if (a.href) window.location.hash = a.href.slice(1);
  };
  const on = o.source.state === 'on' || o.source.state === 'demo' || o.source.state === 'error';
  const error = source.error ?? monitor.error ?? tick.error;
  return (
    <div className="tcc">
      <StartPanel o={o} reload={reload} />
      <Office o={o} />
      <Panel title="Wat gebeurt er nu?">
        {o.now.length === 0 ? <p className="muted">De bot staat stil.</p> : <ul className="tcc__now">{o.now.map((t) => <li key={t}>{t}</li>)}</ul>}
        {o.notices.length > 0 && (
          <>
            <h3 className="trading-h">Nieuwe meldingen</h3>
            <ul className="tcc__notices">
              {o.notices.map((n) => (
                <li key={n.id} className={`is-${n.level}`}>
                  <span className="muted small">{formatDate(n.at)}</span> {n.text}
                </li>
              ))}
            </ul>
            <Button small disabled={read.busy} onClick={async () => (await read.run()) && reload()}>
              Gelezen
            </Button>
          </>
        )}
      </Panel>
      <RoadToReal version={o.monitor.lastRunAt ?? ''} />

      <Panel title="Mogelijke setups" className="tcc__wide" actions={<Button small onClick={() => go('signals')}>Alle signalen</Button>}>
        {o.signals.length === 0 ? <p className="muted">Nu geen setups. Dat is normaal: de regels zijn streng.</p> : o.signals.map((s) => <SignalCard key={s.id} s={s} />)}
      </Panel>

      <details className="tcc__wide">
        <summary>Alle instellingen en cijfers</summary>
        <div className="tcc">
      <Panel title="Wat moet ik doen?" className="tcc__wide">
        {o.todo.length === 0 && <p>Niets. De bot volgt de markt en meldt zich als er iets is.</p>}
        <ul className="tcc__todo">
          {o.todo.map((a) => (
            <li key={a.text}>
              <span>
                <strong>{a.text}</strong>
                <span className="muted small">{a.why}</span>
              </span>
              {(a.do || a.tab || a.href) && (
                <Button small variant="primary" disabled={source.busy || monitor.busy} onClick={act(a)} aria-label={a.text}>
                  {a.do ? 'Aanzetten' : 'Openen'}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {error && <ErrorState error={error} />}
      </Panel>

      <Panel title="Systeemstatus">
        <div className="chips">
          <SourceChip o={o} />
          <Chip tone="violet">PAPER TRADE</Chip>
          <Chip title="Er bestaat in deze app geen functie die een echte order verstuurt">REAL ORDER DISABLED</Chip>
        </div>
        <dl className="run__plan">
          <dt>Koersen</dt>
          <dd>{o.source.label}</dd>
          <dt>Monitoring</dt>
          <dd>{o.monitor.on ? `aan, elke ${o.monitor.intervalMin} minuten` : 'uit'}</dd>
          <dt>Nachtmonitoring</dt>
          <dd>{o.monitor.on && o.monitor.night ? 'actief' : 'uit'}</dd>
          <dt>Echte orders</dt>
          <dd>uitgeschakeld</dd>
          <dt>Laatste controle</dt>
          <dd>{o.monitor.lastRunAt ? formatDate(o.monitor.lastRunAt) : 'nog niet'}</dd>
        </dl>
        {o.prices.length > 0 && (
          <ul className="tcc__prices" aria-label="Laatste koersen">
            {o.prices.slice(0, 4).map((p) => (
              <li key={p.instrument}>
                <span>{p.name}</span>
                <strong>{nf(p.price)}</strong>
                <span className="muted small">{p.changePct === undefined ? '' : `${p.changePct >= 0 ? '+' : ''}${nf(p.changePct)}% vandaag`}</span>
              </li>
            ))}
          </ul>
        )}
        {on && (
          <div className="row">
            <Button small disabled={tick.busy} onClick={async () => (await tick.run()) && reload()}>
              {tick.busy ? 'Bezig met kijken' : 'Nu kijken'}
            </Button>
            <Button small disabled={monitor.busy} onClick={async () => (await monitor.run({ on: !o.monitor.on, night: o.monitor.night })) && reload()}>
              Monitoring {o.monitor.on ? 'uitzetten' : 'aanzetten'}
            </Button>
            {o.source.canSwitch && (
              <Button small disabled={source.busy} onClick={async () => (await source.run(false)) && reload()}>
                Koersen uitzetten
              </Button>
            )}
          </div>
        )}
        <label className="small tcc__check">
          <input type="checkbox" checked={o.monitor.night} disabled={monitor.busy || (!on && !o.monitor.on)} onChange={async (e) => (await monitor.run({ on: o.monitor.on, night: e.target.checked })) && reload()} /> Ook ’s nachts kijken (23:00 tot 07:00)
        </label>
      </Panel>

      <Panel title="Risico-overzicht" className="tcc__wide" actions={<Button small onClick={() => go('accounts')}>Rekeningen</Button>}>
        {o.accounts.map((a) => (
          <div key={a.id} className="tcc__account">
            <div className="chips">
              <strong>{a.name}</strong>
              <span>{money(a.state.equity, a.currency)} virtueel</span>
              {a.stopped && <Chip tone="rose">gestopt</Chip>}
              {a.state.limitsHit.map((l) => (
                <Chip key={l} tone="rose">{l} bereikt</Chip>
              ))}
            </div>
            <div className="tcc__meters">
              <Meter label="Verlies vandaag" value={a.state.dayLossPct} max={a.limits.dailyLossPct} />
              <Meter label="Verlies deze week" value={a.state.weekLossPct} max={a.limits.weeklyLossPct} />
              <Meter label="Verlies deze maand" value={a.state.monthLossPct} max={a.limits.monthlyLossPct} />
              <Meter label="In posities" value={a.state.exposurePct} max={a.limits.maxExposurePct} />
            </div>
          </div>
        ))}
      </Panel>
        </div>
      </details>
    </div>
  );
}

function Meter({ label, value, max }: { label: string; value: number; max: number }) {
  const part = Math.min(100, (value / max) * 100);
  return (
    <div className={`meter ${part >= 100 ? 'meter--full' : part >= 70 ? 'meter--high' : ''}`}>
      <span className="small">{label}</span>
      <span className="small">
        {nf(value)}% van {nf(max)}%
      </span>
      <div className="meter__bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
        <i style={{ width: `${part}%` }} />
      </div>
    </div>
  );
}

/** One possible trade in plain words. The numbers sit behind "Technische details". */
export function SignalCard({ s }: { s: TradeSignal }) {
  const d = s.decisions[0];
  const v = d?.verdict;
  const agree = s.agents.filter((a) => a.status === 'akkoord').length;
  const against = s.agents.filter((a) => a.status === 'bezwaar');
  const steps: [string, string][] = [
    ['Wat ziet de bot?', s.explain.sees],
    ['Waarom kan dit interessant zijn?', s.explain.why],
    ['Wat kan fout gaan?', s.explain.wrong],
    ['Wat doet de bot nu?', s.explain.botDoes],
    ['Wat moet jij doen?', s.explain.youDo],
  ];
  return (
    <article className="signal" aria-label={`${s.strategyName}: ${instrumentName(s.instrument)}`}>
      <header>
        <h3>{instrumentName(s.instrument)}</h3>
        <span className="muted small">
          {s.strategyName}, stijging (long), {timeframeLabel(s.timeframe)}, {formatDate(s.createdAt)}
        </span>
        <span className="chips">
          <Chip tone={STATUS_TONE[s.status]}>{SIGNAL_STATUS_LABEL[s.status]}</Chip>
          {s.status === 'approval' ? <Chip tone="amber">APPROVAL REQUIRED</Chip> : s.decisions.some((x) => x.action === 'paper') ? <Chip tone="violet">PAPER TRADE</Chip> : <Chip>SIGNAL ONLY</Chip>}
          {s.origin === 'demo' && <Chip tone="amber">DEMO DATA</Chip>}
        </span>
      </header>
      <dl className="signal__explain">
        {steps.map(([q, a]) => (
          <div key={q}>
            <dt>{q}</dt>
            <dd>{a}</dd>
          </div>
        ))}
      </dl>
      <p className="small">
        Risico {v ? `${nf(v.riskPct)}% (${nf(v.riskAmount)} virtueel)` : 'onbekend'}, opbrengst tegenover risico {v ? `${nf(v.rewardRisk, 1)} tegen 1 na kosten` : 'onbekend'}.
        {against.length > 0 && ` Tegengehouden door ${against.map((a) => a.agent_name).join(', ')}.`}
        {s.result !== undefined && ` Resultaat van de paper trade: ${nf(s.result)}.`}
      </p>
      <details>
        <summary>Technische details</summary>
        <div className="signal__tech">
          <dl className="run__plan">
            <dt>Instap / stop / doel</dt>
            <dd>
              {nf(s.entry)} / {nf(s.stop)} / {nf(s.target)}
            </dd>
            <dt>Marktconditie</dt>
            <dd>{s.marketCondition}</dd>
            <dt>Score</dt>
            <dd>
              {s.confidence} van 100. {CONFIDENCE_LABEL}
            </dd>
            <dt>Team</dt>
            <dd>
              {agree} akkoord, {against.length} houdt tegen
            </dd>
          </dl>
          <h4 className="trading-h">Voorwaarden</h4>
          <ul className="tcheck">{s.conditions.map((c) => <Check key={c.label} ok={c.met}>{c.label}</Check>)}</ul>
          <h4 className="trading-h">Tegenargumenten</h4>
          <ul className="trading-list">{s.counter.map((c) => <li key={c}>{c}</li>)}</ul>
          <h4 className="trading-h">Marktbeeld</h4>
          <ul className="trading-list">{s.factors.map((f) => <li key={f.name}><strong>{f.name}</strong> ({f.verdict}): {f.text}</li>)}</ul>
          {s.decisions.map((x) => (
            <div key={x.accountId}>
              <h4 className="trading-h">{x.accountName}</h4>
              <p className="small">{x.reason}</p>
              <p className="small">
                Verwachte kosten {nf(x.verdict.costs.total)}: broker {nf(x.verdict.costs.fees)}, spread {nf(x.verdict.costs.spread)}, slippage {nf(x.verdict.costs.slippage)}, data {nf(x.verdict.costs.data)}, API {nf(x.verdict.costs.api)}.
              </p>
              <ul className="tcheck">{x.verdict.items.map((i) => <Check key={i.id} ok={i.ok}>{i.label}: {i.text}</Check>)}</ul>
            </div>
          ))}
          <h4 className="trading-h">Wat elke agent vond</h4>
          <ol className="trading-list">{s.agents.map((a) => <li key={a.agent_name}><strong>{a.agent_name}</strong> ({AGENT_LABEL[a.status].text}): {a.summary} {a.required_next_step !== 'Geen.' && <span className="muted">Volgende stap: {a.required_next_step}</span>}</li>)}</ol>
          <p className="muted small">Koersbron: {s.source}. {TRADING_DISCLAIMER}</p>
        </div>
      </details>
    </article>
  );
}

const Check = ({ ok, children }: { ok: boolean; children: ReactNode }) => (
  <li className={ok ? '' : 'is-no'}>
    <b>{ok ? 'Ja' : 'Nee'}</b> <span>{children}</span>
  </li>
);

/** Every signal, the virtual trades that came from them, and the report. */
export function SignalsView({ version, currency }: { version: string; currency: string }) {
  const signals = useApi(() => api.botSignals(), [version]);
  const trades = useApi(() => api.botTrades(), [version]);
  const [all, setAll] = useState(false);
  const list = Array.isArray(signals.data) ? signals.data : [];
  return (
    <div className="two-col">
      <Panel title="Signalen">
        {signals.loading && <LoadingState />}
        {signals.error && <ErrorState error={signals.error} onRetry={signals.reload} />}
        {signals.data && list.length === 0 && <p className="muted">Nog geen signalen. Zet monitoring aan of druk op “Nu kijken”.</p>}
        {(all ? list : list.slice(0, 3)).map((s) => (
          <SignalCard key={s.id} s={s} />
        ))}
        {list.length > 3 && <Button small onClick={() => setAll(!all)}>{all ? 'Minder tonen' : `Alle ${list.length} tonen`}</Button>}
      </Panel>
      <div className="stack">
        <ReportPanel version={version} currency={currency} />
        <BotTrades trades={Array.isArray(trades.data) ? trades.data : []} onChanged={trades.reload} />
      </div>
    </div>
  );
}

function BotTrades({ trades, onChanged }: { trades: BotTrade[]; onChanged: () => void }) {
  const close = useAction(api.closeBotTrade);
  return (
    <Panel title="Paper trades van de bot">
      {trades.length === 0 && <p className="muted">Nog geen virtuele trades.</p>}
      {close.error && <ErrorState error={close.error} />}
      <ul className="plain-list ttrades">
        {trades.slice(0, 20).map((t) => (
          <li key={t.id}>
            <span>
              <strong>{instrumentName(t.instrument)}</strong> <span className="muted small">{t.setup}, {formatDate(t.openedAt)}</span>
              {t.error && <span className="small text-amber"> {t.error}</span>}
            </span>
            {t.status === 'open' ? (
              <span className="chips">
                <Chip tone="violet">open, nu {nf((t.lastPrice - t.entry) * t.quantity - t.fees)}</Chip>
                <Button small disabled={close.busy} onClick={async () => (await close.run(t.id)) && onChanged()}>
                  Virtueel sluiten
                </Button>
              </span>
            ) : (
              <span className="small">
                {t.exitReason}, netto {nf(t.pnl)} (kosten {nf(t.fees + t.spreadCost + t.slippageCost)})
              </span>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const PERIODS = [
  { id: 'day', label: 'Vandaag' },
  { id: 'week', label: '7 dagen' },
  { id: 'month', label: '30 dagen' },
] as const;
function ReportPanel({ version, currency }: { version: string; currency: string }) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['id']>('day');
  const r = useApi(() => api.botReport(period), [period, version]);
  const d = r.data?.learn ? r.data : undefined;
  // Accounts can have different currencies; one total would then be wrong.
  const cur = d && new Set(d.perAccount.map((a) => a.currency)).size === 1 ? d.perAccount[0].currency : currency;
  return (
    <Panel title="Rapport van de bot">
      <div className="chips" role="group" aria-label="Periode">
        {PERIODS.map((p) => (
          <Button key={p.id} small variant={period === p.id ? 'primary' : 'default'} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
            {p.label}
          </Button>
        ))}
      </div>
      {r.error && <ErrorState error={r.error} onRetry={r.reload} />}
      {d && (
        <>
          <dl className="run__plan">
            <dt>Paper trades geopend</dt>
            <dd>{d.opened}</dd>
            <dt>Winnaars</dt>
            <dd>{d.winners}</dd>
            <dt>Verliezers</dt>
            <dd>{d.losers}</dd>
            <dt>Netto resultaat</dt>
            <dd>{money(d.net, cur)} virtueel</dd>
            <dt>Kosten</dt>
            <dd>{money(d.costs, cur)}</dd>
            <dt>Maximale drawdown</dt>
            <dd>{money(d.maxDrawdown, cur)}</dd>
            <dt>Beste setup</dt>
            <dd>{d.best ? `${d.best.strategy} (${nf(d.best.pnl)})` : 'nog geen'}</dd>
            <dt>Slechtste setup</dt>
            <dd>{d.worst ? `${d.worst.strategy} (${nf(d.worst.pnl)})` : 'nog geen'}</dd>
            <dt>Signalen</dt>
            <dd>
              {d.signals}, waarvan {d.blocked} geblokkeerd
            </dd>
          </dl>
          <h3 className="trading-h">Wat moet worden aangepast</h3>
          <ul className="trading-list">{d.learn.map((l) => <li key={l}>{l}</li>)}</ul>
        </>
      )}
    </Panel>
  );
}

export const SIMPLE: Record<TradingAgentId, string> = {
  orchestrator: 'De teamleider. Laat iedereen op volgorde aan het woord en niemand mag worden overgeslagen.',
  market: 'Kijkt wat de koersen doen en of er genoeg wordt gehandeld.',
  technical: 'Kijkt naar de grafiek en telt hoeveel voorwaarden kloppen. Zegt nooit alleen “kopen”.',
  macro: 'Houdt jouw lijst met spannende momenten bij, zoals een rentebesluit. Dan opent de bot niets.',
  news: 'Zou nieuws lezen, maar er is nog geen nieuwsbron. Dus dit weet de bot niet.',
  strategy: 'Controleert of het plan echt bij de regels past.',
  backtest: 'Speelt de regels na op oude koersen, met alle kosten erbij.',
  paper: 'Oefent met nepgeld en bewaakt de stop en het doel.',
  risk: 'De strenge bewaker. Zegt deze nee, dan gebeurt er niets.',
  portfolio: 'Kijkt of je niet per ongeluk twee keer hetzelfde risico neemt.',
  compliance: 'Let op de regels: geen echte orders en geen beloftes over winst.',
  broker: 'Controleert of de koersen binnenkomen. Er is geen broker gekoppeld.',
  execution: 'Het slot op de deur naar echte orders. Die deur zit dicht.',
  journal: 'Schrijft alles op, zodat je het later kunt nalezen.',
  performance: 'Rekent uit hoe het oefenen ging. Een mooi verleden zegt niets over later.',
};

export function AgentsView({ version }: { version: string }) {
  const agents = useApi(() => api.botAgents(), [version]);
  const [simple, setSimple] = useState(false);
  const [open, setOpen] = useState<TradingAgentId>();
  const found = (id: TradingAgentId) => (Array.isArray(agents.data) ? agents.data.find((a) => a.id === id) : undefined);
  return (
    <div className="stack">
      <div className="row">
        <Button small aria-pressed={simple} variant={simple ? 'primary' : 'default'} onClick={() => setSimple(!simple)}>
          Leg simpel uit
        </Button>
        <span className="muted small">Alle agents werken met vaste regels, zonder AI-kosten. Geen agent mag een echte order plaatsen.</span>
      </div>
      {agents.error && <ErrorState error={agents.error} onRetry={agents.reload} />}
      {TRADING_AGENT_GROUPS.map((g) => (
        <section key={g} aria-label={g}>
          <h3 className="tagents__title">{g}</h3>
          <ul className="tagents">
            {TRADING_AGENTS.filter((a) => a.group === g).map((a) => {
              const v = found(a.id);
              const st = a.id === 'execution' ? { text: 'op slot', tone: 'neutral' as Tone } : v?.last ? AGENT_LABEL[v.last.status] : { text: 'nog niet gewerkt', tone: 'neutral' as Tone };
              return (
                <li key={a.id}>
                  <button type="button" className="tagent" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? undefined : a.id)}>
                    <span className="tagent__top">
                      <strong>{a.name}</strong>
                      <Chip tone={st.tone}>{st.text}</Chip>
                    </span>
                    <span className="small">{simple ? SIMPLE[a.id] : a.role}</span>
                    <span className="muted small">
                      {v?.last ? formatDate(v.last.timestamp) : 'geen activiteit'}, {a.connector === 'geen' ? 'geen connector nodig' : a.connector}, kosten vandaag €&nbsp;0,00
                    </span>
                  </button>
                  {open === a.id && (
                    <div className="tagent__more small">
                      {v?.last ? (
                        <>
                          <p>{v.last.summary}</p>
                          {v.last.evidence.length > 0 && <ul className="trading-list">{v.last.evidence.map((e) => <li key={e}>{e}</li>)}</ul>}
                          {v.last.risks.length > 0 && <p>Risico’s: {v.last.risks.join(' ')}</p>}
                          <p>
                            Advies: {v.last.recommendation} Volgende stap: {v.last.required_next_step}
                          </p>
                          <p className="muted">{v.runsToday} keer gewerkt vandaag.</p>
                        </>
                      ) : (
                        <p>Deze agent heeft nog niets gedaan. Druk op het Overzicht op “Nu kijken”.</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function StrategiesView({ o, reload }: { o: TradingBotOverview; reload: () => void }) {
  const list = useApi(() => api.botStrategies(), []);
  const refresh = () => (list.reload(), reload());
  return (
    <div className="stack">
      <IctPanel o={o} reload={refresh} />
      <p className="muted small">Een strategie oefent pas na een backtest én jouw goedkeuring. Altijd met virtueel geld.</p>
      {list.loading && <LoadingState />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {Array.isArray(list.data) && list.data.map((s) => <StrategyCard key={s.id} s={s} o={o} refresh={refresh} />)}
    </div>
  );
}

const ICT_WORDS: [string, string][] = [
  ['Liquiditeit', 'Plek waar veel stops liggen, zoals net onder een oude bodem. De koers duikt daar vaak even onder.'],
  ['MSS', 'Market structure shift: de koers breekt met kracht door de laatste top. Het teken dat de richting draait.'],
  ['FVG', 'Fair value gap: een gat tussen candle 1 en candle 3, omdat de koers te snel ging. De koers komt er vaak terug.'],
  ['iFVG', 'Een gat uit de daling waar de koers daarna bovenuit sluit. Wat eerst plafond was, wordt vloer.'],
  ['Discount', 'De onderste helft van de beweging. Daar koop je liever dan in de dure bovenste helft.'],
  ['Kill zone', 'De drukste uren, in New Yorkse tijd: Londen 2–5 uur, ochtend 7–11 uur en middag 14–15 uur.'],
  ['SMT', 'Twee markten die normaal samen bewegen, doen het even niet, zoals Nasdaq en S&P 500. Alleen in het TradingView-script.'],
];
export const ICT_ACCOUNT = { name: 'Nasdaq en goud', currency: 'USD' as const, instruments: ['NAS100USD', 'XAUUSD'], feePct: 0.003, slippagePct: 0.005 };
const TREND = { 1: 'omhoog', [-1]: 'omlaag', 0: 'onduidelijk' } as const;

/** Where each market is in the ICT model, step by step. */
function IctPanel({ o, reload }: { o: TradingBotOverview; reload: () => void }) {
  const ict = useApi(() => api.botIct(), [], 60_000);
  const make = useAction(api.createBotAccount);
  const markets = ict.data?.markets ?? [];
  const has = !!mainAccount(o);
  return (
    <Panel title="ICT nu" actions={ict.data && <Chip tone={ict.data.killZone ? 'amber' : 'neutral'}>{ict.data.killZone ? `kill zone: ${ict.data.killZone}` : 'geen kill zone'}</Chip>}>
      {ict.loading && <LoadingState />}
      {ict.error && <ErrorState error={ict.error} onRetry={ict.reload} />}
      {o.source.state === 'off' && <p className="muted">Zet eerst de koersen aan bij Overzicht. Dan zie je hier per markt hoe ver het ICT-plaatje is.</p>}
      <ul className="plain-list ict">
        {markets.map((m) => {
          const met = m.steps.filter((s) => s.met).length;
          return (
            <li key={m.instrument}>
              <details>
                <summary>
                  <strong>{instrumentName(m.instrument)}</strong>{' '}
                  <span className="muted small">{m.error ?? `${nf(m.price)}, ${met} van ${m.steps.length} stappen${m.plan ? (met === m.steps.length ? ': mogelijke instap' : ': bijna') : ''}`}</span>
                  {m.trends && (
                    <span className="chips">
                      {m.trends.map((t) => (
                        <Chip key={t.timeframe} tone={t.direction === 1 ? 'mint' : t.direction === -1 ? 'rose' : 'neutral'}>
                          {timeframeLabel(t.timeframe)} {TREND[t.direction]}
                        </Chip>
                      ))}
                      <Chip>instap op {timeframeLabel(m.timeframe ?? 1)}</Chip>
                    </span>
                  )}
                </summary>
                <ul className="trading-list">
                  {m.steps.map((s) => (
                    <li key={s.label}>
                      <strong>{s.met ? 'Ja' : 'Nee'}</strong> {s.label}
                    </li>
                  ))}
                </ul>
                {(m.swept || m.gap || m.plan) && (
                  <dl className="run__plan">
                    {m.swept !== undefined && <><dt>Liquiditeit gepakt op</dt><dd>{nf(m.swept)}</dd></>}
                    {m.shift !== undefined && <><dt>MSS boven</dt><dd>{nf(m.shift)}</dd></>}
                    {m.gap && <><dt>{m.gap.kind}</dt><dd>{nf(m.gap.low)} tot {nf(m.gap.high)}</dd></>}
                    {m.plan && <><dt>Instap / stop / doel</dt><dd>{nf(m.plan.entry)} / {nf(m.plan.stop)} / {nf(m.plan.target)}</dd></>}
                  </dl>
                )}
              </details>
            </li>
          );
        })}
      </ul>
      {!has && (
        <div className="row">
          <Button small variant="primary" disabled={make.busy} onClick={async () => { if (await make.run(ICT_ACCOUNT)) { ict.reload(); reload(); } }}>
            Nasdaq en goud volgen
          </Button>
          <span className="muted small">Maakt een oefenrekening met virtueel geld en lage kosten, zoals bij futures.</span>
        </div>
      )}
      {make.error && <ErrorState error={make.error} />}
      <details>
        <summary>Wat betekenen deze woorden?</summary>
        <dl className="run__plan">{ICT_WORDS.map(([w, t]) => <div key={w} className="ict__word"><dt>{w}</dt><dd>{t}</dd></div>)}</dl>
      </details>
      <p className="muted small">Van groot naar klein: 4 uur en 1 uur voor de richting, 15 minuten voor de liquiditeit, 1 of 2 minuten voor de instap. Alleen stijgingen. Een vinkje is geen zekerheid: ook een compleet plaatje verliest vaak.</p>
    </Panel>
  );
}

function StrategyCard({ s, o, refresh }: { s: StrategyView; o: TradingBotOverview; refresh: () => void }) {
  const test = useAction(api.runBotBacktest);
  const active = useAction(api.setBotStrategy);
  const stop = useAction(api.setBotStop);
  const [timeframe, setTimeframe] = useState(s.timeframe);
  const [accountId, setAccountId] = useState(o.accounts[0]?.id);
  const b = s.backtest;
  const status = s.stopped ? 'gestopt' : s.activeOn.length ? 'oefent' : s.pendingOn.length ? 'wacht op goedkeuring' : b ? 'getest, staat uit' : 'nog niet getest';
  return (
    <Panel title={s.name} actions={<Chip tone={s.stopped ? 'rose' : s.activeOn.length ? 'violet' : s.pendingOn.length ? 'amber' : 'neutral'}>{status}</Chip>}>
      <p>{s.goal}</p>
      {b && <Backtest b={b} />}
      <div className="row">
        <label className="small">
          Candles van{' '}
          <select className="ui-input ui-input--inline" value={timeframe} onChange={(e) => setTimeframe(Number(e.target.value))}>
            {(s.timeframe < 15 ? [1, 2, 5] : [15, 60, 240, 1440]).map((t) => (
              <option key={t} value={t}>
                {timeframeLabel(t)}
              </option>
            ))}
          </select>
        </label>
        {o.accounts.length > 1 && s.timeframe >= 15 && (
          <label className="small">
            Markten van{' '}
            <select className="ui-input ui-input--inline" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {o.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button small variant={b ? 'default' : 'primary'} disabled={test.busy || o.source.state === 'off'} onClick={async () => (await test.run(s.id, { accountId, timeframe })) && refresh()}>
          {test.busy ? 'Bezig met testen' : 'Backtest doen (gratis)'}
        </Button>
        {o.source.state === 'off' && <span className="muted small">Zet eerst de koersen aan bij Overzicht.</span>}
      </div>
      <ul className="plain-list ttrades">
        {o.accounts.map((a) => {
          const on = s.activeOn.includes(a.id);
          const asked = s.pendingOn.includes(a.id);
          return (
            <li key={a.id}>
              <span>
                {a.name} <span className="muted small">{on ? 'oefent hiermee' : asked ? 'aangevraagd' : 'uit'}</span>
              </span>
              {asked ? (
                <a href="#/approvals">Naar Approval Center</a>
              ) : (
                <Button small disabled={active.busy || (!on && !b)} title={!on && !b ? 'Doe eerst een backtest' : undefined} onClick={async () => (await active.run(s.id, { accountId: a.id, on: !on })) && refresh()}>
                  {on ? 'Uitzetten' : 'Laten oefenen aanvragen'}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {(test.error ?? active.error ?? stop.error) && <ErrorState error={(test.error ?? active.error ?? stop.error)!} />}
      <details>
        <summary>Alle regels en resultaten</summary>
        <div className="signal__tech">
          <dl className="run__plan">
            <dt>Tijdsframe</dt>
            <dd>{timeframeLabel(s.timeframe)}</dd>
            <dt>Instrumenten</dt>
            <dd>{s.instruments}</dd>
            <dt>Instap</dt>
            <dd>{s.entry}</dd>
            <dt>Uitstap</dt>
            <dd>{s.exit}</dd>
            <dt>Stop-loss</dt>
            <dd>{s.stop}</dd>
            <dt>Take-profit</dt>
            <dd>{s.target}</dd>
            <dt>Risico</dt>
            <dd>{s.risk}</dd>
            <dt>Versie</dt>
            <dd>
              {s.version}, gewijzigd {s.changedAt}, verantwoordelijk: {s.agent}
            </dd>
            <dt>Paper resultaat</dt>
            <dd>
              {s.paper.trades} afgerond, {s.paper.open} open, netto {nf(s.paper.pnl)}
              {s.paper.winRate !== undefined && `, ${nf(s.paper.winRate * 100, 0)}% winnend`}
            </dd>
          </dl>
          <h4 className="trading-h">Voorwaarden</h4>
          <ul className="trading-list">{s.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
          <h4 className="trading-h">Niet doen als</h4>
          <ul className="trading-list">{s.exclusions.map((c) => <li key={c}>{c}</li>)}</ul>
          <StopControl scope="strategy" target={s.id} name={s.name} stopped={!!s.stopped} run={stop.run} busy={stop.busy} onDone={refresh} />
        </div>
      </details>
    </Panel>
  );
}

const pctRow = (m: BacktestMetrics) => [String(m.trades), `${nf(m.returnPct)}%`, m.winRate === undefined ? '—' : `${nf(m.winRate * 100, 0)}%`, nf(m.profitFactor), `${nf(m.maxDrawdownPct)}%`];
function Backtest({ b }: { b: StrategyBacktest }) {
  const m = b.all;
  return (
    <div className="tbt">
      <p>
        <Chip tone={b.verdict === 'geschikt_om_te_oefenen' ? 'cyan' : 'amber'}>{BACKTEST_VERDICT_LABEL[b.verdict]}</Chip> {m.trades} trades, {nf(m.returnPct)}% na kosten, grootste terugval {nf(m.maxDrawdownPct)}%.{' '}
        <span className="muted small">
          {formatDate(b.from)} tot {formatDate(b.to)}, {timeframeLabel(b.timeframe)}
          {b.origin === 'demo' && ', DEMO DATA'}
        </span>
      </p>
      {b.warnings.length > 0 && <ul className="trading-list trading-list--warn">{b.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
      <details>
        <summary>Volledige backtest</summary>
        <div className="signal__tech">
          <div className="tbt__scroll">
            <table className="tbt__table">
              <thead>
                <tr>
                  <th scope="col">Deel</th>
                  <th scope="col">Trades</th>
                  <th scope="col">Na kosten</th>
                  <th scope="col">Winrate</th>
                  <th scope="col">Profit factor</th>
                  <th scope="col">Drawdown</th>
                </tr>
              </thead>
              <tbody>
                {([['Alles', b.all], ['Training', b.train], ['Validatie', b.validation], ['Test (nooit eerder gezien)', b.test], ...b.walkForward.map((w, i) => [`Walk-forward ${i + 1}`, w.metrics])] as [string, BacktestMetrics][]).map(([name, x]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    {pctRow(x).map((c, i) => (
                      <td key={i}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="run__plan">
            <dt>Zonder kosten</dt>
            <dd>{nf(m.grossReturnPct)}%</dd>
            <dt>Gemiddelde winst / verlies</dt>
            <dd>
              {nf(m.avgWin)} / {nf(m.avgLoss)}
            </dd>
            <dt>Sharpe / Sortino</dt>
            <dd>
              {nf(m.sharpe)} / {nf(m.sortino)}
            </dd>
            <dt>Langste verliesreeks</dt>
            <dd>{m.longestLosingStreak}</dd>
            <dt>Beste / slechtste maand</dt>
            <dd>
              {m.bestMonth ? `${m.bestMonth.month}: ${nf(m.bestMonth.pct)}%` : '—'} / {m.worstMonth ? `${m.worstMonth.month}: ${nf(m.worstMonth.pct)}%` : '—'}
            </dd>
            <dt>Per marktsoort</dt>
            <dd>{b.byCondition.map((c) => `${c.condition} ${nf(c.pnl)} (${c.trades})`).join(', ') || '—'}</dd>
            <dt>Andere instellingen</dt>
            <dd>
              {b.sensitivity.filter((x) => x.returnPct > 0).length} van {b.sensitivity.length} positief: {b.sensitivity.map((x) => `${x.params}: ${nf(x.returnPct)}%`).join('; ')}
            </dd>
          </dl>
          <h4 className="trading-h">Aannames</h4>
          <ul className="trading-list">{b.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      </details>
      <p className="muted small">{PAST_RESULTS} Een goede backtest zet nooit echte orders aan.</p>
    </div>
  );
}

function StopControl({ scope, target, name, stopped, run, busy, onDone }: { scope: 'account' | 'strategy' | 'instrument'; target: string; name: string; stopped: boolean; run: (b: Parameters<typeof api.setBotStop>[0]) => Promise<unknown>; busy: boolean; onDone: () => void }) {
  const [word, setWord] = useState('');
  const set = async (on: boolean) => (await run({ scope, target, on, confirm: on ? undefined : word.trim() })) && (setWord(''), onDone());
  return stopped ? (
    <form className="row" onSubmit={(e) => (e.preventDefault(), void set(false))}>
      <label className="small">
        {name} staat stil. Typ HERVAT{' '}
        <input className="ui-input ui-input--inline" value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} />
      </label>
      <Button small type="submit" disabled={busy || word.trim() !== 'HERVAT'}>
        Hervatten
      </Button>
    </form>
  ) : (
    <div>
      <Button small variant="danger" disabled={busy} onClick={() => void set(true)}>
        Stop {name}
      </Button>
    </div>
  );
}

export function AccountsPanel({ o, reload }: { o: TradingBotOverview; reload: () => void }) {
  const create = useAction(api.createBotAccount);
  // Kept here: a saved card is drawn again with its new values and would forget it.
  const [asked, setAsked] = useState(false);
  return (
    <Panel title="Oefenrekeningen van de bot">
      <p className="muted small">Virtueel geld, elk met eigen limieten. Strenger instellen gaat meteen; ruimer vraagt jouw goedkeuring.</p>
      {o.accounts.map((a) => (
        <AccountCard key={`${a.id}${a.updatedAt}`} a={a} reload={reload} onAsked={setAsked} />
      ))}
      {asked && <p className="small text-amber" role="status">Wat ruimer werd, wacht op jou in het <a href="#/approvals">Approval Center</a>. Tot die tijd geldt de oude limiet.</p>}
      <details>
        <summary>Nog een oefenrekening maken</summary>
        <form
          className="form"
          aria-label="Nieuwe oefenrekening"
          onSubmit={async (e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            if (await create.run({ name: String(f.get('name')).trim(), startingCapital: num(f.get('capital')), broker: String(f.get('broker')) })) {
              form.reset();
              reload();
            }
          }}
        >
          <div className="trading-grid">
            <Field label="Naam">{(id) => <input id={id} name="name" className="ui-input" required maxLength={60} />}</Field>
            <Field label="Virtueel startgeld (EUR)">{(id) => <input id={id} name="capital" className="ui-input" type="number" min="100" step="any" defaultValue={10000} required />}</Field>
            <Field label="Oefenen voor">{(id) => <select id={id} name="broker" className="ui-input">{BROKERS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}</Field>
          </div>
          {create.error && <ErrorState error={create.error} />}
          <div>
            <Button small type="submit" disabled={create.busy}>Rekening maken</Button>
          </div>
        </form>
      </details>
      <h3 className="trading-h">Eén instrument stoppen</h3>
      <InstrumentStops o={o} reload={reload} />
    </Panel>
  );
}

function InstrumentStops({ o, reload }: { o: TradingBotOverview; reload: () => void }) {
  const stop = useAction(api.setBotStop);
  return (
    <div className="stack-s">
      {[...new Set(o.accounts.flatMap((a) => a.instruments))].map((i) => (
        <StopControl key={i} scope="instrument" target={i} name={instrumentName(i)} stopped={o.stops.some((s) => s.scope === 'instrument' && s.target === i)} run={stop.run} busy={stop.busy} onDone={reload} />
      ))}
      {stop.error && <ErrorState error={stop.error} />}
    </div>
  );
}

function AccountCard({ a, reload, onAsked }: { a: TradingBotOverview['accounts'][number]; reload: () => void; onAsked: (asked: boolean) => void }) {
  const save = useAction(api.updateBotAccount);
  const stop = useAction(api.setBotStop);
  const remove = useAction(api.deleteBotAccount);
  const [sure, setSure] = useState(false);
  const s = a.state;
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const limits = Object.fromEntries(BOT_LIMIT_KEYS.map((k) => [k, num(f.get(k))]).filter(([k, v]) => v !== a.limits[k as keyof BotLimits])) as Partial<BotLimits>;
    const start = String(f.get('start') ?? '');
    const end = String(f.get('end') ?? '');
    const r = await save.run(a.id, {
      mode: f.get('mode') as 'paper' | 'read_only',
      approvalRequired: f.get('approval') === 'on',
      feePct: num(f.get('feePct')),
      slippagePct: num(f.get('slippagePct')),
      instruments: String(f.get('instruments')).split(/[,\s]+/).filter(Boolean),
      hours: start && end ? { start, end, weekdaysOnly: f.get('weekdays') === 'on' } : null,
      limits,
    });
    if (!r) return;
    onAsked(!!r.approvals?.length);
    reload();
  };
  const field = (k: keyof BotLimits) => {
    const i = BOT_LIMIT_INFO[k];
    return <Field key={k} label={`${i.label}${i.unit ? ` (${i.unit})` : ''}`}>{(id) => <input id={id} name={k} className="ui-input" type="number" step="any" min={i.min} max={i.max} defaultValue={a.limits[k]} readOnly={i.min === i.max} />}</Field>;
  };
  return (
    <article className="signal" aria-label={a.name}>
      <header>
        <h3>{a.name}</h3>
        <span className="muted small">
          {BROKERS.find((b) => b.id === a.broker)?.name}, niet gekoppeld, {a.instruments.map(instrumentName).join(', ')}
        </span>
        <span className="chips">
          <Chip tone={a.mode === 'paper' ? 'violet' : 'neutral'}>{a.mode === 'paper' ? 'PAPER TRADE' : 'SIGNAL ONLY'}</Chip>
          <Chip>REAL ORDER DISABLED</Chip>
        </span>
      </header>
      <dl className="run__plan">
        <dt>Waarde</dt>
        <dd>
          {money(s.equity, a.currency)} virtueel, waarvan {money(s.cash, a.currency)} vrij
        </dd>
        <dt>Resultaat dag / week / maand</dt>
        <dd>
          {nf(s.day)} / {nf(s.week)} / {nf(s.month)}
        </dd>
        <dt>Drawdown</dt>
        <dd>{nf(s.drawdownPct)}%</dd>
        <dt>Trades vandaag / open</dt>
        <dd>
          {s.tradesToday} van {a.limits.maxTradesPerDay} / {s.open} van {a.limits.maxOpenPositions}
        </dd>
      </dl>
      <StopControl scope="account" target={a.id} name={a.name} stopped={!!a.stopped} run={stop.run} busy={stop.busy} onDone={reload} />
      <details>
        <summary>Limieten en instellingen</summary>
        <form className="form" onSubmit={onSubmit} aria-label={`Instellingen ${a.name}`}>
          <div className="trading-grid">
            {BOT_LIMIT_KEYS.filter((k) => BOT_LIMIT_INFO[k].main).map(field)}
            <Field label="Wat mag de bot?">{(id) => <select id={id} name="mode" className="ui-input" defaultValue={a.mode}><option value="paper">Oefenen met virtueel geld</option><option value="read_only">Alleen kijken</option></select>}</Field>
            <Field label="Instrumenten" hint="Bijvoorbeeld XBTEUR, ETHEUR">{(id) => <input id={id} name="instruments" className="ui-input" defaultValue={a.instruments.join(', ')} required />}</Field>
            <Field label="Handelen vanaf (leeg = altijd)">{(id) => <input id={id} name="start" type="time" className="ui-input" defaultValue={a.hours?.start} />}</Field>
            <Field label="Handelen tot">{(id) => <input id={id} name="end" type="time" className="ui-input" defaultValue={a.hours?.end} />}</Field>
          </div>
          <label className="small tcc__check"><input type="checkbox" name="weekdays" defaultChecked={a.hours?.weekdaysOnly} /> Alleen op werkdagen (geldt samen met de tijden)</label>
          <label className="small tcc__check"><input type="checkbox" name="approval" defaultChecked={a.approvalRequired} /> Eerst mijn goedkeuring vragen voor elke paper trade</label>
          <details>
            <summary>Meer limieten en kosten</summary>
            <div className="trading-grid">
              {BOT_LIMIT_KEYS.filter((k) => !BOT_LIMIT_INFO[k].main).map(field)}
              <Field label="Handelskosten per kant (%, aanname)">{(id) => <input id={id} name="feePct" className="ui-input" type="number" step="any" min="0" max="5" defaultValue={a.feePct} />}</Field>
              <Field label="Slippage (%, aanname)">{(id) => <input id={id} name="slippagePct" className="ui-input" type="number" step="any" min="0" max="5" defaultValue={a.slippagePct} />}</Field>
            </div>
          </details>
          {save.error && <ErrorState error={save.error} />}
          <div className="row">
            <Button small type="submit" disabled={save.busy}>Opslaan</Button>
            {sure ? (
              <Button small variant="danger" disabled={remove.busy} onClick={async () => (await remove.run(a.id)) && reload()}>Ja, rekening en paper trades verwijderen</Button>
            ) : (
              <Button small variant="danger" onClick={() => setSure(true)}>Verwijderen</Button>
            )}
          </div>
          {remove.error && <ErrorState error={remove.error} />}
        </form>
      </details>
      {stop.error && <ErrorState error={stop.error} />}
    </article>
  );
}

const CONNECTOR: Record<(typeof BROKERS)[number]['connector'], string> = { koersen_klaar: 'koersen klaar, geen account gekoppeld', mogelijk: 'kan later, nog niet gebouwd', niet_gecontroleerd: 'nog niet gecontroleerd' };
export function BrokersPanel() {
  return (
    <Panel title="Brokers">
      <p className="muted small">Er is geen brokerrekening gekoppeld. Geef nooit je wachtwoord en nooit een sleutel die geld mag opnemen.</p>
      {BROKERS.map((b) => (
        <details key={b.id}>
          <summary>
            {b.name} <span className="muted small">{b.markets}, {CONNECTOR[b.connector]}</span>
          </summary>
          <dl className="run__plan">
            <dt>Oefenen</dt>
            <dd>{b.paper}</dd>
            <dt>Koersen</dt>
            <dd>{b.data}</dd>
            <dt>Kosten</dt>
            <dd>{b.cost}</dd>
            <dt>Rechten nodig</dt>
            <dd>{b.rights}</dd>
            <dt>Nooit geven</dt>
            <dd>{b.never}</dd>
            {b.checkedAt && (
              <>
                <dt>Gecontroleerd</dt>
                <dd>
                  {b.checkedAt}:{' '}
                  {b.sources.map((s, i) => (
                    <a key={s} href={s} target="_blank" rel="noreferrer">
                      bron {i + 1}{' '}
                    </a>
                  ))}
                </dd>
              </>
            )}
          </dl>
        </details>
      ))}
    </Panel>
  );
}

export function EventsPanel({ o, reload }: { o: TradingBotOverview; reload: () => void }) {
  const add = useAction(api.addBotEvent);
  const remove = useAction(api.removeBotEvent);
  return (
    <Panel title="Risicomomenten">
      <p className="muted small">Bijvoorbeeld een rentebesluit. Rond zo’n moment opent de bot niets. Er is geen nieuwsbron, dus jij vult ze in.</p>
      <ul className="plain-list ttrades">
        {o.events.map((e) => (
          <li key={e.id}>
            <span>
              {e.title} <span className="muted small">{formatDate(e.at)}, {e.hoursAround} uur ervoor en erna</span>
            </span>
            <Button small disabled={remove.busy} aria-label={`${e.title} verwijderen`} onClick={async () => (await remove.run(e.id)) && reload()}>Verwijderen</Button>
          </li>
        ))}
      </ul>
      <form
        className="form"
        aria-label="Risicomoment toevoegen"
        onSubmit={async (e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          if (await add.run({ title: String(f.get('title')).trim(), at: new Date(String(f.get('at'))).toISOString(), hoursAround: num(f.get('hours')) })) {
            form.reset();
            reload();
          }
        }}
      >
        <div className="trading-grid">
          <Field label="Wat">{(id) => <input id={id} name="title" className="ui-input" required maxLength={120} />}</Field>
          <Field label="Wanneer">{(id) => <input id={id} name="at" type="datetime-local" className="ui-input" required />}</Field>
          <Field label="Uren ervoor en erna">{(id) => <input id={id} name="hours" type="number" min="1" max="72" className="ui-input" defaultValue={4} required />}</Field>
        </div>
        {(add.error ?? remove.error) && <ErrorState error={(add.error ?? remove.error)!} />}
        <div>
          <Button small type="submit" disabled={add.busy}>Toevoegen</Button>
        </div>
      </form>
    </Panel>
  );
}

export const Disclaimer = () => <p className="muted small">{TRADING_DISCLAIMER}</p>;
