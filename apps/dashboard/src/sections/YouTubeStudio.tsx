import { useState, type FormEvent } from 'react';
import { hashParts } from '../hashItem';
import { channelOf, type ContentDraft, type ContentFormat } from '@sbos/types';
import { Button, ErrorState, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import { Tabs } from '../components/Tabs';
import { BrandPanel, DraftList, GenerateForm, Loading, ScheduleView, useDrafts } from '../studio/shared';
import '../studio/studio.css';
import { CalendarPanel, TopicsPanel } from '../studio/YouTubePlanner';
import { ChannelPanel } from '../youtube/Channel';
import { FactoryPanel } from '../youtube/Factory';
import { RepurposePanel } from '../youtube/Repurpose';
import { ExperimentsPanel, FormatsPanel, FrequencyPanel } from '../youtube/Planning';
import { GrowthPanel } from '../youtube/Growth';
import { ReleasesPanel } from '../youtube/Releases';
import '../youtube/youtube.css';

const TABS = [
  { id: 'channel', label: 'Kanaal' },
  { id: 'growth', label: 'Groei' },
  { id: 'topics', label: 'Idea Engine' },
  { id: 'factory', label: 'Shorts Factory' },
  { id: 'repurpose', label: 'Repurposing' },
  { id: 'calendar', label: 'Planning' },
  { id: 'approval', label: 'Goedkeuring' },
  { id: 'video', label: 'Video' },
  { id: 'ideas', label: 'Ideeën & series' },
  { id: 'strategy', label: 'Kanaalstrategie' },
] as const;
type TabId = (typeof TABS)[number]['id'];

type DraftTab = 'ideas' | 'video' | 'repurpose' | 'calendar' | 'strategy';
const TAB_FORMATS: Record<DraftTab, readonly ContentFormat[]> = {
  ideas: ['video_ideas', 'shorts_ideas', 'series'],
  video: ['script', 'hooks', 'yt_titles', 'yt_description', 'chapters', 'thumbnail'],
  repurpose: ['short_script', 'subtitles'],
  calendar: ['upload_plan'],
  strategy: ['channel_strategy'],
};
const isDraftTab = (t: TabId): t is DraftTab => t in TAB_FORMATS;

/** The YouTube growth module. Uploads and publishing happen only after your approval. */
export function YouTubeStudio({ navigate }: SectionProps) {
  // #/youtube/<tab> opens that part directly (used by Faceless Studio)
  const [tab, setTab] = useState<TabId>(() => {
    const t = hashParts().path[1];
    return TABS.some((x) => x.id === t) ? (t as TabId) : 'channel';
  });
  const [planKey, setPlanKey] = useState(0);
  const [topicId, setTopicId] = useState<string>();
  const [releaseId, setReleaseId] = useState<string>();
  const drafts = useDrafts();
  const all = drafts.data ?? [];
  const youtube = all.filter((d) => channelOf(d.brief) === 'youtube' || d.brief.platform === 'youtube');
  const shown = isDraftTab(tab) ? youtube.filter((d) => TAB_FORMATS[tab].includes(d.brief.format)) : [];
  const toRelease = (id: string) => (setReleaseId(id), setTab('approval'));
  const replan = () => setPlanKey((k) => k + 1);

  return (
    <div className="stack">
      <SectionHeader
        title="YouTube Studio"
        intro="Groeien met je kanaal: echte cijfers, ideeën op potentieel, Shorts met een eigen invalshoek, lange video’s omzetten, plannen en evalueren. Niets gaat naar YouTube zonder jouw goedkeuring per onderdeel."
      />
      <Tabs id="youtube" label="Onderdelen" tabs={TABS} value={tab} onChange={setTab} />
      <div id="youtube-panel" role="tabpanel" aria-labelledby={`youtube-tab-${tab}`} className="stack">
        {tab === 'channel' && <ChannelPanel />}
        {tab === 'growth' && <GrowthPanel />}
        {tab === 'topics' && (
          <>
            <BrandPanel navigate={navigate} />
            <TopicsPanel navigate={navigate} onPlanned={replan} onShorts={(id) => (setTopicId(id), setTab('factory'))} />
          </>
        )}
        {tab === 'factory' && <FactoryPanel topicId={topicId} onRelease={toRelease} navigate={navigate} />}
        {tab === 'repurpose' && (
          <>
            <RepurposePanel onRelease={toRelease} navigate={navigate} />
            <FromLongVideo kind="shorts" onCreated={drafts.refresh} />
            <FromLongVideo kind="subtitles" onCreated={drafts.refresh} />
          </>
        )}
        {tab === 'calendar' && (
          <>
            <FrequencyPanel refreshKey={planKey} />
            <CalendarPanel refreshKey={planKey} navigate={navigate} />
            <FormatsPanel onFilled={replan} />
            <ExperimentsPanel refreshKey={planKey} />
            <Panel title="Uploadplanning laten voorstellen">
              <GenerateForm key="planning" formats={['upload_plan']} fixedPlatform="youtube" ideaLabel="Wat wil je de komende weken uploaden?" placeholder="bijv. Elke week een lange video en drie Shorts over sparen" onCreated={drafts.refresh} />
              <p className="muted small">Een goedgekeurd concept kun je met "Inplannen…" op een datum zetten. Dat is alleen je eigen planning: er wordt niets geüpload.</p>
            </Panel>
            <ScheduleView drafts={all.filter((d) => d.schedule?.platform === 'youtube')} navigate={navigate} />
          </>
        )}
        {tab === 'approval' && <ReleasesPanel focusId={releaseId} navigate={navigate} />}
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
        {tab === 'strategy' && (
          <Panel title="Kanaalstrategie">
            <GenerateForm key="strategy" formats={['channel_strategy']} fixedPlatform="youtube" ideaLabel="Wat is je kanaal, en waar wil je naartoe?" placeholder="bijv. Van 1.000 naar 10.000 abonnees met video’s over sparen" onCreated={drafts.refresh} />
          </Panel>
        )}
        {isDraftTab(tab) && <Loading state={drafts} />}
        {drafts.data && isDraftTab(tab) && (
          <DraftList drafts={shown} empty={tab === 'repurpose' ? 'Nog geen tekstconcepten of ondertitels' : 'Nog geen concepten hier'} navigate={navigate} onChanged={drafts.refresh} />
        )}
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
    <Panel title={kind === 'shorts' ? 'Snel: Shorts-concepten als tekst' : 'Ondertitels maken (SRT)'}>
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

export type { ContentDraft };
