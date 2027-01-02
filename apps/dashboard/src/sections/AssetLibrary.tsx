import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ASSET_KINDS,
  ASSET_KIND_LABELS,
  ASSET_RIGHTS,
  ASSET_RIGHTS_LABELS,
  ASSET_SOURCES,
  ASSET_SOURCE_LABELS,
  ASSET_STATUSES,
  ASSET_STATUS_LABELS,
  commercialUse,
  type Asset,
  type AssetKind,
  type AssetRights,
  type AssetSource,
  type AssetStatus,
} from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, Field, LoadingState, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api, type AssetDraft } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader, formatDate } from '../components/common';
import { formatBytes } from '../components/RecordFields';

const RIGHTS_TONE: Record<AssetRights, 'mint' | 'amber' | 'rose' | 'neutral'> = {
  commercial: 'mint',
  known: 'neutral',
  editorial: 'amber',
  restricted: 'rose',
  unknown: 'rose',
};

const EMPTY: AssetDraft = { name: '', kind: 'image', source: 'own', rights: 'unknown', licenceVerified: false, tags: [], status: 'concept' };

/** Your images, videos, audio, brand files, templates and scripts, each with its rights. Files stay on this computer. */
export function AssetLibrary({ mode }: SectionProps) {
  const assets = useApi(() => api.assets(), [mode]);
  const [kind, setKind] = useState<AssetKind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Asset | 'new' | undefined>();
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (assets.data ?? []).filter((a) => (kind === 'all' || a.kind === kind) && (!q || [a.name, a.project, a.maker, ...a.tags].some((x) => x?.toLowerCase().includes(q))));
  }, [assets.data, kind, query]);
  const unsafe = (assets.data ?? []).filter((a) => !commercialUse(a).safe).length;

  return (
    <div className="stack">
      <SectionHeader
        title="Asset Library"
        intro="Al je beeld, geluid, brand-bestanden en scripts op één plek, met de rechten erbij. Bestanden blijven op deze computer. Iets van internet komt er alleen in met een licentie die jij hebt gecontroleerd."
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            Asset toevoegen
          </Button>
        }
      />
      {unsafe > 0 && (
        <div className="notice" role="status">
          <b>{unsafe === 1 ? '1 asset' : `${unsafe} assets`} niet veilig voor commercieel gebruik.</b> Bekijk de waarschuwing per asset.
        </div>
      )}
      {editing && <AssetForm key={editing === 'new' ? 'new' : editing.id} asset={editing === 'new' ? undefined : editing} onDone={() => (setEditing(undefined), assets.reload())} onCancel={() => setEditing(undefined)} />}

      <div className="asset-filters">
        <div className="tabs" role="group" aria-label="Soort asset">
          {(['all', ...ASSET_KINDS] as const).map((k) => (
            <button key={k} type="button" className="tab" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'all' ? 'Alles' : ASSET_KIND_LABELS[k]}
            </button>
          ))}
        </div>
        <input className="ui-input asset-filters__search" type="search" placeholder="Zoek op naam, project, maker of tag" aria-label="Assets zoeken" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {assets.loading && <LoadingState label="Assets laden" />}
      {assets.error && <ErrorState error={assets.error} onRetry={assets.reload} />}
      {assets.data?.length === 0 && (
        <EmptyState title="Nog geen assets" action={<Button onClick={() => setEditing('new')}>Eerste asset toevoegen</Button>}>
          Voeg je logo, thumbnails of muziek toe, met de licentie erbij.
        </EmptyState>
      )}
      {assets.data && assets.data.length > 0 && shown.length === 0 && <p className="muted">Niets gevonden met dit filter.</p>}
      <ul className="asset-grid">
        {shown.map((a) => (
          <li key={a.id}>
            <AssetCard asset={a} onEdit={() => setEditing(a)} onChanged={assets.reload} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function useFileUrl(asset: Asset): string | undefined {
  const [url, setUrl] = useState<string>();
  const preview = asset.file && /^(image\/(png|jpeg|webp|gif)|video\/|audio\/)/.test(asset.file.mime);
  useEffect(() => {
    let alive = true;
    let made: string | undefined;
    if (preview)
      void api.assetFileUrl(asset.id).then((u) => {
        if (!alive) return;
        made = u.startsWith('blob:') ? u : undefined;
        setUrl(u);
      });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [asset.id, asset.file?.sha256, preview]);
  return url;
}

function AssetCard({ asset: a, onEdit, onChanged }: { asset: Asset; onEdit: () => void; onChanged: () => void }) {
  const url = useFileUrl(a);
  const use = commercialUse(a);
  const remove = useAction(api.deleteAsset);
  const upload = useAction(api.uploadAssetFile);
  const download = useAction(api.downloadAssetFile);
  const input = useRef<HTMLInputElement>(null);
  const mime = a.file?.mime ?? '';
  const error = remove.error ?? upload.error ?? download.error;
  return (
    <article className="asset-card" aria-labelledby={`asset-${a.id}`}>
      <div className="asset-card__media">
        {url && mime.startsWith('image/') && <img src={url} alt={`Voorbeeld van ${a.name}`} loading="lazy" />}
        {url && mime.startsWith('video/') && <video src={url} controls preload="metadata" aria-label={`Video ${a.name}`} />}
        {url && mime.startsWith('audio/') && <audio src={url} controls preload="none" aria-label={`Audio ${a.name}`} />}
        {!url && <span className="asset-card__kind" aria-hidden="true">{ASSET_KIND_LABELS[a.kind]}</span>}
      </div>
      <div className="asset-card__body">
        <h3 id={`asset-${a.id}`} className="asset-card__name">
          {a.name}
        </h3>
        <div className="chips">
          <Chip>{ASSET_KIND_LABELS[a.kind]}</Chip>
          <Chip tone={RIGHTS_TONE[a.rights]}>{ASSET_RIGHTS_LABELS[a.rights]}</Chip>
          <Chip tone={a.status === 'archived' ? 'neutral' : 'nav'}>{ASSET_STATUS_LABELS[a.status]}</Chip>
        </div>
        {!use.safe && (
          <p className="asset-card__warn" role="note">
            ⚠ {use.warning}
          </p>
        )}
        <dl className="meta-grid asset-card__meta">
          <dt>Bron</dt>
          <dd>{ASSET_SOURCE_LABELS[a.source]}</dd>
          <dt>Maker</dt>
          <dd>{a.maker || 'onbekend'}</dd>
          <dt>Licentie</dt>
          <dd>
            {a.licence || 'onbekend'}
            {a.licenceVerified ? ' · gecontroleerd' : ''}
          </dd>
          {a.downloadUrl && (
            <>
              <dt>Link</dt>
              <dd>
                <a href={a.downloadUrl} target="_blank" rel="noreferrer noopener" className="ui-link">
                  {hostOf(a.downloadUrl)}
                </a>
              </dd>
            </>
          )}
          {a.project && (
            <>
              <dt>Project</dt>
              <dd>{a.project}</dd>
            </>
          )}
          <dt>Datum</dt>
          <dd>{a.date ?? formatDate(a.createdAt)}</dd>
          {a.rightsNote && (
            <>
              <dt>Gebruik</dt>
              <dd>{a.rightsNote}</dd>
            </>
          )}
        </dl>
        {a.tags.length > 0 && (
          <div className="chips">
            {a.tags.map((t) => (
              <Chip key={t}>#{t}</Chip>
            ))}
          </div>
        )}
        <p className="small muted">{a.file ? `${a.file.name} · ${formatBytes(a.file.size)}` : 'Nog geen bestand'}</p>
        <input
          ref={input}
          type="file"
          hidden
          aria-label={`Bestand voor ${a.name}`}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f && (await upload.run(a.id, f))) onChanged();
            if (input.current) input.current.value = '';
          }}
        />
        <div className="row">
          <Button small onClick={onEdit}>
            Bewerken
          </Button>
          <Button small disabled={upload.busy} onClick={() => input.current?.click()}>
            {upload.busy ? 'Uploaden…' : a.file ? 'Ander bestand' : 'Bestand toevoegen'}
          </Button>
          {a.file && (
            <Button small onClick={() => download.run(a)} aria-label={`Download ${a.name}`}>
              Download
            </Button>
          )}
          <Button small variant="danger" onClick={async () => window.confirm(`"${a.name}" verwijderen? Het bestand gaat ook weg.`) && (await remove.run(a.id)) && onChanged()}>
            Verwijderen
          </Button>
        </div>
        {error && <ErrorState error={error} />}
      </div>
    </article>
  );
}

function AssetForm({ asset, onDone, onCancel }: { asset?: Asset; onDone: () => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<AssetDraft>(() => (asset ? { ...EMPTY, ...strip(asset) } : EMPTY));
  const [tags, setTags] = useState((asset?.tags ?? []).join(', '));
  const save = useAction((d: AssetDraft) => (asset ? api.updateAsset(asset.id, d) : api.createAsset(d)));
  const set = <K extends keyof AssetDraft>(k: K, v: AssetDraft[K]) => setDraft({ ...draft, [k]: v });
  const internet = draft.source === 'internet';
  const use = commercialUse(draft);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { ...draft, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) };
    if (await save.run(body)) onDone();
  };
  return (
    <Panel title={asset ? `Bewerken: ${asset.name}` : 'Asset toevoegen'}>
      <form className="asset-form" onSubmit={(e) => void submit(e)}>
        <Field label="Naam">{(id) => <input id={id} className="ui-input" required value={draft.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <Field label="Soort">
          {(id) => (
            <select id={id} className="ui-select" value={draft.kind} onChange={(e) => set('kind', e.target.value as AssetKind)}>
              {ASSET_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ASSET_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Bron">
          {(id) => (
            <select id={id} className="ui-select" value={draft.source} onChange={(e) => set('source', e.target.value as AssetSource)}>
              {ASSET_SOURCES.map((k) => (
                <option key={k} value={k}>
                  {ASSET_SOURCE_LABELS[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Maker">{(id) => <input id={id} className="ui-input" value={draft.maker ?? ''} onChange={(e) => set('maker', e.target.value || undefined)} />}</Field>
        <Field label="Licentie" hint={internet ? 'Verplicht voor iets van internet.' : 'Bijv. eigen werk, CC BY 4.0, stocklicentie.'}>
          {(id) => <input id={id} className="ui-input" required={internet} value={draft.licence ?? ''} onChange={(e) => set('licence', e.target.value || undefined)} />}
        </Field>
        <Field label="Downloadlink" hint={internet ? 'Verplicht: waar het origineel en de licentie staan.' : undefined}>
          {(id) => <input id={id} className="ui-input" type="url" required={internet} placeholder="https://…" value={draft.downloadUrl ?? ''} onChange={(e) => set('downloadUrl', e.target.value || undefined)} />}
        </Field>
        <Field label="Gebruiksrechten">
          {(id) => (
            <select id={id} className="ui-select" value={draft.rights} onChange={(e) => set('rights', e.target.value as AssetRights)}>
              {ASSET_RIGHTS.map((k) => (
                <option key={k} value={k}>
                  {ASSET_RIGHTS_LABELS[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Status">
          {(id) => (
            <select id={id} className="ui-select" value={draft.status} onChange={(e) => set('status', e.target.value as AssetStatus)}>
              {ASSET_STATUSES.map((k) => (
                <option key={k} value={k}>
                  {ASSET_STATUS_LABELS[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Project">{(id) => <input id={id} className="ui-input" value={draft.project ?? ''} onChange={(e) => set('project', e.target.value || undefined)} />}</Field>
        <Field label="Datum">{(id) => <input id={id} className="ui-input" type="date" value={draft.date ?? ''} onChange={(e) => set('date', e.target.value || undefined)} />}</Field>
        <Field label="Tags" hint="Gescheiden door komma's.">
          {(id) => <input id={id} className="ui-input" value={tags} onChange={(e) => setTags(e.target.value)} />}
        </Field>
        <Field label="Gebruik en vermelding" hint="Bijv. naamsvermelding, platforms, einddatum.">
          {(id) => <input id={id} className="ui-input" value={draft.rightsNote ?? ''} onChange={(e) => set('rightsNote', e.target.value || undefined)} />}
        </Field>
        <label className="asset-form__check">
          <input type="checkbox" checked={draft.licenceVerified} onChange={(e) => set('licenceVerified', e.target.checked)} /> Ik heb de licentie zelf gecontroleerd
        </label>
        {!use.safe && (
          <p className="asset-card__warn asset-form__wide" role="note">
            ⚠ {use.warning}
          </p>
        )}
        {internet && !draft.licenceVerified && <p className="text-rose small asset-form__wide">Zonder gecontroleerde licentie wordt een bestand van internet niet toegevoegd.</p>}
        {save.error && <ErrorState error={save.error} />}
        <div className="row asset-form__wide">
          <Button type="submit" variant="primary" disabled={save.busy}>
            {asset ? 'Opslaan' : 'Toevoegen'}
          </Button>
          <Button onClick={onCancel}>Annuleren</Button>
        </div>
      </form>
    </Panel>
  );
}

function strip(a: Asset): AssetDraft {
  const { id: _id, createdAt: _c, updatedAt: _u, file: _f, ...rest } = a;
  return rest;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
