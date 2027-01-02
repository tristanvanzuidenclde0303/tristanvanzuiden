import { useState } from 'react';
import type { BrainEntity, PlannedTask } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { TaskRow } from './TaskEditor';
import { dayLabel, minutes, todayIso, type WorkData } from './shared';

const CAPACITY = [
  { value: 240, label: '4 uur' },
  { value: 360, label: '6 uur' },
  { value: 480, label: '8 uur' },
];

/** The real record behind a planned item (the plan may be a moment older than the list). */
const fresh = (p: PlannedTask, data: WorkData): BrainEntity => data.tasks.find((t) => t.id === p.task.id) ?? p.task;

export function DayView({ data, version }: { data: WorkData; version: number }) {
  const [date, setDate] = useState(todayIso());
  const [capacity, setCapacity] = useState(360);
  const plan = useApi(() => api.workDay(date, capacity), [date, capacity, version]);
  const p = plan.data;
  const full = p ? Math.min(100, (p.plannedMin / p.capacityMin) * 100) : 0;
  return (
    <div className="stack">
      <Panel
        title={date === todayIso() ? 'Vandaag' : dayLabel(date)}
        actions={
          <div className="inline-form">
            <input className="ui-input" type="date" aria-label="Dag" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <select className="ui-select" aria-label="Beschikbare tijd" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))}>
              {CAPACITY.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label} werktijd
                </option>
              ))}
            </select>
          </div>
        }
      >
        {plan.loading && !p && <LoadingState />}
        {plan.error && <ErrorState error={plan.error} onRetry={plan.reload} />}
        {p && (
          <div className="stack-s">
            <p className="muted small">
              {dayLabel(p.date)} · {minutes(p.plannedMin)} gepland van {minutes(p.capacityMin)}. Eerst wat gepland, te laat of die dag af moet; daarna je belangrijkste taken tot de dag vol is.
            </p>
            <div className="progress" role="progressbar" aria-label="Dag gevuld" aria-valuenow={p.plannedMin} aria-valuemin={0} aria-valuemax={p.capacityMin}>
              <span style={{ width: `${full}%` }} />
            </div>
            {p.items.length === 0 ? (
              <EmptyState title="Niets gepland">Geef taken een deadline, een planningsdatum of een prioriteit; dan verschijnen ze hier.</EmptyState>
            ) : (
              <ul className="work-list">
                {p.items.map((item) => (
                  <TaskRow key={item.task.id} task={fresh(item, data)} data={data} note={`${item.reason} · ${minutes(item.minutes)}`} />
                ))}
              </ul>
            )}
          </div>
        )}
      </Panel>
      {p && p.blocked.length > 0 && (
        <Panel title="Wacht op iets anders">
          <ul className="work-list">
            {p.blocked.map((item) => (
              <TaskRow key={item.task.id} task={fresh(item, data)} data={data} note={`wacht op: ${item.blockedBy.map((b) => b.title).join(', ')}`} />
            ))}
          </ul>
        </Panel>
      )}
      {p && p.later.length > 0 && (
        <Panel title="Past er niet meer in">
          <ul className="work-list">
            {p.later.map((item) => (
              <TaskRow key={item.task.id} task={fresh(item, data)} data={data} note={`${item.reason} · ${minutes(item.minutes)}`} />
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function WeekView({ data, version }: { data: WorkData; version: number }) {
  const [start, setStart] = useState<string>();
  const week = useApi(() => api.workWeek(start), [start, version]);
  const schedule = useAction((id: string, date: string) => api.updateEntity(id, { meta: { ...data.tasks.find((t) => t.id === id)?.meta, scheduledFor: date } }));
  const w = week.data;
  const shift = (days: number) => {
    if (!w) return;
    const d = new Date(`${w.weekStart}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    setStart(d.toISOString().slice(0, 10));
  };
  const today = todayIso();
  return (
    <div className="stack">
      <Panel
        title={w ? `Week van ${dayLabel(w.weekStart)}` : 'Week'}
        actions={
          <div className="inline-actions">
            <Button small onClick={() => shift(-7)} aria-label="Vorige week">
              ‹ Vorige
            </Button>
            <Button small onClick={() => setStart(undefined)}>
              Deze week
            </Button>
            <Button small onClick={() => shift(7)} aria-label="Volgende week">
              Volgende ›
            </Button>
          </div>
        }
      >
        {week.loading && !w && <LoadingState />}
        {week.error && <ErrorState error={week.error} onRetry={week.reload} />}
        {w && (
          <ol className="work-week">
            {w.days.map((d) => (
              <li key={d.date} className={`work-day ${d.date === today ? 'is-today' : ''}`} aria-current={d.date === today ? 'date' : undefined}>
                <h3 className="work-day__head">
                  <span>{dayLabel(d.date, true)}</span>
                  {d.plannedMin > 0 && <span className="mono muted small">{minutes(d.plannedMin)}</span>}
                </h3>
                {d.items.length === 0 ? (
                  <p className="muted small">vrij</p>
                ) : (
                  <ul className="work-day__items">
                    {d.items.map((item) =>
                      item.projected ? (
                        <li key={item.task.id} className="work-day__projected">
                          <span>{item.task.title}</span>
                          <Chip tone="cyan">komt terug</Chip>
                        </li>
                      ) : (
                        <li key={item.task.id}>
                          <span className={item.task.status === 'done' ? 'is-done' : ''}>{item.task.title}</span>
                          <span className="muted small">
                            {item.reason}
                            {item.blockedBy.length ? ` · wacht op ${item.blockedBy.map((b) => b.title).join(', ')}` : ''}
                          </span>
                        </li>
                      ),
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </Panel>
      {w && w.unscheduled.length > 0 && (
        <Panel title="Nog in te plannen">
          <p className="muted small">Belangrijke open taken zonder datum. Kies een dag om ze in te plannen.</p>
          <ul className="work-list">
            {w.unscheduled.map((item) => (
              <li key={item.task.id} className="work-task">
                <div className="work-task__row">
                  <span className="work-task__title">{item.task.title}</span>
                  <span className="muted small">{item.reason}</span>
                  <select
                    className="ui-select"
                    aria-label={`Plan ${item.task.title} op`}
                    value=""
                    onChange={async (e) => e.target.value && (await schedule.run(item.task.id, e.target.value)) && data.reload()}
                  >
                    <option value="">plan op…</option>
                    {w.days.map((d) => (
                      <option key={d.date} value={d.date}>
                        {dayLabel(d.date, true)}
                      </option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
          {schedule.error && <ErrorState error={schedule.error} />}
        </Panel>
      )}
    </div>
  );
}
