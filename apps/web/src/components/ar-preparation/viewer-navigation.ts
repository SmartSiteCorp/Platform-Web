import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ViewHelper } from "three/examples/jsm/helpers/ViewHelper.js";

export function createViewerNavigation(
  renderer: T.WebGLRenderer,
  model: T.Group | null,
  scene: T.Scene,
  grid: T.GridHelper,
) {
  const perspective = new T.PerspectiveCamera(45, 1, 0.01, 100000);
  perspective.position.set(8, 6, 8);
  let camera: T.PerspectiveCamera | T.OrthographicCamera = perspective;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  if (model) frameModel(model, scene, perspective, controls, grid);
  let helper = orientationHelper(camera, renderer.domElement);
  let locked = false,
    span = 10;
  const previousTarget = controls.target.clone();
  const resize = (width: number, height: number) => {
    resizeCamera(camera, span, width / height);
  };
  const activate = (next: T.PerspectiveCamera | T.OrthographicCamera) => {
    helper.dispose();
    camera = next;
    controls.object = camera;
    helper = orientationHelper(camera, renderer.domElement);
    const bounds = renderer.domElement.getBoundingClientRect();
    resize(Math.max(bounds.width, 1), Math.max(bounds.height, 1));
    controls.update();
  };
  return {
    get camera() {
      return camera;
    },
    get viewHelper() {
      return helper;
    },
    controls,
    resize,
    lock(value: boolean) {
      locked = value;
      controls.enabled = !value;
    },
    step(delta: number) {
      controls.enabled = !helper.animating && !locked;
      helper.center.copy(controls.target);
      if (helper.animating) helper.update(delta);
      else if (!locked) controls.update();
    },
    face(center: T.Vector3, normal: T.Vector3, up: T.Vector3, extent: number) {
      if (camera === perspective) previousTarget.copy(controls.target);
      span = Math.max(extent, 0.5);
      const ortho = new T.OrthographicCamera(
        -span,
        span,
        span,
        -span,
        0.01,
        Math.max(span * 20, 1000),
      );
      ortho.position.copy(center).addScaledVector(normal, Math.max(span * 0.75, 0.25));
      ortho.up.copy(up);
      ortho.lookAt(center);
      controls.target.copy(center);
      controls.enableRotate = false;
      activate(ortho);
    },
    perspective() {
      controls.enableRotate = true;
      controls.target.copy(previousTarget);
      activate(perspective);
    },
    dispose() {
      controls.dispose();
      helper.dispose();
    },
  };
}

function resizeCamera(
  camera: T.PerspectiveCamera | T.OrthographicCamera,
  span: number,
  aspect: number,
) {
  if (camera instanceof T.PerspectiveCamera) camera.aspect = aspect;
  else {
    camera.left = (-span * aspect) / 2;
    camera.right = (span * aspect) / 2;
    camera.top = span / 2;
    camera.bottom = -span / 2;
  }
  camera.updateProjectionMatrix();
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

function orientationHelper(
  camera: T.PerspectiveCamera | T.OrthographicCamera,
  element: HTMLElement,
) {
  const helper = new ViewHelper(camera, element);
  helper.setLabels("X", "Y", "Z");
  const original = helper.children.find(
    (child): child is T.Sprite => child instanceof T.Sprite && child.userData.type === "negX",
  )?.material;
  if (!original) throw new Error("Les axes du gizmo sont indisponibles.");
  for (const [axis, color] of [
    ["negX", "#ff4466"],
    ["negY", "#88ff44"],
    ["negZ", "#4488ff"],
  ]) {
    const sprite = helper.children.find(
      (child): child is T.Sprite => child instanceof T.Sprite && child.userData.type === axis,
    );
    if (!sprite || !color) throw new Error("Axe du gizmo indisponible.");
    const material = original.clone();
    material.map = axisTexture(color);
    material.color.set("#ffffff");
    material.opacity = 1;
    sprite.material = material;
  }
  original.map?.dispose();
  original.dispose();
  return helper;
}
function axisTexture(color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Texture des axes indisponible.");
  context.fillStyle = color;
  context.beginPath();
  context.arc(32, 32, 14, 0, Math.PI * 2);
  context.fill();
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
