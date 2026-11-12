/**
 * Positions of the holder map for a case without a saved view (contract-changes.md C08, ADR 0016):
 * deterministic (same nodes, same positions), inside the 760 × 460 canvas, without overlaps, with
 * the radius the front draws (7 + √pct × 8). Known accounts go to the left, groups around their
 * hub in the middle, other holders to the right. Each node starts at its anchor and moves along a
 * fixed spiral until it fits.
 */

export const CANVAS = { width: 760, height: 460 } as const;
const GAP = 4;

export type LayoutNode = { key: string; pct: number; role: "known" | "member" | "hub" | "other" };
export type Point = { x: number; y: number };

export const radiusOf = (pct: number): number => 7 + Math.sqrt(Math.max(0, Math.min(100, pct))) * 8;

const ANCHORS: Record<LayoutNode["role"], Point> = {
  known: { x: 110, y: 230 },
  hub: { x: 400, y: 300 },
  member: { x: 400, y: 170 },
  other: { x: 620, y: 230 },
};

export function layoutNodes(nodes: readonly LayoutNode[]): Map<string, Point> {
  const placed: { key: string; x: number; y: number; r: number }[] = [];
  const order = [...nodes].sort((a, b) => b.pct - a.pct || a.key.localeCompare(b.key));
  for (const node of order) {
    const r = Math.min(radiusOf(node.pct), CANVAS.height / 2 - 1);
    const anchor = ANCHORS[node.role];
    let spot: Point | undefined;
    for (let step = 0; step < 4000 && spot === undefined; step++) {
      const angle = step * 0.5;
      const distance = 3 * Math.sqrt(step) * 6;
      const x = clamp(anchor.x + Math.cos(angle) * distance, r, CANVAS.width - r);
      const y = clamp(anchor.y + Math.sin(angle) * distance, r, CANVAS.height - r);
      if (placed.every(p => Math.hypot(p.x - x, p.y - y) >= p.r + r + GAP)) spot = { x, y };
    }
    /* A canvas too full for one more node: the last resort keeps it inside, overlapping. */
    const point = spot ?? { x: clamp(anchor.x, r, CANVAS.width - r), y: clamp(anchor.y, r, CANVAS.height - r) };
    placed.push({ key: node.key, x: Math.round(point.x), y: Math.round(point.y), r });
  }
  return new Map(placed.map(p => [p.key, { x: p.x, y: p.y }]));
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
