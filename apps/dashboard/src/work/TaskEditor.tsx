import { useState, type FormEvent } from 'react';
import { ENTITY_STATUSES, PRIORITIES, type BrainEntity, type EntityStatus, type Priority } from '@sbos/types';
import { Button, ErrorState } from '@sbos/ui';
import { api } from '../api';
import { useAction } from '../useApi';
import { STATUS_LABELS } from '../components/common';
import { PRIORITY_LABELS, TaskChips, isOpen, projectIdOf, str, waitsOn, type WorkData } from './shared';

const EDITABLE_STATUSES = ENTITY_STATUSES.filter((s) => s !== 'draft' && s !== 'archived');

/** One task in a list: tick it off, or open it to edit. */
export function TaskRow({ task, data, note }: { task: BrainEntity; data: WorkData; note?: string }) {
  const [editing, setEditing] = useState(false);
  const toggle = useAction(async (done: boolean) => (done ? api.completeTask(task.id) : api.updateEntity(task.id, { status: 'open' })));
  const done = task.status === 'done';
  return (
    <li className="work-task">
      <div className="work-task__row">
        <label className="work-task__check">
          <input
            type="checkbox"
            checked={done}
            disabled={toggle.busy}
            aria-label={done ? `${task.title} weer openzetten` : `${task.title} afronden`}
            onChange={async (e) => (await toggle.run(e.target.checked)) && data.reload()}
          />
        </label>
        <button type="button" className="link-button work-task__title" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
          <span className={done ? 'is-done' : ''}>{task.title}</span>
        </button>
        <TaskChips task={task} tasks={data.tasks} />
      </div>
      {note && <p className="work-task__note muted small">{note}</p>}
      {toggle.error && <ErrorState error={toggle.error} />}
      {editing && <TaskEditor task={task} data={data} onClose={() => setEditing(false)} />}
    </li>
  );
}

