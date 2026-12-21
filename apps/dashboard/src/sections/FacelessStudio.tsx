import type { ConnectionState, ProviderKind } from '@sbos/types';
import type { SectionProps } from '../App';
import { SectionHeader } from '../components/common';

/** How honest a step is: it works, it needs a connection you have not made, or it is not built yet. */
export type StepState = 'works' | 'demo' | 'needs' | 'missing';

export interface FacelessStep {
  id: string;
  label: string;
  /** What happens in this step, in a few words. */
  what: string;
  /** What this step can do today, each with its own state. */
  parts: { label: string; state: StepState; note?: string }[];
  /** Where you do it. */
  href: string;
  where: string;
}

type Conn = Partial<Record<ProviderKind, ConnectionState>>;
/** A real connection works; a demo one only shows example data. */
const state = (s: ConnectionState | undefined): StepState => (s === 'connected' ? 'works' : s === 'demo' ? 'demo' : 'needs');

/**
 * The faceless channel pipeline, from channel profile to ready to publish, built only from what the app really
 * has. A part that needs a provider says so; a part that does not exist yet says that too. Nothing is published.
 */
export function facelessSteps(c: Conn): FacelessStep[] {
  const model = state(c.model);
  const video = state(c.video);
  const yt = state(c.youtube);
  return [
    { id: 'profile', label: 'Channel Profile', what: 'Wie je kanaal is: niche, toon en doelgroep.', href: '#/youtube/strategy', where: 'YouTube · Kanaalstrategie', parts: [{ label: 'Kanaalprofiel en merkstem', state: 'works' }, { label: 'Kanaalstatistieken', state: yt, note: yt === 'needs' ? 'YouTube is niet geconfigureerd' : undefined }] },
    { id: 'research', label: 'Research', what: 'Bronnen zoeken en samenvatten.', href: '#/research', where: 'Research', parts: [{ label: 'Onderzoek met bronnen', state: model, note: 'webzoeken alleen na goedkeuring' }] },
    { id: 'idea', label: 'Idea', what: 'Onderwerpen en invalshoeken kiezen.', href: '#/youtube/topics', where: 'YouTube · Idea Engine', parts: [{ label: 'Onderwerpen en series', state: 'works' }] },
    { id: 'script', label: 'Script', what: 'Hook, script en shotlist.', href: '#/youtube/factory', where: 'YouTube · Shorts Factory', parts: [{ label: 'AI-scripts', state: model }, { label: 'Hooks in de eerste 2 seconden', state: model }] },
    { id: 'voice', label: 'Voice', what: 'De gesproken tekst.', href: '#/youtube/factory', where: 'YouTube · Shorts Factory', parts: [{ label: 'Voice-over-tekst', state: model }, { label: 'Stem als audio', state: 'missing', note: 'nog geen stemdienst gekoppeld' }] },
    {
      id: 'visuals',
      label: 'Visuals',
      what: 'Beeld bij het script.',
      href: '#/assets',
      where: 'Asset Library · Video Studio',
      parts: [
        { label: 'Eigen beelden uploaden', state: 'works' },
        { label: 'AI-videoclips via een provider', state: video, note: video === 'needs' ? 'videodienst niet ingesteld' : undefined },
        { label: 'AI-afbeeldingen', state: 'missing' },
        { label: 'Gelicentieerde stockbeelden', state: 'missing' },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      what: 'Knippen, 9:16, captions en ondertitels.',
      href: '#/video',
      where: 'Video Studio',
      parts: [
        { label: 'Trimmen, clips en crop naar 9:16', state: video },
        { label: 'Captions en ondertiteling', state: video },
        { label: 'Thumbnails', state: video },
      ],
    },
    { id: 'review', label: 'Review', what: 'Jij keurt alles goed of af.', href: '#/approvals', where: 'Approval Center', parts: [{ label: 'Goedkeuring per stap', state: 'works' }] },
    { id: 'export', label: 'Export', what: 'Renderen en downloaden.', href: '#/video', where: 'Video Studio', parts: [{ label: 'Render met FFmpeg, export en download', state: video, note: 'render start pas na jouw goedkeuring' }] },
    {
      id: 'ready',
      label: 'Ready to Publish',
      what: 'Titel, beschrijving en hashtags klaar.',
      href: '#/youtube/approval',
      where: 'YouTube · Goedkeuring',
      parts: [
        { label: 'Titel, beschrijving en hashtags', state: model },
        { label: 'Publiceren', state: 'works', note: 'nooit automatisch: alleen na jouw goedkeuring, als privévideo' },
      ],
    },
  ];
}

/** One colour per step: emerald when every part works, amber when something needs a connection or is demo, grey when nothing exists yet. */
export function stepState(s: FacelessStep): StepState {
  const all = s.parts.map((p) => p.state);
  if (all.every((x) => x === 'works')) return 'works';
  if (all.every((x) => x === 'missing')) return 'missing';
  return all.includes('demo') && !all.includes('needs') ? 'demo' : 'needs';
}

const STATE_LABEL: Record<StepState, string> = { works: 'werkt', demo: 'demo', needs: 'koppeling nodig', missing: 'nog niet gebouwd' };

/** Faceless Channel Studio: the whole pipeline on one screen, each step honest about what it can do. */
export function FacelessStudio({ status }: SectionProps) {
  const conn: Conn = Object.fromEntries((status.data?.providers ?? []).map((p) => [p.provider, p.state]));
  const steps = facelessSteps(conn);
  return (
    <div className="stack">
      <SectionHeader title="Faceless Studio" intro="Van kanaalprofiel tot klaar om te publiceren. Er wordt nooit automatisch gepubliceerd; alles gaat via het Approval Center." />
      <ol className="faceless" aria-label="Pipeline">
        {steps.map((s, i) => {
          const worst = stepState(s);
          return (
            <li key={s.id} className={`faceless__step faceless__step--${worst}`}>
              <span className="faceless__num" aria-hidden="true">
                {i + 1}
              </span>
              <div className="faceless__body">
                <h2 className="faceless__title">{s.label}</h2>
                <p className="faceless__what">{s.what}</p>
                <ul className="faceless__parts">
                  {s.parts.map((p) => (
                    <li key={p.label} className={`faceless__part is-${p.state}`}>
                      <span className="faceless__dot" aria-hidden="true" />
                      <span>
                        {p.label} <span className="faceless__state">· {STATE_LABEL[p.state]}</span>
                        {p.note && <span className="faceless__note"> ({p.note})</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                <a className="faceless__go" href={s.href} aria-label={`${s.label}: naar ${s.where}`}>
                  Naar {s.where}
                </a>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
