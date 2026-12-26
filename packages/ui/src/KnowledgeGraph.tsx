import { useId, useMemo } from 'react';
import type { EntityKind } from '@sbos/types';

export interface GraphNode {
  id: string;
  label: string;
  kind: EntityKind;
  origin: string;
  /** Number of identical records merged into this node. */
  count?: number;
}
export interface GraphEdge {
  from: string;
  to: string;
  type: string;
}

/** Ring per kind: goals in the centre, loose thoughts on the outside. */
const RING: Record<EntityKind, number> = {
  goal: 0,
  project: 1,
  decision: 1,
  task: 2,
  idea: 2,
  content_concept: 2,
  note: 3,
  source: 3,
  contact: 3,
  routine: 3,
  preference: 3,
  inbox: 3,
};
const COLOR: Record<EntityKind, string> = {
  goal: '#ffffff',
  project: '#70e2ff',
  decision: '#ffb454',
  task: '#4ccff0',
  idea: '#6be1ff',
  content_concept: '#bcd2de',
  note: '#7891ad',
  source: '#7891ad',
  contact: '#5cf2b4',
  routine: '#5cf2b4',
  preference: '#7891ad',
  inbox: '#4a6079',
};

const SIZE = 600;
const C = SIZE / 2;
const RADII = [80, 150, 215, 272];

const LABEL_GAP = 19;
const MAX_LABEL = 22;

export interface LabelPlacement {
  x: number;
  y: number;
  anchor: 'start' | 'end';
  /** True when the label was moved away from its node to avoid an overlap. */
  moved: boolean;
}

/**
 * Places labels left or right of their node and pushes overlapping labels
 * apart vertically, so no two labels are drawn on top of each other.
 */
export function placeLabels(pos: Map<string, { x: number; y: number }>): Map<string, LabelPlacement> {
  const out = new Map<string, LabelPlacement>();
  for (const right of [true, false]) {
    const side = [...pos].filter(([, p]) => (p.x >= C) === right).sort((a, b) => a[1].y - b[1].y);
    let lastY = -Infinity;
    for (const [id, p] of side) {
      const y = Math.max(p.y + 5, lastY + LABEL_GAP);
      lastY = y;
      out.set(id, { x: p.x + (right ? 13 : -13), y, anchor: right ? 'start' : 'end', moved: y - (p.y + 5) > 2 });
    }
  }
  return out;
}

export function layoutGraph(nodes: GraphNode[]) {
  const byRing = new Map<number, GraphNode[]>();
  for (const n of nodes) byRing.set(RING[n.kind], [...(byRing.get(RING[n.kind]) ?? []), n]);
  const pos = new Map<string, { x: number; y: number }>();
  for (const [ring, list] of byRing) {
    const offset = -Math.PI / 2 + ring * 0.7;
    list.forEach((n, i) => {
      const angle = offset + (i / list.length) * Math.PI * 2;
      pos.set(n.id, { x: C + Math.cos(angle) * RADII[ring], y: C + Math.sin(angle) * RADII[ring] });
    });
  }
  return pos;
}

export function KnowledgeGraph({
  nodes,
  edges,
  onSelect,
  centerLabel = 'SECOND BRAIN',
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onSelect?: (id: string) => void;
  centerLabel?: string;
}) {
  const pos = useMemo(() => layoutGraph(nodes), [nodes]);
  const labels = useMemo(() => placeLabels(pos), [pos]);
  const titleId = useId();
  const bottom = Math.max(SIZE, ...[...labels.values()].map((l) => l.y + 12));
  // role="group" (not "img"): an img hides its children, which would make the node buttons unreachable for screen readers.
  return (
    <svg className="ui-graph ui-graph--enter" viewBox={`-170 0 ${SIZE + 340} ${bottom}`} role="group" aria-labelledby={titleId}>
      <title id={titleId}>{`Kennisgraaf met ${nodes.length} items en ${edges.length} relaties`}</title>
      <defs>
        <radialGradient id="kg-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#70e2ff" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#4ccff0" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#6be1ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="kg-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#4ccff0" stopOpacity="0.14" />
          <stop offset="70%" stopColor="#6be1ff" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#6be1ff" stopOpacity="0" />
        </radialGradient>
        <filter id="kg-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx={C} cy={C} r={290} fill="url(#kg-halo)" />
      {RADII.map((r) => (
        <circle key={r} className="ui-graph__ring" cx={C} cy={C} r={r} />
      ))}
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const r1 = RADII[3] + 8;
        const r2 = RADII[3] + (i % 6 === 0 ? 20 : 13);
        return <line key={i} className="ui-graph__tick" x1={C + Math.cos(a) * r1} y1={C + Math.sin(a) * r1} x2={C + Math.cos(a) * r2} y2={C + Math.sin(a) * r2} />;
      })}
      <circle className="ui-graph__core" cx={C} cy={C} r={58} fill="url(#kg-core)" />
      <text className="ui-graph__core-label" x={C} y={C + 4} textAnchor="middle">
        {centerLabel}
      </text>
      {edges.map((e, i) => {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b) return null;
        return <line key={`${e.from}-${e.to}-${i}`} className="ui-graph__edge" style={{ ['--i' as string]: i }} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
      })}
      {nodes.map((n, i) => {
        const p = pos.get(n.id)!;
        const l = labels.get(n.id)!;
        const count = n.count ?? 1;
        const short = n.label.length > MAX_LABEL ? `${n.label.slice(0, MAX_LABEL - 1)}…` : n.label;
        return (
          <g
            key={n.id}
            className="ui-graph__node"
            style={{ ['--i' as string]: i }}
            tabIndex={onSelect ? 0 : -1}
            role={onSelect ? 'button' : undefined}
            aria-label={`${n.label} (${n.kind})${count > 1 ? `, ${count} gelijke items` : ''}${n.origin === 'demo' ? ', demodata' : ''}`}
            onClick={() => onSelect?.(n.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect?.(n.id);
              }
            }}
          >
            <title>{count > 1 ? `${n.label} (${count}×)` : n.label}</title>
            {l.moved && <line className="ui-graph__leader" x1={p.x} y1={p.y} x2={l.x - (l.anchor === 'start' ? 4 : -4)} y2={l.y - 5} />}
            <circle cx={p.x} cy={p.y} r={n.kind === 'goal' ? 9 : 6.5} fill={COLOR[n.kind]} filter="url(#kg-glow)" />
            <text className="ui-graph__label" x={l.x} y={l.y} textAnchor={l.anchor}>
              {short}
              {count > 1 && <tspan className="ui-graph__count">{` ×${count}`}</tspan>}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
