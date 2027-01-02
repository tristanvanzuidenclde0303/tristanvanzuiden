import { titleKey, type BrainEntity, type DataOrigin, type EntityKind, type RelationType } from '@sbos/types';

export interface GraphNode {
  id: string;
  label: string;
  kind: EntityKind;
  origin: DataOrigin;
  /** How many records this node stands for (identical type + title are merged). */
  count: number;
  ids: string[];
}

export interface GraphEdge {
  from: string;
  to: string;
  type: RelationType;
}

const MAX_NODES = 150;

/**
 * Knowledge graph from your own records only. Records with the same type and
 * title become one node (with a count), edges are de-duplicated and
 * self-loops dropped, so the graph never shows the same thing twice.
 */
export function buildGraph(entities: BrainEntity[]): { nodes: GraphNode[]; edges: GraphEdge[]; total: number } {
  const open = entities.filter((e) => e.status !== 'archived');
  const groups = new Map<string, GraphNode>();
  const nodeOf = new Map<string, string>();
  for (const e of open) {
    const key = `${e.kind}\u0000${titleKey(e.title)}`;
    let node = groups.get(key);
    if (!node) {
      if (groups.size >= MAX_NODES) continue;
      node = { id: e.id, label: e.title.replace(/\s+/g, ' ').trim(), kind: e.kind, origin: e.source.origin, count: 0, ids: [] };
      groups.set(key, node);
    }
    node.count++;
    node.ids.push(e.id);
    nodeOf.set(e.id, node.id);
  }
  const seen = new Set<string>();
  const edges: GraphEdge[] = [];
  for (const e of open) {
    const from = nodeOf.get(e.id);
    if (!from) continue;
    for (const rel of e.relations) {
      const to = nodeOf.get(rel.targetId);
      if (!to || to === from) continue;
      const key = [from, to].sort().join('|') + rel.type;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ from, to, type: rel.type });
    }
  }
  return { nodes: [...groups.values()], edges, total: open.length };
}