export function TaskEditor({ task, data, onClose }: { task: BrainEntity; data: WorkData; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [status, setStatus] = useState<EntityStatus>(task.status);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [dueDate, setDueDate] = useState(str(task.meta.dueDate) ?? '');
  const [scheduledFor, setScheduledFor] = useState(str(task.meta.scheduledFor) ?? '');
  const [estimate, setEstimate] = useState(task.meta.estimateMinutes ? String(task.meta.estimateMinutes) : '');
  const [repeatEvery, setRepeatEvery] = useState(str(task.meta.repeatEvery) ?? '');
  const [repeatInterval, setRepeatInterval] = useState(task.meta.repeatInterval ? String(task.meta.repeatInterval) : '1');
  const [projectId, setProjectId] = useState(projectIdOf(task) ?? '');
  const [content, setContent] = useState(task.content);
  const [blocker, setBlocker] = useState('');
  const save = useAction(api.updateEntity);
  const dependency = useAction(api.setDependency);
  const archive = useAction(api.updateEntity);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const deps = waitsOn(task, data.tasks);
  const candidates = data.tasks.filter((t) => t.id !== task.id && isOpen(t) && !deps.some((d) => d.id === t.id));
  const id = (k: string) => `task-${task.id}-${k}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const relations = [...task.relations.filter((r) => r.type !== 'part_of'), ...(projectId ? [{ targetId: projectId, type: 'part_of' as const }] : [])];
    const meta = {
      ...task.meta,
      dueDate: dueDate || undefined,
      scheduledFor: scheduledFor || undefined,
      estimateMinutes: estimate ? Number(estimate) : undefined,
      repeatEvery: repeatEvery || undefined,
      repeatInterval: repeatEvery ? Number(repeatInterval) || 1 : undefined,
    };
    const ok = await save.run(task.id, { title: title.trim(), status, priority, content, relations, meta });
    if (ok) {
      data.reload();
      onClose();
    }
  };

  return (
    <form className="work-editor" onSubmit={submit} aria-label={`Taak ${task.title} bewerken`}>
      <div className="work-editor__grid">
        <label htmlFor={id('title')}>Titel</label>
        <input id={id('title')} className="ui-input" required maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />
        <label htmlFor={id('status')}>Status</label>
        <select id={id('status')} className="ui-select" value={status} onChange={(e) => setStatus(e.target.value as EntityStatus)}>
          {EDITABLE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <label htmlFor={id('priority')}>Prioriteit</label>
        <select id={id('priority')} className="ui-select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
        <label htmlFor={id('due')}>Deadline</label>
        <input id={id('due')} className="ui-input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        <label htmlFor={id('scheduled')}>Gepland op</label>
        <input id={id('scheduled')} className="ui-input" type="date" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
        <label htmlFor={id('estimate')}>Geschatte tijd (min)</label>
        <input id={id('estimate')} className="ui-input" type="number" min={1} max={10000} inputMode="numeric" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
        <label htmlFor={id('repeat')}>Herhalen</label>
        <div className="work-editor__pair">
          <select id={id('repeat')} className="ui-select" value={repeatEvery} onChange={(e) => setRepeatEvery(e.target.value)}>
            <option value="">niet</option>
            <option value="day">dagelijks</option>
            <option value="week">wekelijks</option>
            <option value="month">maandelijks</option>
          </select>
          {repeatEvery && (
            <label className="muted small">
              elke{' '}
              <input className="ui-input work-editor__num" type="number" min={1} max={52} aria-label="Interval" value={repeatInterval} onChange={(e) => setRepeatInterval(e.target.value)} />
            </label>
          )}
        </div>
        <label htmlFor={id('project')}>Project</label>
        <select id={id('project')} className="ui-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">geen project</option>
          {data.projects
            .filter((p) => p.status !== 'archived')
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
        </select>
        <label htmlFor={id('content')}>Notitie</label>
        <textarea id={id('content')} className="ui-input" rows={3} maxLength={20000} value={content} onChange={(e) => setContent(e.target.value)} />
      </div>
      {repeatEvery && <p className="muted small">Als je deze taak afrondt, komt de volgende vanzelf als nieuwe open taak, met de deadline één periode later.</p>}

      <fieldset className="work-editor__deps">
        <legend>Wacht op</legend>
        {deps.length === 0 && <p className="muted small">Deze taak wacht nergens op.</p>}
        <ul className="mini-list">
          {deps.map((d) => (
            <li key={d.id}>
              <span className={d.status === 'done' ? 'is-done' : ''}>{d.title}</span>
              <Button small onClick={async () => (await dependency.run(task.id, d.id, true)) && data.reload()}>
                Loskoppelen
              </Button>
            </li>
          ))}
        </ul>
        {candidates.length > 0 && (
          <div className="inline-form">
            <select className="ui-select" aria-label="Taak waarop deze taak wacht" value={blocker} onChange={(e) => setBlocker(e.target.value)}>
              <option value="">kies een taak…</option>
              {candidates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <Button
              small
              disabled={!blocker || dependency.busy}
              onClick={async () => {
                if (await dependency.run(task.id, blocker)) {
                  setBlocker('');
                  data.reload();
                }
              }}
            >
              Toevoegen
            </Button>
          </div>
        )}
        {dependency.error && <ErrorState error={dependency.error} />}
      </fieldset>

      {save.error && <ErrorState error={save.error} />}
      <div className="inline-actions">
        <Button type="submit" variant="primary" disabled={save.busy || !title.trim()}>
          Opslaan
        </Button>
        <Button onClick={onClose}>Annuleren</Button>
        {!confirmArchive ? (
          <Button onClick={() => setConfirmArchive(true)}>Archiveren…</Button>
        ) : (
          <>
            <span className="muted small">Archiveren? Je kunt het terughalen in Second Brain.</span>
            <Button variant="danger" onClick={async () => (await archive.run(task.id, { status: 'archived' })) && data.reload()}>
              Ja, archiveren
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
