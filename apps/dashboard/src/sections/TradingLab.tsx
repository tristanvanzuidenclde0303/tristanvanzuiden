import { useEffect, useState, type FormEvent } from 'react';
import { HYPOTHESIS_OUTCOMES, HYPOTHESIS_OUTCOME_LABELS, liveTradingChecklist, type HypothesisOutcome } from '@sbos/types';
import { Button, Chip, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api, type TradeWithMetrics } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader, formatDate } from '../components/common';
import { KILL_CHANGED, KillSwitchPanel, MarketPanel, RiskAlerts, RiskPolicyPanel, TradingLogPanel } from '../trading/safety';
import { BacktestPanel, DailyReportPanel, LiveTradingPanel, WatchlistPanel } from '../trading/riskcenter';
import { AccountsPanel, AgentsView, BrokersPanel, CommandCenter, Disclaimer, EventsPanel, ModeBanner, SignalsView, StrategiesView } from '../trading/bot';
import { Tabs } from '../components/Tabs';
import { AccountPanel, AnalysisForm, AnalysisView, EvaluationPanel, MetricsView, NewTrade, TradingRules, money } from '../trading/panels';

type Filter = 'open' | 'closed' | 'all';
type View = 'overview' | 'signals' | 'agents' | 'strategies' | 'practice' | 'risk' | 'market' | 'analysis';
const VIEWS: readonly { id: View; label: string }[] = [
  { id: 'overview', label: 'Overzicht' },
  { id: 'signals', label: 'Signalen' },
  { id: 'agents', label: 'Agents' },
  { id: 'strategies', label: 'Strategieën' },
  { id: 'risk', label: 'Risk Center' },
  { id: 'market', label: 'Markt' },
  { id: 'practice', label: 'Zelf oefenen' },
  { id: 'analysis', label: 'Analyse' },
];
const VIEW_KEY = 'sbos:trading-tab';

