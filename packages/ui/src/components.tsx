import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode, type Ref } from 'react';
import { DEMO_LABEL, type AppMode, type ConnectionState, type DataOrigin, type RiskLevel } from '@sbos/types';

export type Tone = 'cyan' | 'violet' | 'amber' | 'rose' | 'mint' | 'blue' | 'nav' | 'neutral';

export function Panel({
  label,
  title,
  actions,
  children,
  className = '',
  as: Tag = 'section',
}: {
  label?: string;
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: 'section' | 'article' | 'aside' | 'div';
}) {
  const id = useId();
  return (
    <Tag className={`ui-panel ${className}`} aria-labelledby={title ? id : undefined}>
      {(label || title || actions) && (
        <header className="ui-panel__head">
          <div>
            {label && <div className="ui-panel__label">{label}</div>}
            {title && (
              <h2 id={id} className="ui-panel__title">
                {title}
              </h2>
            )}
          </div>
          {actions}
        </header>
      )}
      {children}
    </Tag>
  );
}

export function Chip({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span className={`ui-chip ${tone === 'neutral' ? '' : `ui-chip--${tone}`}`} title={title}>
      {children}
    </span>
  );
}

const ORIGIN: Record<DataOrigin, { label: string; tone: Tone; hint: string }> = {
  user: { label: 'jouw invoer', tone: 'neutral', hint: 'Door jou ingevoerd' },
  memory: { label: 'lokaal geheugen', tone: 'cyan', hint: 'Uit je eigen Second Brain op deze computer' },
  model: { label: 'model', tone: 'violet', hint: 'Gegenereerd door een taalmodel' },
  graphify: { label: 'Graphify', tone: 'blue', hint: 'Uit de Graphify code-index' },
  github: { label: 'GitHub', tone: 'blue', hint: 'Rechtstreeks uit je GitHub-repository' },
  external: { label: 'extern', tone: 'blue', hint: 'Van een externe dienst (bijvoorbeeld een videoprovider)' },
  automation: { label: 'automation', tone: 'amber', hint: 'Gemaakt door een geplande workflow' },
  demo: { label: DEMO_LABEL, tone: 'amber', hint: 'Voorbeelddata, niet echt' },
};

/** Always shows where data came from: Graphify, your memory, a model, or demo. */
export function OriginBadge({ origin, detail }: { origin: DataOrigin; detail?: string }) {
  const o = ORIGIN[origin];
  return (
    <Chip tone={o.tone} title={detail ? `${o.hint} — ${detail}` : o.hint}>
      <span className="sr-only">Bron: </span>
      {o.label}
    </Chip>
  );
}

const RISK_TONE: Record<RiskLevel, Tone> = { low: 'mint', medium: 'amber', high: 'rose', critical: 'rose' };
const RISK_LABEL: Record<RiskLevel, string> = { low: 'laag risico', medium: 'middel risico', high: 'hoog risico', critical: 'kritiek' };

export function RiskBadge({ risk }: { risk: RiskLevel }) {
  return <Chip tone={RISK_TONE[risk]}>{RISK_LABEL[risk]}</Chip>;
}

export function StatusDot({ tone = 'cyan', label }: { tone?: Tone; label: string }) {
  const color = { cyan: 'var(--cyan)', violet: 'var(--violet)', amber: 'var(--amber)', rose: 'var(--rose)', mint: 'var(--ok)', nav: 'var(--nav)', blue: 'var(--blue)', neutral: 'var(--muted)' }[tone];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color }}>
      <span className="ui-dot" aria-hidden="true" />
      <span style={{ color: 'var(--text)', font: '12px var(--font-mono)' }}>{label}</span>
    </span>
  );
}

type ButtonVariant = 'default' | 'primary' | 'approve' | 'danger';
export function Button({
  variant = 'default',
  small,
  className = '',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; small?: boolean; ref?: Ref<HTMLButtonElement> }) {
  const v = variant === 'default' ? '' : `ui-btn--${variant}`;
  return <button type={type} className={`ui-btn ${v} ${small ? 'ui-btn--small' : ''} ${className}`} {...rest} />;
}

