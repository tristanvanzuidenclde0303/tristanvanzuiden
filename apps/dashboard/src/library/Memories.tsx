import { useState } from 'react';
import { Button, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';

/** What you chose to keep: each memory shows where it came from, and you can delete it. */
export function MemoriesView() {
  const memories = useApi(() => api.memories(), []);
  const library = useApi(() => api.library(), []);
  const remember = useAction(api.remember);
  const remove = useAction(api.deleteEntity);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState<string>();
  const titleOf = (id: string) => library.data?.find((i) => i.entity.id === id)?.entity.title;

  return (
    <div className="stack">
      <Panel title="Iets onthouden">
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await remember.run(text)) {
              setText('');
              memories.reload();
            }
          }}
        >
          <label className="sr-only" htmlFor="mem-new">
            Nieuw geheugen
          </label>
          <input id="mem-new" className="ui-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Bijvoorbeeld: Onze doelgroep is 25–40 jaar" />
          <Button type="submit" variant="primary" disabled={!text.trim() || remember.busy}>
            Bewaar als geheugen
          </Button>
        </form>
        {remember.error && <ErrorState error={remember.error} />}
        <p className="muted small">Geheugen blijft op deze computer. Vragen aan je bestanden gebruiken het ook als bron, en dat staat er dan bij.</p>
      </Panel>
      <Panel title="Opgeslagen geheugen">
        {memories.loading && !memories.data && <LoadingState />}
        {memories.error && <ErrorState error={memories.error} onRetry={memories.reload} />}
        {remove.error && <ErrorState error={remove.error} />}
        {memories.data?.length === 0 && <EmptyState title="Nog niets onthouden">Bewaar iets hierboven, of bij een bestand of antwoord met "Bewaar als geheugen".</EmptyState>}
        <ul className="lib-list">
          {memories.data?.map((m) => {
            const from = m.relations.filter((r) => r.type === 'derived_from').map((r) => titleOf(r.targetId) ?? 'verwijderd bestand');
            return (
              <li key={m.id} className="lib-item">
                <div className="lib-item__row">
                  <span className="lib-item__title">{m.title}</span>
                  <OriginBadge origin={m.source.origin} detail={m.source.detail} />
                  <span className="muted small mono">{formatDate(m.createdAt)}</span>
                  {confirm === m.id ? (
                    <span className="lib-confirm" role="alert">
                      <span>Definitief verwijderen?</span>
                      <Button
                        small
                        variant="danger"
                        onClick={async () => {
                          await remove.run(m.id);
                          setConfirm(undefined);
                          memories.reload();
                        }}
                      >
                        Ja, verwijderen
                      </Button>
                      <Button small onClick={() => setConfirm(undefined)}>
                        Annuleren
                      </Button>
                    </span>
                  ) : (
                    <Button small variant="danger" aria-label={`Verwijder geheugen ${m.title}`} onClick={() => setConfirm(m.id)}>
                      Verwijderen
                    </Button>
                  )}
                </div>
                {m.content && <p className="small">{m.content}</p>}
                <p className="muted small">{from.length ? `Uit: ${from.join(', ')}` : 'Zelf ingevoerd'}</p>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
