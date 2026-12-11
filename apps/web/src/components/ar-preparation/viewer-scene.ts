import * as T from "three";
import { createViewerNavigation } from "./viewer-navigation";
import type { ArReferencePoint } from "@smartsite/shared";

export function createViewerScene(host: HTMLDivElement, model: T.Group | null) {
  const styles = getComputedStyle(document.documentElement);
  const color = (name: string, fallback: string) => {
    const value = styles.getPropertyValue(name).trim();
    return value ? `hsl(${value.split(/\s+/).join(", ")})` : fallback;
  };
  const scene = new T.Scene();
  scene.background = new T.Color(color("--muted", "#e8e8e8"));
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.autoClear = false;
  renderer.domElement.setAttribute("aria-label", "Maquette IFC 3D avec gizmo XYZ");
  host.appendChild(renderer.domElement);
  scene.add(new T.HemisphereLight(0xffffff, 0x71809a, 3));
  const light = new T.DirectionalLight(0xffffff, 2);
  light.position.set(5, 10, 3);
  scene.add(light);
  const grid = new T.GridHelper(40, 40, 0x8c969f, 0xc3c8ce);
  scene.add(grid);
  const navigation = createViewerNavigation(renderer, model, scene, grid);
  const markers = new T.Group();
  scene.add(markers);
  const hover = new T.Mesh(
    new T.SphereGeometry(1, 12, 12),
    new T.MeshBasicMaterial({ color: color("--primary", "#f59e0b"), depthTest: false }),
  );
  hover.visible = false;
  hover.renderOrder = 100;
  scene.add(hover);
  const resize = new ResizeObserver(() => {
    if (!host.clientWidth || !host.clientHeight) return;
    navigation.resize(host.clientWidth, host.clientHeight);
    renderer.setSize(host.clientWidth, host.clientHeight);
  });
  resize.observe(host);
  const clock = new T.Clock();
  let frame = 0;
  const tick = () => {
    const delta = clock.getDelta();
    navigation.step(delta);
    renderer.clear();
    renderer.render(scene, navigation.camera);
    navigation.viewHelper.render(renderer);
    frame = requestAnimationFrame(tick);
  };
  tick();
  return {
    get camera() {
      return navigation.camera;
    },
    controls: navigation.controls,
    renderer,
    hover,
    markers,
    get viewHelper() {
      return navigation.viewHelper;
    },
    scene,
    navigation,
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      navigation.dispose();
      clearMarkers(markers);
      grid.geometry.dispose();
      (grid.material as T.Material).dispose();
      hover.geometry.dispose();
      hover.material.dispose();
      if (model) scene.remove(model);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export function clearMarkers(group: T.Group) {
  for (const object of group.children) {
    if (object instanceof T.Sprite) {
      object.material.map?.dispose();
      object.material.dispose();
    }
  }
  group.clear();
}

export function updateMarkers(group: T.Group, points: ArReferencePoint[]) {
  clearMarkers(group);
  for (const point of points) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) continue;
    context.fillStyle = "#f59e0b";
    context.beginPath();
    context.arc(64, 64, 50, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#171717";
    context.font = "bold 64px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(point.label, 64, 68);
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: new T.CanvasTexture(canvas),
        depthTest: false,
        sizeAttenuation: false,
      }),
    );
    sprite.scale.set(0.055, 0.055, 1);
    sprite.position.set(point.position.x, point.position.y, point.position.z);
    sprite.renderOrder = 101;
    group.add(sprite);
  }
}
