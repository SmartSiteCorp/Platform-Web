import { markerBimDimensionOrigin, type MarkerInstallationDimension } from "@smartsite/shared";
import { measureMarkerDimension, enforceMarkerDimensions } from "./marker-dimension";
import { markerPatternGrid, printedMarkerSide } from "./marker-pattern";
import type { PhysicalMarkerDraft } from "./physical-marker-state";

const corners = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;

function clearanceOnReference(draft: PhysicalMarkerDraft, dimension: MarkerInstallationDimension) {
  const { symbol, pattern, bimMarker } = draft.spatial;
  const side = printedMarkerSide(symbol.widthMeters, markerPatternGrid(pattern));
  const anchor = markerBimDimensionOrigin(bimMarker, symbol, dimension.origin);
  const axis = dimension.axis;
  const depth = Math.max(
    ...corners.map((corner) => {
      const p = markerBimDimensionOrigin(
        bimMarker,
        { widthMeters: side, heightMeters: side },
        corner,
      );
      return (anchor.x - p.x) * axis.x + (anchor.y - p.y) * axis.y + (anchor.z - p.z) * axis.z;
    }),
  );
  return Math.max(0, depth + 0.001);
}

export function snapMarkerDimensions(
  draft: PhysicalMarkerDraft,
  references: readonly MarkerInstallationDimension[],
  locks: readonly MarkerInstallationDimension[],
  isValid: (draft: PhysicalMarkerDraft) => boolean,
) {
  const { bimMarker, symbol } = draft.spatial;
  const candidates = references
    .flatMap((dimension) => {
      const distance = measureMarkerDimension(bimMarker, symbol, dimension).distance;
      const clearance = clearanceOnReference(draft, dimension);
      return [
        { dimension, meters: clearance, gap: Math.abs(distance - clearance), threshold: 0.02 },
        {
          dimension,
          meters: Math.round(distance * 100) / 100,
          gap: Math.abs(distance - Math.round(distance * 100) / 100),
          threshold: 0.003,
        },
      ];
    })
    .filter((candidate) => candidate.meters >= 0 && candidate.gap <= candidate.threshold)
    .sort((a, b) => b.threshold - a.threshold || a.gap - b.gap);
  for (const { dimension, meters } of candidates) {
    try {
      const snapped = enforceMarkerDimensions(bimMarker, symbol, [
        ...locks,
        { ...dimension, lockedMeters: meters },
      ]);
      if (isValid({ ...draft, spatial: { ...draft.spatial, bimMarker: snapped } })) return snapped;
    } catch {
      /* An optional snap yields to an existing lock. */
    }
  }
  return bimMarker;
}
