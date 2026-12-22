import { PRODUCTION_MODES, PRODUCTION_MODE_LABELS, type ProductionMode } from '@sbos/types';

/** The three ways to spend money, with what each means. */
export function ModePicker({ value, onChange, disabled, legend = 'Kostenmodus' }: { value: ProductionMode; onChange: (m: ProductionMode) => void; disabled?: boolean; legend?: string }) {
  return (
    <fieldset className="cost-modes" disabled={disabled}>
      <legend className="small">{legend}</legend>
      {PRODUCTION_MODES.map((m) => (
        <label key={m}>
          <input type="radio" name={legend} value={m} checked={value === m} onChange={() => onChange(m)} />
          <strong>{PRODUCTION_MODE_LABELS[m].name}</strong>
          <span className="small muted">{PRODUCTION_MODE_LABELS[m].detail}</span>
        </label>
      ))}
    </fieldset>
  );
}
