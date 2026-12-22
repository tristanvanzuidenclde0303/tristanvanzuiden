import type { AppMode } from '@sbos/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { speechIsUnclear, type CommandRun, type DataOrigin, type VoiceState, type VoiceTurn } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, OriginBadge, RiskBadge } from '@sbos/ui';
import { api } from '../api';
import { useApi } from '../useApi';
import { createVoiceProvider, type VoiceProvider } from './index';
import { MAX_RECORDING_MS, setMicOpen } from './activity';
import { JarvisButton } from './JarvisButton';
import { JarvisSetup, MicIcon } from './JarvisSetup';
import { CHAT_OK_USD, setJarvis, speakJarvis, spokenLanguage, stopVoice, unlockSound, useJarvis } from './jarvis';

const STATE_LABEL: Record<VoiceState, string> = {
  idle: 'Klaar',
  preparing: 'Microfoon controleren',
  recording: 'Opname loopt',
  transcribing: 'Transcriberen',
  review: 'Controleer de tekst',
  thinking: 'Verwerken',
  speaking: 'Voorlezen',
  error: 'Fout',
};

interface PushToTalkProps {
  provider?: VoiceProvider;
  mode?: AppMode;
  onCommandDone?: () => void;
  /** Compact layout for the home page's command bar: settings, privacy and history fold away. */
  compact?: boolean;
  /** Told when listening or thinking starts and stops (the home page's brain shows it). */
  onBusyChange?: (busy: boolean) => void;
  /** A typed question for Jarvis; a new id asks it. */
  typed?: { id: string; text: string };
}

export function PushToTalk({ provider: injected, mode = 'demo', onCommandDone, compact, onBusyChange, typed }: PushToTalkProps) {
  const jarvis = useJarvis();
  // Switching Jarvis on also chooses real speech, so look again then.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chosen = useMemo(() => injected ?? createVoiceProvider(undefined, mode), [injected, mode, jarvis]);
  if (compact && mode === 'live' && (!chosen || !jarvis)) return <JarvisSetup />;
  if (!chosen && compact) {
    return (
      <div className="ptt-off ptt-off--compact" role="note">
        <button type="button" className="ptt__mic" disabled aria-describedby="ptt-off-text" aria-label="Push-to-talk (staat uit)">
          <MicIcon />
        </button>
        <span id="ptt-off-text" className="muted small">
          Spraak staat uit. In Live Mode werkt alleen echte spraakherkenning: zet die aan onder <a href="#/settings">Settings → Spraak</a>.
        </span>
      </div>
    );
  }
  if (!chosen) {
    return (
      <p className="ptt-off muted" role="note">
        Spraak staat uit. In Live Mode werkt alleen echte spraakherkenning: zet die aan onder Settings → Spraak.
      </p>
    );
  }
  return <PushToTalkInner provider={chosen} onCommandDone={onCommandDone} compact={compact} onBusyChange={onBusyChange} typed={typed} />;
}

const READ_KEY = 'sbos.voiceReadAloud';
const KEEP_KEY = 'sbos.voiceKeepHistory';
const pref = (key: string, fallback: boolean) => {
  const v = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  return v === null ? fallback : v === '1';
};

