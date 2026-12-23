import { useEffect, useRef, useState } from 'react';
import { SF_ANALYTICS_PLAN, SF_ACT_LABELS, SF_CAMERA_LABELS, SF_CLAIM_LABELS, SF_CONFIRM, SF_HEIGHT, SF_GRIP_CRITERIA, SF_GRIP_LABELS, SF_HOOK_CRITERIA, SF_HOOK_LABELS, SF_LOOKS, SF_LOOK_LABELS, SF_NO_GUARANTEE, SF_SETTING_LABELS, SF_SFX_LABELS, SF_TEMPOS, SF_WIDTH, estimateLineSec, shortReport, type Asset, type SfCheck, type SfConfirm, type SfGrip, type SfLook, type SfPart, type SfRun, type SfScene, type SfShort, type SfSource, type StyleBible } from '@sbos/types';
import { Button, Chip, ErrorState, Panel } from '@sbos/ui';
import { api, type SfPick } from '../api';
import { Tabs } from '../components/Tabs';
import { useAction, useApi } from '../useApi';
import { drawScene } from './cartoon';
import { CostQuestion, useCostly } from './costly';
import { loadStage } from './stage';
import { loadPicture } from './draw';

const TABS = [
  { id: 'story', label: 'Script en scènes' },
  { id: 'words', label: 'Titel en tekst' },
  { id: 'sources', label: 'Bronnen en feiten' },
  { id: 'rights', label: 'Muziek en rechten' },
  { id: 'checks', label: 'Controle' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const STRENGTH: Record<SfSource['strength'], { label: string; tone: 'mint' | 'blue' | 'amber' }> = {
  strong: { label: 'sterke bron', tone: 'mint' },
  reference: { label: 'naslagwerk', tone: 'blue' },
  check: { label: 'zelf nalezen', tone: 'amber' },
};
const CHECK: Record<SfCheck['state'], { sign: string; label: string }> = { ok: { sign: '✓', label: 'in orde' }, warn: { sign: '!', label: 'let op' }, fail: { sign: '×', label: 'fout' }, todo: { sign: '–', label: 'niet gecontroleerd' } };

/** The scene as it will look, drawn small. */
function SceneThumb({ scene, demo, style, look }: { scene: SfScene; demo: boolean; style?: StyleBible; look?: SfLook }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const big = document.createElement('canvas');
    big.width = SF_WIDTH;
    big.height = SF_HEIGHT;
    const c = big.getContext('2d');
    const out = ref.current?.getContext('2d');
    if (!c || !out) return;
    let on = true;
    // Without the picture the drawn background shows; making the video does report a missing one.
    void Promise.all([loadPicture(scene.picture).catch(() => undefined), look === 'depth' && loadStage([scene])])
      .then(([picture]) => {
        if (!on) return;
        drawScene(c, scene, 0.9, { demo, style, picture, look });
        out.drawImage(big, 0, 0, 216, 384);
      });
    return () => {
      on = false;
    };
  }, [scene, demo, style, look]);
  return <canvas ref={ref} width={216} height={384} className="sf-thumb" role="img" aria-label={scene.visual} />;
}

