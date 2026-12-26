import { useEffect, useState } from 'react';
import { RELEASE_PARTS, type ReleasePart, type VideoAsset, type YouTubeConnection, type YouTubeRelease } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';
import { AssetPicker, PromptList } from './Factory';

const PART_LABEL: Record<ReleasePart, string> = { title: 'Titel', description: 'Beschrijving', thumbnail: 'Thumbnail', video: 'Video' };
const STATUS: Record<YouTubeRelease['parts'][ReleasePart]['status'], { label: string; tone: 'neutral' | 'amber' | 'mint' | 'rose' }> = {
  draft: { label: 'concept', tone: 'neutral' },
  pending: { label: 'wacht op jou', tone: 'amber' },
  approved: { label: 'goedgekeurd', tone: 'mint' },
  rejected: { label: 'afgewezen', tone: 'rose' },
};

/** A playable address for a Video Studio file (fetched first when the API uses a token). */
function useAssetUrl(id?: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let alive = true;
    setUrl(undefined);
    if (id) void api.videoAssetUrl(id).then((u) => alive && setUrl(u), () => undefined);
    return () => void (alive = false);
  }, [id]);
  return url;
}

function PartPreview({ part, r, assets }: { part: ReleasePart; r: YouTubeRelease; assets: VideoAsset[] }) {
  const asset = (id?: string) => assets.find((a) => a.id === id);
  const thumbUrl = useAssetUrl(part === 'thumbnail' ? r.thumbnailAssetId : undefined);
  const videoUrl = useAssetUrl(part === 'video' ? r.videoAssetId : undefined);
  if (part === 'title') return <p className="yt-part__title">{r.title || <span className="muted">nog leeg</span>}</p>;
  if (part === 'description')
    return (
      <div className="yt-part__desc">
        <p>{r.description || <span className="muted">nog leeg</span>}</p>
        {r.tags.length > 0 && <p className="small muted">Tags: {r.tags.join(', ')}</p>}
      </div>
    );
  if (part === 'thumbnail') {
    const a = asset(r.thumbnailAssetId);
    return (
      <div className="small">
        {a ? thumbUrl && <img className="yt-part__thumb" src={thumbUrl} alt={`Thumbnail ${a.name}`} /> : <p className="muted">Nog geen afbeelding.</p>}
        {r.thumbnailConcept && <p>Idee: {r.thumbnailConcept}</p>}
      </div>
    );
  }
  const v = asset(r.videoAssetId);
  return v ? (
    videoUrl ? <video className={`yt-part__video ${r.isShort ? 'is-short' : ''}`} src={videoUrl} controls preload="metadata" aria-label={`Video ${v.name}`} /> : <p className="small muted">{v.name}</p>
  ) : (
    <p className="small muted">Nog geen video gekozen.</p>
  );
}

