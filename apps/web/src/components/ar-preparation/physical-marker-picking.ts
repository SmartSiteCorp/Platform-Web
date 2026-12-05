import * as T from "three";
import type { ArModelRevision } from "@smartsite/shared";
import type { createViewerScene } from "./viewer-scene";
import {
  markerRoll,
  supportMeshes,
  surfaceCandidate,
  type MarkerSurfaceCandidate,
} from "./marker-surface";
import type { PhysicalMarkerController } from "./use-physical-markers";
import type { PhysicalMarkerDraft } from "./physical-marker-state";
import type { createPhysicalMarkerLayer } from "./physical-marker-layer";

/** Pointer picking needs no GPU renderer: keep the dependency small and testable. */
export type PhysicalPickingViewer = Pick<ReturnType<typeof createViewerScene>, "camera"> & {
  readonly renderer: Pick<T.WebGLRenderer, "domElement">;
  readonly navigation: { lock(value: boolean): void };
  readonly viewHelper: { handleClick(event: PointerEvent): boolean };
};
type Viewer = PhysicalPickingViewer;
type Layer = ReturnType<typeof createPhysicalMarkerLayer>;
export interface PhysicalPickingCurrent {
  readonly controller: PhysicalMarkerController;
  readonly preview: (candidate: MarkerSurfaceCandidate | null) => void;
  readonly constrain?: (candidate: MarkerSurfaceCandidate, snap: boolean) => MarkerSurfaceCandidate;
  readonly reference?: (candidate: MarkerSurfaceCandidate) => void;
}
type Current = { current: PhysicalPickingCurrent };
interface Drag {
  active: boolean;
  offset: T.Vector3;
}
function markerId(hit: T.Intersection | undefined): string | null {
  const data = hit?.object.userData as { markerSelectionKey?: string } | undefined;
  return data?.markerSelectionKey ?? null;
}
function sameFace(draft: PhysicalMarkerDraft, next: MarkerSurfaceCandidate): boolean {
  if (next.support.expressId !== draft.support?.expressId) return false;
  const old = draft.spatial.bimMarker;
  const normal = new T.Vector3(0, 0, 1).applyQuaternion(
    new T.Quaternion(old.rotation.x, old.rotation.y, old.rotation.z, old.rotation.w),
  );
  const nextNormal = new T.Vector3(0, 0, 1).applyQuaternion(
    new T.Quaternion(
      next.pose.rotation.x,
      next.pose.rotation.y,
      next.pose.rotation.z,
      next.pose.rotation.w,
    ),
  );
  const delta = new T.Vector3(
    next.pose.position.x - old.position.x,
    next.pose.position.y - old.position.y,
    next.pose.position.z - old.position.z,
  );
  return Math.abs(delta.dot(normal)) <= 0.0001 && normal.dot(nextNormal) > 0.9999;
}
function createRaycast(
  viewer: Viewer,
  model: T.Group,
  revision: ArModelRevision,
  layer: Layer,
  current: Current,
  drag: Drag,
) {
  const meshes = supportMeshes(model),
    ray = new T.Raycaster();
  const hit = (event: PointerEvent) => {
    const rect = viewer.renderer.domElement.getBoundingClientRect();
    model.updateWorldMatrix(true, true);
    ray.setFromCamera(
      new T.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((event.clientY - rect.top) / rect.height) * 2,
      ),
      viewer.camera,
    );
    const support = ray.intersectObjects(meshes, false)[0];
    const marker = ray.intersectObjects(layer.selectable(), false)[0];
    return {
      support,
      marker:
        marker && (!support || marker.distance <= support.distance + 0.001) ? marker : undefined,
    };
  };
  return {
    hit,
    candidate(event: PointerEvent, forceMove = false): MarkerSurfaceCandidate | null {
      const state = current.current.controller.state;
      if (!state.draft || state.busy) return null;
      const support = hit(event).support;
      if (!support) return null;
      const next = surfaceCandidate(
        support,
        model,
        revision,
        viewer.camera.position,
        markerRoll(state.draft.spatial.bimMarker),
      );
      if (!next) return null;
      if ((state.tool === "move" || drag.active || forceMove) && !sameFace(state.draft, next))
        return null;
      if (!drag.active && !forceMove) return next;
      const p = next.pose.position;
      return {
        ...next,
        pose: {
          ...next.pose,
          position: { x: p.x + drag.offset.x, y: p.y + drag.offset.y, z: p.z + drag.offset.z },
        },
      };
    },
  };
}
export function attachPhysicalPicking(
  viewer: Viewer,
  model: T.Group,
  revision: ArModelRevision,
  layer: Layer,
  current: Current,
) {
  const element = viewer.renderer.domElement;
  const drag: Drag = { active: false, offset: new T.Vector3() };
  const cast = createRaycast(viewer, model, revision, layer, current, drag);
  let down = { x: 0, y: 0 },
    last = 0;
  const move = (event: PointerEvent) => {
    if (performance.now() - last < 35) return;
    last = performance.now();
    if (current.current.controller.state.tool === "select" && !drag.active) return;
    const raw = cast.candidate(event);
    const next = raw && (current.current.constrain?.(raw, event.shiftKey) ?? raw);
    current.current.preview(next);
    element.style.cursor = next ? "crosshair" : "not-allowed";
  };
  const start = (event: PointerEvent) => {
    down = { x: event.clientX, y: event.clientY };
    const state = current.current.controller.state,
      draft = state.draft;
    if (event.button !== 0 || state.busy) return;
    if (current.current.reference) {
      event.stopImmediatePropagation();
    } else if (
      state.tool === "select" &&
      draft &&
      markerId(cast.hit(event).marker) === (draft.id ?? "draft")
    ) {
      drag.active = true;
      drag.offset.set(0, 0, 0);
      viewer.navigation.lock(true);
      element.setPointerCapture(event.pointerId);
      const at = cast.candidate(event);
      if (at)
        drag.offset.set(
          draft.spatial.bimMarker.position.x - at.pose.position.x,
          draft.spatial.bimMarker.position.y - at.pose.position.y,
          draft.spatial.bimMarker.position.z - at.pose.position.z,
        );
      event.stopImmediatePropagation();
    } else if (state.tool !== "select") {
      viewer.navigation.lock(true);
      event.stopImmediatePropagation();
    }
  };
  const end = finishPicking(viewer, drag, current, cast, () => down);
  const cancel = () => {
    drag.active = false;
    viewer.navigation.lock(false);
    clearPreview(current, element);
  };
  const key = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      cancel();
      current.current.controller.patch({ tool: "select" });
    }
  };
  return bindEvents(element, { start, move, end, cancel, key });
}
interface Handlers {
  readonly start: (e: PointerEvent) => void;
  readonly move: (e: PointerEvent) => void;
  readonly end: (e: PointerEvent) => void;
  readonly cancel: () => void;
  readonly key: (e: KeyboardEvent) => void;
}
function releaseDrag(viewer: Viewer, drag: Drag, event: PointerEvent): boolean {
  const active = drag.active;
  drag.active = false;
  viewer.navigation.lock(false);
  const element = viewer.renderer.domElement;
  if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
  return active;
}
function clearPreview(current: Current, element: HTMLElement) {
  current.current.preview(null);
  element.style.cursor = "grab";
}
function bindEvents(element: HTMLElement, h: Handlers) {
  element.addEventListener("pointerdown", h.start, true);
  element.addEventListener("pointermove", h.move);
  element.addEventListener("pointerup", h.end);
  element.addEventListener("pointercancel", h.cancel);
  element.addEventListener("pointerleave", h.cancel);
  window.addEventListener("keydown", h.key);
  return () => {
    h.cancel();
    element.removeEventListener("pointerdown", h.start, true);
    element.removeEventListener("pointermove", h.move);
    element.removeEventListener("pointerup", h.end);
    element.removeEventListener("pointercancel", h.cancel);
    element.removeEventListener("pointerleave", h.cancel);
    window.removeEventListener("keydown", h.key);
  };
}

