import { useEffect, useState, type FormEvent } from 'react';
import type { Experiment, RecurringFormat } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, OriginBadge, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';

const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const EVERY: Record<RecurringFormat['everyWeeks'], string> = { 1: 'elke week', 2: 'om de week', 4: 'elke 4 weken' };
const STATUS: Record<Experiment['status'], { label: string; tone: 'neutral' | 'amber' | 'mint' }> = {
  idee: { label: 'idee', tone: 'neutral' },
  loopt: { label: 'loopt', tone: 'amber' },
  klaar: { label: 'klaar', tone: 'mint' },
};

/** Your upload goal next to what you planned and what you really uploaded. */
export function FrequencyPanel({ refreshKey }: { refreshKey: number }) {
  const freq = useApi(() => api.ytFrequency(), [refreshKey]);
  const [long, setLong] = useState(1);
  const [shorts, setShorts] = useState(3);
  useEffect(() => {
    if (freq.data?.goal) (setLong(freq.data.goal.longPerWeek), setShorts(freq.data.goal.shortsPerWeek));
  }, [freq.data?.goal]);
  const save = useAction(() => api.ytSetGoal({ longPerWeek: long, shortsPerWeek: shorts }));
  const f = freq.data;
  const row = (label: string, goal: number | undefined, planned: number | undefined, actual: number | undefined) => (
    <tr>
      <th scope="row">{label}</th>
      <td className="mono">{goal !== undefined ? `${goal} per week` : '–'}</td>
      <td className="mono">{planned !== undefined ? `${(planned / 4).toFixed(1).replace('.', ',')} per week` : '–'}</td>
      <td className="mono">{actual !== undefined ? `${(actual / 4).toFixed(1).replace('.', ',')} per week` : '–'}</td>
    </tr>
  );
  return (
    <Panel title="Uploadfrequentie" actions={f?.actual && <OriginBadge origin={f.actual.origin} detail="laatste 28 dagen" />}>
      <form
        className="inline-actions yt-goal"
        aria-label="Uploaddoel"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await save.run()) freq.reload();
        }}
      >
        <label className="small">
          Lange video’s per week
          <input className="ui-input ui-input--inline" type="number" min={0} max={14} value={long} onChange={(e) => setLong(Number(e.target.value))} />
        </label>
        <label className="small">
          Shorts per week
          <input className="ui-input ui-input--inline" type="number" min={0} max={28} value={shorts} onChange={(e) => setShorts(Number(e.target.value))} />
        </label>
        <Button type="submit" small disabled={save.busy}>
          Doel opslaan
        </Button>
      </form>
      {f && (
        <div className="yt-table-wrap">
          <table className="yt-table yt-table--compact">
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">Doel</th>
                <th scope="col">Gepland (komende 4 weken)</th>
                <th scope="col">Echt geüpload (laatste 4 weken)</th>
              </tr>
            </thead>
            <tbody>
              {row('Lange video’s', f.goal?.longPerWeek, f.planned.long, f.actual?.long)}
              {row('Shorts', f.goal?.shortsPerWeek, f.planned.shorts, f.actual?.shorts)}
            </tbody>
          </table>
        </div>
      )}
      {f?.actualDetail && <p className="muted small">{f.actualDetail}</p>}
      {(freq.error || save.error) && <ErrorState error={(freq.error ?? save.error)!} />}
    </Panel>
  );
}

