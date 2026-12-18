import { useState, type FormEvent } from 'react';
import type { FolderLink } from '@sbos/types';
import { Button, Chip, ErrorState, LoadingState, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';

/**
 * Folders on this Mac whose files are read into the library and kept up to date.
 * Read-only on disk: nothing in the folder is changed, moved or deleted.
 */
export function FoldersPanel({ onChanged }: { onChanged: () => void }) {
  const folders = useApi(() => api.folders().then((f) => ({ links: Array.isArray(f?.links) ? f.links : [], presets: Array.isArray(f?.presets) ? f.presets : [] })), []);
  const [path, setPath] = useState('');
  const [confirm, setConfirm] = useState<FolderLink>();
  const done = () => {
    folders.reload();
    onChanged();
  };
  const link = useAction(async (p: string, label?: string) => {
    await api.linkFolder(p, label);
    setPath('');
    done();
  });
  const sync = useAction(async (id: string) => {
    await api.syncFolder(id);
    done();
  });
  const unlink = useAction(async (id: string, forget: boolean) => {
    await api.unlinkFolder(id, forget);
    setConfirm(undefined);
    done();
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (path.trim()) void link.run(path.trim());
  };
  const error = link.error ?? sync.error ?? unlink.error;
  const presets = folders.data?.presets.filter((p) => !p.linked) ?? [];

  return (
    <Panel title="Gekoppelde mappen">
      <p className="muted small">
        Bestanden in deze mappen (PDF, Word, tekst, Markdown, CSV…) worden op deze computer gelezen en elk half uur bijgewerkt. De app verandert, verplaatst of verwijdert nooit iets in je mappen. Pas als je een vraag stelt,
        gaan alleen de passende stukjes tekst naar het taalmodel, met bronvermelding.
      </p>
      {folders.loading && <LoadingState label="Mappen laden" />}
      {folders.error && <ErrorState error={folders.error} onRetry={folders.reload} />}
      {error && <p className="error small" role="alert">{error}</p>}

      {folders.data && folders.data.links.length > 0 && (
        <ul className="folder-list">
          {folders.data.links.map((l) => (
            <li key={l.id} className="folder">
              <div className="folder__head">
                <strong>{l.label}</strong>
                <span className="mono small muted folder__path">{l.path}</span>
              </div>
              <div className="folder__meta small">
                {l.error ? (
                  <Chip tone="rose">fout</Chip>
                ) : (
                  <Chip tone="mint">{l.files ?? 0} bestanden</Chip>
                )}
                <span className="muted">
                  {l.lastSync ? `bijgewerkt ${formatDate(l.lastSync)}` : 'nog niet gelezen'}
                  {l.lastSync && !l.error && (l.added || l.updated || l.removed) ? ` · ${l.added ?? 0} nieuw, ${l.updated ?? 0} gewijzigd, ${l.removed ?? 0} weg` : ''}
                </span>
              </div>
              {l.error && <p className="error small">{l.error}</p>}
              {!l.error && l.skippedNote && <p className="small muted">Overgeslagen: {l.skippedNote}</p>}
              {confirm?.id === l.id ? (
                <div className="folder__confirm small" role="group" aria-label={`Ontkoppelen: ${l.label}`}>
                  <span>Wat moet er met de {l.files ?? 0} kopieën in de app gebeuren? Je bestanden op de Mac blijven altijd staan.</span>
                  <Button small onClick={() => void unlink.run(l.id, false)} disabled={unlink.busy}>
                    Kopieën houden
                  </Button>
                  <Button small variant="danger" onClick={() => void unlink.run(l.id, true)} disabled={unlink.busy}>
                    Kopieën uit de app verwijderen
                  </Button>
                  <Button small onClick={() => setConfirm(undefined)}>
                    Annuleren
                  </Button>
                </div>
              ) : (
                <div className="folder__actions">
                  <Button small onClick={() => void sync.run(l.id)} disabled={sync.busy}>
                    {sync.busy ? 'Bezig…' : 'Nu bijwerken'}
                  </Button>
                  <Button small onClick={() => setConfirm(l)}>
                    Ontkoppelen
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {presets.length > 0 && (
        <div className="chips folder-presets" role="group" aria-label="Snel koppelen">
          {presets.map((p) =>
            p.exists ? (
              <Button key={p.label} small onClick={() => void link.run(p.path, p.label)} disabled={link.busy}>
                {link.busy ? 'Bezig met lezen…' : `${p.label} koppelen`}
              </Button>
            ) : (
              <span key={p.label} className="muted small folder-presets__note">
                {p.label}: {p.note}
              </span>
            ),
          )}
        </div>
      )}

      <form className="lib-search" onSubmit={submit}>
        <label className="sr-only" htmlFor="folder-path">
          Pad van een andere map
        </label>
        <input id="folder-path" className="ui-input mono" placeholder="Andere map, bijv. ~/Documents/Werk" value={path} onChange={(e) => setPath(e.target.value)} />
        <Button type="submit" disabled={!path.trim() || link.busy}>
          Map koppelen
        </Button>
      </form>
    </Panel>
  );
}
