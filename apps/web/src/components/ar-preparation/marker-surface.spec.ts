import * as T from "three";
import { expect, it } from "vitest";
import { arPoseToMatrix, identityArPose } from "@smartsite/shared";
import { markerFixture } from "./marker-test-fixtures";
import {
  bimToSceneMatrix,
  markerAttachments,
  markerRoll,
  markerSupportError,
  markerWorldMatrix,
  rotateMarkerOnSupport,
  surfaceCandidate,
  surfaceQuaternion,
} from "./marker-surface";

it("keeps full surface poses stable through IFC coordination and a temporary viewer root", () => {
  const f = markerFixture();
  const coordination = { ...identityArPose(), position: { x: -8, y: -5.5, z: 18.5 } };
  const revision = {
    ...f.revision,
    metadata: {
      ...f.revision.metadata,
      bimToViewer: coordination,
      bimToViewerMatrix: arPoseToMatrix(coordination),
    },
  };
  f.model.position.set(100, 4, -7);
  f.model.rotation.y = 0.7;
  f.model.updateMatrixWorld(true);
  const point = new T.Vector3(0.7, 0.3, 0).applyMatrix4(f.mesh.matrixWorld);
  const normal = new T.Vector3(0, 0, 1).transformDirection(f.mesh.matrixWorld);
  const eye = point.clone().addScaledVector(normal, 5);
  const hit = new T.Raycaster(eye, normal.clone().negate()).intersectObject(f.mesh)[0];
  if (!hit) throw new Error("Support missing");
  const candidate = surfaceCandidate(hit, f.model, revision, eye, 37);
  if (!candidate) throw new Error("Candidate missing");
  const world = markerWorldMatrix(f.model, revision, candidate.pose);
  expect(new T.Vector3().setFromMatrixPosition(world).distanceTo(point)).toBeLessThan(1e-10);
  expect(new T.Vector3(0, 0, 1).transformDirection(world).dot(normal)).toBeCloseTo(1, 10);
  expect(markerRoll(candidate.pose)).toBeCloseTo(37, 10);
  const original = JSON.stringify(candidate.pose);
  f.model.position.x += 8;
  markerWorldMatrix(f.model, revision, candidate.pose);
  expect(JSON.stringify(candidate.pose)).toBe(original);
});

it.each([
  [0, 0, 1],
  [0, 0, -1],
  [0, 1, 0],
  [0, -1, 0],
  [1, 0, 0],
])("aligns the printed +Z to surface normal %j", (x, y, z) => {
  const normal = new T.Vector3(x, y, z);
  const q = surfaceQuaternion(normal, 63);
  expect(new T.Vector3(0, 0, 1).applyQuaternion(q).distanceTo(normal)).toBeLessThan(1e-10);
  expect(q.length()).toBeCloseTo(1, 10);
});

it("rejects overhang, off-plane XYZ and a marker crossing an opening", () => {
  const f = markerFixture();
  expect(markerSupportError(f.model, f.revision, f.spatial, 20, 0.25)).toBeNull();
  const outside = {
    ...f.spatial,
    bimMarker: { ...identityArPose(), position: { x: 1.95, y: 0, z: 0 } },
  };
  expect(markerSupportError(f.model, f.revision, outside, 20, 0.25)).not.toBeNull();
  expect(
    markerSupportError(
      f.model,
      f.revision,
      { ...f.spatial, bimMarker: { ...identityArPose(), position: { x: 0, y: 0, z: 0.01 } } },
      20,
      0.25,
    ),
  ).not.toBeNull();
  const shape = new T.Shape([
    new T.Vector2(-2, -1.5),
    new T.Vector2(2, -1.5),
    new T.Vector2(2, 1.5),
    new T.Vector2(-2, 1.5),
  ]);
  shape.holes.push(
    new T.Path([
      new T.Vector2(-0.02, -0.02),
      new T.Vector2(-0.02, 0.02),
      new T.Vector2(0.02, 0.02),
      new T.Vector2(0.02, -0.02),
    ]),
  );
  f.mesh.geometry.dispose();
  f.mesh.geometry = new T.ShapeGeometry(shape);
  expect(markerSupportError(f.model, f.revision, f.spatial, 20, 0.25)).not.toBeNull();
});

it("rotates around the normal without moving the centre and exposes nine BIM attachments", () => {
  const f = markerFixture();
  const original = JSON.stringify(f.spatial.bimMarker.position);
  const rotated = rotateMarkerOnSupport(f.spatial.bimMarker, 90);
  expect(JSON.stringify(rotated.position)).toBe(original);
  expect(markerRoll(rotated)).toBeCloseTo(90);
  const attachments = markerAttachments({ ...f.spatial, bimMarker: rotated });
  expect(attachments).toHaveLength(9);
  const left = attachments.find((p) => p.origin === "left");
  expect(left?.position.x).toBeCloseTo(0);
  expect(left?.position.y).toBeCloseTo(-0.1);
});

it("refuses a scaled viewer root instead of introducing hidden scale into a BIM pose", () => {
  const f = markerFixture();
  f.model.scale.setScalar(2);
  expect(() => bimToSceneMatrix(f.model, f.revision)).toThrow();
});
