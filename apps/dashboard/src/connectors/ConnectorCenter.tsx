import { useEffect, useState, type FormEvent } from 'react';
import { CONNECTOR_STATUS_LABELS, IMAGE_QUALITIES, VOICE_MODELS, VOICE_STYLES, VOICE_STYLE_LABELS, eur, type Connector, type ConnectorSettings, type ConnectorStatus, type StockItem, type VoiceSettings } from '@sbos/types';
import { Button, Chip, ErrorState, Field, LoadingState, Panel } from '@sbos/ui';
import { api } from '../api';
import { formatDate } from '../components/common';
import { useAction, useApi } from '../useApi';
import { Billing } from '../costs/Payments';
import { Wizard } from './Wizard';
import './connectors.css';

type Tone = 'neutral' | 'amber' | 'rose' | 'mint' | 'blue' | 'violet';
const TONE: Record<ConnectorStatus, Tone> = { not_configured: 'neutral', setup_required: 'amber', testing: 'violet', connected: 'mint', read_only: 'blue', offline: 'neutral', error: 'rose', cost_blocked: 'rose' };
const PAID: Record<Connector['paid'], string> = { free: 'gratis', paid: 'betaald', free_key: 'gratis, eigen sleutel' };
const QUALITY: Record<ConnectorSettings['images']['quality'], string> = { low: 'Laag', medium: 'Middel', high: 'Hoog' };

/** Every service of the Shorts workflow: what it does, what it costs, and one place to test, limit and switch it. */
export function ConnectorCenter() {
  const list = useApi(() => api.connectors(), []);
  const settings = useApi(() => api.connectorSettings(), []);
  return (
    <Panel title="Connector Setup Center">
      <p className="muted small">Sleutels zet je zelf in .env op deze computer. Hier zie je alleen of ze er zijn, nooit de sleutel. Een betaalde dienst doet niets tot jij hem aanzet én de kosten van een opdracht goedkeurt.</p>
      {list.data ? (
        <ul className="cx-list">
          {list.data.map((c) => (
            <Row key={c.id} connector={c} settings={settings.data} onChanged={() => (list.reload(), settings.reload())} />
          ))}
        </ul>
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <LoadingState label="Koppelingen laden" />
      )}
    </Panel>
  );
}

