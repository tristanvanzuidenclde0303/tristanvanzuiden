import { useEffect, useState } from 'react';
import { SENSITIVITY, type Sensitivity } from '@sbos/types';
import { Button, Panel } from '@sbos/ui';
import { useApi } from '../useApi';
import { api } from '../api';
import { canListen, clapsOnly, follow, setBackground, setClapsOnly, setWake, setWakeSensitivity, useWake, wakeIsOn, wakeSensitivity } from './wake';

const BEHIND = {
  off: '',
  starting: 'Klaarzetten. De eerste keer kan dat een minuut duren. Vraagt je Mac of Jarvis de microfoon mag gebruiken, kies dan "Sta toe".',
  listening: 'Jarvis luistert, ook als je dashboard dicht is. Je ziet hem bovenin de menubalk van je Mac.',
  paused: 'De globale pauze staat aan, dus de microfoon is uit.',
  denied: 'Jarvis mag de microfoon niet gebruiken. Zet hem aan in Systeeminstellingen, Privacy en beveiliging, Microfoon.',
};

export function WakePanel() {
  const wake = useWake();
  const mac = useApi(() => api.wake(), []);
  const [how, setHow] = useState(wakeSensitivity);
  const [claps, setClaps] = useState(clapsOnly);
  const [busy, setBusy] = useState(false);
  const inPage = wakeIsOn();
  const background = wake.background ?? mac.data?.background;
  const behind = !!background && background.state !== 'off';
  const on = inPage || behind;

  // Shows here what it hears, so you can try it out.
  const waits = behind;
  useEffect(() => {
    if (!waits) return;
    const t = setInterval(() => void api.wake().then((w) => follow(w.background), () => undefined), 2_000);
    return () => clearInterval(t);
  }, [waits]);

  const choose = async (next: 'off' | 'page' | 'background') => {
    setBusy(true);
    if (behind !== (next === 'background')) await setBackground(next === 'background', how);
    if (next !== 'background') setWake(next === 'page');
    setBusy(false);
  };
  return (
    <Panel label="stem" title="Wakker maken met je stem">
      <div className="stack-s">
        <ul className="mini-list small">
          <li>
            <span>
              <b>Klap twee keer</b>: je dashboard gaat open. Zeg je er “Wake up Jarvis” bij, dan werkt het ook als de klappen zacht zijn.
            </span>
          </li>
          <li>
            <span>
              <b>Zeg “Hey Jarvis”</b>, met je vraag erachter of erna: de Screen Copilot zet je vraag klaar. “Hey Jarvis, stop” en “Hey Jarvis, pauze” stoppen het meekijken.
            </span>
          </li>
          <li>De microfoon staat dan steeds open. Je ziet dat bovenin, met een knop om hem uit te zetten.</li>
          <li>Het herkennen gebeurt op je eigen Mac en is gratis. Zinnen zonder “Jarvis” worden meteen vergeten. Er wordt geen geluid bewaard.</li>
          <li>Met je stem start hij nooit zelf met meekijken en verstuurt hij niets. Daar klik je zelf voor.</li>
        </ul>
        {mac.data?.available === false ? (
          <p className="small">Dit werkt alleen als Second Brain OS op een Mac draait.</p>
        ) : (
          <>
            <fieldset className="stack-s wake-choice" disabled={busy}>
              <legend className="small">Wanneer mag Jarvis luisteren?</legend>
              {(
                [
                  ['off', 'Nooit', 'De microfoon blijft uit.', true],
                  ['page', 'Als mijn dashboard open is', 'Je browser vraagt om de microfoon.', canListen()],
                  ['background', 'Altijd, ook als mijn dashboard dicht is', 'Een klein programma in de menubalk luistert en opent je dashboard. Het start mee met je Mac.', !!background?.possible],
                ] as const
              ).map(([id, label, note, possible]) => (
                <label className="radio" key={id}>
                  <input type="radio" name="wake" checked={id === (behind ? 'background' : inPage ? 'page' : 'off')} disabled={!possible} onChange={() => void choose(id)} />
                  <span>
                    <b>{label}</b>
                    <small className="muted">{note}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <label className="check">
              <input
                type="checkbox"
                checked={claps}
                onChange={(e) => {
                  setClaps(e.target.checked);
                  setClapsOnly(e.target.checked);
                  if (behind) void setBackground(true, how);
                }}
              />{' '}
              Twee klappen is genoeg. Gaat hij te vaak vanzelf open, zet dit dan uit.
            </label>
            {behind && (
              <label className="check">
                <input type="checkbox" checked={background.fullscreen} onChange={(e) => void setBackground(true, how, e.target.checked)} /> Open mijn dashboard-app in volledig scherm.
              </label>
            )}
            {behind && background.fullscreen && background.state === 'listening' && !background.allowed && (
              <p className="small">
                Hiervoor heeft Jarvis nog één toestemming nodig: Systeeminstellingen, Privacy en beveiliging, Toegankelijkheid, zet Jarvis aan. Hij gebruikt die alleen om het venster van je
                dashboard groot te maken.
              </p>
            )}
            <label className="small">
              Gevoeligheid{' '}
              <select
                className="ui-input ui-input--inline"
                value={how}
                onChange={(e) => {
                  const next = e.target.value as Sensitivity;
                  setHow(next);
                  setWakeSensitivity(next);
                  if (behind) void setBackground(true, next);
                }}
              >
                {Object.entries(SENSITIVITY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {(on || wake.error) && (
          <p className="small" role="status">
            {wake.error ??
              (behind
                ? `${background.error ?? BEHIND[background.state]}${background.state === 'listening' && background.last ? ` Laatst: ${background.last}` : ''}`
                : wake.phase === 'starting'
                  ? 'Klaarzetten. De eerste keer kan dat een minuut duren.'
                  : (wake.last ?? 'Probeer het nu: klap twee keer. Hier zie je wat hij hoort.'))}
          </p>
        )}
        {inPage && wake.error && wake.phase === 'off' && (
          <Button small onClick={() => setWake(true)}>
            Opnieuw proberen
          </Button>
        )}
      </div>
    </Panel>
  );
}
