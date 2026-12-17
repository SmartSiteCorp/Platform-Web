import { Quaternion, Vector3 } from "three";
import type { ArModelRevision, MarkerInstallationDimension } from "@smartsite/shared";
import type { Group } from "three";
import { bimToSceneMatrix, supportMeshes, surfaceQuaternion } from "./marker-surface";
import type { PhysicalMarkerDraft } from "./physical-marker-state";

type Edge = { a: Vector3; b: Vector3; count: number };
const lastFace = new WeakMap<Group, { revision: ArModelRevision; key: string; edges: Edge[] }>();
const key = (v: Vector3) =>
  v
    .toArray()
    .map((n) => Math.round(n * 10000))
    .join(",");
function addEdge(edges: Map<string, Edge>, a: Vector3, b: Vector3) {
  const id = [key(a), key(b)].sort().join("/");
  const edge = edges.get(id);
  if (edge) edge.count += 1;
  else edges.set(id, { a, b, count: 1 });
}

export function faceEdges(model: Group, revision: ArModelRevision, draft: PhysicalMarkerDraft) {
  const support = draft.support;
  if (!support) return [];
  model.updateWorldMatrix(true, true);
  const inverse = bimToSceneMatrix(model, revision).invert();
  const { position, rotation } = draft.spatial.bimMarker;
  const center = new Vector3(position.x, position.y, position.z);
  const { x, y, z, w } = rotation;
  const normal = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(x, y, z, w));
  const plane = [
    support.expressId,
    ...normal.toArray().map((n) => Math.round(n * 1e6)),
    Math.round(normal.dot(center) * 1e5),
  ].join(":");
  const cached = lastFace.get(model);
  if (cached?.revision === revision && cached.key === plane) return cached.edges;
  const edges = new Map<string, Edge>();
  for (const mesh of supportMeshes(model, support.expressId)) {
    const matrix = inverse.clone().multiply(mesh.matrixWorld);
    const vertices = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.index;
    const readPoint = (j: number) =>
      new Vector3().fromBufferAttribute(vertices, index?.getX(j) ?? j).applyMatrix4(matrix);
    for (let i = 0; i + 2 < (index?.count ?? vertices.count); i += 3) {
      const a = readPoint(i),
        b = readPoint(i + 1),
        c = readPoint(i + 2);
      if ([a, b, c].some((p) => Math.abs(p.clone().sub(center).dot(normal)) > 0.0001)) continue;
      addEdge(edges, a, b);
      addEdge(edges, b, c);
      addEdge(edges, c, a);
    }
  }
  const boundary = [...edges.values()].filter((edge) => edge.count === 1);
  lastFace.set(model, { revision, key: plane, edges: boundary });
  return boundary;
}

export function automaticDimensions(
  edges: readonly Edge[],
  draft: PhysicalMarkerDraft,
): MarkerInstallationDimension[] {
  if (!draft.support || edges.length === 0) return [];
  const { rotation, position } = draft.spatial.bimMarker;
  const normal = new Vector3(0, 0, 1).applyQuaternion(
    new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w),
  );
  const frame = surfaceQuaternion(normal);
  const right = new Vector3(1, 0, 0).applyQuaternion(frame);
  const up = new Vector3(0, 1, 0).applyQuaternion(frame);
  const points = edges.flatMap(({ a, b }) => [a, b]);
  const extreme = (axis: Vector3) =>
    points.reduce((best, point) => (point.dot(axis) < best.dot(axis) ? point : best));
  const expressId = draft.support.expressId;
  const upper = up.clone().negate();
  const left = extreme(right),
    bottom = extreme(up),
    top = extreme(upper);
  const measures: MarkerInstallationDimension[] = [
    { expressId, origin: "left", kind: "edge", axis: right, reference: left },
    { expressId, origin: "bottom", kind: "bottom-edge", axis: up, reference: bottom },
    { expressId, origin: "top", kind: "top-edge", axis: upper, reference: top },
  ];
  const center = new Vector3(position.x, position.y, position.z);
  const openingEdges = edges
    .filter(({ a, b }) =>
      [a, b].every(
        (p) =>
          p.dot(right) > left.dot(right) + 0.0001 &&
          p.dot(up) > bottom.dot(up) + 0.0001 &&
          p.dot(up) < top.dot(up) - 0.0001,
      ),
    )
    .filter(({ a, b }) => Math.abs(a.clone().sub(b).normalize().dot(up)) > 0.999);
  const nearest = openingEdges.sort(
    (a, b) =>
      Math.abs(a.a.clone().sub(center).dot(right)) - Math.abs(b.a.clone().sub(center).dot(right)),
  )[0];
  if (nearest) {
    const sign = Math.sign(center.clone().sub(nearest.a).dot(right));
    if (sign)
      measures.push({
        expressId,
        kind: "opening",
        origin: sign > 0 ? "left" : "right",
        axis: right.clone().multiplyScalar(sign),
        reference: nearest.a,
      });
  }
  return measures.map(({ axis, reference, ...rest }) => ({
    ...rest,
    axis: { x: axis.x, y: axis.y, z: axis.z },
    reference: { x: reference.x, y: reference.y, z: reference.z },
  }));
}
