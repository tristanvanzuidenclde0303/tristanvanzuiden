import type { BrainEntity, ContentDraft, EntityKind, VideoProject } from '@sbos/types';

/** What the left column of the home page counts. Every number comes from your own data. */
export interface AreaSources {
  items?: BrainEntity[];
  todayCount?: number;
  drafts?: ContentDraft[];
  videos?: VideoProject[];
}

export interface Area {
  id: string;
  label: string;
  /** Hash link the row opens, e.g. #/brain?tag=youtube. */
  href: string;
  /** Shown under the label so you know how items end up here. */
  hint?: string;
  /** Undefined while the data it needs has not loaded (or failed). */
  count: number | undefined;
}

const OPEN = (e: BrainEntity) => e.status !== 'done' && e.status !== 'archived';

function ofKind(items: BrainEntity[] | undefined, kind: EntityKind): number | undefined {
  return items?.filter((e) => e.kind === kind && OPEN(e)).length;
}

function withTag(items: BrainEntity[] | undefined, tag: string): number | undefined {
  return items?.filter((e) => OPEN(e) && e.tags.includes(tag)).length;
}

/** Tag-based areas: give a record this tag in Second Brain and it is counted here. */
export const AREA_TAGS = { werk: 'werk', youtube: 'youtube', social: 'social', trading: 'trading' } as const;

export function buildAreas(s: AreaSources): Area[] {
  const tagArea = (id: keyof typeof AREA_TAGS, label: string): Area => ({
    id,
    label,
    href: `#/brain?tag=${AREA_TAGS[id]}`,
    hint: `tag #${AREA_TAGS[id]}`,
    count: withTag(s.items, AREA_TAGS[id]),
  });
  return [
    { id: 'inbox', label: 'Inbox', href: '#/brain?kind=inbox', count: ofKind(s.items, 'inbox') },
    { id: 'today', label: 'Vandaag', href: '#/brain?insight=briefing', hint: 'focus van vandaag', count: s.todayCount },
    { id: 'next', label: 'Volgende acties', href: '#/brain?kind=task&insight=next', hint: 'open taken', count: ofKind(s.items, 'task') },
    tagArea('werk', 'Werk'),
    { id: 'projects', label: 'Projecten', href: '#/projects', count: ofKind(s.items, 'project') },
    { id: 'content', label: 'Content', href: '#/content', hint: 'concepten', count: s.drafts?.filter((d) => d.status !== 'published').length },
    { id: 'video', label: 'Video', href: '#/video', hint: 'videoprojecten', count: s.videos?.length },
    tagArea('youtube', 'YouTube'),
    tagArea('social', 'Social Media'),
    tagArea('trading', 'Trading'),
    { id: 'files', label: 'Bestanden', href: '#/brain?kind=source', hint: 'bronnen met bestanden', count: ofKind(s.items, 'source') },
  ];
}
