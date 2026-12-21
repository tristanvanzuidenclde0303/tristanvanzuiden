import { useEffect, useRef, useState } from 'react';
import type { AgentId } from '@sbos/types';
import { ErrorState, LoadingState, StaleNotice } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useApi } from '../useApi';
import { useHashItem } from '../hashItem';
import { SectionHeader } from '../components/common';
import { Tabs } from '../components/Tabs';
import { AgentDetail } from './AgentCard';
import { OrchestratorPanel } from './Orchestrator';
import { PauseButton, TeamCard } from './TeamCard';
import { Workshop } from './Workshop';
import { AGENT_STATUS } from './labels';
import '../home/home.css';
import './company.css';
import './team.css';

type View = 'team' | 'workshop';
const VIEW_KEY = 'sbos.agents.view';
const VIEWS = [
  { id: 'team', label: 'Team' },
  { id: 'workshop', label: 'Werkplaats' },
] as const;

const readView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'workshop' ? 'workshop' : 'team';
  } catch {
    return 'team';
  }
};

/** Your digital team: the Orchestrator, every agent at a glance, and a workshop to watch them work. #/agents/<id> opens one. */
export function AgentsPage({ mode, navigate }: SectionProps) {
  const agents = useApi(() => api.agents(), [mode], 4000);
  const orch = useApi(() => api.orchestrator(), [mode], 4000);
  const selected = useHashItem();
  const [view, setView] = useState<View>(readView);
  const agent = agents.data?.find((a) => a.id === selected);
  const reload = () => {
    agents.reload();
    orch.reload();
  };
  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };
  const open = (id: AgentId) => (window.location.hash = `#/agents/${id}`);
  const go = navigate as (section: string, id?: string) => void;

  const list = agents.data ?? [];
  const working = list.filter((a) => a.status === 'working').length;
  const waiting = list.filter((a) => a.status === 'waiting').length;
  const paused = list.filter((a) => a.paused).length;

  return (
    <div className="company team-page">
      <SectionHeader
        title="Agents"
        intro="Je digitale team. Jarvis is de Orchestrator: hij verdeelt elke opdracht over de agents. Elke agent maakt eerst een plan; gevoelige stappen wachten in het Approval Center."
      />
      {agents.loading && <LoadingState label="Agents laden" />}
      {agents.error && !agents.data && <ErrorState error={agents.error} onRetry={agents.reload} />}
      {agents.stale && <StaleNotice updatedAt={agents.updatedAt} onRetry={reload} />}

      {agents.data && (
        <>
          <p className="team-summary">
            <span>
              <strong>{working}</strong> aan het werk
            </span>
            <span>
              <strong>{waiting}</strong> wacht op jou
            </span>
            <span>
              <strong>{paused}</strong> gepauzeerd
            </span>
            <span className="muted">{list.length} agents</span>
          </p>

          <OrchestratorPanel items={orch.data} agents={list} error={!!orch.error} navigate={go} />

          <Tabs id="agents-view" label="Weergave" tabs={VIEWS} value={view} onChange={choose} />
          <div id="agents-view-panel" role="tabpanel" aria-labelledby={`agents-view-tab-${view}`}>
            {view === 'team' ? (
              <ul className="team-grid">
                {list.map((a) => (
                  <li key={a.id}>
                    <TeamCard agent={a} onDetails={() => open(a.id)} onChanged={reload} />
                  </li>
                ))}
              </ul>
            ) : (
              <Workshop agents={list} current={orch.data?.[0]} onOpen={open} />
            )}
          </div>
        </>
      )}

      {agent && (
        <AgentDrawer title={agent.name} signal={AGENT_STATUS[agent.status].signal} onClose={() => (window.location.hash = '#/agents')}>
          <AgentDetail
            agent={agent}
            onOpenJob={(id) => navigate('queue', id)}
            onApprovals={() => navigate('approvals')}
            actions={
              <>
                <PauseButton agent={agent} onChanged={reload} small={false} />
                <a href={`#/${agent.workspace}`} className="ui-btn">
                  Werkplek openen
                </a>
              </>
            }
          />
        </AgentDrawer>
      )}
    </div>
  );
}

/** Details slide in from the right; Escape, the close button or a click beside it closes them. */
function AgentDrawer({ title, signal, onClose, children }: { title: string; signal: string; onClose: () => void; children: React.ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      back?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="drawer-layer">
      <button type="button" className="drawer-backdrop" aria-label="Details sluiten" tabIndex={-1} onClick={onClose} />
      <div className={`drawer sig--${signal}`} role="dialog" aria-modal="true" aria-label={`Details van ${title}`}>
        <button ref={close} type="button" className="drawer__close" onClick={onClose} aria-label="Sluiten">
          ×
        </button>
        {children}
      </div>
    </div>
  );
}
