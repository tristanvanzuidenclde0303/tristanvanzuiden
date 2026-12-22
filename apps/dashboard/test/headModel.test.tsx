import { describe, expect, it } from 'vitest';
import { buildHead } from '../src/intro/headModel';

describe('the head of the start screen', () => {
  const head = buildHead(120);

  it('has as many points as asked, so each can become a point of the brain', () => {
    expect(head.nodes).toHaveLength(120);
    expect(head.edges.flat().every((i) => i >= 0 && i < 120)).toBe(true);
  });

  it('is a closed, even face with the nose in front of the eyes', () => {
    const points = head.strands.flat().filter((p) => !!p);
    expect(points.every(({ p, n }) => [...p, ...n].every(Number.isFinite))).toBe(true);
    const around = head.strands.find((s) => s[0] && s.every((p) => !!p))!;
    expect(around[0]!.p[0]).toBeCloseTo(-around.at(-1)!.p[0]);
    const tip = Math.max(...points.map(({ p }) => p[2]));
    expect(tip).toBeGreaterThan(Math.max(...head.eye.map((p) => p[2])) + 0.2);
  });
});
