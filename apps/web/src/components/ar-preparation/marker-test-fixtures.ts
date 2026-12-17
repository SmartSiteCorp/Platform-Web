import * as T from "three";
import {
  arPoseToMatrix,
  identityArPose,
  type ArModelRevision,
  type PhysicalMarkerSpatialContract,
  type ArPhysicalMarkerPlacement,
} from "@smartsite/shared";

export function markerFixture() {
  const support = {
    expressId: 20,
    globalId: "1YvctVUKr0kugbFTf53O9L",
    ifcClass: "IfcWall",
    name: "Mur",
    level: null,
  };
  const revision: ArModelRevision = {
    id: "11111111-1111-4111-8111-111111111111",
    siteId: "site",
    modelId: "model",
    lineageId: "lineage",
    revisionNumber: 1,
    previousRevisionId: null,
    supersededByRevisionId: null,
    fileSha256: "0".repeat(64),
    createdAt: "2026-12-04T00:00:00Z",
    metadata: {
      importer: "web-ifc@0.0.77",
      ifcSchema: "IFC4",
      metersPerSourceUnit: 1,
      canonicalFrame: "ifc-world-y-up-v1",
      bimToViewer: identityArPose(),
      bimToViewerMatrix: arPoseToMatrix(identityArPose()),
      supports: [support],
    },
  };
  const spatial: PhysicalMarkerSpatialContract = {
    contract: "smartsite.physical-marker-placement",
    schemaVersion: 1,
    modelRevisionId: revision.id,
    coordinateSystem: {
      frame: "ifc-world-y-up-v1",
      unit: "meter",
      upAxis: "Y",
      handedness: "right",
    },
    bimMarker: identityArPose(),
    symbol: { widthMeters: 0.2, heightMeters: 0.2 },
    pattern: { type: "qr", content: "smartsite:marker:test" },
  };
  const placement: ArPhysicalMarkerPlacement = {
    id: "placement",
    markerId: "physical-id",
    siteId: revision.siteId,
    modelRevisionId: revision.id,
    name: "Mur entrée",
    spatial,
    support,
    installationStatus: "planned",
    reviewStatus: "current",
    reviewReason: null,
    version: 1,
    createdAt: revision.createdAt,
    updatedAt: revision.createdAt,
  };
  const model = new T.Group();
  const mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> = new T.Mesh(
    new T.PlaneGeometry(4, 3),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
  );
  mesh.userData.expressId = support.expressId;
  model.add(mesh);
  model.updateMatrixWorld(true);
  return { support, revision, spatial, placement, model, mesh };
}
