import { useState, type FormEvent } from 'react';
import type { BrainEntity, EntityStatus } from '@sbos/types';
import { Button, EmptyState, ErrorState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction } from '../useApi';
import { STATUS_LABELS } from '../components/common';
import { TaskRow } from './TaskEditor';
import { dayLabel, isOpen, partOf, str, type WorkData } from './shared';

const PROJECT_STATUSES: EntityStatus[] = ['active', 'waiting', 'done', 'archived'];

export function ProjectsView({ data }: { data: WorkData }) {
  const visible = data.projects.filter((p) => p.status !== 'archived');
  const loose = data.tasks.filter((t) => t.status !== 'archived' && !t.relations.some((r) => r.type === 'part_of'));
  return (
    <div className="stack">
      <NewItem kind="project" label="Nieuw project" placeholder="Projectnaam" goals={data.goals} onCreated={data.reload} />
      {visible.length === 0 && <EmptyState title="Nog geen projecten">Maak hierboven je eerste project aan.</EmptyState>}
      <div className="card-grid">
        {visible.map((p) => (
          <ProjectCard key={p.id} project={p} data={data} />
        ))}
      </div>
      {loose.length > 0 && (
        <Panel title="Taken zonder project">
          <ul className="work-list">
            {loose.map((t) => (
              <TaskRow key={t.id} task={t} data={data} />
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function ProjectCard({ project, data }: { project: BrainEntity; data: WorkData }) {
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [showDone, setShowDone] = useState(false);
  const add = useAction((input: unknown) => api.runTool('tasks.create', input));
  const addNote = useAction((t: string) => api.createEntity({ kind: 'note', title: t.slice(0, 120), content: t.length > 120 ? t : '', relations: [{ targetId: project.id, type: 'part_of' }] }));
  const setStatus = useAction(api.updateEntity);
  const tasks = data.tasks.filter((t) => partOf(t, project.id) && t.status !== 'archived');
  const notes = data.notes.filter((n) => partOf(n, project.id) && n.status !== 'archived');
  const goal = data.goals.find((g) => project.relations.some((r) => r.type === 'supports' && r.targetId === g.id));
  const done = tasks.filter((t) => t.status === 'done').length;
  const open = tasks.filter(isOpen);
  const deadline = str(project.meta.deadline);
  return (
    <Panel as="article" label="project" title={project.title} actions={<OriginBadge origin={project.source.origin} />}>
      <div className="stack-s">
        {goal && <p className="muted small">Draagt bij aan doel: {goal.title}</p>}
        {typeof project.meta.goal === 'string' && <p className="muted small">Doel: {project.meta.goal}</p>}
        {deadline && <p className="muted small">Deadline: {dayLabel(deadline)}</p>}
        <div className="progress" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={tasks.length || 1} aria-label={`Taken afgerond in ${project.title}`}>
          <span style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
        </div>
        <div className="inline-form">
          <span className="mono muted small">
            {done}/{tasks.length} taken klaar
          </span>
          <select className="ui-select" aria-label={`Status van ${project.title}`} value={project.status} onChange={async (e) => (await setStatus.run(project.id, { status: e.target.value as EntityStatus })) && data.reload()}>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        {open.length === 0 && <p className="muted small">Geen open taken.</p>}
        <ul className="work-list">
          {open.map((t) => (
            <TaskRow key={t.id} task={t} data={data} />
          ))}
          {showDone &&
            tasks
              .filter((t) => t.status === 'done')
              .map((t) => <TaskRow key={t.id} task={t} data={data} />)}
        </ul>
        {done > 0 && (
          <button type="button" className="link-button small" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
            {showDone ? 'Afgeronde taken verbergen' : `${done} afgeronde ${done === 1 ? 'taak' : 'taken'} tonen`}
          </button>
        )}
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await add.run({ title, projectId: project.id, dueDate: due || undefined });
            if (res?.status === 'ok') {
              setTitle('');
              setDue('');
              data.reload();
            }
          }}
        >
          <input className="ui-input" aria-label={`Nieuwe taak voor ${project.title}`} placeholder="Nieuwe taak" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="ui-input" type="date" aria-label="Deadline" value={due} onChange={(e) => setDue(e.target.value)} />
          <Button type="submit" small disabled={!title.trim()}>
            Toevoegen
          </Button>
        </form>
        {add.error && <ErrorState error={add.error} />}

        <details className="work-notes">
          <summary>Notities ({notes.length})</summary>
          <ul className="mini-list">
            {notes.map((n) => (
              <li key={n.id}>
                <span>{n.title}</span>
                {n.content && <span className="muted small">{n.content.slice(0, 140)}</span>}
              </li>
            ))}
          </ul>
          <form
            className="inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await addNote.run(note.trim())) {
                setNote('');
                data.reload();
              }
            }}
          >
            <input className="ui-input" aria-label={`Notitie bij ${project.title}`} placeholder="Notitie" maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button type="submit" small disabled={!note.trim()}>
              Bewaren
            </Button>
          </form>
          {addNote.error && <ErrorState error={addNote.error} />}
        </details>
      </div>
    </Panel>
  );
}

/** New project or goal. A project can support a goal. */
export function NewItem({ kind, label, placeholder, goals, onCreated }: { kind: 'project' | 'goal'; label: string; placeholder: string; goals: BrainEntity[]; onCreated: () => void }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [goalId, setGoalId] = useState('');
  const create = useAction(api.createEntity);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await create.run({
      kind,
      title: title.trim(),
      status: 'active',
      meta: date ? (kind === 'project' ? { deadline: date } : { targetDate: date }) : {},
      relations: kind === 'project' && goalId ? [{ targetId: goalId, type: 'supports' }] : [],
    });
    if (res) {
      setTitle('');
      setDate('');
      setGoalId('');
      onCreated();
    }
  };
  return (
    <Panel title={label}>
      <form className="inline-form" onSubmit={submit}>
        <input className="ui-input" aria-label={placeholder} placeholder={placeholder} required maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="ui-input" type="date" aria-label={kind === 'project' ? 'Deadline' : 'Streefdatum'} value={date} onChange={(e) => setDate(e.target.value)} />
        {kind === 'project' && goals.length > 0 && (
          <select className="ui-select" aria-label="Draagt bij aan doel" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            <option value="">geen doel</option>
            {goals
              .filter((g) => g.status !== 'archived')
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
          </select>
        )}
        <Button type="submit" variant="primary" disabled={create.busy || !title.trim()}>
          Aanmaken
        </Button>
      </form>
      {create.error && <ErrorState error={create.error} />}
    </Panel>
  );
}

export function GoalsView({ data }: { data: WorkData }) {
  const goals = data.goals.filter((g) => g.status !== 'archived');
  const setStatus = useAction(api.updateEntity);
  return (
    <div className="stack">
      <NewItem kind="goal" label="Nieuw doel" placeholder="Doel" goals={[]} onCreated={data.reload} />
      {goals.length === 0 && <EmptyState title="Nog geen doelen">Een doel is waar je projecten aan bijdragen, bijvoorbeeld "Webshop live voor de zomer".</EmptyState>}
      <div className="card-grid">
        {goals.map((g) => {
          const projects = data.projects.filter((p) => p.status !== 'archived' && p.relations.some((r) => r.type === 'supports' && r.targetId === g.id));
          const tasks = data.tasks.filter((t) => t.status !== 'archived' && projects.some((p) => partOf(t, p.id)));
          const done = tasks.filter((t) => t.status === 'done').length;
          const target = str(g.meta.targetDate);
          return (
            <Panel key={g.id} as="article" label="doel" title={g.title} actions={<OriginBadge origin={g.source.origin} />}>
              <div className="stack-s">
                {target && <p className="muted small">Streefdatum: {dayLabel(target)}</p>}
                {typeof g.meta.metric === 'string' && <p className="muted small">Meten: {g.meta.metric}</p>}
                <div className="progress" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={tasks.length || 1} aria-label={`Voortgang ${g.title}`}>
                  <span style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
                </div>
                <p className="mono muted small">
                  {projects.length} {projects.length === 1 ? 'project' : 'projecten'} · {done}/{tasks.length} taken klaar
                </p>
                {projects.length === 0 ? (
                  <p className="muted small">Nog geen projecten. Koppel er een bij "Nieuw project".</p>
                ) : (
                  <ul className="mini-list">
                    {projects.map((p) => (
                      <li key={p.id}>
                        <span>{p.title}</span>
                        <span className="muted small">{STATUS_LABELS[p.status]}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <select className="ui-select" aria-label={`Status van ${g.title}`} value={g.status} onChange={async (e) => (await setStatus.run(g.id, { status: e.target.value as EntityStatus })) && data.reload()}>
                  {(['active', 'waiting', 'done', 'archived'] as EntityStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
