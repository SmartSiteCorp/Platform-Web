import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ViewHelper } from "three/examples/jsm/helpers/ViewHelper.js";
import type { ArReferencePoint } from "@smartsite/shared";

export function createViewerScene(host: HTMLDivElement, model: T.Group | null) {
  const styles = getComputedStyle(document.documentElement);
  const color = (name: string, fallback: string) => {
    const value = styles.getPropertyValue(name).trim();
    return value ? `hsl(${value.split(/\s+/).join(", ")})` : fallback;
  };
  const scene = new T.Scene();
  scene.background = new T.Color(color("--muted", "#e8e8e8"));
  const camera = new T.PerspectiveCamera(45, 1, 0.01, 100000);
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.autoClear = false;
  renderer.domElement.setAttribute("aria-label", "Maquette IFC 3D avec gizmo XYZ");
  host.appendChild(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  const viewHelper = new ViewHelper(camera, renderer.domElement);
  configureViewHelper(viewHelper);
  scene.add(new T.HemisphereLight(0xffffff, 0x71809a, 3));
  const light = new T.DirectionalLight(0xffffff, 2);
  light.position.set(5, 10, 3);
  scene.add(light);
  const grid = new T.GridHelper(40, 40, 0x8c969f, 0xc3c8ce);
  scene.add(grid);
  camera.position.set(8, 6, 8);
  if (model) frameModel(model, scene, camera, controls, grid);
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
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight);
  });
  resize.observe(host);
  const clock = new T.Clock();
  let frame = 0;
  const tick = () => {
    const delta = clock.getDelta();
    controls.enabled = !viewHelper.animating;
    if (viewHelper.animating) viewHelper.update(delta);
    else controls.update();
    renderer.clear();
    renderer.render(scene, camera);
    viewHelper.render(renderer);
    frame = requestAnimationFrame(tick);
  };
  tick();
  return {
    camera,
    controls,
    renderer,
    hover,
    markers,
    viewHelper,
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      viewHelper.dispose();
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

function configureViewHelper(viewHelper: ViewHelper): void {
  viewHelper.setLabels("X", "Y", "Z");
  const negativeAxes = [
    ["negX", "#ff4466"],
    ["negY", "#88ff44"],
    ["negZ", "#4488ff"],
  ] as const;
  const originalMaterial = viewHelper.children.find(
    (child): child is T.Sprite => child instanceof T.Sprite && child.userData.type === "negX",
  )?.material;

  if (!originalMaterial) {
    throw new Error("Les axes négatifs du gizmo ne peuvent pas être configurés.");
  }

  for (const [axis, color] of negativeAxes) {
    const sprite = viewHelper.children.find(
      (child): child is T.Sprite => child instanceof T.Sprite && child.userData.type === axis,
    );

    if (!sprite) {
      throw new Error(`L'axe négatif ${axis} du gizmo est introuvable.`);
    }

    const material = originalMaterial.clone();
    material.map = createAxisTexture(color);
    material.color.set("#ffffff");
    material.opacity = 1;
    sprite.material = material;
  }

  originalMaterial.map?.dispose();
  originalMaterial.dispose();
}

function createAxisTexture(color: string): T.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("La texture des axes du gizmo ne peut pas être créée.");
  }

  context.fillStyle = color;
  context.beginPath();
  context.arc(32, 32, 14, 0, Math.PI * 2);
  context.fill();
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function frameModel(
  model: T.Group,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  controls: OrbitControls,
  grid: T.GridHelper,
) {
  scene.add(model);
  const box = new T.Box3().setFromObject(model);
  const center = box.getCenter(new T.Vector3());
  const extent = Math.max(...box.getSize(new T.Vector3()).toArray(), 1);
  controls.target.copy(center);
  camera.position.copy(center).add(new T.Vector3(1, 0.7, 1).multiplyScalar(extent * 1.3));
  camera.far = Math.max(extent * 100, 1000);
  camera.updateProjectionMatrix();
  grid.position.set(center.x, box.min.y - 0.01, center.z);
  grid.scale.setScalar(Math.max(extent / 20, 1));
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
