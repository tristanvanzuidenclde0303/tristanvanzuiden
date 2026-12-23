import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { REAL_ORDERS_OFF, SCREEN_KEEP_HOURS, SCREEN_MINUTES, SCREEN_MODES, SCREEN_MODE_LABELS, SCREEN_STYLES, SCREEN_UNREADABLE, SENSITIVE_LABELS, TRADING_DISCLAIMER, type ScreenAnswer, type ScreenMode, type ScreenOverview, type ScreenRead, type ScreenSession, type ScreenStyle } from '@sbos/types';
import { Button, Chip, ErrorState, Field, Panel, type Tone } from '@sbos/ui';
import type { SectionProps } from '../App';
import { ApiError, api } from '../api';
import { money, when } from '../company/labels';
import { SectionHeader } from '../components/common';
import { useAction, useApi } from '../useApi';
import { createVoiceProvider } from '../voice';
import { MAX_RECORDING_MS, setMicOpen, useMicOpen } from '../voice/activity';
import { JarvisButton } from '../voice/JarvisButton';
import { canCapture, captureNow, grab, mask, pauseCapture, startCapture, stopCapture, useCapture } from './capture';
import { ASK_EVENT, takeQuestion, useWake } from '../wake/wake';
import { TradingOverlay, type PaperPlan } from './TradingOverlay';
import './screen.css';

const APPS = ['TradingView', 'Tradovate', 'Browser', 'VS Code', 'Excel', 'Iets anders'];
const FIRST = ['Wat zie je op mijn scherm?', 'Leg deze foutmelding uit.', 'Maak hiervan een samenvatting.', 'Help mij met deze taak.'];
const MORE = ['Waarom denk je dat?', 'Welke informatie ontbreekt?', 'Wat moet ik nu doen?'];
const TRADE = 'Controleer of er volgens mijn strategie een mogelijke setup is.';
const SEEN_SETUP = 'sbos.screenSetup';
const HOURS: Record<number, string> = { 1: '1 uur', 24: '1 dag', 168: '1 week' };

/** The picture being looked at. It only exists in this tab and, for at most five minutes, in the memory of the local API. */
interface Shot {
  png: Blob;
  url: string;
  read: ScreenRead;
  sessionId: string;
  masked: boolean;
}
type Prepared = { text: string; run: () => Promise<unknown>; done: string };

