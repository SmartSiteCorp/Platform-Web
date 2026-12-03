import { validateArCalibration, validateArPoints, type ArReferencePoint } from "@smartsite/shared";
import { ArCalibrationEditor } from "./ar-calibration-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ArWorkspaceController } from "./use-ar-workspace";

export function ArReferenceEditor({ workspace }: { readonly workspace: ArWorkspaceController }) {
  const { state } = workspace;
  const invalid = validateArPoints(state.points) ?? validateArCalibration(state.calibration);
  return (
    <Card className="xl:min-h-full xl:rounded-none xl:border-0 xl:shadow-none">
      <CardHeader className="p-4 pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Points de référence</CardTitle>
          <Badge tone="muted">{state.points.length}/3</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Choisissez trois coins fixes, espacés et non alignés, reconnaissables sur le chantier.
        </p>
      </CardHeader>
      <CardContent className="space-y-5 p-4 pt-0">
        <fieldset className="space-y-4" disabled={state.busy || !state.model}>
          <legend className="sr-only">Repères de recalage</legend>
          {(["A", "B", "C"] as const).map((label, index) => (
            <ReferencePoint
              key={label}
              label={label}
              point={state.points[index]}
              onDescription={(description) => {
                workspace.edit({
                  points: state.points.map((point, i) =>
                    i === index ? { ...point, description } : point,
                  ),
                });
              }}
            />
          ))}
          <Button
            disabled={!state.points.length}
            onClick={() => {
              workspace.edit({ points: state.points.slice(0, -1) });
            }}
            variant="secondary"
          >
            Retirer le dernier point
          </Button>
          <ArCalibrationEditor workspace={workspace} />
          <div className="space-y-2">
            <Label htmlFor="ar-config-name">Nom de la configuration</Label>
            <Input
              id="ar-config-name"
              maxLength={150}
              value={state.name}
              onChange={(event) => {
                workspace.edit({ name: event.target.value });
              }}
            />
          </div>
          {state.points.length === 3 && invalid ? (
            <p className="text-sm text-destructive" role="alert">
              {invalid}
            </p>
          ) : null}
          <Button
            className="h-auto min-h-11 w-full py-2"
            disabled={Boolean(invalid) || !state.name.trim()}
            onClick={() => {
              workspace.save();
            }}
          >
            Sauvegarder la configuration
          </Button>
        </fieldset>
        <SavedConfigurations workspace={workspace} />
      </CardContent>
    </Card>
  );
}

function ReferencePoint({
  label,
  point,
  onDescription,
}: {
  readonly label: string;
  readonly point: ArReferencePoint | undefined;
  readonly onDescription: (description: string) => void;
}) {
  return (
    <div className="space-y-3 rounded-md border border-border p-3">
      <div className="flex items-center gap-2">
        <Badge>{label}</Badge>
        <span className="text-sm font-medium">
          {point
            ? point.snapKind === "intersection"
              ? "Intersection sélectionnée"
              : "Sommet sélectionné"
            : "En attente de sélection"}
        </span>
      </div>
      {point ? (
        <>
          <dl className="grid grid-cols-3 gap-2 text-xs">
            {(["x", "y", "z"] as const).map((axis) => (
              <div key={axis}>
                <dt className="uppercase text-muted-foreground">{axis}</dt>
                <dd className="break-all font-mono">{point.position[axis].toFixed(3)} m</dd>
              </div>
            ))}
          </dl>
          <Label className="sr-only" htmlFor={`point-${label}`}>
            Description du point {label}
          </Label>
          <Input
            id={`point-${label}`}
            maxLength={500}
            placeholder="Ex. angle du poteau côté porte"
            value={point.description}
            onChange={(event) => {
              onDescription(event.target.value);
            }}
          />
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Visez un sommet ou une intersection dans la vue 3D, puis cliquez.
        </p>
      )}
    </div>
  );
}

function SavedConfigurations({ workspace }: { readonly workspace: ArWorkspaceController }) {
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Configurations sauvegardées</h3>
      <p className="text-xs text-muted-foreground">
        Chaque sauvegarde crée une nouvelle configuration.
      </p>
      {!workspace.state.configurations.length ? (
        <p className="text-sm text-muted-foreground">Aucune configuration pour ce modèle.</p>
      ) : null}
      <ul className="space-y-2">
        {workspace.state.configurations.map((configuration) => (
          <li key={configuration.id}>
            <button
              className="w-full rounded-md border border-border p-3 text-left text-sm hover:bg-muted disabled:opacity-60"
              disabled={workspace.state.busy}
              onClick={() => {
                workspace.reopen(configuration);
              }}
              type="button"
            >
              <span className="block break-words font-medium">{configuration.name}</span>
              <span className="text-xs text-muted-foreground">
                {new Date(configuration.createdAt).toLocaleString("fr-FR")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
