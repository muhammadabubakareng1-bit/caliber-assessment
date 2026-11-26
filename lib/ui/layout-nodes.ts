/**
 * Pure, deterministic radial layout. Center is (0,0); nodes sit on one ring,
 * evenly spaced, first node at 12 o'clock, clockwise. The ring radius grows
 * with N so adjacent nodes keep at least MIN_GAP between centres (no overlap).
 */
export type Node = { id: string; x: number; y: number; angle: number; radius: number };

export const MIN_RADIUS = 150;
export const MIN_GAP = 88; // clears a one-line label (~14px) with room to spare;

export function ringRadius(n: number): number {
  if (n <= 1) return MIN_RADIUS;
  return Math.max(MIN_RADIUS, MIN_GAP / (2 * Math.sin(Math.PI / n)));
}

export function layoutNodes(items: { id: string }[]): Node[] {
  const n = items.length;
  const radius = ringRadius(n);
  return items.map((it, i) => {
    const angle = n === 0 ? 0 : (2 * Math.PI * i) / n;
    const a = angle - Math.PI / 2; // start at top
    return { id: it.id, angle, radius, x: radius * Math.cos(a), y: radius * Math.sin(a) };
  });
}
