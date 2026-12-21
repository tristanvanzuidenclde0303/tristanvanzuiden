import { ErrorState, LoadingState, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useApi } from '../useApi';
import { useHashItem } from '../hashItem';
import { SectionHeader } from '../components/common';
import { AgentDetail, AgentTile } from './AgentCard';
import '../home/home.css';
import './company.css';

/** The twelve agents. #/agents/<id> opens one. */
export function AgentsPage({ mode, navigate }: SectionProps) {
  const agents = useApi(() => api.agents(), [mode], 4000);
  const selected = useHashItem();
  const agent = agents.data?.find((a) => a.id === selected) ?? agents.data?.[0];

  return (
    <div className="company">
      <SectionHeader
        title="Agents"
        intro="Twaalf digitale medewerkers. Elke agent mag alleen zijn eigen skills en tools gebruiken. Wat extern gaat of iets wijzigt, wacht altijd op jouw goedkeuring."
      />
      {agents.loading && <LoadingState label="Agents laden" />}
      {agents.error && !agents.data && <ErrorState error={agents.error} onRetry={agents.reload} />}
      {agents.stale && <StaleNotice updatedAt={agents.updatedAt} onRetry={agents.reload} />}
      {agents.data && agent && (
        <div className="agents-layout">
          <nav aria-label="Kies een agent">
            <ul className="agent-grid agent-grid--list">
              {agents.data.map((a) => (
                <li key={a.id} className={a.id === agent.id ? 'is-current' : undefined}>
                  <AgentTile agent={a} href={`#/agents/${a.id}`} />
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <AgentDetail agent={agent} onOpenJob={(id) => navigate('queue', id)} />
            <p className="small muted agent-workspace">
              Werkplek:{' '}
              <a href={`#/${agent.workspace}`} className="link-button">
                {agent.workspace}
              </a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
