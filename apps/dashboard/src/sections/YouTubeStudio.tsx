import { useState, type FormEvent } from 'react';
import { channelOf, type ContentDraft, type ContentFormat } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader, formatDate } from '../components/common';
import { Tabs } from '../components/Tabs';
import { BrandPanel, DraftList, GenerateForm, Loading, ScheduleView, useDrafts } from '../studio/shared';
import '../studio/studio.css';
import { CalendarPanel, TopicsPanel } from '../studio/YouTubePlanner';

const TABS = [
  { id: 'topics', label: 'Onderwerpen & trends' },
  { id: 'calendar', label: 'Contentkalender' },
  { id: 'ideas', label: 'Ideeën & series' },
  { id: 'video', label: 'Video' },
  { id: 'shorts', label: 'Shorts uit lange video' },
  { id: 'subtitles', label: 'Ondertitels' },
  { id: 'planning', label: 'Uploadplanning' },
  { id: 'strategy', label: 'Kanaalstrategie' },
  { id: 'stats', label: 'Statistieken' },
] as const;
type TabId = (typeof TABS)[number]['id'];

type DraftTab = Exclude<TabId, 'stats' | 'topics' | 'calendar'>;
const TAB_FORMATS: Record<DraftTab, readonly ContentFormat[]> = {
  ideas: ['video_ideas', 'shorts_ideas', 'series'],
  video: ['script', 'hooks', 'yt_titles', 'yt_description', 'chapters', 'thumbnail'],
  shorts: ['short_script'],
  subtitles: ['subtitles'],
  planning: ['upload_plan'],
  strategy: ['channel_strategy'],
};

/** Everything around a YouTube channel. The app never uploads or publishes: you do that yourself, after approval here. */
export function YouTubeStudio({ navigate }: SectionProps) {
  const [tab, setTab] = useState<TabId>('topics');
  const [planKey, setPlanKey] = useState(0);
  const draftTab = tab !== 'stats' && tab !== 'topics' && tab !== 'calendar';
  const drafts = useDrafts();
  const all = drafts.data ?? [];
  const youtube = all.filter((d) => channelOf(d.brief) === 'youtube' || d.brief.platform === 'youtube');
  const shown = draftTab ? youtube.filter((d) => TAB_FORMATS[tab as DraftTab].includes(d.brief.format)) : [];

  return (
    <div className="stack">
      <SectionHeader
        title="YouTube Studio"
        intro="Video- en Shorts-ideeën, scripts, hooks, titels, beschrijvingen, thumbnails, ondertitels, hoofdstukken, series, uploadplanning en kanaalstrategie. Alles wordt een concept met preview. Deze app uploadt en publiceert nooit: dat doe je zelf in YouTube, na goedkeuring hier."
      />
      <BrandPanel navigate={navigate} />
      <Tabs id="youtube" label="Onderdelen" tabs={TABS} value={tab} onChange={setTab} />
      <div id="youtube-panel" role="tabpanel" aria-labelledby={`youtube-tab-${tab}`} className="stack">
        {tab === 'topics' && <TopicsPanel navigate={navigate} onPlanned={() => setPlanKey((k) => k + 1)} />}
        {tab === 'calendar' && <CalendarPanel refreshKey={planKey} navigate={navigate} />}
        {tab === 'ideas' && (
          <Panel title="Ideeën en contentseries">
            <GenerateForm key="ideas" formats={TAB_FORMATS.ideas} fixedPlatform="youtube" ideaLabel="Waar gaat je kanaal of deze serie over?" placeholder="bijv. Persoonlijke financiën voor starters" onCreated={drafts.refresh} />
          </Panel>
        )}
        {tab === 'video' && (
          <Panel title="Voor één video">
            <GenerateForm
              key="video"
              formats={TAB_FORMATS.video}
              fixedPlatform="youtube"
              ideaLabel="Waar gaat de video over? Plak voor hoofdstukken het transcript met tijdcodes."
              placeholder="bijv. Zo bouw je in een jaar een buffer van drie maanden op"
              onCreated={drafts.refresh}
            />
            <p className="muted small">Hoofdstukken gebruiken alleen tijdcodes die in je tekst staan. Ontbreken ze, dan staat er [CHECK: tijd] in plaats van een verzonnen tijd.</p>
          </Panel>
        )}
        {tab === 'shorts' && <FromLongVideo kind="shorts" onCreated={drafts.refresh} />}
        {tab === 'subtitles' && <FromLongVideo kind="subtitles" onCreated={drafts.refresh} />}
        {tab === 'planning' && (
          <>
            <Panel title="Uploadplanning laten maken">
              <GenerateForm key="planning" formats={['upload_plan']} fixedPlatform="youtube" ideaLabel="Wat wil je de komende weken uploaden?" placeholder="bijv. Elke week een lange video en drie Shorts over sparen" onCreated={drafts.refresh} />
              <p className="muted small">Een goedgekeurd concept kun je met "Inplannen…" op een datum zetten. Uploaden doe je zelf in YouTube Studio; deze app uploadt niets.</p>
            </Panel>
            <ScheduleView drafts={all.filter((d) => d.schedule?.platform === 'youtube')} navigate={navigate} />
          </>
        )}
        {tab === 'strategy' && (
          <Panel title="Kanaalstrategie">
            <GenerateForm key="strategy" formats={['channel_strategy']} fixedPlatform="youtube" ideaLabel="Wat is je kanaal, en waar wil je naartoe?" placeholder="bijv. Van 1.000 naar 10.000 abonnees met video’s over sparen" onCreated={drafts.refresh} />
          </Panel>
        )}
        {tab === 'stats' && <Stats />}
        {draftTab && <Loading state={drafts} />}
        {drafts.data && draftTab && <DraftList drafts={shown} empty="Nog geen concepten hier" navigate={navigate} onChanged={drafts.refresh} />}
      </div>
    </div>
  );
}

