import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { greet, jarvisIsOn, soundAllowed, stopVoice, voiceLevel } from '../voice/jarvis';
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
/** Eyes first, then the voice. */
const WAKING_MS = 750;
/** Each word with the second at which greeting.mp3 says it. */
const HELLO: [string, number][] = [['Hello', 0], ['boss.', 0.4]];
const QUESTION: [string, number][] = [['Want', 1.39], ['to', 1.63], ['go', 1.72], ['to', 1.87], ['work?', 2]];
const words = (list: [string, number][]) =>
  list.map(([w, at], i) => (
    <span key={i} style={{ '--at': `${at}s` } as CSSProperties}>
      {`${w} `}
    </span>
  ));

/** Circuit lines for one side; the other side is its mirror image. */
const TRACES = ['M0 92H118L150 124H236', 'M0 214H64L92 186H270', 'M34 300H196L226 330H292', 'M0 322H40V396H168L190 418H262', 'M0 470H96L132 506H224', 'M62 40V150H170', 'M20 560H150L196 514H280'];
const KNOTS = [[236, 124], [270, 186], [292, 330], [262, 418], [224, 506], [170, 150], [280, 514]];
const Circuit = ({ side }: { side: 'l' | 'r' }) => (
  <svg className={`intro__wires intro__wires--${side}`} viewBox="0 0 300 600" preserveAspectRatio="xMinYMid meet">
    {TRACES.map((d, i) => (
      <g key={d} style={{ '--i': i } as CSSProperties}>
        <path d={d} />
        <path d={d} pathLength={100} className="intro__pulse" />
        <circle cx={KNOTS[i][0]} cy={KNOTS[i][1]} r="3" />
      </g>
    ))}
    {[236, 243, 250, 262, 269].map((y, i) => (
      <rect key={y} x="0" y={y} width={150 - ((i * 37) % 80)} height="2.4" style={{ '--i': i } as CSSProperties} />
    ))}
  </svg>
);

/**
 * The start screen, once each time you open the app. With Jarvis on it sleeps until the browser allows sound
 * (your first click); then the eyes light up and each word appears as it is spoken. Without Jarvis: the same, silent.
 */
export function Intro() {
  const [phase, setPhase] = useState<'asleep' | 'awake' | 'opening' | 'gone'>(() => (sessionStorage.getItem(SEEN_KEY) ? 'gone' : jarvisIsOn() ? 'asleep' : 'awake'));
  const [speaks, setSpeaks] = useState(false);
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

  useEffect(() => {
    if (phase !== 'awake') return;
    const show = () => setSpeaks(true);
    // Without sound, or when it fails, the words come anyway.
    const t = setTimeout(() => (jarvisIsOn() ? void greet(show).then(show, show) : show()), WAKING_MS);
    // The jaw and the glow follow the loudness of the voice.
    let frame = requestAnimationFrame(function talk() {
      dialog.current?.style.setProperty('--talk', voiceLevel().toFixed(3));
      frame = requestAnimationFrame(talk);
    });
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(frame);
    };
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
      data-speaks={speaks}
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
      <div className="intro__hud" aria-hidden="true">
        <Circuit side="l" />
        <Circuit side="r" />
      </div>
      <div className="intro__core" aria-hidden="true" />
      <div className="intro__head" aria-hidden="true">
        {Object.entries(PLATES).map(([name, src]) => (
          <img key={name} className={`intro__plate intro__plate--${name}`} src={src} alt="" draggable={false} />
        ))}
        <i className="intro__scan" />
      </div>
      <div className="intro__words" lang="en">
        <h1 id="intro-hello">{words(HELLO)}</h1>
        <p>{words(QUESTION)}</p>
        <button type="button" autoFocus className="intro__go" onClick={enter}>
          {phase === 'asleep' ? 'Wake me up' : "Let's go to work"}
        </button>
      </div>
      <div className="intro__ring" aria-hidden="true" />
    </dialog>
  );
}
