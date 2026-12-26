import { useEffect, useState, type FormEvent } from 'react';
import {
  CHANNEL_LABELS,
  channelOf,
  CONTENT_CHANNELS,
  CONTENT_FORMATS,
  CONTENT_FORMAT_LABELS,
  CONTENT_STATUS_LABELS,
  ENTITY_LABELS,
  FORMAT_CHANNEL,
  type BrainEntity,
  type CalendarItem,
  type ContentChannel,
  type ContentDraft,
  type ContentFormat,
  type ContentStatus,
  type ContentStructure,
  type ContentVersion,
} from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { useHashItem } from '../hashItem';
import { Diff, SectionHeader, formatDate } from '../components/common';
import { textDiff } from '../textDiff';

const STATUS_TONE: Record<ContentStatus, 'neutral' | 'mint' | 'amber' | 'rose' | 'violet' | 'cyan'> = {
  draft: 'neutral',
  ready_for_review: 'cyan',
  awaiting_approval: 'amber',
  approved: 'mint',
  rejected: 'rose',
  published: 'violet',
};

const VERSION_KIND: Record<NonNullable<ContentVersion['kind']>, string> = {
  generated: 'eerste versie',
  revision: 'op feedback',
  brief_change: 'nieuwe brief',
  manual: 'zelf bewerkt',
};

const SOURCE_KINDS = ['idea', 'project', 'note', 'goal', 'content_concept', 'research', 'decision'] as const;

