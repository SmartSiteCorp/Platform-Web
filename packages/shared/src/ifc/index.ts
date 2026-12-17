import { IfcAPI } from "web-ifc";
import { readIfcImportMetadata } from "./metadata.js";
export { readIfcImportMetadata } from "./metadata.js";

/** Node defaults resolve the installed WASM; browsers must supply their local WASM path. */
export async function inspectIfc(bytes: Uint8Array, wasmPath?: string) {
  const api = new IfcAPI();
  if (wasmPath) api.SetWasmPath(wasmPath, true);
  let id: number | undefined;
  try {
    await api.Init();
    id = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true });
    if (id < 0) throw new Error("Fichier IFC illisible.");
    const meshIds = new Set<number>();
    api.StreamAllMeshes(id, (mesh) => {
      meshIds.add(mesh.expressID);
    });
    if (!meshIds.size) throw new Error("Aucun support géométrique IFC.");
    return readIfcImportMetadata(api, id, meshIds);
  } finally {
    if (id !== undefined && id >= 0) api.CloseModel(id);
    api.Dispose();
  }
}
