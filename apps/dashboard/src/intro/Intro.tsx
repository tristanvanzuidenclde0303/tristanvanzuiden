import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { jarvisIsOn, soundAllowed, stopVoice, voiceLevel } from '../voice/jarvis';
import crown from './robot/crown.png';
import eyes from './robot/eyes.png';
import jaw from './robot/jaw.png';
import left from './robot/left.png';
import neck from './robot/neck.png';
import right from './robot/right.png';
import './intro.css';

const SEEN_KEY = 'sbos.introSeen';
const PLATES = { neck, crown, left, right, jaw, eyes };
/** As long as the opening in intro.css. */
const OPENING_MS = 2300;

/**
 * The start screen, once each time you open the app. The robot sleeps until the browser allows sound (your first
 * click), so you hear the greeting; without Jarvis it wakes by itself. JarvisGreeting does the talking.
 */
export function Intro() {
  const [phase, setPhase] = useState<'asleep' | 'awake' | 'opening' | 'gone'>(() => (sessionStorage.getItem(SEEN_KEY) ? 'gone' : jarvisIsOn() ? 'asleep' : 'awake'));
  const dialog = useRef<HTMLDialogElement>(null);
  const wokeAt = useRef(0);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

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

  // The jaw follows the loudness of the voice.
  useEffect(() => {
    if (phase !== 'awake') return;
    let frame = requestAnimationFrame(function talk() {
      dialog.current?.style.setProperty('--talk', voiceLevel().toFixed(3));
      frame = requestAnimationFrame(talk);
    });
    return () => cancelAnimationFrame(frame);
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

  if (phase === 'gone') return null;

  const enter = () => {
    // The click that wakes the robot must not open the dashboard as well.
    if (phase !== 'awake' || Date.now() - wokeAt.current < 500) return;
    sessionStorage.setItem(SEEN_KEY, '1');
    stopVoice();
    setPhase('opening');
  };
  const look = (e: PointerEvent) => {
    const s = dialog.current!.style;
    s.setProperty('--look-x', (e.clientX / innerWidth - 0.5).toFixed(3));
    s.setProperty('--look-y', (e.clientY / innerHeight - 0.5).toFixed(3));
  };

  return (
    <dialog
      ref={dialog}
      className="intro"
      data-phase={phase}
      aria-labelledby="intro-hello"
      onPointerMove={look}
      // The dashboard's shortcuts wait until you are in.
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        enter();
      }}
    >
      <div className="intro__glass" aria-hidden="true" />
      <div className="intro__core" aria-hidden="true" />
      <div className="intro__head" aria-hidden="true">
        {Object.entries(PLATES).map(([name, src]) => (
          <img key={name} className={`intro__plate intro__plate--${name}`} src={src} alt="" draggable={false} />
        ))}
      </div>
      <div className="intro__words" lang="en">
        <h1 id="intro-hello">
          {['Hello', 'boss.'].map((w, i) => (
            <span key={w} style={{ '--i': i } as CSSProperties}>
              {w}{' '}
            </span>
          ))}
        </h1>
        <p>Want to go to work?</p>
        <button type="button" autoFocus className="intro__go" onClick={enter}>
          {phase === 'asleep' ? 'Wake me up' : "Let's go to work"}
        </button>
      </div>
      <div className="intro__ring" aria-hidden="true" />
    </dialog>
  );
}
