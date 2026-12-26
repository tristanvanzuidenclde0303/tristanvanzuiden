import { useEffect, useState, type FormEvent } from 'react';
import type { PromptRecord, ShortPackage, ShortVariant, VideoAsset } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';

/** The exact instructions that went to the model, so you can check what it was asked. */
export function PromptList({ prompts }: { prompts: PromptRecord[] }) {
  if (!prompts.length) return <p className="muted small">Geen AI gebruikt.</p>;
  return (
    <div className="yt-prompts">
      {prompts.map((p, i) => (
        <details key={i} className="yt-prompt">
          <summary className="small">
            {p.purpose} · {p.model}
          </summary>
          <h5 className="small">Systeeminstructie</h5>
          <pre className="yt-pre">{p.system}</pre>
          <h5 className="small">Opdracht</h5>
          <pre className="yt-pre">{p.prompt}</pre>
        </details>
      ))}
    </div>
  );
}

export function AssetPicker({ assets, value, onChange, label, kinds = ['upload'] }: { assets: VideoAsset[]; value: string; onChange: (v: string) => void; label: string; kinds?: VideoAsset['role'][] }) {
  const list = assets.filter((a) => kinds.includes(a.role));
  return (
    <label className="small">
      {label}
      <select className="ui-select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{list.length ? 'Kies…' : 'Nog niets in Video Studio'}</option>
        {list.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
            {a.durationSec ? ` (${Math.round(a.durationSec)} s)` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

function VariantCard({ pkg, index, assets, onChanged, onRelease, navigate }: { pkg: ShortPackage; index: number; assets: VideoAsset[]; onChanged: () => void; onRelease: (releaseId: string) => void; navigate: SectionProps['navigate'] }) {
  const v = pkg.variants[index];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ShortVariant>(v);
  const [assetId, setAssetId] = useState('');
  const save = useAction(() =>
    api.ytUpdateVariant(pkg.id, index, {
      hook: draft.hook,
      script: draft.script,
      voiceover: draft.voiceover,
      title: draft.title,
      description: draft.description,
      addedValue: draft.addedValue,
      hashtags: draft.hashtags,
      captions: draft.captions,
    }),
  );
  const exportIt = useAction(() => api.ytExportVariant(pkg.id, index, assetId));
  const release = useAction(() => api.ytCreateRelease({ packageId: pkg.id, variant: index }));
  const [exported, setExported] = useState<string>();
  useEffect(() => setDraft(v), [v]);
  const err = save.error ?? exportIt.error ?? release.error;
  const field = (key: 'hook' | 'title' | 'description' | 'voiceover' | 'script' | 'addedValue', label: string, rows = 2) => (
    <label className="small">
      {label}
      <textarea className="ui-input" rows={rows} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
    </label>
  );

  return (
    <article className="yt-variant" aria-label={`Variant ${index + 1}: ${v.label}`}>
      <header className="yt-variant__head">
        <span className="yt-variant__num">{index + 1}</span>
        <h4>{v.label}</h4>
      </header>
      <p className="yt-variant__added small">
        <strong>Eigen invalshoek</strong> {v.addedValue}
      </p>
      {editing ? (
        <div className="stack">
          {field('addedValue', 'Wat deze variant zelf toevoegt')}
          {field('hook', 'Hook')}
          {field('script', 'Script', 5)}
          {field('voiceover', 'Voice-overtekst', 4)}
          {field('title', 'Titel', 1)}
          {field('description', 'Beschrijving', 3)}
          <label className="small">
            Hashtags
            <input className="ui-input" value={draft.hashtags.join(' ')} onChange={(e) => setDraft({ ...draft, hashtags: e.target.value.split(/\s+/).filter(Boolean) })} />
          </label>
          <div className="inline-actions">
            <Button small variant="primary" disabled={save.busy} onClick={async () => (await save.run()) && (setEditing(false), onChanged())}>
              Opslaan
            </Button>
            <Button small onClick={() => (setDraft(v), setEditing(false))}>
              Annuleren
            </Button>
          </div>
        </div>
      ) : (
        <dl className="yt-variant__body small">
          <dt>Hook</dt>
          <dd className="yt-variant__hook">{v.hook}</dd>
          <dt>Script</dt>
          <dd className="yt-variant__text">{v.script}</dd>
          <dt>Voice-over</dt>
          <dd className="yt-variant__text">{v.voiceover}</dd>
          {v.shotlist.length > 0 && (
            <>
              <dt>Shotlist</dt>
              <dd>
                <ol className="yt-shots">
                  {v.shotlist.map((s, i) => (
                    <li key={i}>
                      <span className="mono">{s.time}</span> {s.shot}
                    </li>
                  ))}
                </ol>
              </dd>
            </>
          )}
          {v.captions.length > 0 && (
            <>
              <dt>Tekst in beeld</dt>
              <dd>{v.captions.join(' · ')}</dd>
            </>
          )}
          <dt>Titel</dt>
          <dd>{v.title}</dd>
          <dt>Beschrijving</dt>
          <dd>{v.description}</dd>
          <dt>Hashtags</dt>
          <dd>{v.hashtags.join(' ')}</dd>
          <dt>Thumbnail</dt>
          <dd>
            <span className="yt-thumb-idea">{v.thumbnail.text || '—'}</span> {v.thumbnail.composition}
            {v.thumbnail.colors && <span className="muted"> · {v.thumbnail.colors}</span>}
          </dd>
        </dl>
      )}
      {!editing && (
        <footer className="yt-variant__actions">
          <Button small onClick={() => setEditing(true)}>
            Bewerken
          </Button>
          <div className="yt-variant__export">
            <AssetPicker assets={assets} value={assetId} onChange={setAssetId} label="Je opname" />
            <Button small disabled={!assetId || exportIt.busy} onClick={async () => {
              const res = await exportIt.run();
              if (res) (setExported(res.project.id), onChanged());
            }}>
              Naar Video Studio (9:16)
            </Button>
          </div>
          {(exported || v.exports?.length) && (
            <p className="small">
              In Video Studio gezet als 9:16-project met hook, captions, beschrijving en ondertitels (tijden geschat).{' '}
              <button type="button" className="link-button" onClick={() => navigate('video')}>
                Open Video Studio
              </button>
            </p>
          )}
          <Button small variant="primary" disabled={release.busy} onClick={async () => {
            const r = await release.run();
            if (r) onRelease(r.id);
          }}>
            Klaarzetten voor goedkeuring
          </Button>
        </footer>
      )}
      {err && <ErrorState error={err} />}
    </article>
  );
}

function PackageView({ pkg, assets, onChanged, onRelease, navigate }: { pkg: ShortPackage; assets: VideoAsset[]; onChanged: () => void; onRelease: (id: string) => void; navigate: SectionProps['navigate'] }) {
  const remove = useAction(() => api.ytDeletePackage(pkg.id));
  return (
    <Panel
      title={pkg.idea}
      actions={
        <span className="inline-actions">
          <OriginBadge origin={pkg.origin} detail={pkg.model} />
          <Button small variant="danger" disabled={remove.busy} onClick={async () => window.confirm('Dit Shorts-pakket verwijderen?') && (await remove.run()) && onChanged()}>
            Verwijderen
          </Button>
        </span>
      }
    >
      <div className="yt-variants">
        {pkg.variants.map((_, i) => (
          <VariantCard key={i} pkg={pkg} index={i} assets={assets} onChanged={onChanged} onRelease={onRelease} navigate={navigate} />
        ))}
      </div>
      {pkg.dropped.length > 0 && (
        <p className="small muted" role="note">
          Weggelaten: {pkg.dropped.map((d) => `${d.label} (${d.reason})`).join('; ')}
        </p>
      )}
      <details className="yt-sources">
        <summary className="small">Bronnen en AI-instructies</summary>
        <ul className="small">
          {pkg.sources.length ? pkg.sources.map((s, i) => <li key={i}>{s.label}</li>) : <li>Alleen het idee dat je opgaf</li>}
        </ul>
        <PromptList prompts={pkg.prompts} />
      </details>
    </Panel>
  );
}

/** One idea in, three different takes out, each with what it adds of its own. */
export function FactoryPanel({ topicId, onRelease, navigate }: { topicId?: string; onRelease: (id: string) => void; navigate: SectionProps['navigate'] }) {
  const packages = useApi(() => api.ytPackages(), []);
  const topics = useApi(() => api.ytTopics(), []);
  const assets = useApi(() => api.videoAssets(), []);
  const [idea, setIdea] = useState('');
  const [topic, setTopic] = useState(topicId ?? '');
  useEffect(() => setTopic(topicId ?? ''), [topicId]);
  const make = useAction(() => api.ytMakePackage(topic ? { topicId: topic, idea: idea.trim() || undefined } : { idea: idea.trim() }));
  const ready = !!topic || idea.trim().length >= 3;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await make.run()) (setIdea(''), packages.reload());
  };
  return (
    <div className="stack">
      <Panel title="Shorts Factory">
        <form className="stack" onSubmit={(e) => void submit(e)} aria-label="Shorts maken van één idee">
          <label className="small">
            Idee uit de Idea Engine
            <select className="ui-select" value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="">Geen: ik beschrijf het zelf</option>
              {(topics.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.potential !== undefined ? `${t.potential} · ` : ''}
                  {t.title}
                </option>
              ))}
            </select>
          </label>
          <label className="small">
            {topic ? 'Extra aanwijzing (optioneel)' : 'Idee'}
            <textarea className="ui-input" rows={2} value={idea} maxLength={1000} placeholder="bijv. Waarom een noodfonds van drie maanden genoeg is" onChange={(e) => setIdea(e.target.value)} />
          </label>
          <div className="inline-actions">
            <Button type="submit" variant="primary" disabled={!ready || make.busy}>
              {make.busy ? 'Bezig…' : 'Maak 3 varianten'}
            </Button>
          </div>
          <p className="muted small">
            Per idee drie varianten, elk met een eigen invalshoek: hook, script, voice-over, shotlist, tekst in beeld, titel, beschrijving, hashtags en een thumbnail-idee. Varianten die op elkaar lijken of niets eigens toevoegen worden weggelaten. Er is bewust geen knop om in één keer tientallen video’s te maken.
          </p>
          {make.error && <ErrorState error={make.error} />}
        </form>
      </Panel>
      {packages.loading && !packages.data && <LoadingState label="Shorts-pakketten laden" />}
      {packages.error && <ErrorState error={packages.error} onRetry={packages.reload} />}
      {packages.data?.length === 0 && <EmptyState title="Nog geen Shorts">Kies hierboven een idee of beschrijf er een.</EmptyState>}
      {packages.data?.map((p) => (
        <PackageView key={p.id} pkg={p} assets={assets.data ?? []} onChanged={packages.reload} onRelease={onRelease} navigate={navigate} />
      ))}
      {!!packages.data?.length && (
        <p className="muted small">
          <Chip tone="violet">tip</Chip> Neem eerst je opname op en upload die in Video Studio; kies hem dan bij "Je opname" om een 9:16-project met alles erin te maken.
        </p>
      )}
    </div>
  );
}
