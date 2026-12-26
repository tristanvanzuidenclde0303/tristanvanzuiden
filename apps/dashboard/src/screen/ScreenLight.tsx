import { useEffect } from 'react';
import { stopCapture, useCapture } from './capture';

/** In the top bar on every page: is the copilot looking or not, and one button to stop it. */
export function ScreenLight({ paused }: { paused: boolean }) {
  const { state } = useCapture();
  useEffect(() => {
    if (paused) void stopCapture('Second Brain OS staat op pauze.');
  }, [paused, state]);
  const on = state === 'on' || state === 'paused';
  return (
    <span className={`screen-light ${on ? 'is-on' : ''}`} role="status">
      <a href="#/screen">{on ? <>SCREEN COPILOT {state === 'paused' ? 'GEPAUZEERD' : 'ACTIEF'}</> : 'SCREEN COPILOT UIT'}</a>
      {on && (
        <button type="button" onClick={() => void stopCapture('Door jou gestopt.')} title="Stop meteen (Shift + Esc)">
          Stop
        </button>
      )}
    </span>
  );
}
