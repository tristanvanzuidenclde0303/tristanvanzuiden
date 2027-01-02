import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { SF_TOPICS, SF_CRITERIA, SF_CRITERION_LABELS, SF_LANGUAGES, SF_MAX_PICTURES, SF_RISKS, SF_STEPS, SF_STEP_LABELS, SF_UPLOAD_NOTE, PRODUCTION_MODE_LABELS, eur, type ProductionMode, type SfConnector, type SfLanguage, type SfMarket, type SfRun, type SfShort } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, Field, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api, ApiError } from '../api';
import { hashParts } from '../hashItem';
import { useAction, useApi } from '../useApi';
import { formatDate, SectionHeader } from '../components/common';
import { ModePicker } from '../costs/ModePicker';
import { CostQuestion, useCostly } from './costly';
import { drawShort } from './draw';
import { ShortDetail } from './ShortDetail';
import { Lessons } from './Lessons';
import { StyleBibleEditor } from './StyleBible';
import './shorts.css';

const EXAMPLE = 'Create 3 funny animated history Shorts about the strangest jobs in medieval Europe.';
/** Orders from before the euro prices use the default rate. */
const price = (run: SfRun) => (n: number) => eur(n, run.estimate.eurPerUsd);
const nl = (n: number) => n.toLocaleString('nl-NL');

type Tone = 'neutral' | 'amber' | 'rose' | 'mint' | 'violet' | 'blue';
export const RUN_STATUS: Record<SfRun['status'], { label: string; tone: Tone }> = {
  clarify: { label: 'Vraag aan jou', tone: 'amber' },
  awaiting_approval: { label: 'Wacht op jou', tone: 'amber' },
  running: { label: 'Bezig', tone: 'violet' },
  render: { label: 'Video maken', tone: 'violet' },
  review: { label: 'Klaar om te keuren', tone: 'amber' },
  done: { label: 'Goedgekeurd', tone: 'mint' },
  stopped: { label: 'Gestopt', tone: 'neutral' },
  failed: { label: 'Mislukt', tone: 'rose' },
};

const CONNECTOR_STATE: Record<SfConnector['state'], { label: string; tone: Tone }> = {
  ready: { label: 'werkt', tone: 'mint' },
  test_only: { label: 'alleen test', tone: 'amber' },
  missing: { label: 'koppeling nodig', tone: 'amber' },
  off: { label: 'uit', tone: 'neutral' },
};
const PAID: Record<SfConnector['paid'], string> = { free: 'gratis', paid: 'betaald', mixed: 'gratis of betaald' };

export function Connectors({ list }: { list: SfConnector[] }) {
  return (
    <ul className="sf-connectors">
      {list.map((c) => (
        <li key={c.id}>
          <div className="sf-connectors__top">
            <strong>{c.label}</strong>
            <Chip tone={CONNECTOR_STATE[c.state].tone}>{CONNECTOR_STATE[c.state].label}</Chip>
            <span className="muted small">{PAID[c.paid]}</span>
          </div>
          <p className="small muted">{c.detail}</p>
        </li>
      ))}
    </ul>
  );
}

/** Real channel numbers, or nothing: never an invented figure. */
function ChannelStrip({ demo }: { demo: boolean }) {
  const stats = useApi(() => api.youtubeStats(), []);
  if (!stats.data?.connected) return null;
  const s = stats.data.stats;
  return (
    <p className="sf-channel">
      <Chip tone={s.origin === 'demo' || demo ? 'amber' : 'mint'}>{s.origin === 'demo' || demo ? 'DEMO DATA' : 'LIVE DATA'}</Chip>
      <strong>{s.title}</strong>
      <span>{s.subscribers === undefined ? 'abonnees verborgen' : `${nl(s.subscribers)} abonnees`}</span>
      <span>{nl(s.views)} weergaven</span>
      <span>{nl(s.videoCount)} video’s</span>
    </p>
  );
}

