import { useState } from 'react';
import {
  GRAPHIFY_LOOKUPS,
  GRAPHIFY_LOOKUP_LABELS,
  type GraphifyLookup,
  type GraphifyLookupResult,
  type GraphifyOverview,
  type GraphifySymbolRef,
  type ImpactReport,
} from '@sbos/types';
import { Button, Chip, ConnectionBadge, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { Pre, formatDate } from './common';

const PLACEHOLDER: Record<GraphifyLookup, string> = {
  files: 'Waar wordt de goedkeuring van een tool afgehandeld?',
  find: 'Approval',
  symbol: 'ToolRegistry.execute',
  callers: 'createApp',
  file: 'apps/api/src/app.ts',
  tests: 'apps/api/src/services/video.ts',
};

/** Index state, refresh, and structured lookups. Everything here comes from Graphify and is code only. */
export function GraphifyExplorer() {
  const overview = useApi(() => api.graphifyOverview(), []);
  const refresh = useAction(api.refreshGraphify);
  const [fresh, setFresh] = useState<GraphifyOverview>();
  const o = fresh ?? overview.data;
  return (
    <Panel label="graphify · alleen code" title="Codegraaf">
      {overview.loading && !o && <LoadingState label="Index ophalen" />}
      {overview.error && !o && <ErrorState error={overview.error} onRetry={overview.reload} />}
      {o && <IndexCard overview={o} refreshing={refresh.busy} onRefresh={async () => setFresh((await refresh.run()) ?? fresh)} />}
      {refresh.error && <ErrorState error={refresh.error} />}
      {o && o.state !== 'not_configured' && <Lookups />}
    </Panel>
  );
}

function IndexCard({ overview: o, refreshing, onRefresh }: { overview: GraphifyOverview; refreshing: boolean; onRefresh: () => void }) {
  if (o.state === 'not_configured')
    return (
      <EmptyState title="Graphify is niet gekoppeld">
        Zet <code>GRAPHIFY_MCP_URL</code>, <code>GRAPHIFY_MCP_TOKEN</code> en <code>GRAPHIFY_REPOSITORY</code> in <code>.env</code> en herstart de app. Tot dan toont de Code Lab geen codegraaf: er wordt niets verzonnen.
      </EmptyState>
    );
  const i = o.index;
  return (
    <div className="stack-s">
      <div className="row-between">
        <div className="chips">
          <OriginBadge origin={o.demo ? 'demo' : 'graphify'} />
          <ConnectionBadge state={o.state} stale={o.stale} />
        </div>
        <Button small onClick={onRefresh} disabled={refreshing} aria-label="Index opnieuw ophalen bij Graphify">
          {refreshing ? 'Vernieuwen…' : 'Vernieuwen'}
        </Button>
      </div>
      {o.state === 'error' && (
        <p className="text-rose small" role="alert">
          {o.detail}
        </p>
      )}
      {i ? (
        <dl className="run__plan">
          <dt>Repository</dt>
          <dd className="mono">{i.repository}</dd>
          <dt>Geïndexeerde commit</dt>
          <dd className="mono">{i.commitSha ? i.commitSha.slice(0, 12) : 'onbekend'}</dd>
          <dt>Geïndexeerd op</dt>
          <dd>{formatDate(i.indexedAt)}</dd>
          <dt>Laatst gesynchroniseerd</dt>
          <dd>{formatDate(o.lastSyncAt)}</dd>
          <dt>Grootte</dt>
          <dd>
            {i.nodes ?? '?'} nodes · {i.edges ?? '?'} verbindingen
          </dd>
          {o.remoteHead && (
            <>
              <dt>GitHub</dt>
              <dd className="mono">{o.remoteHead.slice(0, 12)}</dd>
            </>
          )}
          {o.localHead && (
            <>
              <dt>Lokale checkout</dt>
              <dd className="mono">{o.localHead.slice(0, 12)}</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="muted small">Nog geen index ontvangen.</p>
      )}
      {o.stale ? (
        <div className="notice" role="status">
          <b>Verouderd.</b>
          <ul className="mini-list">
            {o.staleReasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : (
        o.state === 'connected' && <p className="muted small">Actueel ten opzichte van wat de app kan controleren.</p>
      )}
      <p className="muted small">Vernieuwen haalt de nieuwste index op. Opnieuw indexeren doet Graphify zelf na een push naar GitHub.</p>
    </div>
  );
}

function Lookups() {
  const [kind, setKind] = useState<GraphifyLookup>('files');
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<GraphifyLookupResult>();
  const [answer, setAnswer] = useState<{ text: string; origin: 'graphify' | 'demo'; commitSha?: string }>();
  const [impact, setImpact] = useState<ImpactReport>();
  const lookup = useAction((k: GraphifyLookup, q: string) => api.runTool<GraphifyLookupResult>('graphify.lookup', { kind: k, query: q }));
  const ask = useAction((q: string) => api.runTool<{ text: string; origin: 'graphify' | 'demo'; commitSha?: string }>('graphify.query', { question: q }));
  const imp = useAction((t: string) => api.runTool<ImpactReport>('graphify.impact', { target: t }));
  const go = async (k: GraphifyLookup, q: string) => {
    setKind(k);
    setQuery(q);
    const r = await lookup.run(k, q);
    if (r?.status === 'ok') setResult(r.data);
  };
  const error = lookup.error ?? ask.error ?? imp.error;
  const busy = lookup.busy || ask.busy || imp.busy;
  return (
    <div className="stack-s" style={{ marginTop: 14 }}>
      <form
        className="stack-s"
        onSubmit={(e) => {
          e.preventDefault();
          void go(kind, query.trim());
        }}
      >
        <label className="field-inline">
          <span className="small muted">Wat wil je weten?</span>
          <select className="ui-input" aria-label="Soort zoekvraag" value={kind} onChange={(e) => setKind(e.target.value as GraphifyLookup)}>
            {GRAPHIFY_LOOKUPS.map((k) => (
              <option key={k} value={k}>
                {GRAPHIFY_LOOKUP_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="inline-form">
          <input className="ui-input" aria-label="Zoekterm voor de codegraaf" placeholder={PLACEHOLDER[kind]} value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button type="submit" small disabled={busy || !query.trim()}>
            Zoeken
          </Button>
        </div>
        <div className="row">
          <Button small disabled={busy || query.trim().length < 3} onClick={async () => { const r = await ask.run(query.trim()); if (r?.status === 'ok') setAnswer(r.data); }}>
            Uitleggen in tekst
          </Button>
          <Button small disabled={busy || !query.trim()} onClick={async () => { const r = await imp.run(query.trim()); if (r?.status === 'ok') setImpact(r.data); }}>
            Impact van een wijziging
          </Button>
        </div>
        <p className="muted small">Je zoekterm gaat naar Graphify. Persoonlijke notities en memories gaan er nooit heen.</p>
      </form>
      {busy && <LoadingState label="Graphify vragen" />}
      {error && <ErrorState error={error} />}
      {result && <LookupView result={result} onPick={go} />}
      {answer && (
        <div className="stack-s">
          <Provenance origin={answer.origin} commitSha={answer.commitSha} />
          <Pre>{answer.text}</Pre>
        </div>
      )}
      {impact && <ImpactView impact={impact} />}
    </div>
  );
}

function Provenance({ origin, commitSha, indexedAt, note }: { origin: 'graphify' | 'demo'; commitSha?: string; indexedAt?: string; note?: string }) {
  return (
    <div className="chips">
      <OriginBadge origin={origin} />
      {commitSha && <Chip>commit {commitSha.slice(0, 7)}</Chip>}
      {indexedAt && <span className="muted small">index van {formatDate(indexedAt)}</span>}
      {note && <span className="muted small">{note}</span>}
    </div>
  );
}

function SymbolList({ items, onPick, empty }: { items: GraphifySymbolRef[]; onPick: (k: GraphifyLookup, q: string) => void; empty: string }) {
  if (!items.length) return <p className="muted small">{empty}</p>;
  return (
    <ul className="mini-list">
      {items.map((s, i) => (
        <li key={`${s.id ?? s.label}-${i}`}>
          <button type="button" className="link-btn mono" onClick={() => onPick('symbol', s.id ?? s.label)} title="Open dit symbool">
            {s.label}
          </button>
          <span className="muted">
            {' '}
            <button type="button" className="link-btn" onClick={() => s.path && onPick('file', s.path)} title="Toon dependencies van dit bestand">
              {s.path}
            </button>
            {s.loc ? ` ${s.loc}` : ''}
            {s.relation ? ` · ${s.relation}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

function LookupView({ result, onPick }: { result: GraphifyLookupResult; onPick: (k: GraphifyLookup, q: string) => void }) {
  const d = result.data;
  return (
    <section className="stack-s" aria-label={`Resultaat: ${GRAPHIFY_LOOKUP_LABELS[result.lookup]}`}>
      <Provenance origin={result.origin} commitSha={result.commitSha} indexedAt={result.indexedAt} note={result.note} />
      {d.kind === 'files' &&
        (d.files.length ? (
          <ul className="mini-list">
            {d.files.map((f) => (
              <li key={f.path}>
                <button type="button" className="link-btn mono" onClick={() => onPick('file', f.path)}>
                  {f.path}
                </button>
                <span className="muted"> {f.symbols.slice(0, 5).join(', ')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Geen bestanden gevonden.</p>
        ))}
      {d.kind === 'find' && (
        <>
          <h3>
            {d.total} treffer{d.total === 1 ? '' : 's'}
            {d.total > d.matches.length ? ` (${d.matches.length} getoond)` : ''}
          </h3>
          <SymbolList items={d.matches} onPick={onPick} empty="Niets gevonden." />
        </>
      )}
      {d.kind === 'symbol' &&
        (d.symbol ? (
          <>
            <h3 className="mono">
              {d.symbol.label} <span className="muted small">{d.symbol.path} {d.symbol.loc}</span>
            </h3>
            {!d.exact && <p className="text-rose small">Geen exacte match: dit is het dichtstbijzijnde symbool, niet per se wat je zocht.</p>}
            {d.body && <Pre>{d.body}</Pre>}
            <div className="split">
              <div>
                <h3>Callers ({d.callers.length})</h3>
                <SymbolList items={d.callers} onPick={onPick} empty="Geen callers in de graaf. Dat betekent niet dat er geen zijn." />
              </div>
              <div>
                <h3>Callees ({d.callees.length})</h3>
                <SymbolList items={d.callees} onPick={onPick} empty="Geen callees in de graaf." />
              </div>
            </div>
          </>
        ) : (
          <p className="muted small">Dit symbool staat niet in de graaf.</p>
        ))}
      {d.kind === 'callers' && (
        <>
          <h3>
            Callers van <span className="mono">{d.symbol}</span> ({d.total})
          </h3>
          <SymbolList items={d.callers} onPick={onPick} empty="Geen callers in de graaf. Dat betekent niet dat er geen zijn." />
        </>
      )}
      {d.kind === 'file' && (
        <>
          <h3 className="mono">{d.path}</h3>
          <h3>Gebruikt / wordt gebruikt door ({d.neighbors.length})</h3>
          {d.neighbors.length ? (
            <ul className="mini-list">
              {d.neighbors.map((n) => (
                <li key={n.path}>
                  <span aria-label={n.direction === 'out' ? 'gebruikt' : n.direction === 'in' ? 'wordt gebruikt door' : 'beide richtingen'}>{n.direction === 'out' ? '→' : n.direction === 'in' ? '←' : '↔'}</span>{' '}
                  <button type="button" className="link-btn mono" onClick={() => onPick('file', n.path)}>
                    {n.path}
                  </button>
                  <span className="muted"> {n.relations.join(', ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Geen gekoppelde bestanden in de graaf.</p>
          )}
          <h3>Symbolen ({d.symbols.length})</h3>
          <SymbolList items={d.symbols} onPick={onPick} empty="Geen symbolen geïndexeerd." />
        </>
      )}
      {d.kind === 'tests' && (
        <>
          <h3>Tests die {d.target} aanroepen</h3>
          <SymbolList items={d.tests} onPick={onPick} empty="Geen tests gevonden die dit direct aanroepen." />
          {d.weak.length > 0 && (
            <>
              <h3>Zwakke koppelingen (importeren alleen, roepen niet aan)</h3>
              <SymbolList items={d.weak} onPick={onPick} empty="" />
            </>
          )}
        </>
      )}
    </section>
  );
}

export function ImpactView({ impact }: { impact: ImpactReport }) {
  return (
    <div className="stack-s">
      <Provenance origin={impact.origin} commitSha={impact.commitSha} indexedAt={impact.indexedAt} />
      <h3>Geraakte onderdelen</h3>
      <ul className="mini-list">
        {impact.affected.map((a, i) => (
          <li key={`${a.path}-${i}`}>
            <span className="mono">
              {a.path}
              {a.symbol ? ` · ${a.symbol}` : ''}
            </span>
            <span className="muted"> {a.reason}</span>
          </li>
        ))}
      </ul>
      <h3>Gekoppelde tests</h3>
      {impact.tests.length === 0 ? <p className="muted">Geen gekoppelde tests gevonden.</p> : <ul className="mini-list">{impact.tests.map((t) => <li key={t} className="mono">{t}</li>)}</ul>}
      {impact.untested?.length ? (
        <>
          <h3>Zonder tests</h3>
          <ul className="mini-list">{impact.untested.map((t) => <li key={t} className="mono text-rose">{t}</li>)}</ul>
        </>
      ) : null}
    </div>
  );
}