export function TradingLab({ mode }: SectionProps) {
  const account = useApi(() => api.tradingAccount(), []);
  const trades = useApi(() => api.trades(), []);
  const analyses = useApi(() => api.tradingAnalyses(), []);
  const paperEval = useApi(() => api.tradingEvaluation('paper'), [trades.data]);
  const [filter, setFilter] = useState<Filter>('open');
  const [view, setView] = useState<View>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(VIEW_KEY) : null;
    return VIEWS.some((v) => v.id === saved) ? (saved as View) : 'overview';
  });
  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };
  const [openId, setOpenId] = useState<string>();
  const currency = account.data?.currency ?? 'EUR';
  const list = (trades.data ?? []).filter((t) => filter === 'all' || t.status === filter);
  const open = trades.data?.find((t) => t.id === openId) ?? list[0];
  const removeAnalysis = useAction(async (id: string) => (await api.deleteTradingAnalysis(id), analyses.reload()));
  const guard = useApi(() => api.tradingGuard(), [trades.data, analyses.data]);
  // Apart from the rest: the stop button and the bot must not wait for a slow price source.
  const kill = useApi(() => api.killSwitch(), []);
  const bot = useApi(() => api.tradingBot(), [], 30_000);
  const o = bot.data?.accounts && bot.data.system ? bot.data : undefined;
  useEffect(() => {
    const on = () => (guard.reload(), kill.reload(), bot.reload());
    window.addEventListener(KILL_CHANGED, on);
    return () => window.removeEventListener(KILL_CHANGED, on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const g = guard.data?.kill && guard.data.policy && guard.data.market ? guard.data : undefined;
  const logVersion = [g?.kill.at, g?.policy.updatedAt, trades.data?.length, (trades.data ?? []).map((t) => t.updatedAt).join(), analyses.data?.length].join('|');

  const strategies = [...new Set((trades.data ?? []).map((t) => t.strategy).filter((x): x is string => !!x))].sort();

  return (
    <div className="stack">
      <SectionHeader title="Trading Lab" intro="De bot volgt de markt, zoekt setups en oefent met virtueel geld. Geen echte orders, geen geld, geen broker." />
      <ModeBanner o={o} />
      <KillSwitchPanel kill={kill.data ?? g?.kill ?? { on: false }} onChanged={kill.reload} />
      {guard.error && <ErrorState error={guard.error} onRetry={guard.reload} />}
      {bot.error && <ErrorState error={bot.error} onRetry={bot.reload} />}
      {g && <RiskAlerts alerts={g.riskAlerts ?? []} />}
      <Tabs id="trading-view" label="Onderdeel" tabs={VIEWS} value={view} onChange={choose} />
      <div id="trading-view-panel" role="tabpanel" aria-labelledby={`trading-view-tab-${view}`}>
        {!o && ['overview', 'strategies'].includes(view) && !bot.error && <LoadingState />}
        {view === 'overview' && o && <CommandCenter o={o} reload={bot.reload} go={(t) => choose(t === 'accounts' ? 'risk' : t)} />}
        {view === 'signals' && <SignalsView version={o?.monitor.lastRunAt ?? ''} currency={currency} />}
        {view === 'agents' && <AgentsView version={o?.monitor.lastRunAt ?? ''} />}
        {view === 'strategies' && o && <StrategiesView o={o} reload={bot.reload} />}
        {view === 'practice' && (
          <div className="two-col">
            <div className="stack">
              <NewTrade account={account.data} onCreated={() => (trades.reload(), setFilter('open'), setOpenId(undefined))} />
              <AccountPanel account={account.data} equity={paperEval.data?.equity} onSaved={() => (account.reload(), trades.reload())} />
            </div>
            <div className="stack">
              <Panel label="handelslogboek" title="Trades">
                <div className="chips" role="group" aria-label="Filter">
                  {(['open', 'closed', 'all'] as const).map((f) => (
                    <Button key={f} small variant={filter === f ? 'primary' : 'default'} aria-pressed={filter === f} onClick={() => (setFilter(f), setOpenId(undefined))}>
                      {f === 'open' ? 'Open' : f === 'closed' ? 'Gesloten' : 'Alles'}
                    </Button>
                  ))}
                </div>
                {trades.loading && !trades.data && <LoadingState />}
                {trades.error && <ErrorState error={trades.error} onRetry={trades.reload} />}
                {trades.data && list.length === 0 && <p className="muted">{filter === 'open' ? 'Geen open paper trades.' : 'Nog geen trades in deze lijst.'}</p>}
                <ul className="entity-list">
                  {list.map((t) => (
                    <li key={t.id} className="entity-row">
                      <button type="button" className="entity-row__btn" aria-current={open?.id === t.id} onClick={() => setOpenId(t.id)}>
                        <span>
                          <strong>{t.instrument}</strong> {t.direction} <span className="muted small">{t.strategy ?? ''}</span>
                        </span>
                        <span className="chips">
                          <Chip tone={t.kind === 'paper' ? 'cyan' : 'neutral'}>{t.kind === 'paper' ? 'paper' : 'eerder'}</Chip>
                          {t.metrics.pnl !== undefined ? <Chip tone={t.metrics.pnl >= 0 ? 'mint' : 'rose'}>{money(t.metrics.pnl, currency)}</Chip> : <Chip tone="amber">open</Chip>}
                          {t.metrics.missing.length > 0 && <Chip tone="amber">{t.metrics.missing.length} ontbreekt</Chip>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Panel>
              {open && <TradeDetail key={open.id} t={open} currency={currency} onChanged={trades.reload} />}
            </div>
          </div>
        )}
        {view === 'risk' && (
          <div className="two-col">
            <div className="stack">
              {o && <AccountsPanel o={o} reload={bot.reload} />}
              {g && <RiskPolicyPanel policy={g.policy} lossToday={g.lossToday ?? 0} lossThisWeek={g.lossThisWeek} tradesToday={g.tradesToday} currency={currency} onSaved={guard.reload} />}
              <LiveTradingPanel conditions={g ? liveTradingChecklist({ marketState: g.market.check.state, trades: trades.data ?? [], policy: g.policy, kill: g.kill }) : undefined} />
            </div>
            <div className="stack">
              <DailyReportPanel currency={currency} version={logVersion} />
              <TradingLogPanel version={logVersion} />
            </div>
          </div>
        )}
        {view === 'market' && (
          <div className="two-col">
            <div className="stack">
              {g && <WatchlistPanel marketConfigured={g.market.configured} />}
              <BrokersPanel />
            </div>
            <div className="stack">
              {o && <EventsPanel o={o} reload={bot.reload} />}
              {g && <MarketPanel market={g.market} />}
            </div>
          </div>
        )}
        {view === 'analysis' && (
          <div className="two-col">
            <div className="stack">
              <AnalysisForm onCreated={() => analyses.reload()} />
              <BacktestPanel currency={currency} strategies={strategies} />
            </div>
            <div className="stack">
              <EvaluationPanel currency={currency} demo={mode === 'demo'} version={(trades.data ?? []).map((t) => t.id + t.updatedAt).join()} />
              <Panel title="Analyses">
                {analyses.loading && !analyses.data && <LoadingState />}
                {analyses.error && <ErrorState error={analyses.error} onRetry={analyses.reload} />}
                {analyses.data?.length === 0 && <p className="muted">Nog geen analyses.</p>}
                {removeAnalysis.error && <ErrorState error={removeAnalysis.error} />}
                <div className="stack">
                  {analyses.data?.map((a) => (
                    <AnalysisView key={a.id} a={a} onDelete={() => void removeAnalysis.run(a.id)} />
                  ))}
                </div>
              </Panel>
            </div>
          </div>
        )}
      </div>
      <TradingRules />
      <Disclaimer />
    </div>
  );
}

function TradeDetail({ t, currency, onChanged }: { t: TradeWithMetrics; currency: string; onChanged: () => void }) {
  const update = useAction(api.updateTrade);
  const close = useAction(api.closeTrade);
  const remove = useAction(api.deleteTrade);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const onClose = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const fees = String(f.get('fees') ?? '').trim();
    if (await close.run(t.id, { exitPrice: Number(String(f.get('exit')).replace(',', '.')), fees: fees ? Number(fees.replace(',', '.')) : undefined })) onChanged();
  };
  const onJournal = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get('journal') ?? '').trim();
    if (text && (await update.run(t.id, { journal: text }))) {
      form.reset();
      onChanged();
    }
  };
  const onReview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const followed = String(f.get('followed'));
    const ok = await update.run(t.id, {
      review: { followedPlan: followed === 'yes' ? true : followed === 'no' ? false : null, lesson: String(f.get('lesson') ?? '').trim() },
      hypothesis: { outcome: f.get('outcome') as HypothesisOutcome },
    });
    if (ok) onChanged();
  };

  return (
    <Panel label={t.kind === 'paper' ? 'paper trade · nepgeld' : 'eerdere trade · door jou ingevuld'} title={`${t.instrument} ${t.direction}`}>
      <div className="stack-s">
        <div className="chips">
          <OriginBadge origin={t.origin} detail="koersen door jou ingevuld" />
          <span className="muted small">
            geopend {formatDate(t.openedAt)}
            {t.closedAt && ` · gesloten ${formatDate(t.closedAt)}`}
          </span>
        </div>
        <dl className="run__plan">
          <dt>Instap × aantal</dt>
          <dd>
            {t.entryPrice} × {t.quantity}
          </dd>
          <dt>Stop / doel</dt>
          <dd>
            {t.stopPrice ?? '—'} / {t.targetPrice ?? '—'}
          </dd>
          {t.exitPrice !== undefined && (
            <>
              <dt>Slotkoers</dt>
              <dd>{t.exitPrice}</dd>
            </>
          )}
          <dt>Kosten</dt>
          <dd>{t.fees === undefined ? 'niet ingevuld' : money(t.fees, currency)}</dd>
        </dl>
        <MetricsView m={t.metrics} currency={currency} />

        <h4 className="trading-h">Hypothese ({HYPOTHESIS_OUTCOME_LABELS[t.hypothesis.outcome]})</h4>
        <p>{t.hypothesis.statement || <span className="muted">Geen hypothese opgeschreven.</span>}</p>
        <dl className="run__plan">
          <dt>Aannames</dt>
          <dd>{t.hypothesis.assumptions.length ? t.hypothesis.assumptions.join('; ') : <span className="muted">geen</span>}</dd>
          <dt>Fout als</dt>
          <dd>{t.hypothesis.invalidation || <span className="muted">niet opgeschreven</span>}</dd>
        </dl>

        {t.status === 'open' && (
          <form className="form" onSubmit={onClose} aria-label="Paper trade sluiten">
            <h4 className="trading-h">Paper trade sluiten</h4>
            <p className="muted small">Typ de koers waartegen je de oefentrade sluit. Er wordt niets verkocht.</p>
            <div className="trading-grid">
              <Field label="Slotkoers">{(id) => <input id={id} className="ui-input" name="exit" type="number" min="0" step="any" required />}</Field>
              <Field label="Kosten (optioneel)">{(id) => <input id={id} className="ui-input" name="fees" type="number" min="0" step="any" defaultValue={t.fees} />}</Field>
            </div>
            {close.error && <ErrorState error={close.error} />}
            <div>
              <Button type="submit" disabled={close.busy}>Sluiten</Button>
            </div>
          </form>
        )}

        <h4 className="trading-h">Logboek</h4>
        {t.journal.length === 0 && <p className="muted small">Nog geen notities.</p>}
        <ol className="trading-journal">
          {t.journal.map((j) => (
            <li key={j.at + j.text}>
              <span className="muted small">{formatDate(j.at)}</span> {j.text}
            </li>
          ))}
        </ol>
        <form className="row" onSubmit={onJournal}>
          <label className="visually-hidden" htmlFor={`journal-${t.id}`}>
            Notitie toevoegen
          </label>
          <input id={`journal-${t.id}`} className="ui-input" name="journal" maxLength={4000} placeholder="Wat zie je, wat voel je, wat doe je?" />
          <Button type="submit" small disabled={update.busy}>
            Toevoegen
          </Button>
        </form>

        {t.status === 'closed' && (
          <form className="form" onSubmit={onReview} aria-label="Terugblik">
            <h4 className="trading-h">Terugblik</h4>
            <div className="trading-grid">
              <Field label="Plan gevolgd?">
                {(id) => (
                  <select id={id} className="ui-input" name="followed" defaultValue={t.review?.followedPlan === true ? 'yes' : t.review?.followedPlan === false ? 'no' : 'unknown'}>
                    <option value="unknown">weet ik niet</option>
                    <option value="yes">ja</option>
                    <option value="no">nee</option>
                  </select>
                )}
              </Field>
              <Field label="Hypothese">
                {(id) => (
                  <select id={id} className="ui-input" name="outcome" defaultValue={t.hypothesis.outcome}>
                    {HYPOTHESIS_OUTCOMES.map((o) => (
                      <option key={o} value={o}>
                        {HYPOTHESIS_OUTCOME_LABELS[o]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            <Field label="Les">{(id) => <textarea id={id} className="ui-textarea" name="lesson" rows={2} maxLength={2000} defaultValue={t.review?.lesson} />}</Field>
            <div>
              <Button type="submit" disabled={update.busy}>Terugblik opslaan</Button>
            </div>
          </form>
        )}
        {update.error && <ErrorState error={update.error} />}

        <div className="row">
          {!confirmDelete ? (
            <Button small variant="danger" onClick={() => setConfirmDelete(true)}>
              Trade verwijderen
            </Button>
          ) : (
            <>
              <span className="small">Deze trade en het logboek ervan verwijderen?</span>
              <Button small variant="danger" disabled={remove.busy} onClick={async () => (await remove.run(t.id)) && onChanged()}>
                Ja, verwijderen
              </Button>
              <Button small onClick={() => setConfirmDelete(false)}>
                Annuleren
              </Button>
            </>
          )}
        </div>
        {remove.error && <ErrorState error={remove.error} />}
      </div>
    </Panel>
  );
}
