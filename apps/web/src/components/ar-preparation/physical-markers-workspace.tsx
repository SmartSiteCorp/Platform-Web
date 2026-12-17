"use client";
import { useMemo, useState } from "react";
import type { Group } from "three";
import type { ArModel, IfcImportMetadata } from "@smartsite/shared";
import { createPhysicalMarkersClient } from "@/lib/ar-physical-markers";
import { usePhysicalMarkers } from "./use-physical-markers";
import { PhysicalMarkerViewer } from "./physical-marker-viewer";
import { PhysicalMarkerPanel } from "./physical-marker-panel";
import { physicalDraftError } from "./physical-marker-validation";
import type { MarkerSurfaceCandidate } from "./marker-surface";
import IfcViewer from "./ifc-viewer";
import { useMarkerDimensions } from "./use-marker-dimensions";
import { PhysicalMarkerPdfControls } from "./physical-marker-pdf-controls";

interface Props {
  readonly siteId: string;
  readonly token: string;
  readonly model: ArModel;
  readonly group: Group;
  readonly metadata: IfcImportMetadata | null;
  readonly hash: string | null;
  readonly loadingModel: boolean;
  readonly onDirty: (dirty: boolean) => void;
}
export default function PhysicalMarkersWorkspace(props: Props) {
  const client = useMemo(
    () => createPhysicalMarkersClient(props.token, props.siteId, props.model.id),
    [props.token, props.siteId, props.model.id],
  );
  const original = usePhysicalMarkers(client, props.metadata, props.hash, props.onDirty);
  const controller = {
    ...original,
    state: { ...original.state, busy: original.state.busy || props.loadingModel },
  };
  const [preview, setPreview] = useState<MarkerSurfaceCandidate | null>(null),
    [axes, setAxes] = useState(false);
  const draft = controller.state.draft;
  const effective =
    draft && preview && controller.state.tool !== "select"
      ? {
          ...draft,
          positioned: true,
          support: preview.support,
          spatial: { ...draft.spatial, bimMarker: preview.pose },
        }
      : draft;
  // Drag previews also exist in selection mode; only their rendering changes before pointer release.
  const rendered =
    draft && preview
      ? {
          ...draft,
          positioned: true,
          support: preview.support,
          spatial: { ...draft.spatial, bimMarker: preview.pose },
        }
      : effective;
  const revision = controller.state.revision;
  const dimensions = useMarkerDimensions(props.group, controller, rendered);
  const error = useMemo(
    () => (revision ? physicalDraftError(props.group, revision, rendered) : null),
    [props.group, revision, rendered],
  );
  return (
    <div className="relative grid min-h-[560px] min-w-0 xl:col-span-2 xl:grid-cols-[minmax(0,1fr)_360px] xl:overflow-hidden">
      {revision ? (
        <PhysicalMarkerViewer
          model={props.group}
          revision={revision}
          controller={controller}
          preview={preview}
          onPreview={setPreview}
          effectiveDraft={rendered}
          error={error}
          axes={axes}
          dimensions={dimensions}
        />
      ) : (
        <IfcViewer
          group={props.group}
          points={[]}
          selecting={false}
          onPoint={() => {
            /* Physical preparation is not ready. */
          }}
        />
      )}
      <PhysicalMarkerPanel
        controller={controller}
        preview={preview}
        error={error}
        axes={axes}
        onAxes={setAxes}
        dimensions={dimensions.persisted}
        pdfControls={pdfControls(props, client, controller.state)}
      />
      {props.loadingModel ? (
        <div className="absolute inset-0 z-30 grid place-items-center bg-background/80">
          Chargement de la maquette…
        </div>
      ) : null}
    </div>
  );
}

function pdfControls(
  props: Props,
  client: ReturnType<typeof createPhysicalMarkersClient>,
  state: ReturnType<typeof usePhysicalMarkers>["state"],
) {
  if (!state.revision) return null;
  return (
    <PhysicalMarkerPdfControls
      client={client}
      model={props.group}
      name={props.model.name}
      revisionId={state.revision.id}
      selected={!state.dirty ? (state.draft?.id ?? null) : null}
      count={state.placements.length}
      busy={state.busy}
    />
  );
}
