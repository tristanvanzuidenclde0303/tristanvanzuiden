import { useState, type FormEvent } from 'react';
import type { ChangeChecks, ChangeSet, CheckRun, DataOrigin, RepoOverview } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';

/** What Code Lab can never do, shown where you work. */
export function SafetyRules() {
  return (
    <details className="codelab-rules">
      <summary>Wat Code Lab nooit vanzelf doet</summary>
      <ul>
        <li>Naar main, master of een productie- of releasebranch schrijven: het maakt alleen nieuwe featurebranches.</li>
        <li>Een pull request openen zonder jouw goedkeuring in het Approval Center.</li>
        <li>Code verwijderen: verwijderde bestanden of veel weggehaalde regels moet je apart aanvinken, en dan nog wacht het op goedkeuring.</li>
        <li>Secrets uitlezen: <span className="mono">.env</span>, sleutels en credentials-bestanden worden geweigerd, en sleutels in code worden verborgen voordat iets getoond, bewaard of naar een model gestuurd wordt.</li>
        <li>Productiecode publiceren: er is geen merge, deploy of release. Code Lab voert ook zelf geen code uit.</li>
      </ul>
    </details>
  );
}

export function RepoOverviewPanel() {
  const o = useApi(() => api.codeOverview(), []);
  return (
    <Panel label="github · alleen lezen" title="Repository" actions={<Button small onClick={o.reload} disabled={o.loading}>Vernieuwen</Button>}>
      {o.loading && !o.data && <LoadingState label="Repository ophalen" />}
      {o.error && <ErrorState error={o.error} onRetry={o.reload} />}
      {o.data && <Overview data={o.data} />}
    </Panel>
  );
}

