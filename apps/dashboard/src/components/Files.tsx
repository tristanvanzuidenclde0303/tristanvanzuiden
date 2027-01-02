import { useRef, useState } from 'react';
import type { FileRecord } from '@sbos/types';
import { Button, ErrorState } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { formatDate } from './common';
import { formatBytes } from './RecordFields';

/** Files attached to one record. Contents stay on this computer (data/<mode>-files). */
export function Files({ entityId, onChange }: { entityId: string; onChange: () => void }) {
  const files = useApi(() => api.files(entityId), [entityId]);
  const upload = useAction(api.uploadFile);
  const remove = useAction(api.deleteFile);
  const download = useAction(api.downloadFile);
  const input = useRef<HTMLInputElement>(null);
  const [busyName, setBusyName] = useState<string>();

  const add = async (list: FileList | null) => {
    for (const file of Array.from(list ?? [])) {
      setBusyName(file.name);
      await upload.run(entityId, file);
    }
    setBusyName(undefined);
    if (input.current) input.current.value = '';
    files.reload();
    onChange();
  };

  const del = async (f: FileRecord) => {
    if (!window.confirm(`"${f.name}" definitief verwijderen? De inhoud wordt van deze computer gewist.`)) return;
    await remove.run(f.id);
    files.reload();
    onChange();
  };

  return (
    <section className="stack-s" aria-labelledby={`files-${entityId}`}>
      <h3 id={`files-${entityId}`}>Bestanden</h3>
      {files.error && <ErrorState error={files.error} onRetry={files.reload} />}
      {files.data?.length === 0 && <p className="muted">Nog geen bestanden. Ze blijven op deze computer en gaan nergens heen.</p>}
      <ul className="mini-list">
        {files.data?.map((f) => (
          <li key={f.id}>
            <span>
              {f.name} <span className="muted small">{formatBytes(f.size)} · {formatDate(f.createdAt)}</span>
            </span>
            <span className="inline-actions">
              <Button small onClick={() => void download.run(f)}>
                Downloaden
              </Button>
              <Button small variant="danger" onClick={() => void del(f)}>
                Verwijderen
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <label className="file-drop">
        <input ref={input} type="file" multiple className="visually-hidden" onChange={(e) => void add(e.target.files)} disabled={upload.busy} />
        <span className="ui-btn ui-btn--small">{busyName ? `Bezig met ${busyName}…` : 'Bestand toevoegen'}</span>
      </label>
      {(upload.error || remove.error || download.error) && <ErrorState error={(upload.error ?? remove.error ?? download.error)!} />}
    </section>
  );
}