/** Recurring formats, e.g. "Vrijdag-Q&A", that you can roll into the calendar. */
export function FormatsPanel({ onFilled }: { onFilled: () => void }) {
  const formats = useApi(() => api.ytFormats(), []);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'long' | 'short'>('short');
  const [weekday, setWeekday] = useState(5);
  const [every, setEvery] = useState<RecurringFormat['everyWeeks']>(1);
  const [weeks, setWeeks] = useState(4);
  const [filled, setFilled] = useState<number>();
  const add = useAction(() => api.ytAddFormat({ name: name.trim(), kind, weekday, everyWeeks: every }));
  const fill = useAction(() => api.ytFillFormats(weeks));
  const toggle = useAction((f: RecurringFormat) => api.ytUpdateFormat(f.id, { active: !f.active }));
  const remove = useAction((id: string) => api.ytDeleteFormat(id));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && (await add.run())) (setName(''), formats.reload());
  };
  const err = add.error ?? fill.error ?? toggle.error ?? remove.error ?? formats.error;
  return (
    <Panel title="Terugkerende formats">
      <form className="inline-actions plan-add" onSubmit={(e) => void submit(e)} aria-label="Format toevoegen">
        <input className="ui-input" aria-label="Naam van het format" placeholder="bijv. Vrijdag-Q&A" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        <select className="ui-select" aria-label="Soort" value={kind} onChange={(e) => setKind(e.target.value as 'long' | 'short')}>
          <option value="short">Short</option>
          <option value="long">Lange video</option>
        </select>
        <select className="ui-select" aria-label="Dag" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
          {DAYS.map((d, i) => (
            <option key={d} value={i}>
              {d}
            </option>
          ))}
        </select>
        <select className="ui-select" aria-label="Hoe vaak" value={every} onChange={(e) => setEvery(Number(e.target.value) as RecurringFormat['everyWeeks'])}>
          {([1, 2, 4] as const).map((n) => (
            <option key={n} value={n}>
              {EVERY[n]}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={add.busy || !name.trim()}>
          Toevoegen
        </Button>
      </form>
      {formats.data?.length === 0 && <p className="muted small">Nog geen formats. Een vast format per week maakt plannen en vergelijken makkelijker.</p>}
      <ul className="plain-list yt-formats">
        {formats.data?.map((f) => (
          <li key={f.id} className={f.active ? '' : 'is-off'}>
            <span>
              <strong>{f.name}</strong> <Chip tone={f.kind === 'short' ? 'violet' : 'neutral'}>{f.kind === 'short' ? 'Short' : 'lang'}</Chip>{' '}
              <span className="small muted">
                {EVERY[f.everyWeeks]} op {DAYS[f.weekday]}
              </span>
            </span>
            <span className="inline-actions">
              <Button small disabled={toggle.busy} onClick={async () => (await toggle.run(f)) && formats.reload()}>
                {f.active ? 'Pauzeren' : 'Hervatten'}
              </Button>
              <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm(`Format "${f.name}" verwijderen? Al geplande video’s blijven staan.`) && (await remove.run(f.id)) && formats.reload()}>
                Verwijderen
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {!!formats.data?.some((f) => f.active) && (
        <div className="inline-actions">
          <label className="small">
            Weken vooruit
            <input className="ui-input ui-input--inline" type="number" min={1} max={12} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} />
          </label>
          <Button
            variant="primary"
            disabled={fill.busy}
            onClick={async () => {
              const res = await fill.run();
              if (res) (setFilled(res.added.length), onFilled());
            }}
          >
            Zet in de kalender
          </Button>
          {filled !== undefined && (
            <span className="small" role="status">
              {filled ? `${filled} video’s in de kalender gezet.` : 'Alles stond er al in.'}
            </span>
          )}
        </div>
      )}
      {err && <ErrorState error={err} />}
    </Panel>
  );
}

/** Experiments: what you change, what you expect, how you measure it, and what came out. */
export function ExperimentsPanel({ refreshKey }: { refreshKey: number }) {
  const list = useApi(() => api.ytExperiments(), []);
  const plan = useApi(() => api.ytPlan(), [refreshKey]);
  const [name, setName] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [change, setChange] = useState('');
  const [metric, setMetric] = useState('retentie na 7 dagen');
  const [planIds, setPlanIds] = useState<string[]>([]);
  const add = useAction(() => api.ytAddExperiment({ name: name.trim(), hypothesis: hypothesis.trim(), change: change.trim(), metric: metric.trim(), planIds }));
  const update = useAction((id: string, patch: Parameters<typeof api.ytUpdateExperiment>[1]) => api.ytUpdateExperiment(id, patch));
  const remove = useAction((id: string) => api.ytDeleteExperiment(id));
  const ready = name.trim() && hypothesis.trim() && change.trim() && metric.trim();
  const titleOf = (id: string) => plan.data?.find((p) => p.id === id)?.title ?? 'verwijderde video';
  return (
    <Panel title="Experimenten">
      <form
        className="stack"
        aria-label="Experiment toevoegen"
        onSubmit={async (e) => {
          e.preventDefault();
          if (ready && (await add.run())) (setName(''), setHypothesis(''), setChange(''), setPlanIds([]), list.reload());
        }}
      >
        <div className="yt-exp-form">
          <label className="small">
            Naam
            <input className="ui-input" value={name} maxLength={120} placeholder="bijv. Vraag als hook" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="small">
            Wat verander je
            <input className="ui-input" value={change} maxLength={300} placeholder="Hook begint met een vraag" onChange={(e) => setChange(e.target.value)} />
          </label>
          <label className="small">
            Wat verwacht je
            <input className="ui-input" value={hypothesis} maxLength={500} placeholder="Kijkers haken minder snel af" onChange={(e) => setHypothesis(e.target.value)} />
          </label>
          <label className="small">
            Waar kijk je naar
            <input className="ui-input" value={metric} maxLength={200} onChange={(e) => setMetric(e.target.value)} />
          </label>
        </div>
        {!!plan.data?.length && (
          <label className="small">
            Video’s in dit experiment
            <select className="ui-select" multiple size={Math.min(4, plan.data.length)} value={planIds} onChange={(e) => setPlanIds([...e.target.selectedOptions].map((o) => o.value))}>
              {plan.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.date} · {p.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="inline-actions">
          <Button type="submit" disabled={!ready || add.busy}>
            Experiment toevoegen
          </Button>
        </div>
      </form>
      {list.data?.length === 0 && <EmptyState title="Nog geen experimenten">Test één verandering tegelijk, dan weet je wat het verschil maakte.</EmptyState>}
      <ul className="plain-list yt-experiments">
        {list.data?.map((x) => (
          <li key={x.id} className="yt-experiment">
            <div className="topic__head">
              <strong>{x.name}</strong>
              <span className="inline-actions">
                <Chip tone={STATUS[x.status].tone}>{STATUS[x.status].label}</Chip>
                <select className="ui-select" aria-label={`Status van ${x.name}`} value={x.status} onChange={async (e) => (await update.run(x.id, { status: e.target.value as Experiment['status'] })) && list.reload()}>
                  <option value="idee">idee</option>
                  <option value="loopt">loopt</option>
                  <option value="klaar">klaar</option>
                </select>
                <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm(`Experiment "${x.name}" verwijderen?`) && (await remove.run(x.id)) && list.reload()}>
                  Verwijderen
                </Button>
              </span>
            </div>
            <p className="small">
              <strong>Verandering:</strong> {x.change} · <strong>Verwachting:</strong> {x.hypothesis} · <strong>Meten:</strong> {x.metric}
            </p>
            {x.planIds.length > 0 && <p className="small muted">Video’s: {x.planIds.map(titleOf).join(', ')}</p>}
            {x.status === 'klaar' && <Conclusion experiment={x} onSave={async (conclusion) => (await update.run(x.id, { conclusion })) && list.reload()} />}
          </li>
        ))}
      </ul>
      {(update.error || remove.error || add.error) && <ErrorState error={(update.error ?? remove.error ?? add.error)!} />}
    </Panel>
  );
}

function Conclusion({ experiment, onSave }: { experiment: Experiment; onSave: (c: string) => void }) {
  const [text, setText] = useState(experiment.conclusion ?? '');
  return (
    <div className="inline-actions">
      <label className="small yt-grow">
        Conclusie
        <input className="ui-input" value={text} maxLength={1000} placeholder="Wat zeiden de cijfers?" onChange={(e) => setText(e.target.value)} />
      </label>
      <Button small disabled={text === (experiment.conclusion ?? '')} onClick={() => onSave(text)}>
        Opslaan
      </Button>
    </div>
  );
}
