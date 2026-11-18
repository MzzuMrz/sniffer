/* The holder map's layout: linked wallets as trees from their hub, wires that never cross a window, reasons
   that never cover one, the cluster in one frame, the wallets no link reaches listed apart. */
import { describe, expect, it } from "vitest";
import { api } from "../src/contract.js";
import { heads, layoutHolderMap, SCREEN, splitLabel } from "../src/lib/holder-map.js";

const holders = async () => (await api.getModule(api.DEMO_CASE, "holders")).data;

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const labelBox = (w, m) => {
  const len = Math.max(...w.label.lines.map(l => l.length)) * m.cw;
  return { x: w.label.anchor === "end" ? w.label.x - len : w.label.x, y: w.label.y - m.size * 0.8, w: len, h: (w.label.lines.length - 1) * m.lh + m.size };
};
/* A wire's segment as a thin box: a point of it inside a window means the wire runs through it. */
const segments = w => w.points.slice(1).map(([x2, y2], i) => {
  const [x1, y1] = w.points[i];
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.01, h: Math.abs(y2 - y1) || 0.01, flat: x1 === x2 || y1 === y2 };
});

/** The map's promises, for any payload. */
function expectReadable(map) {
  const m = map.metrics;
  for (const [i, a] of map.boxes.entries()) for (const b of map.boxes.slice(i + 1)) expect(overlap(a, b), `${a.key} / ${b.key}`).toBe(false);
  for (const w of map.wires) {
    for (const s of segments(w)) {
      expect(s.flat, `${w.id} runs square`).toBe(true);
      for (const b of map.boxes) expect(overlap(s, b), `${w.id} through ${b.key}`).toBe(false);
    }
    const l = labelBox(w, m);
    for (const b of map.boxes) expect(overlap(l, b), `${w.id}'s reason over ${b.key}`).toBe(false);
  }
  const labels = map.wires.map(w => [w.id, labelBox(w, m)]);
  for (const [i, [ia, a]] of labels.entries()) for (const [ib, b] of labels.slice(i + 1)) expect(overlap(a, b), `${ia} / ${ib}`).toBe(false);
}