export function ContentStudio({ navigate }: SectionProps) {
  const drafts = useApi(() => api.drafts(), []);
  const linked = useHashItem();
  const [openId, setOpenId] = useState<string | undefined>(linked);
  const [channel, setChannel] = useState<ContentChannel | ''>('');
  useEffect(() => {
    if (linked) setOpenId(linked);
  }, [linked]);
  const shown = (drafts.data ?? []).filter((d) => !channel || channelOf(d.brief) === channel);
  const open = drafts.data?.find((d) => d.id === openId) ?? shown[0];
  const select = (id: string) => {
    setOpenId(id);
    navigate('content', id);
  };

  return (
    <div className="stack">
      <SectionHeader
        title="Content Studio"
        intro="Kies doel, doelgroep, toon en kanaal. Elke versie wordt bewaard met de reden achter de keuzes. Goedkeuren gaat via het Approval Center; publiceren doe je zelf, buiten deze app."
      />
      <div className="two-col">
        <div className="stack">
          <BriefForm onCreated={(d) => (drafts.reload(), select(d.id))} />
          <Panel title={`Concepten${drafts.data ? ` (${shown.length})` : ''}`}>
            <div className="tabs" role="group" aria-label="Filter op kanaal">
              <button type="button" className="tab" aria-pressed={channel === ''} onClick={() => setChannel('')}>
                Alle
              </button>
              {CONTENT_CHANNELS.map((c) => (
                <button key={c} type="button" className="tab" aria-pressed={channel === c} onClick={() => setChannel(c)}>
                  {CHANNEL_LABELS[c]}
                </button>
              ))}
            </div>
            {drafts.loading && <LoadingState />}
            {drafts.error && <ErrorState error={drafts.error} onRetry={drafts.reload} />}
            {drafts.data?.length === 0 && <EmptyState title="Nog geen concepten">Vul hierboven een brief in, of typ in het Command Center bijvoorbeeld "Maak een LinkedIn-post over mijn nieuwe project".</EmptyState>}
            {drafts.data && drafts.data.length > 0 && shown.length === 0 && <p className="muted small">Geen concepten voor dit kanaal.</p>}
            <ul className="entity-list">
              {shown.map((d) => (
                <li key={d.id} className="entity-row">
                  <button type="button" className="entity-row__btn" aria-current={open?.id === d.id} onClick={() => select(d.id)}>
                    <span className="entity-row__kind mono">{CONTENT_FORMAT_LABELS[d.brief.format]}</span>
                    <span className="entity-row__title">{d.brief.idea.split('\n')[0].slice(0, 90)}</span>
                    <span className="entity-row__meta">
                      <Chip>{d.versions.length === 1 ? '1 versie' : `${d.versions.length} versies`}</Chip>
                      {d.derivedFrom && <Chip tone="violet">afgeleid</Chip>}
                      <Chip tone={STATUS_TONE[d.status]}>{CONTENT_STATUS_LABELS[d.status]}</Chip>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        {open && <DraftDetail key={open.id} draft={open} all={drafts.data ?? []} onChange={drafts.reload} onOpen={select} navigate={navigate} />}
      </div>
    </div>
  );
}

function BriefForm({ onCreated }: { onCreated: (d: ContentDraft) => void }) {
  const [idea, setIdea] = useState('');
  const [goal, setGoal] = useState('');
  const [audience, setAudience] = useState('');
  const [style, setStyle] = useState('Persoonlijk, direct, geen jargon');
  const [format, setFormat] = useState<ContentFormat>('linkedin_post');
  const [sourceIds, setSourceIds] = useState<string[]>([]);
  const candidates = useApi(() => api.entities({ limit: 200 } as never), []);
  const options = (candidates.data ?? []).filter((e) => (SOURCE_KINDS as readonly string[]).includes(e.kind) && e.status !== 'archived');
  const draft = useAction((input: unknown) => api.runTool<ContentDraft>('content.draft', input, 'Concept via Content Studio'));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await draft.run({ idea, goal, audience, style, format, sourceIds: sourceIds.length ? sourceIds : undefined });
    if (res?.status === 'ok') {
      setIdea('');
      setSourceIds([]);
      onCreated(res.data);
    }
  };
  const pick = (id: string) => {
    const e = options.find((o) => o.id === id);
    if (!e || sourceIds.includes(id)) return;
    setSourceIds([...sourceIds, id]);
    if (!idea.trim()) setIdea([e.title, e.content].filter(Boolean).join('\n\n').slice(0, 5000));
  };
  return (
    <Panel label="brief" title="Nieuw concept">
      <form className="form" onSubmit={submit}>
        <Field label="Bron uit Second Brain" hint="Optioneel. De titel en notitie worden het idee, en het concept blijft eraan gekoppeld.">
          {(id) => (
            <select id={id} className="ui-select" value="" onChange={(e) => pick(e.target.value)}>
              <option value="">Kies een idee, project of notitie…</option>
              {options.map((o) => (
                <option key={o.id} value={o.id} disabled={sourceIds.includes(o.id)}>
                  {ENTITY_LABELS[o.kind]}: {o.title}
                </option>
              ))}
            </select>
          )}
        </Field>
        {sourceIds.length > 0 && (
          <div className="chips" aria-label="Gekozen bronnen">
            {sourceIds.map((id) => (
              <button key={id} type="button" className="chip-btn" onClick={() => setSourceIds(sourceIds.filter((s) => s !== id))} aria-label={`Bron ${options.find((o) => o.id === id)?.title ?? id} weghalen`}>
                <Chip tone="violet">{options.find((o) => o.id === id)?.title ?? id} ✕</Chip>
              </button>
            ))}
          </div>
        )}
        <Field label="Idee">{(id) => <textarea id={id} className="ui-textarea" required value={idea} onChange={(e) => setIdea(e.target.value)} />}</Field>
        <div className="grid-2">
          <Field label="Doel">{(id) => <input id={id} className="ui-input" required value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="bv. inschrijvingen" />}</Field>
          <Field label="Doelgroep">{(id) => <input id={id} className="ui-input" required value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="bv. freelancers" />}</Field>
          <Field label="Toon">{(id) => <input id={id} className="ui-input" required value={style} onChange={(e) => setStyle(e.target.value)} />}</Field>
          <Field label="Kanaal en format">
            {(id) => (
              <select id={id} className="ui-select" value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
                {CONTENT_CHANNELS.map((c) => (
                  <optgroup key={c} label={CHANNEL_LABELS[c]}>
                    {CONTENT_FORMATS.filter((f) => FORMAT_CHANNEL[f] === c).map((f) => (
                      <option key={f} value={f}>
                        {CONTENT_FORMAT_LABELS[f]}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
          </Field>
        </div>
        <p className="muted small">Het idee, het doel, de doelgroep en de toon gaan naar het taalmodel.</p>
        {draft.error && <ErrorState error={draft.error} />}
        <Button type="submit" variant="primary" disabled={draft.busy}>
          {draft.busy ? 'Schrijven…' : 'Concept schrijven'}
        </Button>
      </form>
    </Panel>
  );
}

type Mode = 'view' | 'feedback' | 'brief' | 'edit' | 'repurpose' | 'compare';

function DraftDetail({
  draft,
  all,
  onChange,
  onOpen,
  navigate,
}: {
  draft: ContentDraft;
  all: ContentDraft[];
  onChange: () => void;
  onOpen: (id: string) => void;
  navigate: SectionProps['navigate'];
}) {
  const [versionIdx, setVersionIdx] = useState(draft.versions.length - 1);
  const [mode, setMode] = useState<Mode>('view');
  const [showRaw, setShowRaw] = useState(false);
  const v = draft.versions[Math.min(versionIdx, draft.versions.length - 1)];
  const brief = v.brief ?? draft.brief;
  const prev = versionIdx > 0 ? draft.versions[versionIdx - 1] : undefined;
  const parent = draft.derivedFrom ? all.find((d) => d.id === draft.derivedFrom) : undefined;
  const children = all.filter((d) => d.derivedFrom === draft.id);
  const approvedIdx = draft.versions.findIndex((x) => x.id === draft.approvedVersionId);
  const locked = draft.status === 'awaiting_approval';

  const submit = useAction(api.submitDraft);
  const setStatus = useAction(api.setDraftStatus);
  const remove = useAction(api.deleteDraft);
  const [copied, setCopied] = useState(false);
  const error = submit.error ?? setStatus.error ?? remove.error;

  const added = (d: ContentDraft | undefined) => {
    if (!d) return;
    setVersionIdx(d.versions.length - 1);
    setMode('view');
    onChange();
  };

  return (
    <Panel label={`${CHANNEL_LABELS[channelOf(draft.brief)]} · ${CONTENT_FORMAT_LABELS[draft.brief.format]}`} title={draft.brief.idea.split('\n')[0].slice(0, 80)}>
      <div className="stack-s">
        <dl className="run__plan">
          <dt>Status</dt>
          <dd>
            <Chip tone={STATUS_TONE[draft.status]}>{CONTENT_STATUS_LABELS[draft.status]}</Chip>
            {approvedIdx >= 0 && <span className="muted small"> versie {approvedIdx + 1} is goedgekeurd{approvedIdx !== draft.versions.length - 1 ? ', er is daarna een nieuwere versie' : ''}</span>}
            {draft.status === 'awaiting_approval' && (
              <>
                {' '}
                <button type="button" className="link-btn" onClick={() => navigate('approvals')}>
                  Naar Approval Center
                </button>
              </>
            )}
            {draft.status === 'rejected' && draft.decisionNote && <span className="muted small"> Reden: {draft.decisionNote}</span>}
            {draft.publishedAt && <span className="muted small"> op {formatDate(draft.publishedAt)}</span>}
          </dd>
          <dt>Kanaal</dt>
          <dd>{CHANNEL_LABELS[channelOf(brief)]}</dd>
          <dt>Doelgroep</dt>
          <dd>{brief.audience}</dd>
          <dt>Doel</dt>
          <dd>{brief.goal}</dd>
          <dt>Toon</dt>
          <dd>{brief.style}</dd>
          <dt>Bronnen</dt>
          <dd>
            {draft.sources?.length || parent ? (
              <span className="chips">
                {draft.sources?.map((s) => (
                  <button key={s.id} type="button" className="link-btn" onClick={() => navigate('brain', s.id)}>
                    {ENTITY_LABELS[s.kind as BrainEntity['kind']] ?? s.kind}: {s.title}
                  </button>
                ))}
                {parent && (
                  <button type="button" className="link-btn" onClick={() => onOpen(parent.id)}>
                    Afgeleid van {CONTENT_FORMAT_LABELS[parent.brief.format]}
                  </button>
                )}
              </span>
            ) : (
              <span className="muted">Geen. Het idee is direct ingetypt.</span>
            )}
          </dd>
          {children.length > 0 && (
            <>
              <dt>Afgeleid</dt>
              <dd className="chips">
                {children.map((c) => (
                  <button key={c.id} type="button" className="link-btn" onClick={() => onOpen(c.id)}>
                    {CONTENT_FORMAT_LABELS[c.brief.format]}: {c.brief.idea.split('\n')[0].slice(0, 40)}
                  </button>
                ))}
              </dd>
            </>
          )}
        </dl>

        <div className="tabs" role="tablist" aria-label="Versies">
          {draft.versions.map((ver, i) => (
            <button key={ver.id} type="button" role="tab" className="tab" aria-selected={i === versionIdx} onClick={() => (setVersionIdx(i), mode === 'compare' || setMode('view'))} title={ver.kind ? VERSION_KIND[ver.kind] : undefined}>
              v{i + 1}
              {ver.id === draft.approvedVersionId ? ' ✓' : ''}
            </button>
          ))}
        </div>

        <div role="tabpanel" aria-label={`Versie ${versionIdx + 1}`} className="stack-s">
          <div className="chips">
            <OriginBadge origin={v.source.origin} detail={v.source.detail} />
            {v.kind && <Chip>{VERSION_KIND[v.kind]}</Chip>}
            <span className="mono muted">{formatDate(v.createdAt)}</span>
          </div>
          {mode === 'compare' && prev ? (
            <>
              <p className="muted small">
                Verschil tussen versie {versionIdx} en versie {versionIdx + 1}.
              </p>
              <Diff diff={textDiff(prev.text, v.text)} />
            </>
          ) : v.structure && !showRaw ? (
            <StructureView structure={v.structure} draft={draft} all={all} onCreated={(d) => (onChange(), onOpen(d.id))} />
          ) : (
            <div className="draft-text">{v.text}</div>
          )}
          {v.structure && mode !== 'compare' && (
            <button type="button" className="link-btn small" onClick={() => setShowRaw(!showRaw)}>
              {showRaw ? 'Toon als overzicht' : 'Toon de platte tekst'}
            </button>
          )}
          <p className="rationale">
            <b>Waarom zo:</b> {v.rationale}
          </p>
        </div>

        <div className="row" role="toolbar" aria-label="Acties voor dit concept">
          <Button small onClick={() => setMode(mode === 'feedback' ? 'view' : 'feedback')} disabled={locked} aria-pressed={mode === 'feedback'}>
            Nieuwe versie
          </Button>
          <Button small onClick={() => setMode(mode === 'brief' ? 'view' : 'brief')} disabled={locked} aria-pressed={mode === 'brief'}>
            Brief aanpassen
          </Button>
          <Button small onClick={() => setMode(mode === 'edit' ? 'view' : 'edit')} disabled={locked} aria-pressed={mode === 'edit'}>
            Zelf bewerken
          </Button>
          <Button small onClick={() => setMode(mode === 'repurpose' ? 'view' : 'repurpose')} aria-pressed={mode === 'repurpose'}>
            Hergebruiken
          </Button>
          {prev && (
            <Button small onClick={() => setMode(mode === 'compare' ? 'view' : 'compare')} aria-pressed={mode === 'compare'}>
              Vergelijk met v{versionIdx}
            </Button>
          )}
        </div>
        {locked && <p className="muted small">Dit concept wacht op goedkeuring. Nieuwe versies kunnen pas na je beslissing in het Approval Center.</p>}

        {mode === 'feedback' && <FeedbackForm draft={draft} onDone={added} />}
        {mode === 'brief' && <BriefChangeForm draft={draft} onDone={added} />}
        {mode === 'edit' && <ManualEditForm draft={draft} text={v.text} onDone={added} />}
        {mode === 'repurpose' && <RepurposeForm draft={draft} onDone={(id) => (onChange(), onOpen(id))} />}

        {error && <ErrorState error={error} />}
        <div className="row">
          {(draft.status === 'draft' || draft.status === 'ready_for_review' || draft.status === 'rejected' || (draft.status === 'approved' && approvedIdx !== versionIdx)) && (
            <Button small variant="approve" disabled={submit.busy} onClick={async () => (await submit.run(draft.id, v.id)) && onChange()}>
              Versie {versionIdx + 1} ter goedkeuring aanbieden
            </Button>
          )}
          {draft.status === 'draft' && (
            <Button small onClick={async () => (await setStatus.run(draft.id, 'ready_for_review')) && onChange()}>
              Markeer klaar voor review
            </Button>
          )}
          {draft.status === 'approved' && (
            <Button small onClick={async () => window.confirm('Heb je dit zelf gepubliceerd? Dan markeer ik het als gepubliceerd. Deze app publiceert zelf niets.') && (await setStatus.run(draft.id, 'published')) && onChange()}>
              Markeer als gepubliceerd
            </Button>
          )}
          <Button
            small
            onClick={async () => {
              await navigator.clipboard?.writeText(v.text);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Gekopieerd' : 'Tekst kopiëren'}
          </Button>
          <Button small variant="danger" onClick={async () => window.confirm('Dit concept met alle versies verwijderen?') && (await remove.run(draft.id), onChange())}>
            Verwijderen
          </Button>
        </div>
        <p className="muted small">Er is geen publicatieknop. Goedkeuren legt alleen vast welke versie klaar is; publiceren doe je zelf.</p>
      </div>
    </Panel>
  );
}

function FeedbackForm({ draft, onDone }: { draft: ContentDraft; onDone: (d: ContentDraft | undefined) => void }) {
  const [feedback, setFeedback] = useState('');
  const revise = useAction(api.reviseDraft);
  return (
    <form className="stack-s" onSubmit={async (e) => (e.preventDefault(), onDone(await revise.run(draft.id, { feedback })))}>
      <div className="inline-form">
        <input className="ui-input" aria-label="Feedback voor de nieuwe versie" placeholder="bv. korter, en eindig met een vraag" value={feedback} onChange={(e) => setFeedback(e.target.value)} autoFocus />
        <Button type="submit" small variant="primary" disabled={revise.busy || feedback.trim().length < 3}>
          {revise.busy ? 'Schrijven…' : 'Schrijf nieuwe versie'}
        </Button>
      </div>
      <p className="muted small">De laatste versie en je feedback gaan naar het taalmodel.</p>
      {revise.error && <ErrorState error={revise.error} />}
    </form>
  );
}

function BriefChangeForm({ draft, onDone }: { draft: ContentDraft; onDone: (d: ContentDraft | undefined) => void }) {
  const [goal, setGoal] = useState(draft.brief.goal);
  const [audience, setAudience] = useState(draft.brief.audience);
  const [style, setStyle] = useState(draft.brief.style);
  const revise = useAction(api.reviseDraft);
  const changed = goal !== draft.brief.goal || audience !== draft.brief.audience || style !== draft.brief.style;
  return (
    <form className="form" onSubmit={async (e) => (e.preventDefault(), onDone(await revise.run(draft.id, { brief: { goal, audience, style } })))}>
      <div className="grid-2">
        <Field label="Doel">{(id) => <input id={id} className="ui-input" required value={goal} onChange={(e) => setGoal(e.target.value)} />}</Field>
        <Field label="Doelgroep">{(id) => <input id={id} className="ui-input" required value={audience} onChange={(e) => setAudience(e.target.value)} />}</Field>
        <Field label="Toon">{(id) => <input id={id} className="ui-input" required value={style} onChange={(e) => setStyle(e.target.value)} />}</Field>
      </div>
      {revise.error && <ErrorState error={revise.error} />}
      <Button type="submit" small variant="primary" disabled={!changed || revise.busy}>
        {revise.busy ? 'Schrijven…' : 'Herschrijf met deze brief'}
      </Button>
    </form>
  );
}

function ManualEditForm({ draft, text: initial, onDone }: { draft: ContentDraft; text: string; onDone: (d: ContentDraft | undefined) => void }) {
  const [text, setText] = useState(initial);
  const revise = useAction(api.reviseDraft);
  return (
    <form className="form" onSubmit={async (e) => (e.preventDefault(), onDone(await revise.run(draft.id, { text })))}>
      <Field label="Je eigen versie" hint="Wordt als nieuwe versie bewaard. Er gaat niets naar het taalmodel.">
        {(id) => <textarea id={id} className="ui-textarea ui-textarea--tall" value={text} onChange={(e) => setText(e.target.value)} />}
      </Field>
      {revise.error && <ErrorState error={revise.error} />}
      <Button type="submit" small variant="primary" disabled={revise.busy || !text.trim() || text === initial}>
        Bewaar als nieuwe versie
      </Button>
    </form>
  );
}

function RepurposeForm({ draft, onDone }: { draft: ContentDraft; onDone: (firstId: string) => void }) {
  const [targets, setTargets] = useState<ContentFormat[]>([]);
  const repurpose = useAction((formats: ContentFormat[]) => api.runTool<ContentDraft[]>('content.repurpose', { draftId: draft.id, formats }, 'Hergebruik via Content Studio'));
  return (
    <fieldset className="fieldset">
      <legend>Maak hier nieuwe concepten van</legend>
      <div className="checks">
        {CONTENT_FORMATS.filter((f) => f !== draft.brief.format).map((f) => (
          <label key={f}>
            <input type="checkbox" checked={targets.includes(f)} onChange={(e) => setTargets(e.target.checked ? [...targets, f] : targets.filter((t) => t !== f))} /> {CONTENT_FORMAT_LABELS[f]}
          </label>
        ))}
      </div>
      {repurpose.error && <ErrorState error={repurpose.error} />}
      <Button
        small
        variant="primary"
        disabled={targets.length === 0 || repurpose.busy}
        onClick={async () => {
          const res = await repurpose.run(targets);
          if (res?.status === 'ok') onDone(res.data[0].id);
        }}
      >
        {repurpose.busy ? 'Bezig…' : targets.length === 1 ? 'Maak 1 concept' : `Maak ${targets.length || ''} concepten`}
      </Button>
    </fieldset>
  );
}

function StructureView({ structure, draft, all, onCreated }: { structure: ContentStructure; draft: ContentDraft; all: ContentDraft[]; onCreated: (d: ContentDraft) => void }) {
  switch (structure.type) {
    case 'slides':
      return (
        <ol className="slides" aria-label="Slides">
          {structure.slides.map((s) => (
            <li key={s.n} className="slide">
              <span className="slide__n mono">{s.n}</span>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>
      );
    case 'hooks':
      return (
        <ol className="hooks" aria-label="Hooks">
          {structure.hooks.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ol>
      );
    case 'thread':
      return (
        <ol className="thread" aria-label="Posts">
          {structure.posts.map((p, i) => (
            <li key={i} className="thread__post">
              <span>{p.text}</span>
              <span className={`mono small ${p.chars > 280 ? 'text-rose' : 'muted'}`}>{p.chars > 280 ? `${p.chars}/280 tekens, te lang` : `${p.chars}/280`}</span>
            </li>
          ))}
        </ol>
      );
    case 'newsletter':
      return (
        <div className="stack-s">
          <dl className="run__plan">
            {structure.subject && (
              <>
                <dt>Onderwerp</dt>
                <dd>{structure.subject}</dd>
              </>
            )}
            {structure.preheader && (
              <>
                <dt>Preheader</dt>
                <dd>{structure.preheader}</dd>
              </>
            )}
          </dl>
          <div className="draft-text">{draft.versions.find((x) => x.structure === structure)?.text ?? ''}</div>
        </div>
      );
    case 'calendar':
      return <CalendarTable items={structure.items} draft={draft} all={all} onCreated={onCreated} />;
  }
}

function CalendarTable({ items, draft, all, onCreated }: { items: CalendarItem[]; draft: ContentDraft; all: ContentDraft[]; onCreated: (d: ContentDraft) => void }) {
  const [busyRow, setBusyRow] = useState<number>();
  const make = useAction((input: unknown) => api.runTool<ContentDraft>('content.draft', input, 'Concept uit de contentkalender'));
  const error = make.error;
  // Made here and not reloaded yet, or already there as a concept of this calendar.
  const [made, setMade] = useState<number[]>([]);
  const isMade = (item: CalendarItem, i: number) => made.includes(i) || all.some((d) => d.derivedFrom === draft.id && d.brief.idea === item.topic && d.brief.format === item.format);
  return (
    <div className="stack-s">
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Contentkalender</caption>
          <thead>
            <tr>
              <th scope="col">Datum</th>
              <th scope="col">Kanaal</th>
              <th scope="col">Onderwerp</th>
              <th scope="col">Format</th>
              <th scope="col">Doel</th>
              <th scope="col">
                <span className="sr-only">Actie</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i}>
                <td>{item.date}</td>
                <td>{item.channel}</td>
                <td>{item.topic}</td>
                <td>{item.format ? CONTENT_FORMAT_LABELS[item.format] : <span className="muted">onbekend</span>}</td>
                <td>{item.goal ?? draft.brief.goal}</td>
                <td>
                  <Button
                    small
                    disabled={!item.format || make.busy || isMade(item, i)}
                    aria-label={isMade(item, i) ? `Concept voor "${item.topic}" is gemaakt` : `Maak een concept voor "${item.topic}"`}
                    onClick={async () => {
                      setBusyRow(i);
                      const res = await make.run({
                        idea: item.topic,
                        goal: item.goal ?? draft.brief.goal,
                        audience: draft.brief.audience,
                        style: draft.brief.style,
                        format: item.format,
                        derivedFrom: draft.id,
                        sourceIds: draft.sources?.map((s) => s.id),
                      });
                      setBusyRow(undefined);
                      if (res?.status === 'ok') {
                        setMade((m) => [...m, i]);
                        onCreated(res.data);
                      }
                    }}
                  >
                    {busyRow === i ? 'Schrijven…' : isMade(item, i) ? 'Gemaakt' : 'Maak concept'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Elke rij wordt een eigen concept, gekoppeld aan deze kalender. Er wordt niets ingepland of gepubliceerd.</p>
      {error && <ErrorState error={error} />}
    </div>
  );
}
