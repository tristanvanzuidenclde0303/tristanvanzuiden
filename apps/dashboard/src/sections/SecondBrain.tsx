import { useEffect, useState, type FormEvent } from 'react';
import { useHashItem, useHashQuery } from '../hashItem';
import {
  ENTITY_KINDS,
  ENTITY_LABELS,
  ENTITY_STATUSES,
  PRIORITIES,
  type Priority,
  RELATION_LABELS,
  RELATION_TYPES,
  type BrainEntity,
  type EntityKind,
  type EntityStatus,
  type RelationType,
} from '@sbos/types';
import { Button, Chip, EmptyState, ErrorState, Field, KnowledgeGraph, LoadingState, OriginBadge, Panel, StaleNotice } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { EntityRow, SectionHeader, STATUS_LABELS, formatDate } from '../components/common';
import { FieldList, KindFields } from '../components/RecordFields';
import { Files } from '../components/Files';

type InsightTab = 'briefing' | 'next' | 'stale' | 'clusters' | 'decisions';

const INSIGHT_TABS = ['briefing', 'next', 'stale', 'clusters', 'decisions'] as const;

/** Filters from a link such as #/brain?kind=inbox or #/brain?tag=youtube (from the home page). */
function linkFilters(query: string) {
  const p = new URLSearchParams(query);
  const kind = p.get('kind');
  const status = p.get('status');
  const insight = p.get('insight');
  return {
    kind: (ENTITY_KINDS as readonly string[]).includes(kind ?? '') ? (kind as EntityKind) : ('' as const),
    status: (ENTITY_STATUSES as readonly string[]).includes(status ?? '') ? (status as EntityStatus) : ('' as const),
    tag: (p.get('tag') ?? '').trim().toLowerCase(),
    insight: (INSIGHT_TABS as readonly string[]).includes(insight ?? '') ? (insight as InsightTab) : undefined,
  };
}