type Source = 'text' | 'file' | 'project';

/** Shorts or subtitles from a long video: pasted text, a transcript file, or a video project with subtitles. */
function FromLongVideo({ kind, onCreated }: { kind: 'shorts' | 'subtitles'; onCreated: () => void }) {
  const [source, setSource] = useState<Source>('text');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [fileId, setFileId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [count, setCount] = useState(4);
  const files = useApi(() => api.library(), []);
  const projects = useApi(() => api.videoProjects(), []);
  const shorts = useAction(api.youtubeShorts);
  const subtitles = useAction(api.youtubeSubtitles);
  const [result, setResult] = useState<string>();
  const busy = shorts.busy || subtitles.busy;
  const readable = (files.data ?? []).filter((f) => f.text.readable);
  const withCues = (projects.data ?? []).filter((p) => p.edits.subtitles?.cues.length);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setResult(undefined);
    const input = source === 'text' ? { text, title: title || undefined } : source === 'file' ? { fileId, title: title || undefined } : { projectId };
    if (kind === 'shorts') {
      const res = await shorts.run({ ...input, count });
      if (!res) return;
      const notes = [
        `${res.drafts.length} Shorts-concepten uit "${res.source}" staan hieronder.`,
        !res.timestamps && 'Er stonden geen tijdcodes in de tekst, dus kies je het fragment zelf (gemarkeerd met [CHECK]).',
        res.fixedTimes > 0 && `${res.fixedTimes}× gaf het model een tijdcode die niet in de tekst stond of te lang was; die is weggehaald.`,
        res.dropped > 0 && `${res.dropped} onbruikbaar voorstel weggelaten.`,
      ];
      setResult(notes.filter(Boolean).join(' '));
    } else {
      const res = await subtitles.run(input);
      if (!res) return;
      setResult(
        `${res.cues} ondertitelregels gemaakt op deze computer, zonder taalmodel. ${res.estimated ? 'Er stonden geen tijdcodes in de tekst: de tijden zijn geschat. Leg ze naast de video voordat je ze gebruikt.' : res.how === 'project' ? 'Tijden uit het videoproject.' : 'Tijden uit de tijdcodes van het transcript.'}`,
      );
    }
    onCreated();
  };

  const ready = source === 'text' ? text.trim().length >= 40 : source === 'file' ? !!fileId : !!projectId;

  return (
    <Panel title={kind === 'shorts' ? 'Lange video omzetten naar Shorts' : 'Ondertitels maken (SRT)'}>
      <form className="studio-form" onSubmit={submit} aria-label={kind === 'shorts' ? 'Shorts maken uit een lange video' : 'Ondertitels maken'}>
        <fieldset className="studio-platforms studio-form__wide">
          <legend>Bron</legend>
          {(
            [
              ['text', 'Tekst of transcript plakken'],
              ['file', 'Bestand uit je bibliotheek'],
              ['project', 'Videoproject met ondertitels'],
            ] as const
          ).map(([id, label]) => (
            <label key={id} className={`studio-platform ${source === id ? 'is-on' : ''}`}>
              <input type="radio" name={`${kind}-source`} checked={source === id} onChange={() => setSource(id)} />
              {label}
            </label>
          ))}
        </fieldset>
        {source === 'text' && (
          <label className="ui-field studio-form__wide">
            <span className="ui-field__label">Transcript of script</span>
            <textarea className="ui-input" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'[00:00] Welkom bij deze video…\n[00:12] Eerste tip: …'} />
          </label>
        )}
        {source === 'file' && (
          <label className="ui-field studio-form__wide">
            <span className="ui-field__label">Bestand</span>
            <select className="ui-input" value={fileId} onChange={(e) => setFileId(e.target.value)}>
              <option value="">{readable.length ? 'Kies een bestand…' : 'Geen bestanden met leesbare tekst (upload in Geheugen & bestanden)'}</option>
              {readable.map((f) => (
                <option key={f.entity.id} value={f.entity.id}>
                  {f.entity.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {source === 'project' && (
          <label className="ui-field studio-form__wide">
            <span className="ui-field__label">Videoproject</span>
            <select className="ui-input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">{withCues.length ? 'Kies een videoproject…' : 'Geen videoprojecten met ondertitels (zie Video Studio)'}</option>
              {withCues.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {source !== 'project' && (
          <label className="ui-field">
            <span className="ui-field__label">Titel van de video</span>
            <input className="ui-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="optioneel" />
          </label>
        )}
        {kind === 'shorts' && (
          <label className="ui-field">
            <span className="ui-field__label">Aantal Shorts</span>
            <input className="ui-input" type="number" min={2} max={8} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </label>
        )}
        <div className="studio-form__wide studio-form__actions">
          <Button type="submit" variant="primary" disabled={!ready || busy}>
            {busy ? 'Bezig…' : kind === 'shorts' ? `Maak ${count} Shorts-concepten` : 'Maak ondertitels'}
          </Button>
          <span className="muted small">
            {kind === 'shorts'
              ? 'De tekst van de video gaat naar het taalmodel. Het mag alleen fragmenten uit de video gebruiken en geen tijdcodes verzinnen.'
              : 'Wordt op deze computer gemaakt; er gaat niets naar een taalmodel.'}
          </span>
        </div>
        {result && (
          <p className="studio-form__wide small" role="status">
            {result}
          </p>
        )}
        {(shorts.error || subtitles.error) && <ErrorState error={(shorts.error ?? subtitles.error)!} />}
      </form>
    </Panel>
  );
}

const nl = (n: number) => n.toLocaleString('nl-NL');

/** Channel numbers only through the official connection. Without it: an explanation, no numbers. */
function Stats() {
  const stats = useApi(() => api.youtubeStats(), []);
  const analyze = useAction(api.youtubeAnalyze);
  const [analysis, setAnalysis] = useState<Awaited<ReturnType<typeof api.youtubeAnalyze>>>();

  if (stats.loading && !stats.data) return <LoadingState />;
  if (stats.error) return <ErrorState error={stats.error} onRetry={stats.reload} />;
  if (!stats.data) return null;
  if (!stats.data.connected)
    return (
      <Panel title="Kanaalstatistieken">
        <EmptyState title="Geen officiële YouTube-koppeling">
          <span>{stats.data.detail}</span>
          <span>
            Zet in <code>.env</code> een API-sleutel van de officiële YouTube Data API (<code>YOUTUBE_API_KEY</code>) en je kanaal-id (<code>YOUTUBE_CHANNEL_ID</code>). De koppeling leest alleen openbare cijfers en kan niets uploaden. Tot dan worden er geen cijfers getoond of verzonnen.
          </span>
        </EmptyState>
      </Panel>
    );

  const s = stats.data.stats;
  const longs = s.videos.filter((v) => !v.isShort);
  const shorts = s.videos.filter((v) => v.isShort);
  const avg = (list: typeof s.videos) => (list.length ? Math.round(list.reduce((a, v) => a + v.views, 0) / list.length) : 0);

  return (
    <div className="stack">
      <Panel title={s.title} actions={<OriginBadge origin={s.origin} detail={`opgehaald ${formatDate(s.fetchedAt)}`} />}>
        <dl className="yt-stats">
          <div>
            <dt>Abonnees</dt>
            <dd>{s.subscribers !== undefined ? nl(s.subscribers) : 'verborgen'}</dd>
          </div>
          <div>
            <dt>Weergaven totaal</dt>
            <dd>{nl(s.views)}</dd>
          </div>
          <div>
            <dt>Video’s</dt>
            <dd>{nl(s.videoCount)}</dd>
          </div>
          <div>
            <dt>Gem. weergaven lange video</dt>
            <dd>{nl(avg(longs))}</dd>
          </div>
          <div>
            <dt>Gem. weergaven Short</dt>
            <dd>{nl(avg(shorts))}</dd>
          </div>
        </dl>
        <p className="muted small">Openbare cijfers van de laatste {s.videos.length} uploads. Kijkduur en doorklikratio zitten niet in deze koppeling.</p>
        <table className="yt-table">
          <thead>
            <tr>
              <th scope="col">Video</th>
              <th scope="col">Soort</th>
              <th scope="col">Datum</th>
              <th scope="col">Weergaven</th>
              <th scope="col">Likes</th>
            </tr>
          </thead>
          <tbody>
            {s.videos.map((v) => (
              <tr key={v.id}>
                <td>{v.title}</td>
                <td>{v.isShort ? <Chip tone="violet">Short</Chip> : <Chip>lang</Chip>}</td>
                <td className="mono">{v.publishedAt.slice(0, 10)}</td>
                <td className="mono">{nl(v.views)}</td>
                <td className="mono">{v.likes !== undefined ? nl(v.likes) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Panel title="Analyse" actions={analysis && <OriginBadge origin={analysis.origin} detail={analysis.model} />}>
        <p className="muted small">De analyse stuurt alleen deze titels, datums en aantallen naar het taalmodel.</p>
        <Button
          variant="primary"
          disabled={analyze.busy}
          onClick={async () => {
            const a = await analyze.run();
            if (a) setAnalysis(a);
          }}
        >
          {analyze.busy ? 'Analyseren…' : analysis ? 'Opnieuw analyseren' : 'Analyseer deze cijfers'}
        </Button>
        {analyze.error && <ErrorState error={analyze.error} />}
        {analysis && (
          <>
            <p className="yt-analysis">{analysis.text}</p>
            <p className="muted small">
              Gebaseerd op {analysis.basedOn.videos} video’s, cijfers {analysis.basedOn.statsOrigin === 'demo' ? 'uit Demo Mode' : 'van de YouTube Data API'}, opgehaald {formatDate(analysis.basedOn.fetchedAt)}.
            </p>
          </>
        )}
      </Panel>
    </div>
  );
}

export type { ContentDraft };