export function Field({ label, children, hint }: { label: string; children: (id: string) => ReactNode; hint?: string }) {
  const id = useId();
  return (
    <div className="ui-field">
      <label className="ui-field__label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      {hint && <small style={{ color: 'var(--faint)', fontSize: 12 }}>{hint}</small>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-state" role="status">
      <strong style={{ color: 'var(--text)' }}>{title}</strong>
      {children}
      {action}
    </div>
  );
}

export function LoadingState({ label = 'Laden' }: { label?: string }) {
  return (
    <div className="ui-loading" role="status" aria-live="polite">
      <span className="ui-loading__bar" aria-hidden="true" />
      {label}…
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="ui-state ui-state--error" role="alert">
      <strong>Dit lukte niet</strong>
      <span>{error}</span>
      {onRetry && (
        <Button small onClick={onRetry}>
          Opnieuw proberen
        </Button>
      )}
    </div>
  );
}

export function DemoBanner({ children }: { children?: ReactNode }) {
  return (
    <div className="ui-demo-banner" role="note">
      <span className="ui-dot" aria-hidden="true" />
      <strong>{DEMO_LABEL}</strong>
      <span>{children ?? 'Je bekijkt voorbeelddata in een aparte demo-database. Schakel in Settings naar Live Mode voor je eigen gegevens.'}</span>
    </div>
  );
}

export function Clock({ now: fixed }: { now?: Date }) {
  const [now, setNow] = useState(() => fixed ?? new Date());
  useEffect(() => {
    if (fixed) return;
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [fixed]);
  const time = now.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const date = now.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <div className="ui-clock">
      <time className="ui-clock__time" dateTime={now.toISOString()}>
        {time}
      </time>
      <span className="ui-clock__date">{date}</span>
    </div>
  );
}

const CONNECTION: Record<ConnectionState | 'stale', { tone: Tone; label: string }> = {
  connected: { tone: 'mint', label: 'verbonden' },
  not_configured: { tone: 'neutral', label: 'niet geconfigureerd' },
  error: { tone: 'rose', label: 'fout' },
  demo: { tone: 'amber', label: 'demo' },
  stale: { tone: 'amber', label: 'verouderd' },
};

/** Real connection state of a provider, in words and colour. */
export function ConnectionBadge({ state, stale }: { state: ConnectionState; stale?: boolean }) {
  const c = CONNECTION[stale && state === 'connected' ? 'stale' : state];
  return (
    <Chip tone={c.tone}>
      <span className="sr-only">Status: </span>
      {c.label}
    </Chip>
  );
}

export function connectionLabel(state: ConnectionState, stale?: boolean): string {
  return CONNECTION[stale && state === 'connected' ? 'stale' : state].label;
}

export function connectionTone(state: ConnectionState, stale?: boolean): Tone {
  return CONNECTION[stale && state === 'connected' ? 'stale' : state].tone;
}

/** Shown when a refresh failed and the data on screen is older than it looks. */
export function StaleNotice({ updatedAt, onRetry }: { updatedAt?: Date; onRetry?: () => void }) {
  const time = updatedAt?.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  return (
    <p className="ui-stale" role="status">
      <span className="ui-dot" aria-hidden="true" />
      Verouderd{time ? `: laatst bijgewerkt om ${time}` : ''}. Verversen mislukt.
      {onRetry && (
        <button type="button" className="ui-link" onClick={onRetry}>
          Opnieuw proberen
        </button>
      )}
    </p>
  );
}

/** Which data set you are looking at. Always visible in the status bar. */
export function ModeBadge({ mode, onClick }: { mode: AppMode; onClick?: () => void }) {
  const demo = mode === 'demo';
  return (
    <button type="button" className={`ui-mode ui-mode--${mode}`} onClick={onClick} aria-label={`Modus: ${demo ? 'Demo' : 'Live'}. Wijzigen in Settings.`}>
      <span className="ui-dot" aria-hidden="true" />
      {demo ? 'DEMO MODE' : 'LIVE'}
    </button>
  );
}
