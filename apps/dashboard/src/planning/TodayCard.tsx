import { useEffect } from 'react';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { PLANNING_CHANGED, openTasks, planningChanged } from './WeekPlanning';
import './planning.css';

/** Today's week list in short, for the overview. */
export function TodayCard() {
  const plan = useApi(() => api.planning(), [], 60_000);
  const act = useAction(async (date: string, id: string) => (await api.setWeekTask(date, id, 'done'), planningChanged()));
  const { reload } = plan;
  useEffect(() => {
    window.addEventListener(PLANNING_CHANGED, reload);
    return () => window.removeEventListener(PLANNING_CHANGED, reload);
  }, [reload]);
  const day = plan.data?.days?.find((d) => d.date === plan.data!.today);
  if (!day) return null;
  const open = openTasks(day);
  return (
    <section className="glass side-card" aria-labelledby="today-plan">
      <h2 id="today-plan" className="home__heading">
        <a href="#/planning">Weekplanning vandaag</a>
      </h2>
      <p className="muted small">{day.tasks.length === 0 ? 'Vrije dag.' : open.length === 0 ? 'Alles is klaar.' : `${day.tasks.length - open.length} van ${day.tasks.length} klaar`}</p>
      <ul className="wplan__short">
        {open.slice(0, 5).map((t) => (
          <li key={t.id}>
            <label>
              <input type="checkbox" checked={false} disabled={act.busy} onChange={() => void act.run(day.date, t.id)} />
              <span>{t.title}</span>
            </label>
          </li>
        ))}
      </ul>
      {act.error && <p className="error small">{act.error}</p>}
    </section>
  );
}
