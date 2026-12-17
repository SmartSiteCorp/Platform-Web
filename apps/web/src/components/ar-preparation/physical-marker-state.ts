import {
  identityArPose,
  type ArModelRevision,
  type ArPhysicalMarkerPlacement,
  type IfcSupportMetadata,
  type PhysicalMarkerInstallationStatus,
  type PhysicalMarkerSpatialContract,
} from "@smartsite/shared";

export interface PhysicalMarkerDraft {
  readonly id: string | null;
  readonly markerId: string | null;
  readonly version: number;
  readonly name: string;
  readonly spatial: PhysicalMarkerSpatialContract;
  readonly support: IfcSupportMetadata | null;
  readonly positioned: boolean;
  readonly installationStatus: PhysicalMarkerInstallationStatus;
}
export type PhysicalMarkerTool = "select" | "place" | "move";
export interface PhysicalMarkerState {
  readonly revision: ArModelRevision | null;
  readonly placements: ArPhysicalMarkerPlacement[];
  readonly draft: PhysicalMarkerDraft | null;
  readonly dirty: boolean;
  readonly busy: boolean;
  readonly tool: PhysicalMarkerTool;
  readonly error: string;
  readonly message: string;
}
export const initialPhysicalState: PhysicalMarkerState = {
  revision: null,
  placements: [],
  draft: null,
  dirty: false,
  busy: true,
  tool: "select",
  error: "",
  message: "Préparation de la révision IFC…",
};
export function newPhysicalDraft(
  revision: ArModelRevision,
  type: "qr" | "apriltag",
  tagId: number,
): PhysicalMarkerDraft {
  return {
    id: null,
    markerId: null,
    version: 0,
    name: type === "qr" ? "QR Code" : "AprilTag",
    positioned: false,
    support: null,
    installationStatus: "planned",
    spatial: {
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
      pattern:
        type === "qr"
          ? { type: "qr", content: `smartsite:marker:${crypto.randomUUID()}` }
          : { type: "apriltag", family: "tag36h11", tagId },
    },
  };
}
export function placementDraft(placement: ArPhysicalMarkerPlacement): PhysicalMarkerDraft {
  return {
    id: placement.id,
    markerId: placement.markerId,
    version: placement.version,
    name: placement.name,
    spatial: placement.spatial,
    support: placement.support,
    positioned: true,
    installationStatus: placement.installationStatus,
  };
}
