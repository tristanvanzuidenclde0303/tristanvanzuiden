import { useState, type FormEvent } from 'react';
import { CONTENT_FORMAT_LABELS, PLATFORMS, SOCIAL_FORMATS, type ContentFormat, type Platform } from '@sbos/types';
import { Button, ErrorState, Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { SectionHeader } from '../components/common';
import { Tabs } from '../components/Tabs';
import { categoryLabel } from '../library/shared';
import { BrandPanel, DraftList, GenerateForm, Loading, PlatformPicker, ScheduleView, useDrafts } from '../studio/shared';
import '../studio/studio.css';

const TABS = [
  { id: 'create', label: 'Maken' },
  { id: 'reuse', label: 'Hergebruiken' },
  { id: 'planning', label: 'Planning' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const SOCIAL = new Set<string>([...SOCIAL_FORMATS, 'instagram_post', 'linkedin_post', 'x_post']);

/** Posts, captions, hooks, hashtags and scripts per platform; variations and reuse of what you already have. */
export function SocialStudio({ navigate }: SectionProps) {
  const [tab, setTab] = useState<TabId>('create');
  const drafts = useDrafts();
  const all = drafts.data ?? [];
  const social = all.filter((d) => SOCIAL.has(d.brief.format) || (d.brief.platform && d.brief.platform !== 'newsletter' && !['campaign', 'content_strategy', 'content_calendar'].includes(d.brief.format)));

  return (
    <div className="stack">
      <SectionHeader
        title="Social Media Studio"
        intro="Posts, captions, hooks, hashtags en scripts voor Instagram, TikTok, LinkedIn, Facebook en YouTube, met variaties per platform en hergebruik van bestaande content. Altijd eerst een preview, goedkeuring vóór exporteren of inplannen, en nooit automatisch publiceren."
      />
      <BrandPanel navigate={navigate} />
      <Tabs id="social" label="Onderdelen" tabs={TABS} value={tab} onChange={setTab} />
      <div id="social-panel" role="tabpanel" aria-labelledby={`social-tab-${tab}`} className="stack">
        {tab === 'create' && (
          <Panel title="Nieuwe content">
            <GenerateForm formats={SOCIAL_FORMATS} platforms={PLATFORMS.filter((p) => p !== 'newsletter')} defaultPlatforms={['instagram']} placeholder="bijv. Drie tips om te beginnen met beleggen" withCount onCreated={drafts.refresh} />
          </Panel>
        )}
        {tab === 'reuse' && <Reuse onCreated={drafts.refresh} />}
        {tab === 'planning' && <ScheduleView drafts={all} navigate={navigate} />}
        <Loading state={drafts} />
        {drafts.data && tab !== 'planning' && <DraftList drafts={social} empty="Nog geen social-concepten" navigate={navigate} onChanged={drafts.refresh} />}
      </div>
    </div>
  );
}

/** New content from an existing draft or from one of your files. */
function Reuse({ onCreated }: { onCreated: () => void }) {
  const drafts = useApi(() => api.drafts(), []);
  const files = useApi(() => api.library(), []);
  const [source, setSource] = useState('');
  const [format, setFormat] = useState<ContentFormat>('social_post');
  const [platforms, setPlatforms] = useState<Platform[]>(['instagram', 'linkedin']);
  const repurpose = useAction(api.marketingRepurpose);
  const [made, setMade] = useState(0);
  const readable = (files.data ?? []).filter((f) => f.text.readable && f.category !== 'brand');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const [kind, id] = source.split(':');
    const res = await repurpose.run({ [kind === 'file' ? 'fileId' : 'draftId']: id, targets: platforms.map((p) => ({ format, platform: p })) });
    if (res) {
      setMade(res.length);
      onCreated();
    }
  };

  return (
    <Panel title="Bestaande content hergebruiken">
      <form className="studio-form" onSubmit={submit} aria-label="Content hergebruiken">
        <label className="ui-field studio-form__wide">
          <span className="ui-field__label">Bron</span>
          <select className="ui-input" value={source} onChange={(e) => setSource(e.target.value)} required>
            <option value="">Kies een concept of bestand…</option>
            {(drafts.data?.length ?? 0) > 0 && (
              <optgroup label="Concepten">
                {drafts.data!.map((d) => (
                  <option key={d.id} value={`draft:${d.id}`}>
                    {CONTENT_FORMAT_LABELS[d.brief.format]}: {d.brief.idea.split('\n')[0].slice(0, 60)}
                  </option>
                ))}
              </optgroup>
            )}
            {readable.length > 0 && (
              <optgroup label="Bestanden">
                {readable.map((f) => (
                  <option key={f.entity.id} value={`file:${f.entity.id}`}>
                    {categoryLabel(f.category)}: {f.entity.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <label className="ui-field">
          <span className="ui-field__label">Maak er</span>
          <select className="ui-input" value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
            {SOCIAL_FORMATS.map((f) => (
              <option key={f} value={f}>
                {CONTENT_FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        </label>
        <div className="studio-form__wide">
          <PlatformPicker value={platforms} onChange={setPlatforms} options={PLATFORMS.filter((p) => p !== 'newsletter')} label="Voor" />
        </div>
        <div className="studio-form__wide studio-form__actions">
          <Button type="submit" variant="primary" disabled={!source || !platforms.length || repurpose.busy}>
            {repurpose.busy ? 'Schrijven…' : `Maak ${platforms.length} concept${platforms.length === 1 ? '' : 'en'}`}
          </Button>
          <span className="muted small">De kern blijft hetzelfde; er wordt niets nieuws verzonnen. Elk resultaat is een concept met preview.</span>
        </div>
        {made > 0 && !repurpose.busy && (
          <p role="status" className="small">
            {made} nieuw{made === 1 ? '' : 'e'} concept{made === 1 ? '' : 'en'} hieronder.
          </p>
        )}
        {repurpose.error && <ErrorState error={repurpose.error} />}
      </form>
    </Panel>
  );
}