function Row({ connector: c, settings, onChanged }: { connector: Connector; settings?: ConnectorSettings; onChanged: () => void }) {
  const test = useAction(api.testConnector);
  const update = useAction(api.updateConnector);
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  const status: ConnectorStatus = test.busy ? 'testing' : c.status;
  const rate = settings?.eurPerUsd;
  const euros = c.dailyLimitUsd === undefined ? '' : (c.dailyLimitUsd * (rate ?? 0.934)).toFixed(2).replace('.', ',');
  const [limit, setLimit] = useState(euros);
  useEffect(() => setLimit(euros), [euros]);
  const wanted = Number(limit.replace(',', '.'));
  return (
    <li>
      <details className="cx-row" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          <span className="cx-row__name">{c.name}</span>
          <Chip tone={TONE[status]}>{CONNECTOR_STATUS_LABELS[status]}</Chip>
          <span className="muted small cx-row__paid">
            {PAID[c.paid]}
            {c.canSwitch && (c.enabled ? ', aan' : ', uit')}
          </span>
        </summary>
        {open && (
          <div className="stack-s cx-row__body">
            <p>{c.role}</p>
            <p className="small" role="status">
              {c.detail}
            </p>
            <dl className="cx-facts">
              <div>
                <dt>Kosten</dt>
                <dd>{c.cost}</dd>
              </div>
              <div>
                <dt>Prijsmodel</dt>
                <dd>{c.priceModel}</dd>
              </div>
              {!!c.usdPerUse?.high && (
                <div>
                  <dt>Verwacht</dt>
                  <dd>
                    {eur(c.usdPerUse.low, rate)} tot {eur(c.usdPerUse.high, rate)} {c.usdPerUse.per}
                  </dd>
                </div>
              )}
              <div>
                <dt>Versie</dt>
                <dd>{c.version}</dd>
              </div>
              {c.scopes.length > 0 && (
                <div>
                  <dt>Rechten</dt>
                  <dd>{c.scopes.join(', ')}</dd>
                </div>
              )}
              <div>
                <dt>Zonder deze dienst</dt>
                <dd>{c.fallback}</dd>
              </div>
              <div>
                <dt>Limieten</dt>
                <dd>{c.limits}</dd>
              </div>
              <div>
                <dt>Agents</dt>
                <dd>{c.agents.join(', ')}</dd>
              </div>
              <div>
                <dt>Skills</dt>
                <dd>{c.skills.length ? c.skills.join(', ') : 'geen'}</dd>
              </div>
              <div>
                <dt>Ontbreekt nog</dt>
                <dd>{c.missing.length ? c.missing.map((m) => <code key={m}>{m}</code>) : c.status === 'not_configured' ? 'zie hierboven' : 'niets'}</dd>
              </div>
              {c.lastTest && (
                <div>
                  <dt>Laatste test</dt>
                  <dd>
                    {c.lastTest.ok ? 'Gelukt' : 'Mislukt'} op {formatDate(c.lastTest.at)}
                  </dd>
                </div>
              )}
              {c.spentTodayUsd !== undefined && (
                <div>
                  <dt>Vandaag gebruikt</dt>
                  <dd>{eur(c.spentTodayUsd, rate)}</dd>
                </div>
              )}
            </dl>
            <div className="inline-actions">
              <Button small aria-expanded={guide} onClick={() => setGuide(!guide)}>
                {c.status === 'connected' ? 'Stap voor stap nalopen' : 'Verbinden, stap voor stap'}
              </Button>
              {c.canTest && (
                <Button small disabled={test.busy} onClick={() => void test.run(c.id).then(onChanged)}>
                  {test.busy ? 'Verbinding testen…' : 'Test verbinding (gratis)'}
                </Button>
              )}
              {c.canSwitch && (
                <Button small variant={c.enabled ? 'default' : 'primary'} disabled={update.busy} onClick={() => void update.run(c.id, { enabled: !c.enabled }).then(onChanged)}>
                  {c.enabled ? 'Uitschakelen' : 'Aanzetten'}
                </Button>
              )}
              {c.dailyLimitUsd !== undefined && (
                <form
                  className="cx-limit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void update.run(c.id, { dailyLimitUsd: Math.round((wanted / (rate ?? 0.934)) * 100) / 100 }).then(onChanged);
                  }}
                >
                  <label className="small">
                    Daglimiet in euro <input className="ui-input" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
                  </label>
                  <Button small type="submit" disabled={update.busy || limit === euros || !limit.trim() || !Number.isFinite(wanted) || wanted < 0}>
                    Limiet opslaan
                  </Button>
                </form>
              )}
            </div>
            {(test.error ?? update.error) && <ErrorState error={(test.error ?? update.error)!} />}
            {guide && <Wizard connector={c} onChanged={onChanged} onClose={() => setGuide(false)} />}
            <Billing connector={c} here />
            {c.id === 'elevenlabs' && settings && <VoiceForm key={JSON.stringify(settings.voice)} voice={settings.voice} hasKey={c.status !== 'not_configured'} onSaved={onChanged} />}
            {c.id === 'openai-images' && settings && <QualityForm settings={settings} onSaved={onChanged} />}
            {(c.id === 'openverse' || c.id === 'pexels') && c.enabled && <StockSearch provider={c.id} />}
            {c.id === 'youtube-oauth' && <a href="#/youtube/channel">Naar YouTube Studio, Kanaal</a>}
          </div>
        )}
      </details>
    </li>
  );
}

