import { useState, type FormEvent } from 'react';
import { CAPTION_PLATFORMS, type CaptionPlatform, type RepurposeRun, type VideoAsset } from '@sbos/types';
import { Button, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { AssetPicker, PromptList } from './Factory';

const PLATFORM: Record<CaptionPlatform, string> = { youtube: 'YouTube Shorts', tiktok: 'TikTok', instagram: 'Instagram Reels' };
const t = (s?: number) => (s === undefined ? '' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

function Fragments({ run, assets, onChanged, onRelease, navigate }: { run: RepurposeRun; assets: VideoAsset[]; onChanged: () => void; onRelease: (id: string) => void; navigate: SectionProps['navigate'] }) {
  const [assetId, setAssetId] = useState(run.assetId ?? '');
  const project = useAction((n: number) => api.ytFragmentProject(run.id, n, assetId || undefined));
  const captions = useAction((n: number) => api.ytFragmentCaptions(run.id, n));
  const release = useAction((n: number) => api.ytCreateRelease({ repurposeId: run.id, fragment: n }));
  const remove = useAction(() => api.ytDeleteRepurpose(run.id));
  const [busy, setBusy] = useState<string>();
  const err = project.error ?? captions.error ?? release.error ?? remove.error;
  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    const ok = await fn();
    setBusy(undefined);
    if (ok) onChanged();
  };
  return (
    <Panel
      title={run.title}
      actions={
        <span className="inline-actions">
          <OriginBadge origin={run.origin} detail={run.model} />
          <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm('Deze repurposing verwijderen? Gemaakte Video Studio-projecten blijven bestaan.') && (await remove.run()) && onChanged()}>
            Verwijderen
          </Button>
        </span>
      }
    >
      {!run.hasTimes && <p className="small yt-warn">Het transcript had geen tijdcodes. Fragmenten zonder tijden zet je zelf in Video Studio.</p>}
      {!run.assetId && <AssetPicker assets={assets} value={assetId} onChange={setAssetId} label="De lange video in Video Studio" />}
      <ol className="plain-list yt-fragments">
        {run.fragments.map((f, i) => (
          <li key={i} className="yt-fragment">
            <div className="topic__head">
              <span>
                <span className="mono small yt-fragment__time">{f.start !== undefined ? `${t(f.start)}–${t(f.end)}` : 'tijd onbekend'}</span> <strong>{f.title}</strong>
              </span>
            </div>
            <p className="small">
              <strong>Hook:</strong> {f.hook}
            </p>
            <p className="small muted">{f.why}</p>
            <details>
              <summary className="small">Script</summary>
              <p className="small yt-variant__text">{f.script}</p>
            </details>
            {f.captions && (
              <dl className="yt-captions small">
                {CAPTION_PLATFORMS.filter((p) => f.captions?.[p]).map((p) => (
                  <div key={p}>
                    <dt>{PLATFORM[p]}</dt>
                    <dd>{f.captions![p]}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="inline-actions">
              <Button small disabled={!!busy || f.start === undefined || !(assetId || run.assetId)} onClick={() => void act(`p${i}`, () => project.run(i))}>
                {f.projectId ? 'Nieuw 9:16-project' : '9:16-versie maken'}
              </Button>
              <Button small disabled={!!busy} onClick={() => void act(`c${i}`, () => captions.run(i))}>
                {busy === `c${i}` ? 'Bezig…' : f.captions ? 'Captions opnieuw' : 'Captions per platform'}
              </Button>
              <Button small variant="primary" disabled={!!busy} onClick={async () => {
                const r = await release.run(i);
                if (r) onRelease(r.id);
              }}>
                Klaarzetten voor goedkeuring
              </Button>
            </div>
            {f.projectId && (
              <p className="small">
                9:16-project met alleen dit fragment en de ondertitelregels klaargezet (nog niet ingebrand).{' '}
                <button type="button" className="link-button" onClick={() => navigate('video')}>
                  Open Video Studio
                </button>{' '}
                om te bekijken en te renderen.
              </p>
            )}
          </li>
        ))}
      </ol>
      <details className="yt-sources">
        <summary className="small">AI-instructies</summary>
        <PromptList prompts={run.prompts} />
      </details>
      {err && <ErrorState error={err} />}
    </Panel>
  );
}

type Source = 'text' | 'file' | 'project';

/** A long video into several Shorts: fragments from its transcript, 9:16 projects, subtitles and captions. */
export function RepurposePanel({ onRelease, navigate }: { onRelease: (id: string) => void; navigate: SectionProps['navigate'] }) {
  const runs = useApi(() => api.ytRepurposeRuns(), []);
  const assets = useApi(() => api.videoAssets(), []);
  const files = useApi(() => api.library(), []);
  const projects = useApi(() => api.videoProjects(), []);
  const [assetId, setAssetId] = useState('');
  const [source, setSource] = useState<Source>('text');
  const [text, setText] = useState('');
  const [fileId, setFileId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [count, setCount] = useState(4);
  const make = useAction(() =>
    api.ytRepurpose({
      ...(source === 'text' ? { text, title: title || undefined } : source === 'file' ? { fileId, title: title || undefined } : { projectId }),
      assetId: assetId || undefined,
      count,
    }),
  );
  const ready = source === 'text' ? text.trim().length >= 40 : source === 'file' ? !!fileId : !!projectId;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await make.run()) runs.reload();
  };
  const withCues = (projects.data ?? []).filter((p) => p.edits.subtitles?.cues.length);
  return (
    <div className="stack">
      <Panel title="Repurposing: lange video naar Shorts">
        <form className="stack" onSubmit={(e) => void submit(e)} aria-label="Lange video omzetten">
          <div className="yt-steps small">
            <span>
              1. Upload de lange video in{' '}
              <button type="button" className="link-button" onClick={() => navigate('video')}>
                Video Studio
              </button>
            </span>
            <span>2. Geef het transcript met tijdcodes</span>
            <span>3. Kies fragmenten en maak 9:16-versies</span>
          </div>
          <AssetPicker assets={assets.data ?? []} value={assetId} onChange={setAssetId} label="Lange video (optioneel, nodig voor 9:16-versies)" />
          <fieldset className="studio-platforms">
            <legend className="small">Transcript</legend>
            {(
              [
                ['text', 'Plakken'],
                ['file', 'Bestand uit je bibliotheek'],
                ['project', 'Videoproject met ondertitels'],
              ] as const
            ).map(([id, label]) => (
              <label key={id} className={`studio-platform ${source === id ? 'is-on' : ''}`}>
                <input type="radio" name="repurpose-source" checked={source === id} onChange={() => setSource(id)} />
                {label}
              </label>
            ))}
          </fieldset>
          {source === 'text' && (
            <label className="small">
              Transcript met tijdcodes
              <textarea className="ui-input" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={'[00:00] Welkom…\n[00:12] Eerste punt…'} />
            </label>
          )}
          {source === 'file' && (
            <label className="small">
              Bestand
              <select className="ui-select" value={fileId} onChange={(e) => setFileId(e.target.value)}>
                <option value="">Kies een bestand…</option>
                {(files.data ?? [])
                  .filter((f) => f.text.readable)
                  .map((f) => (
                    <option key={f.entity.id} value={f.entity.id}>
                      {f.entity.title}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {source === 'project' && (
            <label className="small">
              Videoproject
              <select className="ui-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">{withCues.length ? 'Kies een videoproject…' : 'Geen videoprojecten met ondertitels'}</option>
                {withCues.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="inline-actions">
            {source !== 'project' && (
              <label className="small">
                Titel
                <input className="ui-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="optioneel" />
              </label>
            )}
            <label className="small">
              Aantal fragmenten
              <input className="ui-input ui-input--inline" type="number" min={2} max={8} value={count} onChange={(e) => setCount(Number(e.target.value))} />
            </label>
          </div>
          <div className="inline-actions">
            <Button type="submit" variant="primary" disabled={!ready || make.busy}>
              {make.busy ? 'Bezig…' : 'Stel fragmenten voor'}
            </Button>
          </div>
          <p className="muted small">De tekst van de video gaat naar het taalmodel. Het mag alleen tijden gebruiken die in het transcript staan; verzonnen tijden worden weggehaald.</p>
          {make.error && <ErrorState error={make.error} />}
        </form>
      </Panel>
      {runs.loading && !runs.data && <LoadingState label="Laden" />}
      {runs.error && <ErrorState error={runs.error} onRetry={runs.reload} />}
      {runs.data?.length === 0 && <EmptyState title="Nog geen lange video omgezet">Begin hierboven.</EmptyState>}
      {runs.data?.map((r) => (
        <Fragments key={r.id} run={r} assets={assets.data ?? []} onChanged={runs.reload} onRelease={onRelease} navigate={navigate} />
      ))}
    </div>
  );
}
