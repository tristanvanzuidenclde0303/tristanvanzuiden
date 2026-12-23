import { useState } from 'react';
import { Button, Panel } from '@sbos/ui';
import { useApi } from '../useApi';
import { api } from '../api';
import { SENSITIVITY, type Sensitivity } from './ears';
import { canListen, setWake, setWakeSensitivity, useWake, wakeIsOn, wakeSensitivity } from './wake';

export function WakePanel() {
  const wake = useWake();
  const mac = useApi(() => api.wake(), []);
  const [how, setHow] = useState(wakeSensitivity);
  const on = wakeIsOn();
  return (
    <Panel label="stem" title="Wakker maken met je stem">
      <div className="stack-s">
        <ul className="mini-list small">
          <li>
            <span>
              <b>Klap twee keer en zeg “Wake up Jarvis”</b>: het beginscherm wordt wakker en je dashboard gaat open.
            </span>
          </li>
          <li>
            <span>
              <b>Zeg “Hey Jarvis”</b>, met je vraag erachter of erna: de Screen Copilot zet je vraag klaar. “Hey Jarvis, stop” en “Hey Jarvis, pauze” stoppen het meekijken.
            </span>
          </li>
          <li>De microfoon staat dan steeds open, zolang het dashboard open is. Bovenin zie je dat, met een knop om hem uit te zetten.</li>
          <li>Het herkennen gebeurt op je eigen Mac en is gratis. Zinnen zonder “Jarvis” worden meteen vergeten. Er wordt geen geluid bewaard.</li>
          <li>Met je stem start hij nooit zelf met meekijken en verstuurt hij niets. Daar klik je zelf voor.</li>
        </ul>
        {mac.data?.available === false ? (
          <p className="small">Dit werkt alleen als Second Brain OS op een Mac draait.</p>
        ) : !canListen() ? (
          <p className="small">Deze browser kan niet meeluisteren.</p>
        ) : (
          <div className="row">
            <Button variant={on ? 'default' : 'primary'} onClick={() => setWake(!on)}>
              {on ? 'Zet luisteren uit' : 'Zet luisteren aan'}
            </Button>
            <label className="small">
              Gevoeligheid{' '}
              <select className="ui-input ui-input--inline" value={how} onChange={(e) => (setHow(e.target.value as Sensitivity), setWakeSensitivity(e.target.value as Sensitivity))}>
                {Object.entries(SENSITIVITY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {on && (
          <p className="small" role="status">
            {wake.error ?? (wake.phase === 'starting' ? 'Klaarzetten. De eerste keer kan dat een minuut duren.' : (wake.last ?? 'Probeer het nu: klap twee keer. Hier zie je wat hij hoort.'))}
          </p>
        )}
        {on && wake.error && wake.phase === 'off' && (
          <Button small onClick={() => setWake(true)}>
            Opnieuw proberen
          </Button>
        )}
      </div>
    </Panel>
  );
}
