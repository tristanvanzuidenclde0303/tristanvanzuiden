import { COST_LOG_STATUS, type CostLogRow } from '@sbos/types';
import { Button, Chip, ErrorState } from '@sbos/ui';
import { api } from '../api';
import { money, tokens, when } from '../company/labels';
import { useAction, useApi } from '../useApi';

const TONE = { waiting: 'amber', running: 'violet', done: 'mint', paused: 'amber', stopped: 'neutral', failed: 'rose' } as const;

/** Every task with what it was expected to cost and what it really cost. */
export function CostLog({ names }: { names: Map<string, string> }) {
  const log = useApi(() => api.costLog(50), [], 10_000);
  const save = useAction(api.downloadCostLog);
  const rows = Array.isArray(log.data) ? log.data : [];
  return (
    <section className="glass company__wide cost-log" aria-labelledby="c-log">
      <div className="row-between">
        <h2 id="c-log" className="home__heading">
          Kostenlogboek
        </h2>
        <Button small disabled={save.busy || !rows.length} onClick={() => void save.run()}>
          Exporteren (CSV)
        </Button>
      </div>
      <p className="muted small">In de export staan nooit sleutels, tokens of betaalgegevens.</p>
      {(log.error ?? save.error) && <ErrorState error={(log.error ?? save.error)!} />}
      {log.data && !rows.length && <p className="muted small">Nog geen taken.</p>}
      {rows.length > 0 && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Kostenlogboek">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Datum</th>
                <th scope="col">Opdracht</th>
                <th scope="col">Geschat</th>
                <th scope="col">Werkelijk</th>
                <th scope="col">Status</th>
                <th scope="col">Goedkeuring</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="small">{when(r.at)}</td>
                  <td>
                    {r.action}
                    <Used row={r} names={names} />
                  </td>
                  <td className="cost-log__num">{r.highUsd === undefined ? 'niet geschat' : r.highUsd === 0 ? money(0) : `${money(r.lowUsd)} tot ${money(r.highUsd)}`}</td>
                  <td className="cost-log__num">{money(r.actualUsd)}</td>
                  <td>
                    <Chip tone={TONE[r.status]}>{COST_LOG_STATUS[r.status]}</Chip>
                    {r.reason && <p className="small muted">{r.reason}</p>}
                  </td>
                  <td className="small">{r.approval}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Used({ row: r, names }: { row: CostLogRow; names: Map<string, string> }) {
  const used = [
    r.agents.map((a) => names.get(a) ?? a).join(', '),
    r.models.join(', '),
    r.connectors.join(', '),
    r.inputTokens + r.outputTokens ? `${tokens(r.inputTokens + r.outputTokens)} tokens` : '',
    r.images ? `${r.images} afbeeldingen` : '',
    r.audioSec ? `${Math.round(r.audioSec)} s audio` : '',
    r.videoSec ? `${Math.round(r.videoSec)} s video` : '',
  ].filter(Boolean);
  return (
    <>
      {used.length > 0 && <p className="small muted">{used.join('; ')}</p>}
      {r.fallbacks.map((f) => (
        <p key={f} className="small sig-text--gold">
          {f}
        </p>
      ))}
    </>
  );
}