function VoiceForm({ voice, hasKey, onSaved }: { voice: VoiceSettings; hasKey: boolean; onSaved: () => void }) {
  const [v, setV] = useState(voice);
  const [say, setSay] = useState(voice.say.map((r) => `${r.word} = ${r.as}`).join('\n'));
  const voices = useAction(api.connectorVoices);
  const [list, setList] = useState<{ id: string; name: string; detail: string }[]>();
  const save = useAction(api.saveConnectorSettings);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const rules = say
      .split('\n')
      .map((l) => l.split('='))
      .filter((p) => p.length === 2 && p[0].trim() && p[1].trim())
      .map(([word, as]) => ({ word: word.trim(), as: as.trim() }));
    void save.run({ voice: { ...v, say: rules } }).then((r) => r && onSaved());
  };
  return (
    <form className="cx-form" onSubmit={submit}>
      <h4>Stem instellen</h4>
      <div className="cx-form__grid">
        <Field label="Stem">
          {(id) =>
            list ? (
              <select
                id={id}
                className="ui-select"
                value={v.voiceId ?? ''}
                onChange={(e) => {
                  const pick = list.find((x) => x.id === e.target.value);
                  setV({ ...v, voiceId: pick?.id, voiceName: pick?.name });
                }}
              >
                <option value="">Kies een stem</option>
                {list.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                    {x.detail ? ` (${x.detail})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <Button id={id} small disabled={!hasKey || voices.busy} onClick={() => void voices.run().then((r) => r && setList(r))}>
                {voices.busy ? 'Stemmen ophalen…' : (v.voiceName ?? 'Stemmen uit je account ophalen')}
              </Button>
            )
          }
        </Field>
        <Field label="Stijl">
          {(id) => (
            <select id={id} className="ui-select" value={v.style} onChange={(e) => setV({ ...v, style: e.target.value as VoiceSettings['style'] })}>
              {VOICE_STYLES.map((s) => (
                <option key={s} value={s}>
                  {VOICE_STYLE_LABELS[s]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Model">
          {(id) => (
            <select id={id} className="ui-select" value={v.model} onChange={(e) => setV({ ...v, model: e.target.value as VoiceSettings['model'] })}>
              {VOICE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={`Snelheid: ${v.speed.toFixed(2).replace('.', ',')}`}>{(id) => <input id={id} type="range" min={0.8} max={1.2} step={0.05} value={v.speed} onChange={(e) => setV({ ...v, speed: Number(e.target.value) })} />}</Field>
        <Field label={`Pauze na elke zin: ${v.pauseSec.toFixed(2).replace('.', ',')} s`}>{(id) => <input id={id} type="range" min={0.1} max={0.8} step={0.05} value={v.pauseSec} onChange={(e) => setV({ ...v, pauseSec: Number(e.target.value) })} />}</Field>
      </div>
      <Field label="Uitspraak" hint="Eén per regel, bijvoorbeeld: Modena = MOH-deh-na. In de ondertitels blijft de gewone spelling staan.">
        {(id) => <textarea id={id} className="ui-textarea" rows={2} value={say} onChange={(e) => setSay(e.target.value)} />}
      </Field>
      <div>
        <Button small type="submit" variant="primary" disabled={save.busy}>
          Stem opslaan
        </Button>
      </div>
      {(voices.error ?? save.error) && <ErrorState error={(voices.error ?? save.error)!} />}
    </form>
  );
}

function QualityForm({ settings, onSaved }: { settings: ConnectorSettings; onSaved: () => void }) {
  const save = useAction(api.saveConnectorSettings);
  return (
    <div className="cx-form">
      <Field label="Beeldkwaliteit" hint="Hoger is mooier en duurder. De prijs staat in elke raming.">
        {(id) => (
          <select id={id} className="ui-select" value={settings.images.quality} disabled={save.busy} onChange={(e) => void save.run({ images: { quality: e.target.value as ConnectorSettings['images']['quality'] } }).then((r) => r && onSaved())}>
            {IMAGE_QUALITIES.map((q) => (
              <option key={q} value={q}>
                {QUALITY[q]}
              </option>
            ))}
          </select>
        )}
      </Field>
      {save.error && <ErrorState error={save.error} />}
    </div>
  );
}

/** Search free pictures and sounds; one is saved only after you looked at its licence. */
function StockSearch({ provider }: { provider: StockItem['provider'] }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<StockItem['kind']>('image');
  const [found, setFound] = useState<StockItem[]>();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const search = useAction(api.searchStock);
  const add = useAction(api.addStock);
  return (
    <div className="cx-form">
      <form
        className="cx-search"
        onSubmit={(e) => {
          e.preventDefault();
          void search.run(provider, q, kind).then((r) => r && setFound(r));
        }}
      >
        <Field label="Zoeken (Engels werkt het best)">{(id) => <input id={id} className="ui-input" value={q} maxLength={100} placeholder="medieval village" onChange={(e) => setQ(e.target.value)} />}</Field>
        {provider === 'openverse' && (
          <Field label="Soort">
            {(id) => (
              <select id={id} className="ui-select" value={kind} onChange={(e) => (setKind(e.target.value as StockItem['kind']), setFound(undefined))}>
                <option value="image">Beeld</option>
                <option value="audio">Muziek en geluid</option>
              </select>
            )}
          </Field>
        )}
        <Button type="submit" disabled={search.busy || q.trim().length < 2}>
          {search.busy ? 'Zoeken…' : 'Zoeken'}
        </Button>
      </form>
      {(search.error ?? add.error) && <ErrorState error={(search.error ?? add.error)!} />}
      {found && !found.length && <p className="muted small">Niets gevonden met een veilige licentie. Probeer een ander woord.</p>}
      {!!found?.length && (
        <ul className="cx-stock">
          {found.map((s) => (
            <li key={s.id}>
              <span>
                <a href={s.sourceUrl} target="_blank" rel="noreferrer noopener">
                  {s.title}
                </a>{' '}
                <span className="muted small">
                  {s.creator ?? 'maker onbekend'}
                  {s.seconds ? `, ${s.seconds} s` : ''},{' '}
                  <a href={s.licenceUrl} target="_blank" rel="noreferrer noopener">
                    {s.licence}
                  </a>
                </span>
              </span>
              {added[s.id] ? (
                <Chip tone="mint">in Asset Library</Chip>
              ) : (
                <span className="cx-stock__add">
                  <label className="small">
                    <input type="checkbox" checked={!!checked[s.id]} onChange={(e) => setChecked({ ...checked, [s.id]: e.target.checked })} /> Bron en licentie bekeken
                  </label>
                  <Button small disabled={!checked[s.id] || add.busy} aria-label={`Bewaar ${s.title}`} onClick={() => void add.run({ provider, id: s.id, kind: s.kind, licenceChecked: true }).then((r) => r && setAdded((a) => ({ ...a, [s.id]: true })))}>
                    Bewaren
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
