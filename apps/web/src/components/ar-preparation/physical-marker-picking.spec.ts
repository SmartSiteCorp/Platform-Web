import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { attachPhysicalPicking, type PhysicalPickingViewer } from "./physical-marker-picking";
import { createPhysicalMarkerLayer, physicalRenderItems } from "./physical-marker-layer";
import { initialPhysicalState, newPhysicalDraft, placementDraft } from "./physical-marker-state";
import { markerFixture } from "./marker-test-fixtures";
import { installMarkerCanvas } from "./marker-test-canvas";
import type { PhysicalMarkerController } from "./use-physical-markers";
import type { MarkerSurfaceCandidate } from "./marker-surface";

function pointerFixture(
  options: {
    readonly blocked?: boolean;
    readonly unsaved?: boolean;
    readonly placing?: boolean;
  } = {},
) {
  installMarkerCanvas();
  vi.spyOn(performance, "now").mockReturnValue(100);
  const f = markerFixture();
  const { element, camera, viewer } = pointerView();
  const draft = options.placing
    ? newPhysicalDraft(f.revision, "qr", 0)
    : placementDraft(f.placement);
  const controller = {
    state: {
      ...initialPhysicalState,
      revision: f.revision,
      busy: false,
      tool: options.placing ? ("place" as const) : ("select" as const),
      draft: options.unsaved ? { ...draft, id: null, markerId: null } : draft,
    },
    patch: vi.fn(),
    edit: vi.fn(),
    add: vi.fn(),
    select: vi.fn(),
    place: vi.fn<(candidate: MarkerSurfaceCandidate) => void>(),
    save: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    reload: vi.fn(() => Promise.resolve()),
  } satisfies PhysicalMarkerController;
  const preview = vi.fn<(candidate: MarkerSurfaceCandidate | null) => void>();
  const layer = createPhysicalMarkerLayer(new T.Scene(), f.model, f.revision);
  layer.update(
    physicalRenderItems([], controller.state.draft, false, false),
    f.placement.id,
    false,
  );
  if (options.blocked) {
    const blocker = new T.Mesh(new T.PlaneGeometry(3, 3), new T.MeshBasicMaterial());
    blocker.position.z = 1;
    blocker.userData.expressId = 99;
    f.model.add(blocker);
  }
  const detach = attachPhysicalPicking(viewer, f.model, f.revision, layer, {
    current: { controller, preview },
  });
  const pointer = (type: string, x: number, y: number) => {
    const projected = new T.Vector3(x, y, 0).project(camera);
    const event = new MouseEvent(type, {
      bubbles: true,
      button: 0,
      clientX: (projected.x + 1) * 400,
      clientY: (1 - projected.y) * 300,
    });
    Object.defineProperty(event, "pointerId", { value: 1 });
    element.dispatchEvent(event);
  };
  return {
    ...f,
    controller,
    preview,
    pointer,
    cleanup: () => {
      detach();
      layer.dispose();
    },
  };
}
afterEach(() => {
  vi.restoreAllMocks();
});

it.each([false, true])(
  "keeps the grab offset, including unsaved draft=%s, committing only on release",
  (unsaved) => {
    const f = pointerFixture({ unsaved }),
      before = JSON.stringify(f.controller.state.draft.spatial);
    f.pointer("pointerdown", 0.05, 0);
    f.pointer("pointermove", 0.25, 0.1);
    expect(f.controller.place).not.toHaveBeenCalled();
    expect(JSON.stringify(f.controller.state.draft.spatial)).toBe(before);
    f.pointer("pointerup", 0.25, 0.1);
    const pose = f.controller.place.mock.calls[0]?.[0].pose;
    expect(pose?.position.x).toBeCloseTo(0.2, 10);
    expect(pose?.position.y).toBeCloseTo(0.1, 10);
    expect(pose?.position.z).toBeCloseTo(0, 10);
    f.cleanup();
  },
);

it("does not dirty or move the marker on a simple click, and cancels previews on Escape", () => {
  const f = pointerFixture();
  f.pointer("pointerdown", 0.05, 0);
  f.pointer("pointerup", 0.05, 0);
  expect(f.controller.place).not.toHaveBeenCalled();
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  expect(f.controller.patch).toHaveBeenCalledWith({ tool: "select" });
  f.cleanup();
});

it("does not select a marker hidden behind another surface", () => {
  const f = pointerFixture({ blocked: true });
  f.pointer("pointerdown", 0, 0);
  f.pointer("pointerup", 0, 0);
  expect(f.controller.select).not.toHaveBeenCalled();
  expect(f.controller.place).not.toHaveBeenCalled();
  f.cleanup();
});

it("previews a new marker before committing the position on click", () => {
  const f = pointerFixture({ placing: true });
  f.pointer("pointermove", 0.5, 0);
  expect(f.preview.mock.calls[0]?.[0]?.pose.position.x).toBeCloseTo(0.5, 10);
  expect(f.controller.place).not.toHaveBeenCalled();
  expect(f.controller.state.draft.positioned).toBe(false);
  f.pointer("pointerdown", 0.5, 0);
  f.pointer("pointerup", 0.5, 0);
  expect(f.controller.place).toHaveBeenCalledOnce();
  f.cleanup();
});

function pointerView() {
  const element = document.createElement("canvas");
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 800,
    bottom: 600,
    width: 800,
    height: 600,
    toJSON: () => ({}),
  });
  let captured = false;
  element.setPointerCapture = () => {
    captured = true;
  };
  element.releasePointerCapture = () => {
    captured = false;
  };
  element.hasPointerCapture = () => captured;
  const camera = new T.PerspectiveCamera(45, 800 / 600, 0.01, 1000);
  camera.position.z = 5;
  camera.updateMatrixWorld(true);
  const viewer = {
    camera,
    renderer: { domElement: element },
    navigation: { lock: vi.fn() },
    viewHelper: { handleClick: () => false },
  } satisfies PhysicalPickingViewer;

  return { element, camera, viewer };
}
