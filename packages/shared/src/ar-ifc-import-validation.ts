import type { IfcImportMetadata, IfcSupportMetadata } from "./ar-marker-persistence.js";
import { arMatrixToPose, arPoseToMatrix } from "./ar-spatial-matrix.js";

function supportKey(s: IfcSupportMetadata): string {
  return JSON.stringify([
    s.expressId,
    s.globalId,
    s.ifcClass,
    s.name,
    s.level ? [s.level.expressId, s.level.globalId, s.level.name, s.level.elevationMeters] : null,
  ]);
}

/** JSONB reorders object keys: compare semantic fields, never serialized object order. */
export function assertMatchingIfcImport(
  actual: IfcImportMetadata,
  expected: Omit<IfcImportMetadata, "importer" | "canonicalFrame"> & {
    importer: string;
    canonicalFrame: string;
  },
): void {
  if (
    actual.importer !== expected.importer ||
    actual.ifcSchema !== expected.ifcSchema ||
    actual.canonicalFrame !== expected.canonicalFrame ||
    actual.metersPerSourceUnit !== expected.metersPerSourceUnit
  )
    throw new Error("Normalisation IFC différente de la révision enregistrée.");
  arMatrixToPose(actual.bimToViewerMatrix);
  arMatrixToPose(expected.bimToViewerMatrix);
  const expectedPose = arPoseToMatrix(expected.bimToViewer);
  if (expectedPose.some((n, i) => Math.abs(n - (expected.bimToViewerMatrix[i] ?? NaN)) > 1e-8))
    throw new Error("Pose et matrice de coordination IFC incohérentes.");
  if (
    actual.bimToViewerMatrix.some(
      (n, i) => Math.abs(n - (expected.bimToViewerMatrix[i] ?? NaN)) > 1e-8,
    ) ||
    actual.supports.length !== expected.supports.length
  )
    throw new Error("Coordination ou supports IFC différents de la révision enregistrée.");
  const expectedSupports = new Map(expected.supports.map((s) => [s.expressId, supportKey(s)]));
  if (actual.supports.some((s) => expectedSupports.get(s.expressId) !== supportKey(s)))
    throw new Error("Métadonnées des supports IFC différentes de la révision enregistrée.");
}
