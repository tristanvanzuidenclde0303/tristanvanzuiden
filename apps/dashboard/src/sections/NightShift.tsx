import type { VideoJob } from '@sbos/types';
import { Button, ErrorState } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import { MorningReportPanel, NeverPanel } from './Automations';

const RUNNING = new Set(['queued', 'processing']);

/** Night Shift: what ran while you slept, what it may and may never do. It only prepares drafts. */
export function NightShift({ navigate }: SectionProps) {
  const data = useApi(() => api.automations(), [], 30_000);
  const usage = useApi(() => api.usage(), [], 15_000);
  const jobs = useApi(() => api.videoJobs(), [], 10_000);
  const paused = usage.data?.settings.paused ?? false;
  const renders = (jobs.data ?? []).filter((j) => RUNNING.has(j.status));
  return (
    <div className="stack">
      <SectionHeader title="Night Shift" intro="Wat er vannacht voor je is voorbereid. Alleen concepten; jij beslist." />
      {paused && (
        <p className="pause-notice" role="status">
          <strong>Alles staat op pauze.</strong> Er gaan geen nieuwe modelaanroepen, automations of externe acties uit.
          {renders.length > 0 ? ' Een render die al loopt maakt zich af; wil je dat niet, annuleer hem hieronder.' : ''}
        </p>
      )}
      <MorningReportPanel version={(data.data?.runs ?? []).map((r) => r.id + r.status).join()} navigate={navigate} />
      <RendersPanel renders={renders} loaded={!!jobs.data} onChange={jobs.reload} />
      <NeverPanel />
    </div>
  );
}

/** Renders only start after you approve them one by one in the Approval Center. Night Shift never starts one itself. */
function RendersPanel({ renders, loaded, onChange }: { renders: VideoJob[]; loaded: boolean; onChange: () => void }) {
  const cancel = useAction(api.cancelVideoJob);
  return (
    <section className="ui-panel night-renders" aria-labelledby="night-renders-title">
      <h2 id="night-renders-title" className="ui-panel__title">
        Renders
      </h2>
      <p className="small muted">Een video wordt alleen gerenderd als jij die render zelf goedkeurt in het Approval Center. Night Shift start er nooit zelf een en uploadt niets.</p>
      {!loaded ? (
        <p className="small muted">Laden…</p>
      ) : renders.length === 0 ? (
        <p className="small">Er loopt nu geen render.</p>
      ) : (
        <ul className="plain-list">
          {renders.map((r) => (
            <li key={r.id} className="night-renders__row">
              <span>{r.title}</span>
              <span className="small muted">{Math.round(r.progress)}%</span>
              <Button small variant="danger" disabled={cancel.busy} onClick={async () => (await cancel.run(r.id)) && onChange()} aria-label={`Annuleer ${r.title}`}>
                Annuleren
              </Button>
            </li>
          ))}
        </ul>
      )}
      {cancel.error && <ErrorState error={cancel.error} />}
    </section>
  );
}
