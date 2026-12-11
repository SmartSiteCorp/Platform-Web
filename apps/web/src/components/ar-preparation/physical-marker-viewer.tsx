"use client";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import type { ArModelRevision } from "@smartsite/shared";
import { Button } from "@/components/ui/button";
import { createViewerScene } from "./viewer-scene";
import { createPhysicalMarkerLayer, physicalRenderItems } from "./physical-marker-layer";
import { attachPhysicalPicking } from "./physical-marker-picking";
import {
  markerWorldMatrix,
  surfaceQuaternion,
  type MarkerSurfaceCandidate,
} from "./marker-surface";
import type { PhysicalMarkerController } from "./use-physical-markers";
import type { PhysicalMarkerDraft } from "./physical-marker-state";
import type { useMarkerDimensions } from "./use-marker-dimensions";
import { DimensionOriginSelect, MarkerDimensionOverlay } from "./marker-dimension-overlay";

interface Props {
  readonly model: T.Group;
  readonly revision: ArModelRevision;
  readonly controller: PhysicalMarkerController;
  readonly preview: MarkerSurfaceCandidate | null;
  readonly onPreview: (candidate: MarkerSurfaceCandidate | null) => void;
  readonly effectiveDraft: PhysicalMarkerDraft | null;
  readonly error: string | null;
  readonly axes: boolean;
  readonly dimensions: ReturnType<typeof useMarkerDimensions>;
}
type Runtime = {
  scene: ReturnType<typeof createViewerScene>;
  layer: ReturnType<typeof createPhysicalMarkerLayer>;
};
function usePhysicalViewer(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    runtime = useRef<Runtime | null>(null);
  const current = useRef(props);
  current.current = props;
  const [webglError, setWebglError] = useState(""),
    [facing, setFacing] = useState(true);
  useEffect(() => {
    if (!host.current) return;
    const owner = host.current;
    let detach: (() => void) | undefined, change: (() => void) | undefined;
    try {
      const scene = createViewerScene(owner, props.model);
      const layer = createPhysicalMarkerLayer(scene.scene, props.model, props.revision);
      runtime.current = { scene, layer };
      const picking = {
        get current() {
          const { controller, dimensions, onPreview } = current.current;
          return {
            controller,
            preview: onPreview,
            constrain: dimensions.constrain,
            ...(dimensions.picking && controller.state.tool === "select"
              ? { reference: dimensions.reference }
              : {}),
          };
        },
      };
      detach = attachPhysicalPicking(scene, props.model, props.revision, layer, picking);
      change = () => {
        const draft = current.current.effectiveDraft;
        if (!draft?.positioned) return;
        const matrix = markerWorldMatrix(props.model, props.revision, draft.spatial.bimMarker);
        const normal = new T.Vector3(0, 0, 1).transformDirection(matrix);
        setFacing(
          normal.dot(
            scene.camera.position.clone().sub(new T.Vector3().setFromMatrixPosition(matrix)),
          ) > 0,
        );
      };
      scene.controls.addEventListener("change", change);
      updateLayer(runtime.current, current.current);
    } catch (error) {
      setWebglError(error instanceof Error ? error.message : "WebGL indisponible.");
    }
    return () => {
      detach?.();
      if (change) runtime.current?.scene.controls.removeEventListener("change", change);
      runtime.current?.layer.dispose();
      runtime.current?.scene.dispose();
      runtime.current = null;
    };
  }, [props.model, props.revision]);
  useEffect(() => {
    if (runtime.current) {
      updateLayer(runtime.current, props);
      const draft = props.effectiveDraft;
      if (draft?.positioned) {
        const matrix = markerWorldMatrix(props.model, props.revision, draft.spatial.bimMarker);
        const normal = new T.Vector3(0, 0, 1).transformDirection(matrix);
        setFacing(
          normal.dot(
            runtime.current.scene.camera.position
              .clone()
              .sub(new T.Vector3().setFromMatrixPosition(matrix)),
          ) > 0,
        );
      }
    }
  }, [props]);
  return { host, runtime, webglError, facing, setFacing };
}
export function PhysicalMarkerViewer(props: Props) {
  const d = props.dimensions;
  const { host, runtime, webglError, facing, setFacing } = usePhysicalViewer(props);
  const front = () => {
    const draft = props.effectiveDraft,
      scene = runtime.current?.scene;
    if (!draft?.positioned || !draft.support || !scene) return;
    const matrix = markerWorldMatrix(props.model, props.revision, draft.spatial.bimMarker);
    const normal = new T.Vector3(0, 0, 1).transformDirection(matrix);
    const up = new T.Vector3(0, 1, 0).applyQuaternion(surfaceQuaternion(normal));
    const extent = Math.max(draft.spatial.symbol.widthMeters * 6, 0.5);
    scene.navigation.face(new T.Vector3().setFromMatrixPosition(matrix), normal, up, extent);
    setFacing(true);
  };
  return (
    <div className="relative h-[70vh] min-h-[480px] min-w-0 overflow-hidden bg-muted xl:h-full">
      <div
        className="h-full w-full touch-none"
        ref={host}
        aria-label="Placement 3D des marqueurs physiques"
      />
      {props.effectiveDraft?.positioned && (
        <MarkerDimensionOverlay
          model={props.model}
          revision={props.revision}
          camera={() => runtime.current?.scene.camera}
          draft={props.effectiveDraft}
          dimensions={d.visible}
          unit={d.unit}
          enabled={
            !props.preview &&
            !props.controller.state.busy &&
            props.controller.state.tool === "select"
          }
          onEdit={d.edit}
          onLock={d.lock}
        />
      )}
      <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2 rounded-lg bg-card/95 p-2 shadow">
        <DimensionToolbar
          dimensions={d}
          positioned={Boolean(props.controller.state.draft?.positioned)}
        />
        <Button variant="secondary" disabled={!props.effectiveDraft?.positioned} onClick={front}>
          Vue de face orthogonale
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            runtime.current?.scene.navigation.perspective();
          }}
        >
          Vue perspective
        </Button>
        <span className="self-center text-xs">
          {props.controller.state.tool === "select"
            ? "Sélection · glisser le marqueur pour le déplacer"
            : "Survoler une face · cliquer pour valider · Échap pour annuler"}
        </span>
      </div>
      <p className="absolute bottom-3 left-3 right-3 rounded bg-card/95 p-2 text-xs" role="status">
        <PlacementMessage props={props} facing={facing} />
      </p>
      {webglError ? (
        <p role="alert" className="absolute inset-x-4 top-20 bg-card p-4 text-destructive">
          {webglError}
        </p>
      ) : null}
    </div>
  );
}
function updateLayer(runtime: Runtime, props: Props) {
  runtime.layer.update(
    physicalRenderItems(
      props.controller.state.placements,
      props.effectiveDraft,
      Boolean(props.preview),
      Boolean(props.error),
    ),
    props.effectiveDraft?.id ?? "draft",
    props.axes,
  );
}

