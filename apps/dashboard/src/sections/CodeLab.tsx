import { useState, type FormEvent } from 'react';
import { CHANGE_STATUS_LABELS, isProtectedBranch, removalsIn, type ChangeSet, type ChangeStatus } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { Diff, Pre, SectionHeader, formatDate } from '../components/common';
import { GraphifyExplorer, ImpactView } from '../components/GraphifyExplorer';
import { CodeAssistant, RepoOverviewPanel, SafetyRules, TestResults } from '../codelab/panels';

interface FileDraft {
  path: string;
  action: 'create' | 'modify' | 'delete';
  after: string;
  reason: string;
}

const STATUS_TONE: Record<ChangeStatus, 'neutral' | 'amber' | 'mint' | 'rose'> = {
  draft: 'neutral',
  awaiting_approval: 'amber',
  pr_opened: 'mint',
  rejected: 'rose',
  failed: 'rose',
};

export function CodeLab({ navigate }: SectionProps) {
  const changes = useApi(() => api.changes(), []);
  const [openId, setOpenId] = useState<string>();
  const open = changes.data?.find((c) => c.id === openId) ?? changes.data?.[0];
  return (
    <div className="stack">
      <SectionHeader
        title="Code Lab"
        intro="Analyseer je repository, zoek door code, bekijk afhankelijkheden en impact via Graphify, laat code uitleggen en bereid wijzigingen voor. Bij elke wijziging zie je welke bestanden veranderen, wat, waarom, de risico’s en de testresultaten. Niets gaat naar GitHub zonder jouw goedkeuring."
      />
      <SafetyRules />
      <div className="two-col">
        <div className="stack">
          <RepoOverviewPanel />
          <GraphifyExplorer />
          <CodeAssistant />
          <PrepareChange onPrepared={(c) => (changes.reload(), setOpenId(c.id))} />
          <Panel title="Voorbereide wijzigingen">
            {changes.loading && <LoadingState />}
            {changes.error && <ErrorState error={changes.error} onRetry={changes.reload} />}
            {changes.data?.length === 0 && <p className="muted">Nog geen wijzigingen voorbereid.</p>}
            <ul className="entity-list">
              {changes.data?.map((c) => (
                <li key={c.id} className="entity-row">
                  <button type="button" className="entity-row__btn" aria-current={open?.id === c.id} onClick={() => setOpenId(c.id)}>
                    <span className="entity-row__title">{c.title}</span>
                    <span className="entity-row__meta">
                      <Chip tone={STATUS_TONE[c.status ?? 'draft']}>{CHANGE_STATUS_LABELS[c.status ?? 'draft']}</Chip>
                      <Chip>{c.files.length} bestand(en)</Chip>
                      <span className="mono muted">{formatDate(c.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        {open ? (
          <ChangeDetail key={`${open.id}-${open.status}`} change={open} onChanged={changes.reload} onDeleted={() => (setOpenId(undefined), changes.reload())} navigate={navigate} />
        ) : (
          <EmptyState title="Geen wijziging geselecteerd">Bereid links een wijziging voor.</EmptyState>
        )}
      </div>
    </div>
  );
}

function PrepareChange({ onPrepared }: { onPrepared: (c: ChangeSet) => void }) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [files, setFiles] = useState<FileDraft[]>([{ path: '', action: 'modify', after: '', reason: '' }]);
  const [tests, setTests] = useState('');
  const prepare = useAction((input: unknown) => api.runTool<ChangeSet>('github.prepare_change', input, 'Voorbereid in Code Lab'));
  const setFile = (i: number, patch: Partial<FileDraft>) => setFiles((all) => all.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const load = useAction(async (i: number, path: string) => {
    const res = await api.readRepoFile(path);
    if (res.status === 'ok') setFile(i, { after: res.data.content });
    else if (res.status === 'error') throw new Error(res.error);
    return res;
  });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await prepare.run({ title, summary, files, testsToAdd: tests.split('\n').map((t) => t.trim()).filter(Boolean) });
    if (res?.status === 'ok') onPrepared(res.data);
  };
  return (
    <Panel label="plan" title="Wijziging voorbereiden">
      <form className="form" onSubmit={submit}>
        <Field label="Titel">{(id) => <input id={id} className="ui-input" required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Samenvatting / feature-plan">{(id) => <textarea id={id} className="ui-textarea" value={summary} onChange={(e) => setSummary(e.target.value)} />}</Field>
        {files.map((f, i) => (
          <fieldset key={i} className="fieldset">
            <legend>Bestand {i + 1}</legend>
            <div className="grid-2">
              <Field label="Pad">{(id) => <input id={id} className="ui-input mono" required value={f.path} onChange={(e) => setFile(i, { path: e.target.value })} placeholder="apps/api/src/…" />}</Field>
              <Field label="Actie">
                {(id) => (
                  <select id={id} className="ui-select" value={f.action} onChange={(e) => setFile(i, { action: e.target.value as FileDraft['action'] })}>
                    <option value="create">Nieuw</option>
                    <option value="modify">Wijzigen</option>
                    <option value="delete">Verwijderen</option>
                  </select>
                )}
              </Field>
            </div>
            <Field label="Waarom">{(id) => <input id={id} className="ui-input" required minLength={3} value={f.reason} onChange={(e) => setFile(i, { reason: e.target.value })} />}</Field>
            {f.action === 'modify' && (
              <Button small disabled={!f.path.trim() || load.busy} onClick={() => void load.run(i, f.path.trim())}>
                Huidige inhoud laden
              </Button>
            )}
            {f.action !== 'delete' && (
              <Field label="Nieuwe inhoud" hint={f.action === 'modify' ? 'De volledige nieuwe inhoud van het bestand. Laad eerst de huidige inhoud en pas die aan.' : undefined}>
                {(id) => <textarea id={id} className="ui-textarea ui-textarea--tall mono" value={f.after} onChange={(e) => setFile(i, { after: e.target.value })} spellCheck={false} />}
              </Field>
            )}
            {files.length > 1 && (
              <Button small variant="danger" onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                Bestand weghalen
              </Button>
            )}
          </fieldset>
        ))}
        <Button small onClick={() => setFiles([...files, { path: '', action: 'create', after: '', reason: '' }])}>
          Bestand toevoegen
        </Button>
        <Field label="Voorgestelde tests" hint="Eén per regel">
          {(id) => <textarea id={id} className="ui-textarea" value={tests} onChange={(e) => setTests(e.target.value)} />}
        </Field>
        {(prepare.error ?? load.error) && <ErrorState error={(prepare.error ?? load.error)!} />}
        <p className="muted small">Dit leest bestanden van GitHub en maakt een diff. Er wordt niets geschreven. Geheimbestanden (zoals .env of sleutels) en inhoud met sleutels worden geweigerd.</p>
        <Button type="submit" variant="primary" disabled={prepare.busy}>
          {prepare.busy ? 'Analyseren…' : 'Diff en impact maken'}
        </Button>
      </form>
    </Panel>
  );
}

function ChangeDetail({ change, onChanged, onDeleted, navigate }: { change: ChangeSet; onChanged: () => void; onDeleted: () => void; navigate: SectionProps['navigate'] }) {
  const status = change.status ?? 'draft';
  const [branch, setBranch] = useState(change.branch ?? `feat/${change.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`);
  const overview = useApi(() => api.codeOverview(), []);
  const defaultBranch = overview.data?.github.defaultBranch;
  const [base, setBase] = useState(change.base ?? '');
  const baseValue = base || defaultBranch || 'main';
  const removals = removalsIn(change.files);
  const [confirmRemovals, setConfirmRemovals] = useState(false);
  const branchProblem = !branch.trim()
    ? 'Geef de nieuwe branch een naam.'
    : isProtectedBranch(branch, defaultBranch)
      ? 'Dit is een hoofd-, productie- of releasebranch. Code Lab schrijft daar nooit naartoe; kies een nieuwe featurebranch.'
      : branch.trim() === baseValue
        ? 'De nieuwe branch moet anders heten dan de doelbranch.'
        : overview.data?.branches.some((b) => b.name === branch.trim())
          ? 'Deze branch bestaat al op GitHub. Kies een nieuwe naam.'
          : undefined;
  const request = useAction(api.requestPullRequest);
  const remove = useAction(api.deleteChange);
  const canRequest = status === 'draft' || status === 'rejected' || status === 'failed';
  return (
    <Panel label="review" title={change.title}>
      <div className="stack-s">
        <div className="chips">
          <Chip tone={STATUS_TONE[status]}>{CHANGE_STATUS_LABELS[status]}</Chip>
          <span className="mono muted small">voorbereid {formatDate(change.createdAt)}</span>
        </div>
        {status === 'awaiting_approval' && (
          <div className="notice" role="status">
            Wacht op je goedkeuring. Pas daarna maakt de app branch <span className="mono">{change.branch}</span> en een pull request naar <span className="mono">{change.base ?? 'main'}</span>.{' '}
            <button type="button" className="link-btn" onClick={() => navigate('approvals')}>
              Naar Approval Center
            </button>
          </div>
        )}
        {status === 'pr_opened' && change.pullRequest && (
          <div className="notice notice--ok" role="status">
            Pull request #{change.pullRequest.number} geopend vanaf <span className="mono">{change.branch}</span>.{' '}
            {change.pullRequest.demo ? (
              <span className="muted">(DEMO DATA: er is geen echte pull request gemaakt)</span>
            ) : (
              <a href={change.pullRequest.url} target="_blank" rel="noreferrer noopener">
                Bekijk op GitHub
              </a>
            )}
          </div>
        )}
        {(status === 'rejected' || status === 'failed') && change.decisionNote && (
          <p className="text-rose small">
            {status === 'rejected' ? 'Afgewezen' : 'Mislukt'}: {change.decisionNote}
          </p>
        )}
        {change.summary && <p className="prose">{change.summary}</p>}
        <h3>Welke bestanden, wat en waarom</h3>
        <table className="codelab-files">
          <thead>
            <tr>
              <th scope="col">Bestand</th>
              <th scope="col">Wat</th>
              <th scope="col">Waarom</th>
            </tr>
          </thead>
          <tbody>
            {change.files.map((f) => (
              <tr key={f.path}>
                <td className="mono">{f.path}</td>
                <td>
                  <Chip tone={f.action === 'delete' ? 'rose' : f.action === 'create' ? 'mint' : 'cyan'}>{f.action === 'create' ? 'nieuw' : f.action === 'delete' ? 'verwijderen' : 'wijzigen'}</Chip>{' '}
                  {f.added !== undefined && (
                    <span className="mono small">
                      <span className="text-mint">+{f.added}</span> <span className="text-rose">−{f.removed}</span>
                    </span>
                  )}
                </td>
                <td>{f.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Risico’s</h3>
        {change.risks.length === 0 ? (
          <p className="muted">Geen bekende risico’s.</p>
        ) : (
          <ul className="risk-list">
            {change.risks.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
        <h3>Testresultaten</h3>
        <TestResults change={change} />
        <h3>Diff</h3>
        <Diff diff={change.diff} />
        <h3>Impact (Graphify)</h3>
        <ImpactView impact={change.impact} />
        <h3>Changelog</h3>
        <Pre>{change.changelog}</Pre>
        {canRequest && (
          <form
            className="stack-s"
            onSubmit={async (e) => {
              e.preventDefault();
              if (branchProblem || (removals.length && !confirmRemovals)) return;
              if (await request.run(change.id, branch.trim(), baseValue, confirmRemovals)) onChanged();
            }}
          >
            <h3>Pull request voorbereiden</h3>
            <div className="grid-2">
              <Field label="Nieuwe branch" hint="Wordt nieuw aangemaakt; bestaande branches worden nooit overschreven.">
                {(id) => <input id={id} className="ui-input mono" value={branch} onChange={(e) => setBranch(e.target.value)} aria-invalid={!!branchProblem} aria-describedby={`branch-problem-${change.id}`} />}
              </Field>
              <Field label="Doelbranch van de pull request">
                {(id) => (
                  <select id={id} className="ui-select mono" value={baseValue} onChange={(e) => setBase(e.target.value)}>
                    {(overview.data?.branches.length ? overview.data.branches.map((b) => b.name) : [baseValue]).map((name) => (
                      <option key={name} value={name}>
                        {name}
                        {name === defaultBranch ? ' (hoofdbranch)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            {branchProblem && (
              <p id={`branch-problem-${change.id}`} className="text-rose small" role="alert">
                {branchProblem}
              </p>
            )}
            {removals.length > 0 && (
              <label className="codelab-confirm">
                <input type="checkbox" checked={confirmRemovals} onChange={(e) => setConfirmRemovals(e.target.checked)} /> Ik wil dat deze wijziging code verwijdert in: <span className="mono">{removals.join(', ')}</span>
              </label>
            )}
            <Button type="submit" variant="primary" disabled={request.busy || !!branchProblem || (removals.length > 0 && !confirmRemovals)}>
              Pull request ter goedkeuring aanbieden
            </Button>
            <p className="muted small">
              Er wordt nog niets naar GitHub geschreven. In het Approval Center zie je de diff nogmaals en beslis je. Pas na jouw goedkeuring maakt de app branch <span className="mono">{branch.trim() || '…'}</span> en een pull request naar <span className="mono">{baseValue}</span>. Er wordt nooit gemerged of gedeployed.
            </p>
          </form>
        )}
        {(request.error ?? remove.error) && <ErrorState error={(request.error ?? remove.error)!} />}
        {status !== 'awaiting_approval' && (
          <div>
            <Button small variant="danger" onClick={async () => window.confirm('Deze voorbereide wijziging verwijderen? Op GitHub verandert niets.') && (await remove.run(change.id), onDeleted())}>
              Wijziging verwijderen
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