function CheckList({ list }: { list: SfCheck[] }) {
  return (
    <ul className="sf-checks">
      {list.map((c) => (
        <li key={c.id} className={`is-${c.state}`}>
          <span className="sf-checks__sign" aria-hidden="true">
            {CHECK[c.state].sign}
          </span>
          <strong>
            {c.label}
            <span className="sr-only">: {CHECK[c.state].label}</span>
          </strong>
          <span className="muted">{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}

interface PartProps {
  run: SfRun;
  short: SfShort;
  busy: boolean;
  onDone: () => void;
}

/** The background of one scene: drawn, from your library, or made by AI. The figures stay the same. */
function Background({ run, short, scene, busy, onDone }: PartProps & { scene: number }) {
  const [open, setOpen] = useState(false);
  const now = short.scenes[scene].picture;
  return (
    <div className="sf-background">
      <Button small aria-expanded={open} aria-label={`Achtergrond van scène ${scene + 1}`} onClick={() => setOpen(!open)}>
        {now ? 'Achtergrond: beeld' : 'Achtergrond: getekend'}
      </Button>
      {open && <BackgroundPicker run={run} short={short} scene={scene} busy={busy} onDone={() => (setOpen(false), onDone())} />}
    </div>
  );
}

function BackgroundPicker({ run, short, scene, busy, onDone }: PartProps & { scene: number }) {
  const library = useApi(() => api.assets(), []);
  const connectors = useApi(() => api.connectors(), []);
  const set = useAction(api.sfPicture);
  const [made, setMade] = useState<Asset[]>([]);
  const make = useCostly((costOk) => api.sfVariants(run.id, short.id, { scene, count: 2, costOk }), setMade);
  const images = [...made, ...(library.data ?? []).filter((a) => /^image\/(jpeg|png|webp)$/.test(a.file?.mime ?? '') && !made.some((m) => m.id === a.id))].slice(0, 12);
  const canPaint = !run.test && !!connectors.data?.some((c) => c.id === 'openai-images' && c.enabled);
  const use = (assetId: string | null) => void set.run(run.id, short.id, scene, assetId).then((r) => r && onDone());
  return (
    <div className="stack-s">
      <div className="inline-actions">
        {short.scenes[scene].picture && (
          <Button small disabled={busy || set.busy} onClick={() => use(null)}>
            Weer tekenen
          </Button>
        )}
        {canPaint && (
          <Button small disabled={busy || make.busy} onClick={() => make.run()}>
            {make.busy ? 'Beelden maken…' : 'Maak 2 AI-varianten'}
          </Button>
        )}
      </div>
      <CostQuestion action={make} />
      {images.length > 0 ? (
        <ul className="sf-library">
          {images.map((a) => (
            <li key={a.id}>
              <button type="button" disabled={busy || set.busy} onClick={() => use(a.id)}>
                <LibraryImage id={a.id} />
                <span className="small">{a.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted">
          Nog geen beelden in je <a href="#/assets">Asset Library</a>. Gratis beelden zoek je in <a href="#/settings">Settings</a>.
        </p>
      )}
      {(set.error ?? make.error ?? library.error) && <p className="sf-warn small">{set.error ?? make.error ?? library.error}</p>}
    </div>
  );
}

function LibraryImage({ id }: { id: string }) {
  const url = useApi(() => api.assetFileUrl(id), [id]);
  return url.data ? <img src={url.data} alt="" loading="lazy" /> : <span className="sf-library__empty" />;
}

function Music({ run, short, busy, onDone }: PartProps) {
  const library = useApi(() => api.assets(), []);
  const set = useAction(api.sfMusic);
  const songs = (library.data ?? []).filter((a) => a.kind === 'audio' && a.file);
  return (
    <label className="sf-music">
      <span>Muziek onder de stem</span>
      <select className="ui-select" value={short.music?.assetId ?? ''} disabled={busy || set.busy} onChange={(e) => void set.run(run.id, short.id, e.target.value || null).then((r) => r && onDone())}>
        <option value="">Eigen ritme van de app</option>
        {short.music && !songs.some((a) => a.id === short.music!.assetId) && <option value={short.music.assetId}>{short.music.name}</option>}
        {songs.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <span className="small muted">Alleen muziek met bekende rechten wordt geaccepteerd.</span>
      {set.error && <span className="sf-warn small">{set.error}</span>}
    </label>
  );
}

/** Whether the voice had to go faster. Changing it costs nothing: the recording stays the same. */
function Tempo({ short, busy, onPick }: { short: SfShort; busy: boolean; onPick: (tempo: number | 'auto') => void }) {
  const t = short.tempo;
  if (short.voice.state !== 'done') return null;
  const speed = (n: number) => n.toFixed(1).replace('.', ',');
  return (
    <fieldset className="sf-pick" disabled={busy}>
      <legend>Tempo</legend>
      <p className="small muted">
        {!t ? 'Deze video is nog niet op tempo gecontroleerd. Kies Automatisch.' : t.factor > 1 ? `${t.chosen ? 'Door jou' : 'Automatisch'} ${Math.round((t.factor - 1) * 100)}% versneld: van ${speed(t.from)} naar ${speed(t.to)} woorden per seconde.` : `Versnellen is niet nodig: ${speed(t.from)} woorden per seconde.`} Aanpassen is gratis; de video wordt opnieuw getekend.
      </p>
      {(['auto', ...SF_TEMPOS] as const).map((x) => (
        <label key={x}>
          <input type="radio" name="sf-tempo" checked={!!t && (x === 'auto' ? !t.chosen : t.chosen === x)} onChange={() => onPick(x)} />
          <span>{x === 'auto' ? 'Automatisch' : x === 1 ? 'Normaal' : `${Math.round((x - 1) * 100)}% sneller`}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Type the spoken line yourself; the app draws a picture with it and checks the facts again. */
function OwnLine({ n, line, busy, onSave }: { n: number; line: string; busy: boolean; onSave: (line: string) => void }) {
  const [text, setText] = useState<string>();
  if (text === undefined)
    return (
      <Button small disabled={busy} aria-label={`Zin van scène ${n} zelf schrijven`} onClick={() => setText(line)}>
        Zin zelf schrijven
      </Button>
    );
  return (
    <div className="stack-s">
      <textarea className="ui-textarea" rows={3} maxLength={260} aria-label={`Eigen zin voor scène ${n}`} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="inline-actions">
        <Button small variant="primary" disabled={busy || text.trim().length < 3 || text.trim() === line} onClick={() => (onSave(text.trim()), setText(undefined))}>
          Gebruik deze zin
        </Button>
        <Button small onClick={() => setText(undefined)}>
          Annuleren
        </Button>
      </div>
    </div>
  );
}

/** What the strict viewer thought of the story, before there was a video. */
function Grip({ grip: g }: { grip: SfGrip }) {
  const waiting = g.state === 'todo' ? 'Nog niet beoordeeld sinds je laatste keuze.' : g.state === 'failed' ? 'De strenge kijker gaf geen bruikbaar oordeel. Kijk zelf kritisch.' : undefined;
  return (
    <section className="stack-s" aria-label="Pakt het verhaal?">
      <h4>Pakt het verhaal?</h4>
      {waiting ? (
        <p>{waiting}</p>
      ) : (
        <>
          {g.retell && <p>Zo begreep de kijker het: {g.retell}</p>}
          <p>
            <strong>{g.score}/100.</strong> {g.leaveAt ? `De strenge kijker zou wegvegen bij scène ${g.leaveAt}.` : 'De strenge kijker blijft tot het einde kijken.'} {g.why}
          </p>
          {g.scores && <p className="small muted">{SF_GRIP_CRITERIA.filter((k) => g.scores![k]).map((k) => `${SF_GRIP_LABELS[k]} ${g.scores![k]} van 5`).join(', ')}</p>}
          {g.rewritten && <p className="small">De eerste versie kreeg {g.before}/100 en is herschreven.</p>}
          {!!g.fixes?.length && (
            <ul>
              {g.fixes.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          <p className="small muted">Inschatting van het taalmodel, geen gemeten cijfer. Pas na publicatie weet je het echt.</p>
        </>
      )}
    </section>
  );
}

export function ShortDetail({ run, short, onDone }: { run: SfRun; short: SfShort; onDone: () => void }) {
  const [tab, setTab] = useState<Tab>('story');
  const [note, setNote] = useState('');
  const redo = useCostly(
    (costOk, body: { part: SfPart; scene?: number; note?: string; line?: string }) => api.sfRedo(run.id, short.id, { ...body, costOk }),
    () => (setNote(''), onDone()),
  );
  const choose = useCostly((costOk, body: SfPick) => api.sfChoose(run.id, short.id, { ...body, costOk }), onDone);
  const confirm = useAction(api.sfConfirm);
  const youtube = useAction(api.sfToYouTube);
  const download = useAction(api.downloadVideoAsset);
  const busy = redo.busy || choose.busy || !!run.busy;
  const again = (part: SfPart, scene?: number) => redo.run({ part, scene, note: note || undefined });
  const pick = (body: SfPick) => choose.run(body);
  const report = short.checks.length ? shortReport(short) : [];
  const problem = redo.error ?? choose.error ?? download.error ?? confirm.error;
  const name = `short-${short.titles[short.titleIndex].replace(/[^\w]+/g, '-').toLowerCase().slice(0, 50)}`;
  const save = (id: string | undefined, ext: string) => id && void download.run({ id, name: `${run.test ? 'DEMO-' : ''}${name}.${ext}` });

  return (
    <Panel title={short.titles[short.titleIndex]}>
      {report.length > 0 && (
        <ul className="sf-report" aria-label="Kwaliteitscontrole">
          {report.map((l) => (
            <li key={l.id} className={l.ok ? 'is-ok' : 'is-open'} title={l.why.join(' ')}>
              {l.label}
            </li>
          ))}
          <li className="is-open">Approval vereist</li>
        </ul>
      )}
      {short.warnings.length > 0 && (
        <ul className="sf-warnings" aria-label="Waarschuwingen">
          {short.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <div className="sf-redo">
        <label className="sf-note">
          <span className="small">Wens voor de nieuwe versie (mag leeg)</span>
          <input className="ui-input" value={note} maxLength={300} disabled={run.test} placeholder={run.test ? 'Werkt niet in een testopdracht' : 'Bijvoorbeeld: meer grappen over de ridder'} onChange={(e) => setNote(e.target.value)} />
        </label>
        <Button small disabled={busy} onClick={() => again('hook')}>
          Nieuwe hook
        </Button>
        <Button small disabled={busy} onClick={() => again('title')}>
          Nieuwe titel
        </Button>
        <Button small disabled={busy} onClick={() => again('voice')}>
          Stem opnieuw
        </Button>
        <Button small disabled={busy} onClick={() => again('short')}>
          Hele Short opnieuw
        </Button>
      </div>
      <CostQuestion action={redo} />
      <CostQuestion action={choose} />
      {problem && <ErrorState error={problem} />}
      <Tabs id="sf" label="Onderdelen van deze Short" tabs={TABS} value={tab} onChange={setTab} />
      <div id="sf-panel" role="tabpanel" aria-labelledby={`sf-tab-${tab}`} className="sf-panel">
        {tab === 'story' && (
          <>
            {short.stop && (
              <p>
                <strong>Eerste seconde: {short.stop.score} van 5.</strong> {short.stop.why} <span className="small muted">Mening van een testkijker die alleen de eerste zin en het eerste beeld zag.</span>
              </p>
            )}
            {short.grip && <Grip grip={short.grip} />}
            {short.held && (
              <p className="sf-warn">
                {short.grip
                  ? 'Gestopt voor het inspreken, zodat je niet betaalt voor een zwak verhaal. Kies Hele Short opnieuw voor een nieuw verhaal, of Stem opnieuw als je het toch goed vindt.'
                  : 'Eigen script. Kies Stem opnieuw voor de feitencheck en de stem. Je ziet eerst de kosten.'}
              </p>
            )}
            <fieldset className="sf-pick" disabled={busy}>
              <legend>Tekenstijl</legend>
              <div className="sf-looks">
                {SF_LOOKS.map((x) => (
                  <label key={x}>
                    <span aria-hidden="true">
                      <SceneThumb scene={short.scenes[0]} demo={run.test} style={run.style} look={x} />
                    </span>
                    <span>
                      <input type="radio" name="sf-look" checked={(short.look ?? 'night') === x} onChange={() => pick({ look: x })} /> {SF_LOOK_LABELS[x]}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Tempo short={short} busy={busy} onPick={(tempo) => pick({ tempo })} />
            <fieldset className="sf-pick" disabled={busy}>
              <legend>Openingshook</legend>
              {short.hooks.map((h, i) => (
                <label key={h.text}>
                  <input type="radio" name="sf-hook" checked={i === short.hookIndex} onChange={() => pick({ hookIndex: i })} />
                  <span>
                    {h.text} <span className="muted small">{run.test ? h.why : `${h.score}/100. ${h.why}`}</span>
                    {h.scores && !run.test && <span className="muted small sf-hookscores">{SF_HOOK_CRITERIA.map((k) => `${SF_HOOK_LABELS[k]} ${h.scores![k]}`).join(', ')}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
            {short.openings && short.openings.length > 1 && (
              <fieldset className="sf-pick" disabled={busy}>
                <legend>Openingsbeeld</legend>
                {short.openings.map((o, i) => (
                  <label key={i}>
                    <input type="radio" name="sf-opening" checked={i === (short.openingIndex ?? 0)} onChange={() => pick({ openingIndex: i })} />
                    <span>
                      {o.visual} <span className="muted small">{o.act && short.look === 'depth' ? SF_ACT_LABELS[o.act] : SF_SETTING_LABELS[o.setting]}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {short.endings && short.endings.length > 1 && (
              <fieldset className="sf-pick" disabled={busy}>
                <legend>Einde</legend>
                {short.endings.map((o, i) => (
                  <label key={i}>
                    <input type="radio" name="sf-ending" checked={i === (short.endingIndex ?? 0)} onChange={() => pick({ endingIndex: i })} />
                    <span>{o.line}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <ol className="sf-scenes">
              {short.scenes.map((s, i) => (
                <li key={i} className="sf-scene">
                  <SceneThumb scene={s} demo={run.test} style={run.style} look={short.look} />
                  <div className="sf-scene__text">
                    <p className="sf-scene__line">{s.line}</p>
                    <p className="small muted">{s.visual}</p>
                    <dl className="sf-facts">
                      <div>
                        <dt>Tekst</dt>
                        <dd>{s.text || 'geen'}</dd>
                      </div>
                      <div>
                        <dt>Plek</dt>
                        <dd>{s.act && short.look === 'depth' ? SF_ACT_LABELS[s.act] : SF_SETTING_LABELS[s.setting]}</dd>
                      </div>
                      <div>
                        <dt>Camera</dt>
                        <dd>{SF_CAMERA_LABELS[s.camera]}</dd>
                      </div>
                      <div>
                        <dt>Geluid</dt>
                        <dd>{SF_SFX_LABELS[s.sfx]}</dd>
                      </div>
                      <div>
                        <dt>Duur</dt>
                        <dd>{(s.durationSec ?? estimateLineSec(s.line)).toFixed(1).replace('.', ',')} s</dd>
                      </div>
                    </dl>
                    <Button small disabled={busy} aria-label={`Scène ${i + 1} opnieuw`} onClick={() => again('scene', i)}>
                      Scène opnieuw
                    </Button>
                    <OwnLine n={i + 1} line={s.line} busy={busy} onSave={(line) => redo.run({ part: 'scene', scene: i, line })} />
                    <Background run={run} short={short} scene={i} busy={busy} onDone={onDone} />
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
        {tab === 'words' && (
          <div className="stack-s">
            <fieldset className="sf-pick" disabled={busy}>
              <legend>Titel</legend>
              {short.titles.map((t, i) => (
                <label key={t}>
                  <input type="radio" name="sf-title" checked={i === short.titleIndex} onChange={() => pick({ titleIndex: i })} />
                  <span>
                    {t}
                    {short.covers?.[i] && (
                      <span className="small muted">
                        {' '}
                        Omslag: “{short.covers[i].text}”. {short.covers[i].picture}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
            <p>{short.why}</p>
            <p>
              {run.test ? null : (
                <>
                  <strong>SEO {short.seoScore}/100, retention {short.retentionScore}/100.</strong>{' '}
                </>
              )}
              <span className="muted">
                {short.scoreWhy}
                {run.test ? '' : ' Dit is een inschatting van het taalmodel, geen gemeten cijfer.'}
              </span>
            </p>
            <h4>Beschrijvingen</h4>
            <ol className="sf-descriptions">
              {short.descriptions.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ol>
            <h4>Hashtags en thumbnail</h4>
            <p>{short.hashtags.join(' ')}</p>
            {short.thumbnailTexts && short.thumbnailTexts.length > 1 ? (
              <fieldset className="sf-pick" disabled={busy}>
                <legend>Tekst op de thumbnail</legend>
                {short.thumbnailTexts.map((t, i) => (
                  <label key={t}>
                    <input type="radio" name="sf-thumbnail" checked={t === short.thumbnailText} onChange={() => pick({ thumbnailIndex: i })} />
                    <span>{t}</span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p>
                Op de thumbnail: <strong>{short.thumbnailText}</strong>
              </p>
            )}
            <h4>Wat je na publicatie bekijkt</h4>
            <dl className="sf-plan">
              {SF_ANALYTICS_PLAN.map((p) => (
                <div key={p.when}>
                  <dt>{p.when}</dt>
                  <dd>{p.what}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {tab === 'sources' && (
          <div className="stack-s">
            {run.test && <p className="sf-warn small">Voorbeeldbronnen: de pagina’s bestaan, maar zijn in deze test niet geopend.</p>}
            {short.facts.summary && <p>{short.facts.summary}</p>}
            {!!short.facts.claims?.length && (
              <ul className="sf-claims" aria-label="Feiten, legendes en grappen">
                {short.facts.claims.map((c) => (
                  <li key={c.text}>
                    <Chip tone={c.kind === 'fact' ? 'mint' : c.kind === 'joke' ? 'neutral' : 'amber'}>{SF_CLAIM_LABELS[c.kind]}</Chip>
                    <span>
                      {c.text} <span className="muted small">{c.kind === 'joke' ? 'verzonnen, geen feit' : c.sources.length ? `Bron ${c.sources.join(', ')}` : 'geen bron'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {short.facts.issues.length > 0 && (
              <ul className="sf-warnings">
                {short.facts.issues.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
            <h4>Bronnen</h4>
            <ul className="plain-list">
              {short.sources.map((n) => {
                const s = run.sources[n - 1];
                return s ? (
                  <li key={n}>
                    <span className="muted small">{n}. </span>
                    <a href={s.url} target="_blank" rel="noreferrer noopener">
                      {s.title}
                    </a>{' '}
                    <Chip tone={STRENGTH[s.strength].tone}>{STRENGTH[s.strength].label}</Chip> {short.facts.strongest === n && <Chip tone="mint">sterkste voor dit verhaal</Chip>}
                  </li>
                ) : null;
              })}
            </ul>
            <p className="small muted">Het label komt alleen van het webadres. Lees de bron zelf na voordat je publiceert.</p>
          </div>
        )}
        {tab === 'rights' && (
          <div className="stack-s">
            <Music run={run} short={short} busy={busy} onDone={onDone} />
            <h4>Rechtenoverzicht</h4>
            {short.rights?.length ? (
              <ul className="sf-rights">
                {short.rights.map((r) => (
                  <li key={`${r.what}${r.origin}`} className={r.ok ? 'is-ok' : 'is-open'}>
                    <strong>{r.what}</strong>
                    <span>
                      {r.origin}. {r.licence}.{r.note ? ` ${r.note}` : ''}{' '}
                      {r.url && (
                        <a href={r.url} target="_blank" rel="noreferrer noopener">
                          Bekijk de bron
                        </a>
                      )}
                      {r.credit && <span className="muted small"> Naamsvermelding komt in de beschrijving: {r.credit}</span>}
                    </span>
                    <Chip tone={r.ok ? 'mint' : 'rose'}>{r.ok ? 'mag op YouTube' : 'mag niet op YouTube'}</Chip>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                Poppetjes, decors, geluidseffecten en ritme zijn gemaakt door deze app. Stem: {short.voice.provider ?? 'geen'}. {short.voice.detail}
              </p>
            )}
          </div>
        )}
        {tab === 'checks' &&
          (short.checks.length ? (
            <div className="stack-s">
              {short.render.state === 'done' && (
                <fieldset className="sf-pick" disabled={confirm.busy}>
                  <legend>Dit kan alleen jij beoordelen</legend>
                  {(Object.keys(SF_CONFIRM) as SfConfirm[]).map((p) => (
                    <label key={p}>
                      <input type="checkbox" checked={!!short.confirmed?.includes(p)} onChange={(e) => void confirm.run(run.id, short.id, p, e.target.checked).then((r) => r && onDone())} />
                      <span>{SF_CONFIRM[p]}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <CheckList list={short.checks} />
              {!!short.policy?.length && (
                <>
                  <h4>YouTube-regels en monetization</h4>
                  <CheckList list={short.policy} />
                  <p className="small muted">{SF_NO_GUARANTEE} YouTube beslist zelf.</p>
                </>
              )}
            </div>
          ) : (
            <p className="muted">De controle volgt zodra de video klaar is.</p>
          ))}
      </div>
      {short.render.state === 'done' && (
        <div className="inline-actions">
          <Button small onClick={() => save(short.render.assetId, 'mp4')}>
            Video opslaan
          </Button>
          <Button small onClick={() => save(short.render.subtitlesId, 'srt')}>
            Ondertitels opslaan
          </Button>
          {short.libraryAssetId && <a href="#/assets">Staat in je Asset Library</a>}
          {short.releaseId ? (
            <a href="#/youtube/approval">Staat klaar in YouTube Studio, bij Goedkeuring</a>
          ) : (
            short.review === 'approved' &&
            !run.test &&
            !run.pilot && (
              <Button small variant="primary" disabled={youtube.busy || busy} onClick={() => void youtube.run(run.id, short.id).then((r) => r && onDone())}>
                Klaarzetten voor YouTube
              </Button>
            )
          )}
        </div>
      )}
      {short.review === 'approved' && run.pilot && <p className="small muted">Een proef gaat niet naar YouTube. Start hierna een gewone opdracht.</p>}
      {youtube.error && <ErrorState error={youtube.error} />}
    </Panel>
  );
}
