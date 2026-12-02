import * as T from "three";
import { describe, expect, it } from "vitest";
import { createSnapper } from "./snapping";

function setup() {
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.z = 5;
  camera.updateMatrixWorld();
  const root = new T.Group();
  const box = new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.MeshBasicMaterial());
  box.position.x = 0.4;
  root.add(box);
  root.updateMatrixWorld(true);
  return { camera, root };
}

describe("accrochage aux repères visibles", () => {
  it("retourne le sommet en coordonnées monde avec sa transformation", () => {
    const { camera, root } = setup();
    const position = new T.Vector3(1.4, 1, 1).project(camera);
    const snap = createSnapper(root).find(
      camera,
      { width: 800, height: 800 },
      (position.x + 1) * 400,
      (1 - position.y) * 400,
    );
    expect(snap?.position.x).toBeCloseTo(1.4);
    expect(snap?.position.z).toBe(1);
  });
  it("rejette les sommets occultés et les clics hors du rayon écran", () => {
    const { camera, root } = setup();
    const position = new T.Vector3(1.4, 1, -1).project(camera);
    const snapper = createSnapper(root);
    expect(
      snapper.find(
        camera,
        { width: 800, height: 800 },
        (position.x + 1) * 400,
        (1 - position.y) * 400,
        1,
      ),
    ).toBeNull();
    expect(snapper.find(camera, { width: 800, height: 800 }, 400, 400)).toBeNull();
  });
  it("ignore les éléments cachés par leur groupe parent", () => {
    const { camera, root } = setup();
    root.visible = false;
    const position = new T.Vector3(1.4, 1, 1).project(camera);
    expect(
      createSnapper(root).find(
        camera,
        { width: 800, height: 800 },
        (position.x + 1) * 400,
        (1 - position.y) * 400,
      ),
    ).toBeNull();
  });
  it("propose l’intersection mur/sol absente des sommets d’origine", () => {
    const root = new T.Group();
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
    const wall = new T.Mesh(new T.BoxGeometry(1, 2, 0.1), material);
    wall.position.set(0.5, 0, -0.05);
    wall.userData = { expressId: 10 };
    const slab = new T.Mesh(new T.BoxGeometry(4, 0.2, 4), material);
    slab.position.y = 0.1;
    slab.userData = { expressId: 20 };
    root.add(wall, slab);
    const camera = new T.PerspectiveCamera(50, 1, 0.01, 100);
    camera.position.set(-2, 2, 3);
    camera.lookAt(0, 0.2, 0);
    camera.updateMatrixWorld();
    const corner = new T.Vector3(0, 0.2, 0).project(camera);
    const snap = createSnapper(root).find(
      camera,
      { width: 1000, height: 1000 },
      (corner.x + 1) * 500,
      (1 - corner.y) * 500,
      3,
    );
    expect(snap?.kind).toBe("intersection");
    expect(snap?.vertexIndex).toBe(-1);
    expect(snap?.otherExpressId).toBe(20);
    expect(snap?.position.distanceTo(new T.Vector3(0, 0.2, 0))).toBeLessThan(1e-6);
  });
});
