import { useState } from 'react';
import { WEEKDAYS, WEEK_VERSION_LABEL, type Planning, type WeekDay, type WeekTask, type WeekTaskState, type WeekVersion } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, Field, LoadingState, Panel } from '@sbos/ui';
import { api, type WeekTaskInput } from '../api';
import { SectionHeader } from '../components/common';
import { useAction, useApi } from '../useApi';
import './planning.css';

type Task = WeekDay['tasks'][number];
export const PLANNING_CHANGED = 'sbos:planning';
export const planningChanged = () => window.dispatchEvent(new Event(PLANNING_CHANGED));

export const openTasks = (d: WeekDay) => d.tasks.filter((t) => t.state === 'open');
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const nice = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
const STATE_TEXT: Partial<Record<WeekTaskState, string>> = { moved: 'naar de volgende werkdag', skipped: 'niet nodig' };

export function WeekPlanning() {
  const [start, setStart] = useState<string>();
  const [picked, setPicked] = useState<string>();
  const plan = useApi(() => api.planning(start), [start], 60_000);
  const act = useAction(async (fn: () => Promise<unknown>) => (await fn(), plan.reload(), planningChanged(), true));
  const p = plan.data;
  const day = p?.days?.find((d) => d.date === picked) ?? p?.days?.find((d) => d.date === p.today) ?? p?.days?.[0];
  const go = (days: number) => {
    if (!p) return;
    setPicked(undefined);
    setStart(shift(p.days[0].date, days));
  };
  return (
    <div className="stack">
      <SectionHeader title="Weekplanning" intro="Vink af wat klaar is. Aan het eind van je dag vraagt het dashboard wat er nog open staat." />
      {plan.loading && <LoadingState />}
      {plan.error && !p && <ErrorState error={plan.error} onRetry={plan.reload} />}
      {act.error && <ErrorState error={act.error} />}
      {p?.days && day && (
        <>
          <Version p={p} day={day} save={(s) => act.run(() => api.planningSettings(s))} />
          <nav className="wplan__week" aria-label="Dagen van de week">
            <Button small onClick={() => go(-7)} aria-label="Vorige week">
              ‹
            </Button>
            <ul>
              {p.days.map((d) => {
                const open = openTasks(d).length;
                return (
                  <li key={d.date}>
                    <button type="button" className={`wplan__day ${d.date === p.today ? 'is-today' : ''}`} aria-pressed={d.date === day.date} onClick={() => setPicked(d.date)}>
                      <strong>{WEEKDAYS[d.weekday - 1].slice(0, 2)}</strong>
                      <span className="small muted">{d.tasks.length === 0 ? 'vrij' : open === 0 ? 'klaar' : `${open} open`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <Button small onClick={() => go(7)} aria-label="Volgende week">
              ›
            </Button>
          </nav>
          <Day key={day.date} day={day} groups={[...new Set(p.days.flatMap((d) => d.tasks.map((t) => t.group)))]} busy={act.busy} run={(fn) => act.run(fn)} />
        </>
      )}
    </div>
  );
}

function Version({ p, day, save }: { p: Planning; day: WeekDay; save: (s: { askAt?: string; holidayUntil?: string | null }) => void }) {
  const holiday = day.version === 'vakantie';
  return (
    <div className="wplan__version">
      <Chip tone={holiday ? 'amber' : 'cyan'}>{WEEK_VERSION_LABEL[day.version]}</Chip>
      <label className="small">
        Vakantie tot en met <input type="date" className="ui-input ui-input--inline" value={p.settings.holidayUntil ?? ''} onChange={(e) => save({ holidayUntil: e.target.value || null })} />
      </label>
      <label className="small">
        Vraag mij om <input type="time" className="ui-input ui-input--inline" value={p.settings.askAt} onChange={(e) => e.target.value && save({ askAt: e.target.value })} />
      </label>
    </div>
  );
}

function Day({ day, groups, busy, run }: { day: WeekDay; groups: string[]; busy: boolean; run: (fn: () => Promise<unknown>) => Promise<unknown> }) {
  const [adding, setAdding] = useState(false);
  const done = day.tasks.filter((t) => t.state !== 'open').length;
  const byGroup = [...new Set(day.tasks.map((t) => t.group))].map((g) => [g, day.tasks.filter((t) => t.group === g)] as const);
  return (
    <Panel
      title={`${WEEKDAYS[day.weekday - 1]} ${nice(day.date)}`}
      actions={
        <Button small variant="primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
          Taak toevoegen
        </Button>
      }
    >
      {adding && <TaskForm day={day} groups={groups} busy={busy} onCancel={() => setAdding(false)} onSave={async (t) => (await run(() => api.addWeekTask(t))) && setAdding(false)} />}
      {day.tasks.length === 0 ? (
        <EmptyState title="Vrije dag">Er staat niets gepland. Voeg zelf iets toe als dat nodig is.</EmptyState>
      ) : (
        <>
          <p className="wplan__progress">
            <progress max={day.tasks.length} value={done} aria-label="Voortgang van de dag" />
            <span className="small muted">
              {done} van {day.tasks.length} klaar
            </span>
          </p>
          <div className="wplan__groups">
            {byGroup.map(([group, tasks]) => (
              <section key={group} className="wplan__group">
                <h3>
                  {group} <span className="small muted">{tasks.filter((t) => t.state !== 'open').length}/{tasks.length}</span>
                </h3>
                <ul>
                  {tasks.map((t) => (
                    <Row key={t.id} t={t} day={day} groups={groups} busy={busy} run={run} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}

function Row({ t, day, groups, busy, run }: { t: Task; day: WeekDay; groups: string[]; busy: boolean; run: (fn: () => Promise<unknown>) => Promise<unknown> }) {
  const [mode, setMode] = useState<'' | 'menu' | 'edit' | 'delete'>('');
  const set = (state: WeekTaskState) => run(() => api.setWeekTask(day.date, t.id, state));
  return (
    <li className={t.state === 'open' ? '' : 'is-done'}>
      <div className="wplan__row">
        <label>
          <input type="checkbox" checked={t.state === 'done'} disabled={busy} onChange={(e) => void set(e.target.checked ? 'done' : 'open')} />
          <span>
            {t.title}
            {(t.note || t.from || STATE_TEXT[t.state]) && <small className="muted">{[STATE_TEXT[t.state], t.from && `van ${nice(t.from)}`, t.note].filter(Boolean).join(', ')}</small>}
          </span>
        </label>
        <button type="button" className="wplan__more" aria-label={`Meer bij ${t.title}`} aria-expanded={mode !== ''} onClick={() => setMode(mode ? '' : 'menu')}>
          ⋯
        </button>
      </div>
      {mode === 'menu' && (
        <div className="wplan__menu">
          {t.state === 'open' ? (
            <>
              <Button small disabled={busy} onClick={() => void set('moved').then(() => setMode(''))}>
                Volgende werkdag
              </Button>
              <Button small disabled={busy} onClick={() => void set('skipped').then(() => setMode(''))}>
                Niet nodig
              </Button>
            </>
          ) : (
            <Button small disabled={busy} onClick={() => void set('open').then(() => setMode(''))}>
              Weer openzetten
            </Button>
          )}
          <Button small onClick={() => setMode('edit')}>
            Wijzigen
          </Button>
          <Button small variant="danger" onClick={() => setMode('delete')}>
            Verwijderen
          </Button>
        </div>
      )}
      {mode === 'delete' && (
        <div className="wplan__menu">
          <span className="small">{t.date ? 'Deze taak verwijderen?' : 'Verdwijnt uit elke week. Verwijderen?'}</span>
          <Button small variant="danger" disabled={busy} onClick={() => void run(() => api.removeWeekTask(t.id))}>
            Ja, verwijderen
          </Button>
          <Button small onClick={() => setMode('')}>
            Nee
          </Button>
        </div>
      )}
      {mode === 'edit' && <TaskForm task={t} day={day} groups={groups} busy={busy} onCancel={() => setMode('')} onSave={async (v) => (await run(() => api.updateWeekTask(t.id, { title: v.title, group: v.group, versions: v.versions }))) && setMode('')} />}
    </li>
  );
}

const BOTH: WeekVersion[] = ['normaal', 'vakantie'];
function TaskForm({ task, day, groups, busy, onSave, onCancel }: { task?: WeekTask; day: WeekDay; groups: string[]; busy: boolean; onSave: (t: WeekTaskInput) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [group, setGroup] = useState(task?.group ?? '');
  const [when, setWhen] = useState<'once' | 'week' | 'daily'>('once');
  const [versions, setVersions] = useState<WeekVersion[]>(task?.versions ?? BOTH);
  const weekday = WEEKDAYS[day.weekday - 1].toLowerCase();
  const weekly = task ? !task.date : when !== 'once';
  return (
    <form
      className="wplan__form"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onSave({ title: title.trim(), group: group.trim() || 'Overig', day: when === 'daily' ? 0 : day.weekday, ...(weekly ? {} : { date: day.date }), versions: weekly ? versions : BOTH });
      }}
    >
      <Field label="Wat moet er gebeuren?">{(id) => <input id={id} className="ui-input" value={title} maxLength={300} autoFocus onChange={(e) => setTitle(e.target.value)} />}</Field>
      <Field label="Onderdeel">
        {(id) => (
          <>
            <input id={id} className="ui-input" value={group} maxLength={80} list="wplan-groups" placeholder="Overig" onChange={(e) => setGroup(e.target.value)} />
            <datalist id="wplan-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
          </>
        )}
      </Field>
      {!task && (
        <Field label="Wanneer">
          {(id) => (
            <select id={id} className="ui-input" value={when} onChange={(e) => setWhen(e.target.value as typeof when)}>
              <option value="once">Alleen deze {weekday}</option>
              <option value="week">Elke {weekday}</option>
              <option value="daily">Elke werkdag</option>
            </select>
          )}
        </Field>
      )}
      {weekly && (
        <Field label="In welke week">
          {(id) => (
            <select id={id} className="ui-input" value={versions.length === 2 ? 'beide' : versions[0]} onChange={(e) => setVersions(e.target.value === 'beide' ? BOTH : [e.target.value as WeekVersion])}>
              <option value="beide">Gewone week en vakantie</option>
              <option value="normaal">Alleen gewone week</option>
              <option value="vakantie">Alleen vakantie</option>
            </select>
          )}
        </Field>
      )}
      <div className="row">
        <Button type="submit" variant="primary" disabled={busy || !title.trim()}>
          Opslaan
        </Button>
        <Button onClick={onCancel}>Annuleren</Button>
      </div>
    </form>
  );
}
