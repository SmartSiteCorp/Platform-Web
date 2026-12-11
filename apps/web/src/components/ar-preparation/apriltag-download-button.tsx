import { validateArCalibration, type ArCalibration } from "@smartsite/shared";
import { Button } from "@/components/ui/button";
import { downloadAprilTags } from "@/lib/apriltag/download";
import { useState } from "react";

export function AprilTagDownloadButton({ calibration }: { readonly calibration: ArCalibration }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (calibration.mode !== "apriltag") return null;
  const invalid = validateArCalibration(calibration);
  return (
    <div className="space-y-2">
      <Button
        className="h-auto min-h-11 w-full whitespace-normal py-2"
        variant="secondary"
        disabled={Boolean(invalid) || busy}
        onClick={() => {
          setBusy(true);
          setError("");
          void downloadAprilTags(calibration)
            .catch(() => {
              setError("Le PDF n’a pas pu être généré. Réessayez.");
            })
            .finally(() => {
              setBusy(false);
            });
        }}
      >
        {busy ? "Génération du PDF…" : "Télécharger les AprilTags A, B et C (PDF)"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Imprimez le PDF à 100 %, sans ajustement, sur un papier adapté à la taille choisie. Vérifiez
        la taille du carré noir avant la pose.
      </p>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {invalid ? (
        <p className="text-xs text-destructive" role="alert">
          {invalid}
        </p>
      ) : null}
    </div>
  );
}
