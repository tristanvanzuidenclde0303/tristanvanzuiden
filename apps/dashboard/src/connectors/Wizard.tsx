import { useState, type ReactNode } from 'react';
import { BILLING_OTHER, CONNECTOR_STATUS_LABELS, type Connector } from '@sbos/types';
import { Button, Chip, ErrorState } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';

const STEPS = ['Wat doet deze dienst?', 'Wat kan het kosten?', 'Wat maak je zelf aan?', 'Officiële website', 'Instellingen op deze computer', 'Blijven je sleutels geheim?', 'Test de verbinding', 'Kleine proef', 'Resultaat', 'Bewaren of uitschakelen'];

/** Ten small steps to connect one service. You make the account and paste the key in .env yourself; nothing is typed here. */
export function Wizard({ connector: c, onChanged, onClose }: { connector: Connector; onChanged: () => void; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const secrets = useApi(() => api.connectorSecrets(), []);
  const test = useAction(api.testConnector);
  const tryOut = useAction(api.tryConnector);
  const update = useAction(api.updateConnector);
  const [tried, setTried] = useState<string>();
  const body: ReactNode[] = [
    <p>{c.role}</p>,
    <>
      <p>{c.cost}</p>
      <p className="small">Prijsmodel: {c.priceModel}.</p>
      {c.billing ? <p className="small">{c.billing.note}</p> : c.paid === 'paid' && <p className="small">{BILLING_OTHER}</p>}
      <p className="small">Zonder deze dienst: {c.fallback}</p>
    </>,
    c.steps.length ? (
      <ol className="small">
        {c.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    ) : (
      <p>Niets. Deze dienst zit in de app of heeft geen account nodig.</p>
    ),
    c.link ? (
      <a href={c.link} target="_blank" rel="noreferrer noopener">
        Open de officiële website
      </a>
    ) : (
      <p>Er is geen website nodig.</p>
    ),
    c.settings.length ? (
      <>
        <ul className="plain-list">
          {c.settings.map((s) => (
            <li key={s.name}>
              <code>{s.name}</code> <Chip tone={s.filled ? 'mint' : 'amber'}>{s.filled ? 'ingevuld' : 'nog leeg'}</Chip>
            </li>
          ))}
        </ul>
        <p className="small muted">Zet de waarde zelf in het bestand .env en herstart de app. De app toont nooit wat erin staat.</p>
      </>
    ) : (
      <p>Er hoeft niets ingevuld te worden.</p>
    ),
    secrets.error ? (
      <ErrorState error={secrets.error} onRetry={secrets.reload} />
    ) : (
      <ul className="plain-list">
        {secrets.data?.points.map((p) => (
          <li key={p.label}>
            <Chip tone={p.ok ? 'mint' : 'rose'}>{p.ok ? 'in orde' : 'let op'}</Chip> {p.label}
          </li>
        ))}
      </ul>
    ),
    c.canTest ? (
      <>
        <Button disabled={test.busy} onClick={() => void test.run(c.id).then(onChanged)}>
          {test.busy ? 'Verbinding testen…' : 'Test verbinding (gratis)'}
        </Button>
        {c.lastTest && <p className="small">{c.lastTest.ok ? 'De laatste test is gelukt.' : `De laatste test mislukte: ${c.lastTest.detail}`}</p>}
        {test.error && <ErrorState error={test.error} />}
      </>
    ) : (
      <p>Hier valt nog niets te testen. {c.detail}</p>
    ),
    c.canTry ? (
      <>
        <p className="small">Dit is een echte aanvraag en kost een klein bedrag. Je ziet het bedrag eerst.</p>
        <Button disabled={tryOut.busy} onClick={() => void tryOut.run(c.id).then((r) => r && (setTried(r.text), onChanged()))}>
          {tryOut.busy ? 'Bezig…' : 'Doe een kleine proef'}
        </Button>
        {tried && <p role="status">{tried}</p>}
        {tryOut.error && <ErrorState error={tryOut.error} />}
      </>
    ) : (
      <p>{c.paid === 'paid' ? 'Een proef kan pas als de dienst is verbonden en aanstaat.' : 'Een proef is hier niet nodig.'}</p>
    ),
    <p>
      <Chip tone={c.status === 'connected' || c.status === 'read_only' ? 'mint' : 'amber'}>{CONNECTOR_STATUS_LABELS[c.status]}</Chip> {c.detail}
    </p>,
    c.canSwitch ? (
      <div className="inline-actions">
        <Button variant={c.enabled ? 'default' : 'primary'} disabled={update.busy} onClick={() => void update.run(c.id, { enabled: !c.enabled }).then(onChanged)}>
          {c.enabled ? 'Uitschakelen' : 'Aanzetten'}
        </Button>
        <span className="small muted">Nu {c.enabled ? 'aan' : 'uit'}.</span>
        {update.error && <ErrorState error={update.error} />}
      </div>
    ) : (
      <p>Deze dienst heeft hier geen schakelaar.</p>
    ),
  ];
  const last = step === STEPS.length - 1;
  return (
    <section className="cx-form cx-wizard" aria-label={`Stap voor stap: ${c.name}`}>
      <h4 aria-live="polite">
        Stap {step + 1} van {STEPS.length}: {STEPS[step]}
      </h4>
      <div className="stack-s">{body[step]}</div>
      <div className="inline-actions">
        <Button small disabled={step === 0} onClick={() => setStep(step - 1)}>
          Vorige
        </Button>
        <Button small variant="primary" onClick={() => (last ? onClose() : setStep(step + 1))}>
          {last ? 'Klaar' : 'Volgende'}
        </Button>
      </div>
    </section>
  );
}