function PushToTalkInner({ provider, onCommandDone, compact, onBusyChange, typed }: Omit<PushToTalkProps, 'mode' | 'provider'> & { provider: VoiceProvider }) {
  const [state, setState] = useState<VoiceState>('idle');
  /** Jarvis answers aloud and also answers ordinary questions. Never in Demo Mode. */
  const jarvis = useJarvis() && !provider.demo;
  const talk = useRef<{ you: string; jarvis: string }[]>([]);
  useEffect(() => {
    onBusyChange?.(state !== 'idle' && state !== 'review');
  }, [state, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  const [partial, setPartial] = useState('');
  /** What the recognition heard, and the text you may edit before confirming. */
  const [heard, setHeard] = useState<{ text: string; confidence?: number }>();
  const [transcript, setTranscript] = useState('');
  const [checked, setChecked] = useState(false);
  const [reply, setReply] = useState<{ text: string; origin: DataOrigin } | null>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [readAloud, setReadAloudState] = useState(() => pref(READ_KEY, !provider.demo));
  const [keepHistory, setKeepHistoryState] = useState(() => pref(KEEP_KEY, true));
  const setReadAloud = (v: boolean) => (localStorage.setItem(READ_KEY, v ? '1' : '0'), setReadAloudState(v));
  const setKeepHistory = (v: boolean) => (localStorage.setItem(KEEP_KEY, v ? '1' : '0'), setKeepHistoryState(v));
  const history = useApi(() => api.voiceTurns(), []);
  const recording = useRef(false);
  /** The button is held down right now (pointer or key). */
  const pressed = useRef(false);
  const maxTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const micButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const runButton = useRef<HTMLButtonElement>(null);
  /** A plan that writes something: waits for "Uitvoeren". */
  const [pending, setPending] = useState<CommandRun>();

  // Move keyboard focus to the next step once it is on screen.
  useEffect(() => {
    if (state === 'review') editor.current?.focus();
  }, [state]);
  useEffect(() => {
    if (pending) runButton.current?.focus();
  }, [pending]);

  const edited = !!heard && transcript.trim() !== heard.text.trim();
  const unclear = !!heard && speechIsUnclear(transcript, { confidence: heard.confidence, edited, checked: false });

  const micClosed = useCallback(() => {
    recording.current = false;
    clearTimeout(maxTimer.current);
    setMicOpen(false);
  }, []);

  const say = useCallback(
    (text: string) => {
      setState('speaking');
      const done = () => setState((s) => (s === 'speaking' ? 'idle' : s));
      if (!jarvis) return provider.speak(text, done);
      speakJarvis(text).then(done, (e: Error) => {
        // Limit reached or no connection: the free voice of your browser takes over.
        setNotice(`Jarvis kon niet praten, dus je hoort de gewone stem. ${e.message}`);
        provider.speak(text, done);
      });
    },
    [provider, jarvis],
  );

  const finish = useCallback(
    async (text: string, res: { run?: CommandRun; reply: string; origin?: DataOrigin }) => {
      const origin: DataOrigin = provider.demo ? 'demo' : (res.origin ?? res.run?.result?.origin ?? 'user');
      setReply({ text: res.reply, origin });
      // Only the text is kept, never audio; and only when you keep history on.
      if (keepHistory) {
        await api.saveVoiceTurn({ transcript: text, response: res.reply, responseOrigin: origin });
        history.reload();
      }
      onCommandDone?.();
      // Keyboard users land back on the microphone, ready for the next press.
      setTimeout(() => micButton.current?.focus(), 0);
      if (readAloud || jarvis) say(res.reply);
      else setState('idle');
    },
    [provider, readAloud, jarvis, keepHistory, history, onCommandDone, say],
  );

  const send = useCallback(
    async (text: string, just?: { confidence?: number }, isTyped = false) => {
      const clean = text.trim();
      if (!clean) return;
      setTranscript(clean);
      setPartial('');
      setPending(undefined);
      setState('thinking');
      try {
        const speech = just ? { confidence: just.confidence, edited: false, checked: false } : heard && !isTyped ? { confidence: heard.confidence, edited: clean !== heard.text.trim(), checked } : undefined;
        // A typed question was already recognised as one; what you say is looked at first.
        const res = isTyped ? undefined : await api.command(clean, provider.demo, speech, jarvis || undefined);
        setHeard(undefined);
        if (!res || (jarvis && res.run.chat)) {
          const answer = await api.chat(clean, spokenLanguage(), talk.current, CHAT_OK_USD);
          talk.current = [...talk.current, { you: clean.slice(0, 500), jarvis: answer.reply.slice(0, 500) }].slice(-4);
          await finish(clean, answer);
          return;
        }
        if (res.needsConfirmation) {
          setPending(res.run);
          if (jarvis) say(`Ik heb een plan klaar: ${res.run.intent.label}. Klik op Uitvoeren als het klopt.`);
          else setState('idle');
          return;
        }
        await finish(clean, res);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setState('error');
      }
    },
    [provider, finish, heard, checked, jarvis, say],
  );
  const lastTyped = useRef<string>(undefined);
  useEffect(() => {
    if (!typed || typed.id === lastTyped.current) return;
    lastTyped.current = typed.id;
    setError(undefined);
    setNotice(undefined);
    setReply(null);
    void send(typed.text, undefined, true);
  }, [typed, send]);

  /** Recording ended: show what was heard. Nothing is sent until you confirm. */
  const handleFinal = useCallback(
    (text: string, info?: { confidence?: number }) => {
      micClosed();
      setPartial('');
      // With Jarvis on, a clear sentence is answered at once. Anything that writes still waits for "Uitvoeren".
      if (jarvis && !speechIsUnclear(text, { confidence: info?.confidence, edited: false, checked: false })) {
        void send(text, { confidence: info?.confidence });
        return;
      }
      setHeard({ text, confidence: info?.confidence });
      setTranscript(text);
      setChecked(false);
      setState('review');
    },
    [micClosed, jarvis, send],
  );

  const reset = useCallback(() => {
    setHeard(undefined);
    setTranscript('');
    setPartial('');
    setChecked(false);
    setPending(undefined);
  }, []);

  const confirmPlan = useCallback(async () => {
    if (!pending) return;
    const run = pending;
    setPending(undefined);
    setState('thinking');
    try {
      await finish(transcript, await api.executeRun(run.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState('error');
    }
  }, [pending, transcript, finish]);

  const beginListening = useCallback(() => {
    recording.current = true;
    if (!provider.demo) setMicOpen(true);
    setState('recording');
    provider.startListening({
      onPartial: setPartial,
      onFinal: handleFinal,
      onError: (msg) => {
        micClosed();
        setError(msg);
        setState('error');
      },
    });
    // Never leave the microphone open: one press lasts at most a minute.
    maxTimer.current = setTimeout(() => {
      if (!recording.current) return;
      setNotice(`Opname automatisch gestopt na ${MAX_RECORDING_MS / 1000} seconden.`);
      setState('transcribing');
      provider.stopListening();
    }, MAX_RECORDING_MS);
  }, [provider, handleFinal, micClosed]);

  const start = useCallback(async () => {
    if (recording.current || state === 'preparing') return;
    pressed.current = true;
    if (!provider.isSupported()) {
      setError('Spraakherkenning werkt niet in deze browser. Gebruik Chrome op macOS (of Edge/Safari), of typ je opdracht.');
      setState('error');
      return;
    }
    unlockSound();
    stopVoice();
    provider.stopSpeaking();
    setError(undefined);
    setNotice(undefined);
    setReply(null);
    reset();
    if (provider.prepare) {
      setState('preparing');
      try {
        const ready = await provider.prepare();
        if (ready === 'granted_now') {
          setNotice('Microfoon toegestaan. Houd de knop nu opnieuw ingedrukt om te praten.');
          setState('idle');
          return;
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setState('error');
        return;
      }
      // Released while the check ran: do not open the microphone.
      if (!pressed.current) {
        setState('idle');
        return;
      }
    }
    beginListening();
  }, [provider, state, reset, beginListening]);

  const release = useCallback(() => {
    pressed.current = false;
    if (!recording.current) return;
    setState('transcribing');
    provider.stopListening();
  }, [provider]);

  /** Stop everything and throw the transcript away. */
  const cancel = useCallback(() => {
    pressed.current = false;
    const wasRecording = recording.current;
    micClosed();
    if (wasRecording) provider.stopListening();
    stopVoice();
    provider.stopSpeaking();
    reset();
    setState('idle');
  }, [provider, micClosed, reset]);

  const again = useCallback(() => {
    reset();
    setState('idle');
    setNotice('Houd de microfoonknop opnieuw ingedrukt (of Spatie) en spreek je opdracht nog eens in.');
    setTimeout(() => micButton.current?.focus(), 0);
  }, [reset]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (recording.current || state === 'speaking') && cancel();
    // Switching tabs or windows ends the recording: the microphone is only open while you hold the button here.
    const onLeave = () => (recording.current || pressed.current) && release();
    const onVisibility = () => document.visibilityState === 'hidden' && onLeave();
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cancel, release, state]);
  useEffect(
    () => () => {
      provider.stopListening();
      provider.stopSpeaking();
      stopVoice();
      micClosed();
    },
    [provider, micClosed],
  );

  const settings = (
    <>
      {jarvis && (
        <label className="ptt__toggle">
          <input type="checkbox" checked onChange={() => (setJarvis(false), setState('idle'))} /> Jarvis praat mee (ongeveer 1 cent per antwoord)
        </label>
      )}
      <label className="ptt__toggle">
        <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} /> Antwoorden automatisch voorlezen
      </label>
      <label className="ptt__toggle">
        <input type="checkbox" checked={keepHistory} onChange={(e) => setKeepHistory(e.target.checked)} /> Tekst van gesprekken bewaren in de geschiedenis
      </label>
      <p className="ptt__privacy">{provider.privacyNote} Er wordt nooit audio opgeslagen; alleen de tekst, en alleen als bewaren aanstaat.</p>
    </>
  );
  const isRecording = state === 'recording';
  const busy = state === 'transcribing' || state === 'thinking' || state === 'preparing';
  const canConfirm = !!transcript.trim() && (!unclear || checked);

  return (
    <div className={`ptt ${compact ? 'ptt--compact' : ''}`}>
      <div className="ptt__row">
        <button
          ref={micButton}
          type="button"
          className={`ptt__mic ${jarvis && compact ? 'ptt__mic--talk' : ''} ${isRecording ? 'is-recording' : ''}`}
          aria-pressed={isRecording}
          aria-label={isRecording ? 'Opname loopt, loslaten om te stoppen' : 'Ingedrukt houden om te praten'}
          aria-keyshortcuts="Space"
          disabled={busy && state !== 'preparing'}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            void start();
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault();
              void start();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              release();
            }
          }}
        >
          <MicIcon />
          {jarvis && compact && <span>{isRecording ? 'Ik luister…' : state === 'speaking' ? 'Jarvis praat' : busy ? 'Even denken…' : 'Houd vast en praat'}</span>}
        </button>
        <div className="ptt__status" aria-live="polite">
          <span className={`ptt__state ptt__state--${state}`}>
            {isRecording && <span className="ptt__rec" aria-hidden="true" />}
            {STATE_LABEL[state]}
          </span>
          <small>{provider.demo ? 'Demo-stem: geen microfoon' : isRecording ? 'Microfoon aan · loslaten om te stoppen' : 'Houd ingedrukt (muis of Spatie) · max. 1 minuut · Esc stopt'}</small>
        </div>
        {(isRecording || state === 'speaking' || busy) && (
          <Button small variant="danger" onClick={cancel}>
            Stop
          </Button>
        )}
      </div>
      {!compact && settings}
      {notice && (
        <p className="ptt__notice small" role="status">
          {notice}
        </p>
      )}

      {isRecording && partial && (
        <div className="ptt__bubble ptt__bubble--you" aria-live="polite">
          <span className="ptt__who">Ik hoor{provider.demo && <Chip tone="amber">DEMO DATA</Chip>}</span>
          {partial}…
        </div>
      )}

      {state === 'review' && heard && (
        <section className="ptt__review" aria-label="Transcript controleren">
          <label className="stack-xs">
            <span className="small muted">Wat ik hoorde. Pas het aan als het niet klopt; er gebeurt niets tot je bevestigt.</span>
            <textarea
              ref={editor}
              className="ui-textarea ptt__editor"
              rows={2}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (canConfirm) void send(transcript);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  cancel();
                }
              }}
              aria-describedby="ptt-review-help"
            />
          </label>
          {provider.demo && <Chip tone="amber">DEMO DATA</Chip>}
          {unclear && (
            <div className="ptt__unclear" role="alert">
              <b>Ik weet niet zeker of ik je goed verstond.</b>{' '}
              {heard.confidence !== undefined ? `De herkenning was voor ${Math.round(heard.confidence * 100)}% zeker. ` : ''}
              Lees de tekst na of pas hem aan. Een actie die iets verstuurt, publiceert of goedkeuring vraagt, gebeurt nooit op onduidelijke spraak.
              <label className="ptt__toggle">
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> De tekst klopt
              </label>
            </div>
          )}
          <div className="row">
            <Button small variant="primary" disabled={!canConfirm} onClick={() => void send(transcript)}>
              Bevestigen
            </Button>
            <Button small onClick={again}>
              Opnieuw
            </Button>
            <Button small onClick={cancel}>
              Annuleren
            </Button>
          </div>
          <p id="ptt-review-help" className="muted small">
            Enter = bevestigen · Shift+Enter = nieuwe regel · Esc = annuleren
          </p>
        </section>
      )}

      {pending && (
        <section className="ptt__plan" aria-label="Plan bevestigen">
          <p className="small">
            <span className="muted">Opdracht:</span> {transcript}
          </p>
          <div>
            <b>{pending.intent.label}</b> <span className="muted">· skill {pending.skill.name}</span>
          </div>
          <ul className="mini-list">
            {pending.steps.map((st, i) => (
              <li key={i}>
                <span>{st.label ?? st.tool}</span> <RiskBadge risk={st.risk} />
              </li>
            ))}
          </ul>
          {pending.approval.required && <p className="small">{pending.approval.reason}</p>}
          <p className="muted small">Dit maakt of wijzigt iets, dus het gebeurt pas als je op Uitvoeren klikt.</p>
          <div className="row">
            <Button ref={runButton} small variant="primary" onClick={() => void confirmPlan()}>
              Uitvoeren
            </Button>
            <Button small onClick={again}>
              Opnieuw
            </Button>
            <Button small onClick={cancel}>
              Annuleren
            </Button>
          </div>
        </section>
      )}

      {(state === 'thinking' || (reply && transcript)) && !pending && state !== 'review' && (
        <div className="ptt__bubble ptt__bubble--you">
          <span className="ptt__who">Jij{provider.demo && <Chip tone="amber">DEMO DATA</Chip>}</span>
          {transcript}
        </div>
      )}
      {reply && (
        <div className="ptt__bubble">
          <span className="ptt__who">
            Antwoord <OriginBadge origin={reply.origin} />
          </span>
          {reply.text}
          <div className="row">
            {state === 'speaking' ? (
              <Button small onClick={() => (stopVoice(), provider.stopSpeaking(), setState('idle'))}>
                Stop voorlezen
              </Button>
            ) : (
              <Button small onClick={() => say(reply.text)} disabled={busy}>
                Voorlezen
              </Button>
            )}
            {!provider.demo && !jarvis && <JarvisButton key={reply.text} text={reply.text} onStart={() => (provider.stopSpeaking(), setState((s) => (s === 'speaking' ? 'idle' : s)))} />}
          </div>
        </div>
      )}
      {error && (
        <div className="ptt__error">
          <ErrorState error={error} onRetry={() => (setError(undefined), setState('idle'), micButton.current?.focus())} />
        </div>
      )}

      {compact && (
        <details className="ptt__more">
          <summary>Spraak en privacy</summary>
          {settings}
        </details>
      )}
      <details className="ptt__history">
        <summary>Transcriptgeschiedenis ({history.data?.length ?? 0})</summary>
        {history.error && <ErrorState error={history.error} onRetry={history.reload} />}
        {history.data?.length === 0 && <EmptyState title="Nog geen gesprekken">Houd de microfoonknop ingedrukt om te beginnen.</EmptyState>}
        <ul>
          {history.data?.map((t: VoiceTurn) => (
            <li key={t.id}>
              <time className="mono">{new Date(t.at).toLocaleString('nl-NL')}</time>
              <div>
                <b>Jij:</b> {t.transcript}
              </div>
              <div>
                <b>Antwoord:</b> {t.response} <OriginBadge origin={t.responseOrigin} />
              </div>
            </li>
          ))}
        </ul>
        {!!history.data?.length && (
          <Button small variant="danger" onClick={() => window.confirm('Alle opgeslagen transcripties verwijderen?') && void api.clearVoiceTurns().then(history.reload)}>
            Geschiedenis wissen
          </Button>
        )}
      </details>
    </div>
  );
}
