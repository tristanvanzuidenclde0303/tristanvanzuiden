import { useState, type FormEvent } from 'react';
import {
  ANALYSIS_KINDS,
  ANALYSIS_KIND_LABELS,
  HYPOTHESIS_OUTCOME_LABELS,
  tradeMetrics,
  type AnalysisKind,
  type PaperAccount,
  type TradeDirection,
  type TradeKind,
  type TradeMetrics,
  type TradingAnalysis,
  type TradingEvaluation,
} from '@sbos/types';
import { Button, Chip, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';

/** Always visible: what Trading Lab is, and what it never does. */
export function TradingRules() {
  return (
    <section className="trading-rules" aria-label="Wat Trading Lab is en niet is">
      <p>
        <strong>Alleen analyse, educatie en paper trading.</strong> Paper trading is oefenen met nepgeld. Er is geen koppeling met een broker of exchange. Koersen typ je zelf, of je leest ze uit een officiële bron die alleen kan lezen; elke koers toont dan de bron en het tijdstip.
      </p>
      <ul>
        <li>Plaatst nooit een echte order. De bot oefent alleen met virtueel geld, en pas na jouw goedkeuring.</li>
        <li>Verplaatst nooit geld en wijzigt nooit een brokeraccount.</li>
        <li>Geeft geen financieel advies. Een analyse of scenario is een mogelijkheid, nooit een zekerheid.</li>
      </ul>
    </section>
  );
}

const nf = (n: number | undefined, digits = 2) => (n === undefined ? '—' : n.toLocaleString('nl-NL', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
export const money = (n: number | undefined, currency = 'EUR') => (n === undefined ? '—' : n.toLocaleString('nl-NL', { style: 'currency', currency }));
const pct = (n: number | undefined) => (n === undefined ? '—' : `${(n * 100).toLocaleString('nl-NL', { maximumFractionDigits: 0 })}%`);

/** Risk, reward, missing data and warnings for one trade. */
export function MetricsView({ m, currency }: { m: TradeMetrics; currency: string }) {
  return (
    <div className="stack-s">
      <dl className="run__plan">
        <dt>Risico tot de stop</dt>
        <dd>
          {money(m.risk, currency)}
          {m.riskPct !== undefined && <span className="muted"> ({nf(m.riskPct, 1)}% van je nepkapitaal)</span>}
        </dd>
        <dt>Mogelijke opbrengst bij het doel</dt>
        <dd>{money(m.reward, currency)}</dd>
        <dt>Opbrengst / risico</dt>
        <dd>{m.rewardRisk === undefined ? '—' : nf(m.rewardRisk)}</dd>
        {m.pnl !== undefined && (
          <>
            <dt>Resultaat</dt>
            <dd className={m.pnl >= 0 ? 'text-mint' : 'text-rose'}>
              {money(m.pnl, currency)}
              {m.rMultiple !== undefined && <span className="muted"> ({nf(m.rMultiple)} R)</span>}
            </dd>
          </>
        )}
      </dl>
      {m.warnings.length > 0 && (
        <ul className="trading-list trading-list--warn" aria-label="Waarschuwingen">
          {m.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {m.missing.length > 0 && (
        <div>
          <h4 className="trading-h">Ontbreekt</h4>
          <ul className="trading-list">
            {m.missing.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function AccountPanel({ account, equity, onSaved }: { account: (PaperAccount & { isDefault: boolean }) | undefined; equity?: number; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const save = useAction(api.setTradingAccount);
  if (!account) return <Panel title="Paper-account"><LoadingState /></Panel>;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await save.run({ startingCapital: Number(f.get('capital')), currency: String(f.get('currency')).toUpperCase(), maxRiskPct: Number(f.get('risk')) });
    if (ok) {
      setEditing(false);
      onSaved();
    }
  };
  return (
    <Panel label="nepgeld" title="Paper-account" actions={!editing && <Button small onClick={() => setEditing(true)}>Aanpassen</Button>}>
      {!editing ? (
        <dl className="run__plan">
          <dt>Startkapitaal (nep)</dt>
          <dd>
            {money(account.startingCapital, account.currency)}
            {account.isDefault && <span className="muted"> (standaardwaarde)</span>}
          </dd>
          <dt>Nu, na gesloten paper trades</dt>
          <dd>{money(equity ?? account.startingCapital, account.currency)}</dd>
          <dt>Jouw grens per trade</dt>
          <dd>{nf(account.maxRiskPct, 1)}% risico</dd>
        </dl>
      ) : (
        <form className="form" onSubmit={submit}>
          <div className="trading-grid">
            <Field label="Startkapitaal (nep)">{(id) => <input id={id} className="ui-input" name="capital" type="number" min="1" step="any" required defaultValue={account.startingCapital} />}</Field>
            <Field label="Valuta">{(id) => <input id={id} className="ui-input" name="currency" required pattern="[A-Za-z]{3}" maxLength={3} defaultValue={account.currency} />}</Field>
            <Field label="Max. risico per trade (%)">{(id) => <input id={id} className="ui-input" name="risk" type="number" min="0.1" max="100" step="0.1" required defaultValue={account.maxRiskPct} />}</Field>
          </div>
          {save.error && <ErrorState error={save.error} />}
          <div className="row">
            <Button type="submit" variant="primary" disabled={save.busy}>Opslaan</Button>
            <Button onClick={() => setEditing(false)}>Annuleren</Button>
          </div>
        </form>
      )}
    </Panel>
  );
}

const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').trim().replace(',', '.');
  return s === '' ? undefined : Number(s);
};

/** Paper trade or a past trade, with hypothesis, assumptions and invalidation. Shows risk before saving. */
export function NewTrade({ account, onCreated }: { account: PaperAccount | undefined; onCreated: () => void }) {
  const [kind, setKind] = useState<TradeKind>('paper');
  const [preview, setPreview] = useState<TradeMetrics>();
  const create = useAction(api.createTrade);

  const read = (form: HTMLFormElement) => {
    const f = new FormData(form);
    return {
      kind,
      instrument: String(f.get('instrument') ?? '').trim(),
      direction: f.get('direction') as TradeDirection,
      strategy: String(f.get('strategy') ?? '').trim() || undefined,
      entryPrice: num(f.get('entry')),
      quantity: num(f.get('quantity')),
      stopPrice: num(f.get('stop')),
      targetPrice: num(f.get('target')),
      fees: num(f.get('fees')),
      exitPrice: kind === 'past' ? num(f.get('exit')) : undefined,
      closedAt: kind === 'past' && f.get('closedAt') ? String(f.get('closedAt')) : undefined,
      openedAt: f.get('openedAt') ? String(f.get('openedAt')) : undefined,
      hypothesis: {
        statement: String(f.get('statement') ?? '').trim(),
        assumptions: String(f.get('assumptions') ?? '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        invalidation: String(f.get('invalidation') ?? '').trim(),
      },
      note: String(f.get('note') ?? '').trim() || undefined,
    };
  };

  const onChange = (e: FormEvent<HTMLFormElement>) => {
    const t = read(e.currentTarget);
    if (!t.entryPrice || !t.quantity || !t.direction) return setPreview(undefined);
    setPreview(
      tradeMetrics(
        { ...t, entryPrice: t.entryPrice, quantity: t.quantity, status: t.exitPrice !== undefined ? 'closed' : 'open', hypothesis: { ...t.hypothesis, outcome: 'open' } },
        kind === 'paper' ? account : undefined,
      ),
    );
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const ok = await create.run(read(form));
    if (ok) {
      form.reset();
      setPreview(undefined);
      onCreated();
    }
  };

  return (
    <Panel label="paper trading · logboek" title="Trade vastleggen">
      <form className="form" onSubmit={submit} onChange={onChange} aria-describedby="trade-help">
        <fieldset className="fieldset">
          <legend>Soort</legend>
          <div className="chips" role="radiogroup">
          <label className="ptt__toggle">
            <input type="radio" name="kind" checked={kind === 'paper'} onChange={() => setKind('paper')} /> Paper trade (nepgeld, nu openen)
          </label>
          <label className="ptt__toggle">
            <input type="radio" name="kind" checked={kind === 'past'} onChange={() => setKind('past')} /> Eerdere trade (zelf overgetypt, om van te leren)
          </label>
          </div>
        </fieldset>
        <p id="trade-help" className="muted small">
          Er wordt niets gekocht of verkocht. Jij typt alle koersen; de app rekent alleen risico en resultaat uit.
        </p>
        <div className="trading-grid">
          <Field label="Instrument">{(id) => <input id={id} className="ui-input" name="instrument" required maxLength={60} placeholder="bijv. AAPL of EUR/USD" />}</Field>
          <Field label="Richting">
            {(id) => (
              <select id={id} className="ui-input" name="direction" defaultValue="long">
                <option value="long">long (stijging)</option>
                <option value="short">short (daling)</option>
              </select>
            )}
          </Field>
          <Field label="Strategie (optioneel)">{(id) => <input id={id} className="ui-input" name="strategy" maxLength={120} placeholder="bijv. breakout" />}</Field>
          <Field label="Instapkoers">{(id) => <input id={id} className="ui-input" name="entry" type="number" min="0" step="any" required />}</Field>
          <Field label="Aantal">{(id) => <input id={id} className="ui-input" name="quantity" type="number" min="0" step="any" required />}</Field>
          <Field label="Kosten (optioneel)">{(id) => <input id={id} className="ui-input" name="fees" type="number" min="0" step="any" />}</Field>
          <Field label="Stop" hint="Waar je eruit gaat als je ongelijk hebt">{(id) => <input id={id} className="ui-input" name="stop" type="number" min="0" step="any" />}</Field>
          <Field label="Doel">{(id) => <input id={id} className="ui-input" name="target" type="number" min="0" step="any" />}</Field>
          {kind === 'past' && (
            <>
              <Field label="Instapdatum">{(id) => <input id={id} className="ui-input" name="openedAt" type="date" />}</Field>
              <Field label="Slotkoers">{(id) => <input id={id} className="ui-input" name="exit" type="number" min="0" step="any" />}</Field>
              <Field label="Slotdatum">{(id) => <input id={id} className="ui-input" name="closedAt" type="date" />}</Field>
            </>
          )}
        </div>
        <Field label="Hypothese: wat verwacht je en waarom?">{(id) => <textarea id={id} className="ui-textarea" name="statement" rows={2} maxLength={2000} />}</Field>
        <Field label="Aannames (één per regel)">{(id) => <textarea id={id} className="ui-textarea" name="assumptions" rows={2} />}</Field>
        <Field label="Invalidatie: wanneer is je idee fout?">{(id) => <input id={id} className="ui-input" name="invalidation" maxLength={1000} />}</Field>
        <Field label="Logboeknotitie (optioneel)">{(id) => <textarea id={id} className="ui-textarea" name="note" rows={2} maxLength={4000} />}</Field>
        {preview && (
          <div className="trading-preview" aria-live="polite">
            <h4 className="trading-h">Vooraf berekend</h4>
            <MetricsView m={preview} currency={account?.currency ?? 'EUR'} />
          </div>
        )}
        {create.error && <ErrorState error={create.error} />}
        <Button type="submit" variant="primary" disabled={create.busy}>
          {kind === 'paper' ? 'Paper trade openen' : 'Eerdere trade opslaan'}
        </Button>
      </form>
    </Panel>
  );
}

/** version changes whenever a trade changes, so the numbers follow the journal. */
export function EvaluationPanel({ currency, version, demo }: { currency: string; version: string; demo: boolean }) {
  const [kind, setKind] = useState<TradeKind | 'all'>('all');
  const ev = useApi(() => api.tradingEvaluation(kind), [kind, version]);
  return (
    <Panel label="eigen cijfers · geen model" title="Evaluatie van eerdere trades" actions={<Button small onClick={ev.reload}>Vernieuwen</Button>}>
      <div className="row">
        <label className="small">
          Welke trades?{' '}
          <select className="ui-input trading-inline" value={kind} onChange={(e) => setKind(e.target.value as TradeKind | 'all')}>
            <option value="all">alle</option>
            <option value="paper">paper trades</option>
            <option value="past">eerdere trades</option>
          </select>
        </label>
      </div>
      {ev.loading && !ev.data && <LoadingState />}
      {ev.error && <ErrorState error={ev.error} onRetry={ev.reload} />}
      {ev.data && <Evaluation e={ev.data} currency={currency} demo={demo} />}
    </Panel>
  );
}

function Evaluation({ e, currency, demo }: { e: TradingEvaluation; currency: string; demo: boolean }) {
  return (
    <div className="stack-s">
      <div className="chips">
        <OriginBadge origin={demo ? 'demo' : 'user'} detail="berekend uit wat je zelf invulde" />
      </div>
      <dl className="run__plan">
        <dt>Gesloten / open</dt>
        <dd>
          {e.closed} / {e.open}
        </dd>
        <dt>Winst / verlies</dt>
        <dd>
          {e.wins} / {e.losses} {e.winRate !== undefined && <span className="muted">({pct(e.winRate)} winst)</span>}
        </dd>
        <dt>Totaal resultaat</dt>
        <dd className={e.totalPnl >= 0 ? 'text-mint' : 'text-rose'}>{money(e.totalPnl, currency)}</dd>
        <dt>Gemiddeld per trade</dt>
        <dd>{money(e.expectancy, currency)}</dd>
        <dt>Gemiddelde R</dt>
        <dd>{e.avgR === undefined ? '—' : nf(e.avgR)}</dd>
        <dt>Profit factor</dt>
        <dd>{e.profitFactor === undefined ? '—' : nf(e.profitFactor)}</dd>
        <dt>Grootste terugval</dt>
        <dd>{money(e.maxDrawdown, currency)}</dd>
        <dt>Plan gevolgd</dt>
        <dd>
          ja {e.planFollowed.yes} · nee {e.planFollowed.no} · onbekend {e.planFollowed.unknown}
        </dd>
        <dt>Hypotheses</dt>
        <dd>
          {(Object.keys(e.hypotheses) as (keyof typeof e.hypotheses)[]).map((k) => `${HYPOTHESIS_OUTCOME_LABELS[k]} ${e.hypotheses[k]}`).join(' · ')}
        </dd>
      </dl>
      {e.byStrategy.length > 0 && (
        <table className="codelab-files">
          <caption className="sr-only">Per strategie</caption>
          <thead>
            <tr>
              <th scope="col">Strategie</th>
              <th scope="col">Trades</th>
              <th scope="col">Winst</th>
              <th scope="col">Resultaat</th>
            </tr>
          </thead>
          <tbody>
            {e.byStrategy.map((s) => (
              <tr key={s.strategy}>
                <td>{s.strategy}</td>
                <td>{s.trades}</td>
                <td>{pct(s.winRate)}</td>
                <td>{money(s.pnl, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Lists sections={[['Onzekerheden', e.uncertainties], ['Ontbrekende gegevens', e.missing]]} />
    </div>
  );
}

export function Lists({ sections }: { sections: [string, string[]][] }) {
  return (
    <>
      {sections.map(([title, items]) =>
        items.length ? (
          <div key={title}>
            <h4 className="trading-h">{title}</h4>
            <ul className="trading-list">
              {items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </>
  );
}

const ANALYSIS_HINT: Record<AnalysisKind, string> = {
  market: 'Context, wat jouw gegevens laten zien, en positieve, negatieve en neutrale scenario’s.',
  strategy: 'Regels van de strategie, wanneer ze werkt en wanneer niet, en hoe je haar met paper trading toetst.',
  scenario: 'Per scenario: wat moet er gebeuren, welke signalen laten dat zien en wat betekent het voor risico.',
  evaluation: 'Patronen in je gesloten trades. Het model krijgt alleen de cijfers uit je logboek.',
};

export function AnalysisForm({ onCreated }: { onCreated: (a: TradingAnalysis) => void }) {
  const [kind, setKind] = useState<AnalysisKind>('market');
  const [tradeKind, setTradeKind] = useState<TradeKind | 'all'>('all');
  const analyze = useAction(api.analyzeTrading);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const a = await analyze.run({
      kind,
      subject: String(f.get('subject')).trim(),
      userData: kind === 'evaluation' ? undefined : String(f.get('data') ?? '').trim() || undefined,
      question: String(f.get('question') ?? '').trim() || undefined,
      tradeKind,
    });
    if (a) onCreated(a);
  };
  return (
    <Panel label="taalmodel · geen advies" title="Analyse maken">
      <form className="form" onSubmit={submit}>
        <fieldset className="fieldset">
          <legend>Soort analyse</legend>
          <div className="chips" role="radiogroup">
          {ANALYSIS_KINDS.map((k) => (
            <label key={k} className="ptt__toggle">
              <input type="radio" name="analysisKind" checked={kind === k} onChange={() => setKind(k)} /> {ANALYSIS_KIND_LABELS[k]}
            </label>
          ))}
          </div>
        </fieldset>
        <p className="muted small">{ANALYSIS_HINT[kind]}</p>
        <Field label={kind === 'strategy' ? 'Strategie' : kind === 'evaluation' ? 'Titel' : 'Instrument of markt'}>
          {(id) => <input id={id} className="ui-input" name="subject" required maxLength={200} defaultValue={kind === 'evaluation' ? 'Mijn eerdere trades' : undefined} key={kind} />}
        </Field>
        {kind === 'evaluation' ? (
          <label className="small">
            Welke trades?{' '}
            <select className="ui-input trading-inline" value={tradeKind} onChange={(e) => setTradeKind(e.target.value as TradeKind | 'all')}>
              <option value="all">alle gesloten trades</option>
              <option value="paper">paper trades</option>
              <option value="past">eerdere trades</option>
            </select>
          </label>
        ) : (
          <Field label="Jouw gegevens (optioneel)" hint="Koersen, niveaus, nieuws, periode. Zonder gegevens rust de analyse op algemene kennis van het model, die verouderd kan zijn.">
            {(id) => <textarea id={id} className="ui-textarea" name="data" rows={3} maxLength={8000} />}
          </Field>
        )}
        <Field label="Vraag (optioneel)">{(id) => <input id={id} className="ui-input" name="question" maxLength={2000} />}</Field>
        <p className="muted small">
          Naar het taalmodel gaan alleen het onderwerp, {kind === 'evaluation' ? 'de cijfers uit je logboek' : 'jouw gegevens'} en je vraag. Het resultaat wordt hier bewaard; er wordt niets gehandeld.
        </p>
        {analyze.error && <ErrorState error={analyze.error} />}
        <Button type="submit" variant="primary" disabled={analyze.busy}>
          {analyze.busy ? 'Analyse maken…' : 'Analyse maken'}
        </Button>
      </form>
    </Panel>
  );
}

export function AnalysisView({ a, onDelete }: { a: TradingAnalysis; onDelete: () => void }) {
  return (
    <article className="stack-s trading-analysis" aria-label={`${ANALYSIS_KIND_LABELS[a.kind]}: ${a.subject}`}>
      <div className="chips">
        <OriginBadge origin={a.origin} detail={a.model} />
        <Chip>{ANALYSIS_KIND_LABELS[a.kind]}</Chip>
        <Chip tone="amber">geen advies</Chip>
        <span className="muted small">{formatDate(a.createdAt)}</span>
      </div>
      {a.certaintyWarnings.length > 0 && (
        <div className="trading-list--warn" role="note">
          <strong>Let op: het model schreef dit als zekerheid. Dat is het niet.</strong>
          <ul className="trading-list">
            {a.certaintyWarnings.map((w) => (
              <li key={w}>“{w}”</li>
            ))}
          </ul>
        </div>
      )}
      {a.unstructured && <p className="small text-amber">Het model antwoordde niet in de verwachte vorm; het antwoord staat hieronder als tekst.</p>}
      {a.summary && <p className="pre-wrap">{a.summary}</p>}
      {a.scenarios.length > 0 && (
        <div>
          <h4 className="trading-h">Scenario’s (mogelijkheden, geen voorspellingen)</h4>
          <ul className="trading-scenarios">
            {a.scenarios.map((s) => (
              <li key={s.name}>
                <strong>{s.name}</strong> {s.description}
                {s.conditions.length > 0 && <div className="small">Voorwaarden: {s.conditions.join('; ')}</div>}
                {s.signals.length > 0 && <div className="small">Signalen: {s.signals.join('; ')}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Lists
        sections={[
          ['Risico’s', a.risks],
          ['Aannames', a.assumptions],
          ['Onzekerheden', a.uncertainties],
          ['Ontbrekende gegevens', a.missingData],
          ['Hypotheses om te toetsen', a.hypotheses],
        ]}
      />
      {a.userData && (
        <details>
          <summary className="small">Wat het model kreeg</summary>
          <pre className="pre">{a.userData}</pre>
        </details>
      )}
      <div>
        <Button small variant="danger" onClick={onDelete}>
          Analyse verwijderen
        </Button>
      </div>
    </article>
  );
}
