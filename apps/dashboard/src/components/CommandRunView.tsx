import { useEffect, useRef } from 'react';
import { ENTITY_LABELS, type CommandRun, type EntityKind, type PlanSource, type RunStep, type SourceKind, type StepStatus } from '@sbos/types';
import { Button, Chip, OriginBadge, StatusDot } from '@sbos/ui';
import type { SectionId } from '../App';
import { JarvisButton } from '../voice/JarvisButton';
import { formatDate } from './common';

const HOW = { selected: 'het geopende item', named: 'genoemd in je opdracht', newest: 'je nieuwste project' } as const;
const PROVIDER = { model: 'taalmodel', graphify: 'Graphify', github: 'GitHub', video: 'videoprovider', youtube: 'YouTube' } as const;

/** Where information comes from: always shown, so you can see when it is your memory, Graphify or a model. */
const SOURCE: Record<SourceKind, { label: string; tone: 'neutral' | 'cyan' | 'mint' | 'amber' | 'violet' }> = {
  memory: { label: 'eigen memory', tone: 'neutral' },
  files: { label: 'bestanden', tone: 'neutral' },
  content: { label: 'Content Studio', tone: 'neutral' },
  video: { label: 'Video Studio', tone: 'neutral' },
  code: { label: 'Code Lab', tone: 'neutral' },
  text: { label: 'jouw tekst', tone: 'neutral' },
  graphify: { label: 'Graphify', tone: 'cyan' },
  github: { label: 'GitHub', tone: 'cyan' },
  model: { label: 'model', tone: 'violet' },
  web: { label: 'internet', tone: 'amber' },
};

const STEP: Record<StepStatus, { tone: 'neutral' | 'cyan' | 'mint' | 'amber' | 'rose'; label: string }> = {
  pending: { tone: 'neutral', label: 'wacht' },
  running: { tone: 'cyan', label: 'bezig' },
  done: { tone: 'mint', label: 'klaar' },
  awaiting_approval: { tone: 'amber', label: 'wacht op goedkeuring' },
  failed: { tone: 'rose', label: 'mislukt' },
  skipped: { tone: 'neutral', label: 'overgeslagen' },
};

export const RUN_LABEL: Record<CommandRun['status'], string> = {
  planned: 'plan klaar',
  blocked: 'kan niet uitvoeren',
  running: 'bezig',
  awaiting_approval: 'wacht op goedkeuring',
  completed: 'klaar',
  failed: 'mislukt',
};
const RUN_TONE: Record<CommandRun['status'], 'cyan' | 'amber' | 'mint' | 'rose' | 'violet'> = {
  planned: 'cyan',
  blocked: 'rose',
  running: 'cyan',
  awaiting_approval: 'amber',
  completed: 'mint',
  failed: 'rose',
};

interface Props {
  run: CommandRun;
  busy?: boolean;
  onRun: () => void;
  /** Hand the plan to Jarvis: it goes to the task queue and runs there (shown in Task Queue). */
  onQueue?: () => void;
  onDismiss: () => void;
  navigate: (id: SectionId, itemId?: string) => void;
}

