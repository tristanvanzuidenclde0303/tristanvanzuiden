import type { ReactNode } from 'react';
import { ENTITY_LABELS, type BrainEntity, type EntityStatus } from '@sbos/types';
import { Chip, OriginBadge } from '@sbos/ui';

export const STATUS_LABELS: Record<EntityStatus, string> = {
  draft: 'concept',
  open: 'open',
  active: 'actief',
  waiting: 'wacht',
  done: 'klaar',
  archived: 'gearchiveerd',
};

export function formatDate(iso: string | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** First sentence of a text, for a short page intro; the rest goes behind "Meer uitleg". */
export function splitIntro(intro: string): [string, string] {
  const m = /^(.+?[.!?])\s+(?=[A-Z0-9"“(])/.exec(intro);
  return m ? [m[1], intro.slice(m[0].length)] : [intro, ''];
}

export function SectionHeader({ title, intro, actions }: { title: string; intro?: string; actions?: ReactNode }) {
  const [lead, more] = intro ? splitIntro(intro) : ['', ''];
  return (
    <header className="section-head">
      <div className="section-head__text">
        <h1 className="section-head__title">{title}</h1>
        {lead && <p className="section-head__intro">{lead}</p>}
        {more && (
          <details className="section-head__more">
            <summary>Meer uitleg</summary>
            <p>{more}</p>
          </details>
        )}
      </div>
      {actions && <div className="section-head__actions">{actions}</div>}
    </header>
  );
}

export function EntityRow({ entity, onOpen, extra }: { entity: BrainEntity; onOpen?: (id: string) => void; extra?: ReactNode }) {
  const content = (
    <>
      <span className="entity-row__kind mono">{ENTITY_LABELS[entity.kind]}</span>
      <span className="entity-row__title">{entity.title}</span>
      <span className="entity-row__meta">
        <Chip>{STATUS_LABELS[entity.status]}</Chip>
        <OriginBadge origin={entity.source.origin} detail={entity.source.detail} />
        {entity.tags.slice(0, 3).map((t) => (
          <Chip key={t}>#{t}</Chip>
        ))}
        {extra}
      </span>
    </>
  );
  return (
    <li className="entity-row">
      {onOpen ? (
        <button type="button" className="entity-row__btn" onClick={() => onOpen(entity.id)}>
          {content}
        </button>
      ) : (
        <div className="entity-row__btn">{content}</div>
      )}
    </li>
  );
}

export function Pre({ children, label }: { children: string; label?: string }) {
  return (
    <pre className="pre" aria-label={label} tabIndex={0}>
      {children}
    </pre>
  );
}

export function Diff({ diff }: { diff: string }) {
  return (
    <pre className="pre diff" aria-label="Diff" tabIndex={0}>
      {diff.split('\n').map((line, i) => (
        <span
          key={i}
          className={
            line.startsWith('+++') || line.startsWith('---')
              ? 'diff__file'
              : line.startsWith('+')
                ? 'diff__add'
                : line.startsWith('-')
                  ? 'diff__del'
                  : line.startsWith('@@')
                    ? 'diff__hunk'
                    : ''
          }
        >
          {line}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}
