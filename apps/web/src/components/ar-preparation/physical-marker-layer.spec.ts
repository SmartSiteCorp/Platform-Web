import * as T from "three";
import jsQR from "jsqr";
import { afterEach, expect, it, vi } from "vitest";
import { createPhysicalMarkerLayer, physicalRenderItems } from "./physical-marker-layer";
import { placementDraft } from "./physical-marker-state";
import { markerFixture } from "./marker-test-fixtures";
import { installMarkerCanvas } from "./marker-test-canvas";

afterEach(() => {
  vi.restoreAllMocks();
});
it("renders a decodable front-only QR at physical size without offsetting its saved pose", () => {
  const pixels = installMarkerCanvas(),
    f = markerFixture(),
    scene = new T.Scene();
  const layer = createPhysicalMarkerLayer(scene, f.model, f.revision);
  const draft = placementDraft(f.placement),
    original = JSON.stringify(draft.spatial);
  layer.update(physicalRenderItems([], draft, false, false), draft.id, false);
  const plane = layer.selectable()[0];
  if (!plane || !plane.material.map) throw new Error("Plane missing");
  const canvas = plane.material.map.image as HTMLCanvasElement;
  expect(jsQR(pixels(canvas), canvas.width, canvas.height)?.data).toBe("smartsite:marker:test");
  expect(plane.material.side).toBe(T.FrontSide);
  expect(plane.material.map.flipY).toBe(true);
  expect(plane.geometry.getAttribute("uv").getY(0)).toBe(1); // Printed top maps to local +Y.
  expect(plane.material.polygonOffset).toBe(true);
  expect(plane.getWorldPosition(new T.Vector3()).toArray()).toEqual([0, 0, 0]);
  expect(JSON.stringify(draft.spatial)).toBe(original);
  const texture = plane.material.map,
    disposed = vi.fn();
  texture.addEventListener("dispose", disposed);
  const moved = {
    ...draft,
    spatial: {
      ...draft.spatial,
      bimMarker: { ...draft.spatial.bimMarker, position: { x: 1, y: 0, z: 0 } },
    },
  };
  layer.update(physicalRenderItems([], moved, false, false), draft.id, true);
  expect(layer.selectable()[0]?.material.map).toBe(texture);
  expect(plane.getWorldPosition(new T.Vector3()).toArray()).toEqual([1, 0, 0]);
  layer.dispose();
  expect(disposed).toHaveBeenCalledOnce();
});

it("keeps the AprilTag black square at the configured size plus its separate white margin", () => {
  installMarkerCanvas();
  const f = markerFixture(),
    scene = new T.Scene();
  const layer = createPhysicalMarkerLayer(scene, f.model, f.revision);
  const d = placementDraft({
    ...f.placement,
    spatial: { ...f.spatial, pattern: { type: "apriltag", family: "tag36h11", tagId: 42 } },
  });
  layer.update(physicalRenderItems([], d, false, false), d.id, false);
  expect(layer.selectable()[0]?.scale.x).toBe(0.25); // 8 black cells + 2 quiet cells.
  expect(d.spatial.symbol.widthMeters).toBe(0.2);
  layer.dispose();
});
