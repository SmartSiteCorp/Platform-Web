"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  validateArPoints,
  validateArCalibration,
  defaultArCalibration,
  type ArReferencePoint,
  type ArSavedConfiguration,
  type ArModel,
} from "@smartsite/shared";
import type { ArPreparationClient } from "@/lib/ar-preparation";
import { disposeIfc } from "./ifc-loader";
import {
  confirmDiscard,
  disposeWorkspaceResult,
  initialWorkspace,
  openArModel,
  type ArWorkspaceState,
} from "./ar-workspace-state";

export function useArWorkspace(client: ArPreparationClient) {
  const [state, setState] = useState(initialWorkspace);
  const mounted = useRef(false);
  const working = useRef(false);
  const patch = useCallback((update: Partial<ArWorkspaceState>) => {
    setState((previous) => ({ ...previous, ...update }));
  }, []);
  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    client
      .listModels()
      .then((models) => {
        if (!cancelled)
          patch({
            models,
            busy: false,
            message: "Importez un IFC ou ouvrez une maquette du chantier.",
          });
      })
      // Promise rejections can contain any value; narrow before reading their message.
      // eslint-disable-next-line no-restricted-syntax
      .catch((error: unknown) => {
        if (!cancelled)
          patch({
            error: error instanceof Error ? error.message : "La bibliothèque est indisponible.",
            busy: false,
            message: "",
          });
      });
    return () => {
      cancelled = true;
      mounted.current = false;
    };
  }, [client, patch]);
  useEffect(
    () => () => {
      if (state.group) disposeIfc(state.group);
    },
    [state.group],
  );
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => {
      if (state.dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", prevent);
    return () => {
      window.removeEventListener("beforeunload", prevent);
    };
  }, [state.dirty]);
  const execute = async (task: () => Promise<Partial<ArWorkspaceState>>, message: string) => {
    if (working.current) return;
    working.current = true;
    patch({ busy: true, error: "", message });
    try {
      const result = await task();
      if (mounted.current) patch(result);
      else disposeWorkspaceResult(result);
    } catch (error) {
      if (mounted.current)
        patch({
          error: error instanceof Error ? error.message : "L’opération a échoué.",
          message: "",
        });
    } finally {
      working.current = false;
      if (mounted.current) patch({ busy: false });
    }
  };
  return { state, patch, ...createActions(state, client, patch, execute) };
}

type Patch = (update: Partial<ArWorkspaceState>) => void;
type Execute = (task: () => Promise<Partial<ArWorkspaceState>>, message: string) => Promise<void>;

function createActions(
  state: ArWorkspaceState,
  client: ArPreparationClient,
  patch: Patch,
  execute: Execute,
) {
  return {
    open(model: ArModel) {
      if (confirmDiscard(state.dirty))
        void execute(() => openArModel(client, model), "Lecture de la géométrie IFC…");
    },
    upload(file: File) {
      if (!/\.ifc$/i.test(file.name) || !file.size || file.size > 100 * 1024 * 1024) {
        patch({ error: "Choisissez un fichier IFC non vide de 100 Mo maximum.", message: "" });
        return;
      }
      if (!confirmDiscard(state.dirty)) return;
      void execute(async () => {
        const model = await client.upload(file);
        const models = [model, ...state.models];
        patch({ models });
        return { ...(await openArModel(client, model)), models };
      }, "Import du fichier IFC…");
    },
    save() {
      void saveConfiguration(state, client, patch, execute);
    },
    reopen(configuration: ArSavedConfiguration) {
      if (!confirmDiscard(state.dirty)) return;
      patch({
        points: configuration.payload.points,
        calibration: configuration.payload.calibration ?? defaultArCalibration(),
        matrix: configuration.payload.coordinateSystem.modelToViewer,
        name: configuration.name,
        dirty: false,
        error: "",
        message: "Configuration chargée.",
      });
    },
    addPoint(point: ArReferencePoint) {
      if (!state.busy && state.points.length < 3)
        patch({ points: [...state.points, point], dirty: true, error: "", message: "" });
    },
    edit(update: Partial<ArWorkspaceState>) {
      patch({ ...update, dirty: true, error: "", message: "" });
    },
    retry() {
      void execute(
        async () => ({ models: await client.listModels(), message: "Bibliothèque chargée." }),
        "Chargement…",
      );
    },
  };
}

async function saveConfiguration(
  state: ArWorkspaceState,
  client: ArPreparationClient,
  patch: Patch,
  execute: Execute,
) {
  if (!state.model) return;
  const invalid = validateArPoints(state.points) ?? validateArCalibration(state.calibration);
  if (invalid || !state.name.trim()) {
    patch({ error: invalid ?? "Donnez un nom à la configuration." });
    return;
  }
  const modelId = state.model.id;
  await execute(async () => {
    const saved = await client.save({
      schemaVersion: 1,
      modelId,
      name: state.name.trim(),
      coordinateSystem: {
        unit: "meter",
        upAxis: "Y",
        handedness: "right",
        modelToViewer: state.matrix,
      },
      points: state.points,
      calibration: state.calibration,
    });
    return {
      configurations: [saved, ...state.configurations],
      dirty: false,
      message: "Configuration sauvegardée pour ce chantier.",
    };
  }, "Enregistrement de la configuration…");
}

export type ArWorkspaceController = ReturnType<typeof useArWorkspace>;
