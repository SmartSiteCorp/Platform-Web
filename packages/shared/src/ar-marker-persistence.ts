import type { ArMatrix4 } from "./ar-spatial-matrix.js";
import type { ArRigidPose } from "./ar-spatial.js";
import type { PhysicalMarkerSpatialContract } from "./ar-physical-marker.js";

export interface IfcLevelMetadata {
  readonly expressId: number;
  readonly globalId: string | null;
  readonly name: string | null;
  readonly elevationMeters: number | null;
}

export interface IfcSupportMetadata {
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcClass: string;
  readonly name: string | null;
  readonly level: IfcLevelMetadata | null;
}

export interface IfcImportMetadata {
  readonly importer: "web-ifc@0.0.77";
  readonly ifcSchema: string;
  readonly metersPerSourceUnit: number;
  readonly canonicalFrame: "ifc-world-y-up-v1";
  readonly bimToViewerMatrix: ArMatrix4;
  readonly bimToViewer: ArRigidPose;
  readonly supports: readonly IfcSupportMetadata[];
}

export interface ArModelRevision {
  readonly siteName?: string;
  readonly id: string;
  readonly siteId: string;
  readonly modelId: string;
  readonly lineageId: string;
  readonly revisionNumber: number;
  readonly previousRevisionId: string | null;
  readonly supersededByRevisionId: string | null;
  readonly fileSha256: string;
  readonly metadata: IfcImportMetadata;
  readonly createdAt: string;
}

export type PhysicalMarkerInstallationStatus = "planned" | "installed" | "removed";

export interface ArPhysicalMarkerPlacement {
  readonly id: string;
  readonly markerId: string;
  readonly siteId: string;
  readonly modelRevisionId: string;
  readonly name: string;
  readonly spatial: PhysicalMarkerSpatialContract;
  readonly support: IfcSupportMetadata;
  readonly installationStatus: PhysicalMarkerInstallationStatus;
  readonly reviewStatus: "current" | "needs-review";
  readonly reviewReason: "model-revision-superseded" | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreatePhysicalMarkerPlacement {
  readonly name: string;
  readonly spatial: PhysicalMarkerSpatialContract;
  readonly supportExpressId: number;
  readonly installationStatus: PhysicalMarkerInstallationStatus;
  /** Reuse a physical identity on a new revision only after explicit revalidation. */
  readonly existingMarkerId?: string;
}

export interface UpdatePhysicalMarkerPlacement extends Omit<
  CreatePhysicalMarkerPlacement,
  "existingMarkerId"
> {
  readonly expectedVersion: number;
}
