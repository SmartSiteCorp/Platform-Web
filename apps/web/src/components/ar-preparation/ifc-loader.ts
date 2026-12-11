import * as T from "three";
import { IfcAPI, type PlacedGeometry } from "web-ifc";
import { readIfcImportMetadata } from "@smartsite/shared/ifc";
import type { IfcImportMetadata } from "@smartsite/shared";

export async function loadIfc(bytes: Uint8Array, wasmPath = "/ifc/") {
  const api = new IfcAPI();
  api.SetWasmPath(wasmPath, true);
  const group = new T.Group();
  let modelId: number | undefined;
  try {
    await api.Init();
    modelId = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true });
    if (modelId < 0) throw new Error("Le fichier IFC ne peut pas être lu.");
    const id = modelId;
    api.StreamAllMeshes(id, (flat) => {
      for (let index = 0; index < flat.geometries.size(); index++) {
        const mesh = createIfcMesh(api, id, flat.geometries.get(index));
        mesh.userData = { expressId: flat.expressID };
        group.add(mesh);
      }
    });
    if (!group.children.length) throw new Error("Aucune géométrie affichable dans cet IFC.");
    const physical = physicalMetadata(api, id, group);
    return { group, matrix: api.GetCoordinationMatrix(id), ...physical };
  } catch (error) {
    disposeIfc(group);
    throw error;
  } finally {
    if (modelId !== undefined && modelId >= 0) api.CloseModel(modelId);
    api.Dispose();
  }
}

function physicalMetadata(api: IfcAPI, id: number, group: T.Group) {
  let metadata: IfcImportMetadata | null = null;
  let metadataError: string | null = null;
  try {
    metadata = readIfcImportMetadata(
      api,
      id,
      group.children.map((mesh) => Number(mesh.userData.expressId)),
    );
    const supports = new Map(metadata.supports.map((support) => [support.expressId, support]));
    for (const mesh of group.children)
      mesh.userData.support = supports.get(Number(mesh.userData.expressId));
  } catch (error) {
    // Keep historical A/B/C geometry usable even if physical preparation cannot be validated.
    metadataError = error instanceof Error ? error.message : "Métadonnées IFC indisponibles.";
  }
  return { metadata, metadataError };
}

function createIfcMesh(api: IfcAPI, modelId: number, placed: PlacedGeometry) {
  const source = api.GetGeometry(modelId, placed.geometryExpressID);
  try {
    const vertices = new Float32Array(
      api.GetVertexArray(source.GetVertexData(), source.GetVertexDataSize()),
    );
    const indices = new Uint32Array(
      api.GetIndexArray(source.GetIndexData(), source.GetIndexDataSize()),
    );
    const buffer = new T.InterleavedBuffer(vertices, 6);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute("normal", new T.InterleavedBufferAttribute(buffer, 3, 3));
    geometry.setIndex(new T.BufferAttribute(indices, 1));
    const color = placed.color;
    const material = new T.MeshStandardMaterial({
      color: new T.Color(color.x, color.y, color.z),
      side: T.DoubleSide,
      roughness: 0.8,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.applyMatrix4(new T.Matrix4().fromArray(placed.flatTransformation));
    return mesh;
  } finally {
    source.delete();
  }
}

export function disposeIfc(group: T.Object3D) {
  group.traverse((object) => {
    if (object instanceof T.Mesh) {
      (object as T.Mesh).geometry.dispose();
      const materials = (
        Array.isArray(object.material) ? object.material : [object.material]
      ) as T.Material[];
      for (const material of materials) material.dispose();
    }
  });
}
