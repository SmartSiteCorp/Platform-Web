import {
  defaultArCalibration,
  type ArCalibration,
  type ArModel,
  type ArReferencePoint,
  type ArSavedConfiguration,
  type IfcImportMetadata,
} from "@smartsite/shared";
import type { Group } from "three";
import type { ArPreparationClient } from "@/lib/ar-preparation";
import { disposeIfc, loadIfc } from "./ifc-loader";
import { ifcFileHash } from "./ifc-file-hash";

export interface ArWorkspaceState {
  models: ArModel[];
  model: ArModel | null;
  group: Group | null;
  matrix: number[];
  ifcMetadata: IfcImportMetadata | null;
  ifcHash: string | null;
  points: ArReferencePoint[];
  calibration: ArCalibration;
  configurations: ArSavedConfiguration[];
  name: string;
  busy: boolean;
  dirty: boolean;
  selecting: boolean;
  error: string;
  message: string;
}

export const initialWorkspace: ArWorkspaceState = {
  models: [],
  model: null,
  group: null,
  matrix: [],
  ifcMetadata: null,
  ifcHash: null,
  points: [],
  calibration: defaultArCalibration(),
  configurations: [],
  name: "Recalage principal",
  busy: true,
  dirty: false,
  selecting: true,
  error: "",
  message: "Chargement de la bibliothèque…",
};

export async function openArModel(
  client: ArPreparationClient,
  model: ArModel,
): Promise<Partial<ArWorkspaceState>> {
  const [bytes, configurations] = await Promise.all([
    client.file(model.id),
    client.configurations(model.id),
  ]);
  const loaded = await loadIfc(bytes);
  const ifcHash = await ifcFileHash(bytes).catch(() => null);
  return {
    model,
    group: loaded.group,
    matrix: loaded.matrix,
    ifcMetadata: loaded.metadata,
    ifcHash,
    configurations,
    points: [],
    calibration: defaultArCalibration(),
    name: "Recalage principal",
    dirty: false,
    message: "Modèle prêt. Sélectionnez les repères A, B puis C.",
  };
}

export function disposeWorkspaceResult(result: Partial<ArWorkspaceState>) {
  if (result.group) disposeIfc(result.group);
}

export function confirmDiscard(dirty: boolean) {
  return !dirty || window.confirm("Abandonner les modifications AR non enregistrées ?");
}
