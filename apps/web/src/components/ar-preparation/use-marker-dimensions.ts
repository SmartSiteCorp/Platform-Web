import { useState } from "react";
import { Vector3 } from "three";
import type { Group } from "three";
import type { MarkerDimensionOrigin, MarkerInstallationDimension } from "@smartsite/shared";
import { measureMarkerDimension, enforceMarkerDimensions } from "./marker-dimension";
import { automaticDimensions, faceEdges } from "./marker-dimension-references";
import type { MarkerSurfaceCandidate } from "./marker-surface";
import type { PhysicalMarkerDraft } from "./physical-marker-state";
import type { PhysicalMarkerController } from "./use-physical-markers";
import { physicalDraftError } from "./physical-marker-validation";
import { structuralHeights } from "./marker-structural-references";
import { snapMarkerDimensions } from "./marker-dimension-snap";

function modelDimensions(
  model: Group,
  revision: NonNullable<PhysicalMarkerController["state"]["revision"]>,
  target: PhysicalMarkerDraft,
) {
  const surface = automaticDimensions(faceEdges(model, revision, target), target);
  const heights = structuralHeights(model, revision, target);
  return [
    ...surface.filter(
      (d) =>
        !(d.kind === "top-edge" && heights.some((h) => h.kind === "ceiling")) &&
        !(d.kind === "bottom-edge" && heights.some((h) => h.kind === "floor")),
    ),
    ...heights,
  ];
}

export function useMarkerDimensions(
  model: Group,
  controller: PhysicalMarkerController,
  rendered: PhysicalMarkerDraft | null,
) {
  const [mode, setMode] = useState<"auto" | "custom" | "off">("auto");
  const [unit, setUnit] = useState<"m" | "cm" | "mm">("cm");
  const [origin, setOrigin] = useState<MarkerDimensionOrigin>("left");
  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState("");
  const { draft, revision } = controller.state;
  const saved = draft?.spatial.installationDimensions ?? [];
  const autoFor = (target: PhysicalMarkerDraft | null) =>
    target?.positioned && revision ? modelDimensions(model, revision, target) : [];
  const merged = (target: PhysicalMarkerDraft | null) => [
    ...autoFor(target).filter(
      (d) => !saved.some((s) => s.kind === d.kind && s.lockedMeters !== undefined),
    ),
    ...saved.filter((d) => d.kind === "custom" || d.lockedMeters !== undefined),
  ];
  const update = (dimensions: readonly MarkerInstallationDimension[], next = draft) => {
    if (next) controller.edit({ spatial: { ...next.spatial, installationDimensions: dimensions } });
  };
  const { edit, lock, reference } = dimensionActions({
    draft,
    revision,
    saved,
    model,
    origin,
    update,
    setNotice,
    setPicking,
  });
  const constrain = constrainMarker({
    draft,
    revision,
    saved,
    autoFor,
    setNotice,
    modelForSnap: model,
  });
  return {
    mode,
    setMode,
    unit,
    setUnit,
    origin,
    setOrigin,
    picking,
    setPicking,
    notice,
    visible:
      mode === "auto"
        ? merged(rendered).filter((d) => d.kind !== "custom")
        : mode === "custom"
          ? saved.filter((d) => d.kind === "custom")
          : [],
    persisted: merged(draft),
    edit,
    lock,
    reference,
    constrain,
  };
}

