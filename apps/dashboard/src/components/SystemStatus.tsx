import { NavIcon } from './NavIcon';
import { useEffect, useId, useRef, useState } from 'react';
import type { SystemStatus as SystemStatusData } from '@sbos/types';
import { Clock, ModeBadge, StatusDot, connectionLabel, connectionTone } from '@sbos/ui';
import type { Health } from '../api';
import type { ApiState } from '../useApi';
import type { SectionId } from '../App';

const PROVIDER_LABEL: Record<string, string> = { model: 'Anthropic', graphify: 'Graphify', github: 'GitHub', video: 'Video', youtube: 'YouTube' };

/** One small pill in the header: Live, Demo or offline. Clicking it opens Settings (where the mode is chosen). */
export function LiveState({ health, starting }: { health: ApiState<Health>; starting: boolean }) {
  if (health.error) return <StatusDot tone={starting ? 'amber' : 'rose'} label={starting ? 'API start op…' : 'Offline'} />;
  if (!health.data) return <StatusDot tone="neutral" label="verbinden…" />;
  if (health.stale) return <StatusDot tone="amber" label="Verbinding weggevallen" />;
  return <ModeBadge mode={health.data.mode} onClick={() => (window.location.hash = '/settings')} />;
}

/**
 * The technical statuses (Anthropic, GitHub, Graphify, YouTube), the global pause and the budget, behind one header button.
 * The button shows a small dot when something there needs a look.
 */
export function SystemStatus({
  status,
  health,
  paused,
  pausing,
  budgetLevel,
  canPause,
  onTogglePause,
  navigate,
}: {
  status: ApiState<SystemStatusData>;
  health: Health | undefined;
  paused: boolean;
  pausing: boolean;
  budgetLevel: number;
  canPause: boolean;
  onTogglePause: () => void;
  navigate: (id: SectionId) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const providers = status.data?.providers ?? [];
  const failing = providers.some((p) => p.state === 'error');
  const warn = paused || budgetLevel >= 80 || providers.some((p) => p.stale) || !!status.stale;
  const signal = failing || budgetLevel >= 100 ? 'rose' : warn ? 'gold' : undefined;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const go = (s: SectionId) => {
    setOpen(false);
    navigate(s);
  };

  return (
    <div ref={box} className="sysstatus">
      <button ref={button} type="button" className="statusbar__icon sysstatus__btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} title="Systeemstatus">
        <NavIcon name="status" />
        <span className="sr-only">Systeemstatus{signal ? ' (let op)' : ''}</span>
        {signal && <span className={`sysstatus__flag sysstatus__flag--${signal}`} aria-hidden="true" />}
      </button>
      {open && (
        <section id={id} className="sysstatus__panel" aria-label="Systeemstatus">
          <div className="sysstatus__row">
            <Clock />
          </div>
          <h2 className="sysstatus__title">Verbindingen</h2>
          {status.error && !status.data && <p className="small sig-text--rose">Status kon niet worden opgehaald.</p>}
          {!status.data && !status.error && <p className="small muted">Laden…</p>}
          <ul className="sysstatus__list">
            {health && <li><StatusDot tone="mint" label={`API: online (${health.mode === 'demo' ? 'Demo' : 'Live'})`} /></li>}
            {providers.map((p) => (
              <li key={p.provider} title={p.detail}>
                <StatusDot tone={connectionTone(p.state, p.stale)} label={`${PROVIDER_LABEL[p.provider] ?? p.provider}: ${connectionLabel(p.state, p.stale)}`} />
              </li>
            ))}
          </ul>
          <h2 className="sysstatus__title">Kosten</h2>
          <p className="small">
            {budgetLevel >= 100 ? 'Budget op: modelaanroepen staan stil.' : budgetLevel >= 50 ? `${budgetLevel}% van je budget gebruikt.` : 'Binnen je budget.'}
          </p>
          <div className="sysstatus__actions">
            {canPause && (
              <button
                type="button"
                className={`statusbar__pause ${paused ? 'is-paused' : ''}`}
                onClick={onTogglePause}
                disabled={pausing}
                aria-pressed={paused}
                title={paused ? 'Alles hervatten' : 'Alles pauzeren: geen modelaanroepen, geen nieuwe opdrachten en geen automations'}
              >
                {paused ? '▶ Hervatten' : '❚❚ Alles pauzeren'}
              </button>
            )}
            <button type="button" className="link-btn small" onClick={() => go('costs')}>
              Kosten
            </button>
            <button type="button" className="link-btn small" onClick={() => go('settings')}>
              Settings
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
