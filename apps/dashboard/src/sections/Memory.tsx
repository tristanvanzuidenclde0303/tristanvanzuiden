import { hashParts } from '../hashItem';
import { useEffect, useState } from 'react';
import type { DataOrigin } from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, LoadingState, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { EntityRow, SectionHeader, formatDate } from '../components/common';
import { Tabs } from '../components/Tabs';
import { FilesView } from '../library/Files';
import { AskView } from '../library/Ask';
import { MemoriesView } from '../library/Memories';
import '../library/library.css';

const TABS = [
  { id: 'files', label: 'Bestanden' },
  { id: 'ask', label: 'Vragen' },
  { id: 'memories', label: 'Geheugen' },
  { id: 'manage', label: 'Beheer' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const ORIGINS: DataOrigin[] = ['user', 'memory', 'model', 'graphify', 'github', 'external', 'automation', 'demo'];

/** Memory and files: your files in categories, questions answered from them with sources, saved memories, and data management. */
const tabFromHash = (): TabId => {
  const t = hashParts().path[1];
  return TABS.some((x) => x.id === t) ? (t as TabId) : 'files';
};

export function Memory() {
  const [tab, setTab] = useState<TabId>(tabFromHash);
  // The sidebar's "Memory" and "Files" open different tabs of this page.
  useEffect(() => {
    const on = () => setTab(tabFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return (
    <div className="stack">
      <SectionHeader
        title="Geheugen & bestanden"
        intro="Je bestanden per categorie, vragen die alleen uit je eigen bestanden beantwoord worden, wat je hebt onthouden, en het beheer van al je data. Alles blijft op deze computer tot je zelf iets naar het taalmodel stuurt."
        actions={
          <a className="ui-btn" href={api.exportUrl} download="second-brain-export.json">
            Alles exporteren (JSON)
          </a>
        }
      />
      <Tabs id="memory" label="Onderdelen" tabs={TABS} value={tab} onChange={setTab} />
      <div id="memory-panel" role="tabpanel" aria-labelledby={`memory-tab-${tab}`}>
        {tab === 'files' && <FilesView />}
        {tab === 'ask' && <AskView />}
        {tab === 'memories' && <MemoriesView />}
        {tab === 'manage' && <Manage />}
      </div>
    </div>
  );
}

function Manage() {
  const all = useApi(() => api.entities({ limit: 1000 }), []);
  const logs = useApi(() => api.logs(100), []);
  const [origin, setOrigin] = useState<DataOrigin | ''>('');
  const remove = useAction(api.deleteEntity);
  const wipe = useAction(api.wipeAll);
  const [confirmText, setConfirmText] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const filtered = all.data?.filter((e) => !origin || e.source.origin === origin) ?? [];
  const counts = ORIGINS.map((o) => [o, all.data?.filter((e) => e.source.origin === o).length ?? 0] as const);

  return (
    <div className="stack">
      <p className="muted">Alles wat je Second Brain bewaart, met de herkomst erbij. Verwijder losse items, of wis alles.</p>
      <Panel title="Herkomst">
        <div className="chips" role="group" aria-label="Filter op herkomst">
          <button type="button" className="tab" aria-pressed={origin === ''} onClick={() => setOrigin('')}>
            alles ({all.data?.length ?? 0})
          </button>
          {counts.map(([o, n]) => (
            <button key={o} type="button" className="tab" aria-pressed={origin === o} onClick={() => setOrigin(o)}>
              {o} ({n})
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Opgeslagen items">
        {all.loading && <LoadingState />}
        {all.error && <ErrorState error={all.error} onRetry={all.reload} />}
        {all.data && filtered.length === 0 && <EmptyState title="Niets opgeslagen met deze herkomst" />}
        {remove.error && <ErrorState error={remove.error} />}
        <ul className="entity-list">
          {filtered.map((e) => (
            <EntityRow
              key={e.id}
              entity={e}
              extra={
                <Button
                  small
                  variant="danger"
                  aria-label={`Verwijder ${e.title}`}
                  onClick={async () => {
                    if (!window.confirm(`"${e.title}" definitief verwijderen?`)) return;
                    await remove.run(e.id);
                    all.reload();
                  }}
                >
                  Verwijderen
                </Button>
              }
            />
          ))}
        </ul>
      </Panel>
      <Panel title="Tool-log" actions={<Chip>geheimen worden geredigeerd</Chip>}>
        {logs.data?.length === 0 && <p className="muted">Nog geen acties gelogd.</p>}
        <ul className="mini-list">
          {logs.data?.map((l) => (
            <li key={l.id}>
              <span>
                <span className="mono">{l.tool}</span> <Chip tone={l.status === 'ok' ? 'mint' : l.status === 'error' || l.status === 'blocked' ? 'rose' : 'amber'}>{l.status}</Chip>
                {l.error && <span className="muted"> {l.error}</span>}
              </span>
              <span className="mono muted">
                {l.origin} · {l.durationMs} ms · {formatDate(l.at)}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel label="gevarenzone" title="Alles wissen">
        <div className="stack-s">
          <p>Verwijdert alle items, concepten, transcripties, goedkeuringen, logs en bestanden van deze computer, en koppelt Graphify en YouTube los. Dit kan niet ongedaan worden gemaakt. Exporteer eerst als je een kopie wilt.</p>
          <label className="ui-field">
            <span className="ui-field__label">Typ WISSEN om te bevestigen</span>
            <input className="ui-input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
          </label>
          {wipe.error && <ErrorState error={wipe.error} />}
          {notes.map((n) => (
            <p key={n} role="status">
              {n}
            </p>
          ))}
          <Button
            variant="danger"
            disabled={confirmText !== 'WISSEN' || wipe.busy}
            onClick={async () => {
              const res = await wipe.run();
              if (res) {
                setNotes(res.notes ?? []);
                setConfirmText('');
                all.reload();
                logs.reload();
              }
            }}
          >
            Alles definitief wissen
          </Button>
        </div>
      </Panel>
    </div>
  );
}
