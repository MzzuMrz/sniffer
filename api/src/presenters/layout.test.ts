import { describe, expect, it } from "vitest";
import { CANVAS, layoutNodes, radiusOf, type LayoutNode } from "./layout.js";

/* Story 7-05: the same graph gives the same x/y; no node leaves the canvas or overlaps another. */

const sample = (count: number): LayoutNode[] =>
  Array.from({ length: count }, (_, i) => ({
    key: `n${i}`,
    pct: i === 0 ? 72 : i === 1 ? 9.5 : Math.max(0, 6 - i * 0.3),
    role: i === 0 ? "known" : i < 5 ? "member" : i === 5 ? "hub" : "other",
  }));

describe("holder map layout", () => {
  it.each([3, 12, 24])("%i nodes: deterministic, inside the canvas, without overlaps", count => {
    const nodes = sample(count);
    const first = layoutNodes(nodes);
    expect([...layoutNodes([...nodes].reverse()).entries()].sort()).toEqual([...first.entries()].sort());
    for (const node of nodes) {
      const p = first.get(node.key);
      const r = radiusOf(node.pct);
      expect(p, node.key).toBeDefined();
      if (p === undefined) continue;
      expect(p.x - r).toBeGreaterThanOrEqual(-1);
      expect(p.x + r).toBeLessThanOrEqual(CANVAS.width + 1);
      expect(p.y - r).toBeGreaterThanOrEqual(-1);
      expect(p.y + r).toBeLessThanOrEqual(CANVAS.height + 1);
    }
    for (const a of nodes) {
      for (const b of nodes) {
        if (a.key >= b.key) continue;
        const pa = first.get(a.key);
        const pb = first.get(b.key);
        if (pa === undefined || pb === undefined) continue;
        expect(Math.hypot(pa.x - pb.x, pa.y - pb.y), `${a.key}-${b.key}`).toBeGreaterThanOrEqual(radiusOf(a.pct) + radiusOf(b.pct) - 1);
      }
    }
  });
});
