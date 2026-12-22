import { useEffect, useRef, useState } from 'react';
import { SF_CAMERA_LABELS, SF_HEIGHT, SF_SETTING_LABELS, SF_SFX_LABELS, SF_WIDTH, estimateLineSec, type SfCheck, type SfPart, type SfRun, type SfScene, type SfShort, type SfSource } from '@sbos/types';
import { Button, Chip, ErrorState, Panel } from '@sbos/ui';
import { api } from '../api';
import { Tabs } from '../components/Tabs';
import { useAction } from '../useApi';
import { drawScene } from './cartoon';

const TABS = [
  { id: 'story', label: 'Script en scènes' },
  { id: 'words', label: 'Titel en tekst' },
  { id: 'sources', label: 'Bronnen' },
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
function SceneThumb({ scene, demo }: { scene: SfScene; demo: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const big = document.createElement('canvas');
    big.width = SF_WIDTH;
    big.height = SF_HEIGHT;
    const c = big.getContext('2d');
    const out = ref.current?.getContext('2d');
    if (!c || !out) return;
    drawScene(c, scene, 0.9, { demo });
    out.drawImage(big, 0, 0, 216, 384);
  }, [scene, demo]);
  return <canvas ref={ref} width={216} height={384} className="sf-thumb" role="img" aria-label={scene.visual} />;
}

export function ShortDetail({ run, short, onDone }: { run: SfRun; short: SfShort; onDone: () => void }) {
  const [tab, setTab] = useState<Tab>('story');
  const [note, setNote] = useState('');
  const redo = useAction(api.sfRedo);
  const choose = useAction(api.sfChoose);
  const download = useAction(api.downloadVideoAsset);
  const busy = redo.busy || choose.busy || !!run.busy;
  const again = (part: SfPart, scene?: number) => void redo.run(run.id, short.id, { part, scene, note: note || undefined }).then((r) => r && (setNote(''), onDone()));
  const pick = (body: { titleIndex?: number; hookIndex?: number }) => void choose.run(run.id, short.id, body).then((r) => r && onDone());
  const name = `short-${short.titles[short.titleIndex].replace(/[^\w]+/g, '-').toLowerCase().slice(0, 50)}`;
  const save = (id: string | undefined, ext: string) => id && void download.run({ id, name: `${run.test ? 'DEMO-' : ''}${name}.${ext}` });

  return (
    <Panel title={short.titles[short.titleIndex]}>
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
      {(redo.error ?? choose.error ?? download.error) && <ErrorState error={(redo.error ?? choose.error ?? download.error)!} />}
      <Tabs id="sf" label="Onderdelen van deze Short" tabs={TABS} value={tab} onChange={setTab} />
      <div id="sf-panel" role="tabpanel" aria-labelledby={`sf-tab-${tab}`} className="sf-panel">
        {tab === 'story' && (
          <>
            <fieldset className="sf-pick" disabled={busy}>
              <legend>Openingshook</legend>
              {short.hooks.map((h, i) => (
                <label key={h.text}>
                  <input type="radio" name="sf-hook" checked={i === short.hookIndex} onChange={() => pick({ hookIndex: i })} />
                  <span>
                    {h.text} <span className="muted small">{run.test ? h.why : `${h.score}/100. ${h.why}`}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <ol className="sf-scenes">
              {short.scenes.map((s, i) => (
                <li key={i} className="sf-scene">
                  <SceneThumb scene={s} demo={run.test} />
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
                        <dd>{SF_SETTING_LABELS[s.setting]}</dd>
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
                  <span>{t}</span>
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
            <p>
              Op de thumbnail: <strong>{short.thumbnailText}</strong>
            </p>
          </div>
        )}
        {tab === 'sources' && (
          <div className="stack-s">
            {run.test && <p className="sf-warn small">Voorbeeldbronnen: de pagina’s bestaan, maar zijn in deze test niet geopend.</p>}
            <ul className="plain-list">
              {short.sources.map((n) => {
                const s = run.sources[n - 1];
                return s ? (
                  <li key={n}>
                    <a href={s.url} target="_blank" rel="noreferrer noopener">
                      {s.title}
                    </a>{' '}
                    <Chip tone={STRENGTH[s.strength].tone}>{STRENGTH[s.strength].label}</Chip>
                  </li>
                ) : null;
              })}
            </ul>
            <p className="small muted">Het label komt alleen van het webadres. Lees de bron zelf na voordat je publiceert.</p>
            <h4>Gebruikte onderdelen</h4>
            <ul className="sf-descriptions">
              <li>Poppetjes en decors: getekend door deze app</li>
              <li>Geluidseffecten en ritme: gemaakt door deze app</li>
              <li>
                Stem: {short.voice.provider ?? 'geen'}. {short.voice.detail}
              </li>
            </ul>
          </div>
        )}
        {tab === 'checks' &&
          (short.checks.length ? (
            <ul className="sf-checks">
              {short.checks.map((c) => (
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
        </div>
      )}
    </Panel>
  );
}
