import { useState, type FormEvent } from 'react';
import { PLAN_STAGES, type PlannedVideo, type PlanStage, type TopicBasis, type TopicIdea } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import '../sections/research.css';

const BASIS: Record<TopicBasis, { label: string; tone: 'mint' | 'amber' | 'violet'; hint: string }> = {
  kanaal: { label: 'kanaalcijfers', tone: 'mint', hint: 'Steunt op de cijfers van je kanaal (officiële YouTube-koppeling).' },
  research: { label: 'onderzoek', tone: 'amber', hint: 'Steunt op bronnen uit een webonderzoek.' },
  model: { label: 'alleen model', tone: 'violet', hint: 'Bedacht door het taalmodel, zonder cijfers of bronnen.' },
};

const STAGE_LABEL: Record<PlanStage, string> = { idee: 'Idee', script: 'Script', opname: 'Opname', montage: 'Montage', klaar: 'Klaar' };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Next free weekday (default Thursday) from today, as a suggestion for a new planned video. */
function nextDate(weekday = 4): string {
  const d = new Date();
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7 || 7));
  return iso(d);
}

/** Monday of the week a date falls in, used to group the calendar. */
function weekOf(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return iso(d);
}

const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });

/** Topics and trends: from your channel numbers and (approved) web research. Nothing is published. */
export function TopicsPanel({ navigate, onPlanned, onShorts }: { navigate: SectionProps['navigate']; onPlanned: () => void; onShorts?: (topicId: string) => void }) {
  const topics = useApi(() => api.ytTopics(), []);
  const reports = useApi(() => api.research(), []);
  const forYoutube = (reports.data ?? []).filter((r) => r.purpose === 'youtube_topics');
  const [theme, setTheme] = useState('');
  const [researchId, setResearchId] = useState<string>('');
  const [competitors, setCompetitors] = useState('');
  const rivals = competitors
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 5);
  const [note, setNote] = useState<string>();
  const make = useAction((body: Parameters<typeof api.ytMakeTopics>[0]) => api.ytMakeTopics(body));
  const ask = useAction((q: string) => api.askResearch({ question: q, purpose: 'youtube_topics', maxSearches: 3 }));
  const chosen = researchId || forYoutube[0]?.id || '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await make.run({ theme: theme.trim(), researchId: chosen || undefined, competitors: rivals.length ? rivals : undefined });
    if (res) {
      topics.reload();
      setNote(
        [res.basedOn.channel ? 'Kanaalcijfers gebruikt.' : `Geen kanaalcijfers: ${res.basedOn.channelDetail ?? 'niet gekoppeld.'}`, res.basedOn.research ? `Onderzoek gebruikt: "${res.basedOn.research}".` : 'Geen onderzoek gebruikt.'].join(' '),
      );
    }
  };

  return (
    <>
      <Panel title="Idea Engine">
        <form className="stack" onSubmit={(e) => void submit(e)}>
          <label className="small">
            Thema of niche
            <input className="ui-input" value={theme} maxLength={300} placeholder="bijv. sparen en beleggen voor twintigers" onChange={(e) => setTheme(e.target.value)} />
          </label>
          <label className="small">
            Concurrenten die je volgt (optioneel, komma ertussen)
            <input className="ui-input" value={competitors} maxLength={400} placeholder="bijv. Kanaal A, Kanaal B" onChange={(e) => setCompetitors(e.target.value)} />
          </label>
          <label className="small">
            Onderzoek als basis
            <select className="ui-select" value={chosen} onChange={(e) => setResearchId(e.target.value)}>
              <option value="">Geen onderzoek (alleen kanaal en model)</option>
              {forYoutube.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.question.slice(0, 80)} ({r.sources.length} bronnen)
                </option>
              ))}
            </select>
          </label>
          <div className="inline-actions">
            <Button type="submit" variant="primary" disabled={make.busy || theme.trim().length < 2}>
              {make.busy ? 'Bezig…' : 'Bedenk onderwerpen'}
            </Button>
            <Button
              disabled={ask.busy || theme.trim().length < 2}
              onClick={async () => {
                const res = await ask.run(`Wat zijn nu actuele trends, vragen en onderwerpen rond "${theme.trim()}" voor YouTube?`);
                if (res) navigate('research');
              }}
            >
              Trends zoeken…
            </Button>
            <Button
              disabled={ask.busy || theme.trim().length < 2}
              onClick={async () => {
                const res = await ask.run(`Niche-onderzoek voor YouTube over "${theme.trim()}": wie is de doelgroep, welke vragen stellen ze, welke onderwerpen zijn onderbelicht en hoe groot is de vraag?`);
                if (res) navigate('research');
              }}
            >
              Niche-onderzoek…
            </Button>
            <Button
              disabled={ask.busy || theme.trim().length < 2 || !rivals.length}
              title={rivals.length ? undefined : 'Vul eerst een of meer concurrenten in'}
              onClick={async () => {
                const res = await ask.run(`Concurrentie-onderzoek op YouTube over "${theme.trim()}": wat maken ${rivals.join(', ')}, wat werkt bij hen, en welke invalshoeken laten ze liggen?`);
                if (res) navigate('research');
              }}
            >
              Concurrentie-onderzoek…
            </Button>
          </div>
          <p className="muted small">
            De drie zoekknoppen maken elk een webonderzoek dat je op de Research-pagina goedkeurt (ongeveer €0,03 plus tekst; je ziet het bedrag vooraf). Kies dat onderzoek daarna hierboven als basis. Ideeën worden gerangschikt op potentieel; bij elk idee zie je waarom, en wat onzeker is.
          </p>
          {note && (
            <p className="small" role="status">
              {note}
            </p>
          )}
          {make.error && <ErrorState error={make.error} />}
          {ask.error && <ErrorState error={ask.error} />}
        </form>
      </Panel>
      {topics.loading && <LoadingState label="Onderwerpen laden" />}
      {topics.error && <ErrorState error={topics.error} onRetry={topics.reload} />}
      {topics.data?.length === 0 && <EmptyState title="Nog geen onderwerpen">Geef hierboven een thema op.</EmptyState>}
      {!!topics.data?.length && (
        <Panel title={`Onderwerpen (${topics.data.length})`}>
          <ul className="plain-list topic-list">
            {topics.data.map((t) => (
              <TopicRow key={t.id} topic={t} onChanged={topics.reload} onPlanned={onPlanned} onShorts={onShorts} />
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function TopicRow({ topic: t, onChanged, onPlanned, onShorts }: { topic: TopicIdea; onChanged: () => void; onPlanned: () => void; onShorts?: (topicId: string) => void }) {
  const [date, setDate] = useState(nextDate());
  const [planned, setPlanned] = useState(false);
  const plan = useAction(() => api.ytAddPlan({ title: t.title, date, format: t.format, topicId: t.id, notes: t.angle }));
  const remove = useAction(() => api.ytDeleteTopic(t.id));
  return (
    <li className="topic">
      <div className="topic__head">
        <span className="topic__title">
          {t.potential !== undefined && (
            <span className="topic__score" title="Potentieel (1–100): vraag 35%, past bij je kanaal 25%, concurrentie 20%, originaliteit 20%" aria-label={`Potentieel ${t.potential} van 100`}>
              {t.potential}
            </span>
          )}
          <strong>{t.title}</strong>
        </span>
        <span className="inline-actions">
          <Chip tone="neutral">{t.format === 'short' ? 'Short' : 'Lange video'}</Chip>
          {t.basedOn.map((b) => (
            <Chip key={b} tone={BASIS[b].tone} title={BASIS[b].hint}>
              {BASIS[b].label}
            </Chip>
          ))}
          <OriginBadge origin={t.origin} detail={t.model} />
        </span>
      </div>
      {t.angle && <p className="small">{t.angle}</p>}
      {t.why && <p className="small muted">Waarom nu: {t.why}</p>}
      {t.scores && (
        <dl className="topic__scores small">
          {(
            [
              ['Vraag', t.scores.demand],
              ['Past bij kanaal', t.scores.channelFit],
              ['Weinig concurrentie', t.scores.competition],
              ['Originaliteit', t.scores.originality],
            ] as const
          ).map(([label, v]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd aria-label={`${v} van 5`}>
                {'●'.repeat(v)}
                <span className="muted">{'●'.repeat(5 - v)}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!!t.reasons?.length && (
        <div className="small">
          <strong>Waarom kansrijk</strong>
          <ul>
            {t.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      {t.trend && <p className="small">Trend: {t.trend}</p>}
      {!!t.uncertain?.length && (
        <div className="small topic__uncertain" role="note">
          <strong>Onzeker</strong>
          <ul>
            {t.uncertain.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="inline-actions">
        {onShorts && (
          <Button small variant="primary" onClick={() => onShorts(t.id)}>
            Shorts maken
          </Button>
        )}
        <label className="small muted">
          Datum <input className="ui-input ui-input--inline" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <Button small disabled={plan.busy || planned || !date} onClick={async () => (await plan.run()) && (setPlanned(true), onPlanned())}>
          {planned ? 'In kalender gezet' : 'In contentkalender'}
        </Button>
        <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm('Dit onderwerp verwijderen?') && (await remove.run()) && onChanged()}>
          Verwijderen
        </Button>
      </div>
      {(plan.error || remove.error) && <ErrorState error={(plan.error ?? remove.error)!} />}
    </li>
  );
}

/** Your content calendar: what you plan per week and how far each video is. Planning never uploads anything. */
export function CalendarPanel({ refreshKey, navigate }: { refreshKey: number; navigate: SectionProps['navigate'] }) {
  const plan = useApi(() => api.ytPlan(), [refreshKey]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(nextDate());
  const [format, setFormat] = useState<'long' | 'short'>('long');
  const add = useAction(() => api.ytAddPlan({ title: title.trim(), date, format }));
  const weeks = new Map<string, PlannedVideo[]>();
  for (const p of plan.data ?? []) {
    const w = weekOf(p.date);
    weeks.set(w, [...(weeks.get(w) ?? []), p]);
  }
  const thisWeek = weekOf(iso(new Date()));

  return (
    <>
      <Panel title="Contentkalender">
        <form
          className="inline-actions plan-add"
          onSubmit={async (e) => {
            e.preventDefault();
            if (title.trim() && (await add.run())) {
              setTitle('');
              plan.reload();
            }
          }}
        >
          <label className="sr-only" htmlFor="plan-title">
            Titel
          </label>
          <input id="plan-title" className="ui-input" placeholder="Titel of werktitel" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          <input className="ui-input ui-input--inline" type="date" aria-label="Datum" value={date} onChange={(e) => setDate(e.target.value)} />
          <select className="ui-select" aria-label="Formaat" value={format} onChange={(e) => setFormat(e.target.value as 'long' | 'short')}>
            <option value="long">Lange video</option>
            <option value="short">Short</option>
          </select>
          <Button type="submit" variant="primary" disabled={add.busy || !title.trim() || !date}>
            Toevoegen
          </Button>
        </form>
        <p className="muted small">Je eigen planning, alleen op deze computer. Uploaden gaat alleen privé en na je goedkeuring (tab Goedkeuring); openbaar zetten doe je zelf in YouTube Studio.</p>
        {add.error && <ErrorState error={add.error} />}
      </Panel>
      {plan.loading && <LoadingState label="Kalender laden" />}
      {plan.error && <ErrorState error={plan.error} onRetry={plan.reload} />}
      {plan.data?.length === 0 && <EmptyState title="Nog niets gepland">Voeg hierboven een video toe of zet een onderwerp in de kalender.</EmptyState>}
      {[...weeks].map(([week, items]) => (
        <Panel key={week} title={`Week van ${dayLabel(week)}${week === thisWeek ? ' (deze week)' : week < thisWeek ? ' (voorbij)' : ''}`}>
          <ul className="plain-list plan-list">
            {items.map((p) => (
              <PlanRow key={p.id} item={p} onChanged={plan.reload} navigate={navigate} />
            ))}
          </ul>
        </Panel>
      ))}
    </>
  );
}

function PlanRow({ item: p, onChanged, navigate }: { item: PlannedVideo; onChanged: () => void; navigate: SectionProps['navigate'] }) {
  const update = useAction((patch: Parameters<typeof api.ytUpdatePlan>[1]) => api.ytUpdatePlan(p.id, patch));
  const thumbs = useAction(() => api.ytThumbnails(p.id));
  const remove = useAction(() => api.ytDeletePlan(p.id));
  const [show, setShow] = useState(false);
  const set = async (patch: Parameters<typeof api.ytUpdatePlan>[1]) => (await update.run(patch)) && onChanged();
  const err = update.error ?? thumbs.error ?? remove.error;
  return (
    <li className={`plan stage--${p.stage}`}>
      <div className="topic__head">
        <span>
          <span className="mono small muted">{dayLabel(p.date)}</span> <strong>{p.title}</strong> <Chip tone="neutral">{p.format === 'short' ? 'Short' : 'Lange video'}</Chip>
        </span>
        <span className="inline-actions">
          <input className="ui-input ui-input--inline" type="date" aria-label={`Datum van ${p.title}`} value={p.date} onChange={(e) => e.target.value && void set({ date: e.target.value })} />
          <select className="ui-select" aria-label={`Fase van ${p.title}`} value={p.stage} onChange={(e) => void set({ stage: e.target.value as PlanStage })}>
            {PLAN_STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </span>
      </div>
      {p.notes && <p className="small muted">{p.notes}</p>}
      {p.evaluation && (
        <p className="small yt-eval" role="note">
          <OriginBadge origin={p.evaluation.origin} detail={`geëvalueerd ${p.evaluation.at.slice(0, 10)}`} /> <strong>{p.evaluation.title}:</strong> {p.evaluation.verdict}
          {p.evaluation.notes && <span className="muted"> Notitie: {p.evaluation.notes}</span>}
        </p>
      )}
      {(p.stage === 'klaar' || p.videoId) && <Evaluate item={p} onDone={onChanged} />}
      <div className="inline-actions">
        <Button small disabled={thumbs.busy} onClick={async () => (await thumbs.run()) && (setShow(true), onChanged())}>
          {thumbs.busy ? 'Bezig…' : p.thumbnails ? 'Nieuwe thumbnailconcepten' : 'Thumbnailconcepten'}
        </Button>
        {p.thumbnails && (
          <button type="button" className="link-button small" aria-expanded={show} onClick={() => setShow(!show)}>
            {show ? 'Concepten verbergen' : `${p.thumbnails.concepts.length} concepten tonen`}
          </button>
        )}
        <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm(`"${p.title}" uit de kalender halen?`) && (await remove.run()) && onChanged()}>
          Verwijderen
        </Button>
      </div>
      {show && p.thumbnails && (
        <div className="thumbs">
          <p className="small muted">
            <OriginBadge origin={p.thumbnails.origin} detail={p.thumbnails.model} /> Een beeld uit je video exporteer je in{' '}
            <button type="button" className="link-button" onClick={() => navigate('video')}>
              Video Studio
            </button>
            ; de tekst en opmaak doe je zelf.
          </p>
          <ul className="thumb-grid">
            {p.thumbnails.concepts.map((c, i) => (
              <li key={i} className="thumb">
                <span className="thumb__text">{c.text}</span>
                <dl className="small">
                  <dt>Opbouw</dt>
                  <dd>{c.composition}</dd>
                  <dt>Kleuren</dt>
                  <dd>{c.colors}</dd>
                  <dt>Emotie</dt>
                  <dd>{c.emotion}</dd>
                  {c.frameHint && (
                    <>
                      <dt>Beeld uit video</dt>
                      <dd>{c.frameHint}</dd>
                    </>
                  )}
                </dl>
              </li>
            ))}
          </ul>
        </div>
      )}
      {err && <ErrorState error={err} />}
    </li>
  );
}

/** After publishing: compare the real video with your own other uploads. Needs a YouTube connection. */
function Evaluate({ item, onDone }: { item: PlannedVideo; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [videoId, setVideoId] = useState(item.videoId ?? '');
  const [notes, setNotes] = useState(item.evaluation?.notes ?? '');
  const run = useAction(() => api.ytEvaluate(item.id, { videoId: videoId.trim() || undefined, notes: notes.trim() || undefined }));
  if (!open)
    return (
      <button type="button" className="link-button small" onClick={() => setOpen(true)}>
        {item.evaluation ? 'Opnieuw evalueren' : 'Evalueren na publicatie'}
      </button>
    );
  return (
    <form
      className="inline-actions"
      aria-label={`Evaluatie van ${item.title}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run.run()) (setOpen(false), onDone());
      }}
    >
      <label className="small">
        Video-id of link
        <input className="ui-input" value={videoId} placeholder="uit de YouTube-link" onChange={(e) => setVideoId(e.target.value.replace(/^.*(?:v=|youtu\.be\/|shorts\/)([\w-]{6,}).*$/, '$1'))} />
      </label>
      <label className="small">
        Notitie
        <input className="ui-input" value={notes} maxLength={500} placeholder="wat viel je op?" onChange={(e) => setNotes(e.target.value)} />
      </label>
      <Button small type="submit" disabled={run.busy || (!videoId.trim() && !item.videoId)}>
        Evalueren
      </Button>
      {run.error && <ErrorState error={run.error} />}
    </form>
  );
}