function dimensionActions({
  draft,
  revision,
  saved,
  model,
  origin,
  update,
  setNotice,
  setPicking,
}: {
  draft: PhysicalMarkerDraft | null;
  revision: PhysicalMarkerController["state"]["revision"];
  saved: readonly MarkerInstallationDimension[];
  model: Group;
  origin: MarkerDimensionOrigin;
  update: (dimensions: readonly MarkerInstallationDimension[], next?: PhysicalMarkerDraft) => void;
  setNotice: (value: string) => void;
  setPicking: (value: boolean) => void;
}) {
  const edit = (dimension: MarkerInstallationDimension, meters: number) => {
    if (!draft || !revision) return;
    try {
      const locks = saved.filter((d) => d !== dimension && d.lockedMeters !== undefined);
      const target = { ...dimension, lockedMeters: meters };
      const bimMarker = enforceMarkerDimensions(draft.spatial.bimMarker, draft.spatial.symbol, [
        ...locks,
        target,
      ]);
      const next = { ...draft, spatial: { ...draft.spatial, bimMarker } };
      const error = physicalDraftError(model, revision, next);
      if (error) throw new Error(error);
      update(
        saved.map((d) => (d === dimension && d.lockedMeters !== undefined ? target : d)),
        next,
      );
      setNotice("");
    } catch (error) {
      setNotice((error as Error).message);
    }
  };
  const lock = (d: MarkerInstallationDimension) => {
    if (!draft) return;
    const distance = measureMarkerDimension(
      draft.spatial.bimMarker,
      draft.spatial.symbol,
      d,
    ).distance;
    if (distance < 0) {
      setNotice("La référence se trouve du mauvais côté de cette origine.");
      return;
    }
    const { lockedMeters, ...reference } = d;
    const existing = saved.filter((s) => s !== d && (d.kind === "custom" || s.kind !== d.kind));
    if (lockedMeters === undefined) update([...existing, { ...reference, lockedMeters: distance }]);
    else update(d.kind === "custom" ? [...existing, reference] : existing);
    setNotice("");
  };
  const reference = (candidate: MarkerSurfaceCandidate) => {
    if (!draft) return;
    const dimension = customReference(candidate, draft, origin);
    if (!dimension) {
      setNotice("Choisissez un point distinct du centre.");
      return;
    }
    update([...saved.filter((s) => s.kind !== "custom"), dimension]);
    setPicking(false);
    setNotice("");
  };
  return { edit, lock, reference };
}

function customReference(
  candidate: MarkerSurfaceCandidate,
  draft: PhysicalMarkerDraft,
  origin: MarkerDimensionOrigin,
): MarkerInstallationDimension | null {
  const reference = candidate.pose.position;
  const { anchor } = measureMarkerDimension(draft.spatial.bimMarker, draft.spatial.symbol, {
    origin,
    reference,
    axis: { x: 1, y: 0, z: 0 },
  });
  const axis = anchor.sub(new Vector3(reference.x, reference.y, reference.z));
  if (axis.lengthSq() < 1e-8) return null;
  axis.normalize();
  return {
    origin,
    kind: "custom",
    expressId: candidate.support.expressId,
    reference,
    axis: { x: axis.x, y: axis.y, z: axis.z },
  };
}

function constrainMarker({
  draft,
  revision,
  saved,
  autoFor,
  setNotice,
  modelForSnap,
}: {
  draft: PhysicalMarkerDraft | null;
  revision: PhysicalMarkerController["state"]["revision"];
  saved: readonly MarkerInstallationDimension[];
  autoFor: (target: PhysicalMarkerDraft) => MarkerInstallationDimension[];
  setNotice: (value: string) => void;
  modelForSnap: Group;
}) {
  return (candidate: MarkerSurfaceCandidate, snap: boolean) => {
    if (!draft || !revision) return candidate;
    const locks = saved.filter((d) => d.lockedMeters !== undefined);
    if (!snap && !locks.length) return candidate;
    try {
      if (locks.length && draft.support?.expressId !== candidate.support.expressId)
        throw new Error("Déverrouillez les cotations avant de changer de support.");
      let pose = enforceMarkerDimensions(candidate.pose, draft.spatial.symbol, locks);
      if (snap) {
        const target = {
          ...draft,
          positioned: true,
          support: candidate.support,
          spatial: { ...draft.spatial, bimMarker: pose },
        };
        pose = snapMarkerDimensions(
          target,
          autoFor(target),
          locks,
          (next) => !physicalDraftError(modelForSnap, revision, next),
        );
      }
      return { ...candidate, pose };
    } catch (error) {
      setNotice((error as Error).message);
      return { support: draft.support ?? candidate.support, pose: draft.spatial.bimMarker };
    }
  };
}
