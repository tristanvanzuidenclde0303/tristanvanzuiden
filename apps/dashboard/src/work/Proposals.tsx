import { useState, type FormEvent } from 'react';
import type { ProposedChange, WorkProposal } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate, STATUS_LABELS } from '../components/common';
import { PRIORITY_LABELS, dayLabel, repeatText, type WorkData } from './shared';

const OP = { create: { label: 'nieuw', tone: 'mint' }, update: { label: 'wijzigen', tone: 'cyan' }, delete: { label: 'archiveren', tone: 'rose' } } as const;
const STATE = { pending: 'wacht op jou', accepted: 'doorgevoerd', rejected: 'afgewezen', failed: 'mislukt' } as const;
const ORIGIN_TEXT: Record<WorkProposal['origin'], string> = {
  rules: 'vaste controle op je eigen data',
  model: 'voorstel van het taalmodel',
  demo: 'DEMO DATA: lokale demo-generator',
};

/** What the change would set, in plain words. */
function describe(c: ProposedChange, data: WorkData): string[] {
  const f = c.fields ?? {};
  const name = (id: string) => [...data.tasks, ...data.projects, ...data.goals].find((e) => e.id === id)?.title ?? id;
  return [
    f.title && c.op === 'update' && `titel: ${f.title}`,
    f.status && `status: ${STATUS_LABELS[f.status]}`,
    f.priority && `prioriteit: ${PRIORITY_LABELS[f.priority]}`,
    f.dueDate !== undefined && (f.dueDate ? `deadline: ${dayLabel(f.dueDate)}` : 'deadline weg'),
    f.scheduledFor !== undefined && (f.scheduledFor ? `gepland op: ${dayLabel(f.scheduledFor)}` : 'planning weg'),
    f.estimateMinutes && `schatting: ${f.estimateMinutes} min`,
    f.recurrence !== undefined && (f.recurrence ? `herhalen: ${repeatText(f.recurrence.every, f.recurrence.interval)}` : 'niet meer herhalen'),
    f.projectId && `project: ${name(f.projectId)}`,
    f.blockedBy?.length && `wacht op: ${f.blockedBy.map(name).join(', ')}`,
    c.op === 'delete' && 'wordt gearchiveerd (terug te halen in Second Brain)',
  ].filter((x): x is string => !!x);
}

export function ProposalsView({ data, onChanged }: { data: WorkData; onChanged: () => void }) {
  const proposals = useApi(() => api.workProposals(), []);
  const [request, setRequest] = useState('');
  const [projectId, setProjectId] = useState('');
  const context = useApi(() => api.proposalContext(projectId || undefined), [projectId]);
  const rules = useAction(api.proposeFromRules);
  const model = useAction(api.proposeFromModel);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    if (await model.run(request.trim(), projectId || undefined)) {
      setRequest('');
      proposals.reload();
    }
  };

  return (
    <div className="stack">
      <Panel title="Voorstellen vragen">
        <div className="work-ask">
          <div className="stack-s">
            <h3 className="work-ask__title">Controleer mijn planning</h3>
            <p className="muted small">Vaste controles op je eigen data: verlopen deadlines, dringende taken zonder prioriteit, projecten waarvan alles af is. Er gaat niets naar buiten.</p>
            <Button onClick={async () => (await rules.run()) && proposals.reload()} disabled={rules.busy}>
              {rules.busy ? 'Controleren…' : 'Controleren'}
            </Button>
            {rules.error && <ErrorState error={rules.error} />}
          </div>
          <form className="stack-s" onSubmit={ask}>
            <h3 className="work-ask__title">Vraag het taalmodel</h3>
            <label htmlFor="work-request" className="muted small">
              Wat wil je? Bijvoorbeeld "Verdeel het project in kleine taken" of "Plan mijn week rustiger".
            </label>
            <textarea id="work-request" className="ui-input" rows={2} maxLength={1000} value={request} onChange={(e) => setRequest(e.target.value)} />
            <select className="ui-select" aria-label="Over welk project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">al je open werk</option>
              {data.projects
                .filter((p) => p.status !== 'archived' && p.status !== 'done')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
            {context.data && (
              <p className="muted small" role="note">
                Gaat naar het taalmodel: {context.data.sends} ({context.data.count} items).
              </p>
            )}
            <Button type="submit" variant="primary" disabled={model.busy || request.trim().length < 3}>
              {model.busy ? 'Voorstel maken…' : 'Voorstel vragen'}
            </Button>
            {model.error && <ErrorState error={model.error} />}
          </form>
        </div>
        <p className="muted small">Een voorstel verandert niets. Pas als je een wijziging accepteert, wordt die doorgevoerd; in de geschiedenis van het item staat dan wie hem voorstelde.</p>
      </Panel>

      {proposals.loading && !proposals.data && <LoadingState />}
      {proposals.error && <ErrorState error={proposals.error} onRetry={proposals.reload} />}
      {proposals.data?.length === 0 && <EmptyState title="Nog geen voorstellen">Laat je planning controleren of stel een vraag hierboven.</EmptyState>}
      {proposals.data?.map((p) => (
        <ProposalCard key={p.id} proposal={p} data={data} onChanged={() => (proposals.reload(), onChanged())} />
      ))}
    </div>
  );
}

