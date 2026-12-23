import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { api } from '../api';
import { greet, jarvisIsOn, soundAllowed, soundContext, stopVoice } from '../voice/jarvis';
import { playSound } from '../voice/sounds';
import { useWake, WAKE_EVENT, type WakeTarget } from '../wake/wake';
import { HeadCanvas } from './HeadCanvas';
import './intro.css';

const SEEN_KEY = 'sbos.introSeen';
/** As long as the opening in intro.css and HeadCanvas. */
const OPENING_MS = 2300;
/** After "Wake up Jarvis" the dashboard opens by itself, once the greeting is over. */
const GREETING_MS = 5000;
/** Eyes first, then the voice. */
const WAKING_MS = 1100;
/** Each word with the second at which greeting.mp3 says it. */
const HELLO: [string, number][] = [['Hello', 0], ['boss.', 0.4]];
const QUESTION: [string, number][] = [['Want', 1.39], ['to', 1.63], ['go', 1.72], ['to', 1.87], ['work?', 2]];
const words = (list: [string, number][]) =>
  list.map(([w, at], i) => (
    <span key={i} style={{ '--at': `${at}s` } as CSSProperties}>
      {`${w} `}
    </span>
  ));

/**
 * The start screen, once each time you open the app. With Jarvis on it sleeps until the browser allows sound
 * (your first click); then the eyes light up and each word appears as it is spoken. Without Jarvis: the same, silent.
 */
export function Intro() {
  const [phase, setPhase] = useState<'asleep' | 'awake' | 'opening' | 'gone'>(() => (sessionStorage.getItem(SEEN_KEY) ? 'gone' : jarvisIsOn() ? 'asleep' : 'awake'));
  const [speaks, setSpeaks] = useState(false);
  const [byVoice, setByVoice] = useState(false);
  const listening = useWake().phase === 'listening';
  const dialog = useRef<HTMLDialogElement>(null);
  const wokeAt = useRef(0);
  const look = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [phase]);

  // While you cannot see the dashboard, its brain waits.
  const closed = phase === 'asleep' || phase === 'awake';
  useEffect(() => {
    if (!closed) return;
    document.documentElement.classList.add('intro-closed');
    return () => document.documentElement.classList.remove('intro-closed');
  }, [closed]);

  useEffect(() => {
    if (phase !== 'asleep') return;
    let here = true;
    void soundAllowed().then(() => {
      if (!here) return;
      wokeAt.current = Date.now();
      setPhase('awake');
    });
    return () => void (here = false);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'awake') return;
    playSound('wake');
    const show = () => setSpeaks(true);
    // Without sound, or when it fails, the words come anyway.
    const hello = () => {
      if (!jarvisIsOn()) return show();
      // Woken by your voice there was no click yet, so the browser may still block sound: then the Mac says it.
      const blocked = soundContext()?.state === 'suspended';
      void (blocked ? api.wakeGreet() : greet(show)).then(show, show);
    };
    const t = setTimeout(hello, WAKING_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'opening') return;
    const root = document.documentElement;
    root.classList.add('intro-opening');
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setPhase('gone'), calm ? 300 : OPENING_MS);
    return () => {
      clearTimeout(t);
      root.classList.remove('intro-opening');
    };
  }, [phase]);

  // Woken by your voice: the robot wakes (again) and then opens the dashboard; "Hey Jarvis" goes straight in.
  useEffect(() => {
    const on = (e: Event) => {
      const target = (e as CustomEvent<WakeTarget>).detail;
      if (target === 'copilot') return setPhase((p) => (p === 'gone' ? p : (sessionStorage.setItem(SEEN_KEY, '1'), 'opening')));
      // Two claps by themselves wake a sleeping start screen, but never cover the work you have open.
      if (target === 'claps' && sessionStorage.getItem(SEEN_KEY)) return;
      setSpeaks(false);
      setByVoice(true);
      setPhase((p) => (p === 'opening' ? p : 'awake'));
    };
    window.addEventListener(WAKE_EVENT, on);
    return () => window.removeEventListener(WAKE_EVENT, on);
  }, []);
  useEffect(() => {
    if (phase !== 'awake' || !byVoice) return;
    const t = setTimeout(() => {
      setByVoice(false);
      sessionStorage.setItem(SEEN_KEY, '1');
      playSound('flow');
      setPhase('opening');
    }, GREETING_MS);
    return () => clearTimeout(t);
  }, [phase, byVoice]);

  if (phase === 'gone') return null;

  const enter = () => {
    // The click that wakes the robot must not open the dashboard as well.
    if (phase !== 'awake' || Date.now() - wokeAt.current < 500) return;
    setByVoice(false);
    sessionStorage.setItem(SEEN_KEY, '1');
    stopVoice();
    playSound('flow');
    setPhase('opening');
  };
  return (
    <dialog
      ref={dialog}
      className="intro"
      data-phase={phase}
      data-speaks={speaks}
      aria-labelledby="intro-hello"
      onPointerMove={(e: PointerEvent) => (look.current = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 })}
      // The dashboard's shortcuts wait until you are in.
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        enter();
      }}
    >
      <HeadCanvas phase={phase} look={look} />
      <div className="intro__words" lang="en">
        <h1 id="intro-hello">{words(HELLO)}</h1>
        <p>{words(QUESTION)}</p>
        <button type="button" autoFocus className="intro__go" onClick={enter}>
          {phase === 'asleep' ? 'Wake me up' : "Let's go to work"}
        </button>
        {listening && phase === 'asleep' && (
          <small className="intro__hint" lang="nl">
            De microfoon luistert. Klap twee keer en zeg “Wake up Jarvis”.
          </small>
        )}
      </div>
    </dialog>
  );
}
