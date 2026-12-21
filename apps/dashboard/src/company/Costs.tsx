import { useEffect, useState, type FormEvent } from 'react';
import type { BudgetLevel, CostSettings } from '@sbos/types';
import { Button, ErrorState, LoadingState, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import { Progress } from './AgentCard';
import { tokens, usageLine, usd, when, type Signal } from './labels';
import '../home/home.css';
import './company.css';

/** Fired when the pause or limits change, so the status bar and this page agree at once. */
export const COSTS_CHANGED = 'sbos:costs-changed';

const LEVEL_SIGNAL: Record<BudgetLevel, Signal> = { 0: 'teal', 50: 'teal', 80: 'gold', 100: 'rose' };

/** Which model does what. The names come from the live connection check when there is one. */
const TIERS = [
  { id: 'fast', name: 'Haiku', use: 'Eenvoudige taken: korte samenvattingen van bestanden en projecten.' },
  { id: 'standard', name: 'Sonnet', use: 'Gewone opdrachten: content, marketing, YouTube-ideeën, planning en vragen aan je bestanden.' },
  { id: 'deep', name: 'Opus', use: 'Alleen complexe analyses en code: code uitleggen, wijzigingen beoordelen, featureplannen, trading- en kanaalanalyses.' },
] as const;

/** Cost control: limits, per-task caps, the pause button and costs per agent and per model. */
export function Costs({ mode, status }: SectionProps) {
  const usage = useApi(() => api.usage(), [mode], 5000);
  const agents = useApi(() => api.agents(), [mode], 30_000);
  const records = useApi(() => api.costRecords(20), [mode], 10_000);
  const names = new Map(agents.data?.map((a) => [a.id, a.name]));
  const pause = useAction((p: boolean) => api.setPaused(p));
  const modelMeta = status.data?.providers.find((p) => p.provider === 'model')?.meta as Record<string, string> | undefined;
  const u = usage.data;
  useEffect(() => {
    const on = () => usage.reload();
    window.addEventListener(COSTS_CHANGED, on);
    return () => window.removeEventListener(COSTS_CHANGED, on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="company">
      <SectionHeader
        title="Kosten"
        intro="Grenzen voor wat het taalmodel mag kosten, per dag, per maand en per opdracht. Deze app koopt nooit tegoed en laadt nooit automatisch bij: dat doe je alleen zelf in de Claude Console."
        actions={
          u && (
            <Button
              variant={u.settings.paused ? 'primary' : undefined}
              disabled={pause.busy}
              onClick={async () => {
                await pause.run(!u.settings.paused);
                window.dispatchEvent(new Event(COSTS_CHANGED));
              }}
            >
              {u.settings.paused ? 'Hervatten' : 'Alles pauzeren'}
            </Button>
          )
        }
      />
      {usage.loading && <LoadingState label="Kosten laden" />}
      {usage.error && !u && <ErrorState error={usage.error} onRetry={usage.reload} />}
      {usage.stale && <StaleNotice updatedAt={usage.updatedAt} onRetry={usage.reload} />}
      {pause.error && <ErrorState error={pause.error} />}

      {u && (
        <>
          {u.settings.paused && (
            <p className="app-notice pause-notice" role="status">
              Alles staat op pauze sinds {when(u.settings.pausedAt)}. Er gaat niets naar het taalmodel, de Task Queue start niets en automations draaien niet.
            </p>
          )}

          <ul className="kpis" aria-label="Budget">
            <BudgetKpi label="vandaag" used={u.today.costUsd} budget={u.settings.dailyBudgetUsd} level={u.dailyLevel} />
            <BudgetKpi label="deze maand" used={u.month.costUsd} budget={u.settings.monthlyBudgetUsd} level={u.monthlyLevel} />
            <li className="kpi sig--silver">
              <span className="kpi__value">{tokens(u.month.inputTokens + u.month.outputTokens)}</span>
              <span className="kpi__label">tokens deze maand · {u.month.calls} aanroepen</span>
            </li>
            <li className={`kpi sig--${u.settings.maxWebSearchesPerDay && u.searchesToday >= u.settings.maxWebSearchesPerDay ? 'gold' : 'silver'}`}>
              <span className="kpi__value">{u.searchesToday}</span>
              <span className="kpi__label">webzoekopdrachten vandaag (max {u.settings.maxWebSearchesPerDay})</span>
            </li>
          </ul>

          <div className="company__grid">
            <Limits settings={u.settings} onSaved={usage.reload} />

            <section className="glass" aria-labelledby="c-models">
              <h2 id="c-models" className="home__heading">
                Welk model doet wat
              </h2>
              <ul className="side-list">
                {TIERS.map((t) => (
                  <li key={t.id} className={t.id === 'deep' && !u.settings.allowDeepModel ? 'is-off' : undefined}>
                    <strong>{t.name}</strong> <span className="mono small muted">{modelMeta?.[t.id] ?? ''}</span>
                    <p className="small muted tier-use">{t.use}</p>
                    {t.id === 'deep' && !u.settings.allowDeepModel && <p className="small sig-text--gold">Uitgezet: dit werk loopt nu op Sonnet.</p>}
                  </li>
                ))}
              </ul>
              {u.byModel.length > 0 && (
                <>
                  <h3 className="small company__sub">Deze maand per model</h3>
                  <ul className="side-list small">
                    {u.byModel.map((m) => (
                      <li key={m.model} className="side-list__row">
                        <span className="mono">{m.model}</span>
                        <span>{usageLine(m.usage)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="glass" aria-labelledby="c-agents">
              <h2 id="c-agents" className="home__heading">
                Kosten per agent (deze maand)
              </h2>
              {u.byAgent.length === 0 ? (
                <p className="muted small">Nog geen modelgebruik deze maand.</p>
              ) : (
                <ul className="side-list small">
                  {u.byAgent.map((b) => (
                    <li key={b.agentId}>
                      <span className="side-list__row">
                        <span>{b.agentId === 'other' ? 'Studio’s en overig' : (names.get(b.agentId) ?? b.agentId)}</span>
                        <span className="mono">{usd(b.usage.costUsd)}</span>
                      </span>
                      <span className="muted">
                        {b.usage.calls} aanroepen · {tokens(b.usage.inputTokens + b.usage.outputTokens)} tokens
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="glass company__wide" aria-labelledby="c-calls">
              <h2 id="c-calls" className="home__heading">
                Laatste modelaanroepen
              </h2>
              {records.data?.length === 0 && <p className="muted small">Nog geen aanroepen.</p>}
              <ol className="log-list">
                {records.data?.map((r) => (
                  <li key={r.id} className="log-row">
                    <span className="mono small muted">{when(r.at)}</span>
                    <span className="small">
                      <span className="mono">{r.model}</span> · {r.agentId ? names.get(r.agentId) : 'overig'} · {tokens(r.inputTokens)} in / {tokens(r.outputTokens)} uit · {usd(r.costUsd)} · <span className="muted">{r.purpose}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <p className="muted small">{u.priceNote}</p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function BudgetKpi({ label, used, budget, level }: { label: string; used?: number; budget?: number; level: BudgetLevel }) {
  const pct = budget ? Math.min(100, Math.round(((used ?? 0) / budget) * 100)) : undefined;
  return (
    <li className={`kpi sig--${budget ? LEVEL_SIGNAL[level] : 'silver'}`}>
      <span className="kpi__value">{usd(used)}</span>
      <span className="kpi__label">
        {label} {budget ? `van ${usd(budget)} (${pct}%)` : '· geen limiet ingesteld'}
      </span>
      {pct !== undefined && <Progress value={pct} />}
      {level >= 50 && <span className={`small sig-text--${LEVEL_SIGNAL[level]}`}>{level === 100 ? 'Limiet bereikt: nieuwe aanroepen worden geweigerd.' : `${level}% bereikt.`}</span>}
    </li>
  );
}

/** Empty field = no limit. Numbers use a dot or a comma. */
const num = (v: string) => {
  const n = Number(v.replace(',', '.'));
  return v.trim() === '' ? null : Number.isFinite(n) && n > 0 ? n : NaN;
};

function Limits({ settings, onSaved }: { settings: CostSettings; onSaved: () => void }) {
  const [daily, setDaily] = useState('');
  const [monthly, setMonthly] = useState('');
  const [steps, setSteps] = useState('');
  const [tok, setTok] = useState('');
  const [runs, setRuns] = useState('');
  const [searchDay, setSearchDay] = useState('');
  const [searchEach, setSearchEach] = useState('');
  const [deep, setDeep] = useState(true);
  const [perJob, setPerJob] = useState('');
  const [errLimit, setErrLimit] = useState('3');
  const [saved, setSaved] = useState(false);
  const save = useAction((p: Parameters<typeof api.updateCosts>[0]) => api.updateCosts(p));
  useEffect(() => {
    setDaily(settings.dailyBudgetUsd?.toString() ?? '');
    setMonthly(settings.monthlyBudgetUsd?.toString() ?? '');
    setSteps(String(settings.maxStepsPerJob));
    setTok(String(settings.maxTokensPerJob));
    setRuns(String(settings.maxAutomationRunsPerDay));
    setSearchDay(String(settings.maxWebSearchesPerDay));
    setSearchEach(String(settings.maxSearchesPerResearch));
    setDeep(settings.allowDeepModel);
    setPerJob(settings.maxCostPerJobUsd?.toString() ?? '');
    setErrLimit(String(settings.automationErrorLimit ?? 3));
    // only when the stored values change, not on every poll
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.dailyBudgetUsd, settings.monthlyBudgetUsd, settings.maxStepsPerJob, settings.maxTokensPerJob, settings.maxAutomationRunsPerDay, settings.maxWebSearchesPerDay, settings.maxSearchesPerResearch, settings.allowDeepModel, settings.maxCostPerJobUsd, settings.automationErrorLimit]);

  const values = { dailyBudgetUsd: num(daily), monthlyBudgetUsd: num(monthly), maxStepsPerJob: Number(steps), maxTokensPerJob: Number(tok), maxAutomationRunsPerDay: Number(runs), maxWebSearchesPerDay: Number(searchDay), maxSearchesPerResearch: Number(searchEach), maxCostPerJobUsd: num(perJob), automationErrorLimit: Number(errLimit) };
  const invalid = Number.isNaN(values.dailyBudgetUsd) || Number.isNaN(values.monthlyBudgetUsd) || !(values.maxStepsPerJob >= 1) || !(values.maxTokensPerJob >= 2000) || !(values.maxAutomationRunsPerDay >= 0) || !(values.maxWebSearchesPerDay >= 0) || !(values.maxSearchesPerResearch >= 1 && values.maxSearchesPerResearch <= 10) || Number.isNaN(values.maxCostPerJobUsd) || !(Number.isInteger(values.automationErrorLimit) && values.automationErrorLimit >= 1 && values.automationErrorLimit <= 20);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    const res = await save.run({ ...values, allowDeepModel: deep } as Parameters<typeof api.updateCosts>[0]);
    if (res) {
      setSaved(true);
      onSaved();
      window.dispatchEvent(new Event(COSTS_CHANGED));
    }
  };

  return (
    <form className="glass limits" onSubmit={(e) => void submit(e)} aria-labelledby="c-limits" onChange={() => setSaved(false)}>
      <h2 id="c-limits" className="home__heading">
        Limieten
      </h2>
      <label className="small">
        Dagelijkse limiet (USD, leeg = geen)
        <input className="ui-input" inputMode="decimal" value={daily} onChange={(e) => setDaily(e.target.value)} />
      </label>
      <label className="small">
        Maandelijkse limiet (USD, leeg = geen)
        <input className="ui-input" inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
      </label>
      <label className="small">
        Maximaal aantal stappen per opdracht
        <input className="ui-input" type="number" min={1} max={50} value={steps} onChange={(e) => setSteps(e.target.value)} />
      </label>
      <label className="small">
        Maximaal aantal tokens per opdracht
        <input className="ui-input" type="number" min={2000} step={1000} value={tok} onChange={(e) => setTok(e.target.value)} />
      </label>
      <label className="small">
        Maximale kosten per opdracht of run (USD, leeg = geen)
        <input className="ui-input" inputMode="decimal" value={perJob} onChange={(e) => setPerJob(e.target.value)} />
      </label>
      <label className="small">
        Automation uitzetten na zoveel mislukte runs op rij
        <input className="ui-input" type="number" min={1} max={20} value={errLimit} onChange={(e) => setErrLimit(e.target.value)} />
      </label>
      <label className="small">
        Maximaal aantal automation-runs per dag
        <input className="ui-input" type="number" min={0} max={100} value={runs} onChange={(e) => setRuns(e.target.value)} />
      </label>
      <label className="small">
        Maximaal aantal webzoekopdrachten per dag (0 = zoeken uit; $0,01 per stuk)
        <input className="ui-input" type="number" min={0} max={200} value={searchDay} onChange={(e) => setSearchDay(e.target.value)} />
      </label>
      <label className="small">
        Maximaal aantal zoekopdrachten per onderzoek (1–10)
        <input className="ui-input" type="number" min={1} max={10} value={searchEach} onChange={(e) => setSearchEach(e.target.value)} />
      </label>
      <label className="small check">
        <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} /> Opus toestaan voor complexe analyses en code
      </label>
      <p className="muted small">Je krijgt een waarschuwing bij 50% en 80% van een limiet. Bij 100% stopt alles wat het model gebruikt, tot de periode voorbij is of je de limiet verhoogt.</p>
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
      {invalid && <p className="small sig-text--rose">Controleer de getallen: limieten zijn positief, minstens 1 stap en 2.000 tokens.</p>}
      {save.error && <ErrorState error={save.error} />}
    </form>
  );
}

