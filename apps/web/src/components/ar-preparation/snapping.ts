import * as T from "three";

export interface Snap {
  position: T.Vector3;
  object: T.Mesh;
  vertexIndex: number;
  kind: "vertex" | "intersection";
  otherExpressId?: number;
  distancePixels: number;
}
type Candidate = Omit<Snap, "distancePixels">;
type Viewport = { width: number; height: number };

export function expressId(mesh: T.Mesh): number {
  return (mesh.userData as { expressId?: number }).expressId ?? 0;
}

function buildCandidates(meshes: T.Mesh[]) {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  const add = (candidate: Candidate) => {
    const p = candidate.position;
    const key = [p.x, p.y, p.z].map((n) => Math.round(n * 1e6)).join(",");
    if (!seen.has(key)) {
      seen.add(key);
      candidates.push(candidate);
    }
  };
  for (const mesh of meshes) {
    const positions = mesh.geometry.getAttribute("position");
    for (let index = 0; index < positions.count; index++) {
      add({
        position: new T.Vector3()
          .fromBufferAttribute(positions, index)
          .applyMatrix4(mesh.matrixWorld),
        object: mesh,
        vertexIndex: index,
        kind: "vertex",
      });
    }
  }
  addIntersections(meshes, add);
  return candidates;
}

function addIntersections(meshes: T.Mesh[], add: (candidate: Candidate) => void) {
  const bounds = new Map(meshes.map((mesh) => [mesh, new T.Box3().setFromObject(mesh)]));
  const ray = new T.Raycaster();
  const a = new T.Vector3(),
    b = new T.Vector3(),
    direction = new T.Vector3();
  const segment = new T.Box3();
  for (const mesh of meshes) {
    const edges = new T.EdgesGeometry(mesh.geometry, 15);
    const positions = edges.getAttribute("position");
    for (let index = 0; index < positions.count; index += 2) {
      a.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(positions, index + 1).applyMatrix4(mesh.matrixWorld);
      const length = direction.subVectors(b, a).length();
      if (length < 1e-8) continue;
      direction.divideScalar(length);
      segment.setFromPoints([a, b]).expandByScalar(1e-6);
      ray.set(a, direction);
      ray.near = 0;
      ray.far = length;
      for (const other of meshes) {
        const box = bounds.get(other);
        if (other === mesh || !box || !segment.intersectsBox(box)) continue;
        for (const hit of ray.intersectObject(other, false)) {
          if (hit.distance < 1e-6 || hit.distance > length - 1e-6) continue;
          add({
            position: hit.point.clone(),
            object: mesh,
            vertexIndex: -1,
            kind: "intersection",
            otherExpressId: expressId(other),
          });
        }
      }
    }
    edges.dispose();
  }
}

export function createSnapper(root: T.Object3D) {
  root.updateMatrixWorld(true);
  const meshes: T.Mesh[] = [];
  root.traverseVisible((object) => {
    if (object instanceof T.Mesh) {
      const mesh = object as T.Mesh;
      if (mesh.geometry.getAttribute("position")) meshes.push(mesh);
    }
  });
  const candidates = buildCandidates(meshes);
  return {
    find: (camera: T.Camera, rect: Viewport, x: number, y: number, radius = 20) =>
      findCandidate(candidates, meshes, camera, rect, x, y, radius),
  };
}

function findCandidate(
  candidates: Candidate[],
  meshes: T.Mesh[],
  camera: T.Camera,
  rect: Viewport,
  x: number,
  y: number,
  radius: number,
): Snap | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  camera.updateMatrixWorld(true);
  let best: Snap | null = null;
  const ray = new T.Raycaster();
  const projected = new T.Vector3();
  for (const candidate of candidates) {
    projected.copy(candidate.position).project(camera);
    if (projected.z < -1 || projected.z > 1) continue;
    const distance = Math.hypot(
      ((projected.x + 1) * rect.width) / 2 - x,
      ((1 - projected.y) * rect.height) / 2 - y,
    );
    if (distance > radius || (best && distance >= best.distancePixels)) continue;
    ray.setFromCamera(new T.Vector2(projected.x, projected.y), camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    const depth = ray.ray.origin.distanceTo(candidate.position);
    if (hit && hit.distance < depth - Math.max(0.002, depth * 0.00001)) continue;
    best = { ...candidate, distancePixels: distance };
  }
  return best;
}
