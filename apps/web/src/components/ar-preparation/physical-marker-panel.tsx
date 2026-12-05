import { Button } from "@/components/ui/button";
import { MarkerEditor, MarkerIdentity } from "./physical-marker-editor";
import type { PhysicalMarkerController } from "./use-physical-markers";
import type { MarkerSurfaceCandidate } from "./marker-surface";
interface Props {
  readonly pdfControls?: React.ReactNode;
  readonly dimensions?: NonNullable<
    import("@smartsite/shared").PhysicalMarkerSpatialContract["installationDimensions"]
  >;
  readonly controller: PhysicalMarkerController;
  readonly preview: MarkerSurfaceCandidate | null;
  readonly error: string | null;
  readonly axes: boolean;
  readonly onAxes: (value: boolean) => void;
}
export function PhysicalMarkerPanel({
  controller,
  preview,
  error,
  axes,
  onAxes,
  dimensions,
  pdfControls,
}: Props) {
  const { state } = controller;
  return (
    <aside
      aria-label="Propriétés du marqueur physique"
      className="space-y-4 overflow-y-auto border-l bg-card p-4"
    >
      <h2 className="font-semibold">Marqueurs physiques</h2>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={state.busy || !state.revision || Boolean(state.revision.supersededByRevisionId)}
          onClick={() => {
            controller.add("qr");
          }}
        >
          Nouveau QR Code
        </Button>
        <Button
          disabled={state.busy || !state.revision || Boolean(state.revision.supersededByRevisionId)}
          onClick={() => {
            controller.add("apriltag");
          }}
        >
          Nouvel AprilTag
        </Button>
        <Button
          variant="secondary"
          disabled={state.busy}
          onClick={() => {
            void controller.reload();
          }}
        >
          Recharger les marqueurs
        </Button>
      </div>
      {state.message ? (
        <p className="text-xs text-muted-foreground" role="status">
          {state.message}
        </p>
      ) : null}
      {state.error ? (
        <p
          className="rounded border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}
      {state.revision?.supersededByRevisionId ? (
        <p className="text-sm text-destructive">
          Révision remplacée. Les placements historiques sont à vérifier dans la nouvelle maquette.
        </p>
      ) : null}
      <MarkerList controller={controller} />
      {pdfControls}
      <MarkerDraftPanel
        controller={controller}
        preview={preview}
        error={error}
        axes={axes}
        onAxes={onAxes}
        {...(dimensions ? { dimensions } : {})}
      />
    </aside>
  );
}
function MarkerList({ controller }: { readonly controller: PhysicalMarkerController }) {
  return (
    <nav aria-label="Marqueurs de la maquette" className="max-h-44 space-y-1 overflow-auto">
      {!controller.state.placements.length ? (
        <p className="text-xs text-muted-foreground">
          Aucun marqueur enregistré pour cette révision.
        </p>
      ) : null}
      {controller.state.placements.map((p) => (
        <button
          key={p.id}
          type="button"
          disabled={controller.state.busy}
          aria-pressed={controller.state.draft?.id === p.id}
          className="block w-full rounded border p-2 text-left text-xs aria-pressed:border-primary aria-pressed:bg-primary/10"
          onClick={() => {
            controller.select(p.id);
          }}
        >
          <strong>{p.name}</strong> ·{" "}
          {p.spatial.pattern.type === "qr"
            ? "QR Code"
            : `AprilTag ${String(p.spatial.pattern.tagId)}`}
          {p.reviewStatus === "needs-review" ? " · À vérifier" : ""}
        </button>
      ))}
    </nav>
  );
}

function MarkerDraftPanel({ controller, preview, error, axes, onAxes, dimensions }: Props) {
  const { state } = controller;
  return (
    <>
      {state.draft && state.revision ? (
        <>
          <MarkerEditor controller={controller} />
          <MarkerIdentity draft={state.draft} revision={state.revision} preview={preview} />
          <label className="flex gap-2 text-xs">
            <input
              type="checkbox"
              checked={axes}
              onChange={(event) => {
                onAxes(event.target.checked);
              }}
            />
            Axes locaux et points d’attache
          </label>
          {error ? (
            <p className="text-xs text-destructive" role="status">
              {error}
            </p>
          ) : null}
          <p className="text-xs">
            {state.dirty ? "Modifications non enregistrées" : "Enregistré"} · centre du motif comme
            origine BIM
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={
                state.busy ||
                !state.dirty ||
                Boolean(error) ||
                state.tool !== "select" ||
                Boolean(preview)
              }
              onClick={() => {
                void controller.save(error, dimensions);
              }}
            >
              Enregistrer le marqueur
            </Button>
            <Button
              variant="secondary"
              disabled={state.busy}
              onClick={() => {
                void controller.remove();
              }}
            >
              {state.draft.id ? "Supprimer le placement" : "Annuler le brouillon"}
            </Button>
          </div>
        </>
      ) : null}
    </>
  );
}
