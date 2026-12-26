import { useState, type FormEvent } from 'react';
import {
  CHANNEL_LABELS,
  CONTENT_FORMAT_LABELS,
  CONTENT_STATUS_LABELS,
  PLATFORMS,
  channelOf,
  type ContentDraft,
  type ContentFormat,
  type ContentStatus,
  type Platform,
} from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from '../components/common';

export const STATUS_TONE: Record<ContentStatus, 'neutral' | 'mint' | 'amber' | 'rose' | 'violet' | 'cyan'> = {
  draft: 'neutral',
  ready_for_review: 'cyan',
  awaiting_approval: 'amber',
  approved: 'mint',
  rejected: 'rose',
  published: 'mint',
};

export const platformLabel = (p: Platform) => CHANNEL_LABELS[p];
const today = () => new Date().toISOString().slice(0, 10);
const latest = (d: ContentDraft) => d.versions.at(-1)!;
const approvedVersion = (d: ContentDraft) => d.versions.find((v) => v.id === d.approvedVersionId);

/** Which Brand files the studios use, or how to add them. */
export function BrandPanel({ navigate }: { navigate: SectionProps['navigate'] }) {
  const brand = useApi(() => api.marketingBrand(), []);
  if (brand.loading && !brand.data) return null;
  if (brand.error) return <ErrorState error={brand.error} onRetry={brand.reload} />;
  const sources = brand.data?.sources ?? [];
  return (
    <div className={`studio-brand ${sources.length ? '' : 'studio-brand--missing'}`} role="note">
      {sources.length ? (
        <>
          <span>
            <strong>Merk:</strong> doelgroep, tone of voice en huisstijl komen uit{' '}
            {sources.map((s, i) => (
              <span key={s.id}>
                {i > 0 && ', '}
                <Chip tone="blue">{s.title}</Chip>
              </span>
            ))}
          </span>
          <span className="muted small">{brand.data?.sends}</span>
        </>
      ) : (
        <>
          <span>
            <strong>Nog geen Brand-bestanden.</strong> Upload je doelgroep, tone of voice en huisstijl in de categorie Brand, dan gebruiken beide studio’s ze automatisch.
          </span>
          <button type="button" className="link-btn" onClick={() => navigate('memory')}>
            Naar Geheugen & bestanden
          </button>
        </>
      )}
    </div>
  );
}

export function PlatformPicker({ value, onChange, options = PLATFORMS, label = 'Platforms' }: { value: Platform[]; onChange: (p: Platform[]) => void; options?: readonly Platform[]; label?: string }) {
  return (
    <fieldset className="studio-platforms">
      <legend>{label}</legend>
      {options.map((p) => (
        <label key={p} className={`studio-platform ${value.includes(p) ? 'is-on' : ''}`}>
          <input type="checkbox" checked={value.includes(p)} onChange={(e) => onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))} />
          {platformLabel(p)}
        </label>
      ))}
    </fieldset>
  );
}

