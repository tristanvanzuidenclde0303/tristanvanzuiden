import { useEffect } from 'react';
import { setWake, startWake, stopWake, useWake, wakeIsOn } from './wake';

/** In the top bar on every page: the microphone is listening for the wake words, and one button to switch that off. */
export function WakeLight({ paused }: { paused: boolean }) {
  const { phase, error } = useWake();
  useEffect(() => {
    if (paused) stopWake();
    else if (wakeIsOn()) void startWake();
  }, [paused]);
  if (phase === 'off' && !(error && wakeIsOn())) return null;
  return (
    <>
      <span className="screen-light is-on wake-light" role="status">
        <a href="#/settings">{phase === 'off' ? 'Jarvis hoort niets' : phase === 'blocked' ? 'Klik één keer om te luisteren' : phase === 'starting' ? 'Microfoon klaarzetten' : 'Microfoon luistert naar Jarvis'}</a>
        <button type="button" onClick={() => setWake(false)}>
          Uit
        </button>
      </span>
      {phase === 'question' && (
        <div className="wake-ask" role="status">
          <span className="ptt__rec" aria-hidden="true" /> Ja, ik luister. Wat wil je weten?
        </div>
      )}
    </>
  );
}
