import { useState, type FormEvent } from 'react';
import type { LibraryAnswer, LibraryCategory, LibrarySource } from '@sbos/types';
import { Button, Chip, ErrorState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction } from '../useApi';
import { CATEGORIES, categoryLabel } from './shared';

/**
 * Questions answered only from your own files and memory. Step one searches locally and shows what would be sent;
 * nothing goes to the model until you send it. When nothing matches, it says so without a model.
 */
export function AskView() {
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState<LibraryCategory | ''>('');
  const [found, setFound] = useState<{ question: string; sources: LibrarySource[] }>();
  const [answer, setAnswer] = useState<LibraryAnswer>();
  const retrieve = useAction(api.libraryRetrieve);
  const ask = useAction(api.libraryAsk);
  const [saved, setSaved] = useState(false);
  const remember = useAction(api.remember);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    setAnswer(undefined);
    setSaved(false);
    const sources = await retrieve.run(question.trim(), category || undefined);
    if (sources) setFound({ question: question.trim(), sources });
  };

  return (
    <div className="stack">
      <Panel title="Vraag het je bestanden">
        <form className="stack-s" onSubmit={search} aria-label="Vraag aan je bestanden">
          <label className="ui-field">
            <span className="ui-field__label">Je vraag</span>
            <textarea className="ui-input" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Bijvoorbeeld: Wat is onze hoofdkleur? Welke afspraken staan in het contract?" />
          </label>
          <div className="lib-filters">
            <label>
              <span className="sr-only">Zoeken in</span>
              <select className="ui-input" aria-label="Zoeken in" value={category} onChange={(e) => setCategory(e.target.value as LibraryCategory | '')}>
                <option value="">alle categorieën behalve Archive, plus geheugen</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    alleen {categoryLabel(c)}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" variant="primary" disabled={question.trim().length < 3 || retrieve.busy}>
              {retrieve.busy ? 'Zoeken…' : 'Zoek in mijn bestanden'}
            </Button>
          </div>
          <p className="muted small">Eerst wordt alleen op deze computer gezocht. Je ziet welke stukken naar het taalmodel zouden gaan voordat er iets verstuurd wordt.</p>
        </form>
        {retrieve.error && <ErrorState error={retrieve.error} />}
      </Panel>

      {found && !answer && (
        <Panel title="Gevonden in je bestanden">
          {found.sources.length === 0 ? (
            <div className="lib-answer lib-answer--missing" role="status">
              <strong>Dit staat niet in je bestanden.</strong>
              <p className="muted">Er is niets gevonden voor "{found.question}". Er is niets naar een taalmodel gestuurd en er is geen antwoord verzonnen.</p>
            </div>
          ) : (
            <div className="stack-s">
              <p>
                {found.sources.length} {found.sources.length === 1 ? 'stuk' : 'stukken'} gevonden. Bij versturen gaan alleen deze stukken en je vraag naar het taalmodel. Het mag alleen hieruit antwoorden.
              </p>
              <SourceList sources={found.sources} />
              <div>
                <Button
                  variant="primary"
                  disabled={ask.busy}
                  onClick={async () => {
                    const a = await ask.run(found.question, category || undefined);
                    if (a) setAnswer(a);
                  }}
                >
                  {ask.busy ? 'Bezig…' : `Vraag het taalmodel (stuurt ${found.sources.length} ${found.sources.length === 1 ? 'stuk' : 'stukken'})`}
                </Button>
              </div>
              {ask.error && <ErrorState error={ask.error} />}
            </div>
          )}
        </Panel>
      )}

      {answer && (
        <Panel title="Antwoord" actions={<OriginBadge origin={answer.origin} detail={answer.model} />}>
          <div className={`lib-answer ${answer.found ? '' : 'lib-answer--missing'}`}>
            {!answer.found && <Chip tone="amber">niet in je bestanden</Chip>}
            <p className="lib-answer__text">{answer.answer}</p>
          </div>
          <h4 className="lib-sources__head">Gebruikte bronnen</h4>
          {answer.sources.length === 0 ? (
            <p className="muted">Geen: het antwoord staat niet in je bestanden, dus er is niets gebruikt.</p>
          ) : (
            <SourceList sources={answer.sources} />
          )}
          {answer.sent.length > answer.sources.length && <p className="muted small">Ook meegestuurd maar niet gebruikt: {answer.sent.filter((s) => !answer.sources.some((u) => u.n === s.n)).map((s) => s.title).join(', ')}.</p>}
          {answer.found && (
            <div className="lib-answer__keep">
              {saved ? (
                <Chip tone="mint">opgeslagen als geheugen</Chip>
              ) : (
                <Button
                  small
                  disabled={remember.busy}
                  onClick={async () => {
                    const text = answer.answer.replace(/^\[DEMO DATA[^\]]*\]\s*/, '').replace(/\s*\[\d{1,2}\]/g, '');
                    if (await remember.run(text, [...new Set(answer.sources.map((s) => s.entityId))])) setSaved(true);
                  }}
                >
                  Bewaar antwoord als geheugen
                </Button>
              )}
              {remember.error && <ErrorState error={remember.error} />}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

function SourceList({ sources }: { sources: LibrarySource[] }) {
  return (
    <ol className="lib-sources">
      {sources.map((s) => (
        <li key={s.n}>
          <div className="lib-sources__row">
            <span className="mono">[{s.n}]</span>
            <strong>{s.title}</strong>
            {s.kind === 'memory' ? <OriginBadge origin="memory" detail="opgeslagen geheugen" /> : <Chip tone="blue">{s.category ? categoryLabel(s.category) : 'bestand'}</Chip>}
            {s.fileId && (
              <button type="button" className="link-button small" onClick={() => s.fileId && api.downloadFile({ id: s.fileId, name: s.fileName ?? s.title } as never)}>
                downloaden
              </button>
            )}
          </div>
          <details>
            <summary className="small">Fragment</summary>
            <p className="small lib-sources__excerpt">{s.excerpt}</p>
          </details>
        </li>
      ))}
    </ol>
  );
}