function ReleaseCard({ release: r, assets, connection, focus, onChanged, navigate }: { release: YouTubeRelease; assets: VideoAsset[]; connection?: YouTubeConnection; focus: boolean; onChanged: () => void; navigate: SectionProps['navigate'] }) {
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState(r.title);
  const [description, setDescription] = useState(r.description);
  const [tags, setTags] = useState(r.tags.join(', '));
  const [concept, setConcept] = useState(r.thumbnailConcept ?? '');
  useEffect(() => (setTitle(r.title), setDescription(r.description), setTags(r.tags.join(', ')), setConcept(r.thumbnailConcept ?? '')), [r]);
  const save = useAction((patch: Parameters<typeof api.ytUpdateRelease>[1]) => api.ytUpdateRelease(r.id, patch));
  const ask = useAction((parts: ReleasePart[]) => api.ytRequestParts(r.id, parts));
  const upload = useAction((at?: string) => api.ytRequestUpload(r.id, at));
  const publish = useAction(() => api.ytRequestPublish(r.id));
  const [plan, setPlan] = useState('');
  const remove = useAction(() => api.ytDeleteRelease(r.id));
  const err = save.error ?? ask.error ?? upload.error ?? publish.error ?? remove.error;
  const open = RELEASE_PARTS.filter((p) => r.parts[p].status === 'draft' || r.parts[p].status === 'rejected');
  const allApproved = RELEASE_PARTS.every((p) => r.parts[p].status === 'approved');
  const up = r.upload;
  const uploadBlock = !allApproved
    ? `Keur eerst alle vier de onderdelen goed (${RELEASE_PARTS.filter((p) => r.parts[p].status !== 'approved').map((p) => PART_LABEL[p].toLowerCase()).join(', ')} nog niet).`
    : connection?.source === 'demo'
      ? 'In Demo Mode wordt er nooit iets naar YouTube geüpload.'
      : !connection?.signedIn
        ? 'Log eerst in met Google (tab Kanaal).'
        : !connection.canUpload
          ? 'Sta eerst uploads toe (tab Kanaal, "Uploads toestaan").'
          : !r.videoAssetId
            ? 'Kies eerst een video.'
            : undefined;
  const patch = async (p: Parameters<typeof api.ytUpdateRelease>[1]) => (await save.run(p)) && onChanged();

  return (
    <Panel
      title={r.title || 'Zonder titel'}
      actions={
        <span className="inline-actions">
          {r.isShort ? <Chip tone="violet">Short</Chip> : <Chip>lange video</Chip>}
          {up?.status === 'done' && <Chip tone="mint">{r.publish?.status === 'done' ? 'openbaar' : up.publishAt ? 'gepland' : 'privé geüpload'}</Chip>}
        </span>
      }
    >
      <div className={`yt-release ${focus ? 'is-focus' : ''}`} id={`release-${r.id}`}>
        {r.from && <p className="small muted">Uit: {r.from.label}</p>}
        <ol className="yt-parts" aria-label="Onderdelen om goed te keuren">
          {RELEASE_PARTS.map((p) => {
            const st = r.parts[p];
            return (
              <li key={p} className={`yt-part yt-part--${st.status}`}>
                <header className="yt-part__head">
                  <h4>{PART_LABEL[p]}</h4>
                  <Chip tone={STATUS[st.status].tone}>{STATUS[st.status].label}</Chip>
                </header>
                <PartPreview part={p} r={r} assets={assets} />
                <div className="inline-actions">
                  {(st.status === 'draft' || st.status === 'rejected') && (
                    <Button small disabled={ask.busy} onClick={async () => (await ask.run([p])) && onChanged()}>
                      Vraag goedkeuring
                    </Button>
                  )}
                  {st.status === 'pending' && (
                    <button type="button" className="link-button small" onClick={() => navigate('approvals')}>
                      Beoordeel in Goedkeuringen
                    </button>
                  )}
                  {st.decidedAt && <span className="small muted">{formatDate(st.decidedAt)}</span>}
                </div>
              </li>
            );
          })}
        </ol>
        <p className="muted small">Elk onderdeel keur je apart goed in Goedkeuringen. Pas je daarna iets aan, dan vervalt de goedkeuring van dat onderdeel en vraag je hem opnieuw.</p>

        {edit ? (
          <div className="stack yt-release__edit">
            <label className="small">
              Titel ({title.length}/100)
              <input className="ui-input" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="small">
              Beschrijving
              <textarea className="ui-input" rows={5} value={description} maxLength={5000} onChange={(e) => setDescription(e.target.value)} />
            </label>
            <label className="small">
              Tags (komma ertussen)
              <input className="ui-input" value={tags} onChange={(e) => setTags(e.target.value)} />
            </label>
            <label className="small">
              Thumbnail-idee
              <input className="ui-input" value={concept} maxLength={500} onChange={(e) => setConcept(e.target.value)} />
            </label>
            <div className="inline-actions">
              <Button
                small
                variant="primary"
                disabled={save.busy}
                onClick={async () =>
                  (await save.run({
                    title,
                    description,
                    tags: tags
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                    thumbnailConcept: concept,
                  })) && (setEdit(false), onChanged())
                }
              >
                Opslaan
              </Button>
              <Button small onClick={() => setEdit(false)}>
                Annuleren
              </Button>
            </div>
          </div>
        ) : (
          <div className="yt-release__pick">
            <AssetPicker assets={assets} value={r.videoAssetId ?? ''} onChange={(v) => void patch({ videoAssetId: v })} label="Video" kinds={['upload', 'render']} />
            <AssetPicker assets={assets.filter((a) => /^image\/(jpeg|png)$/.test(a.mime))} value={r.thumbnailAssetId ?? ''} onChange={(v) => void patch({ thumbnailAssetId: v })} label="Thumbnail-afbeelding" kinds={['thumbnail']} />
            <label className="small yt-check">
              <input type="checkbox" checked={r.isShort} onChange={(e) => void patch({ isShort: e.target.checked })} /> Dit is een Short
            </label>
            <Button small onClick={() => setEdit(true)}>
              Tekst bewerken
            </Button>
            {open.length > 1 && (
              <Button small disabled={ask.busy} onClick={async () => (await ask.run(open)) && onChanged()}>
                Vraag goedkeuring voor alle {open.length}
              </Button>
            )}
          </div>
        )}

        <details className="yt-sources">
          <summary className="small">Bronbestanden en gebruikte AI-instructies</summary>
          <ul className="small">
            {r.sources.length ? (
              r.sources.map((s, i) => (
                <li key={i}>
                  {s.label}
                  {s.detail && <span className="muted"> · {s.detail}</span>}
                </li>
              ))
            ) : (
              <li>Door jou ingevuld, geen andere bronnen.</li>
            )}
          </ul>
          <PromptList prompts={r.prompts} />
        </details>

        <section className="yt-upload" aria-label="Upload naar YouTube">
          <h4 className="small">Upload naar YouTube</h4>
          {up?.status === 'done' ? (
            <div className="stack-s">
              <p className="small">
                Geüpload als <strong>privé</strong> video ({up.videoId}) op {formatDate(up.at)}.{' '}
                {up.publishAt && r.publish?.status !== 'done' && <>YouTube maakt hem openbaar op {formatDate(up.publishAt)}, zoals je goedkeurde. </>}
                {r.publish?.status === 'done' ? <strong>Openbaar gemaakt op {formatDate(r.publish.at)}.</strong> : 'Bekijk hem eerst zelf.'}{' '}
                <a href={`https://studio.youtube.com/video/${encodeURIComponent(up.videoId ?? '')}/edit`} target="_blank" rel="noreferrer noopener">
                  Openen in YouTube Studio
                </a>
                {up.error && <span className="yt-warn"> {up.error}</span>}
              </p>
              {r.publish?.status === 'failed' && <p className="small yt-warn">Openbaar maken mislukt: {r.publish.error}</p>}
              {r.publish?.status === 'pending' ? (
                <p className="small">
                  Publicatie wacht op je goedkeuring.{' '}
                  <button type="button" className="link-button" onClick={() => navigate('approvals')}>
                    Naar Goedkeuringen
                  </button>
                </p>
              ) : r.publish?.status === 'publishing' ? (
                <p className="small">Bezig met openbaar maken…</p>
              ) : (
                r.publish?.status !== 'done' && (
                  <div className="inline-actions">
                    <Button small disabled={publish.busy || !connection?.canPublish} onClick={async () => (await publish.run()) && onChanged()}>
                      Vraag goedkeuring voor openbaar maken
                    </Button>
                    {!connection?.canPublish && <span className="muted small">Sta dit eerst toe onder Kanaal, of doe het zelf in YouTube Studio.</span>}
                  </div>
                )
              )}
            </div>
          ) : up?.status === 'pending' ? (
            <p className="small">
              Uploadverzoek wacht op je goedkeuring.{' '}
              <button type="button" className="link-button" onClick={() => navigate('approvals')}>
                Naar Goedkeuringen
              </button>
            </p>
          ) : up?.status === 'uploading' ? (
            <p className="small">Bezig met uploaden…</p>
          ) : (
            <>
              {up?.status === 'failed' && <p className="small yt-warn">Vorige upload mislukt: {up.error}</p>}
              <div className="inline-actions">
                <Button variant="primary" disabled={!!uploadBlock || upload.busy} onClick={async () => (await upload.run()) && onChanged()}>
                  Vraag goedkeuring voor privé-upload
                </Button>
                <label className="small">
                  Of plan een moment{' '}
                  <input className="ui-input" type="datetime-local" value={plan} disabled={!!uploadBlock} onChange={(e) => setPlan(e.target.value)} />
                </label>
                {plan && (
                  <Button disabled={!!uploadBlock || upload.busy} onClick={async () => (await upload.run(new Date(plan).toISOString())) && onChanged()}>
                    Vraag goedkeuring voor geplande upload
                  </Button>
                )}
              </div>
              <p className="muted small">{uploadBlock ?? 'Na je goedkeuring wordt de video privé geüpload. Bij een gekozen moment maakt YouTube hem dan vanzelf openbaar.'}</p>
            </>
          )}
        </section>

        <div className="inline-actions">
          <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm('Dit concept verwijderen? Bestanden in Video Studio blijven staan.') && (await remove.run()) && onChanged()}>
            Concept verwijderen
          </Button>
        </div>
        {err && <ErrorState error={err} />}
      </div>
    </Panel>
  );
}

