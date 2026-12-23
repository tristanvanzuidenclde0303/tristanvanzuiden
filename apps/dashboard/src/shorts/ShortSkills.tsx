import type { ShortSkill } from '@sbos/types';
import { Chip, ErrorState, Panel, RiskBadge } from '@sbos/ui';
import { api } from '../api';
import { useApi } from '../useApi';
import '../connectors/connectors.css';

const TEST: Record<ShortSkill['test']['state'], { label: string; tone: 'mint' | 'amber' | 'rose' | 'neutral' }> = { ok: { label: 'werkt', tone: 'mint' }, warn: { label: 'let op', tone: 'amber' }, fail: { label: 'fout', tone: 'rose' }, todo: { label: 'nog niet getest', tone: 'neutral' } };

/** The seventeen fixed skills behind the Shorts: what each may do, may never do, and whether it worked last time. */
export function ShortSkills() {
  const list = useApi(() => api.shortSkills(), []);
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (!Array.isArray(list.data)) return null;
  return (
    <Panel title={`Skills voor Shorts (${list.data.length})`}>
      <p className="muted small">Deze skills zitten vast in de app. De test komt van je laatste echte Short.</p>
      <ul className="cx-list">
        {list.data.map((s) => (
          <li key={s.id}>
            <details className="cx-row">
              <summary>
                <span className="cx-row__name">{s.name}</span>
                <Chip tone={TEST[s.test.state].tone}>{TEST[s.test.state].label}</Chip>
                <span className="muted small cx-row__paid">{s.cost}</span>
              </summary>
              <div className="stack-s cx-row__body">
                <p>{s.goal}</p>
                <dl className="cx-facts">
                  {(
                    [
                      ['Mag wel', s.may.join('. ')],
                      ['Mag nooit', s.never.join('. ')],
                      ['Tools', s.tools.join(', ')],
                      ['Connectors', s.connectors.join(', ') || 'geen'],
                      ['Levert op', s.output],
                      ['Versie', s.version],
                      ['Test', s.test.detail],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>Risico</dt>
                    <dd>
                      <RiskBadge risk={s.risk} />
                    </dd>
                  </div>
                </dl>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
