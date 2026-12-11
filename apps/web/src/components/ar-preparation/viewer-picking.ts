import type { Group } from "three";
import type { ArReferencePoint } from "@smartsite/shared";
import { createSnapper, expressId } from "./snapping";
import type { createViewerScene } from "./viewer-scene";

export interface PickingState {
  points: ArReferencePoint[];
  selecting: boolean;
  onPoint: (point: ArReferencePoint) => void;
}

export function attachPicking(
  viewer: ReturnType<typeof createViewerScene>,
  group: Group | null,
  current: { current: PickingState },
) {
  const element = viewer.renderer.domElement;
  const snapper = group ? createSnapper(group) : null;
  let down = { x: 0, y: 0 };
  let last = 0;
  const pick = (event: PointerEvent) => {
    if (!snapper || !current.current.selecting || current.current.points.length >= 3) return null;
    const rect = element.getBoundingClientRect();
    return snapper.find(viewer.camera, rect, event.clientX - rect.left, event.clientY - rect.top);
  };
  const move = (event: PointerEvent) => {
    if (performance.now() - last < 45) return;
    last = performance.now();
    const snap = pick(event);
    viewer.hover.visible = Boolean(snap);
    if (snap) {
      viewer.hover.position.copy(snap.position);
      viewer.hover.scale.setScalar(
        Math.max(viewer.camera.position.distanceTo(snap.position) * 0.006, 0.005),
      );
    }
    element.style.cursor = snap ? "crosshair" : "grab";
  };
  const start = (event: PointerEvent) => {
    down = { x: event.clientX, y: event.clientY };
  };
  const end = (event: PointerEvent) => {
    if (event.button !== 0 || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 4)
      return;
    viewer.viewHelper.center.copy(viewer.controls.target);
    if (viewer.viewHelper.handleClick(event)) return;
    const snap = pick(event);
    const label = (["A", "B", "C"] as const)[current.current.points.length];
    if (!snap || !label) return;
    current.current.onPoint({
      label,
      description: "",
      position: { x: snap.position.x, y: snap.position.y, z: snap.position.z },
      expressId: expressId(snap.object),
      vertexIndex: snap.vertexIndex,
      snapKind: snap.kind,
      ...(snap.otherExpressId !== undefined ? { otherExpressId: snap.otherExpressId } : {}),
    });
    viewer.hover.visible = false;
  };
  const leave = () => {
    viewer.hover.visible = false;
  };
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerdown", start);
  element.addEventListener("pointerup", end);
  element.addEventListener("pointerleave", leave);
  return () => {
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerdown", start);
    element.removeEventListener("pointerup", end);
    element.removeEventListener("pointerleave", leave);
  };
}
