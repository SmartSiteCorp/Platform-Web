import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import type { PhysicalMarkerDraft } from "./physical-marker-state";
import { markerRoll, rotateMarkerOnSupport } from "./marker-surface";

export function PreciseNumber({
  label,
  value,
  onValue,
  disabled = false,
  min,
}: {
  readonly label: string;
  readonly value: number;
  readonly onValue: (value: number) => void;
  readonly disabled?: boolean;
  readonly min?: number;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((previous) => (Number(previous) === value ? previous : String(value)));
  }, [value]);
  return (
    <label className="block space-y-1 text-xs">
      <span>{label}</span>
      <Input
        aria-label={label}
        type="number"
        step="any"
        min={min}
        disabled={disabled}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          const n = event.target.valueAsNumber;
          if (Number.isFinite(n)) onValue(n);
        }}
        onBlur={() => {
          setText(String(value));
        }}
      />
    </label>
  );
}
export function MarkerPatternFields({
  draft,
  edit,
}: {
  readonly draft: PhysicalMarkerDraft;
  readonly edit: (update: Partial<PhysicalMarkerDraft>) => void;
}) {
  const p = draft.spatial.pattern;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{p.type === "qr" ? "QR Code" : "AprilTag · tag36h11"}</p>
      {p.type === "qr" ? (
        <label className="block space-y-1 text-xs">
          Contenu du QR Code
          <Input
            aria-label="Contenu du QR Code"
            maxLength={512}
            readOnly={Boolean(draft.id)}
            value={p.content}
            onChange={(event) => {
              edit({
                spatial: { ...draft.spatial, pattern: { ...p, content: event.target.value } },
              });
            }}
          />
        </label>
      ) : (
        <PreciseNumber
          label="Identifiant AprilTag"
          value={p.tagId}
          min={0}
          disabled={Boolean(draft.id)}
          onValue={(tagId) => {
            edit({ spatial: { ...draft.spatial, pattern: { ...p, tagId } } });
          }}
        />
      )}
      {draft.id ? (
        <p className="text-xs text-muted-foreground">
          Le motif identifie ce marqueur. Pour changer de motif, créez un nouveau marqueur.
        </p>
      ) : null}
      <PreciseNumber
        label="Côté du motif (m)"
        value={draft.spatial.symbol.widthMeters}
        min={0.001}
        onValue={(side) => {
          edit({
            spatial: { ...draft.spatial, symbol: { widthMeters: side, heightMeters: side } },
          });
        }}
      />
    </div>
  );
}
export function MarkerPoseFields({
  draft,
  edit,
  positioning,
}: {
  readonly draft: PhysicalMarkerDraft;
  readonly edit: (update: Partial<PhysicalMarkerDraft>) => void;
  readonly positioning: boolean;
}) {
  const pose = draft.spatial.bimMarker;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Position du centre · référentiel BIM · mètres</p>
      <div className="grid grid-cols-3 gap-2">
        {(["x", "y", "z"] as const).map((axis) => (
          <PreciseNumber
            key={axis}
            label={`Position ${axis.toUpperCase()} (m)`}
            value={pose.position[axis]}
            disabled={positioning}
            onValue={(value) => {
              edit({
                spatial: {
                  ...draft.spatial,
                  bimMarker: { ...pose, position: { ...pose.position, [axis]: value } },
                },
              });
            }}
          />
        ))}
      </div>
      <PreciseNumber
        label="Rotation sur le support (°)"
        value={markerRoll(pose)}
        onValue={(angle) => {
          edit({ spatial: { ...draft.spatial, bimMarker: rotateMarkerOnSupport(pose, angle) } });
        }}
      />
      <p className="break-all font-mono text-[10px]">
        Quaternion XYZW :{" "}
        {[pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w].join(" · ")}
      </p>
      <p className="text-xs text-muted-foreground">
        Une saisie XYZ doit rester sur la même face. Aucun déplacement hors du support n’est
        enregistré.
      </p>
    </div>
  );
}