function ProposalCard({ proposal, data, onChanged }: { proposal: WorkProposal; data: WorkData; onChanged: () => void }) {
  const [p, setP] = useState(proposal);
  const accept = useAction(api.acceptChange);
  const reject = useAction(api.rejectChange);
  const dismiss = useAction(async (id: string) => (await api.dismissProposal(id), true));
  const pending = p.changes.filter((c) => c.status === 'pending').length;
  const decide = async (fn: typeof accept, changeId: string) => {
    const next = await fn.run(p.id, changeId);
    if (next) {
      setP(next);
      onChanged();
    }
  };
  return (
    <Panel
      as="article"
      title={p.request}
      actions={<OriginBadge origin={p.origin === 'rules' ? 'automation' : p.origin} detail={p.model} />}
    >
      <div className="stack-s">
        <p>{p.summary}</p>
        <p className="mono muted small">
          {ORIGIN_TEXT[p.origin]} · {formatDate(p.createdAt)} · {pending ? `${pending} wacht op jou` : 'alles besloten'}
        </p>
        {p.changes.length > 0 && (
          <ul className="work-changes">
            {p.changes.map((c) => (
              <li key={c.id} className={`work-change work-change--${c.status}`}>
                <div className="work-change__head">
                  <Chip tone={OP[c.op].tone}>{OP[c.op].label}</Chip>
                  <strong>{c.title}</strong>
                  {c.op === 'create' && c.kind && <span className="muted small">({c.kind === 'task' ? 'taak' : c.kind === 'project' ? 'project' : c.kind === 'goal' ? 'doel' : 'notitie'})</span>}
                </div>
                {describe(c, data).length > 0 && <p className="small">{describe(c, data).join(' · ')}</p>}
                <p className="muted small">Waarom: {c.reason}</p>
                {c.status === 'pending' ? (
                  <div className="inline-actions">
                    <Button small variant="approve" disabled={accept.busy || reject.busy} onClick={() => decide(accept, c.id)} aria-label={`Accepteren: ${OP[c.op].label} ${c.title}`}>
                      Accepteren
                    </Button>
                    <Button small disabled={accept.busy || reject.busy} onClick={() => decide(reject, c.id)} aria-label={`Afwijzen: ${OP[c.op].label} ${c.title}`}>
                      Afwijzen
                    </Button>
                  </div>
                ) : (
                  <p className={`small ${c.status === 'failed' ? 'run__error' : 'muted'}`} role="status">
                    {STATE[c.status]}
                    {c.error ? `: ${c.error}` : ''}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {(accept.error || reject.error) && <ErrorState error={(accept.error ?? reject.error)!} />}
        <div>
          <Button small onClick={async () => (await dismiss.run(p.id)) && onChanged()} disabled={dismiss.busy}>
            Voorstel weghalen
          </Button>
        </div>
      </div>
    </Panel>
  );
}
