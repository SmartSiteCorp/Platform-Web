import { Quaternion, Raycaster, Vector3, type Group } from "three";
import type { ArModelRevision, MarkerInstallationDimension } from "@smartsite/shared";
import { bimToSceneMatrix, supportMeshes } from "./marker-surface";
import type { PhysicalMarkerDraft } from "./physical-marker-state";

/** Find actual slab/covering surfaces on the exposed side of the marker. */
export function structuralHeights(
  model: Group,
  revision: ArModelRevision,
  draft: PhysicalMarkerDraft,
): MarkerInstallationDimension[] {
  const { position, rotation } = draft.spatial.bimMarker;
  const normal = new Vector3(0, 0, 1).applyQuaternion(
    new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w),
  );
  if (Math.abs(normal.y) > 0.9) return [];
  const supports = new Set(
    revision.metadata.supports
      .filter((entry) => /^(IfcSlab|IfcCovering|IfcRoof)$/i.test(entry.ifcClass))
      .map((entry) => entry.expressId),
  );
  if (!supports.size) return [];
  const meshes = supportMeshes(model).filter((mesh) =>
    supports.has(Number(mesh.userData.expressId)),
  );
  const matrix = bimToSceneMatrix(model, revision);
  const inverse = matrix.clone().invert();
  const start = new Vector3(position.x, position.y, position.z).addScaledVector(normal, 0.02);
  const hits: MarkerInstallationDimension[] = [];
  for (const sign of [-1, 1]) {
    const direction = new Vector3(0, sign, 0).transformDirection(matrix);
    const ray = new Raycaster(start.clone().applyMatrix4(matrix), direction, 0.001, 10);
    const hit = ray
      .intersectObjects(meshes, false)
      .find(
        (candidate) =>
          candidate.face &&
          Math.abs(
            candidate.face.normal
              .clone()
              .transformDirection(candidate.object.matrixWorld)
              .dot(direction),
          ) > 0.9,
      );
    if (!hit) continue;
    const p = hit.point.applyMatrix4(inverse);
    hits.push({
      origin: sign < 0 ? "bottom" : "top",
      kind: sign < 0 ? "floor" : "ceiling",
      expressId: Number(hit.object.userData.expressId),
      reference: { x: p.x, y: p.y, z: p.z },
      axis: { x: 0, y: -sign, z: 0 },
    });
  }
  return hits;
}