function Overview({ data: d }: { data: RepoOverview }) {
  if (d.github.state === 'not_configured')
    return (
      <EmptyState title="GitHub is niet gekoppeld">
        Zet <code>GITHUB_TOKEN</code> en <code>GITHUB_REPOSITORY</code> in <code>.env</code> en herstart de app. Tot dan toont Code Lab geen repositorygegevens.
      </EmptyState>
    );
  const origin: DataOrigin = d.demo ? 'demo' : 'github';
  return (
    <div className="stack-s">
      <div className="chips">
        <OriginBadge origin={origin} />
        {d.github.state !== 'error' && <Chip tone="mint">{d.github.detail}</Chip>}
      </div>
      {d.github.state === 'error' && (
        <p className="text-rose small break-anywhere" role="alert">
          GitHub: {d.github.detail}
        </p>
      )}
      <dl className="run__plan break-anywhere">
        <dt>Repository</dt>
        <dd className="mono">{d.repository ?? 'onbekend'}</dd>
        <dt>Hoofdbranch</dt>
        <dd className="mono">{d.github.defaultBranch ?? 'onbekend'}</dd>
        {d.github.pushedAt && (
          <>
            <dt>Laatste push</dt>
            <dd>{formatDate(d.github.pushedAt)}</dd>
          </>
        )}
        <dt>Codegraaf</dt>
        <dd>
          {d.graphify.error ? (
            <span className="text-rose">{d.graphify.error}</span>
          ) : !d.graphify.configured && !d.graphify.demo ? (
            'Graphify is niet gekoppeld'
          ) : (
            <>
              commit <span className="mono">{d.graphify.commitSha?.slice(0, 7) ?? '?'}</span> · {d.graphify.nodes ?? '?'} nodes
              {d.indexBehind && <Chip tone="amber">loopt achter op de nieuwste commit</Chip>}
            </>
          )}
        </dd>
      </dl>
      <h3>Branches ({d.branches.length})</h3>
      {d.branches.length === 0 ? (
        <p className="muted small">Geen branches gevonden.</p>
      ) : (
        <ul className="mini-list">
          {d.branches.slice(0, 15).map((b) => (
            <li key={b.name}>
              <span className="mono">{b.name}</span>
              <span className="chips">
                {b.default && <Chip tone="cyan">hoofdbranch</Chip>}
                {b.protected && <Chip tone="amber">beveiligd</Chip>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3>Recente commits</h3>
      {d.commits.length === 0 ? (
        <p className="muted small">Geen commits opgehaald.</p>
      ) : (
        <ul className="mini-list">
          {d.commits.slice(0, 6).map((c) => (
            <li key={c.sha}>
              <span>
                <span className="mono muted">{c.sha.slice(0, 7)}</span> {c.message}
              </span>
              <span className="muted small">
                {c.author} · {formatDate(c.date)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Mode = 'explain' | 'error' | 'improve';
const MODES: { id: Mode; label: string; button: string }[] = [
  { id: 'explain', label: 'Code uitleggen', button: 'Uitleg maken' },
  { id: 'error', label: 'Fout analyseren', button: 'Fout analyseren' },
  { id: 'improve', label: 'Verbeteringen voorstellen', button: 'Voorstellen maken' },
];

interface ExplainResult {
  text: string;
  sources: { kind: 'github' | 'graphify' | 'user'; label: string; detail?: string }[];
  notes: string[];
  note: { id: string; title: string };
}

/** Explanation, error analysis and improvement ideas. Reads code; changes nothing. */
export function CodeAssistant() {
  const [mode, setMode] = useState<Mode>('explain');
  const [path, setPath] = useState('');
  const [errorText, setErrorText] = useState('');
  const [question, setQuestion] = useState('');
  const run = useAction((input: unknown) => api.runTool<ExplainResult>('code.explain', input, 'Gevraagd in Code Lab'));
  const [result, setResult] = useState<{ data: ExplainResult; origin: DataOrigin }>();
  const current = MODES.find((m) => m.id === mode)!;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setResult(undefined);
    const res = await run.run({ mode, path: path.trim() || undefined, errorText: mode === 'error' ? errorText : undefined, question: question.trim() || undefined });
    if (res?.status === 'ok') setResult({ data: res.data, origin: res.origin });
    else if (res?.status === 'error') throw new Error(res.error);
  };
  const needsPath = mode !== 'error';
  return (
    <Panel label="uitleg · fouten · verbeteringen" title="Code-assistent">
      <form className="form" onSubmit={(e) => void submit(e).catch(() => undefined)}>
        <fieldset className="fieldset">
          <legend>Wat wil je?</legend>
          <div className="chips" role="radiogroup">
            {MODES.map((m) => (
              <label key={m.id} className="ptt__toggle">
                <input type="radio" name="code-mode" checked={mode === m.id} onChange={() => (setMode(m.id), setResult(undefined))} /> {m.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={needsPath ? 'Bestand' : 'Bestand (optioneel)'} hint="Pad in de repository, bijvoorbeeld apps/api/src/app.ts">
          {(id) => <input id={id} className="ui-input mono" required={needsPath} value={path} onChange={(e) => setPath(e.target.value)} />}
        </Field>
        {mode === 'error' && (
          <Field label="Foutmelding" hint="Plak de foutmelding of stacktrace. Sleutels erin worden verborgen voordat er iets verstuurd wordt.">
            {(id) => <textarea id={id} className="ui-textarea mono" required value={errorText} onChange={(e) => setErrorText(e.target.value)} spellCheck={false} />}
          </Field>
        )}
        <Field label="Vraag of aandachtspunt (optioneel)">{(id) => <input id={id} className="ui-input" value={question} onChange={(e) => setQuestion(e.target.value)} />}</Field>
        <p className="muted small">
          Leest het bestand van GitHub en de samenhang uit Graphify. Gaat naar het taalmodel: de code (geheimen verborgen), de context en je vraag. Er wordt geen code gewijzigd; het resultaat wordt een conceptnotitie.
        </p>
        {run.error && <ErrorState error={run.error} />}
        <Button type="submit" variant="primary" disabled={run.busy}>
          {run.busy ? 'Bezig…' : current.button}
        </Button>
      </form>
      {result && (
        <section className="stack-s codelab-result" aria-label="Resultaat">
          <div className="chips">
            <OriginBadge origin={result.origin} />
            <span className="muted small">Bewaard als conceptnotitie: {result.data.note.title}</span>
          </div>
          <div className="prose pre-wrap">{result.data.text}</div>
          <h3>Bronnen</h3>
          <ul className="mini-list">
            {result.data.sources.map((s, i) => (
              <li key={i}>
                <span>
                  <Chip tone={s.kind === 'graphify' ? 'violet' : s.kind === 'github' ? 'cyan' : 'neutral'}>{s.kind === 'user' ? 'jij' : s.kind}</Chip> {s.label}
                </span>
                {s.detail && <span className="muted small">{s.detail}</span>}
              </li>
            ))}
          </ul>
          {result.data.notes.length > 0 && (
            <ul className="risk-list">
              {result.data.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </Panel>
  );
}

const CHECK_TONE: Record<ChangeChecks['state'], 'neutral' | 'amber' | 'mint' | 'rose'> = {
  not_run: 'neutral',
  pending: 'amber',
  passed: 'mint',
  failed: 'rose',
  no_checks: 'neutral',
  unavailable: 'rose',
};
const CHECK_LABEL: Record<ChangeChecks['state'], string> = {
  not_run: 'nog niet getest',
  pending: 'loopt',
  passed: 'geslaagd',
  failed: 'mislukt',
  no_checks: 'geen CI-resultaten',
  unavailable: 'niet op te halen',
};

function runLabel(r: CheckRun): string {
  if (r.status !== 'completed') return r.status === 'queued' ? 'in de wachtrij' : 'loopt';
  return r.conclusion === 'success' ? 'geslaagd' : r.conclusion === 'failure' ? 'mislukt' : (r.conclusion ?? 'klaar');
}

/** Test results: linked tests, tests to add and real CI results. Never a made-up "passed". */
export function TestResults({ change }: { change: ChangeSet }) {
  const checks = useApi(() => api.changeChecks(change.id), [change.id, change.status]);
  const c = checks.data;
  return (
    <div className="stack-s">
      <div className="row-between">
        <div className="chips">
          {c && <Chip tone={CHECK_TONE[c.state]}>CI: {CHECK_LABEL[c.state]}</Chip>}
          {c?.demo && <Chip tone="amber">DEMO DATA</Chip>}
        </div>
        {change.status === 'pr_opened' && (
          <Button small onClick={checks.reload} disabled={checks.loading}>
            CI opnieuw ophalen
          </Button>
        )}
      </div>
      {checks.loading && !c && <LoadingState label="CI-resultaten ophalen" />}
      {checks.error && <ErrorState error={checks.error} onRetry={checks.reload} />}
      {c && <p className="small">{c.detail}</p>}
      {c && c.runs.length > 0 && (
        <ul className="mini-list">
          {c.runs.map((r) => (
            <li key={r.name}>
              <span>{r.url ? <a href={r.url} target="_blank" rel="noreferrer noopener">{r.name}</a> : r.name}</span>
              <Chip tone={r.conclusion === 'success' ? 'mint' : r.status !== 'completed' ? 'amber' : r.conclusion === 'failure' ? 'rose' : 'neutral'}>{runLabel(r)}</Chip>
            </li>
          ))}
        </ul>
      )}
      <dl className="run__plan">
        <dt>Bestaande tests die dit raakt (Graphify)</dt>
        <dd>{change.impact.tests.length ? change.impact.tests.join(', ') : <span className="muted">geen gevonden</span>}</dd>
        <dt>Nieuwe tests die nodig zijn</dt>
        <dd>{change.testsToAdd.length ? change.testsToAdd.join(' · ') : <span className="muted">geen opgegeven</span>}</dd>
        {change.impact.untested?.length ? (
          <>
            <dt>Geraakt maar zonder test</dt>
            <dd>{change.impact.untested.join(', ')}</dd>
          </>
        ) : null}
      </dl>
    </div>
  );
}