/** One command: the plan before it runs, then progress and the result. */
export function CommandRunView({ run, busy, onRun, onQueue, onDismiss, navigate }: Props) {
  const runButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (run.status === 'planned') runButton.current?.focus();
  }, [run.id, run.status]);
  const started = run.status !== 'planned' && run.status !== 'blocked';

  return (
    <article className="run" aria-labelledby={`run-${run.id}`}>
      <header className="run__head">
        <h3 id={`run-${run.id}`}>{run.intent.label}</h3>
        <Chip tone={RUN_TONE[run.status]}>{RUN_LABEL[run.status]}</Chip>
      </header>
      <p className="run__quote mono">“{run.text}”</p>

      <dl className="run__plan">
        <dt>Begrepen als</dt>
        <dd>{run.intent.explanation}</dd>
        {run.context && (
          <>
            <dt>Over</dt>
            <dd>
              <button type="button" className="link-button" onClick={() => navigate('brain', run.context!.id)}>
                {ENTITY_LABELS[run.context.kind as EntityKind]}: {run.context.title}
              </button>{' '}
              <span className="muted small">({HOW[run.context.how]})</span>
            </dd>
          </>
        )}
        {run.sources && run.sources.length > 0 && (
          <>
            <dt>Bronnen</dt>
            <dd>
              <ul className="run__sources">
                {run.sources.map((s) => (
                  <SourceRow key={`${s.kind}-${s.label}`} source={s} />
                ))}
              </ul>
            </dd>
          </>
        )}
        <dt>Voorgestelde actie</dt>
        <dd>
          <ol className="run__steps" aria-live="polite">
            {run.steps.map((s) => (
              <StepRow key={s.id} step={s} started={started} />
            ))}
            {run.steps.length === 0 && <li className="muted">Nog geen actie: er ontbreekt informatie (zie hieronder).</li>}
          </ol>
          <p className="muted small">
            Skill <span className="mono">{run.skill.name}</span> v{run.skill.version}
            {run.skill.description ? ` · ${run.skill.description}` : ''}
          </p>
        </dd>
        <dt>Resultaat</dt>
        <dd>{run.expected}</dd>
        {(run.uncertainties?.length || run.assumptions.length) > 0 && (
          <>
            <dt>Onzeker</dt>
            <dd>
              <ul className="run__assumptions">
                {(run.uncertainties ?? []).map((a) => (
                  <li key={a}>{a}</li>
                ))}
                {run.assumptions.map((a) => (
                  <li key={a}>Aanname: {a}</li>
                ))}
              </ul>
            </dd>
          </>
        )}
        <dt>Goedkeuring</dt>
        <dd>
          <Chip tone={run.approval.required ? 'amber' : 'mint'}>{run.approval.required ? 'nodig' : 'niet nodig'}</Chip>{' '}
          {run.approval.required ? <span className="warn-text">{run.approval.reason}</span> : run.approval.reason}
        </dd>
      </dl>

      {run.status === 'blocked' && (
        <p className="run__blocked" role="alert">
          {run.blocked}
        </p>
      )}

      {run.status === 'planned' && (
        <div className="inline-actions">
          <Button ref={runButton} variant="primary" onClick={onRun} disabled={busy}>
            {busy ? 'Starten…' : 'Uitvoeren'}
          </Button>
          {onQueue && (
            <Button onClick={onQueue} disabled={busy} title="Jarvis zet dit in de Task Queue en wijst het toe aan de juiste agent">
              In wachtrij zetten
            </Button>
          )}
          <Button onClick={onDismiss}>Annuleren</Button>
        </div>
      )}

      {run.result && (
        <section className="run__result" aria-live="polite" aria-label="Resultaat">
          <div className="reply__meta">
            <OriginBadge origin={run.result.origin} />
            <span className="mono muted small">{formatDate(run.updatedAt)}</span>
          </div>
          <p>{run.result.summary}</p>
          {run.result.origin !== 'demo' && (
            <div className="inline-actions">
              <JarvisButton key={run.id} text={run.result.summary} />
            </div>
          )}
          <ResultData run={run} navigate={navigate} />
          {run.result.links.length > 0 && (
            <div className="inline-actions">
              {run.result.links.map((l) => (
                <Button key={l.label} small onClick={() => navigate(l.section as SectionId, l.section === 'brain' ? l.id : undefined)}>
                  {l.label}
                </Button>
              ))}
            </div>
          )}
        </section>
      )}
      {(run.status === 'completed' || run.status === 'failed' || run.status === 'blocked') && (
        <Button small onClick={onDismiss}>
          Sluiten
        </Button>
      )}
    </article>
  );
}

function SourceRow({ source }: { source: PlanSource }) {
  const kind = SOURCE[source.kind];
  return (
    <li>
      <Chip tone={kind.tone}>{kind.label}</Chip> <span>{source.label}</span>
      {source.detail && <span className="muted small"> · {source.detail}</span>}
    </li>
  );
}

