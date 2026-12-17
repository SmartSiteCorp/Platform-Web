import { Vector3, Quaternion } from "three";
import {
  markerBimDimensionOrigin,
  type ArRigidPose,
  type ArVector3,
  type MarkerDimensionOrigin,
  type MarkerSymbolSize,
} from "@smartsite/shared";

export interface MarkerDimension {
  readonly origin: MarkerDimensionOrigin;
  readonly reference: ArVector3;
  /** Unit direction in BIM coordinates, oriented from reference toward marker. */
  readonly axis: ArVector3;
}

function vector(point: ArVector3) {
  return new Vector3(point.x, point.y, point.z);
}

export function measureMarkerDimension(
  pose: ArRigidPose,
  size: MarkerSymbolSize,
  dimension: MarkerDimension,
) {
  const anchor = vector(markerBimDimensionOrigin(pose, size, dimension.origin));
  const axis = vector(dimension.axis).normalize();
  const distance = anchor.clone().sub(vector(dimension.reference)).dot(axis);
  return { anchor, endpoint: anchor.clone().addScaledVector(axis, -distance), distance };
}

/** Solve the signed dimension with the smallest translation in the support plane. */
export function positionForMarkerDimension(
  pose: ArRigidPose,
  size: MarkerSymbolSize,
  dimension: MarkerDimension,
  meters: number,
): ArRigidPose {
  if (!Number.isFinite(meters) || meters < 0)
    throw new Error("Distance positive ou nulle requise.");
  const delta = meters - measureMarkerDimension(pose, size, dimension).distance;
  if (Math.abs(delta) < 1e-10) return pose;
  const { x, y, z, w } = pose.rotation;
  const normal = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(x, y, z, w));
  const axis = vector(dimension.axis).normalize();
  const tangent = axis.clone().addScaledVector(normal, -axis.dot(normal));
  const influence = tangent.lengthSq();
  if (influence < 1e-10) throw new Error("Cette cote est incompatible avec le plan du support.");
  const position = vector(pose.position).addScaledVector(tangent, delta / influence);
  return { position: { x: position.x, y: position.y, z: position.z }, rotation: pose.rotation };
}

export function enforceMarkerDimensions(
  pose: ArRigidPose,
  size: MarkerSymbolSize,
  dimensions: readonly (MarkerDimension & { lockedMeters?: number })[],
): ArRigidPose {
  const { x, y, z, w } = pose.rotation;
  const normal = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(x, y, z, w));
  const basis: Vector3[] = [];
  let result = pose;
  for (const dimension of dimensions) {
    if (dimension.lockedMeters === undefined) continue;
    if (!Number.isFinite(dimension.lockedMeters) || dimension.lockedMeters < 0)
      throw new Error("Distance positive ou nulle requise.");
    const axis = vector(dimension.axis).normalize();
    const free = axis.clone().addScaledVector(normal, -axis.dot(normal));
    for (const constrained of basis) free.addScaledVector(constrained, -free.dot(constrained));
    const delta = dimension.lockedMeters - measureMarkerDimension(result, size, dimension).distance;
    const influence = free.lengthSq();
    if (influence < 1e-12) {
      if (Math.abs(delta) > 1e-8) throw new Error("Les cotations verrouillées sont incompatibles.");
      continue;
    }
    const position = vector(result.position).addScaledVector(free, delta / influence);
    result = { ...result, position: { x: position.x, y: position.y, z: position.z } };
    basis.push(free.normalize());
  }
  return result;
}