function finishPicking(
  viewer: Viewer,
  drag: Drag,
  current: Current,
  cast: ReturnType<typeof createRaycast>,
  down: () => { x: number; y: number },
) {
  const element = viewer.renderer.domElement;
  return (event: PointerEvent) => {
    if (event.button !== 0) return;
    const wasDragging = releaseDrag(viewer, drag, event);
    const distance = Math.hypot(event.clientX - down().x, event.clientY - down().y);
    if (wasDragging && distance <= 4) {
      clearPreview(current, element);
      return;
    }
    if (!wasDragging && distance > 4) return;
    if (!wasDragging && viewer.viewHelper.handleClick(event)) return;
    commitPicking(current, cast, event, wasDragging, element);
  };
}

function commitPicking(
  current: Current,
  cast: ReturnType<typeof createRaycast>,
  event: PointerEvent,
  wasDragging: boolean,
  element: HTMLElement,
) {
  const controller = current.current.controller;
  if (current.current.reference) {
    const next = cast.candidate(event);
    if (next) current.current.reference(next);
    return;
  }
  if (wasDragging || controller.state.tool !== "select") {
    const next = cast.candidate(event, wasDragging);
    if (next) controller.place(current.current.constrain?.(next, event.shiftKey) ?? next);
    clearPreview(current, element);
  } else {
    const id = markerId(cast.hit(event).marker);
    if (id) controller.select(id);
  }
}