/** Every video on its way to YouTube, with each part approved on its own. */
export function ReleasesPanel({ focusId, navigate }: { focusId?: string; navigate: SectionProps['navigate'] }) {
  const releases = useApi(() => api.ytReleases(), [focusId]);
  const assets = useApi(() => api.videoAssets(), []);
  const connection = useApi(() => api.ytConnection(), []);
  const create = useAction(() => api.ytCreateRelease({ title: '', description: '' }));
  useEffect(() => {
    if (focusId && releases.data) document.getElementById(`release-${focusId}`)?.scrollIntoView?.({ block: 'start' });
  }, [focusId, releases.data]);
  return (
    <div className="stack">
      <Panel title="Goedkeuring">
        <p className="small">
          Niets gaat naar YouTube zonder jouw goedkeuring. Per video keur je titel, beschrijving, thumbnail en video apart goed, met een preview, de bronnen en de AI-instructies erbij. Daarna vraag je los toestemming voor de upload. Die is <strong>privé</strong>, of privé tot een moment dat jij kiest. Openbaar maken vraagt een aparte goedkeuring.
        </p>
        <div className="inline-actions">
          <Button disabled={create.busy} onClick={async () => (await create.run()) && releases.reload()}>
            Leeg concept maken
          </Button>
          <span className="muted small">Of zet een variant uit de Shorts Factory of een fragment uit Repurposing klaar.</span>
        </div>
        {create.error && <ErrorState error={create.error} />}
      </Panel>
      {releases.loading && !releases.data && <LoadingState label="Concepten laden" />}
      {releases.error && <ErrorState error={releases.error} onRetry={releases.reload} />}
      {releases.data?.length === 0 && <EmptyState title="Nog niets klaargezet">Kies in de Shorts Factory of bij Repurposing "Klaarzetten voor goedkeuring".</EmptyState>}
      {releases.data?.map((r) => (
        <ReleaseCard key={r.id} release={r} assets={assets.data ?? []} connection={connection.data} focus={r.id === focusId} onChanged={releases.reload} navigate={navigate} />
      ))}
    </div>
  );
}