export function ScreenCopilot({ mode, navigate }: SectionProps) {
  const cap = useCapture();
  const over = useApi(() => api.screen(), [cap.state, mode], 30_000);
  const [shot, setShotState] = useState<Shot>();
  const url = useRef<string>(undefined);
  const setShot = (s: Shot | undefined) => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = s?.url;
    setShotState(s);
  };
  useEffect(() => () => void (url.current && URL.revokeObjectURL(url.current)), []);
  const [question, setQuestion] = useState('');
  const [style, setStyle] = useState<ScreenStyle>('short');
  /** The question waits for your yes: the picture has not left this Mac. */
  const [waiting, setWaiting] = useState(false);
  const [answer, setAnswer] = useState<ScreenAnswer>();
  const [prepared, setPrepared] = useState<Prepared>();
  const [done, setDone] = useState<string>();

  const upload = async (sessionId: string, png: Blob, replaces?: string): Promise<Shot> => {
    const read = await api.screenRead(sessionId, png, replaces);
    const next = { png, url: URL.createObjectURL(png), read, sessionId, masked: !!replaces };
    // Stopped or paused in the meantime: then this picture is not shown either.
    if (!replaces && sessionId === captureNow().session?.id && captureNow().state === 'paused') throw new Error('Meekijken staat op pauze.');
    setShot(next);
    return next;
  };
  const look = useAction(async (session?: ScreenSession) => {
    const s = session ?? cap.session;
    if (!s) throw new Error('Zet Screen Copilot eerst aan.');
    setWaiting(false);
    const png = await grab();
    // One screenshot means one: stop sharing before anything else happens with it.
    if (s.mode === 'shot') await stopCapture(undefined, true);
    const next = await upload(s.id, png);
    over.reload();
    return next;
  });
  const start = async (m: ScreenMode, app: string | undefined, minutes: number | null, unlimited: boolean) => {
    setShot(undefined);
    setAnswer(undefined);
    setWaiting(false);
    const s = await startCapture(m, app, minutes, unlimited);
    if (!s) return;
    localStorage.setItem(SEEN_SETUP, '1');
    await look.run(s);
  };
  // Stopped or paused: the picture on this page goes too.
  useEffect(() => {
    if (cap.state === 'paused' || (cap.state === 'off' && cap.error)) {
      setShot(undefined);
      setWaiting(false);
    }
  }, [cap.state, cap.error]);

  const prepare = async () => {
    setDone(undefined);
    // A running session looks again for every question; one screenshot stays the same picture.
    const s = cap.state === 'on' ? await look.run(undefined) : shot;
    if (s) setWaiting(true);
  };
  // A question after "Hey Jarvis". It looks again only when you are already sharing, and sending still needs your click.
  const spoken = useRef(prepare);
  spoken.current = prepare;
  useEffect(() => {
    const on = () => {
      const q = takeQuestion();
      if (!q) return;
      setQuestion(q);
      if (captureNow().state === 'on') void spoken.current();
    };
    on();
    window.addEventListener(ASK_EVENT, on);
    return () => window.removeEventListener(ASK_EVENT, on);
  }, []);
  const wake = useWake();
  const cover = useAction(async () => {
    if (!shot) return;
    await upload(shot.sessionId, await mask(shot.png, shot.read.findings.flatMap((f) => f.boxes)), shot.read.imageId);
  });
  const send = useAction(async () => {
    if (!shot) return;
    const a = await api.screenAsk({ sessionId: shot.sessionId, imageId: shot.read.imageId, question, style, consent: shot.read.findings.length ? 'once' : 'clean' }).catch((e: unknown) => {
      // You said no to the costs: that is not an error.
      if (e instanceof ApiError && e.status === 428) return undefined;
      throw e;
    });
    if (!a) return setWaiting(false);
    setAnswer(a);
    setWaiting(false);
    setPrepared(undefined);
    // The API has forgotten this picture now, so this page does too.
    setShot(undefined);
    over.reload();
  });
  const act = useAction(async (p: Prepared) => {
    await p.run();
    setPrepared(undefined);
    setDone(p.done);
  });

  const live = cap.state === 'on' || cap.state === 'paused';
  const sensitive = !!shot?.read.findings.length;
  const trading = shot?.read.trading || cap.session?.app === 'TradingView' || cap.session?.app === 'Tradovate' || !!answer?.trading;
  const error = look.error ?? cover.error ?? send.error;
  const status: [string, Tone] = cap.state === 'asking' ? ['Wacht op toestemming', 'amber'] : error ? ['Fout', 'rose'] : sensitive ? ['Gevoelige informatie gevonden', 'amber'] : cap.state === 'paused' ? ['Gepauzeerd', 'amber'] : waiting ? ['Wacht op toestemming', 'amber'] : live ? [answer ? 'Geanalyseerd' : 'Actief', 'mint'] : answer ? ['Geanalyseerd', 'mint'] : ['Uit', 'neutral'];
  const session = over.data?.sessions.find((s) => s.id === (cap.session?.id ?? shot?.sessionId)) ?? cap.session;
  const paper = (p: PaperPlan) =>
    setPrepared({
      text: `Paper trade met oefengeld: ${p.market}, instap ${p.entry}, stop ${p.stop}, doel ${p.target}, aantal ${p.quantity}. ${REAL_ORDERS_OFF}`,
      done: 'De paper trade staat in Trading Lab.',
      run: () =>
        api.createTrade({ kind: 'paper', instrument: p.market, direction: p.stop < p.entry ? 'long' : 'short', strategy: 'ICT, via Screen Copilot', entryPrice: p.entry, quantity: p.quantity, stopPrice: p.stop, targetPrice: p.target, hypothesis: { statement: 'Alle vaste ICT-regels klopten op dit moment.', assumptions: [], invalidation: `Koers raakt ${p.stop}.`, outcome: 'open' } }),
    });

  return (
    <div className="stack">
      <SectionHeader title="Screen Copilot" intro="Kijkt mee met een venster dat jij kiest en legt uit wat er staat. Hij klikt, typt en verstuurt nooit iets." />
      <Panel className="screen-now" title="Huidige status" actions={<Chip tone={status[1]}>{status[0]}</Chip>}>
        <dl className="screen-facts">
          <Fact k="Screen Copilot" v={live ? (cap.state === 'paused' ? 'gepauzeerd' : 'actief') : 'uit'} />
          <Fact k="Schermanalyse" v={look.busy ? 'leest op je Mac' : send.busy ? 'Claude kijkt' : waiting ? 'wacht op jou' : 'rust'} />
          <Fact k="Tradingmodus" v="alleen analyse" />
          <Fact k="Echte orders" v="uitgeschakeld" />
          <Fact k="Kosten vandaag" v={money(over.data?.costTodayUsd ?? 0)} />
          {live && <Fact k="Stopt vanzelf" v={<Left until={cap.session?.endsAt} />} />}
        </dl>
        {live ? (
          <div className="screen-row">
            <span className="muted">
              {SCREEN_MODE_LABELS[cap.session!.mode].name}
              {cap.session!.app ? `: ${cap.session!.app}` : ''}
              {cap.surface === 'monitor' ? ' (je hele scherm)' : ''}
            </span>
            <span className="screen-row__end">
              <Button small onClick={() => void pauseCapture(cap.state === 'on')}>
                {cap.state === 'on' ? 'Pauzeer meekijken' : 'Ga verder met kijken'}
              </Button>
              <Button small variant="danger" onClick={() => void stopCapture('Door jou gestopt.')}>
                Stop Screen Copilot
              </Button>
            </span>
          </div>
        ) : (
          <StartForm busy={cap.state === 'asking' || look.busy} onStart={(m, a, min, u) => void start(m, a, min, u)} />
        )}
        {cap.error && (
          <p className="screen-note" role="status">
            {cap.error}
          </p>
        )}
        <Permission />
      </Panel>

      <div className="screen-cols">
        <Panel title="Wat ziet de Copilot?" actions={live && <Button small disabled={cap.state !== 'on' || look.busy} onClick={() => void look.run(undefined)}>Analyseer scherm</Button>}>
          {look.busy ? (
            <p className="muted" role="status">
              Tekst lezen op je Mac. De eerste keer kan dat een minuut duren.
            </p>
          ) : shot ? (
            <Seen shot={shot} canKeep={!sensitive && mode === 'live'} onKept={over.reload} />
          ) : (
            <p className="muted">{live ? 'Er is nu geen beeld. Bij elke vraag kijkt de Copilot opnieuw.' : 'Niets. Er wordt niet meegekeken.'}</p>
          )}
          {trading && <TradingOverlay app={shot?.read.app ?? cap.session?.app} market={shot?.read.market} answer={answer?.trading ? answer : undefined} onPaper={paper} onAsk={() => setQuestion(TRADE)} />}
        </Panel>

        <Panel title="Mijn vraag">
          <form
            className="screen-ask"
            onSubmit={(e) => {
              e.preventDefault();
              void prepare();
            }}
          >
            <Field label="Wat wil je weten?">{(id) => <textarea id={id} className="ui-input" rows={3} maxLength={1000} value={question} onChange={(e) => setQuestion(e.target.value)} />}</Field>
            <div className="screen-chips">
              {[...(answer ? MORE : FIRST), ...(trading ? [TRADE] : [])].map((q) => (
                <button key={q} type="button" className="chip-btn" onClick={() => setQuestion(q)}>
                  {q}
                </button>
              ))}
            </div>
            <div className="screen-row">
              <label className="small">
                Uitleg{' '}
                <select className="ui-input ui-input--inline" value={style} onChange={(e) => setStyle(e.target.value as ScreenStyle)}>
                  {Object.entries(SCREEN_STYLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <span className="screen-row__end">
                <Speak mode={mode ?? 'demo'} onText={setQuestion} />
                <Button type="submit" variant="primary" disabled={!question.trim() || look.busy || send.busy || (cap.state !== 'on' && !shot)}>
                  Vraag aan Copilot
                </Button>
              </span>
            </div>
          </form>
          <p className="small muted">
            {wake.phase === 'off' ? (
              <>
                Liever praten? <a href="#/settings">Zet “Hey Jarvis” aan</a>.
              </>
            ) : cap.state === 'on' || shot ? (
              'Je kunt ook “Hey Jarvis” zeggen, met je vraag erachter.'
            ) : (
              'Kies eerst een venster. Daarna kun je “Hey Jarvis” zeggen, met je vraag erachter.'
            )}
          </p>
          {waiting && shot && (
            <Consent
              shot={shot}
              left={<Left until={session?.endsAt} />}
              busy={cover.busy || send.busy}
              onMask={() => void cover.run()}
              onSend={() => void send.run()}
              onCancel={() => setWaiting(false)}
            />
          )}
          {error && <ErrorState error={error} />}
        </Panel>
      </div>

      {answer && (
        <Panel title="Antwoord en uitleg" actions={<JarvisButton text={answer.answer} language="nl" label="Lees voor" />}>
          <p className="small muted">{answer.question}</p>
          <p className="screen-answer">{answer.answer}</p>
          {answer.points.length > 0 && (
            <ul className="screen-points">
              {answer.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {answer.unreadable && <p className="screen-note">{answer.unreadable}</p>}
          {answer.trading && (
            <div className="screen-verdict" id="screen-uitleg">
              <p>{answer.trading.setup}</p>
              {answer.trading.risks.length > 0 && (
                <>
                  <h3>Risico’s</h3>
                  <ul className="screen-points">
                    {answer.trading.risks.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </>
              )}
              <p>
                <strong>{answer.trading.status}</strong>
              </p>
              <p className="small muted">{TRADING_DISCLAIMER}</p>
            </div>
          )}
          <p className="small muted">
            {answer.demo ? 'DEMO DATA' : `Extern antwoord van ${answer.model}, kosten ${money(answer.costUsd)}. Het beeld is gewist.`}
          </p>
        </Panel>
      )}

      {(answer?.next || prepared || done) && (
        <Panel title="Volgende actie">
          {answer?.next && <p>{answer.next}</p>}
          {prepared ? (
            <div className="screen-consent" role="group" aria-label="Actie bevestigen">
              <p>
                <strong>Ik heb een actie voorbereid. Wil je dat ik deze uitvoer?</strong>
              </p>
              <p>{prepared.text}</p>
              <div className="screen-row__end">
                <Button variant="approve" disabled={act.busy} onClick={() => void act.run(prepared)}>
                  Uitvoeren
                </Button>
                <Button onClick={() => setPrepared(undefined)}>Annuleren</Button>
              </div>
            </div>
          ) : (
            answer?.next && (
              <Button small onClick={() => setPrepared({ text: `Taak in je Second Brain: "${answer.next}"`, done: 'De taak staat in je Second Brain.', run: () => api.createEntity({ kind: 'task', title: answer.next!.slice(0, 300) }) })}>
                Zet als taak klaar
              </Button>
            )
          )}
          {act.error && <ErrorState error={act.error} />}
          {done && <p role="status">{done}</p>}
        </Panel>
      )}

      {over.error && !over.data && <ErrorState error={over.error} onRetry={over.reload} />}
      {over.data && <Details data={over.data} reload={over.reload} openCosts={() => navigate('costs')} />}
    </div>
  );
}

const Fact = ({ k, v }: { k: string; v: ReactNode }) => (
  <div>
    <dt>{k}</dt>
    <dd>{v}</dd>
  </div>
);

function Left({ until }: { until?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 10_000);
    return () => window.clearInterval(t);
  }, []);
  if (!until) return <>geen tijdslimiet</>;
  const min = Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 60_000));
  return <>over {min} min</>;
}

function StartForm({ busy, onStart }: { busy: boolean; onStart: (mode: ScreenMode, app: string | undefined, minutes: number | null, unlimited: boolean) => void }) {
  const [mode, setMode] = useState<ScreenMode>('shot');
  const [app, setApp] = useState('TradingView');
  const [minutes, setMinutes] = useState<number | null>(15);
  const [sure, setSure] = useState(false);
  if (!canCapture()) return <p className="screen-note">Dit apparaat of deze browser kan geen scherm delen. Open het dashboard op je Mac in Safari of Chrome.</p>;
  return (
    <form
      className="screen-start"
      onSubmit={(e) => {
        e.preventDefault();
        onStart(mode, mode === 'focus' && app !== 'Iets anders' ? app : undefined, mode === 'shot' ? 15 : minutes, sure);
      }}
    >
      <fieldset className="screen-modes">
        <legend className="ui-field__label">Hoe wil je laten meekijken?</legend>
        {SCREEN_MODES.map((m) => (
          <label key={m} className={mode === m ? 'is-chosen' : ''}>
            <input type="radio" name="screen-mode" checked={mode === m} onChange={() => setMode(m)} />
            <span>
              <strong>{SCREEN_MODE_LABELS[m].name}</strong>
              <small className="muted">{SCREEN_MODE_LABELS[m].detail}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="screen-row">
        {mode === 'focus' && (
          <label className="small">
            App{' '}
            <select className="ui-input ui-input--inline" value={app} onChange={(e) => setApp(e.target.value)}>
              {APPS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
        )}
        {mode !== 'shot' && (
          <label className="small">
            Stopt na{' '}
            <select className="ui-input ui-input--inline" value={minutes ?? 'none'} onChange={(e) => setMinutes(e.target.value === 'none' ? null : Number(e.target.value))}>
              {SCREEN_MINUTES.map((m) => (
                <option key={m} value={m}>
                  {m} minuten
                </option>
              ))}
              <option value="none">Geen tijdslimiet</option>
            </select>
          </label>
        )}
        <span className="screen-row__end">
          <Button type="submit" variant="primary" disabled={busy || (mode !== 'shot' && minutes === null && !sure)}>
            {busy ? 'Kies een venster' : mode === 'shot' ? 'Maak één screenshot' : 'Start meekijken'}
          </Button>
        </span>
      </div>
      {mode !== 'shot' && minutes === null && (
        <label className="small">
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> Ja, blijf meekijken tot ik zelf stop.
        </label>
      )}
    </form>
  );
}

function Permission() {
  const browser = /Chrome\//.test(navigator.userAgent) ? 'Google Chrome' : 'Safari';
  return (
    <details className="screen-permission" open={!localStorage.getItem(SEEN_SETUP) || undefined}>
      <summary>Toestemming op je Mac</summary>
      <ol>
        <li>
          Er is één recht nodig: <strong>schermopname</strong>, voor {browser}. Je browser laat je daarna elke keer zelf kiezen welk venster je deelt. Toegankelijkheid, toetsaanslagen en geluid zijn niet nodig.
        </li>
        <li>
          Vraagt macOS erom? Open Systeeminstellingen, dan Privacy en beveiliging, dan het onderdeel over schermopname (vaak “Scherm- en systeemaudio-opname”), en zet {browser} aan. Sluit {browser} daarna en open hem opnieuw.
        </li>
        <li>Intrekken doe je op dezelfde plek: zet {browser} weer uit.</li>
        <li>Testen: kies hierboven “Eén screenshot”. Je ziet het beeld dan terug, en het blijft op je Mac.</li>
      </ol>
      <p className="small muted">
        Meteen stoppen: <kbd>Shift</kbd> + <kbd>Esc</kbd> als het dashboard voor je staat. In een andere app stop je via het deel-icoon in de menubalk van je Mac.
      </p>
    </details>
  );
}

function Seen({ shot, canKeep, onKept }: { shot: Shot; canKeep: boolean; onKept: () => void }) {
  const { read } = shot;
  const [hours, setHours] = useState<number>(SCREEN_KEEP_HOURS[0]);
  const [kept, setKept] = useState(false);
  const keep = useAction(async () => (await api.screenKeep(shot.sessionId, read.imageId, hours), setKept(true), onKept()));
  return (
    <div className="screen-seen">
      <figure>
        <img src={shot.url} alt="Het gekozen schermbeeld" />
        {read.findings.flatMap((f) => f.boxes).map((b, i) => (
          <span key={i} className="screen-box" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }} />
        ))}
      </figure>
      <p>
        {read.app ? `App: ${read.app}. ` : 'App niet herkend. '}
        {read.lines.length} {read.lines.length === 1 ? 'tekstregel' : 'tekstregels'} gelezen op je Mac, kosten €0,00.
        {shot.masked && ' De gevoelige delen zijn zwart gemaakt.'}
      </p>
      {read.unclear && <p className="screen-note">{SCREEN_UNREADABLE}</p>}
      {read.lines.length > 0 && (
        <details>
          <summary>Gelezen tekst</summary>
          <pre className="screen-text">{read.lines.map((l) => l.text).join('\n')}</pre>
        </details>
      )}
      {canKeep && (
        <details>
          <summary>Beeld bewaren</summary>
          {kept ? (
            <p role="status">Bewaard voor {HOURS[hours]}. Daarna wist de app het vanzelf. Eerder wissen kan onder Technische details.</p>
          ) : (
            <div className="screen-row">
              <label className="small">
                Bewaar op deze Mac{' '}
                <select className="ui-input ui-input--inline" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                  {SCREEN_KEEP_HOURS.map((h) => (
                    <option key={h} value={h}>
                      {HOURS[h]}
                    </option>
                  ))}
                </select>
              </label>
              <Button small disabled={keep.busy} onClick={() => void keep.run()}>
                Bewaar beeld
              </Button>
            </div>
          )}
          {keep.error && <ErrorState error={keep.error} />}
        </details>
      )}
    </div>
  );
}

function Consent({ shot, left, busy, onMask, onSend, onCancel }: { shot: Shot; left: ReactNode; busy: boolean; onMask: () => void; onSend: () => void; onCancel: () => void }) {
  const { findings } = shot.read;
  const maskable = findings.some((f) => f.boxes.length);
  return (
    <div className="screen-consent" role="group" aria-label="Beeld versturen">
      {findings.length > 0 ? (
        <>
          <p>
            <strong>Dit schermbeeld bevat mogelijk gevoelige informatie. Wat wil je doen?</strong>
          </p>
          <p>
            Gevonden: {findings.map((f) => SENSITIVE_LABELS[f.kind]).join(', ')}.
            {findings.some((f) => f.kind === 'message') && ' Een venster met berichten kan ik niet betrouwbaar afdekken. Annuleren is dan het veiligst.'}
          </p>
        </>
      ) : (
        <p>
          <strong>Dit beeld gaat naar Claude, een externe AI-dienst.</strong> De controle vond geen gevoelige gegevens, maar kan iets missen. Kijk zelf ook naar het beeld.
        </p>
      )}
      <p className="small muted">Je ziet eerst de verwachte en maximale kosten. Sessie stopt: {left}.</p>
      <div className="screen-row__end">
        {maskable && (
          <Button variant="primary" disabled={busy} onClick={onMask}>
            Gevoelige delen maskeren
          </Button>
        )}
        <Button variant={findings.length ? 'danger' : 'primary'} disabled={busy} onClick={onSend}>
          Eenmalig versturen
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Annuleren
        </Button>
      </div>
    </div>
  );
}

/** Press once to talk, press again to stop. The text lands in the box; you send it yourself. */
function Speak({ mode, onText }: { mode: 'demo' | 'live'; onText: (t: string) => void }) {
  const voice = useMemo(() => createVoiceProvider(undefined, mode), [mode]);
  const open = useMicOpen();
  const mine = useRef(false);
  const timer = useRef<number>(undefined);
  const [error, setError] = useState<string>();
  const end = () => {
    window.clearTimeout(timer.current);
    if (mine.current) setMicOpen(false);
    mine.current = false;
  };
  useEffect(
    () => () => {
      if (mine.current) voice?.stopListening();
      end();
    },
    [voice],
  );
  if (!voice?.isSupported()) return null;
  const press = async () => {
    if (mine.current) return voice.stopListening();
    setError(undefined);
    try {
      if ((await voice.prepare?.()) === 'granted_now') return setError('De microfoon mag nu. Druk nog een keer.');
      mine.current = true;
      setMicOpen(true);
      timer.current = window.setTimeout(() => voice.stopListening(), MAX_RECORDING_MS);
      voice.startListening({ onPartial: onText, onFinal: (t) => (end(), onText(t)), onError: (m) => (end(), setError(m)) });
    } catch (e) {
      end();
      setError((e as Error).message);
    }
  };
  return (
    <>
      <Button aria-pressed={open && mine.current} onClick={() => void press()} title={voice.privacyNote}>
        {open && mine.current ? 'Klaar met praten' : 'Praat'}
      </Button>
      {error && (
        <span className="small" role="alert">
          {error}
        </span>
      )}
    </>
  );
}

function Details({ data, reload, openCosts }: { data: ScreenOverview; reload: () => void; openCosts: () => void }) {
  const act = useAction(async (fn: () => Promise<unknown>) => (await fn(), reload()));
  const long = (s: ScreenSession) => `${Math.max(1, Math.round((Date.parse(s.endedAt ?? new Date().toISOString()) - Date.parse(s.startedAt)) / 60_000))} min`;
  return (
    <details className="screen-details">
      <summary>Technische details</summary>
      <h3>Agents</h3>
      <ul className="screen-agents">
        {data.agents.map((a) => (
          <li key={a.name}>
            <details>
              <summary>
                <span>{a.name}</span>
                <span className="small muted">{a.status}</span>
              </summary>
              <p className="small">{a.role}.</p>
              <p className="small muted">
                Via {a.connector}. Laatste activiteit: {when(a.lastAt)}. Kosten vandaag: {money(a.costTodayUsd)}.
              </p>
            </details>
          </li>
        ))}
      </ul>
      <h3>Sessies</h3>
      {data.sessions.length === 0 && <p className="muted">Nog geen sessies.</p>}
      <ul className="screen-sessions">
        {data.sessions.map((s) => (
          <li key={s.id}>
            <details>
              <summary>
                <span>
                  {when(s.startedAt)}, {SCREEN_MODE_LABELS[s.mode].name}
                  {s.app ? `, ${s.app}` : ''}
                </span>
                <span className="small muted">
                  {long(s)}, {money(s.costUsd)}
                </span>
              </summary>
              <p className="small muted">
                Einde: {s.endedAt ? `${when(s.endedAt)}. ${s.endReason ?? ''}` : 'loopt nog.'} Screenshots: {s.shots}. Via: {s.connector}. Beelden: {s.images}
                {s.kept ? ` tot ${when(s.kept.until)}` : ''}.
              </p>
              {s.answers.map((a) => (
                <p key={a.id} className="small">
                  <strong>{a.question}</strong>
                  <br />
                  {a.answer}
                </p>
              ))}
              <div className="screen-row__end">
                {s.kept && (
                  <>
                    <Button small onClick={() => void act.run(() => api.screenPicture(s.id))}>
                      Bekijk beeld
                    </Button>
                    <Button small variant="danger" onClick={() => void act.run(() => api.screenForget(s.id))}>
                      Wis beeld
                    </Button>
                  </>
                )}
                <Button small variant="danger" disabled={!s.endedAt || act.busy} onClick={() => window.confirm('Deze sessie met vragen en antwoorden wissen? Dit kan niet terug.') && void act.run(() => api.screenDelete(s.id))}>
                  Wis sessie
                </Button>
              </div>
            </details>
          </li>
        ))}
      </ul>
      {act.error && <ErrorState error={act.error} />}
      <button type="button" className="link-btn small" onClick={openCosts}>
        Alle kosten en limieten
      </button>
    </details>
  );
}
