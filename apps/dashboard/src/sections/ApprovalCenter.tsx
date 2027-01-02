import { useState } from 'react';
import { eur, type ApprovalRequest, type ApprovalStatus } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, Panel, RiskBadge } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { Diff, Pre, SectionHeader, formatDate } from '../components/common';

const STATUS_TONE = { pending: 'amber', approved: 'cyan', rejected: 'neutral', executed: 'mint', failed: 'rose' } as const;
const STATUS_LABEL: Record<ApprovalStatus, string> = { pending: 'wacht', approved: 'bezig', rejected: 'afgewezen', executed: 'uitgevoerd', failed: 'mislukt' };
const BY: Record<ApprovalRequest['requestedBy'], string> = { user: 'jij', agent: 'de agent', automation: 'een automation' };

type Filter = 'pending' | 'failed' | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'Wacht op jou' },
  { id: 'failed', label: 'Mislukt' },
  { id: 'all', label: 'Alles' },
];

export function ApprovalCenter() {
  const all = useApi(() => api.approvals(), [], 10_000);
  const [filter, setFilter] = useState<Filter>('pending');
  const count = (f: Filter) => (f === 'all' ? (all.data?.length ?? 0) : (all.data?.filter((a) => a.status === f).length ?? 0));
  const shown = all.data?.filter((a) => filter === 'all' || a.status === filter) ?? [];
  return (
    <div className="stack">
      <SectionHeader
        title="Approval Center"
        intro="Externe acties, publicaties, codewijzigingen, uploads en berichten gebeuren pas na jouw goedkeuring. Bij elk verzoek zie je wat er gebeurt, waar, wat er van je computer af gaat, welke bestanden het raakt en waarom."
      />
      <div className="tabs" role="tablist" aria-label="Verzoeken filteren">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className="tab" onClick={() => setFilter(f.id)}>
            {f.label} <span className="mono">({count(f.id)})</span>
          </button>
        ))}
      </div>
      {all.loading && <LoadingState />}
      {all.error && <ErrorState error={all.error} onRetry={all.reload} />}
      {all.data && shown.length === 0 && (
        <Panel title={FILTERS.find((f) => f.id === filter)!.label}>
          <EmptyState title={filter === 'pending' ? 'Niets te beoordelen' : 'Niets hier'}>
            {filter === 'pending' ? 'Nieuwe verzoeken van jou, de agent of automations verschijnen hier.' : 'Er zijn geen verzoeken met deze status.'}
          </EmptyState>
        </Panel>
      )}
      <div className="stack">
        {shown.map((a) => (
          <ApprovalCard key={a.id} approval={a} onDone={all.reload} />
        ))}
      </div>
    </div>
  );
}

