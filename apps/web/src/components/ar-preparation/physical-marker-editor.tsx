import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { markerDimensionOrigins, type ArModelRevision } from "@smartsite/shared";
import { MarkerPatternFields, MarkerPoseFields } from "./physical-marker-fields";
import type { PhysicalMarkerController } from "./use-physical-markers";
import type { PhysicalMarkerDraft } from "./physical-marker-state";
import type { MarkerSurfaceCandidate } from "./marker-surface";
import { markerPatternGrid, printedMarkerSide } from "./marker-pattern";
export function MarkerEditor({ controller }: { readonly controller: PhysicalMarkerController }) {
  const { state } = controller;
  if (!state.draft || !state.revision) return null;
  return (
    <fieldset
      disabled={state.busy || Boolean(state.revision.supersededByRevisionId)}
      className="space-y-4 border-t pt-4"
    >
      <legend className="sr-only">Modifier le marqueur</legend>
      <label className="block space-y-1 text-xs">
        Nom du marqueur
        <Input
          aria-label="Nom du marqueur"
          maxLength={150}
          value={state.draft.name}
          onChange={(event) => {
            controller.edit({ name: event.target.value });
          }}
        />
      </label>
      <MarkerPatternFields
        draft={state.draft}
        edit={(update) => {
          controller.edit(update);
        }}
      />
      <MarkerPoseFields
        draft={state.draft}
        edit={(update) => {
          controller.edit(update);
        }}
        positioning={!state.draft.positioned || state.tool !== "select"}
      />
      <MarkerPlacementTools controller={controller} />
      <label className="block space-y-1 text-xs">
        Statut d’installation
        <select
          aria-label="Statut d’installation"
          className="h-10 w-full rounded border bg-background px-2"
          value={state.draft.installationStatus}
          onChange={(event) => {
            const status = event.target.value;
            if (status === "planned" || status === "installed" || status === "removed")
              controller.edit({ installationStatus: status });
          }}
        >
          <option value="planned">À installer</option>
          <option value="installed">Installé</option>
          <option value="removed">Retiré</option>
        </select>
      </label>
    </fieldset>
  );
}
function MarkerPlacementTools({ controller }: { readonly controller: PhysicalMarkerController }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={!controller.state.draft?.positioned}
        onClick={() => {
          controller.patch({ tool: "move" });
        }}
      >
        Déplacer sur la face
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          controller.patch({ tool: "place" });
        }}
      >
        Choisir un support
      </Button>
      {controller.state.tool !== "select" ? (
        <Button
          variant="secondary"
          onClick={() => {
            controller.patch({ tool: "select" });
          }}
        >
          Terminer le déplacement
        </Button>
      ) : null}
    </div>
  );
}

export function MarkerIdentity({
  draft,
  revision,
  preview,
}: {
  readonly draft: PhysicalMarkerDraft;
  readonly revision: ArModelRevision;
  readonly preview: MarkerSurfaceCandidate | null;
}) {
  const support = preview?.support ?? draft.support;
  const print = printedSideText(draft);
  return (
    <dl className="space-y-1 break-all rounded bg-muted/50 p-3 text-xs">
      <dt className="font-semibold">Identifiant physique</dt>
      <dd>{draft.markerId ?? "Attribué à l’enregistrement"}</dd>
      <dt className="font-semibold">Support IFC</dt>
      <dd>
        {support
          ? `${support.ifcClass} #${String(support.expressId)} · ${support.name ?? "Sans nom"}`
          : "À sélectionner"}
      </dd>
      <dt className="font-semibold">GlobalId</dt>
      <dd>{support?.globalId ?? "Non renseigné"}</dd>
      <dt className="font-semibold">Niveau</dt>
      <dd>{support?.level?.name ?? "Non renseigné"}</dd>
      <dt className="font-semibold">Révision BIM</dt>
      <dd>
        n° {revision.revisionNumber} · {revision.id}
      </dd>
      <dt className="font-semibold">Côté avec marge blanche</dt>
      <dd>{print}</dd>
      <dt className="font-semibold">Attaches pour cotation</dt>
      <dd>{markerDimensionOrigins.length} origines : centre, bords et coins du motif</dd>
      {preview ? (
        <>
          <dt className="font-semibold">Aperçu BIM avant clic</dt>
          <dd>
            {Object.entries(preview.pose.position)
              .map(([axis, value]) => `${axis.toUpperCase()} ${String(value)} m`)
              .join(" · ")}
          </dd>
        </>
      ) : null}
    </dl>
  );
}

function printedSideText(draft: PhysicalMarkerDraft) {
  let print = "—";
  try {
    print = `${printedMarkerSide(draft.spatial.symbol.widthMeters, markerPatternGrid(draft.spatial.pattern)).toFixed(4)} m`;
  } catch {
    /* Invalid pattern is reported by the validation panel. */
  }

  return print;
}
