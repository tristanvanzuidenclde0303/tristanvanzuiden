import { useEffect, useState } from 'react';
import type { StyleBible } from '@sbos/types';
import { Button, ErrorState, Field, LoadingState } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';

const COLOURS: { key: keyof StyleBible['palette']; label: string }[] = [
  { key: 'main', label: 'Hoofdkleur' },
  { key: 'dark', label: 'Donker' },
  { key: 'accent', label: 'Accent' },
  { key: 'white', label: 'Ondertitels' },
];
const WORDS: { key: 'characters' | 'expressions' | 'animations' | 'font' | 'captions' | 'camera' | 'intro' | 'outro'; label: string }[] = [
  { key: 'characters', label: 'Personages' },
  { key: 'expressions', label: 'Gezichten' },
  { key: 'animations', label: 'Animaties' },
  { key: 'font', label: 'Lettertype' },
  { key: 'captions', label: 'Ondertitelstijl' },
  { key: 'camera', label: 'Camera' },
  { key: 'intro', label: 'Begin' },
  { key: 'outro', label: 'Einde' },
];

/** The fixed look of the channel. Every new order keeps a copy, so finished Shorts never change. */
export function StyleBibleEditor() {
  const saved = useApi(() => api.sfStyle(), []);
  const [draft, setDraft] = useState<StyleBible>();
  const save = useAction(api.sfSaveStyle);
  const reset = useAction(api.sfResetStyle);
  const [done, setDone] = useState('');
  useEffect(() => setDraft(saved.data), [saved.data]);
  if (!draft) return saved.error ? <ErrorState error={saved.error} onRetry={saved.reload} /> : <LoadingState />;
  const change = (patch: Partial<StyleBible>) => (setDone(''), setDraft({ ...draft, ...patch }));
  return (
    <form
      className="sf-style"
      onSubmit={(e) => {
        e.preventDefault();
        void save.run(draft).then((r) => r && (setDraft(r), setDone('Opgeslagen. Dit geldt voor nieuwe opdrachten.')));
      }}
    >
      <div className="sf-style__look">
        {COLOURS.map(({ key, label }) => (
          <label key={key} className="sf-style__colour">
            <input type="color" value={draft.palette[key]} onChange={(e) => change({ palette: { ...draft.palette, [key]: e.target.value } })} />
            <span className="small">{label}</span>
          </label>
        ))}
        <label className="sf-style__line">
          <span className="small">Lijndikte: {draft.lineWidth}</span>
          <input type="range" min={4} max={16} value={draft.lineWidth} onChange={(e) => change({ lineWidth: Number(e.target.value) })} />
        </label>
      </div>
      <p className="small muted">De kleuren en lijndikte worden zo getekend. De beschrijvingen (Engels) sturen de scripts en AI-achtergronden.</p>
      <div className="sf-style__words">
        {WORDS.map(({ key, label }) => (
          <Field key={key} label={label}>
            {(id) => <textarea id={id} className="ui-textarea" rows={2} maxLength={300} value={draft[key]} onChange={(e) => change({ [key]: e.target.value })} />}
          </Field>
        ))}
      </div>
      <div className="inline-actions">
        <Button type="submit" variant="primary" disabled={save.busy}>
          Stijl opslaan
        </Button>
        <Button disabled={reset.busy} onClick={() => void reset.run().then((r) => r && (setDraft(r), setDone('De standaardstijl is terug.')))}>
          Standaardstijl terugzetten
        </Button>
        {done && <span className="small" role="status">{done}</span>}
      </div>
      {(save.error ?? reset.error) && <ErrorState error={(save.error ?? reset.error)!} />}
    </form>
  );
}
