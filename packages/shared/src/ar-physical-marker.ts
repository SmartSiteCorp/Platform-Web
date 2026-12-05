import { assertArPose, transformArPoint, type ArRigidPose, type ArVector3 } from "./ar-spatial.js";

export const markerDimensionOrigins = [
  "center",
  "left",
  "right",
  "top",
  "bottom",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;
export type MarkerDimensionOrigin = (typeof markerDimensionOrigins)[number];

export interface MarkerInstallationDimension {
  readonly origin: MarkerDimensionOrigin;
  readonly reference: ArVector3;
  readonly axis: ArVector3;
  readonly expressId: number;
  readonly kind: "floor" | "ceiling" | "bottom-edge" | "top-edge" | "edge" | "opening" | "custom";
  readonly lockedMeters?: number;
}

/** Edges are their midpoints; corners belong to the symbol, excluding the quiet zone. */
export interface MarkerSymbolSize {
  readonly widthMeters: number;
  readonly heightMeters: number;
}

export type PhysicalMarkerPattern =
  | { readonly type: "qr"; readonly content: string }
  | { readonly type: "apriltag"; readonly family: "tag36h11"; readonly tagId: number };

/** Independent contract: NOT a new schemaVersion of the historical A/B/C configuration. */
export interface PhysicalMarkerSpatialContract {
  readonly contract: "smartsite.physical-marker-placement";
  readonly schemaVersion: 1;
  readonly modelRevisionId: string;
  readonly coordinateSystem: {
    readonly frame: "ifc-world-y-up-v1";
    readonly unit: "meter";
    readonly upAxis: "Y";
    readonly handedness: "right";
  };
  /** T_BIM_Marker; origin at symbol centre, X right, Y printed up, Z out of print. */
  readonly bimMarker: ArRigidPose;
  readonly symbol: MarkerSymbolSize;
  readonly pattern: PhysicalMarkerPattern;
  readonly installationDimensions?: readonly MarkerInstallationDimension[];
}

/** Structured input before version/frame literals have been checked (not arbitrary JSON). */
export type PhysicalMarkerSpatialInput = Omit<
  PhysicalMarkerSpatialContract,
  "contract" | "schemaVersion" | "coordinateSystem" | "pattern"
> & {
  readonly contract: string;
  readonly schemaVersion: number;
  readonly coordinateSystem: {
    readonly frame: string;
    readonly unit: string;
    readonly upAxis: string;
    readonly handedness: string;
  };
  readonly pattern:
    | { readonly type: "qr"; readonly content: string }
    | { readonly type: "apriltag"; readonly family: string; readonly tagId: number };
};

/** Preferred installation dimensions: from left edge and bottom edge, never implicit centre. */
export const defaultMarkerDimensionOrigins = { horizontal: "left", vertical: "bottom" } as const;

export function assertMarkerSymbolSize(size: MarkerSymbolSize): void {
  if (![size.widthMeters, size.heightMeters].every((n) => Number.isFinite(n) && n > 0))
    throw new Error("Dimensions physiques positives et finies requises.");
  if (size.widthMeters !== size.heightMeters)
    throw new Error("Les motifs QR et AprilTag doivent rester carrés, sans étirement.");
}

export function markerLocalDimensionOrigin(
  size: MarkerSymbolSize,
  origin: MarkerDimensionOrigin,
): ArVector3 {
  assertMarkerSymbolSize(size);
  const offsets: Record<MarkerDimensionOrigin, readonly [number, number]> = {
    center: [0, 0],
    left: [-1, 0],
    right: [1, 0],
    top: [0, 1],
    bottom: [0, -1],
    "top-left": [-1, 1],
    "top-right": [1, 1],
    "bottom-left": [-1, -1],
    "bottom-right": [1, -1],
  };
  const [x, y] = offsets[origin];
  return { x: (x * size.widthMeters) / 2, y: (y * size.heightMeters) / 2, z: 0 };
}

export function markerBimDimensionOrigin(
  pose: ArRigidPose,
  size: MarkerSymbolSize,
  origin: MarkerDimensionOrigin,
): ArVector3 {
  return transformArPoint(pose, markerLocalDimensionOrigin(size, origin));
}

export function assertPhysicalMarkerSpatialContract(
  value: PhysicalMarkerSpatialInput,
): asserts value is PhysicalMarkerSpatialContract {
  if (value.contract !== "smartsite.physical-marker-placement" || value.schemaVersion !== 1)
    throw new Error("Contrat spatial de marqueur non pris en charge.");
  if (!value.modelRevisionId.trim()) throw new Error("Révision de maquette requise.");
  const c = value.coordinateSystem;
  if (
    c.frame !== "ifc-world-y-up-v1" ||
    c.unit !== "meter" ||
    c.upAxis !== "Y" ||
    c.handedness !== "right"
  )
    throw new Error("Référentiel BIM canonique attendu.");
  assertArPose(value.bimMarker);
  assertMarkerSymbolSize(value.symbol);
  assertMarkerPattern(value.pattern);
  for (const dimension of value.installationDimensions ?? []) {
    const { reference, axis } = dimension;
    if (
      ![reference.x, reference.y, reference.z].every(Number.isFinite) ||
      !(Math.abs(Math.hypot(axis.x, axis.y, axis.z) - 1) < 1e-8)
    )
      throw new Error("Géométrie de référence de cotation invalide.");
  }
}

function assertMarkerPattern(pattern: PhysicalMarkerSpatialInput["pattern"]): void {
  switch (pattern.type) {
    case "qr":
      if (!pattern.content.trim()) throw new Error("Contenu QR requis.");
      return;
    case "apriltag":
      if (
        pattern.family !== "tag36h11" ||
        !Number.isInteger(pattern.tagId) ||
        pattern.tagId < 0 ||
        pattern.tagId > 586
      )
        throw new Error("AprilTag tag36h11 attendu, identifiant entre 0 et 586.");
      return;
    default:
      throw new Error("Type de marqueur non pris en charge.");
  }
}
