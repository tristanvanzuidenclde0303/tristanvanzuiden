import { KIND_FIELDS, type EntityKind, type FieldSpec } from '@sbos/types';
import { Field } from '@sbos/ui';

type Meta = Record<string, unknown>;

/** Inputs for the fields that belong to one record type (stored in meta, validated by the API). */
export function KindFields({ kind, value, onChange }: { kind: EntityKind; value: Meta; onChange: (next: Meta) => void }) {
  const fields = KIND_FIELDS[kind];
  if (fields.length === 0) return null;
  const set = (key: string, v: unknown) => onChange({ ...value, [key]: v });
  return (
    <fieldset className="kind-fields">
      <legend>Gegevens</legend>
      {fields.map((f) => (
        <Field key={f.key} label={f.label} hint={f.hint}>
          {(id) => <FieldInput id={id} spec={f} value={value[f.key]} onChange={(v) => set(f.key, v)} />}
        </Field>
      ))}
    </fieldset>
  );
}

function FieldInput({ id, spec, value, onChange }: { id: string; spec: FieldSpec; value: unknown; onChange: (v: unknown) => void }) {
  if (spec.type === 'select') {
    return (
      <select id={id} className="ui-select" value={value === undefined ? '' : String(value)} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {spec.options!.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  if (spec.type === 'list') {
    return (
      <input
        id={id}
        className="ui-input"
        value={Array.isArray(value) ? value.join(', ') : ''}
        onChange={(e) => onChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
      />
    );
  }
  return (
    <input
      id={id}
      className="ui-input"
      type={spec.type}
      min={spec.min}
      max={spec.max}
      inputMode={spec.type === 'number' ? 'numeric' : undefined}
      value={value === undefined ? '' : String(value)}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** Read-only view of a record's fields: known ones with their label, anything else as stored. */
export function FieldList({ kind, meta }: { kind: EntityKind; meta: Meta }) {
  const known = KIND_FIELDS[kind];
  const knownKeys = new Set(known.map((f) => f.key));
  const rows = [
    ...known.filter((f) => meta[f.key] !== undefined && meta[f.key] !== '').map((f) => ({ key: f.key, label: f.label, node: formatValue(f, meta[f.key]) })),
    ...Object.entries(meta)
      .filter(([k]) => !knownKeys.has(k))
      .map(([k, v]) => ({ key: k, label: k, node: <>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</> })),
  ];
  return (
    <>
      {rows.map((r) => (
        <div key={r.key} style={{ display: 'contents' }}>
          <dt>{r.label}</dt>
          <dd>{r.node}</dd>
        </div>
      ))}
    </>
  );
}

function formatValue(f: FieldSpec, v: unknown) {
  if (f.type === 'email') return <a className="ui-link" href={`mailto:${String(v)}`}>{String(v)}</a>;
  if (f.type === 'url' && /^https?:\/\//.test(String(v))) {
    return (
      <a className="ui-link" href={String(v)} target="_blank" rel="noopener noreferrer">
        {String(v)}
      </a>
    );
  }
  if (f.type === 'select') return <>{f.options!.find((o) => o.value === String(v))?.label ?? String(v)}</>;
  if (f.type === 'list' && Array.isArray(v)) return <>{v.join(', ')}</>;
  if (f.type === 'date') return <>{new Date(`${String(v)}T00:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}</>;
  return <>{String(v)}</>;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} kB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
