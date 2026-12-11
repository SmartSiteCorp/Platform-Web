export interface PlanePoint {
  readonly x: number;
  readonly y: number;
}
type Polygon = PlanePoint[];
const EPS = 1e-10;

export function polygonArea(points: readonly PlanePoint[]): number {
  return Math.abs(signedArea(points));
}
function signedArea(points: readonly PlanePoint[]): number {
  return (
    points.reduce((sum, p, i) => {
      const next = points[(i + 1) % points.length];
      return next ? sum + p.x * next.y - next.x * p.y : sum;
    }, 0) / 2
  );
}
function distance(p: PlanePoint, a: PlanePoint, b: PlanePoint): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}
function clip(points: Polygon, a: PlanePoint, b: PlanePoint, inside: boolean): Polygon {
  const result: Polygon = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      q = points[(i + 1) % points.length];
    if (!p || !q) continue;
    const dp = distance(p, a, b),
      dq = distance(q, a, b);
    const keepP = inside ? dp >= 0 : dp <= 0;
    const keepQ = inside ? dq >= 0 : dq <= 0;
    if (keepP) result.push(p);
    if (keepP !== keepQ) {
      const t = dp / (dp - dq);
      result.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return result;
}
/** Subtract a convex triangle, partitioning outside pieces without counting overlaps twice. */
function subtractTriangle(polygon: Polygon, triangle: readonly PlanePoint[]): Polygon[] {
  if (polygonArea(triangle) < EPS) return [polygon];
  const vertices = signedArea(triangle) < 0 ? [...triangle].reverse() : triangle;
  const result: Polygon[] = [];
  let remaining = polygon;
  for (let i = 0; i < 3 && remaining.length >= 3; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % 3];
    if (!a || !b) continue;
    const outside = clip(remaining, a, b, false);
    if (polygonArea(outside) > EPS) result.push(outside);
    remaining = clip(remaining, a, b, true);
  }
  return result;
}

/** Exact planar coverage of a rectangle by a union of triangles (including holes/concavity). */
export function rectangleCoverage(width: number, height: number) {
  if (![width, height].every((n) => Number.isFinite(n) && n > 0))
    throw new Error("Dimensions de couverture invalides.");
  let uncovered: Polygon[] = [
    [
      { x: -width / 2, y: -height / 2 },
      { x: width / 2, y: -height / 2 },
      { x: width / 2, y: height / 2 },
      { x: -width / 2, y: height / 2 },
    ],
  ];
  return {
    add(triangle: readonly PlanePoint[]) {
      uncovered = uncovered.flatMap((polygon) => subtractTriangle(polygon, triangle));
    },
    covered: () =>
      uncovered.reduce((sum, polygon) => sum + polygonArea(polygon), 0) <=
      Math.max(EPS, width * height * 1e-6),
  };
}