function StepRow({ step, started }: { step: RunStep; started: boolean }) {
  const st = STEP[step.status];
  return (
    <li className="run__step">
      <div className="run__step-main">
        {started ? <StatusDot tone={st.tone} label={st.label} /> : <span className="mono muted small">stap</span>}
        <span>{step.label}</span>
      </div>
      <div className="chips">
        <Chip tone="cyan">{step.tool}</Chip>
        <Chip tone={step.policy === 'approval' ? 'amber' : 'neutral'}>{step.policy === 'approval' ? 'goedkeuring nodig' : 'automatisch'}</Chip>
        {step.external && <Chip tone="violet">extern</Chip>}
        {step.requires.map((r) => (
          <Chip key={r}>{PROVIDER[r]}</Chip>
        ))}
      </div>
      {step.sends && <p className="muted small">Gaat naar buiten: {step.sends}</p>}
      {step.error && <p className="run__error small">{step.error}</p>}
    </li>
  );
}

type Item = { id: string; kind: EntityKind; title: string; reasons?: string[]; dueDate?: string; reason?: string };

function ResultData({ run, navigate }: { run: CommandRun; navigate: Props['navigate'] }) {
  const data = run.result?.data as Record<string, unknown> | undefined;
  if (!data || run.status !== 'completed') return null;
  const open = (id: string) => navigate('brain', id);
  const list = (items: Item[], extra?: (i: Item) => string | undefined) => (
    <ul className="mini-list">
      {items.map((i) => (
        <li key={i.id}>
          <button type="button" className="link-button" onClick={() => open(i.id)}>
            {ENTITY_LABELS[i.kind]}: {i.title}
          </button>
          {extra?.(i) && <span className="muted small">{extra(i)}</span>}
        </li>
      ))}
    </ul>
  );
  switch (run.intent.key) {
    case 'today': {
      const d = data as { summary: string; focus: Item[]; dueSoon: Item[]; next: Item | null };
      return (
        <div className="stack-s">
          <p className="muted small">{d.summary}</p>
          {d.next && (
            <>
              <h4>Volgende actie</h4>
              {list([d.next], (i) => i.reason)}
            </>
          )}
          {d.dueSoon.length > 0 && (
            <>
              <h4>Deadlines</h4>
              {list(d.dueSoon, (i) => i.dueDate)}
            </>
          )}
          {d.focus.length > 0 && (
            <>
              <h4>Focus</h4>
              {list(d.focus)}
            </>
          )}
        </div>
      );
    }
    case 'related_ideas':
      return list((data.ideas as Item[]) ?? [], (i) => i.reasons?.join(' · '));
    case 'priorities':
      return list((data.tasks as Item[]) ?? [], (i) => i.reasons?.join(' · '));
    case 'relevant_files':
      return list((data.files as Item[]) ?? [], (i) => i.reasons?.join(' · '));
    case 'costs':
    case 'channel':
    case 'short_topic':
    case 'short_check':
      return (
        <ul className="mini-list">
          {((data.lines as { title: string; detail: string }[]) ?? []).map((l, i) => (
            <li key={i}>
              <span>{l.title}</span>
              <span className="muted small">{l.detail}</span>
            </li>
          ))}
        </ul>
      );
    case 'search':
      return list((data.items as Item[]) ?? []);
    case 'repo_changes': {
      const commits = (data.commits as { sha: string; message: string; author: string; date: string; url?: string }[]) ?? [];
      return (
        <ol className="mini-list">
          {commits.map((c) => (
            <li key={c.sha}>
              <span>
                <span className="mono muted">{c.sha.slice(0, 7)}</span> {c.message}
              </span>
              <span className="muted small">
                {c.author} · {c.date ? formatDate(c.date) : '—'}
              </span>
            </li>
          ))}
        </ol>
      );
    }
    case 'content':
    case 'content_calendar':
    case 'video_script':
    case 'feature_plan':
    case 'marketing_ideas':
    case 'short_video_ideas':
    case 'file_summary':
    case 'code_review':
    case 'trading_explain':
    case 'paper_trading':
      return typeof (data.text ?? data.content) === 'string' && (data.text ?? data.content) ? <pre className="run__text">{String(data.text ?? data.content)}</pre> : null;
    default:
      return null;
  }
}
