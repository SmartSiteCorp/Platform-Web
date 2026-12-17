import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { createViewerNavigation } from "./viewer-navigation";
import { markerFixture } from "./marker-test-fixtures";
import { installMarkerCanvas } from "./marker-test-canvas";

afterEach(() => {
  vi.restoreAllMocks();
});
it("switches to a real orthographic camera facing the print and restores the perspective camera", () => {
  installMarkerCanvas();
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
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
  const renderer = { domElement: canvas } as T.WebGLRenderer;
  const f = markerFixture(),
    scene = new T.Scene(),
    nav = createViewerNavigation(renderer, f.model, scene, new T.GridHelper());
  const perspective = nav.camera,
    before = f.model.matrix.clone();
  nav.face(new T.Vector3(), new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0), 1.2);
  expect(nav.camera).toBeInstanceOf(T.OrthographicCamera);
  expect(nav.camera.getWorldDirection(new T.Vector3()).z).toBeCloseTo(-1);
  expect(nav.controls.enableRotate).toBe(false);
  expect(f.model.matrix).toEqual(before);
  nav.perspective();
  expect(nav.camera).toBe(perspective);
  expect(nav.controls.enableRotate).toBe(true);
  nav.dispose();
});
