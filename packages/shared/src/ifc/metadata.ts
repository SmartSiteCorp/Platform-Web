import {
  IFCBUILDINGSTOREY,
  IFCPROJECT,
  IFCRELCONTAINEDINSPATIALSTRUCTURE,
  IFCRELAGGREGATES,
  type IfcAPI,
} from "web-ifc";
import { arMatrixToPose, arPoseToMatrix } from "../ar-spatial-matrix.js";
import type {
  IfcImportMetadata,
  IfcLevelMetadata,
  IfcSupportMetadata,
} from "../ar-marker-persistence.js";

interface IfcReference {
  value: number;
}
interface IfcValue {
  value: string | number;
}
interface IfcLine {
  type: number;
  GlobalId?: IfcValue | null;
  Name?: IfcValue | null;
  Elevation?: IfcValue | null;
  UnitsInContext?: IfcReference;
  Units?: IfcReference[];
  UnitType?: IfcValue;
  Prefix?: IfcValue | null;
  ConversionFactor?: IfcReference;
  ValueComponent?: IfcValue;
  UnitComponent?: IfcReference;
  RelatedElements?: IfcReference[];
  RelatingStructure?: IfcReference;
  RelatedObjects?: IfcReference[];
  RelatingObject?: IfcReference;
}

function line(api: IfcAPI, model: number, id: number): IfcLine {
  return api.GetLine(model, id) as IfcLine;
}

function ids(api: IfcAPI, model: number, type: number): number[] {
  const vector = api.GetLineIDsWithType(model, type);
  return Array.from({ length: vector.size() }, (_, i) => vector.get(i));
}

function text(value: IfcValue | null | undefined): string | null {
  return typeof value?.value === "string" ? value.value : null;
}

function unitScale(api: IfcAPI, model: number, id: number, visited = new Set<number>()): number {
  if (visited.has(id)) throw new Error("Cycle dans les unités IFC.");
  visited.add(id);
  const unit = line(api, model, id);
  if (unit.ConversionFactor) {
    const factor = line(api, model, unit.ConversionFactor.value);
    if (typeof factor.ValueComponent?.value !== "number" || !factor.UnitComponent)
      throw new Error("Unité de conversion IFC invalide.");
    return factor.ValueComponent.value * unitScale(api, model, factor.UnitComponent.value, visited);
  }
  if (text(unit.Name) !== "METRE") throw new Error("Unité de longueur IFC non prise en charge.");
  const prefixes: Record<string, number> = {
    EXA: 1e18,
    PETA: 1e15,
    TERA: 1e12,
    GIGA: 1e9,
    MEGA: 1e6,
    KILO: 1e3,
    HECTO: 1e2,
    DECA: 1e1,
    DECI: 1e-1,
    CENTI: 1e-2,
    MILLI: 1e-3,
    MICRO: 1e-6,
    NANO: 1e-9,
    PICO: 1e-12,
    FEMTO: 1e-15,
    ATTO: 1e-18,
  };
  const prefix = text(unit.Prefix);
  const scale = prefix === null ? 1 : prefixes[prefix];
  if (scale === undefined) throw new Error("Préfixe SI IFC non pris en charge.");
  return scale;
}

function metersPerUnit(api: IfcAPI, model: number): number {
  const projectId = ids(api, model, IFCPROJECT)[0];
  if (projectId === undefined) throw new Error("Projet IFC manquant.");
  const assignment = line(api, model, projectId).UnitsInContext;
  if (!assignment) throw new Error("Unités du projet IFC manquantes.");
  const units = line(api, model, assignment.value).Units ?? [];
  const length = units.find((unit) => text(line(api, model, unit.value).UnitType) === "LENGTHUNIT");
  if (!length) throw new Error("Unité de longueur IFC manquante.");
  const scale = unitScale(api, model, length.value);
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("Échelle IFC invalide.");
  return scale;
}

function spatialParents(api: IfcAPI, model: number): Map<number, number> {
  const parents = new Map<number, number>();
  for (const id of ids(api, model, IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
    const relation = line(api, model, id);
    const parent = relation.RelatingStructure?.value;
    if (parent !== undefined)
      for (const child of relation.RelatedElements ?? []) parents.set(child.value, parent);
  }
  for (const id of ids(api, model, IFCRELAGGREGATES)) {
    const relation = line(api, model, id);
    const parent = relation.RelatingObject?.value;
    if (parent !== undefined)
      for (const child of relation.RelatedObjects ?? [])
        if (!parents.has(child.value)) parents.set(child.value, parent);
  }
  return parents;
}

function levelFor(
  api: IfcAPI,
  model: number,
  id: number,
  parents: Map<number, number>,
  scale: number,
): IfcLevelMetadata | null {
  const visited = new Set<number>();
  let current: number | undefined = id;
  while (current !== undefined && !visited.has(current)) {
    visited.add(current);
    const entity = line(api, model, current);
    if (entity.type === IFCBUILDINGSTOREY) {
      const elevation = entity.Elevation?.value;
      return {
        expressId: current,
        globalId: text(entity.GlobalId),
        name: text(entity.Name),
        elevationMeters:
          typeof elevation === "number" && Number.isFinite(elevation) ? elevation * scale : null,
      };
    }
    current = parents.get(current);
  }
  return null;
}

/** Call AFTER geometry streaming, BEFORE closing the IFC. No camera/root transform is read. */
export function readIfcImportMetadata(
  api: IfcAPI,
  model: number,
  meshExpressIds: Iterable<number>,
): IfcImportMetadata {
  const scale = metersPerUnit(api, model);
  const parents = spatialParents(api, model);
  const supports: IfcSupportMetadata[] = [...new Set(meshExpressIds)]
    .sort((a, b) => a - b)
    .map((id) => {
      const entity = line(api, model, id);
      return {
        expressId: id,
        globalId: text(entity.GlobalId),
        ifcClass: api.GetNameFromTypeCode(entity.type),
        name: text(entity.Name),
        level: levelFor(api, model, id, parents, scale),
      };
    });
  const bimToViewer = arMatrixToPose(api.GetCoordinationMatrix(model));
  return {
    importer: "web-ifc@0.0.77",
    ifcSchema: api.GetModelSchema(model),
    metersPerSourceUnit: scale,
    canonicalFrame: "ifc-world-y-up-v1",
    bimToViewer,
    bimToViewerMatrix: arPoseToMatrix(bimToViewer),
    supports,
  };
}
