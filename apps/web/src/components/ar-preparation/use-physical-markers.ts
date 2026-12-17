"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { assertMatchingIfcImport, type IfcImportMetadata } from "@smartsite/shared";
import type { createPhysicalMarkersClient } from "@/lib/ar-physical-markers";
import { confirmDiscard } from "./ar-workspace-state";
import {
  initialPhysicalState,
  newPhysicalDraft,
  placementDraft,
  type PhysicalMarkerDraft,
  type PhysicalMarkerState,
} from "./physical-marker-state";
import type { MarkerSurfaceCandidate } from "./marker-surface";

type Client = ReturnType<typeof createPhysicalMarkersClient>;
type Patch = (update: Partial<PhysicalMarkerState>) => void;

async function loadPhysicalData(
  client: Client,
  metadata: IfcImportMetadata | null,
  hash: string | null,
): Promise<Partial<PhysicalMarkerState>> {
  if (!metadata || !hash)
    throw new Error(
      "Préparation physique indisponible : rechargez un IFC valide via HTTPS ou localhost.",
    );
  const revision = await client.prepare();
  if (revision.fileSha256 !== hash)
    throw new Error("Le fichier affiché diffère de la révision. Rechargez la maquette.");
  assertMatchingIfcImport(metadata, revision.metadata);
  return {
    revision,
    placements: await client.list(),
    busy: false,
    error: "",
    draft: null,
    dirty: false,
    tool: "select",
    message: "Choisissez « Nouveau QR Code » pour placer un marqueur.",
  };
}
function usePhysicalDirty(dirty: boolean, onDirty: (dirty: boolean) => void) {
  useEffect(() => {
    onDirty(dirty);
    return () => {
      onDirty(false);
    };
  }, [dirty, onDirty]);
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", prevent);
    return () => {
      window.removeEventListener("beforeunload", prevent);
    };
  }, [dirty]);
}
export function usePhysicalMarkers(
  client: Client,
  metadata: IfcImportMetadata | null,
  hash: string | null,
  onDirty: (dirty: boolean) => void,
) {
  const [state, setState] = useState(initialPhysicalState);
  const alive = useRef(false),
    working = useRef(false);
  const patch = useCallback((update: Partial<PhysicalMarkerState>) => {
    setState((previous) => ({ ...previous, ...update }));
  }, []);
  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    const load = async () => {
      try {
        const loaded = await loadPhysicalData(client, metadata, hash);
        if (!cancelled) patch(loaded);
      } catch (error) {
        if (!cancelled)
          patch({
            busy: false,
            error: error instanceof Error ? error.message : "Préparation indisponible.",
            message:
              "La préparation est indisponible. Réessayez ou contactez votre administrateur.",
          });
      }
    };
    void load();
    return () => {
      cancelled = true;
      alive.current = false;
    };
  }, [client, metadata, hash, patch]);
  usePhysicalDirty(state.dirty, onDirty);
  const execute = async (task: () => Promise<Partial<PhysicalMarkerState>>) => {
    if (working.current) return;
    working.current = true;
    patch({ busy: true, error: "" });
    try {
      const result = await task();
      if (alive.current) patch(result);
    } catch (error) {
      if (alive.current)
        patch({ error: error instanceof Error ? error.message : "L’opération a échoué." });
    } finally {
      working.current = false;
      if (alive.current) patch({ busy: false });
    }
  };
  return {
    state,
    patch,
    ...draftActions(state, patch),
    save(error: string | null, dimensions = state.draft?.spatial.installationDimensions) {
      return execute(() => saveDraft(client, state, error, dimensions));
    },
    remove() {
      return execute(() => deleteDraft(client, state));
    },
    async reload() {
      if (!confirmDiscard(state.dirty)) return;
      await execute(() => loadPhysicalData(client, metadata, hash));
    },
  };
}
function draftActions(state: PhysicalMarkerState, patch: Patch) {
  return {
    edit(update: Partial<PhysicalMarkerDraft>) {
      if (state.draft && !state.busy)
        patch({ draft: { ...state.draft, ...update }, dirty: true, error: "" });
    },
    add(type: "qr" | "apriltag") {
      if (!state.revision || state.busy || !confirmDiscard(state.dirty)) return;
      const used = new Set(
        state.placements.flatMap((p) =>
          p.spatial.pattern.type === "apriltag" ? [p.spatial.pattern.tagId] : [],
        ),
      );
      const tagId = Array.from({ length: 587 }, (_, i) => i).find((id) => !used.has(id)) ?? 0;
      patch({
        draft: newPhysicalDraft(state.revision, type, tagId),
        dirty: true,
        tool: "place",
        error: "",
        message: "Survolez une face puis cliquez pour placer le marqueur.",
      });
    },
    select(id: string) {
      if (state.busy || state.draft?.id === id || !confirmDiscard(state.dirty)) return;
      const selected = state.placements.find((p) => p.id === id);
      if (selected)
        patch({
          draft: placementDraft(selected),
          dirty: false,
          tool: "select",
          error: "",
          message: "Glissez le marqueur ou modifiez ses propriétés.",
        });
    },
    place(candidate: MarkerSurfaceCandidate) {
      if (state.draft && !state.busy)
        patch({
          draft: {
            ...state.draft,
            positioned: true,
            support: candidate.support,
            spatial: { ...state.draft.spatial, bimMarker: candidate.pose },
          },
          dirty: true,
          tool: "select",
          error: "",
          message: "Placement en aperçu. Enregistrez pour le conserver.",
        });
    },
  };
}

async function saveDraft(
  client: Client,
  state: PhysicalMarkerState,
  error: string | null,
  dimensions: NonNullable<PhysicalMarkerDraft["spatial"]["installationDimensions"]> | undefined,
): Promise<Partial<PhysicalMarkerState>> {
  const d = state.draft;
  if (error || !d?.positioned || !d.support || state.tool !== "select")
    throw new Error(error ?? "Validez d’abord la position sur le support.");
  const body = {
    name: d.name,
    spatial: dimensions ? { ...d.spatial, installationDimensions: dimensions } : d.spatial,
    supportExpressId: d.support.expressId,
    installationStatus: d.installationStatus,
  };
  const saved = d.id
    ? await client.update(d.id, { ...body, expectedVersion: d.version })
    : await client.create(body);
  return {
    placements: [...state.placements.filter((p) => p.id !== saved.id), saved],
    draft: placementDraft(saved),
    dirty: false,
    message: "Marqueur enregistré. Sa pose BIM est conservée sans arrondi.",
  };
}
async function deleteDraft(
  client: Client,
  state: PhysicalMarkerState,
): Promise<Partial<PhysicalMarkerState>> {
  const d = state.draft;
  if (!d?.id) return { draft: null, dirty: false, tool: "select" };
  if (!window.confirm(`Supprimer le placement « ${d.name} » ?`)) return {};
  await client.delete(d.id, d.version);
  return {
    placements: state.placements.filter((p) => p.id !== d.id),
    draft: null,
    dirty: false,
    tool: "select",
    message: "Placement supprimé.",
  };
}
export type PhysicalMarkerController = ReturnType<typeof usePhysicalMarkers>;
