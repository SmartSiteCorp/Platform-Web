import { expect, it } from "vitest";
import { markerFixture } from "./marker-test-fixtures";
import { newPhysicalDraft } from "./physical-marker-state";
import { snapMarkerDimensions } from "./marker-dimension-snap";
import { measureMarkerDimension } from "./marker-dimension";
import type { MarkerInstallationDimension } from "@smartsite/shared";

it("snaps the printed margin to an opening jamb without overriding a locked height", () => {
  const { revision } = markerFixture();
  const draft = newPhysicalDraft(revision, "apriltag", 42);
  const spatial = {
    ...draft.spatial,
    bimMarker: { ...draft.spatial.bimMarker, position: { x: 0.14, y: 1.1, z: 0 } },
  };
  const opening: MarkerInstallationDimension = {
    origin: "left",
    kind: "opening",
    expressId: 20,
    reference: { x: 0, y: 0, z: 0 },
    axis: { x: 1, y: 0, z: 0 },
  };
  const height: MarkerInstallationDimension = {
    ...opening,
    kind: "floor",
    origin: "bottom",
    axis: { x: 0, y: 1, z: 0 },
    lockedMeters: 1,
  };
  const placed = { ...draft, spatial };
  const snapped = snapMarkerDimensions(placed, [opening], [height], () => true);
  expect(snapped.position.x).toBeCloseTo(0.126);
  expect(measureMarkerDimension(snapped, spatial.symbol, height).distance).toBeCloseTo(1);
  expect(snapMarkerDimensions(placed, [opening], [height], () => false)).toEqual(spatial.bimMarker);
});
