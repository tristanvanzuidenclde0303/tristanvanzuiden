import type { AgentState } from '@sbos/types';
import { BrainCanvas } from './BrainCanvas';

export type BrainState = 'ready' | 'busy' | 'attention' | 'offline';

export const BRAIN_STATE_LABEL: Record<BrainState, string> = {
  ready: 'Klaar',
  busy: 'Bezig',
  attention: 'Aandacht nodig',
  offline: 'Offline',
};

/**
 * The brain at the centre of the home page: an interactive 3D network you can turn, zoom and click.
 * Its state and what it is doing are spoken as text (role="status").
 */
export function BrainCore({
  state,
  detail,
  counts = {},
  agents,
  onCommand = () => {},
  onVoice = () => {},
}: {
  state: BrainState;
  detail: string;
  counts?: Record<string, number | undefined>;
  agents?: AgentState[];
  onCommand?: () => void;
  onVoice?: () => void;
}) {
  return (
    <section className={`brain brain--${state}`} aria-labelledby="brain-state">
      <BrainCanvas state={state} counts={counts} agents={agents} onCommand={onCommand} onVoice={onVoice} />
      <div className="brain__status" role="status" aria-live="polite">
        <span className="brain__dot" aria-hidden="true" />
        <h2 id="brain-state" className="brain__state">
          {BRAIN_STATE_LABEL[state]}
        </h2>
        <p className="brain__detail">{detail}</p>
      </div>
    </section>
  );
}
