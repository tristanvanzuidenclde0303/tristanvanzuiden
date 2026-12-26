import { useState, type FormEvent } from 'react';
import type { LibraryCategory, LibraryItem } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';
import { FoldersPanel } from './Folders';
import { CATEGORIES, TYPE_FILTERS, categoryLabel, parseTags, readability, size } from './shared';

/** Upload, search, filter, view, summarise, tag, download and delete your files. */
export function FilesView() {
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<LibraryCategory | ''>('');
  const [type, setType] = useState('');
  const [tag, setTag] = useState('');
  const [open, setOpen] = useState<string>();
  const reload = () => setVersion((v) => v + 1);
  const everything = useApi(() => api.library(), [version]);
  const items = useApi(() => api.library({ q: q || undefined, category: category || undefined, type: type || undefined, tag: tag || undefined }), [version, q, category, type, tag]);
  const tags = [...new Set(everything.data?.flatMap((i) => i.entity.tags) ?? [])].sort();
  const count = (c: LibraryCategory) => everything.data?.filter((i) => i.category === c).length ?? 0;

  const search = (e: FormEvent) => {
    e.preventDefault();
    setQ(query.trim());
  };

  return (
    <div className="stack">
      <FoldersPanel onChanged={reload} />
      <Upload category={category || 'inbox'} onDone={reload} />
      <Panel title="Bestanden">
        <div className="stack-s">
          <form className="lib-search" role="search" onSubmit={search}>
            <label className="sr-only" htmlFor="lib-q">
              Zoeken in titels, tags, samenvattingen en tekst
            </label>
            <input id="lib-q" className="ui-input" type="search" placeholder="Zoek in je bestanden…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Button type="submit">Zoeken</Button>
            {q && (
              <Button
                type="button"
                onClick={() => {
                  setQuery('');
                  setQ('');
                }}
              >
                Wissen
              </Button>
            )}
          </form>
          <div className="chips" role="group" aria-label="Categorie">
            <button type="button" className="tab" aria-pressed={category === ''} onClick={() => setCategory('')}>
              alles ({everything.data?.length ?? 0})
            </button>
            {CATEGORIES.map((c) => (
              <button key={c} type="button" className="tab" aria-pressed={category === c} onClick={() => setCategory(c)}>
                {categoryLabel(c)} ({count(c)})
              </button>
            ))}
          </div>
          <div className="lib-filters">
            <label>
              <span className="sr-only">Soort bestand</span>
              <select className="ui-input" aria-label="Soort bestand" value={type} onChange={(e) => setType(e.target.value)}>
                {TYPE_FILTERS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Tag</span>
              <select className="ui-input" aria-label="Tag" value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="">alle tags</option>
                {tags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {items.loading && !items.data && <LoadingState />}
        {items.error && <ErrorState error={items.error} onRetry={items.reload} />}
        {items.data && items.data.length === 0 && (
          <EmptyState title={q ? `Niets gevonden voor "${q}"` : 'Nog geen bestanden hier'}>
            {q ? 'Dit staat niet in je bestanden. Probeer andere woorden of een andere categorie.' : 'Upload hierboven een bestand. Het blijft op deze computer.'}
          </EmptyState>
        )}
        <ul className="lib-list">
          {items.data?.map((item) => (
            <FileRow key={item.entity.id} item={item} open={open === item.entity.id} onToggle={() => setOpen(open === item.entity.id ? undefined : item.entity.id)} onChanged={reload} />
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Upload({ category, onDone }: { category: LibraryCategory; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState<LibraryCategory>(category);
  const [tags, setTags] = useState('');
  const [results, setResults] = useState<{ name: string; ok: boolean; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const out: typeof results = [];
    for (const f of files) {
      try {
        const item = await api.libraryUpload(f, target, parseTags(tags));
        out.push({ name: f.name, ok: true, text: item.text.readable ? readability(item) : (item.text.note ?? 'geen tekst gelezen') });
      } catch (err) {
        out.push({ name: f.name, ok: false, text: (err as Error).message });
      }
    }
    setResults(out);
    setFiles([]);
    setInputKey((k) => k + 1);
    setBusy(false);
    onDone();
  };

  return (
    <Panel title="Uploaden">
      <form className="lib-upload" onSubmit={submit} aria-label="Bestanden uploaden">
        <label className="ui-field">
          <span className="ui-field__label">Bestanden</span>
          <input key={inputKey} className="ui-input" type="file" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </label>
        <label className="ui-field">
          <span className="ui-field__label">Categorie</span>
          <select className="ui-input" value={target} onChange={(e) => setTarget(e.target.value as LibraryCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="ui-field">
          <span className="ui-field__label">Tags (komma's ertussen)</span>
          <input className="ui-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="bijv. merk, 2026" />
        </label>
        <Button type="submit" variant="primary" disabled={!files.length || busy}>
          {busy ? 'Bezig…' : files.length > 1 ? `${files.length} bestanden uploaden` : 'Uploaden'}
        </Button>
      </form>
      <p className="muted small">Bestanden blijven op deze computer. De tekst van PDF, Word, tekst- en HTML-bestanden wordt hier gelezen, zonder externe dienst, zodat je erin kunt zoeken en vragen kunt stellen.</p>
      {results.length > 0 && (
        <ul className="mini-list" aria-live="polite">
          {results.map((r) => (
            <li key={r.name}>
              <span>{r.name}</span>
              <span className={r.ok ? 'muted' : ''}>
                <Chip tone={r.ok ? 'mint' : 'rose'}>{r.ok ? 'opgeslagen' : 'mislukt'}</Chip> {r.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function FileRow({ item, open, onToggle, onChanged }: { item: LibraryItem; open: boolean; onToggle: () => void; onChanged: () => void }) {
  const e = item.entity;
  return (
    <li className="lib-item">
      <div className="lib-item__row">
        <button type="button" className="link-button lib-item__title" aria-expanded={open} onClick={onToggle}>
          {e.title}
        </button>
        <Chip tone="blue">{categoryLabel(item.category)}</Chip>
        {e.tags.map((t) => (
          <Chip key={t}>#{t}</Chip>
        ))}
        {item.summary && <Chip tone="violet">samengevat</Chip>}
        {!item.text.readable && <Chip tone="amber">geen tekst</Chip>}
        <span className="muted small mono">
          {item.file ? size(item.file.size) : ''} · {formatDate(e.updatedAt)}
        </span>
      </div>
      {item.snippet && <p className="lib-item__snippet small">{item.snippet}</p>}
      {open && <FileDetail id={e.id} onChanged={onChanged} />}
    </li>
  );
}

function FileDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const detail = useApi(() => api.libraryItem(id), [id]);
  const summarize = useAction(api.librarySummarize);
  const update = useAction(api.libraryUpdate);
  const remove = useAction(api.libraryDelete);
  const remember = useAction(api.remember);
  const [tags, setTags] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string[]>([]);

  if (detail.loading && !detail.data) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.reload} />;
  if (!detail.data) return null;
  const item = detail.data;
  const tagText = tags ?? item.entity.tags.join(', ');
  const keep = async (text: string) => {
    if (await remember.run(text, [item.entity.id])) setSaved((s) => [...s, text]);
  };

  return (
    <div className="lib-detail" role="region" aria-label={`Bestand ${item.entity.title}`}>
      <div className="lib-detail__actions">
        {item.file && (
          <Button small onClick={() => item.file && api.downloadFile(item.file)}>
            Downloaden
          </Button>
        )}
        <Button
          small
          disabled={!item.text.readable || summarize.busy}
          title={item.text.readable ? 'Stuurt de tekst van dit bestand naar het taalmodel' : 'Geen leesbare tekst'}
          onClick={async () => {
            if (await summarize.run(id)) {
              detail.reload();
              onChanged();
            }
          }}
        >
          {summarize.busy ? 'Samenvatten…' : item.summary ? 'Opnieuw samenvatten' : 'Samenvatten'}
        </Button>
        {!confirming ? (
          <Button small variant="danger" onClick={() => setConfirming(true)}>
            Verwijderen
          </Button>
        ) : (
          <span className="lib-confirm" role="alert">
            <span>"{item.entity.title}" definitief verwijderen? Het bestand, de gelezen tekst en de samenvatting worden gewist. Opgeslagen geheugen blijft.</span>
            <Button
              small
              variant="danger"
              disabled={remove.busy}
              onClick={async () => {
                if (await remove.run(id)) onChanged();
              }}
            >
              Ja, definitief verwijderen
            </Button>
            <Button small onClick={() => setConfirming(false)}>
              Annuleren
            </Button>
          </span>
        )}
      </div>
      {item.text.readable && <p className="muted small">Samenvatten stuurt de tekst van dit bestand naar het taalmodel.</p>}
      {[summarize.error, update.error, remove.error, remember.error].filter(Boolean).map((err) => (
        <ErrorState key={err} error={err!} />
      ))}

      <div className="lib-detail__grid">
        <label htmlFor={`cat-${id}`}>Categorie</label>
        <select
          id={`cat-${id}`}
          className="ui-input"
          value={item.category}
          onChange={async (e) => {
            if (await update.run(id, { category: e.target.value as LibraryCategory })) {
              detail.reload();
              onChanged();
            }
          }}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </select>
        <label htmlFor={`tags-${id}`}>Tags</label>
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await update.run(id, { tags: parseTags(tagText) })) {
              setTags(undefined);
              detail.reload();
              onChanged();
            }
          }}
        >
          <input id={`tags-${id}`} className="ui-input" value={tagText} onChange={(e) => setTags(e.target.value)} placeholder="komma's ertussen" />
          <Button small type="submit">
            Tags opslaan
          </Button>
        </form>
        <span>Bestand</span>
        <span className="small">
          {item.file ? `${item.file.name} · ${size(item.file.size)} · ${item.file.mime}` : 'geen bestand'} · {readability(item)}
        </span>
      </div>

      {item.summary && (
        <section className="lib-summary" aria-label="Samenvatting">
          <h4>
            Samenvatting <OriginBadge origin={item.summary.origin} detail={item.summary.model} />
          </h4>
          <p>{item.summary.text}</p>
          <p className="muted small">Bron: alleen dit bestand.</p>
          {item.summary.keyFacts.length > 0 && (
            <ul className="mini-list">
              {item.summary.keyFacts.map((f) => (
                <li key={f}>
                  <span>{f}</span>
                  {saved.includes(f) ? (
                    <Chip tone="mint">opgeslagen</Chip>
                  ) : (
                    <Button small disabled={remember.busy} aria-label={`Bewaar als geheugen: ${f}`} onClick={() => keep(f)}>
                      Bewaar als geheugen
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <form
        className="inline-form"
        onSubmit={async (e) => {
          e.preventDefault();
          await keep(note);
          setNote('');
        }}
      >
        <label className="sr-only" htmlFor={`note-${id}`}>
          Iets uit dit bestand onthouden
        </label>
        <input id={`note-${id}`} className="ui-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Iets belangrijks uit dit bestand onthouden…" />
        <Button small type="submit" disabled={!note.trim() || remember.busy}>
          Bewaar als geheugen
        </Button>
      </form>
      {saved.length > 0 && <p className="muted small" role="status">Opgeslagen als geheugen, gekoppeld aan dit bestand.</p>}

      <details className="lib-preview" open={item.text.readable}>
        <summary>Inhoud bekijken</summary>
        {item.text.readable ? <pre>{item.preview}</pre> : <p className="muted">{item.text.note ?? 'Geen leesbare tekst.'}</p>}
        {item.text.chars > item.preview.length && <p className="muted small">Eerste {item.preview.length.toLocaleString('nl-NL')} tekens. Download het bestand voor alles.</p>}
      </details>
    </div>
  );
}
