import type { DataOrigin, Provenance } from './origin';

export const ENTITY_KINDS = [
  'inbox',
  'idea',
  'project',
  'goal',
  'task',
  'decision',
  'note',
  'source',
  'contact',
  'content_concept',
  'routine',
  'preference',
] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

export const ENTITY_STATUSES = ['draft', 'open', 'active', 'waiting', 'done', 'archived'] as const;
export type EntityStatus = (typeof ENTITY_STATUSES)[number];

export const RELATION_TYPES = ['relates_to', 'part_of', 'blocks', 'derived_from', 'decided_in', 'supports'] as const;
export type RelationType = (typeof RELATION_TYPES)[number];

/** How a relation reads from its source ("this task … that project") and from its target. */
export const RELATION_LABELS: Record<RelationType, { out: string; in: string }> = {
  relates_to: { out: 'hangt samen met', in: 'hangt samen met' },
  part_of: { out: 'hoort bij', in: 'bevat' },
  blocks: { out: 'blokkeert', in: 'wordt geblokkeerd door' },
  derived_from: { out: 'is afgeleid van', in: 'is de basis voor' },
  decided_in: { out: 'is besloten in', in: 'legt besluit vast voor' },
  supports: { out: 'draagt bij aan', in: 'wordt gesteund door' },
};

export const PRIORITIES = ['none', 'low', 'medium', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface Relation {
  targetId: string;
  type: RelationType;
}

export interface BrainEntity {
  id: string;
  kind: EntityKind;
  title: string;
  content: string;
  tags: string[];
  status: EntityStatus;
  priority: Priority;
  relations: Relation[];
  source: Provenance;
  /** Kind-specific fields, e.g. dueDate for tasks or cadence for routines. */
  meta: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type NewBrainEntity = Pick<BrainEntity, 'kind' | 'title'> &
  Partial<Pick<BrainEntity, 'content' | 'tags' | 'status' | 'priority' | 'relations' | 'meta'>> & {
    source?: Partial<Provenance>;
  };

export type BrainEntityPatch = Partial<Pick<BrainEntity, 'title' | 'content' | 'tags' | 'status' | 'priority' | 'relations' | 'meta'>>;

/** One change to a record. Every create, update and delete is kept. */
export interface AuditEntry {
  id: number;
  entityId: string;
  action: 'created' | 'updated' | 'deleted';
  at: string;
  /** Who caused the change. */
  actor: DataOrigin;
  /** Changed fields with their old and new values. */
  changes: Record<string, { from: unknown; to: unknown }>;
}

export interface EntityQuery {
  q?: string;
  kind?: EntityKind;
  status?: EntityStatus;
  tag?: string;
  limit?: number;
}

export const ENTITY_LABELS: Record<EntityKind, string> = {
  inbox: 'Inbox',
  idea: 'Idee',
  project: 'Project',
  goal: 'Doel',
  task: 'Taak',
  decision: 'Beslissing',
  note: 'Notitie',
  source: 'Bron',
  contact: 'Contact',
  content_concept: 'Contentconcept',
  routine: 'Routine',
  preference: 'Voorkeur',
};

/** A file attached to a record (usually a source). Contents live on disk, never in the database. */
export interface FileRecord {
  id: string;
  entityId: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  createdAt: string;
}

/**
 * The key two titles must share to count as "the same": Unicode-normalised,
 * whitespace collapsed, case-folded (also for É, Ö, ß…). Used for duplicate
 * detection and for merging graph nodes.
 */
export function titleKey(title: string): string {
  return title.normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('nl-NL');
}
