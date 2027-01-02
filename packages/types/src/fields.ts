import type { EntityKind } from './entities';

export type FieldType = 'text' | 'date' | 'time' | 'email' | 'url' | 'tel' | 'number' | 'select' | 'list';

/** One kind-specific field, stored in BrainEntity.meta. The server validates it; the dashboard renders it. */
export interface FieldSpec {
  key: string;
  label: string;
  type: FieldType;
  options?: readonly { value: string; label: string }[];
  min?: number;
  max?: number;
  hint?: string;
}

export const ROUTINE_CADENCES = [
  { value: 'daily', label: 'Dagelijks' },
  { value: 'weekly', label: 'Wekelijks' },
  { value: 'monthly', label: 'Maandelijks' },
] as const;

export const REPEAT_OPTIONS = [
  { value: 'day', label: 'Elke dag' },
  { value: 'week', label: 'Elke week' },
  { value: 'month', label: 'Elke maand' },
] as const;

const WEEKDAYS = [
  { value: '1', label: 'maandag' },
  { value: '2', label: 'dinsdag' },
  { value: '3', label: 'woensdag' },
  { value: '4', label: 'donderdag' },
  { value: '5', label: 'vrijdag' },
  { value: '6', label: 'zaterdag' },
  { value: '0', label: 'zondag' },
] as const;

/** Fields per record type. Types without extra fields use only the common ones. */
export const KIND_FIELDS: Record<EntityKind, readonly FieldSpec[]> = {
  inbox: [],
  idea: [],
  note: [],
  preference: [],
  task: [
    { key: 'dueDate', label: 'Deadline', type: 'date' },
    { key: 'scheduledFor', label: 'Gepland op', type: 'date', hint: 'De dag waarop je eraan werkt' },
    { key: 'estimateMinutes', label: 'Geschatte tijd (minuten)', type: 'number', min: 1, max: 10_000 },
    { key: 'repeatEvery', label: 'Herhalen', type: 'select', options: REPEAT_OPTIONS },
    { key: 'repeatInterval', label: 'Elke hoeveel (bij herhalen)', type: 'number', min: 1, max: 52 },
  ],
  project: [
    { key: 'deadline', label: 'Deadline', type: 'date' },
    { key: 'url', label: 'Link', type: 'url' },
  ],
  goal: [
    { key: 'targetDate', label: 'Streefdatum', type: 'date' },
    { key: 'metric', label: 'Hoe meet je het?', type: 'text' },
  ],
  decision: [
    { key: 'decidedAt', label: 'Besloten op', type: 'date' },
    { key: 'rationale', label: 'Waarom', type: 'text' },
    { key: 'alternatives', label: 'Overwogen alternatieven', type: 'list', hint: 'Komma-gescheiden' },
  ],
  contact: [
    { key: 'email', label: 'E-mail', type: 'email' },
    { key: 'phone', label: 'Telefoon', type: 'tel' },
    { key: 'organization', label: 'Organisatie', type: 'text' },
    { key: 'role', label: 'Rol', type: 'text' },
    { key: 'url', label: 'Website of profiel', type: 'url' },
  ],
  routine: [
    { key: 'cadence', label: 'Hoe vaak', type: 'select', options: ROUTINE_CADENCES },
    { key: 'dayOfWeek', label: 'Dag (bij wekelijks)', type: 'select', options: WEEKDAYS },
    { key: 'dayOfMonth', label: 'Dag van de maand (bij maandelijks)', type: 'number', min: 1, max: 31 },
    { key: 'time', label: 'Tijd', type: 'time' },
  ],
  source: [
    { key: 'url', label: 'URL', type: 'url' },
    { key: 'author', label: 'Auteur of maker', type: 'text' },
  ],
  content_concept: [
    { key: 'channel', label: 'Kanaal', type: 'text' },
    { key: 'audience', label: 'Doelgroep', type: 'text' },
    { key: 'goal', label: 'Doel', type: 'text' },
  ],
};
