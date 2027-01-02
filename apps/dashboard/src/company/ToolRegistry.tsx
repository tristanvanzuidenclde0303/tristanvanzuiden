import { useState } from 'react';
import type { ToolRegistryStatus } from '@sbos/types';
import { ErrorState, LoadingState, RiskBadge, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import type { Signal } from './labels';
import '../home/home.css';
import './company.css';

export const TOOL_REGISTRY_STATUS: Record<ToolRegistryStatus, { label: string; signal: Signal }> = {
  connected: { label: 'Verbonden', signal: 'teal' },
  read_only: { label: 'Alleen lezen', signal: 'teal' },
  permission: { label: 'Toestemming nodig', signal: 'gold' },
  not_connected: { label: 'Niet verbonden', signal: 'silver' },
  error: { label: 'Fout', signal: 'rose' },
};

/** Every connection and capability: status, what goes outside, risk, tools and which agents use it. */
export function ToolRegistry({ mode }: SectionProps) {
  const entries = useApi(() => api.toolRegistry(), [mode], 30_000);
  const agents = useApi(() => api.agents(), [mode], 60_000);
  const names = new Map(agents.data?.map((a) => [a.id, a.name]));
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="company">
      <SectionHeader
        title="Tools"
        intro="Alle koppelingen en mogelijkheden van je agents. Per tool zie je of hij werkt, wat er naar buiten gaat, hoe riskant hij is en welke agents hem gebruiken. Wat iets verstuurt of wijzigt, vraagt altijd eerst jouw goedkeuring."
      />
      {entries.loading && <LoadingState label="Tools laden" />}
      {entries.error && !entries.data && <ErrorState error={entries.error} onRetry={entries.reload} />}
      {entries.stale && <StaleNotice updatedAt={entries.updatedAt} onRetry={entries.reload} />}
      <ul className="registry-grid">
        {entries.data?.map((e) => {
          const s = TOOL_REGISTRY_STATUS[e.status];
          const expanded = open === e.id;
          return (
            <li key={e.id} className={`glass registry-card sig--${s.signal}`}>
              <header className="registry-card__head">
                <h2 className="registry-card__name">{e.name}</h2>
                <span className="sig-pill">
                  <span className="sig-dot" aria-hidden="true" /> {s.label}
                </span>
              </header>
              <p className="small">{e.description}</p>
              <p className="small muted">{e.detail}</p>
              <dl className="registry-facts small">
                <div>
                  <dt>Gaat naar buiten</dt>
                  <dd>{e.sends}</dd>
                </div>
                <div>
                  <dt>Risico</dt>
                  <dd>
                    <RiskBadge risk={e.risk} /> {e.needsApproval && <span className="sig-text--gold">deels met goedkeuring</span>}
                  </dd>
                </div>
                <div>
                  <dt>Agents</dt>
                  <dd>{e.agents.length ? e.agents.map((a) => names.get(a) ?? a).join(', ') : <span className="muted">geen</span>}</dd>
                </div>
              </dl>
              {e.tools.length > 0 && (
                <>
                  <button type="button" className="link-button small" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : e.id)}>
                    {expanded ? 'Tools verbergen' : `${e.tools.length} ${e.tools.length === 1 ? 'tool' : 'tools'} tonen`}
                  </button>
                  {expanded && (
                    <ul className="plain-list small registry-tools">
                      {e.tools.map((t) => (
                        <li key={t.name}>
                          <span className="mono">{t.name}</span> <RiskBadge risk={t.risk} />
                          {t.policy === 'approval' && <span className="sig-text--gold"> goedkeuring</span>}
                          {t.external && <span className="muted"> · extern</span>}
                          <span className="block muted">{t.description}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
