import { useEffect, useState } from 'react';
import { Button, Chip, Panel } from '@sbos/ui';
import { installedVersion, isStandalone, removeOfflineCopy } from '../pwa';
import { useInstallPrompt, useUpdateAvailable } from '../updates';

/** Install state, offline copy and updates of the laptop app (PWA). */
export function LaptopApp() {
  const install = useInstallPrompt();
  const update = useUpdateAvailable();
  const [sw, setSw] = useState<{ version: string; files: number } | null>();
  const [message, setMessage] = useState<string>();
  const standalone = isStandalone();
  const dev = !import.meta.env.PROD;

  useEffect(() => {
    void installedVersion().then((v) => setSw(v ?? null));
  }, []);

  return (
    <Panel label="app" title="Laptop-app">
      <div className="stack-s">
        <div className="chips">
          <Chip tone={standalone ? 'mint' : 'neutral'}>{standalone ? 'draait als geïnstalleerde app' : 'draait in de browser'}</Chip>
          {dev ? <Chip tone="amber">ontwikkelmodus: geen offline-kopie</Chip> : sw ? <Chip tone="cyan">offline-kopie, versie {sw.version.slice(0, 8)}</Chip> : sw === null ? <Chip>geen offline-kopie</Chip> : null}
          {update && <Chip tone="amber">nieuwe versie klaar</Chip>}
        </div>
        {dev ? (
          <p className="muted small">In de ontwikkelmodus wordt bewust niets gecachet, zodat je altijd de nieuwste code ziet. Installeren en offline openen werken vanaf `npm run build` + `npm run preview`.</p>
        ) : (
          <p className="muted small">
            De offline-kopie bevat alleen de app zelf (HTML, JavaScript, CSS en iconen){sw ? `, ${sw.files} bestanden` : ''}. Je gegevens komen altijd live van de API en worden nooit in de browser bewaard.
          </p>
        )}
        <div className="row">
          {install && !standalone && (
            <Button variant="primary" onClick={async () => setMessage((await install()) ? 'Geïnstalleerd. Je vindt Second Brain OS nu tussen je apps.' : 'Installatie geannuleerd.')}>
              Installeren als app
            </Button>
          )}
          {update && (
            <Button variant="primary" onClick={update}>
              Nu bijwerken
            </Button>
          )}
          {!dev && sw && (
            <Button
              onClick={async () => {
                const n = await removeOfflineCopy();
                setSw(null);
                setMessage(`Offline-kopie verwijderd (${n} cache${n === 1 ? '' : 's'}). Bij de volgende keer laden wordt hij opnieuw gemaakt.`);
              }}
            >
              Offline-kopie verwijderen
            </Button>
          )}
        </div>
        {!install && !standalone && !dev && (
          <p className="muted small">
            Geen installatieknop? In Chrome of Edge staat het installatie-icoon rechts in de adresbalk. In Safari: Archief → "Zet in Dock".
          </p>
        )}
        {message && (
          <p className="notice notice--ok" role="status">
            {message}
          </p>
        )}
      </div>
    </Panel>
  );
}
