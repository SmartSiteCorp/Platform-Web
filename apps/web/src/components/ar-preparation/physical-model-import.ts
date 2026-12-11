import { arPoseToMatrix, type ArModelRevision, type ArRigidPose } from "@smartsite/shared";
import { assertMatchingIfcImport, composeArPoses } from "@smartsite/shared";
import { disposeIfc, loadIfc } from "./ifc-loader.js";
import { ifcFileHash } from "./ifc-file-hash.js";

/** Loading boundary for the physical-marker workflow. No placement interaction (lot 1C). */
export async function loadPhysicalIfc(
  bytes: Uint8Array,
  revision: ArModelRevision,
  wasmPath = "/ifc/",
) {
  const hex = await ifcFileHash(bytes);
  if (hex !== revision.fileSha256)
    throw new Error("Le fichier IFC diffère de la révision enregistrée.");
  const loaded = await loadIfc(bytes, wasmPath);
  const actual = loaded.metadata;
  try {
    if (!actual) throw new Error("Les métadonnées physiques IFC sont indisponibles.");
    assertMatchingIfcImport(actual, revision.metadata);
  } catch (error) {
    disposeIfc(loaded.group);
    throw error;
  }
  return { ...loaded, revision };
}

/** Optional viewer root is composed only for rendering. Persist the original BIM pose. */
export function physicalMarkerDisplayMatrix(
  bimMarker: ArRigidPose,
  revision: ArModelRevision,
  viewerRoot?: ArRigidPose,
) {
  const viewer = composeArPoses(revision.metadata.bimToViewer, bimMarker);
  return arPoseToMatrix(viewerRoot ? composeArPoses(viewerRoot, viewer) : viewer);
}
