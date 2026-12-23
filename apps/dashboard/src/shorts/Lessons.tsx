import { useState, type FormEvent } from 'react';
import { SF_SERIES, type SfLessons, type SfOutlier, type SfOwnVideo, type SfSeries, type SfSeriesScore } from '@sbos/types';
import { Button, Chip, ErrorState, Field, LoadingState, Panel } from '@sbos/ui';
import { api } from '../api';
import { formatDate } from '../components/common';
import { useAction, useApi } from '../useApi';

const nl = (n: number, digits = 1) => n.toLocaleString('nl-NL', { maximumFractionDigits: digits });
const link = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

function Outliers({ title, list }: { title: string; list: SfOutlier[] }) {
  return (
    <div>
      <h4>{title}</h4>
      <ul className="plain-list">
        {list.slice(0, 6).map((v) => (
          <li key={v.id}>
            <a href={link(v.id)} target="_blank" rel="noreferrer noopener">
              {v.title}
            </a>{' '}
            <span className="muted small">
              {v.channel}, {nl(v.times, v.times < 1 ? 2 : 1)}× normaal
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LOST: Record<NonNullable<SfOwnVideo['lost']>, string> = { opening: 'Veel mensen vegen meteen weg: maak het begin sterker.', middle: 'Het begin werkt, maar halverwege haken ze af: maak het midden spannender.', nowhere: 'Begin en midden werken allebei.' };

const VERDICT: Record<SfSeriesScore['verdict'], (s: SfSeriesScore) => string> = {
  testing: (s) => (s.count < 4 ? `Nog testen: ${s.count} van 4 Shorts` : 'Genoeg Shorts, wacht op een andere serie'),
  best: () => 'Beste tot nu toe',
  go_on: () => 'Doorgaan',
  pause: () => 'Even stoppen: blijft ver achter',
};

/** Two numbers only YouTube Studio shows. */
function Stayed({ video: v, onSaved }: { video: SfOwnVideo & { id: string }; onSaved: (l: SfLessons) => void }) {
  const [stayed, setStayed] = useState(v.stayed?.toString() ?? '');
  const [avg, setAvg] = useState(v.avgSec?.toString() ?? '');
  const [series, setSeries] = useState<SfSeries>(v.series ?? 'history');
  const save = useAction(api.sfStayed);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const made = await save.run({ videoId: v.id, stayed: Number(stayed), avgSec: avg ? Number(avg) : undefined, series });
    if (made) onSaved(made);
  };
  return (
    <form className="sf-stayed" onSubmit={(e) => void submit(e)}>
      <Field label="Bleef kijken (%)">
        {(id) => <input id={id} type="number" min={0} max={100} step="0.1" required value={stayed} onChange={(e) => setStayed(e.target.value)} />}
      </Field>
      <Field label="Gemiddeld gekeken (seconden)">
        {(id) => <input id={id} type="number" min={0} max={180} value={avg} onChange={(e) => setAvg(e.target.value)} />}
      </Field>
      <Field label="Serie">
        {(id) => (
          <select id={id} value={series} onChange={(e) => setSeries(e.target.value as SfSeries)}>
            {Object.entries(SF_SERIES).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Button small type="submit" disabled={save.busy}>
        Opslaan
      </Button>
      {save.error && <ErrorState error={save.error} />}
    </form>
  );
}

/** What works on YouTube, as the writer of the Shorts reads it. */
export function Lessons() {
  const { data, error, reload } = useApi(() => api.sfLessons(), []);
  const [fresh, setFresh] = useState<SfLessons>();
  const [open, setOpen] = useState<string>();
  const again = useAction(api.sfStudy);
  const l = fresh ?? data;
  const s = l?.study;
  return (
    <Panel
      title="Wat werkt op YouTube"
      actions={
        l?.canRead && (
          <Button small disabled={again.busy} onClick={() => void again.run().then((r) => r && setFresh(r))}>
            {again.busy ? 'Bezig met lezen…' : 'Nu opnieuw lezen'}
          </Button>
        )
      }
    >
      {again.error && <ErrorState error={again.error} />}
      {!l ? (
        error ? <ErrorState error={error} onRetry={reload} /> : <LoadingState />
      ) : (
        <>
          <p className="small">
            {s ? (
              <>
                <Chip tone="mint">LIVE DATA</Chip> {nl(s.shorts)} Shorts van {s.channels} vergelijkbare kanalen, gelezen op {formatDate(s.at)}. Elke Short is vergeleken met wat normaal is voor zijn eigen kanaal.
              </>
            ) : (
              'Nog geen andere kanalen gelezen. Daarvoor is de openbare YouTube-koppeling nodig.'
            )}
          </p>
          {!!l.own.length && (
            <>
              <h4>Jouw Shorts: wie bleef kijken?</h4>
              <ul className="plain-list sf-own">
                {l.own.map((v) => (
                  <li key={v.id ?? v.title}>
                    <span>
                      <strong>{v.stayed === undefined ? 'Nog onbekend' : `${nl(v.stayed)}%`}</strong> {v.title}{' '}
                      <span className="muted small">
                        {nl(v.views)} weergaven{v.avgSec !== undefined && v.seconds ? `, gemiddeld ${nl(v.avgSec)} van ${v.seconds} seconden gekeken` : ''}
                      </span>
                      {v.lost && <span className="small"> {LOST[v.lost]}</span>}
                    </span>
                    {v.id && (
                      <Button small aria-expanded={open === v.id} aria-label={`Cijfer invullen voor ${v.title}`} onClick={() => setOpen(open === v.id ? undefined : v.id)}>
                        Invullen
                      </Button>
                    )}
                    {v.id && open === v.id && <Stayed video={{ ...v, id: v.id }} onSaved={(r) => (setFresh(r), setOpen(undefined))} />}
                  </li>
                ))}
              </ul>
              <p className="small muted">“Bleef kijken” staat alleen in YouTube Studio, bij Betrokkenheid.</p>
              {/* Absent while an older API still runs behind a newer page. */}
              {l.series && <h4>Welke serie wint?</h4>}
              <ul className="plain-list">
                {l.series?.map((x) => (
                  <li key={x.series}>
                    <strong>{SF_SERIES[x.series]}</strong> {VERDICT[x.verdict](x)}
                    {x.stayed !== undefined && <span className="muted small"> {nl(x.stayed)}% bleef kijken{x.watched !== undefined ? `, ${nl(x.watched, 0)}% van de video gezien` : ''}</span>}
                  </li>
                ))}
              </ul>
              <p className="small muted">Na 4 Shorts per serie zie je welke duidelijk achterblijft. Het is een aanwijzing, geen zekerheid.</p>
            </>
          )}
          <details className="sf-ideas">
            <summary>De regels voor de eerste seconden</summary>
            <ol className="sf-rules">
              {l.rules.map((r) => (
                <li key={r.rule}>
                  <strong>{r.rule}</strong> <span className="small muted">{r.proof}</span>
                </li>
              ))}
            </ol>
            <p className="small muted">Gezien op 23 december 2026. Dit zijn aanwijzingen, geen garantie voor views.</p>
          </details>
          {l.build && (
            <details className="sf-ideas">
              <summary>Zo bouwen de grote kanalen hun Shorts</summary>
              <ol className="sf-rules">
                {l.build.map((r) => (
                  <li key={r.rule}>
                    <strong>{r.rule}</strong> <span className="small muted">{r.proof}</span>
                  </li>
                ))}
              </ol>
              <p className="small muted">Alleen de manier van bouwen. Verhalen, beelden en poppetjes van anderen nemen we nooit over.</p>
            </details>
          )}
          {l.prompts && (
            <details className="sf-ideas">
              <summary>De 5 groeiprompts</summary>
              <ol className="sf-rules">
                {l.prompts.map((p) => (
                  <li key={p.name}>
                    <strong>{p.name}</strong> <span className="small muted">{p.does}</span>
                  </li>
                ))}
              </ol>
              <p className="small muted">Worden bij elke nieuwe opdracht automatisch gebruikt. Ze helpen, maar geven geen garantie voor views.</p>
            </details>
          )}
          {s && (
            <details className="sf-ideas">
              <summary>Toppers en missers</summary>
              <div className="sf-split">
                <Outliers title="Toppers" list={s.best} />
                <Outliers title="Missers" list={s.worst} />
              </div>
              <p className="small muted">Alleen om te zien wat werkt. Titels, beelden en teksten van anderen worden nooit overgenomen.</p>
            </details>
          )}
        </>
      )}
    </Panel>
  );
}
