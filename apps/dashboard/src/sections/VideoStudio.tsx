import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  PIPELINE_STAGE_LABELS,
  pipelineSteps,
  TEXT_POSITIONS,
  VIDEO_ASPECTS,
  VIDEO_JOB_STATUS_LABELS,
  VIDEO_OPERATION_LABELS,
  type TextOverlay,
  type TextPosition,
  type TimeRange,
  type VideoAsset,
  type VideoAspect,
  type VideoEditSpec,
  type VideoJob,
  type VideoJobStatus,
  type VideoProject,
} from '@sbos/types';
import { Button, Chip, ConnectionBadge, EmptyState, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { useHashItem } from '../hashItem';
import { Pre, SectionHeader, formatDate } from '../components/common';
import { formatBytes } from '../components/RecordFields';
import { cuesToText, formatTime, parseSubtitles, parseTime } from '../videoTime';
import { buildLayers, frameRatio, positionY, subtitleY } from '../video/layers';

const STATUS_TONE: Record<VideoJobStatus, 'neutral' | 'amber' | 'blue' | 'cyan' | 'mint' | 'rose'> = {
  draft: 'neutral',
  awaiting_approval: 'amber',
  queued: 'blue',
  processing: 'cyan',
  completed: 'mint',
  failed: 'rose',
  cancelled: 'neutral',
};

const ASPECT_LABEL: Record<VideoAspect, string> = {
  original: 'Origineel',
  '9:16': '9:16 verticaal (Reels, Shorts, TikTok)',
  '1:1': '1:1 vierkant',
  '16:9': '16:9 liggend',
};

export function VideoStudio({ navigate }: SectionProps) {
  const provider = useApi(() => api.videoProvider(), []);
  const assets = useApi(() => api.videoAssets(), []);
  const projects = useApi(() => api.videoProjects(), []);
  const jobs = useApi(() => api.videoJobs(), [], 2000);
  const linked = useHashItem();
  const [openId, setOpenId] = useState<string | undefined>(linked);
  useEffect(() => {
    if (linked) setOpenId(linked);
  }, [linked]);
  const open = projects.data?.find((p) => p.id === openId);
  const select = (id: string) => (setOpenId(id), navigate('video', id));
  const assetsById = new Map((assets.data ?? []).map((a) => [a.id, a]));
  const reloadAll = () => (assets.reload(), projects.reload(), jobs.reload());
  // A finished render adds files: fetch the file list again when a job names files we do not have yet.
  const unknownOutput = assets.data && (jobs.data ?? []).some((j) => j.outputAssetIds.some((id) => !assetsById.has(id)));
  useEffect(() => {
    if (unknownOutput && !assets.loading) assets.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unknownOutput]);

  return (
    <div className="stack">
      <SectionHeader
        title="Video Studio"
        intro="Van bronvideo naar een video die je zelf publiceert. Renders starten pas na je goedkeuring in het Approval Center. Een render heet pas voltooid als FFmpeg zonder fouten stopte en het bestand te lezen is. Er wordt nooit iets gepubliceerd."
        actions={provider.data && <ProviderBadge provider={provider.data} />}
      />
      {provider.data && provider.data.check.state !== 'connected' && provider.data.check.state !== 'demo' && (
        <div className="notice" role="status">
          <b>Renderen kan nog niet.</b> {provider.data.check.detail} Uploaden, bewerkplannen en hooks maken werkt wel.
        </div>
      )}
      <div className="two-col">
        <div className="stack">
          <UploadPanel
            onUploaded={async (asset) => {
              assets.reload();
              const project = await api.createVideoProject(asset.id);
              projects.reload();
              select(project.id);
            }}
          />
          <Panel title={`Videoprojecten${projects.data ? ` (${projects.data.length})` : ''}`}>
            {projects.loading && <LoadingState />}
            {projects.error && <ErrorState error={projects.error} onRetry={projects.reload} />}
            {projects.data?.length === 0 && <EmptyState title="Nog geen video's">Upload een bestaande video om te beginnen.</EmptyState>}
            <ul className="entity-list">
              {projects.data?.map((p) => {
                const a = assetsById.get(p.assetId);
                return (
                  <li key={p.id} className="entity-row">
                    <button type="button" className="entity-row__btn" aria-current={open?.id === p.id} onClick={() => select(p.id)}>
                      <span className="entity-row__kind mono">{a?.durationSec ? formatTime(a.durationSec) : 'video'}</span>
                      <span className="entity-row__title">{p.title}</span>
                      <span className="entity-row__meta">
                        {p.edits.aspect !== 'original' && <Chip>{p.edits.aspect}</Chip>}
                        {p.edits.clips?.length ? <Chip>{p.edits.clips.length} clips</Chip> : p.edits.trim ? <Chip>getrimd</Chip> : null}
                        {p.edits.subtitles?.cues.length ? <Chip>ondertitels</Chip> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>
          {provider.data?.supports.includes('generate') && <GeneratePanel onCreated={jobs.reload} />}
        </div>
        <div className="stack">
          {open ? (
            <ProjectEditor
              key={open.id}
              project={open}
              jobs={jobs.data ?? []}
              asset={assetsById.get(open.assetId)}
              canRender={!!provider.data && provider.data.supports.length > 0}
              onChange={reloadAll}
              onDeleted={() => (setOpenId(undefined), navigate('video'), reloadAll())}
            />
          ) : (
            <Panel title="Bewerken">
              <EmptyState title="Kies een videoproject">Of upload een nieuwe video.</EmptyState>
            </Panel>
          )}
          <JobsPanel jobs={jobs.data} error={jobs.error} reload={jobs.reload} assets={assetsById} navigate={navigate} />
        </div>
      </div>
    </div>
  );
}

function ProviderBadge({ provider }: { provider: NonNullable<Awaited<ReturnType<typeof api.videoProvider>>> }) {
  return (
    <span className="chips" title={provider.check.detail}>
      <Chip tone={provider.demo ? 'amber' : 'blue'}>provider: {provider.id}</Chip>
      <ConnectionBadge state={provider.check.state} />
      {provider.external ? <Chip tone="amber">video gaat naar buiten</Chip> : provider.id !== 'none' && <Chip tone="mint">blijft op deze computer</Chip>}
    </span>
  );
}

function readVideoMeta(file: File): Promise<{ duration?: number; width?: number; height?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const done = (meta: { duration?: number; width?: number; height?: number }) => (URL.revokeObjectURL(url), resolve(meta));
    v.preload = 'metadata';
    v.onloadedmetadata = () => done({ duration: Number.isFinite(v.duration) ? v.duration : undefined, width: v.videoWidth || undefined, height: v.videoHeight || undefined });
    v.onerror = () => done({});
    setTimeout(() => done({}), 5000);
    v.src = url;
  });
}

function UploadPanel({ onUploaded }: { onUploaded: (a: VideoAsset) => void }) {
  const upload = useAction(async (file: File) => api.uploadVideo(file, await readVideoMeta(file)));
  const input = useRef<HTMLInputElement>(null);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const asset = await upload.run(file);
    if (input.current) input.current.value = '';
    if (asset) onUploaded(asset);
  };
  return (
    <Panel label="upload" title="Bestaande video uploaden">
      <div className="stack-s">
        <Field label="Videobestand" hint="mp4, mov of webm. Het bestand blijft op deze computer, in de map van de app.">
          {(id) => <input ref={input} id={id} type="file" accept="video/mp4,video/quicktime,video/webm,video/x-m4v" onChange={pick} disabled={upload.busy} />}
        </Field>
        {upload.busy && <LoadingState label="Uploaden" />}
        {upload.error && <ErrorState error={upload.error} />}
      </div>
    </Panel>
  );
}

function useMediaUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let alive = true;
    let made: string | undefined;
    if (id)
      void api.videoAssetUrl(id).then((u) => {
        if (!alive) return;
        made = u.startsWith('blob:') ? u : undefined;
        setUrl(u);
      });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  return url;
}

/** One step of the editor: closed it shows only its name and where it stands. */
function Step({ title, status, open = false, children }: { title: string; status: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="vstep" open={open}>
      <summary>
        <span className="vstep__title">{title}</span>
        <span className="vstep__status">{status}</span>
      </summary>
      <div className="stack-s vstep__body">{children}</div>
    </details>
  );
}

/** The ten steps from source to a video you publish yourself. Nothing here publishes. */
function Pipeline({ project, jobs, onChange }: { project: VideoProject; jobs: VideoJob[]; onChange: () => void }) {
  const steps = pipelineSteps(project, jobs);
  const stage = useAction(api.setVideoStage);
  const done = (s: string) => steps.find((x) => x.stage === s)?.done;
  const act = async (action: Parameters<typeof api.setVideoStage>[1]) => (await stage.run(project.id, action)) && onChange();
  const current = steps.findIndex((s) => !s.done);
  return (
    <section className="pipeline" aria-labelledby={`pipe-${project.id}`}>
      <div className="row-between">
        <h3 id={`pipe-${project.id}`} className="pipeline__title">
          Content Pipeline
        </h3>
        <span className="small muted">
          {steps.filter((s) => s.done).length} van {steps.length} stappen
        </span>
      </div>
      <ol className="pipeline__steps">
        {steps.map((s, i) => (
          <li key={s.stage} className={`pipeline__step ${s.done ? 'is-done' : ''} ${i === current ? 'is-current' : ''}`} title={s.detail}>
            <span className="pipeline__dot" aria-hidden="true" />
            <span className="pipeline__label">{PIPELINE_STAGE_LABELS[s.stage]}</span>
            <span className="sr-only">
              {s.done ? 'klaar' : i === current ? 'volgende stap' : 'nog niet'}: {s.detail}
            </span>
          </li>
        ))}
      </ol>
      <div className="row">
        {!project.review && (
          <Button small onClick={() => act('review')} disabled={stage.busy}>
            Ter review zetten
          </Button>
        )}
        {project.review !== 'approved' && (
          <Button small variant="approve" onClick={() => act('approve')} disabled={stage.busy || !done('fragments')} title={done('fragments') ? undefined : 'Kies eerst wat er in de video komt'}>
            Goedkeuren
          </Button>
        )}
        {project.review === 'approved' && !project.readyToPublishAt && (
          <Button small variant="approve" onClick={() => act('ready')} disabled={stage.busy || !done('exported')} title={done('exported') ? undefined : 'Exporteer eerst een render'}>
            Klaar om zelf te publiceren
          </Button>
        )}
        {project.review && (
          <Button small onClick={() => act('reopen')} disabled={stage.busy}>
            Terugzetten
          </Button>
        )}
      </div>
      {project.readyToPublishAt && <p className="small text-mint">Klaar sinds {formatDate(project.readyToPublishAt)}. Download de render en publiceer hem zelf; deze app publiceert nooit.</p>}
      {stage.error && <ErrorState error={stage.error} />}
    </section>
  );
}

function History({ project }: { project: VideoProject }) {
  const items = [...(project.history ?? [])].reverse();
  if (!items.length) return null;
  return (
    <details className="vstep">
      <summary>
        <span className="vstep__title">Geschiedenis</span>
        <span className="vstep__status">{items.length === 1 ? '1 gebeurtenis' : `${items.length} gebeurtenissen`}</span>
      </summary>
      <ol className="vhistory">
        {items.map((h, i) => (
          <li key={i}>
            <time className="mono small muted">{formatDate(h.at)}</time> {h.text}
          </li>
        ))}
      </ol>
    </details>
  );
}

function ProjectEditor({ project, jobs, asset, canRender, onChange, onDeleted }: { project: VideoProject; jobs: VideoJob[]; asset?: VideoAsset; canRender: boolean; onChange: () => void; onDeleted: () => void }) {
  const src = useMediaUrl(asset?.id);
  const player = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const [edits, setEdits] = useState<VideoEditSpec>(project.edits);
  const [thumbnailAt, setThumbnailAt] = useState<number | undefined>(project.thumbnailAt);
  const [title, setTitle] = useState(project.title);
  const [subsText, setSubsText] = useState(cuesToText(project.edits.subtitles?.cues ?? []));
  const parsed = parseSubtitles(subsText);
  const [clipStart, setClipStart] = useState('');
  const [clipEnd, setClipEnd] = useState('');
  const [description, setDescription] = useState(project.description ?? '');
  const [preparing, setPreparing] = useState<string>();
  const save = useAction(api.updateVideoProject);
  const makeJob = useAction(async (kind: 'edit' | 'thumbnail') => {
    setPreparing('Tekstlagen tekenen…');
    try {
      const drawn = await buildLayers(kind, project.edits, asset, api.uploadVideoLayer, (done, total) => setPreparing(`Tekstlagen tekenen… ${done} van ${total}`));
      setPreparing('Render klaarzetten…');
      return await api.createVideoJob({ kind, projectId: project.id, ...(drawn.layers.length ? drawn : {}) });
    } finally {
      setPreparing(undefined);
    }
  });
  const remove = useAction(api.deleteVideoProject);
  const suggest = useAction(async (operation: 'hooks_titles' | 'captions' | 'description') => {
    const topic = description && operation === 'description' ? `${title}\n${description}` : title;
    const res = await api.runTool<{ suggestions?: string }>('video.prepare', { topic, operation, projectId: project.id }, 'Suggesties via Video Studio');
    if (operation === 'description' && res.status === 'ok' && res.data?.suggestions) setDescription(res.data.suggestions);
    return res;
  });

  const next: VideoEditSpec = {
    ...edits,
    clipMode: edits.clips?.length ? (edits.clipMode ?? 'join') : undefined,
    overlays: edits.overlays?.length ? edits.overlays : undefined,
    subtitles: parsed.cues.length ? { cues: parsed.cues, burnIn: edits.subtitles?.burnIn ?? false } : undefined,
  };
  const dirty = stable(next) !== stable(project.edits) || thumbnailAt !== project.thumbnailAt || title !== project.title || description !== (project.description ?? '');
  const persist = async () => (await save.run(project.id, { title, edits: next, thumbnailAt: thumbnailAt ?? null, description })) && onChange();
  const setOverlays = (overlays: TextOverlay[]) => setEdits({ ...edits, overlays });
  const seek = (t: number) => player.current && (player.current.currentTime = t);
  const setTrim = (patch: Partial<TimeRange>) => {
    const trim = { start: edits.trim?.start ?? 0, end: edits.trim?.end ?? asset?.durationSec ?? now, ...patch };
    setEdits({ ...edits, trim });
  };
  const error = save.error ?? makeJob.error ?? remove.error ?? suggest.error;

  return (
    <Panel label={asset ? `${asset.name} · ${formatBytes(asset.size)}${asset.width ? ` · ${asset.width}×${asset.height}` : ''}` : 'video'} title={project.title}>
      <div className="stack-s">
        <Pipeline project={project} jobs={jobs} onChange={onChange} />
        {asset ? (
          <Preview asset={asset} edits={next} now={now}>
            <video ref={player} className="frame__video" style={{ objectPosition: `${(next.focusX ?? 0.5) * 100}% ${(next.focusY ?? 0.5) * 100}%` }} src={src} controls preload="metadata" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} aria-label={`Video ${project.title}`} />
          </Preview>
        ) : (
          <ErrorState error="De video van dit project bestaat niet meer." />
        )}
        <p className="mono small muted" aria-live="off">
          Positie {formatTime(now)} van {formatTime(asset?.durationSec)}
          {(next.trim || next.clips?.length) && outputTimeAt(now, next) !== undefined ? ` · in de nieuwe video ${formatTime(outputTimeAt(now, next))}` : ''}
        </p>
        {asset && (next.aspect !== 'original' || next.overlays?.length || next.subtitles?.burnIn) && (
          <p className="muted small">Voorbeeld bij benadering: beeldformaat, tekstlagen en ingebrande ondertitels zoals ze ongeveer in de render komen.</p>
        )}

        <Field label="Titel">{(id) => <input id={id} className="ui-input" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>

        <Step title="Knippen en clips" status={next.clips?.length ? `${next.clips.length} clips` : next.trim ? `${formatTime(next.trim.start)} – ${formatTime(next.trim.end)}` : 'hele video'} open>
        <fieldset className="fieldset">
          <legend>Begin en einde knippen</legend>
          <div className="row">
            <TimeInput label="Begin" value={edits.trim?.start} onChange={(v) => setTrim({ start: v ?? 0 })} />
            <TimeInput label="Einde" value={edits.trim?.end} onChange={(v) => setTrim({ end: v ?? asset?.durationSec ?? 0 })} />
            <Button small onClick={() => setTrim({ start: now })}>
              Begin = hier
            </Button>
            <Button small onClick={() => setTrim({ end: now })}>
              Einde = hier
            </Button>
            {edits.trim && (
              <Button small onClick={() => setEdits({ ...edits, trim: undefined })}>
                Niet trimmen
              </Button>
            )}
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend>Clips</legend>
          <p className="muted small">Clips vervangen het knippen: alleen deze stukken worden gebruikt, in deze volgorde.</p>
          <div className="checks" role="radiogroup" aria-label="Wat met de clips">
            <label>
              <input type="radio" name={`clipmode-${project.id}`} checked={(edits.clipMode ?? 'join') === 'join'} onChange={() => setEdits({ ...edits, clipMode: 'join' })} /> Samenvoegen tot één video
            </label>
            <label>
              <input type="radio" name={`clipmode-${project.id}`} checked={edits.clipMode === 'separate'} onChange={() => setEdits({ ...edits, clipMode: 'separate' })} /> Elke clip als losse video
            </label>
          </div>
          {edits.clips?.length ? (
            <ol className="clips">
              {edits.clips.map((c, i) => (
                <li key={i} className="row-between">
                  <button type="button" className="link-btn mono" onClick={() => seek(c.start)}>
                    {formatTime(c.start)} – {formatTime(c.end)} <span className="muted">({(c.end - c.start).toFixed(1)} s)</span>
                  </button>
                  <Button small variant="danger" aria-label={`Clip ${i + 1} weghalen`} onClick={() => setEdits({ ...edits, clips: edits.clips!.filter((_, j) => j !== i) })}>
                    Weghalen
                  </Button>
                </li>
              ))}
            </ol>
          ) : null}
          <div className="row">
            <TimeText label="Van" value={clipStart} onChange={setClipStart} onNow={() => setClipStart(formatTime(now))} />
            <TimeText label="Tot" value={clipEnd} onChange={setClipEnd} onNow={() => setClipEnd(formatTime(now))} />
            <Button
              small
              disabled={!(parseTime(clipStart)! >= 0 && parseTime(clipEnd)! > parseTime(clipStart)!)}
              onClick={() => {
                setEdits({ ...edits, clips: [...(edits.clips ?? []), { start: parseTime(clipStart)!, end: parseTime(clipEnd)! }] });
                setClipStart('');
                setClipEnd('');
              }}
            >
              Clip toevoegen
            </Button>
          </div>
        </fieldset>
        </Step>

        <Step title="Beeld en kader" status={edits.aspect === 'original' ? 'origineel' : edits.aspect}>
        <fieldset className="fieldset">
          <legend>Beeldformaat</legend>
          <div className="checks">
            {VIDEO_ASPECTS.map((a) => (
              <label key={a}>
                <input type="radio" name={`aspect-${project.id}`} checked={edits.aspect === a} onChange={() => setEdits({ ...edits, aspect: a })} /> {ASPECT_LABEL[a]}
              </label>
            ))}
          </div>
          {edits.aspect !== 'original' && (
            <div className="row">
              <label className="focus-range">
                <span className="small muted">Kader links ↔ rechts</span>
                <input type="range" min={0} max={100} value={Math.round((edits.focusX ?? 0.5) * 100)} onChange={(e) => setEdits({ ...edits, focusX: Number(e.target.value) / 100 })} aria-label="Kader horizontaal (0 is links, 100 is rechts)" />
              </label>
              <label className="focus-range">
                <span className="small muted">Kader boven ↕ onder</span>
                <input type="range" min={0} max={100} value={Math.round((edits.focusY ?? 0.5) * 100)} onChange={(e) => setEdits({ ...edits, focusY: Number(e.target.value) / 100 })} aria-label="Kader verticaal (0 is boven, 100 is onder)" />
              </label>
              {(edits.focusX !== undefined || edits.focusY !== undefined) && (
                <Button small onClick={() => setEdits({ ...edits, focusX: undefined, focusY: undefined })}>
                  Midden
                </Button>
              )}
            </div>
          )}
        </fieldset>
        </Step>

        <Step title="Tekst en ondertitels" status={`${parsed.cues.length} regels · ${(edits.overlays ?? []).length} tekstlagen`}>
        <fieldset className="fieldset">
          <legend>Ondertitels</legend>
          <Field label="Regels" hint='Plak een SRT-bestand, of schrijf regels als "0:01.0 --> 0:03.5 Hallo allemaal". Tijden gelden voor de originele video; bij knippen en clips worden ze omgerekend.'>
            {(id) => <textarea id={id} className="ui-textarea" value={subsText} onChange={(e) => setSubsText(e.target.value)} spellCheck />}
          </Field>
          <p className="muted small" aria-live="polite">
            {parsed.cues.length === 1 ? '1 regel gelezen' : `${parsed.cues.length} regels gelezen`}
            {parsed.problems.length > 0 && <span className="text-rose">, niet te lezen: regel {parsed.problems.join(', ')}</span>}
          </p>
          <label>
            <input type="checkbox" checked={edits.subtitles?.burnIn ?? false} onChange={(e) => setEdits({ ...edits, subtitles: { cues: parsed.cues, burnIn: e.target.checked } })} /> In het beeld branden (anders een apart ondertitelspoor plus een .srt-bestand)
          </label>
        </fieldset>

        <TextLayers overlays={edits.overlays ?? []} onChange={setOverlays} now={outputTimeAt(now, next)} />
        </Step>

        <Step title="Thumbnail" status={thumbnailAt === undefined ? 'nog niet gekozen' : `op ${formatTime(thumbnailAt)}`}>
        <fieldset className="fieldset">
          <legend>Thumbnail</legend>
          <p className="muted small">Een stilstaand beeld in het gekozen beeldformaat. Tekstlagen met "ook op de thumbnail" komen erop.</p>
          <div className="row">
            <span className="mono">{thumbnailAt === undefined ? 'Nog geen moment gekozen' : `Op ${formatTime(thumbnailAt)}`}</span>
            <Button small onClick={() => setThumbnailAt(now)}>
              Gebruik dit moment
            </Button>
            {thumbnailAt !== undefined && (
              <Button small onClick={() => seek(thumbnailAt)}>
                Bekijk
              </Button>
            )}
          </div>
        </fieldset>
        </Step>

        <Step title="Titel, hooks en beschrijving" status={description.trim() ? 'beschrijving klaar' : 'beschrijving ontbreekt'}>
        <fieldset className="fieldset">
          <legend>Titels en beschrijving</legend>
          <p className="muted small">Suggesties op basis van de titel (en je beschrijving). Die tekst gaat naar het taalmodel; de video zelf niet.</p>
          <Field label="Beschrijving" hint="Voor YouTube of een post. Schrijf hem zelf of laat een voorstel maken.">
            {(id) => <textarea id={id} className="ui-textarea" value={description} onChange={(e) => setDescription(e.target.value)} spellCheck />}
          </Field>
          <div className="row">
            <Button small disabled={suggest.busy} onClick={async () => (await suggest.run('hooks_titles')) && onChange()}>
              Hooks en titels bedenken
            </Button>
            <Button small disabled={suggest.busy} onClick={async () => (await suggest.run('description')) && onChange()}>
              Beschrijving voorstellen
            </Button>
            <Button small disabled={suggest.busy} onClick={async () => (await suggest.run('captions')) && onChange()}>
              Caption schrijven
            </Button>
          </div>
          {suggest.busy && <LoadingState label="Het taalmodel denkt na" />}
          {project.hooks && <Pre label="Hooks en titels">{project.hooks}</Pre>}
          {project.caption && <Pre label="Caption">{project.caption}</Pre>}
        </fieldset>
        </Step>
        <History project={project} />

        {error && <ErrorState error={error} />}
        <div className="row">
          <Button variant="primary" disabled={!dirty || save.busy} onClick={persist}>
            {save.busy ? 'Opslaan…' : dirty ? 'Bewerkplan opslaan' : 'Opgeslagen'}
          </Button>
          <Button disabled={dirty || !canRender || makeJob.busy} onClick={async () => (await makeJob.run('edit')) && onChange()} title={dirty ? 'Sla eerst op' : undefined}>
            {project.edits.clips?.length && project.edits.clipMode === 'separate' ? `Render klaarzetten (${project.edits.clips.length} video's)` : 'Render klaarzetten'}
          </Button>
          <Button disabled={dirty || !canRender || project.thumbnailAt === undefined || makeJob.busy} onClick={async () => (await makeJob.run('thumbnail')) && onChange()} title={dirty ? 'Sla eerst op' : undefined}>
            Thumbnail klaarzetten
          </Button>
          <Button variant="danger" onClick={async () => window.confirm('Dit videoproject verwijderen? De geüploade video blijft bewaard.') && (await remove.run(project.id), onDeleted())}>
            Project verwijderen
          </Button>
        </div>
        {preparing && <LoadingState label={preparing} />}
        {dirty && <p className="muted small">Sla het bewerkplan op om een render klaar te zetten.</p>}
        {!canRender && <p className="muted small">Klaarzetten kan zodra er een videoprovider is ingesteld.</p>}
      </div>
    </Panel>
  );
}

/** Seconds in the finished video for a moment of the source; undefined when that moment is cut out. */
function outputTimeAt(t: number, edits: VideoEditSpec): number | undefined {
  const ranges = edits.clips?.length ? edits.clips : edits.trim ? [edits.trim] : [];
  if (!ranges.length) return t;
  let offset = 0;
  for (const r of ranges) {
    if (t >= r.start && t <= r.end) return (edits.clips?.length && edits.clipMode === 'separate' ? 0 : offset) + t - r.start;
    offset += r.end - r.start;
  }
  return undefined;
}

const SIZE_CQW = { s: 4.5, m: 6.5, l: 9 } as const;

/** The player in the chosen frame (filled and cropped, like the render), with text layers and subtitles on top. */
function Preview({ asset, edits, now, children }: { asset: VideoAsset; edits: VideoEditSpec; now: number; children: React.ReactNode }) {
  const ratio = frameRatio(edits.aspect, asset);
  const out = outputTimeAt(now, edits);
  const visible = (edits.overlays ?? []).filter((o) => o.text.trim() && out !== undefined && (o.start === undefined || out >= o.start) && (o.end === undefined || out <= o.end));
  const cue = edits.subtitles?.burnIn ? edits.subtitles.cues.find((c) => now >= c.start && now <= c.end) : undefined;
  const portrait = ratio < 1;
  return (
    <div className="frame" style={{ aspectRatio: String(ratio), width: `min(100%, ${Math.round(440 * ratio)}px)` }}>
      {children}
      {visible.map((o) => (
        <span key={o.id} className={`frame__text frame__text--${o.style}`} style={{ top: `${positionY(o.position, edits.aspect, asset) * 100}%`, fontSize: `${SIZE_CQW[o.size]}cqw`, color: o.color === 'yellow' ? '#ffd60a' : '#fff' }} aria-hidden>
          {o.text}
        </span>
      ))}
      {cue && (
        <span className="frame__text frame__text--outline" style={{ top: `${subtitleY(edits.aspect, asset) * 100}%`, fontSize: `${portrait ? 5.2 : 3.6}cqw` }} aria-hidden>
          {cue.text}
        </span>
      )}
    </div>
  );
}

const POSITION_LABEL: Record<TextPosition, string> = { top: 'boven', middle: 'midden', bottom: 'onder' };

/** Text on top of the video, with its own times in the finished video. */
function TextLayers({ overlays, onChange, now }: { overlays: TextOverlay[]; onChange: (o: TextOverlay[]) => void; now: number | undefined }) {
  const update = (id: string, patch: Partial<TextOverlay>) => onChange(overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  return (
    <fieldset className="fieldset">
      <legend>Tekstlagen</legend>
      <p className="muted small">Tekst op het beeld, zoals een hook of titel. Tijden gelden voor de nieuwe video (bij losse clips: per clip); leeg = de hele video.</p>
      {overlays.map((o, i) => (
        <div key={o.id} className="text-layer" role="group" aria-label={`Tekstlaag ${i + 1}`}>
          <Field label={`Tekst ${i + 1}`}>{(id) => <input id={id} className="ui-input" value={o.text} maxLength={200} onChange={(e) => update(o.id, { text: e.target.value })} />}</Field>
          <div className="row">
            <label className="small">
              Plaats{' '}
              <select className="ui-input" value={o.position} onChange={(e) => update(o.id, { position: e.target.value as TextPosition })}>
                {TEXT_POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {POSITION_LABEL[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="small">
              Grootte{' '}
              <select className="ui-input" value={o.size} onChange={(e) => update(o.id, { size: e.target.value as TextOverlay['size'] })}>
                <option value="s">klein</option>
                <option value="m">middel</option>
                <option value="l">groot</option>
              </select>
            </label>
            <label className="small">
              Stijl{' '}
              <select className="ui-input" value={o.style} onChange={(e) => update(o.id, { style: e.target.value as TextOverlay['style'] })}>
                <option value="outline">rand</option>
                <option value="box">blok</option>
              </select>
            </label>
            <label className="small">
              Kleur{' '}
              <select className="ui-input" value={o.color} onChange={(e) => update(o.id, { color: e.target.value as TextOverlay['color'] })}>
                <option value="white">wit</option>
                <option value="yellow">geel</option>
              </select>
            </label>
          </div>
          <div className="row">
            <TimeInput label="Van" value={o.start} onChange={(v) => update(o.id, { start: v })} />
            <TimeInput label="Tot" value={o.end} onChange={(v) => update(o.id, { end: v })} />
            {now !== undefined && (
              <>
                <Button small onClick={() => update(o.id, { start: now })}>
                  Van = hier
                </Button>
                <Button small onClick={() => update(o.id, { end: now })}>
                  Tot = hier
                </Button>
              </>
            )}
            <label className="small">
              <input type="checkbox" checked={o.onThumbnail ?? false} onChange={(e) => update(o.id, { onThumbnail: e.target.checked })} /> ook op de thumbnail
            </label>
            <Button small variant="danger" aria-label={`Tekstlaag ${i + 1} weghalen`} onClick={() => onChange(overlays.filter((x) => x.id !== o.id))}>
              Weghalen
            </Button>
          </div>
        </div>
      ))}
      <Button
        small
        disabled={overlays.length >= 20}
        onClick={() => onChange([...overlays, { id: `t${Date.now().toString(36)}`, text: '', position: 'top', size: 'm', style: 'box', color: 'white' }])}
      >
        Tekstlaag toevoegen
      </Button>
    </fieldset>
  );
}

/** JSON with sorted keys and without undefined, so the server's field order does not count as a change. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b))) : v,
  );
}

function TimeInput({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState(value === undefined ? '' : formatTime(value));
  useEffect(() => setText(value === undefined ? '' : formatTime(value)), [value]);
  return (
    <label className="time-input">
      <span className="small muted">{label}</span>
      <input className="ui-input mono" value={text} inputMode="decimal" placeholder="0:00.0" onChange={(e) => setText(e.target.value)} onBlur={() => onChange(parseTime(text))} aria-label={`${label} (minuten:seconden)`} />
    </label>
  );
}

function TimeText({ label, value, onChange, onNow }: { label: string; value: string; onChange: (v: string) => void; onNow: () => void }) {
  return (
    <span className="time-input">
      <label>
        <span className="small muted">{label}</span>
        <input className="ui-input mono" value={value} inputMode="decimal" placeholder="0:00.0" onChange={(e) => onChange(e.target.value)} aria-label={`Clip ${label.toLowerCase()} (minuten:seconden)`} />
      </label>
      <button type="button" className="link-btn small" onClick={onNow}>
        hier
      </button>
    </span>
  );
}

function GeneratePanel({ onCreated }: { onCreated: () => void }) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(8);
  const make = useAction(api.createVideoJob);
  return (
    <Panel label="AI" title="Video laten genereren">
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await make.run({ kind: 'generate', prompt, durationSec: duration })) (setPrompt(''), onCreated());
        }}
      >
        <Field label="Beschrijving">{(id) => <textarea id={id} className="ui-textarea" required value={prompt} onChange={(e) => setPrompt(e.target.value)} />}</Field>
        <Field label="Lengte in seconden">{(id) => <input id={id} className="ui-input" type="number" min={1} max={120} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />}</Field>
        <p className="muted small">De beschrijving gaat naar je videoprovider. Dit kost daar mogelijk geld; er gebeurt niets voordat je goedkeurt.</p>
        {make.error && <ErrorState error={make.error} />}
        <Button type="submit" variant="primary" disabled={make.busy || !prompt.trim()}>
          Klaarzetten
        </Button>
      </form>
    </Panel>
  );
}

/** A finished file: watch it here, then download. Nothing is published. */
function OutputItem({ asset, onDownload }: { asset: VideoAsset; onDownload: () => void }) {
  const [show, setShow] = useState(false);
  const src = useMediaUrl(show ? asset.id : undefined);
  const kind = asset.role === 'thumbnail' ? 'thumbnail' : asset.role === 'subtitles' ? 'ondertitels (.srt)' : 'video';
  return (
    <div className="job__output">
      <div className="row">
        <span className="mono small">{asset.name}</span>
        {asset.role !== 'subtitles' && (
          <Button small onClick={() => setShow(!show)} aria-expanded={show}>
            {show ? 'Verbergen' : 'Bekijken'}
          </Button>
        )}
        <Button small onClick={onDownload} aria-label={`Download ${kind} ${asset.name}`}>
          Download {kind} ({formatBytes(asset.size)})
        </Button>
      </div>
      {show && src && (asset.role === 'thumbnail' ? <img className="job__thumb" src={src} alt={`Thumbnail ${asset.name}`} /> : <video className="player" src={src} controls preload="metadata" aria-label={`Resultaat ${asset.name}`} />)}
    </div>
  );
}

function JobsPanel({ jobs, error, reload, assets, navigate }: { jobs?: VideoJob[]; error?: string; reload: () => void; assets: Map<string, VideoAsset>; navigate: SectionProps['navigate'] }) {
  const request = useAction(api.requestVideoJob);
  const cancel = useAction(api.cancelVideoJob);
  const remove = useAction(api.deleteVideoJob);
  const download = useAction(api.downloadVideoAsset);
  const actionError = request.error ?? cancel.error ?? remove.error ?? download.error;
  return (
    <Panel label="renders" title="Renderjobs">
      {error && <ErrorState error={error} onRetry={reload} />}
      {actionError && <ErrorState error={actionError} />}
      {jobs?.length === 0 && <EmptyState title="Nog geen renders">Zet een render klaar vanuit een videoproject.</EmptyState>}
      <ul className="entity-list">
        {jobs?.map((j) => (
          <li key={j.id} className="job">
            <div className="row-between">
              <b>{j.title}</b>
              <Chip tone={STATUS_TONE[j.status]}>{VIDEO_JOB_STATUS_LABELS[j.status]}</Chip>
            </div>
            <div className="chips">
              {j.operations.map((op) => (
                <Chip key={op}>{VIDEO_OPERATION_LABELS[op]}</Chip>
              ))}
              <span className="mono muted small">
                {j.provider} · {formatDate(j.updatedAt)}
              </span>
              {j.demo && <OriginBadge origin="demo" />}
            </div>
            {(j.status === 'queued' || j.status === 'processing') && (
              <>
                <div className="progress" role="progressbar" aria-valuenow={j.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Voortgang ${j.title}`}>
                  <span style={{ width: `${j.progress}%` }} />
                </div>
                <p className="mono small muted" aria-live="polite">
                  {j.status === 'queued' ? 'In de wachtrij…' : `Renderen… ${j.progress}%`}
                  {j.startedAt ? ` · gestart ${formatDate(j.startedAt)}` : ''}
                </p>
              </>
            )}
            {j.status === 'failed' && j.error && (
              <div className="job__error" role="alert">
                <b>Render mislukt.</b> {j.error}
                <span className="small muted"> Er is niets opgeslagen. Pas zo nodig het bewerkplan aan en vraag de render opnieuw aan.</span>
              </div>
            )}
            {j.status === 'draft' && j.error && <p className="text-rose small">{j.error}</p>}
            {j.status === 'cancelled' && <p className="small muted">Geannuleerd{j.finishedAt ? ` op ${formatDate(j.finishedAt)}` : ''}. Er is niets opgeslagen.</p>}
            {j.status === 'completed' && !j.demo && (
              <p className="small text-mint">
                Voltooid: FFmpeg is zonder fouten gestopt en {j.outputAssetIds.length === 1 ? 'het bestand is' : `de ${j.outputAssetIds.length} bestanden zijn`} gecontroleerd{j.finishedAt ? ` (${formatDate(j.finishedAt)})` : ''}. Er is niets gepubliceerd.
              </p>
            )}
            {j.outputAssetIds.length > 0 && (
              <div className="job__outputs">
                {j.outputAssetIds.map((id) => {
                  const a = assets.get(id);
                  return a ? <OutputItem key={id} asset={a} onDownload={() => download.run(a)} /> : null;
                })}
              </div>
            )}
            {j.outputUrl && j.demo && <p className="mono muted small">{j.outputUrl} (er is geen echt bestand gemaakt)</p>}
            <div className="row">
              {(j.status === 'draft' || j.status === 'failed' || j.status === 'cancelled') && (
                <Button small variant="approve" disabled={request.busy} onClick={async () => (await request.run(j.id)) && reload()}>
                  {j.status === 'draft' ? 'Goedkeuring aanvragen' : 'Opnieuw aanvragen'}
                </Button>
              )}
              {j.status === 'awaiting_approval' && (
                <Button small onClick={() => navigate('approvals')}>
                  Naar Approval Center
                </Button>
              )}
              {(j.status === 'queued' || j.status === 'processing') && (
                <Button small variant="danger" onClick={async () => (await cancel.run(j.id)) && reload()}>
                  Annuleren
                </Button>
              )}
              {(j.status === 'draft' || j.status === 'failed' || j.status === 'completed' || j.status === 'cancelled') && (
                <Button small variant="danger" onClick={async () => window.confirm('Deze renderjob verwijderen? Gemaakte bestanden blijven bewaard.') && (await remove.run(j.id), reload())}>
                  Verwijderen
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
