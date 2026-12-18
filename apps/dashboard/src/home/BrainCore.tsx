import brainImage from '../assets/second-brain-glazen-brein.webp';

export type BrainState = 'ready' | 'busy' | 'attention' | 'offline';

export const BRAIN_STATE_LABEL: Record<BrainState, string> = {
  ready: 'Klaar',
  busy: 'Bezig',
  attention: 'Aandacht nodig',
  offline: 'Offline',
};

/**
 * The glass brain at the centre of the home page. The picture itself is decoration;
 * the state and what it is doing are spoken as text (role="status").
 */
export function BrainCore({ state, detail }: { state: BrainState; detail: string }) {
  return (
    <section className={`brain brain--${state}`} aria-labelledby="brain-state">
      <div className="brain__stage">
        <span className="brain__halo" aria-hidden="true" />
        <img className="brain__img" src={brainImage} alt="" width={1200} height={675} decoding="async" />
        <span className="brain__scan" aria-hidden="true" />
        <span className="brain__sparks" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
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