export function ApprovalCard({ approval, onDone }: { approval: ApprovalRequest; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const approve = useAction(api.approve);
  const reject = useAction(api.reject);
  const retry = useAction(api.retryApproval);
  const pending = approval.status === 'pending';
  const busy = approve.busy || reject.busy || retry.busy;
  const isDiff = approval.preview?.includes('\n+++ ') || approval.preview?.startsWith('--- ');
  const d = approval.details;
  const check = approval.check;
  const cost = check?.cost;
  const error = approve.error ?? reject.error ?? retry.error;
  const titleId = `apr-${approval.id}`;
  return (
    <article className={`approval approval--${approval.status}`} aria-labelledby={titleId}>
      <header className="approval__head">
        <div>
          <h2 id={titleId} className="approval__title">{approval.summary}</h2>
          <div className="chips">
            <Chip tone={STATUS_TONE[approval.status]}>{STATUS_LABEL[approval.status]}</Chip>
            <RiskBadge risk={approval.risk} />
            <Chip tone="cyan">{approval.toolName}</Chip>
            <span className="mono muted small">{formatDate(approval.decidedAt ?? approval.createdAt)}</span>
          </div>
        </div>
      </header>

      <dl className="approval__facts">
        <dt>Actie</dt>
        <dd>{d?.action ?? approval.summary}</dd>
        <dt>Doel</dt>
        <dd>{d?.target ?? approval.toolName}</dd>
        <dt>Wat er verstuurd wordt</dt>
        <dd>{d?.sends ?? 'Onbekend: dit verzoek is gemaakt vóór deze informatie werd bijgehouden. Bekijk de exacte invoer.'}</dd>
        <dt>Bestanden</dt>
        <dd>
          {d?.files.length ? (
            <ul className="mini-list">
              {d.files.map((f) => (
                <li key={f.path}>
                  <span className="mono">{f.path}</span> <Chip>{f.change}</Chip>
                </li>
              ))}
            </ul>
          ) : (
            'geen'
          )}
        </dd>
        {check && (
          <>
            {check.title && (
              <>
                <dt>Titel</dt>
                <dd>{check.title}</dd>
                <dt>Beschrijving</dt>
                <dd className="approval__text">{check.description || 'geen'}</dd>
              </>
            )}
            <dt>Connector</dt>
            <dd>{check.connector}</dd>
            <dt>Verwachte kosten</dt>
            <dd>
              {cost ? (cost.unknown ?? `${eur(cost.low, cost.eurPerUsd)} tot ${eur(cost.high, cost.eurPerUsd)}`) : '€0,00'}
              {cost?.overLimit && <Chip tone="amber">boven je taaklimiet</Chip>}
            </dd>
            <dt>Rechten</dt>
            <dd>
              <Chip tone={check.rights.ok ? 'mint' : 'amber'}>{check.rights.ok ? 'in orde' : 'let op'}</Chip> {check.rights.text}
            </dd>
          </>
        )}
        <dt>Risico</dt>
        <dd>
          <RiskBadge risk={approval.risk} />
          {check?.risks.map((r) => (
            <p key={r} className="small">
              {r}
            </p>
          ))}
        </dd>
        <dt>Waarom</dt>
        <dd>{approval.rationale}</dd>
        <dt>Aangevraagd door</dt>
        <dd>{BY[approval.requestedBy]}</dd>
      </dl>

      {approval.status === 'failed' && approval.error && (
        <div className="notice" role="alert">
          <b>Mislukt:</b> {approval.error}
        </div>
      )}
      {approval.decisionNote && <p className="muted">Notitie: “{approval.decisionNote}”</p>}

      {approval.preview && (isDiff ? <Diff diff={approval.preview} /> : <Pre label="Voorbeeld">{approval.preview}</Pre>)}
      <details>
        <summary>Exacte invoer</summary>
        <Pre>{JSON.stringify(approval.input, null, 2)}</Pre>
      </details>
      {!!approval.history?.length && (
        <details>
          <summary>Geschiedenis ({approval.history.length})</summary>
          <ul className="mini-list small">
            {approval.history.map((h, i) => (
              <li key={i}>
                <span className="mono muted">{formatDate(h.at)}</span> {h.kind === 'edited' ? 'bewerkt' : 'opnieuw in de wachtrij gezet'}
                {h.error && <span className="muted"> (vorige fout: {h.error})</span>}
                {h.note && <span className="muted"> — “{h.note}”</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {pending && editing && <EditForm approval={approval} onDone={() => (setEditing(false), onDone())} onCancel={() => setEditing(false)} />}

      {pending && !editing && (
        <>
          <label className="ui-field">
            <span className="ui-field__label">Notitie bij je beslissing (optioneel)</span>
            <input className="ui-input" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="row">
            <Button variant="approve" disabled={busy} onClick={async () => (await approve.run(approval.id, note || undefined, cost?.high)) && onDone()}>
              {approve.busy ? 'Uitvoeren…' : 'Goedkeuren en uitvoeren'}
            </Button>
            <Button variant="danger" disabled={busy} onClick={async () => (await reject.run(approval.id, note || undefined)) && onDone()}>
              Afwijzen
            </Button>
            {!!approval.editable?.length && (
              <Button disabled={busy} onClick={() => setEditing(true)}>
                Bewerken
              </Button>
            )}
          </div>
        </>
      )}
      {approval.status === 'failed' && (
        <div className="row">
          <Button variant="primary" disabled={busy} onClick={async () => (await retry.run(approval.id)) && onDone()}>
            Opnieuw proberen
          </Button>
          <span className="muted small">Zet het verzoek terug in de wachtrij. Het voert pas uit als je het opnieuw goedkeurt.</span>
        </div>
      )}
      {error && <ErrorState error={error} />}
    </article>
  );
}

function EditForm({ approval, onDone, onCancel }: { approval: ApprovalRequest; onDone: () => void; onCancel: () => void }) {
  const input = approval.input as Record<string, unknown>;
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries((approval.editable ?? []).map((f) => [f.key, String(input[f.key] ?? '')])));
  const [note, setNote] = useState('');
  const save = useAction(api.editApproval);
  return (
    <fieldset className="fieldset">
      <legend>Verzoek bewerken</legend>
      {approval.editable?.map((f) => (
        <label key={f.key} className="ui-field">
          <span className="ui-field__label">{f.label}</span>
          <input className="ui-input" value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
        </label>
      ))}
      <label className="ui-field">
        <span className="ui-field__label">Waarom je het aanpast (optioneel)</span>
        <input className="ui-input" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className="muted small">Na opslaan worden het voorbeeld en de details opnieuw opgebouwd. Het verzoek wacht daarna nog steeds op je goedkeuring.</p>
      {save.error && <ErrorState error={save.error} />}
      <div className="row">
        <Button variant="primary" disabled={save.busy} onClick={async () => (await save.run(approval.id, values, note || undefined)) && onDone()}>
          Wijziging opslaan
        </Button>
        <Button onClick={onCancel}>Annuleren</Button>
      </div>
    </fieldset>
  );
}