/** A brief: what, for which platforms. Empty audience and tone come from your Brand files. */
export function GenerateForm({
  formats,
  platforms: platformOptions = PLATFORMS,
  defaultPlatforms = [],
  ideaLabel = 'Waar gaat het over?',
  placeholder,
  withCount,
  fixedPlatform,
  onCreated,
}: {
  formats: readonly ContentFormat[];
  /** Always written for this platform; no picker. */
  fixedPlatform?: Platform;
  platforms?: readonly Platform[];
  defaultPlatforms?: Platform[];
  ideaLabel?: string;
  placeholder?: string;
  withCount?: boolean;
  onCreated: (drafts: ContentDraft[]) => void;
}) {
  const [format, setFormat] = useState<ContentFormat>(formats[0]);
  const [platforms, setPlatforms] = useState<Platform[]>(defaultPlatforms);
  const [idea, setIdea] = useState('');
  const [goal, setGoal] = useState('');
  const [audience, setAudience] = useState('');
  const [style, setStyle] = useState('');
  const [count, setCount] = useState(1);
  const generate = useAction(api.marketingGenerate);
  const [failed, setFailed] = useState<{ platform?: Platform; error: string }[]>([]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await generate.run({ format, platforms: fixedPlatform ? [fixedPlatform] : platforms, idea, goal: goal || undefined, audience: audience || undefined, style: style || undefined, count: withCount && count > 1 ? count : undefined });
    if (!res) return;
    setFailed(res.failed);
    // Keep the idea when a platform is missing, so you can try only that one again.
    if (res.failed.length) setPlatforms(res.failed.flatMap((f) => f.platform ?? []));
    else setIdea('');
    onCreated(res.drafts);
  };

  return (
    <form className="studio-form" onSubmit={submit} aria-label="Nieuw concept maken">
      {formats.length > 1 && (
        <label className="ui-field">
          <span className="ui-field__label">Soort</span>
          <select className="ui-input" value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
            {formats.map((f) => (
              <option key={f} value={f}>
                {CONTENT_FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="ui-field studio-form__wide">
        <span className="ui-field__label">{ideaLabel}</span>
        <textarea className="ui-input" rows={3} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={placeholder} required minLength={3} />
      </label>
      {!fixedPlatform && platformOptions.length > 0 && (
        <div className="studio-form__wide">
          <PlatformPicker value={platforms} onChange={setPlatforms} options={platformOptions} label="Platforms (één concept per platform)" />
        </div>
      )}
      <label className="ui-field">
        <span className="ui-field__label">Doel</span>
        <input className="ui-input" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="bijv. aanmeldingen voor de cursus" />
      </label>
      <label className="ui-field">
        <span className="ui-field__label">Doelgroep</span>
        <input className="ui-input" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="leeg = uit je Brand-bestanden" />
      </label>
      <label className="ui-field">
        <span className="ui-field__label">Toon</span>
        <input className="ui-input" value={style} onChange={(e) => setStyle(e.target.value)} placeholder="leeg = tone of voice uit Brand" />
      </label>
      {withCount && (
        <label className="ui-field">
          <span className="ui-field__label">Aantal varianten</span>
          <input className="ui-input" type="number" min={1} max={10} value={count} onChange={(e) => setCount(Number(e.target.value))} />
        </label>
      )}
      <div className="studio-form__wide studio-form__actions">
        <Button type="submit" variant="primary" disabled={idea.trim().length < 3 || generate.busy}>
          {generate.busy ? 'Schrijven…' : !fixedPlatform && platforms.length > 1 ? `Maak ${platforms.length} concepten` : 'Maak concept'}
        </Button>
        <span className="muted small">Je krijgt een concept met preview. Er wordt niets gepubliceerd.</span>
      </div>
      {generate.error && <ErrorState error={generate.error} />}
      {failed.length > 0 && !generate.busy && !generate.error && (
        <p className="studio-form__wide small" role="alert">
          De andere concepten zijn bewaard. Niet gelukt: {failed.map((f) => `${f.platform ? platformLabel(f.platform) : 'concept'} (${f.error})`).join('; ')}. Alleen deze staan nog aangevinkt, zodat je het opnieuw kunt proberen.
        </p>
      )}
    </form>
  );
}

/** Roughly how it looks on the platform. Nothing has been posted. */
export function PostPreview({ draft, text }: { draft: ContentDraft; text: string }) {
  const channel = channelOf(draft.brief);
  return (
    <figure className={`studio-preview studio-preview--${channel}`}>
      <figcaption>
        <span className="studio-preview__account">
          <span className="studio-preview__avatar" aria-hidden="true" />
          jouw account · {CHANNEL_LABELS[channel]}
        </span>
        <span className="muted small">preview, niet geplaatst</span>
      </figcaption>
      <div className="studio-preview__body">{text}</div>
    </figure>
  );
}

type Open = 'none' | 'export' | 'schedule' | 'variations' | 'published';

/** A draft with its preview and the steps it may take: approval first, then export or your own calendar. */
export function DraftCard({ draft, navigate, onChanged }: { draft: ContentDraft; navigate: SectionProps['navigate']; onChanged: () => void }) {
  const [open, setOpen] = useState<Open>('none');
  const [date, setDate] = useState(today());
  const [platform, setPlatform] = useState<Platform>(draft.brief.platform ?? (channelOf(draft.brief) === 'youtube' ? 'youtube' : 'instagram'));
  const [targets, setTargets] = useState<Platform[]>([]);
  const submit = useAction(api.submitDraft);
  const exporter = useAction(api.exportDraft);
  const schedule = useAction(api.scheduleDraft);
  const unschedule = useAction(api.unscheduleDraft);
  const status = useAction(api.setDraftStatus);
  const repurpose = useAction(api.marketingRepurpose);
  const v = latest(draft);
  const approved = approvedVersion(draft);
  const shown = draft.status === 'approved' || draft.status === 'published' ? (approved ?? v) : v;
  const error = submit.error ?? exporter.error ?? schedule.error ?? unschedule.error ?? status.error ?? repurpose.error;
  const done = (ok: unknown) => {
    if (ok) {
      setOpen('none');
      onChanged();
    }
  };
  const toggle = (p: Open) => setOpen(open === p ? 'none' : p);
  const title = draft.brief.idea.split('\n')[0].slice(0, 90);

  return (
    <article className="studio-card" aria-label={`${CONTENT_FORMAT_LABELS[draft.brief.format]}: ${title}`}>
      <header className="studio-card__head">
        <div>
          <h4>{title}</h4>
          <div className="chips">
            <Chip tone="blue">{CHANNEL_LABELS[channelOf(draft.brief)]}</Chip>
            <Chip>{CONTENT_FORMAT_LABELS[draft.brief.format]}</Chip>
            <Chip tone={STATUS_TONE[draft.status]}>{CONTENT_STATUS_LABELS[draft.status]}</Chip>
            <OriginBadge origin={shown.source.origin} detail={shown.source.detail} />
            {draft.versions.length > 1 && <span className="muted small">versie {draft.versions.indexOf(shown) + 1} van {draft.versions.length}</span>}
          </div>
        </div>
        <span className="muted small mono">{formatDate(draft.updatedAt)}</span>
      </header>

      <PostPreview draft={draft} text={shown.text} />
      <p className="muted small">
        {draft.brand?.length ? `Merk volgens: ${draft.brand.map((b) => b.title).join(', ')}.` : 'Geschreven zonder Brand-bestanden.'}
        {draft.sources?.length ? ` Gebaseerd op: ${draft.sources.map((s) => s.title).join(', ')}.` : ''}
      </p>

      {draft.schedule && (
        <p className={`studio-slot studio-slot--${draft.schedule.status}`} role="status">
          {draft.schedule.status === 'scheduled' && `In je kalender op ${draft.schedule.date} voor ${platformLabel(draft.schedule.platform)}. Publiceer het die dag zelf; deze app plaatst niets.`}
          {draft.schedule.status === 'awaiting_approval' && `Inplannen op ${draft.schedule.date} wacht op goedkeuring in het Approval Center.`}
          {draft.schedule.status === 'rejected' && `Inplannen op ${draft.schedule.date} is afgewezen${draft.schedule.note ? `: ${draft.schedule.note}` : ''}.`}
        </p>
      )}
      {draft.status === 'rejected' && draft.decisionNote && <p className="small">Afgewezen: {draft.decisionNote}</p>}

      <div className="studio-card__actions">
        {(draft.status === 'draft' || draft.status === 'ready_for_review' || draft.status === 'rejected') && (
          <Button small variant="primary" disabled={submit.busy} onClick={async () => done(await submit.run(draft.id, v.id))}>
            Ter goedkeuring aanbieden
          </Button>
        )}
        {draft.status === 'awaiting_approval' && (
          <Button small onClick={() => navigate('approvals')}>
            Naar Approval Center
          </Button>
        )}
        {(draft.status === 'approved' || draft.status === 'published') && (
          <>
            <Button small aria-expanded={open === 'export'} onClick={() => toggle('export')}>
              Exporteren…
            </Button>
            {draft.status === 'approved' && draft.schedule?.status !== 'awaiting_approval' && (
              <Button small aria-expanded={open === 'schedule'} onClick={() => toggle('schedule')}>
                {draft.schedule?.status === 'scheduled' ? 'Andere datum…' : 'Inplannen…'}
              </Button>
            )}
            {draft.status === 'approved' && (
              <Button small aria-expanded={open === 'published'} onClick={() => toggle('published')}>
                Ik heb het gepubliceerd…
              </Button>
            )}
          </>
        )}
        <Button small aria-expanded={open === 'variations'} onClick={() => toggle('variations')}>
          Variaties per platform…
        </Button>
        <Button small onClick={() => navigate('content', draft.id)}>
          Bewerken in Content Studio
        </Button>
      </div>

      {open === 'export' && approved && (
        <div className="studio-confirm" role="group" aria-label="Exporteren bevestigen">
          <p>
            Je exporteert de <strong>goedgekeurde versie</strong> (preview hierboven) als bestand op deze computer. Er wordt niets verstuurd of gepubliceerd.
          </p>
          <div className="studio-card__actions">
            {draft.brief.format === 'subtitles' ? (
              <Button small variant="approve" disabled={exporter.busy} onClick={async () => done(await exporter.run(draft, 'md'))}>
                Exporteer als SRT
              </Button>
            ) : (
              <>
                <Button small variant="approve" disabled={exporter.busy} onClick={async () => done(await exporter.run(draft, 'md'))}>
                  Exporteer als Markdown
                </Button>
                <Button small disabled={exporter.busy} onClick={async () => done(await exporter.run(draft, 'txt'))}>
                  Exporteer als tekst
                </Button>
              </>
            )}
            <Button small onClick={() => setOpen('none')}>
              Annuleren
            </Button>
          </div>
          {draft.exports?.length ? <p className="muted small">Eerder geëxporteerd: {draft.exports.length}×, laatst {formatDate(draft.exports.at(-1)!.at)}.</p> : null}
        </div>
      )}

      {open === 'schedule' && (
        <form
          className="studio-confirm"
          aria-label="Inplannen aanvragen"
          onSubmit={async (e) => {
            e.preventDefault();
            done(await schedule.run(draft.id, date, platform));
          }}
        >
          <p>Inplannen zet de goedgekeurde versie in je eigen contentkalender, na goedkeuring in het Approval Center. Er wordt niets geplaatst: op die dag publiceer je het zelf.</p>
          <div className="studio-card__actions">
            <label className="ui-field">
              <span className="ui-field__label">Datum</span>
              <input className="ui-input" type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label className="ui-field">
              <span className="ui-field__label">Platform</span>
              <select className="ui-input" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {platformLabel(p)}
                  </option>
                ))}
              </select>
            </label>
            <Button small type="submit" variant="primary" disabled={schedule.busy}>
              Goedkeuring vragen
            </Button>
            {draft.schedule?.status === 'scheduled' && (
              <Button small type="button" onClick={async () => done(await unschedule.run(draft.id))}>
                Uit kalender halen
              </Button>
            )}
            <Button small type="button" onClick={() => setOpen('none')}>
              Annuleren
            </Button>
          </div>
        </form>
      )}

      {open === 'published' && (
        <div className="studio-confirm" role="group" aria-label="Publicatie vastleggen">
          <p>Heb je deze versie zelf op het platform geplaatst? Dan leggen we vast dat hij gepubliceerd is. Deze app publiceert zelf nooit.</p>
          <div className="studio-card__actions">
            <Button small variant="approve" disabled={status.busy} onClick={async () => done(await status.run(draft.id, 'published'))}>
              Ja, ik heb het gepubliceerd
            </Button>
            <Button small onClick={() => setOpen('none')}>
              Annuleren
            </Button>
          </div>
        </div>
      )}

      {open === 'variations' && (
        <form
          className="studio-confirm"
          aria-label="Variaties per platform maken"
          onSubmit={async (e) => {
            e.preventDefault();
            done(await repurpose.run({ draftId: draft.id, targets: targets.map((p) => ({ format: draft.brief.format, platform: p })) }));
            setTargets([]);
          }}
        >
          <PlatformPicker value={targets} onChange={setTargets} options={PLATFORMS.filter((p) => p !== draft.brief.platform)} label="Maak een variatie voor" />
          <div className="studio-card__actions">
            <Button small type="submit" variant="primary" disabled={!targets.length || repurpose.busy}>
              {repurpose.busy ? 'Schrijven…' : `Maak ${targets.length || ''} variatie${targets.length === 1 ? '' : 's'}`}
            </Button>
            <span className="muted small">Elke variatie is een nieuw concept dat zelf weer goedkeuring nodig heeft.</span>
          </div>
        </form>
      )}
      {error && <ErrorState error={error} />}
    </article>
  );
}

export function DraftList({ drafts, empty, navigate, onChanged }: { drafts: ContentDraft[]; empty: string; navigate: SectionProps['navigate']; onChanged: () => void }) {
  if (!drafts.length) return <EmptyState title={empty}>Maak hierboven een concept. Je ziet eerst een preview; publiceren doe je altijd zelf.</EmptyState>;
  return (
    <div className="studio-cards">
      {drafts.map((d) => (
        <DraftCard key={d.id} draft={d} navigate={navigate} onChanged={onChanged} />
      ))}
    </div>
  );
}

/** Your own content calendar: approved items on their day, and what still waits on approval. */
export function ScheduleView({ drafts, navigate }: { drafts: ContentDraft[]; navigate: SectionProps['navigate'] }) {
  const slots = drafts.filter((d) => d.schedule && d.schedule.status !== 'rejected').sort((a, b) => a.schedule!.date.localeCompare(b.schedule!.date));
  const days = [...new Set(slots.map((d) => d.schedule!.date))];
  return (
    <Panel title="Contentkalender" actions={<Chip>alleen jouw planning, niets wordt automatisch geplaatst</Chip>}>
      {!slots.length && <EmptyState title="Nog niets ingepland">Keur een concept goed en kies daarna "Inplannen…".</EmptyState>}
      <ol className="studio-days">
        {days.map((day) => (
          <li key={day}>
            <h4>{new Date(`${day}T12:00:00`).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })}</h4>
            <ul className="mini-list">
              {slots
                .filter((d) => d.schedule!.date === day)
                .map((d) => (
                  <li key={d.id}>
                    <button type="button" className="link-btn" onClick={() => navigate('content', d.id)}>
                      {CONTENT_FORMAT_LABELS[d.brief.format]}: {d.brief.idea.split('\n')[0].slice(0, 70)}
                    </button>
                    <span className="chips">
                      <Chip tone="blue">{platformLabel(d.schedule!.platform)}</Chip>
                      {d.schedule!.status === 'awaiting_approval' ? <Chip tone="amber">wacht op goedkeuring</Chip> : d.status === 'published' ? <Chip tone="mint">gepubliceerd</Chip> : <Chip tone="mint">zelf publiceren</Chip>}
                    </span>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** Loads all drafts once for a studio. */
export function useDrafts() {
  const [version, setVersion] = useState(0);
  const drafts = useApi(() => api.drafts(), [version]);
  return { ...drafts, refresh: () => setVersion((v) => v + 1) };
}

export function Loading({ state }: { state: { loading: boolean; error?: string; data?: unknown; reload: () => void } }) {
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (state.loading && !state.data) return <LoadingState />;
  return null;
}
