import { useEffect, useState, type FormEvent } from 'react';
import { EUR_PER_USD, STANDARD_LIMITS, STANDARD_LIMITS_EUR, type BudgetLevel, type CostSettings } from '@sbos/types';
import { Button, ErrorState, LoadingState, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import { CostLog } from '../costs/CostLog';
import { ModePicker } from '../costs/ModePicker';
import { Payments } from '../costs/Payments';
import { Progress } from './AgentCard';
import { tokens, usageLine, money, when, type Signal } from './labels';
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
        intro="Wat alles mag kosten en wat het echt kostte. Vóór elke betaalde actie zie je het bedrag en geef je zelf akkoord. Deze app koopt nooit tegoed en laadt nooit automatisch bij."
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
            <BudgetKpi label="deze week" used={u.week?.costUsd} budget={u.settings.weeklyBudgetUsd} level={u.weeklyLevel ?? 0} />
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
            <Limits settings={u.settings} rate={u.eurPerUsd ?? EUR_PER_USD} onSaved={usage.reload} />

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
                        <span className="mono">{money(b.usage.costUsd)}</span>
                      </span>
                      <span className="muted">
                        {b.usage.calls} aanroepen · {tokens(b.usage.inputTokens + b.usage.outputTokens)} tokens
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <CostLog names={names} />
            <Payments />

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
                      <span className="mono">{r.model}</span> · {r.agentId ? names.get(r.agentId) : 'overig'} · {tokens(r.inputTokens)} in / {tokens(r.outputTokens)} uit · {money(r.costUsd)} · <span className="muted">{r.purpose}</span>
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
      <span className="kpi__value">{money(used)}</span>
      <span className="kpi__label">
        {label} {budget ? `van ${money(budget)} (${pct}%)` : '· geen limiet ingesteld'}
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

const MONEY = [
  { key: 'maxCostPerJobUsd', label: 'Per opdracht (euro, leeg = geen limiet)', standard: STANDARD_LIMITS_EUR.task },
  { key: 'dailyBudgetUsd', label: 'Per dag (euro, leeg = geen limiet)', standard: STANDARD_LIMITS_EUR.day },
  { key: 'weeklyBudgetUsd', label: 'Per week (euro, leeg = geen limiet)', standard: STANDARD_LIMITS_EUR.week },
  { key: 'monthlyBudgetUsd', label: 'Per maand (euro, leeg = geen limiet)', standard: STANDARD_LIMITS_EUR.month },
] as const;
const COUNTS = [
  { key: 'maxStepsPerJob', label: 'Maximaal aantal stappen per opdracht', min: 1, max: 50, standard: STANDARD_LIMITS.maxStepsPerJob },
  { key: 'maxRetries', label: 'Maximaal aantal keer opnieuw proberen', min: 0, max: 10, standard: STANDARD_LIMITS.maxRetries },
  { key: 'maxParallelAgents', label: 'Agents die tegelijk werken', min: 1, max: 5, standard: STANDARD_LIMITS.maxParallelAgents },
  { key: 'maxTokensPerJob', label: 'Maximaal aantal tokens per opdracht', min: 2000, max: 5_000_000, standard: STANDARD_LIMITS.maxTokensPerJob },
  { key: 'automationErrorLimit', label: 'Automation uitzetten na zoveel mislukte runs op rij', min: 1, max: 20 },
  { key: 'maxAutomationRunsPerDay', label: 'Automation-runs per dag', min: 0, max: 100 },
  { key: 'maxWebSearchesPerDay', label: 'Webzoekopdrachten per dag (0 = zoeken uit)', min: 0, max: 200 },
  { key: 'maxSearchesPerResearch', label: 'Zoekopdrachten per onderzoek', min: 1, max: 10 },
] as const;
type MoneyKey = (typeof MONEY)[number]['key'];
type CountKey = (typeof COUNTS)[number]['key'];

function Limits({ settings, rate, onSaved }: { settings: CostSettings; rate: number; onSaved: () => void }) {
  const stored = (): Record<MoneyKey | CountKey, string> =>
    Object.fromEntries([
      ...MONEY.map(({ key }) => [key, settings[key] === undefined ? '' : (settings[key]! * rate).toFixed(2).replace('.', ',')]),
      ...COUNTS.map(({ key }) => [key, String(settings[key] ?? '')]),
    ]) as Record<MoneyKey | CountKey, string>;
  const [form, setForm] = useState(stored);
  const [mode, setMode] = useState(settings.mode);
  const [deep, setDeep] = useState(settings.allowDeepModel);
  const [saved, setSaved] = useState(false);
  const save = useAction((p: Parameters<typeof api.updateCosts>[0]) => api.updateCosts(p));
  const key = JSON.stringify(stored());
  useEffect(() => {
    setForm(stored());
    setMode(settings.mode);
    setDeep(settings.allowDeepModel);
    // only when the stored values change, not on every poll
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, settings.mode, settings.allowDeepModel]);
  const set = (k: MoneyKey | CountKey, v: string) => (setForm((f) => ({ ...f, [k]: v })), setSaved(false));

  const invalid = MONEY.some(({ key: k }) => Number.isNaN(num(form[k]))) || COUNTS.some(({ key: k, min, max }) => !(form[k].trim() !== '' && Number.isInteger(Number(form[k])) && Number(form[k]) >= min && Number(form[k]) <= max));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    const before = stored();
    // Only what you changed is sent, so an amount you left alone keeps its exact value.
    const patch = {
      ...Object.fromEntries(MONEY.filter(({ key: k }) => form[k] !== before[k]).map(({ key: k }) => [k, num(form[k]) === null ? null : num(form[k])! / rate])),
      ...Object.fromEntries(COUNTS.filter(({ key: k }) => form[k] !== before[k]).map(({ key: k }) => [k, Number(form[k])])),
      mode,
      allowDeepModel: deep,
    };
    const res = await save.run(patch as Parameters<typeof api.updateCosts>[0]);
    if (res) {
      setSaved(true);
      onSaved();
      window.dispatchEvent(new Event(COSTS_CHANGED));
    }
  };
  const standard = () => {
    setForm((f) => ({
      ...f,
      ...Object.fromEntries(MONEY.map((m) => [m.key, m.standard.toFixed(2).replace('.', ',')])),
      ...Object.fromEntries(COUNTS.flatMap((c) => ('standard' in c ? [[c.key, String(c.standard)]] : []))),
    }));
    setSaved(false);
  };

  return (
    <form className="glass limits" onSubmit={(e) => void submit(e)} aria-labelledby="c-limits">
      <h2 id="c-limits" className="home__heading">
        Limieten
      </h2>
      <ModePicker value={mode} onChange={(m) => (setMode(m), setSaved(false))} />
      {MONEY.map((m) => (
        <label key={m.key} className="small">
          {m.label}
          <input className="ui-input" inputMode="decimal" value={form[m.key]} onChange={(e) => set(m.key, e.target.value)} />
        </label>
      ))}
      {COUNTS.map((c) => (
        <label key={c.key} className="small">
          {c.label}
          <input className="ui-input" type="number" min={c.min} max={c.max} value={form[c.key]} onChange={(e) => set(c.key, e.target.value)} />
        </label>
      ))}
      <label className="small check">
        <input type="checkbox" checked={deep} onChange={(e) => (setDeep(e.target.checked), setSaved(false))} /> Opus toestaan voor complexe analyses en code (alleen bij Volledige productie)
      </label>
      <p className="muted small">Je krijgt een melding bij 50% en een waarschuwing bij 80%. Bij 100% start er geen nieuwe betaalde stap; de stap die loopt, wordt afgemaakt en alles blijft bewaard. De app verhoogt een limiet nooit zelf. Per opdracht worden hooguit {STANDARD_LIMITS.maxShortsPerOrder} Shorts gemaakt.</p>
      <div className="inline-actions">
        <Button type="submit" variant="primary" disabled={save.busy || invalid}>
          Opslaan
        </Button>
        <Button type="button" onClick={standard}>
          Standaardlimieten invullen
        </Button>
        {saved && (
          <span className="small sig-text--teal" role="status">
            Opgeslagen
          </span>
        )}
      </div>
      {invalid && <p className="small sig-text--rose">Controleer de getallen: bedragen zijn hoger dan 0, en de aantallen blijven binnen hun grenzen (minstens 2.000 tokens).</p>}
      {save.error && <ErrorState error={save.error} />}
    </form>
  );
}
