export interface ArReferencePoint {
  label: "A" | "B" | "C";
  description: string;
  position: { x: number; y: number; z: number };
  expressId: number;
  vertexIndex: number;
  snapKind?: "vertex" | "intersection";
  otherExpressId?: number;
}

export interface ArConfiguration {
  schemaVersion: 1;
  modelId: string;
  name: string;
  coordinateSystem: {
    unit: "meter";
    upAxis: "Y";
    handedness: "right";
    modelToViewer: number[];
  };
  points: ArReferencePoint[];
}

export interface ArModel {
  id: string;
  name: string;
  createdAt: string;
}

export interface ArSavedConfiguration {
  id: string;
  name: string;
  createdAt: string;
  payload: ArConfiguration;
}

export function validateArPoints(points: readonly ArReferencePoint[]): string | null {
  const labels = ["A", "B", "C"];
  if (
    points.length !== 3 ||
    points.some(
      (point, index) =>
        point.label !== labels[index] || !Object.values(point.position).every(Number.isFinite),
    )
  ) {
    return "Choisissez trois points valides A, B et C.";
  }
  const a = points[0]?.position;
  const b = points[1]?.position;
  const c = points[2]?.position;
  if (!a || !b || !c) return "Choisissez trois points valides A, B et C.";
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
  const lu = Math.hypot(u.x, u.y, u.z);
  const lv = Math.hypot(v.x, v.y, v.z);
  const bc = Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z);
  if (Math.min(lu, lv, bc) < 0.05) return "Espacez les points d’au moins 5 cm.";
  const area = Math.hypot(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x);
  if (area / (lu * lv) < 0.02)
    return "Les trois points sont alignés ou presque. Choisissez un autre point.";
  return null;
}