function DimensionToolbar({
  dimensions: d,
  positioned,
}: {
  dimensions: Props["dimensions"];
  positioned: boolean;
}) {
  return (
    <>
      {" "}
      <select
        aria-label="Mode de cotation"
        value={d.mode}
        onChange={(event) => {
          d.setMode(event.target.value as typeof d.mode);
          d.setPicking(false);
        }}
      >
        <option value="auto">Cotations automatiques</option>
        <option value="custom">Cotation personnalisée</option>
        <option value="off">Masquer les cotations</option>
      </select>
      <select
        aria-label="Unité des cotes"
        value={d.unit}
        onChange={(event) => {
          d.setUnit(event.target.value as typeof d.unit);
        }}
      >
        <option>m</option>
        <option>cm</option>
        <option>mm</option>
      </select>
      {d.mode === "custom" && (
        <>
          <DimensionOriginSelect value={d.origin} onChange={d.setOrigin} />
          <Button
            variant="secondary"
            disabled={!positioned}
            onClick={() => {
              d.setPicking(!d.picking);
            }}
          >
            {d.picking ? "Annuler la sélection" : "Choisir un point IFC"}
          </Button>
        </>
      )}
    </>
  );
}

function PlacementMessage({ props, facing }: { props: Props; facing: boolean }) {
  const d = props.dimensions;
  return (
    <>
      {" "}
      {d.picking ? "Cliquez sur le point physique de référence. " : ""}
      {d.notice ? `${d.notice} ` : ""}
      {props.preview ? "Aperçu avant placement. " : ""}
      {props.error ??
        (facing
          ? "Face imprimée orientée vers la caméra."
          : "Face imprimée masquée : utilisez la vue de face.")}
    </>
  );
}
