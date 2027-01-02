import { useRef, useState, type KeyboardEvent } from 'react';
import { ErrorState, LoadingState } from '@sbos/ui';
import { api } from '../api';
import { useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import { DayView, WeekView } from '../work/Plans';
import { ProposalsView } from '../work/Proposals';
import { GoalsView, ProjectsView } from '../work/ProjectsView';
import type { WorkData } from '../work/shared';
import '../work/work.css';

const TABS = [
  { id: 'today', label: 'Vandaag' },
  { id: 'week', label: 'Week' },
  { id: 'projects', label: 'Projecten' },
  { id: 'goals', label: 'Doelen' },
  { id: 'proposals', label: 'Voorstellen' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Work and projects: day and week planning, projects with tasks and notes, goals, and proposals you confirm. */
export function Projects() {
  const [tab, setTab] = useState<TabId>('today');
  const [version, setVersion] = useState(0);
  const tasks = useApi(() => api.entities({ kind: 'task', limit: 1000 }), [version]);
  const projects = useApi(() => api.entities({ kind: 'project', limit: 500 }), [version]);
  const goals = useApi(() => api.entities({ kind: 'goal', limit: 500 }), [version]);
  const notes = useApi(() => api.entities({ kind: 'note', limit: 1000 }), [version]);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const reload = () => setVersion((v) => v + 1);
  const all = [tasks, projects, goals, notes];
  const error = all.find((s) => s.error)?.error;
  const ready = all.every((s) => s.data);
  const data: WorkData = { tasks: tasks.data ?? [], projects: projects.data ?? [], goals: goals.data ?? [], notes: notes.data ?? [], reload };

  const onKey = (e: KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : undefined;
    if (next === undefined) return;
    e.preventDefault();
    const j = (next + TABS.length) % TABS.length;
    setTab(TABS[j].id);
    refs.current[j]?.focus();
  };

  return (
    <div className="stack">
      <SectionHeader title="Werk & projecten" intro="Je dag, je week, projecten met taken en notities, en doelen. Voorstellen van de assistent veranderen niets tot je ze accepteert." />
      <div className="tabs" role="tablist" aria-label="Onderdelen">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => void (refs.current[i] = el)}
            type="button"
            role="tab"
            id={`work-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="work-panel"
            tabIndex={tab === t.id ? 0 : -1}
            className="tab"
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id="work-panel" role="tabpanel" aria-labelledby={`work-tab-${tab}`}>
        {error && <ErrorState error={error} onRetry={reload} />}
        {!ready && !error && <LoadingState />}
        {ready && tab === 'today' && <DayView data={data} version={version} />}
        {ready && tab === 'week' && <WeekView data={data} version={version} />}
        {ready && tab === 'projects' && <ProjectsView data={data} />}
        {ready && tab === 'goals' && <GoalsView data={data} />}
        {ready && tab === 'proposals' && <ProposalsView data={data} onChanged={reload} />}
      </div>
    </div>
  );
}
