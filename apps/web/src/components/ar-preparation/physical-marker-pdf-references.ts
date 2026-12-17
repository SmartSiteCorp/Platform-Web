import { Quaternion, Vector3 } from "three";
import type { ArPhysicalMarkerPlacement, MarkerDimensionOrigin } from "@smartsite/shared";

export const installationOriginLabels: Record<MarkerDimensionOrigin, string> = {
  center: "centre",
  left: "bord gauche",
  right: "bord droit",
  top: "bord supérieur",
  bottom: "bord inférieur",
  "top-left": "coin supérieur gauche",
  "top-right": "coin supérieur droit",
  "bottom-left": "coin inférieur gauche",
  "bottom-right": "coin inférieur droit",
};

/** Two independent projected axes are necessary to locate the marker on its support. */
export function hasIndependentInstallationReferences(marker: ArPhysicalMarkerPlacement) {
  const { x, y, z, w } = marker.spatial.bimMarker.rotation;
  const normal = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(x, y, z, w));
  const axes = (marker.spatial.installationDimensions ?? []).map(({ axis }) =>
    new Vector3(axis.x, axis.y, axis.z).projectOnPlane(normal),
  );
  return axes.some((a, i) =>
    axes.slice(i + 1).some((b) => new Vector3().crossVectors(a, b).length() > 0.01),
  );
}