describe("the holder map's layout", () => {
  it("reads the demo case from its hub: the funder first, its wallets next, where the tokens went after", async () => {
    const d = await holders();
    const map = layoutHolderMap(d, SCREEN);
    const at = Object.fromEntries(map.boxes.map(b => [b.key, b]));
    expect(at.funder.x).toBe(Math.min(...map.boxes.map(b => b.x)));
    const col1 = ["w3", "subj", "w2", "dep"].map(k => at[k].x);
    expect(new Set(col1).size).toBe(1);
    expect(at.w4.x).toBeGreaterThan(at.w2.x);
    expect(at.inter.x).toBe(at.w4.x);
    /* The main line runs straight: the funder sits on its first wallet's row, a wallet on its first child's. */
    expect(at.funder.cy).toBe(at.w3.cy);
    expect(at.w2.cy).toBe(at.w4.cy);
    expect(map.wires).toHaveLength(d.links.length);
    expectReadable(map);
  });

  it("frames the cluster with its name and share, and nothing else inside", async () => {
    const map = layoutHolderMap(await holders(), SCREEN);
    expect(map.frame.label).toBe("cluster A (4 wallets) · 18.4%");
    for (const b of map.boxes) {
      const inside = b.x >= map.frame.x && b.x + b.w <= map.frame.x + map.frame.w && b.y >= map.frame.y && b.y + b.h <= map.frame.y + map.frame.h;
      expect(inside, b.key).toBe(b.kind === "clu");
    }
  });

  it("lists the wallets no link reaches under the trees, by share", async () => {
    const map = layoutHolderMap(await holders(), SCREEN);
    const loose = map.boxes.filter(b => ["pool", "d6", "a48", "cex"].includes(b.key));
    expect(loose.map(b => b.key)).toEqual(["pool", "d6", "a48", "cex"]);
    const trees = map.boxes.filter(b => !loose.includes(b));
    expect(Math.min(...loose.map(b => b.y))).toBeGreaterThan(Math.max(...trees.map(b => b.y + b.h)));
    expect(map.looseHead.y).toBeLessThan(Math.min(...loose.map(b => b.y)));
  });

  it("draws arrowheads as the title says the value moved, and splits a label into name and role", async () => {
    const map = layoutHolderMap(await holders(), SCREEN);
    const wire = id => map.wires.find(w => w.id === id);
    expect([wire("f-subj").start, wire("f-subj").end]).toEqual([false, true]);
    expect([wire("dep-f").start, wire("dep-f").end]).toEqual([true, true]);
    expect([wire("b7-c22").start, wire("b7-c22").end]).toEqual([false, false]);
    expect(heads({ title: "a <-> b" })).toBe("both");
    expect(splitLabel("D3a9…7e2c (deployer, 0%)")).toEqual({ name: "D3a9…7e2c", role: "deployer" });
    expect(splitLabel("Hq7m…c2Pv (0%)")).toEqual({ name: "Hq7m…c2Pv", role: "" });
    expect(splitLabel("PumpSwap pool")).toEqual({ name: "PumpSwap pool", role: "" });
  });

  it("is the same map whatever order the payload lists its wallets and links in", async () => {
    const d = await holders();
    const shuffled = { ...d, nodes: Object.fromEntries(Object.entries(d.nodes).reverse()), links: [...d.links].reverse() };
    const key = map => map.boxes.map(b => `${b.key}@${b.x},${b.y}`).sort();
    expect(key(layoutHolderMap(shuffled, SCREEN))).toEqual(key(layoutHolderMap(d, SCREEN)));
  });

  it("keeps a bundle readable: a hub with many wallets, transfers between them, a second funder, loose holders", () => {
    const nodes = { hub: { pct: 0.4, label: "Hub1…aaaa (funder)", kind: "fund" } };
    const links = [];
    for (let i = 0; i < 14; i++) {
      nodes[`w${i}`] = { pct: 1 + (i % 5) * 0.7, label: `W${i}aa…bb${i}`, kind: "clu" };
      links.push({ id: `h-${i}`, from: "hub", to: `w${i}`, level: i % 3 ? "fact" : "indication", type: "Shared funding source", title: `hub -> w${i}` });
    }
    /* transfers between wallets the hub funded: same column, drawn as brackets */
    links.push({ id: "t-1", from: "w1", to: "w2", level: "fact", type: "Token transfer", title: "w1 -> w2" });
    links.push({ id: "t-2", from: "w5", to: "w9", level: "hypothesis", type: "Token transfer", title: "w5 -> w9" });
    /* a chain out of the cluster, and a second funder reaching one of its wallets */
    nodes.x1 = { pct: 0, label: "X1aa…cc01 (0%)", kind: "zero" };
    nodes.x2 = { pct: 0.9, label: "X2aa…cc02" };
    nodes.hub2 = { pct: 0.1, label: "Hub2…dddd (funder)", kind: "fund" };
    links.push({ id: "c-1", from: "w3", to: "x1", level: "fact", type: "Token transfer, now empty", title: "w3 -> x1" });
    links.push({ id: "c-2", from: "x1", to: "x2", level: "weak", type: "Timing only", title: "x1 · x2" });
    links.push({ id: "c-3", from: "hub2", to: "w7", level: "indication", type: "Shared funding source", title: "hub2 -> w7" });
    for (let i = 0; i < 6; i++) nodes[`l${i}`] = { pct: 2 - i * 0.2, label: `L${i}aa…ee0${i}` };
    const d = { nodes, links, supply: [{ cls: "clu", pct: 30.2, label: "cluster A (14 wallets)" }] };
    const map = layoutHolderMap(d, SCREEN);
    expect(map.wires).toHaveLength(links.length);
    expect(map.boxes).toHaveLength(Object.keys(nodes).length);
    for (const w of map.wires.filter(w => !["t-1", "t-2"].includes(w.id))) {
      for (const s of segments(w)) for (const b of map.boxes) expect(overlap(s, b), `${w.id} through ${b.key}`).toBe(false);
    }
    for (const [i, a] of map.boxes.entries()) for (const b of map.boxes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
    /* Linked siblings sit next to each other, so the bracket between them is one row tall. */
    const at = Object.fromEntries(map.boxes.map(b => [b.key, b]));
    expect(Math.abs(at.w1.y - at.w2.y)).toBe(at.w1.h + SCREEN.rowGap);
    /* Three columns, however many wallets the hub funded: the map grows down, not across. */
    expect(new Set(map.boxes.filter(b => !b.key.startsWith("l")).map(b => b.x)).size).toBeLessThanOrEqual(4);
  });

  it("draws nothing it cannot place: no links, no wallets", () => {
    const map = layoutHolderMap({ nodes: {}, links: [] }, SCREEN);
    expect(map.boxes).toEqual([]);
    expect(map.wires).toEqual([]);
    const one = layoutHolderMap({ nodes: { a: { pct: 3, label: "Aaaa…bbbb" } }, links: [{ id: "x", from: "a", to: "gone", level: "fact", type: "t", title: "a -> gone" }] }, SCREEN);
    expect(one.wires).toEqual([]);
    expect(one.boxes.map(b => b.key)).toEqual(["a"]);
  });
});
