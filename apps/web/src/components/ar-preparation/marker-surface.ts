import * as T from "three";
import {
  arMatrixToPose,
  arPoseToMatrix,
  markerBimDimensionOrigin,
  markerDimensionOrigins,
  type ArModelRevision,
  type ArRigidPose,
  type IfcSupportMetadata,
  type PhysicalMarkerSpatialContract,
} from "@smartsite/shared";
import { rectangleCoverage } from "./marker-coverage";

export interface MarkerSurfaceCandidate {
  readonly pose: ArRigidPose;
  readonly support: IfcSupportMetadata;
}

export function bimToSceneMatrix(model: T.Group, revision: ArModelRevision): T.Matrix4 {
  // Rendering many markers must not update every IFC mesh once per marker.
  model.updateWorldMatrix(true, false);
  const matrix = model.matrixWorld
    .clone()
    .multiply(new T.Matrix4().fromArray(revision.metadata.bimToViewerMatrix));
  arMatrixToPose(matrix.toArray()); // Never hide a scale/shear in a stored rigid pose.
  return matrix;
}
export function markerWorldMatrix(model: T.Group, revision: ArModelRevision, pose: ArRigidPose) {
  return bimToSceneMatrix(model, revision).multiply(
    new T.Matrix4().fromArray(arPoseToMatrix(pose)),
  );
}
export function supportMeshes(model: T.Group, expressId?: number): T.Mesh[] {
  const meshes: T.Mesh[] = [];
  model.traverseVisible((object) => {
    if (
      object instanceof T.Mesh &&
      (expressId === undefined || object.userData.expressId === expressId)
    )
      meshes.push(object as T.Mesh);
  });
  return meshes;
}

/** X right, Y printed up, Z out of support. No positional rendering offset. */
export function surfaceQuaternion(normal: T.Vector3, angleDegrees = 0): T.Quaternion {
  const z = normal.clone().normalize();
  if (z.lengthSq() < 0.99) throw new Error("Normale de surface invalide.");
  const y = new T.Vector3(0, 1, 0).addScaledVector(z, -z.y);
  if (y.lengthSq() < 1e-8) y.set(0, 0, -1).addScaledVector(z, z.z);
  y.normalize();
  const x = new T.Vector3().crossVectors(y, z).normalize();
  return new T.Quaternion()
    .setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
    .multiply(
      new T.Quaternion().setFromAxisAngle(
        new T.Vector3(0, 0, 1),
        T.MathUtils.degToRad(angleDegrees),
      ),
    );
}
export function markerRoll(pose: ArRigidPose): number {
  const q = new T.Quaternion(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
  const normal = new T.Vector3(0, 0, 1).applyQuaternion(q);
  const base = surfaceQuaternion(normal);
  const relative = base.invert().multiply(q).normalize();
  return T.MathUtils.radToDeg(2 * Math.atan2(relative.z, relative.w));
}
export function rotateMarkerOnSupport(pose: ArRigidPose, angle: number): ArRigidPose {
  if (!Number.isFinite(angle)) throw new Error("Angle fini requis.");
  const normal = new T.Vector3(0, 0, 1).applyQuaternion(
    new T.Quaternion(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w),
  );
  const q = surfaceQuaternion(normal, angle);
  return { position: pose.position, rotation: { x: q.x, y: q.y, z: q.z, w: q.w } };
}

export function surfaceCandidate(
  hit: T.Intersection,
  model: T.Group,
  revision: ArModelRevision,
  eye: T.Vector3,
  angle: number,
): MarkerSurfaceCandidate | null {
  if (!hit.face) return null;
  const support = revision.metadata.supports.find(
    (s) => s.expressId === Number(hit.object.userData.expressId),
  );
  if (!support) return null;
  const normal = hit.face.normal
    .clone()
    .applyNormalMatrix(new T.Matrix3().getNormalMatrix(hit.object.matrixWorld));
  if (normal.dot(eye.clone().sub(hit.point)) < 0) normal.negate();
  const world = new T.Matrix4().compose(
    hit.point,
    surfaceQuaternion(normal),
    new T.Vector3(1, 1, 1),
  );
  const pose = arMatrixToPose(bimToSceneMatrix(model, revision).invert().multiply(world).toArray());
  return { support, pose: rotateMarkerOnSupport(pose, angle) };
}

/** Union coverage rejects overhangs, concavity and openings, including holes under the centre. */
export function markerSupportError(
  model: T.Group,
  revision: ArModelRevision,
  spatial: PhysicalMarkerSpatialContract,
  expressId: number,
  printedSide: number,
): string | null {
  model.updateWorldMatrix(true, true);
  const local = markerWorldMatrix(model, revision, spatial.bimMarker).invert();
  const coverage = rectangleCoverage(printedSide, printedSide);
  for (const mesh of supportMeshes(model, expressId)) {
    const matrix = local.clone().multiply(mesh.matrixWorld);
    const positions = mesh.geometry.getAttribute("position"),
      indices = mesh.geometry.index;
    const count = indices ? indices.count : positions.count;
    for (let i = 0; i < count; i += 3) {
      const vertices = [0, 1, 2].map((offset) =>
        new T.Vector3()
          .fromBufferAttribute(positions, indices ? indices.getX(i + offset) : i + offset)
          .applyMatrix4(matrix),
      );
      if (vertices.some((v) => ![v.x, v.y, v.z].every(Number.isFinite) || Math.abs(v.z) > 0.0001))
        continue;
      coverage.add(vertices);
      if (coverage.covered()) return null;
    }
  }
  return "Le motif et sa marge doivent rester entièrement sur la face du support, hors ouverture.";
}

/** Named symbol anchors in BIM coordinates, ready for lot 1D (no dimension engine). */
export function markerAttachments(spatial: PhysicalMarkerSpatialContract) {
  return markerDimensionOrigins.map((origin) => ({
    origin,
    position: markerBimDimensionOrigin(spatial.bimMarker, spatial.symbol, origin),
  }));
}
