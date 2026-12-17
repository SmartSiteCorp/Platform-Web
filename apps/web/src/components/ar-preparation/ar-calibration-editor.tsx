import { validateArPoints, type ArCalibration } from "@smartsite/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ArWorkspaceController } from "./use-ar-workspace";
import { AprilTagDownloadButton } from "./apriltag-download-button";

export function ArCalibrationEditor({
  workspace,
}: {
  readonly workspace: Pick<ArWorkspaceController, "state" | "edit">;
}) {
  const { calibration, points } = workspace.state;
  const update = (value: Partial<ArCalibration>) => {
    workspace.edit({ calibration: { ...calibration, ...value } });
  };
  return (
    <fieldset
      className="space-y-3 rounded-md border border-border p-3"
      disabled={Boolean(validateArPoints(points))}
    >
      <legend className="px-1 text-sm font-semibold">Après les points : calibration</legend>
      <p className="text-xs text-muted-foreground">
        Placez d’abord A, B et C. Vous pourrez changer de méthode sans déplacer ces points, ou
        choisir sur le téléphone lors de la visite.
      </p>
      {(
        [
          ["on-device", "Choisir sur le téléphone"],
          ["apriltag", "AprilTags — avec ou sans LiDAR"],
          ["lidar-assisted", "LiDAR assisté — appareil compatible"],
        ] as const
      ).map(([mode, label]) => (
        <label key={mode} className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="ar-calibration"
            value={mode}
            checked={calibration.mode === mode}
            onChange={() => {
              update({ mode });
            }}
          />
          {label}
        </label>
      ))}
      <p className="text-xs text-muted-foreground">
        Le LiDAR aide à mesurer les surfaces ; les correspondances avec la maquette restent
        nécessaires.
      </p>
      <AprilTagSettings calibration={calibration} update={update} />
      <AprilTagDownloadButton calibration={calibration} />
    </fieldset>
  );
}

function AprilTagSettings({
  calibration,
  update,
}: {
  readonly calibration: ArCalibration;
  readonly update: (value: Partial<ArCalibration>) => void;
}) {
  return (
    <details open={calibration.mode === "apriltag"}>
      <summary className="cursor-pointer text-sm font-medium">
        Préparer les AprilTags A, B et C
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">
          Famille tag36h11. Fixez le centre de chaque marqueur au point réel correspondant. Mesurez
          le côté entre les bords extérieurs du carré noir, sans la marge blanche. Ces références
          restent disponibles si vous changez de méthode.
        </p>
        <Label htmlFor="ar-tag-size">Côté imprimé du marqueur (cm)</Label>
        <Input
          id="ar-tag-size"
          type="number"
          min="1"
          max="200"
          step="0.1"
          value={
            Number.isFinite(calibration.aprilTags.sizeMeters)
              ? calibration.aprilTags.sizeMeters * 100
              : ""
          }
          onChange={(event) => {
            update({
              aprilTags: {
                ...calibration.aprilTags,
                sizeMeters: event.target.valueAsNumber / 100,
              },
            });
          }}
        />
        {(["A", "B", "C"] as const).map((label) => (
          <div key={label} className="space-y-1">
            <Label htmlFor={`ar-tag-${label}`}>Identifiant AprilTag {label}</Label>
            <Input
              id={`ar-tag-${label}`}
              type="number"
              min="0"
              max="586"
              step="1"
              value={
                Number.isFinite(calibration.aprilTags.ids[label])
                  ? calibration.aprilTags.ids[label]
                  : ""
              }
              onChange={(event) => {
                update({
                  aprilTags: {
                    ...calibration.aprilTags,
                    ids: { ...calibration.aprilTags.ids, [label]: event.target.valueAsNumber },
                  },
                });
              }}
            />
          </div>
        ))}
      </div>
    </details>
  );
}