export function SecondBrain() {
  const query = useHashQuery();
  const fromLink = linkFilters(query);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<EntityKind | ''>(fromLink.kind);
  const [status, setStatus] = useState<EntityStatus | ''>(fromLink.status);
  const [tag, setTag] = useState(fromLink.tag);
  useEffect(() => {
    const f = linkFilters(query);
    setKind(f.kind);
    setStatus(f.status);
    setTag(f.tag);
  }, [query]);
  const linked = useHashItem();
  const [selected, setSelected] = useState<string | undefined>(linked);
  useEffect(() => {
    if (linked) setSelected(linked);
  }, [linked]);
  const list = useApi(() => api.entities({ q, kind: kind || undefined, status: status || undefined, tag: tag || undefined }), [q, kind, status, tag]);

  return (
    <div className="stack">
      <SectionHeader title="Second Brain" intro="Al je gedachten, ideeën, projecten, beslissingen en bronnen. Lokaal opgeslagen, nooit in Graphify." />
      <div className="two-col">
        <div className="stack">
          <Panel title="Zoeken en filteren">
            <div className="filters" role="search">
              <Field label="Zoeken">{(id) => <input id={id} className="ui-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek in titels, tekst en tags" />}</Field>
              <Field label="Type">
                {(id) => (
                  <select id={id} className="ui-select" value={kind} onChange={(e) => setKind(e.target.value as EntityKind | '')}>
                    <option value="">Alle typen</option>
                    {ENTITY_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {ENTITY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Status">
                {(id) => (
                  <select id={id} className="ui-select" value={status} onChange={(e) => setStatus(e.target.value as EntityStatus | '')}>
                    <option value="">Alle statussen</option>
                    {ENTITY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Tag">{(id) => <input id={id} className="ui-input" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="bv. content" />}</Field>
            </div>
          </Panel>
          <Panel title={`Items${list.data ? ` (${list.data.length})` : ''}`}>
            {list.loading && <LoadingState />}
            {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
            {list.data?.length === 0 && <EmptyState title="Geen items gevonden">Pas je filters aan of voeg rechts een nieuw item toe.</EmptyState>}
            <ul className="entity-list">
              {list.data?.map((e) => (
                <EntityRow key={e.id} entity={e} onOpen={setSelected} />
              ))}
            </ul>
          </Panel>
        </div>
        <div className="stack">
          {selected ? (
            <EntityDetail key={selected} id={selected} onOpen={setSelected} onClose={() => setSelected(undefined)} onChange={list.reload} />
          ) : (
            <NewEntity onCreated={list.reload} />
          )}
          <Insights key={fromLink.insight ?? 'briefing'} initial={fromLink.insight} onOpen={setSelected} />
        </div>
      </div>
      <GraphPanel onOpen={setSelected} />
    </div>
  );
}

/** The knowledge graph of your own records (moved here from the home page). */
function GraphPanel({ onOpen }: { onOpen: (id: string) => void }) {
  const graph = useApi(() => api.graph(), [], 30_000);
  return (
    <Panel label="kennisgraaf" title="Hoe je items samenhangen">
      {graph.loading && <LoadingState label="Graaf laden" />}
      {graph.error && !graph.data && <ErrorState error={graph.error} onRetry={graph.reload} />}
      {graph.stale && <StaleNotice updatedAt={graph.updatedAt} onRetry={graph.reload} />}
      {graph.data && graph.data.nodes.length === 0 && <EmptyState title="Je graaf is nog leeg">Zodra je items aan elkaar koppelt, zie je hier hoe ze samenhangen.</EmptyState>}
      {graph.data && graph.data.nodes.length > 0 && <KnowledgeGraph nodes={graph.data.nodes} edges={graph.data.edges} onSelect={onOpen} />}
    </Panel>
  );
}

function NewEntity({ onCreated }: { onCreated: () => void }) {
  const [kind, setKind] = useState<EntityKind>('inbox');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [priority, setPriority] = useState<Priority>('none');
  const [meta, setMeta] = useState<Record<string, unknown>>({});
  const create = useAction(api.createEntity);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await create.run({ kind, title, content, priority, meta: clean(meta), tags: splitTags(tags) });
    if (res) {
      setTitle('');
      setContent('');
      setTags('');
      setMeta({});
      setPriority('none');
      onCreated();
    }
  };
  return (
    <Panel label="nieuw" title="Vastleggen">
      <form className="form" onSubmit={submit}>
        <Field label="Type">
          {(id) => (
            <select
              id={id}
              className="ui-select"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as EntityKind);
                setMeta({});
              }}
            >
              {ENTITY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ENTITY_LABELS[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Titel">{(id) => <input id={id} className="ui-input" required maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Notitie">{(id) => <textarea id={id} className="ui-textarea" value={content} onChange={(e) => setContent(e.target.value)} />}</Field>
        <Field label="Prioriteit">
          {(id) => (
            <select id={id} className="ui-select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Tags" hint="Komma-gescheiden">{(id) => <input id={id} className="ui-input" value={tags} onChange={(e) => setTags(e.target.value)} />}</Field>
        <KindFields kind={kind} value={meta} onChange={setMeta} />
        {create.error && <ErrorState error={create.error} />}
        <Button type="submit" variant="primary" disabled={create.busy || !title.trim()}>
          Opslaan
        </Button>
      </form>
    </Panel>
  );
}

function EntityDetail({ id, onOpen, onClose, onChange }: { id: string; onOpen: (id: string) => void; onClose: () => void; onChange: () => void }) {
  const detail = useApi(() => api.entity(id), [id]);
  const history = useApi(() => api.entityHistory(id), [id]);
  const all = useApi(() => api.entities({ limit: 300 }), []);
  const [relTarget, setRelTarget] = useState('');
  const [relType, setRelType] = useState<RelationType>('relates_to');
  const update = useAction(api.updateEntity);
  const remove = useAction(api.deleteEntity);
  const [editing, setEditing] = useState(false);

  if (detail.loading) return <Panel title="Item"><LoadingState /></Panel>;
  if (detail.error || !detail.data) return <Panel title="Item"><ErrorState error={detail.error ?? 'Niet gevonden'} onRetry={detail.reload} /></Panel>;
  const { entity, related, incoming } = detail.data;
  const byId = new Map(related.map((r) => [r.id, r]));

  const refresh = () => {
    detail.reload();
    history.reload();
    onChange();
  };
  const patch = async (p: Partial<BrainEntity>, target = entity.id) => {
    const ok = await update.run(target, p);
    if (ok) refresh();
    return !!ok;
  };

  return (
    <Panel
      label={ENTITY_LABELS[entity.kind]}
      title={entity.title}
      actions={
        <span className="inline-actions">
          <Button small onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
            {editing ? 'Annuleren' : 'Bewerken'}
          </Button>
          <Button small onClick={onClose}>
            Sluiten
          </Button>
        </span>
      }
    >
      <div className="stack-s">
        {editing && (
          <EditEntity
            entity={entity}
            busy={update.busy}
            onSave={async (p) => {
              if (await patch(p)) setEditing(false);
            }}
          />
        )}
        <div className="chips">
          <OriginBadge origin={entity.source.origin} detail={entity.source.detail} />
          {entity.tags.map((t) => (
            <Chip key={t}>#{t}</Chip>
          ))}
        </div>
        {entity.content && <p className="prose">{entity.content}</p>}
        <dl className="meta-grid">
          <dt>Aangemaakt</dt>
          <dd>{formatDate(entity.createdAt)}</dd>
          <dt>Gewijzigd</dt>
          <dd>{formatDate(entity.updatedAt)}</dd>
          <dt>Bron</dt>
          <dd>
            {entity.source.origin}
            {entity.source.detail ? ` · ${entity.source.detail}` : ''}
          </dd>
          <FieldList kind={entity.kind} meta={entity.meta} />
        </dl>
        <Field label="Status">
          {(fid) => (
            <select id={fid} className="ui-select" value={entity.status} onChange={(e) => void patch({ status: e.target.value as EntityStatus })}>
              {ENTITY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Prioriteit">
          {(fid) => (
            <select id={fid} className="ui-select" value={entity.priority} onChange={(e) => void patch({ priority: e.target.value as Priority })}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <details className="history">
          <summary>Geschiedenis ({history.data?.length ?? '…'})</summary>
          {history.error && <ErrorState error={history.error} onRetry={history.reload} />}
          <ol className="history__list">
            {history.data?.map((h) => (
              <li key={h.id}>
                <span className="mono muted">{formatDate(h.at)}</span> <b>{ACTION_LABELS[h.action]}</b> <OriginBadge origin={h.actor} />
                {h.action === 'updated' && (
                  <span className="muted small">
                    {' '}
                    {Object.entries(h.changes)
                      .map(([k, c]) => `${k}: ${short(c.from)} → ${short(c.to)}`)
                      .join(' · ')}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </details>
        <h3>Relaties</h3>
        {entity.relations.length + incoming.length === 0 && <p className="muted">Nog geen relaties.</p>}
        <ul className="mini-list">
          {entity.relations.map((rel) => (
            <RelationRow
              key={`out-${rel.targetId}-${rel.type}`}
              verb={RELATION_LABELS[rel.type].out}
              other={byId.get(rel.targetId)}
              onOpen={onOpen}
              onUnlink={() => void patch({ relations: entity.relations.filter((r) => !(r.targetId === rel.targetId && r.type === rel.type)) })}
            />
          ))}
          {incoming.map((rel) => {
            const source = byId.get(rel.sourceId);
            return (
              <RelationRow
                key={`in-${rel.sourceId}-${rel.type}`}
                verb={RELATION_LABELS[rel.type].in}
                other={source}
                onOpen={onOpen}
                onUnlink={
                  source && (() => void patch({ relations: source.relations.filter((r) => !(r.targetId === entity.id && r.type === rel.type)) }, source.id))
                }
              />
            );
          })}
        </ul>
        <div className="inline-form">
          <select aria-label="Relatietype" className="ui-select" value={relType} onChange={(e) => setRelType(e.target.value as RelationType)}>
            {RELATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {RELATION_LABELS[t].out}
              </option>
            ))}
          </select>
          <select aria-label="Koppel aan" className="ui-select" value={relTarget} onChange={(e) => setRelTarget(e.target.value)}>
            <option value="">Kies een item…</option>
            {all.data
              ?.filter((e) => e.id !== entity.id && !entity.relations.some((r) => r.targetId === e.id && r.type === relType))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {ENTITY_LABELS[e.kind]}: {e.title}
                </option>
              ))}
          </select>
          <Button
            small
            disabled={!relTarget}
            onClick={() => {
              void patch({ relations: [...entity.relations, { targetId: relTarget, type: relType }] });
              setRelTarget('');
            }}
          >
            Koppelen
          </Button>
        </div>
        <Files entityId={entity.id} onChange={refresh} />
        {(update.error || remove.error) && <ErrorState error={(update.error ?? remove.error)!} />}
        <Button
          variant="danger"
          small
          onClick={async () => {
            if (!window.confirm(`"${entity.title}" definitief verwijderen? Relaties en bijgevoegde bestanden worden ook verwijderd.`)) return;
            await remove.run(entity.id);
            onChange();
            onClose();
          }}
        >
          Verwijderen
        </Button>
      </div>
    </Panel>
  );
}

function RelationRow({ verb, other, onOpen, onUnlink }: { verb: string; other?: BrainEntity; onOpen: (id: string) => void; onUnlink?: () => void }) {
  return (
    <li>
      <span>
        <span className="muted">{verb}</span>{' '}
        {other ? (
          <button type="button" className="link-button" onClick={() => onOpen(other.id)}>
            {ENTITY_LABELS[other.kind]}: {other.title}
          </button>
        ) : (
          <span className="muted">onbekend item</span>
        )}
      </span>
      {onUnlink && (
        <Button small onClick={onUnlink} aria-label={`Ontkoppelen van ${other?.title ?? 'item'}`}>
          Ontkoppelen
        </Button>
      )}
    </li>
  );
}

function EditEntity({ entity, busy, onSave }: { entity: BrainEntity; busy: boolean; onSave: (p: Partial<BrainEntity>) => void }) {
  const [title, setTitle] = useState(entity.title);
  const [content, setContent] = useState(entity.content);
  const [tags, setTags] = useState(entity.tags.join(', '));
  const [meta, setMeta] = useState<Record<string, unknown>>(entity.meta);
  return (
    <form
      className="form edit-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ title, content, tags: splitTags(tags), meta: clean(meta) });
      }}
    >
      <Field label="Titel">{(id) => <input id={id} className="ui-input" required maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <Field label="Notitie">{(id) => <textarea id={id} className="ui-textarea" value={content} onChange={(e) => setContent(e.target.value)} />}</Field>
      <Field label="Tags" hint="Komma-gescheiden">{(id) => <input id={id} className="ui-input" value={tags} onChange={(e) => setTags(e.target.value)} />}</Field>
      <KindFields kind={entity.kind} value={meta} onChange={setMeta} />
      <Button type="submit" variant="primary" disabled={busy || !title.trim()}>
        Wijzigingen opslaan
      </Button>
    </form>
  );
}

function splitTags(tags: string): string[] {
  return tags.split(',').map((t) => t.trim()).filter(Boolean);
}

/** Drops empty values so they are removed rather than stored as "". */
function clean(meta: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== '' && v !== undefined && !(Array.isArray(v) && v.length === 0)));
}

function Insights({ onOpen, initial }: { onOpen: (id: string) => void; initial?: InsightTab }) {
  const [tab, setTab] = useState<InsightTab>(initial ?? 'briefing');
  const [dq, setDq] = useState('');
  const tabs: [InsightTab, string][] = [
    ['briefing', 'Dagelijkse briefing'],
    ['next', 'Volgende beste actie'],
    ['stale', 'Te lang laten liggen'],
    ['clusters', 'Wat hoort bij elkaar'],
    ['decisions', 'Eerdere besluiten'],
  ];
  const briefing = useApi(() => api.briefing(), [tab === 'briefing']);
  const next = useApi(() => api.nextAction(), [tab === 'next']);
  const stale = useApi(() => api.stale(), [tab === 'stale']);
  const clusters = useApi(() => api.clusters(), [tab === 'clusters']);
  const decisions = useApi(() => api.decisions(dq), [dq]);

  return (
    <Panel label="inzichten" title="Vraag je Second Brain">
      <div className="tabs" role="tablist" aria-label="Inzichten">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" type="button" aria-selected={tab === id} className="tab" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="stack-s">
        {tab === 'briefing' && (briefing.data ? <p>{briefing.data.summary}</p> : <LoadingState />)}
        {tab === 'next' &&
          (next.data ? (
            <div>
              <p className="next-action__title">{next.data.entity?.title ?? 'Niets te doen'}</p>
              <p className="muted">Waarom: {next.data.reason}</p>
            </div>
          ) : (
            <LoadingState />
          ))}
        {tab === 'stale' && (
          <ul className="entity-list">
            {stale.data?.length === 0 && <p className="muted">Niets ligt langer dan 14 dagen stil.</p>}
            {stale.data?.map((e) => <EntityRow key={e.id} entity={e} onOpen={onOpen} />)}
          </ul>
        )}
        {tab === 'clusters' && (
          <div className="stack-s">
            {clusters.data?.length === 0 && <p className="muted">Nog geen clusters. Geef ideeën gedeelde tags.</p>}
            {clusters.data?.map((c) => (
              <div key={c.tag}>
                <Chip tone="violet">#{c.tag}</Chip>
                <ul className="entity-list">
                  {c.entities.map((e) => (
                    <EntityRow key={e.id} entity={e} onOpen={onOpen} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {tab === 'decisions' && (
          <div className="stack-s">
            <input className="ui-input" aria-label="Zoek in besluiten" placeholder="Zoek in besluiten" value={dq} onChange={(e) => setDq(e.target.value)} />
            {decisions.data?.length === 0 && <p className="muted">Geen besluiten gevonden.</p>}
            <ul className="entity-list">
              {decisions.data?.map((e) => (
                <EntityRow key={e.id} entity={e} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}

const PRIORITY_LABELS: Record<Priority, string> = { none: 'Geen', low: 'Laag', medium: 'Middel', high: 'Hoog' };
const ACTION_LABELS = { created: 'aangemaakt', updated: 'gewijzigd', deleted: 'verwijderd' } as const;

function short(v: unknown): string {
  const text = Array.isArray(v) ? `${v.length} items` : typeof v === 'object' && v !== null ? '{…}' : String(v ?? '—');
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}
