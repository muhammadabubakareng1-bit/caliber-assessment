import { describe, expect, test } from "vitest";
import { layoutNodes, MIN_GAP } from "@/lib/ui/layout-nodes";

describe("layoutNodes", () => {
  test("layoutNodes places all requirements without overlap", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}` }));
    const nodes = layoutNodes(items);
    expect(nodes).toHaveLength(12);
    expect(new Set(nodes.map((n) => `${n.x.toFixed(3)},${n.y.toFixed(3)}`)).size).toBe(12);
    const step = (2 * Math.PI) / 12;
    const angles = nodes.map((n) => n.angle).sort((a, b) => a - b);
    for (let i = 1; i < angles.length; i++) expect(angles[i] - angles[i - 1]).toBeCloseTo(step, 5);
    for (const n of nodes) expect(Math.hypot(n.x, n.y)).toBeCloseTo(nodes[0].radius, 5);
    expect(nodes.map((n) => n.id)).toEqual(items.map((i) => i.id));
  });
  test("deterministic and handles 0/1", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(layoutNodes(items)).toEqual(layoutNodes(items));
    expect(layoutNodes([])).toEqual([]);
    expect(layoutNodes([{ id: "a" }])).toHaveLength(1);
  });
  test("pairwise center distance >= MIN_GAP", () => {
    for (const n of [2, 5, 12, 40]) {
      const nodes = layoutNodes(Array.from({ length: n }, (_, i) => ({ id: `r${i}` })));
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
          expect(Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y)).toBeGreaterThanOrEqual(MIN_GAP - 1e-6);
    }
  });
  test("N=1 sits at 12 o'clock on the minimum ring", () => {
    const [n] = layoutNodes([{ id: "a" }]);
    expect(n.x).toBeCloseTo(0, 6);
    expect(n.y).toBeCloseTo(-n.radius, 6);
    expect(n.angle).toBe(0);
    expect(n.radius).toBe(150);
  });
});
