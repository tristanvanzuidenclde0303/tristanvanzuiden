import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { followBackground, setBackground, setWake, startWake, stopWake, useWake, wakeIsOn } from './wake';

const BEHIND = {
  starting: 'Jarvis klaarzetten',
  listening: 'Microfoon luistert naar Jarvis',
  paused: 'Jarvis luistert niet: pauze',
  denied: 'Jarvis mag de microfoon niet gebruiken',
};

/** In the top bar on every page: the microphone is listening for the wake words, and one button to switch that off. */
export function WakeLight({ paused }: { paused: boolean }) {
  const { phase, error, background } = useWake();
  const behind = background && background.state !== 'off' ? background.state : undefined;
  useEffect(() => void followBackground(), []);
  useEffect(() => {
    if (paused) stopWake();
    else if (wakeIsOn()) void startWake();
  }, [paused]);
  if (phase === 'off' && !behind && !(error && wakeIsOn())) return null;
  return (
    <>
      <span className="screen-light is-on wake-light" role="status">
        <a href="#/settings">{behind ? BEHIND[behind] : phase === 'off' ? 'Jarvis hoort niets' : phase === 'blocked' ? 'Klik één keer om te luisteren' : phase === 'starting' ? 'Microfoon klaarzetten' : 'Microfoon luistert naar Jarvis'}</a>
        <button type="button" onClick={() => (behind ? void setBackground(false) : setWake(false))}>
          Uit
        </button>
      </span>
      {/* Outside the top bar: its glass effect would hold this inside the bar. */}
      {phase === 'question' &&
        createPortal(
          <div className="wake-ask" role="status">
            <span className="ptt__rec" aria-hidden="true" /> Ja, ik luister. Wat wil je weten?
          </div>,
          document.body,
        )}
    </>
  );
}