function OrderForm({ demo, onCreated }: { demo: boolean; onCreated: (r: SfRun) => void }) {
  const [order, setOrder] = useState('');
  const [language, setLanguage] = useState<SfLanguage>('en');
  const [test, setTest] = useState(false);
  const [pictures, setPictures] = useState(0);
  const [useVoice, setUseVoice] = useState(true);
  const usage = useApi(() => api.usage(), [demo]);
  const [picked, setPicked] = useState<ProductionMode>();
  const mode = picked ?? usage.data?.settings?.mode ?? 'budget';
  const create = useAction(api.sfCreate);
  const gate = useApi(() => api.sfGate(), [demo]);
  const connectors = useApi(() => api.connectors(), [demo]);
  const canPaint = !!connectors.data?.some((c) => c.id === 'openai-images' && c.enabled);
  const isTest = demo || test;
  const start = async (pilot: boolean) => {
    const run = await create.run({ order, language, test: isTest, useVoice, pilot: pilot || undefined, pictures: canPaint && !isTest ? pictures : undefined, mode: isTest ? undefined : mode });
    if (run) onCreated(run);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void start(false);
  };
  return (
    <Panel title="Nieuwe opdracht">
      <form className="sf-order" onSubmit={submit}>
        <fieldset className="sf-pick">
          <legend>Grote verhalen, klaar om te gebruiken</legend>
          <ul className="plain-list">
            {SF_TOPICS.map((x) => (
              <li key={x.id}>
                <Button small type="button" aria-pressed={order === x.order} onClick={() => setOrder(x.order)}>
                  {x.label}
                </Button>{' '}
                <span className="small muted">{x.teaser}</span>
              </li>
            ))}
          </ul>
        </fieldset>
        <Field label="Wat wil je maken?">{(id) => <textarea id={id} className="ui-textarea" rows={3} maxLength={1500} value={order} placeholder={EXAMPLE} onChange={(e) => setOrder(e.target.value)} />}</Field>
        <div className="sf-order__row">
          <Field label="Taal">
            {(id) => (
              <select id={id} className="ui-select" value={isTest ? 'en' : language} disabled={isTest} onChange={(e) => setLanguage(e.target.value as SfLanguage)}>
                {SF_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l === 'nl' ? 'Nederlands' : 'Engels'}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <label className="sf-check">
            <input type="checkbox" checked={useVoice} onChange={(e) => setUseVoice(e.target.checked)} /> Met stem
          </label>
          {canPaint && !isTest && mode !== 'free' && (
            <Field label="AI-achtergronden per Short">
              {(id) => (
                <select id={id} className="ui-select" value={pictures} onChange={(e) => setPictures(Number(e.target.value))}>
                  {Array.from({ length: SF_MAX_PICTURES + 1 }, (_, n) => (
                    <option key={n} value={n}>
                      {n || 'Geen, alles getekend'}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <label className="sf-check">
            <input type="checkbox" checked={isTest} disabled={demo} onChange={(e) => setTest(e.target.checked)} /> Testopdracht, gratis (DEMO DATA)
          </label>
        </div>
        {!isTest && <ModePicker value={mode} onChange={setPicked} legend="Kostenmodus voor deze opdracht" />}
        {isTest && <p className="small muted">Een test gebruikt vier vaste voorbeeldverhalen, wat je hierboven ook typt. Zo zie je de hele werkwijze zonder kosten.</p>}
        {!isTest && gate.data && <p className={`small ${gate.data.open ? 'muted' : 'sf-warn'}`}>{gate.data.detail}</p>}
        <div className="inline-actions">
          {!isTest && (
            <Button variant={gate.data?.open ? 'default' : 'primary'} disabled={create.busy || order.trim().length < 3} onClick={() => void start(true)}>
              Test met één Short
            </Button>
          )}
          <Button variant={!isTest && gate.data && !gate.data.open ? 'default' : 'primary'} type="submit" disabled={create.busy || order.trim().length < 3}>
            {isTest ? 'Start test' : 'Bekijk plan en kosten'}
          </Button>
          {!order && (
            <Button type="button" onClick={() => setOrder(EXAMPLE)}>
              Gebruik voorbeeld
            </Button>
          )}
        </div>
        {create.error && <ErrorState error={create.error} />}
      </form>
    </Panel>
  );
}

export function Steps({ run }: { run: SfRun }) {
  const at = run.status === 'done' ? SF_STEPS.length : SF_STEPS.indexOf(run.step);
  return (
    <div className="fl-progress">
      <div className="fl-progress__top">
        <span role="status">{run.busy ?? RUN_STATUS[run.status].label}</span>
        <span className="muted">{run.test ? 'Geen kosten' : run.costUsd === undefined ? '' : `Tot nu toe ongeveer ${price(run)(run.costUsd)}`}</span>
      </div>
      <div className="fl-progress__bar" role="progressbar" aria-label="Voortgang" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((at / SF_STEPS.length) * 100)}>
        <span style={{ width: `${(at / SF_STEPS.length) * 100}%` }} />
      </div>
      <ol className="fl-steps sf-steps" aria-label="Stappen">
        {SF_STEPS.map((s, i) => (
          <li key={s} aria-current={i === at ? 'step' : undefined} className={`fl-step sf-step ${i === at ? 'is-current' : ''} ${i < at ? 'is-done' : ''}`}>
            <span className="fl-step__num" aria-hidden="true">
              {i < at ? '✓' : i + 1}
            </span>
            <span className="fl-step__label">{SF_STEP_LABELS[s]}</span>
            {i < at && <span className="sr-only">, klaar</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The plan with its costs, before anything paid happens. */
function PlanCard({ run, onDone }: { run: SfRun; onDone: () => void }) {
  const start = useAction(api.sfAct);
  const e = run.estimate;
  const money = price(run);
  return (
    <Panel title="Plan en kosten">
      <p>
        {run.pilot ? 'Proef: ' : ''}
        {run.count} {run.count === 1 ? 'Short' : 'Shorts'} over <strong>{run.topic}</strong>, in het {run.language === 'nl' ? 'Nederlands' : 'Engels'}.{run.mode && ` ${PRODUCTION_MODE_LABELS[run.mode].name}.`}
      </p>
      <p className="sf-price">
        {money(e.low)} tot {money(e.high)} <span className="muted small">geschat{e.limit === undefined ? '' : `, pauzeert bij ${money(e.limit)}`}</span>
      </p>
      {e.perShort && (
        <>
          <h4 className="sf-plan__title">Geschatte kosten</h4>
          <dl className="sf-costs">
            {e.perShort.map((n, i) => (
              <div key={i}>
                <dt>Short {i + 1}</dt>
                <dd>{money(n)}</dd>
              </div>
            ))}
            <div>
              <dt>Totaal</dt>
              <dd>{money(e.perShort.reduce((a, b) => a + b, 0))}</dd>
            </div>
            <div>
              <dt>Daglimiet</dt>
              <dd>{e.dayLimit === undefined ? 'geen' : money(e.dayLimit)}</dd>
            </div>
            <div>
              <dt>Resterend budget</dt>
              <dd>{e.left === undefined ? 'geen limiet' : money(e.left)}</dd>
            </div>
          </dl>
          <h4 className="sf-plan__title">Waar het naartoe gaat</h4>
        </>
      )}
      <ul className="sf-lines">
        {e.lines.map((l) => (
          <li key={l.label}>
            <span>{l.label}</span>
            <span>{l.usd ? money(l.usd) : 'gratis'}</span>
          </li>
        ))}
      </ul>
      {e.warnings.map((w) => (
        <p key={w} className="sf-warn small">
          {w} {/limiet/.test(w) && <a href="#/costs">Naar Kosten</a>}
        </p>
      ))}
      {run.approvalId ? (
        <div className="inline-actions">
          <a className="ui-btn ui-btn--primary" href="#/approvals">
            Goedkeuren in Approval Center
          </a>
          <span className="small muted">Daarna gaat de opdracht vanzelf verder tot de previews.</span>
        </div>
      ) : (
        <div className="inline-actions">
          <Button variant="primary" disabled={start.busy} onClick={() => void start.run(run.id, 'start').then((r) => r && onDone())}>
            Vraag goedkeuring aan
          </Button>
          <span className="small muted">Er gaat nog niets naar buiten.</span>
        </div>
      )}
      {start.error && <ErrorState error={start.error} />}
    </Panel>
  );
}

function Clarify({ run, onDone }: { run: SfRun; onDone: () => void }) {
  const [answer, setAnswer] = useState('');
  const send = useAction(api.sfAnswer);
  return (
    <Panel title="Eén vraag vooraf">
      <form
        className="sf-order"
        onSubmit={(e) => {
          e.preventDefault();
          void send.run(run.id, answer).then((r) => r && onDone());
        }}
      >
        <Field label={run.question ?? 'Waarover?'}>{(id) => <input id={id} className="ui-input" value={answer} maxLength={200} placeholder="Bijvoorbeeld: de pest in Venetië" onChange={(e) => setAnswer(e.target.value)} />}</Field>
        <div>
          <Button variant="primary" type="submit" disabled={send.busy || answer.trim().length < 4}>
            Verder
          </Button>
        </div>
        {send.error && <ErrorState error={send.error} />}
      </form>
    </Panel>
  );
}

function Ideas({ run }: { run: SfRun }) {
  if (!run.ideas.length) return null;
  return (
    <details className="sf-ideas">
      <summary>
        {run.ideas.length} ideeën met scores {run.test && <Chip tone="amber">DEMO DATA</Chip>}
      </summary>
      <div className="sf-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Idee</th>
              <th scope="col">Totaal</th>
              {SF_CRITERIA.map((k) => (
                <th key={k} scope="col">
                  {SF_CRITERION_LABELS[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...run.ideas]
              .sort((a, b) => b.total - a.total)
              .map((i) => (
                <tr key={i.id} className={i.selected ? 'is-picked' : undefined}>
                  <th scope="row">
                    {i.title} {i.selected && <Chip tone="mint">gekozen</Chip>}
                    <span className="muted small">{i.rejected ? `Valt af: ${i.rejected.toLowerCase()}` : i.angle}</span>
                  </th>
                  <td>
                    <strong>{i.total}</strong>
                  </td>
                  {SF_CRITERIA.map((k) => (
                    <td key={k}>{i.scores[k] ?? '–'}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Schaal 1 tot 5. Bij {SF_RISKS.map((k) => SF_CRITERION_LABELS[k].toLowerCase()).join(', ')} is 1 goed. Humor telt drie keer, nieuwsgierigheid en betrouwbaarheid dubbel. Een idee met een onzekere bron valt altijd af.{run.test ? '' : ' De scores zijn een inschatting van het taalmodel.'}</p>
    </details>
  );
}

/** What already does well on YouTube, around this subject or in general. Only patterns are used, nothing is copied. */
function Market({ title, m }: { title: string; m?: SfMarket }) {
  if (!m?.videos.length) return null;
  return (
    <details className="sf-ideas">
      <summary>
        {title} <Chip tone={m.origin === 'demo' ? 'amber' : 'mint'}>{m.origin === 'demo' ? 'DEMO DATA' : 'LIVE DATA'}</Chip>
      </summary>
      <ul className="plain-list">
        {m.videos.map((v) => (
          <li key={v.id}>
            <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noreferrer noopener">
              {v.title}
            </a>{' '}
            <span className="muted small">
              {v.channel}, {nl(v.views)} weergaven
            </span>
          </li>
        ))}
      </ul>
      <p className="small muted">Alleen om te zien wat werkt. Titels, beelden en teksten van anderen worden nooit overgenomen.</p>
    </details>
  );
}

const RENDER: Record<SfShort['render']['state'], string> = { waiting: 'Wacht op tekst en stem', needed: 'Wordt zo getekend', rendering: 'Video wordt gemaakt', done: 'Preview klaar', failed: 'Montage mislukt' };

export function Preview({ short }: { short: SfShort }) {
  const [urls, setUrls] = useState<{ video?: string; poster?: string }>({});
  const { assetId, posterId, state } = short.render;
  useEffect(() => {
    let on = true;
    setUrls({});
    if (state === 'done' && assetId) void Promise.all([api.videoAssetUrl(assetId), posterId ? api.videoAssetUrl(posterId) : undefined]).then(([video, poster]) => on && setUrls({ video, poster }), () => undefined);
    return () => {
      on = false;
    };
  }, [assetId, posterId, state]);
  if (urls.video) return <video className="sf-video" controls playsInline preload="metadata" src={urls.video} poster={urls.poster} aria-label={`Preview: ${short.titles[short.titleIndex]}`} />;
  return (
    <div className="sf-video sf-video--empty">
      <span>{RENDER[state]}</span>
    </div>
  );
}

function ShortCard({ run, short, n, active, progress, onOpen, onRetry, onDone }: { run: SfRun; short: SfShort; n: number; active: boolean; progress?: number; onOpen: () => void; onRetry: () => void; onDone: () => void }) {
  const review = useAction(api.sfReview);
  const bad = short.checks.filter((c) => c.state === 'fail').length;
  const warn = short.checks.filter((c) => c.state === 'warn').length;
  const ready = short.render.state === 'done';
  const decide = (d: SfShort['review']) => void review.run(run.id, short.id, d).then((r) => r && onDone());
  return (
    <article className={`sf-card ${active ? 'is-active' : ''}`} aria-label={`Short ${n}: ${short.titles[short.titleIndex]}`}>
      <Preview short={short} />
      {progress !== undefined && !ready && (
        <div className="fl-progress__bar" role="progressbar" aria-label={`Short ${n} tekenen`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ width: `${progress}%` }} />
        </div>
      )}
      <h3 className="sf-card__title">{short.titles[short.titleIndex]}</h3>
      <p className="sf-card__hook">{short.scenes[0]?.line}</p>
      <div className="sf-chips">
        {run.test && <Chip tone="amber">DEMO DATA</Chip>}
        <Chip tone={short.review === 'approved' ? 'mint' : short.review === 'rejected' ? 'rose' : 'neutral'}>{short.review === 'approved' ? 'goedgekeurd' : short.review === 'rejected' ? 'afgekeurd' : ready ? 'nog te keuren' : short.held ? (short.grip ? 'gestopt: verhaal te zwak' : 'wacht op jouw akkoord') : RENDER[short.render.state].toLowerCase()}</Chip>
        {ready && <Chip tone={bad ? 'rose' : warn ? 'amber' : 'mint'}>{bad ? `${bad} fout` : warn ? `${warn} let op` : 'controle in orde'}</Chip>}
      </div>
      <div className="sf-card__actions">
        <Button small aria-pressed={active} onClick={onOpen}>
          Bekijk en pas aan
        </Button>
        {ready && short.review !== 'approved' && (
          <Button small variant="primary" disabled={review.busy || bad > 0} onClick={() => decide('approved')}>
            Goedkeuren
          </Button>
        )}
        {ready && short.review === 'pending' && (
          <Button small disabled={review.busy} onClick={() => decide('rejected')}>
            Afkeuren
          </Button>
        )}
        {short.review !== 'pending' && (
          <Button small disabled={review.busy} onClick={() => decide('pending')}>
            Keuring terugzetten
          </Button>
        )}
      </div>
      {short.render.state === 'failed' && (
        <div>
          <p className="sf-warn small">{short.render.error}</p>
          <Button small onClick={onRetry}>
            Montage opnieuw
          </Button>
        </div>
      )}
      {review.error && <p className="sf-warn small">{review.error}</p>}
    </article>
  );
}

/** Draws the Shorts that need it, one at a time, while this page is open. */
function useDrawing(run: SfRun | undefined, reload: () => void) {
  const [progress, setProgress] = useState<{ id: string; pct: number }>();
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const busy = useRef(false);
  const handed = useRef(new Set<string>());
  const retryId = useRef<string>(undefined);
  const alive = useRef<AbortController>(undefined);
  useEffect(() => {
    const a = new AbortController();
    alive.current = a;
    return () => a.abort();
  }, [run?.id]);
  const key = (s: SfShort) => `${s.id}:${s.version}`;
  useEffect(() => {
    if (!run || run.status !== 'render' || busy.current || error) return;
    const next = run.shorts.find((s) => s.render.state === 'needed' || (s.render.state === 'failed' && s.id === retryId.current)) ?? run.shorts.find((s) => s.render.state === 'rendering' && !handed.current.has(key(s)));
    if (!next) return;
    const signal = alive.current!.signal;
    busy.current = true;
    retryId.current = undefined;
    setProgress({ id: next.id, pct: 0 });
    drawShort(run, next, (pct) => setProgress({ id: next.id, pct }), signal)
      .then(() => void handed.current.add(key(next)))
      .catch((e: unknown) => {
        // Another window is drawing, or the Short changed meanwhile: the next refresh tries again.
        if (!signal.aborted && !(e instanceof ApiError && e.status === 409)) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        busy.current = false;
        setProgress(undefined);
        if (!signal.aborted) reload();
      });
    // Every refresh of the order looks again whether something must be drawn.
  }, [run, error, retry, reload]);
  const again = useCallback((id?: string) => {
    retryId.current = id;
    setError(undefined);
    setRetry((n) => n + 1);
  }, []);
  return { progress, error, again };
}

function RunView({ id, onBack }: { id: string; onBack: () => void }) {
  const state = useApi(() => api.sfRun(id), [id], 2000);
  const run = state.data;
  const drawing = useDrawing(run, state.reload);
  const [open, setOpen] = useState<string>();
  const [note, setNote] = useState('');
  const act = useAction(api.sfAct);
  const connectors = useApi(() => api.sfConnectors(), []);
  const upload = connectors.data?.find((c) => c.id === 'upload');
  const remove = useAction(api.sfDelete);
  const [asking, setAsking] = useState<'all' | 'delete'>();
  const all = useCostly(
    (costOk, wish: string | undefined) => api.sfRedoAll(id, wish, costOk),
    () => {
      setOpen(undefined);
      setAsking(undefined);
      state.reload();
    },
  );
  if (!run) return state.error ? <ErrorState error={state.error} onRetry={state.reload} /> : <LoadingState label="Opdracht laden" />;
  const done = () => {
    setAsking(undefined);
    state.reload();
  };
  const chosen = run.shorts.find((s) => s.id === open);
  const approved = run.shorts.filter((s) => s.review === 'approved').length;
  return (
    <div className="stack">
      <div className="sf-head">
        <Button small onClick={onBack}>
          ← Alle opdrachten
        </Button>
        <p className="sf-head__order">{run.order}</p>
        <OriginBadge origin={run.origin} />
        {(run.status === 'running' || run.status === 'render') && (
          <Button small disabled={act.busy} onClick={() => void act.run(run.id, 'stop').then(done)}>
            Stop
          </Button>
        )}
      </div>
      <Steps run={run} />
      {run.status === 'clarify' && <Clarify run={run} onDone={done} />}
      {run.status === 'awaiting_approval' && <PlanCard run={run} onDone={done} />}
      {(run.status === 'stopped' || run.status === 'failed') && (
        <Panel title={run.status === 'stopped' ? 'Gestopt' : 'Dit lukte niet'}>
          <p>{run.error}</p>
          <div className="inline-actions">
            <Button variant="primary" disabled={act.busy || !!run.busy} onClick={() => void act.run(run.id, 'resume').then(done)}>
              Hervatten
            </Button>
            <span className="small muted">Wat klaar is, blijft bewaard.</span>
          </div>
        </Panel>
      )}
      {act.error && <ErrorState error={act.error} />}
      {run.status === 'render' && !drawing.error && <p className="small muted">Laat deze pagina open: je browser tekent de poppetjes, daarna maakt FFmpeg er een video van.</p>}
      {drawing.error && <ErrorState error={drawing.error} onRetry={() => drawing.again()} />}

      {run.shorts.length > 0 && (
        <>
          <div className="sf-cards">
            {run.shorts.map((s, i) => (
              <ShortCard key={s.id} run={run} short={s} n={i + 1} active={s.id === open} progress={drawing.progress?.id === s.id ? drawing.progress.pct : undefined} onRetry={() => drawing.again(s.id)} onOpen={() => setOpen(s.id === open ? undefined : s.id)} onDone={done} />
            ))}
          </div>
          <div className="sf-upload" role="note">
            <strong>
              {approved} van {run.shorts.length} goedgekeurd.
            </strong>{' '}
            {upload?.state === 'ready' ? 'Een goedgekeurde Short kun je klaarzetten voor YouTube.' : (upload?.detail ?? SF_UPLOAD_NOTE)} De video’s blijven lokaal staan. Er wordt niets vanzelf geüpload.
          </div>
          {chosen && <ShortDetail key={chosen.id} run={run} short={chosen} onDone={done} />}
          <div className="inline-actions">
            {asking === 'all' ? (
              <>
                <label className="sf-note">
                  <span className="small">Welke kant op? (mag leeg)</span>
                  <input className="ui-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
                </label>
                <Button variant="primary" disabled={all.busy} onClick={() => all.run(note || undefined)}>
                  Ja, alles opnieuw
                </Button>
                <Button onClick={() => setAsking(undefined)}>Annuleren</Button>
              </>
            ) : (
              <Button disabled={!!run.busy} onClick={() => setAsking('all')}>
                Alles opnieuw met een andere invalshoek
              </Button>
            )}
          </div>
          <CostQuestion action={all} />
          {all.error && <ErrorState error={all.error} />}
        </>
      )}
      <Ideas run={run} />
      <Market title={`Wat er al is op YouTube over “${run.market?.query}”`} m={run.market} />
      <Market title="Wat nu werkt bij geschiedenis-Shorts" m={run.trends} />
      <details className="sf-ideas">
        <summary>Logboek</summary>
        <ul className="sf-log small">
          {[...run.log].reverse().map((l, i) => (
            <li key={i}>
              <time dateTime={l.at}>{formatDate(l.at)}</time> {l.text}
            </li>
          ))}
        </ul>
        {asking === 'delete' ? (
          <div className="inline-actions">
            <span className="small">De opdracht met teksten verdwijnt. Gemaakte video’s blijven staan.</span>
            <Button small disabled={remove.busy} onClick={() => void remove.run(run.id).then((r) => r && onBack())}>
              Ja, verwijder
            </Button>
            <Button small onClick={() => setAsking(undefined)}>
              Annuleren
            </Button>
          </div>
        ) : (
          <Button small disabled={!!run.busy} onClick={() => setAsking('delete')}>
            Opdracht verwijderen
          </Button>
        )}
        {remove.error && <ErrorState error={remove.error} />}
      </details>
    </div>
  );
}

/** Short Factory: one order in, three vertical cartoon Shorts out, all waiting for your judgement. */
export function ShortFactory({ mode, navigate }: SectionProps) {
  const id = hashParts().path[1];
  const demo = mode === 'demo';
  const runs = useApi(() => api.sfRuns(), [id, mode], id ? undefined : 10_000);
  const connectors = useApi(() => api.sfConnectors(), [mode]);
  const [style, setStyle] = useState(false);
  return (
    <div className="stack">
      <SectionHeader title="Short Factory" intro="Eén opdracht, drie getekende geschiedenis-Shorts voor ChronoMischief TV. Jij keurt elke preview. Er wordt nooit iets automatisch geüpload of gepubliceerd." />
      {id ? (
        <RunView key={id} id={id} onBack={() => navigate('shorts')} />
      ) : (
        <>
          <ChannelStrip demo={demo} />
          <div className="sf-start">
            <OrderForm demo={demo} onCreated={(r) => navigate('shorts', r.id)} />
            <Panel title="Koppelingen" actions={<a className="small" href="#/settings">Instellen</a>}>{connectors.data ? <Connectors list={connectors.data} /> : connectors.error ? <ErrorState error={connectors.error} onRetry={connectors.reload} /> : <LoadingState />}</Panel>
          </div>
          {!demo && <Lessons />}
          <details className="sf-ideas" onToggle={(e) => e.currentTarget.open && setStyle(true)}>
            <summary>Style Bible van ChronoMischief TV</summary>
            {style && <StyleBibleEditor />}
          </details>
          <Panel title="Opdrachten">
            {runs.data?.length ? (
              <ul className="sf-runs">
                {runs.data.map((r) => (
                  <li key={r.id}>
                    <a href={`#/shorts/${encodeURIComponent(r.id)}`}>
                      <span className="sf-runs__order">{r.order}</span>
                      <Chip tone={RUN_STATUS[r.status].tone}>{RUN_STATUS[r.status].label}</Chip>
                      {r.test && <Chip tone="amber">DEMO DATA</Chip>}
                      <span className="muted small">{formatDate(r.createdAt)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : runs.error ? (
              <ErrorState error={runs.error} onRetry={runs.reload} />
            ) : runs.loading ? (
              <LoadingState />
            ) : (
              <EmptyState title="Nog geen opdrachten">Begin met een testopdracht: die is gratis.</EmptyState>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
