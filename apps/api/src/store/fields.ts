import { z } from 'zod';
import { KIND_FIELDS, type EntityKind, type FieldSpec } from '@sbos/types';

const TEXT_MAX = 2000;

function fieldSchema(f: FieldSpec): z.ZodType {
  switch (f.type) {
    case 'date':
      return z.iso.date();
    case 'time':
      return z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Gebruik UU:MM');
    case 'email':
      return z.email();
    case 'url':
      return z.url({ protocol: /^https?$/ });
    case 'tel':
      return z.string().max(40).regex(/^[+\d][\d\s().-]*$/, 'Ongeldig telefoonnummer');
    case 'number':
      return z.coerce.number().int().min(f.min ?? -1e9).max(f.max ?? 1e9);
    case 'select':
      return z.enum(f.options!.map((o) => o.value) as [string, ...string[]]);
    case 'list':
      return z.array(z.string().trim().min(1).max(300)).max(50);
    default:
      return z.string().trim().max(TEXT_MAX);
  }
}

const SCHEMAS = Object.fromEntries(
  Object.entries(KIND_FIELDS).map(([kind, fields]) => [
    kind,
    // Known fields are validated; other keys (e.g. written by tools) are kept as they are.
    z.looseObject(Object.fromEntries(fields.map((f) => [f.key, fieldSchema(f).optional()]))),
  ]),
) as unknown as Record<EntityKind, z.ZodType<Record<string, unknown>>>;

/** Validates and normalises kind-specific fields. Empty strings remove a field. */
export function validateMeta(kind: EntityKind, meta: Record<string, unknown>): Record<string, unknown> {
  const cleaned = Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== '' && v !== null && v !== undefined));
  const fields = KIND_FIELDS[kind];
  // dayOfWeek arrives from selects as a string; numbers are accepted too.
  for (const f of fields) if (f.type === 'select' && typeof cleaned[f.key] === 'number') cleaned[f.key] = String(cleaned[f.key]);
  return SCHEMAS[kind].parse(cleaned);
}
