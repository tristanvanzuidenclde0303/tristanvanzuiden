import { Fragment, useState, type FormEvent, type ReactNode } from 'react';
import type { ApprovalRequest, ResearchReport } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader, formatDate } from '../components/common';
import { useHashItem } from '../hashItem';
import './research.css';

/** "[2]" in the answer becomes a link to source 2; everything else stays plain text. */
export function withSourceLinks(text: string, sources: ResearchReport['sources'], idPrefix: string): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const n = /^\[(\d+)\]$/.exec(part)?.[1];
    const src = n ? sources[Number(n) - 1] : undefined;
    if (!src) return <Fragment key={i}>{part}</Fragment>;
    return (
      <a key={i} className="cite" href={`#${idPrefix}-src-${n}`} title={src.title} onClick={(e) => (e.preventDefault(), document.getElementById(`${idPrefix}-src-${n}`)?.scrollIntoView({ block: 'nearest' }))}>
        [{n}]
      </a>
    );
  });
}

/** Ask a question, approve the search, read the report with its sources, assumptions and uncertainties. */
export function Research({ navigate, mode }: SectionProps) {
  const reports = useApi(() => api.research(), [mode]);
  const pending = useApi(() => api.approvals('pending'), [mode], 10_000);
  const usage = useApi(() => api.usage(), [mode], 30_000);
  const linked = useHashItem();
  const [openId, setOpenId] = useState<string | undefined>(linked);
  const searches = (pending.data ?? []).filter((a: ApprovalRequest) => a.toolName === 'web.search');
  const open = reports.data?.find((r) => r.id === (openId ?? linked)) ?? reports.data?.[0];
  const s = usage.data?.settings;

  const refresh = () => {
    reports.reload();
    pending.reload();
    usage.reload();
  };

  return (
    <div className="stack research">
      <SectionHeader
        title="Research"
        intro="De Research Agent zoekt op internet en vat samen met genummerde bronnen. Aannames en onzekerheden staan apart. Er wordt pas gezocht als jij de zoekopdracht goedkeurt; elke zoekopdracht kost $0,01 plus tokens."
      />
      <Ask onAsked={refresh} limit={s ? `Vandaag ${usage.data!.searchesToday} van maximaal ${s.maxWebSearchesPerDay} zoekopdrachten · hoogstens ${s.maxSearchesPerResearch} per vraag` : undefined} />

      {searches.length > 0 && (
        <Panel title={`Wacht op jouw goedkeuring (${searches.length})`}>
          <ul className="plain-list research__pending">
            {searches.map((a) => (
              <PendingSearch key={a.id} approval={a} onDone={(id) => (refresh(), id && setOpenId(id))} />
            ))}
          </ul>
        </Panel>
      )}

      {reports.loading && <LoadingState label="Onderzoeken laden" />}
      {reports.error && <ErrorState error={reports.error} onRetry={reports.reload} />}
      {reports.data && reports.data.length === 0 && searches.length === 0 && (
        <EmptyState title="Nog geen onderzoek">Stel hierboven een vraag. Je ziet eerst wat er naar buiten gaat en wat het kost, en pas na je goedkeuring wordt er gezocht.</EmptyState>
      )}
      {reports.data && reports.data.length > 0 && (
        <div className="two-col">
          <Panel title={`Onderzoeken (${reports.data.length})`}>
            <ul className="entity-list">
              {reports.data.map((r) => (
                <li key={r.id} className="entity-row">
                  <button type="button" className="entity-row__btn" aria-current={open?.id === r.id} onClick={() => (setOpenId(r.id), navigate('research', r.id))}>
                    <span className="entity-row__kind mono">{formatDate(r.createdAt)}</span>
                    <span className="entity-row__title">{r.question}</span>
                    <span className="entity-row__meta">
                      <Chip tone="neutral">{r.sources.length} bronnen</Chip>
                      {r.purpose === 'youtube_topics' && <Chip tone="violet">YouTube</Chip>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          {open && <ReportView key={open.id} report={open} onDeleted={() => (setOpenId(undefined), refresh())} navigate={navigate} />}
        </div>
      )}
    </div>
  );
}

function Ask({ onAsked, limit }: { onAsked: () => void; limit?: string }) {
  const [question, setQuestion] = useState('');
  const [max, setMax] = useState(3);
  const ask = useAction((q: string, m: number) => api.askResearch({ question: q, maxSearches: m }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (question.trim().length < 3) return;
    const res = await ask.run(question.trim(), max);
    if (res) {
      setQuestion('');
      onAsked();
    }
  };
  return (
    <Panel title="Nieuwe vraag">
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <label className="sr-only" htmlFor="research-q">
          Je vraag
        </label>
        <textarea
          id="research-q"
          className="ui-input"
          rows={2}
          maxLength={600}
          placeholder="bijv. Welke onderwerpen over sparen en beleggen zijn nu populair bij jonge kijkers?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <div className="inline-actions">
          <label className="small muted">
            Hoogstens{' '}
            <select className="ui-select" value={max} onChange={(e) => setMax(Number(e.target.value))} aria-label="Maximaal aantal zoekopdrachten">
              {[1, 2, 3, 5, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>{' '}
            zoekopdrachten (± ${(max * 0.01).toFixed(2).replace('.', ',')} plus tokens)
          </label>
          <Button type="submit" variant="primary" disabled={ask.busy || question.trim().length < 3}>
            Vraag goedkeuring
          </Button>
        </div>
        {limit && <p className="muted small">{limit}</p>}
        {ask.error && <ErrorState error={ask.error} />}
      </form>
    </Panel>
  );
}

function PendingSearch({ approval, onDone }: { approval: ApprovalRequest; onDone: (reportId?: string) => void }) {
  const approve = useAction(() => api.approve(approval.id));
  const reject = useAction(() => api.reject(approval.id, 'Afgewezen op de Research-pagina'));
  const input = approval.input as { question: string; maxSearches?: number };
  return (
    <li className="research__pending-item">
      <p>
        <strong>{input.question}</strong>
      </p>
      {approval.details && (
        <p className="small muted">
          {approval.details.action}. {approval.details.sends}
        </p>
      )}
      <div className="inline-actions">
        <Button
          variant="approve"
          small
          disabled={approve.busy || reject.busy}
          onClick={async () => {
            const res = await approve.run();
            if (res) onDone(res.status === 'ok' ? (res.data as ResearchReport).id : undefined);
          }}
        >
          {approve.busy ? 'Zoeken…' : 'Goedkeuren en zoeken'}
        </Button>
        <Button small variant="danger" disabled={approve.busy || reject.busy} onClick={async () => (await reject.run()) && onDone()}>
          Afwijzen
        </Button>
      </div>
      {approve.error && <ErrorState error={approve.error} />}
      {reject.error && <ErrorState error={reject.error} />}
    </li>
  );
}

function ReportView({ report: r, onDeleted, navigate }: { report: ResearchReport; onDeleted: () => void; navigate: SectionProps['navigate'] }) {
  const remove = useAction(() => api.deleteResearch(r.id));
  const prefix = `r${r.id}`;
  return (
    <Panel
      title={r.question}
      actions={
        <span className="inline-actions">
          <OriginBadge origin={r.origin === 'demo' ? 'demo' : 'external'} detail={`${r.model} · ${r.searches} zoekopdrachten`} />
          <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm('Dit onderzoek verwijderen?') && (await remove.run()) && onDeleted()}>
            Verwijderen
          </Button>
        </span>
      }
    >
      <p className="small muted">
        {formatDate(r.createdAt)} · {r.searches} {r.searches === 1 ? 'zoekopdracht' : 'zoekopdrachten'} · {r.model}
        {r.queries.length > 0 && <> · gezocht op: {r.queries.map((q) => `"${q}"`).join(', ')}</>}
      </p>
      <div className="research__answer">{withSourceLinks(r.answer, r.sources, prefix)}</div>

      <div className="research__lists">
        <section aria-labelledby={`${prefix}-a`}>
          <h3 id={`${prefix}-a`} className="small">
            Aannames
          </h3>
          {r.assumptions.length ? (
            <ul className="mini-list small">
              {r.assumptions.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          ) : (
            <p className="small muted">Het model noemde geen aannames.</p>
          )}
        </section>
        <section aria-labelledby={`${prefix}-u`}>
          <h3 id={`${prefix}-u`} className="small">
            Onzekerheden
          </h3>
          {r.uncertainties.length ? (
            <ul className="mini-list small">
              {r.uncertainties.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          ) : (
            <p className="small muted">Het model noemde geen onzekerheden.</p>
          )}
        </section>
      </div>

      <h3 className="small">Bronnen</h3>
      {r.sources.length === 0 ? (
        <p className="small sig-text--gold">Geen bronnen gevonden: behandel het antwoord als niet gecontroleerd.</p>
      ) : (
        <ol className="research__sources small">
          {r.sources.map((s, i) => (
            <li key={s.url} id={`${prefix}-src-${i + 1}`}>
              <a href={s.url} target="_blank" rel="noreferrer noopener">
                {s.title}
              </a>{' '}
              <span className="muted mono">{hostOf(s.url)}</span>
              {s.quote && <q className="block muted">{s.quote}</q>}
            </li>
          ))}
        </ol>
      )}
      {r.purpose === 'youtube_topics' && (
        <p className="small">
          <button type="button" className="link-button" onClick={() => navigate('youtube')}>
            Maak hier YouTube-onderwerpen van
          </button>
        </p>
      )}
      {remove.error && <ErrorState error={remove.error} />}
    </Panel>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
