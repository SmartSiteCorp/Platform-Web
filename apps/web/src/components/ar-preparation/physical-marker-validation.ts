import type { Group } from "three";
import { assertPhysicalMarkerSpatialContract, type ArModelRevision } from "@smartsite/shared";
import type { PhysicalMarkerDraft } from "./physical-marker-state";
import { markerPatternGrid, printedMarkerSide } from "./marker-pattern";
import { markerSupportError } from "./marker-surface";
import { measureMarkerDimension } from "./marker-dimension";

export function physicalDraftError(
  model: Group,
  revision: ArModelRevision,
  draft: PhysicalMarkerDraft | null,
): string | null {
  if (!draft?.positioned || !draft.support)
    return "Choisissez une face du support dans la maquette.";
  if (!draft.name.trim()) return "Donnez un nom au marqueur.";
  if (revision.supersededByRevisionId)
    return "Révision remplacée : ouvrez la nouvelle maquette pour préparer son placement.";
  try {
    assertPhysicalMarkerSpatialContract(draft.spatial);
    const { bimMarker, symbol, installationDimensions } = draft.spatial;
    if (
      installationDimensions?.some(
        (d) =>
          d.lockedMeters !== undefined &&
          Math.abs(measureMarkerDimension(bimMarker, symbol, d).distance - d.lockedMeters) > 1e-7,
      )
    )
      return "La pose ne respecte pas les cotations verrouillées.";
    const side = printedMarkerSide(
      draft.spatial.symbol.widthMeters,
      markerPatternGrid(draft.spatial.pattern),
    );
    return markerSupportError(model, revision, draft.spatial, draft.support.expressId, side);
  } catch (error) {
    return error instanceof Error ? error.message : "Placement invalide.";
  }
}
