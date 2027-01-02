import { useState } from 'react';
import { MARKETING_FORMATS, type ContentFormat, type Platform } from '@sbos/types';
import { Panel } from '@sbos/ui';
import type { SectionProps } from '../App';
import { SectionHeader } from '../components/common';
import { Tabs } from '../components/Tabs';
import { BrandPanel, DraftList, GenerateForm, Loading, ScheduleView, useDrafts } from '../studio/shared';
import '../studio/studio.css';

const TABS = [
  { id: 'campaign', label: 'Campagnes' },
  { id: 'content_strategy', label: 'Contentstrategie' },
  { id: 'ad', label: 'Advertenties' },
  { id: 'newsletter', label: 'Nieuwsbrieven' },
  { id: 'calendar', label: 'Contentkalender' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const BRIEFS: Record<Exclude<TabId, 'calendar'>, { title: string; idea: string; placeholder: string; platforms: readonly Platform[]; defaults: Platform[] }> = {
  campaign: { title: 'Nieuwe campagne', idea: 'Wat wil je bereiken, en waarmee?', placeholder: 'bijv. Lancering van de online cursus in maart', platforms: [], defaults: [] },
  content_strategy: { title: 'Nieuwe contentstrategie', idea: 'Voor welk merk, product of doel?', placeholder: 'bijv. Strategie voor de komende drie maanden rond de cursus', platforms: [], defaults: [] },
  ad: { title: 'Nieuwe advertentie', idea: 'Wat bied je aan, en aan wie?', placeholder: 'bijv. Gratis proefles voor starters', platforms: ['instagram', 'facebook', 'tiktok', 'linkedin', 'youtube'], defaults: ['instagram'] },
  newsletter: { title: 'Nieuwe nieuwsbrief', idea: 'Waar gaat deze editie over?', placeholder: 'bijv. Terugblik op december en wat er in januari komt', platforms: [], defaults: [] },
};

/** Campaigns, strategies, ads, newsletters and calendars, written with your Brand files. Nothing is published. */
export function MarketingStudio({ navigate }: SectionProps) {
  const [tab, setTab] = useState<TabId>('campaign');
  const drafts = useDrafts();
  const all = drafts.data ?? [];
  const format: ContentFormat = tab === 'calendar' ? 'content_calendar' : tab;
  const shown = all.filter((d) => d.brief.format === format);

  return (
    <div className="stack">
      <SectionHeader
        title="Marketing Studio"
        intro="Campagnes, contentstrategieën, advertenties, nieuwsbrieven en contentkalenders, geschreven met je Brand-bestanden. Je ziet altijd eerst een preview. Exporteren en inplannen kan pas na goedkeuring, en publiceren doe je zelf."
      />
      <BrandPanel navigate={navigate} />
      <Tabs id="marketing" label="Onderdelen" tabs={TABS} value={tab} onChange={setTab} />
      <div id="marketing-panel" role="tabpanel" aria-labelledby={`marketing-tab-${tab}`} className="stack">
        {tab === 'calendar' ? (
          <>
            <Panel title="Contentkalender laten maken">
              <GenerateForm key="calendar" formats={['content_calendar']} platforms={[]} ideaLabel="Waarover wil je de komende weken posten?" placeholder="bijv. Twee weken rond de lancering, op Instagram, LinkedIn en in de nieuwsbrief" onCreated={drafts.refresh} />
            </Panel>
            <ScheduleView drafts={all.filter((d) => MARKETING_FORMATS.includes(d.brief.format as never) || d.brief.platform)} navigate={navigate} />
          </>
        ) : (
          <Panel title={BRIEFS[tab].title}>
            <GenerateForm key={tab} formats={[tab]} platforms={BRIEFS[tab].platforms} defaultPlatforms={BRIEFS[tab].defaults} ideaLabel={BRIEFS[tab].idea} placeholder={BRIEFS[tab].placeholder} withCount={tab === 'ad'} onCreated={drafts.refresh} />
          </Panel>
        )}
        <Loading state={drafts} />
        {drafts.data && <DraftList drafts={shown} empty="Nog geen concepten van deze soort" navigate={navigate} onChanged={drafts.refresh} />}
      </div>
    </div>
  );
}
