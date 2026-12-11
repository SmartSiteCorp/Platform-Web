import { useEffect, useRef, useState } from "react";
import { Vector3, type Camera, type Group } from "three";
import {
  markerDimensionOrigins,
  type ArModelRevision,
  type MarkerDimensionOrigin,
  type MarkerInstallationDimension,
} from "@smartsite/shared";
import { bimToSceneMatrix } from "./marker-surface";
import { measureMarkerDimension } from "./marker-dimension";
import type { PhysicalMarkerDraft } from "./physical-marker-state";

const units = { m: 1, cm: 100, mm: 1000 };
export const dimensionLabels = {
  floor: "Sol",
  ceiling: "Plafond",
  "bottom-edge": "Bas du support",
  "top-edge": "Haut du support",
  edge: "Bord gauche",
  opening: "Ouverture",
  custom: "Point IFC",
};
const originLabels = [
  "Centre",
  "Gauche",
  "Droite",
  "Haut",
  "Bas",
  "Haut gauche",
  "Haut droite",
  "Bas gauche",
  "Bas droite",
];

interface Projection {
  model: Group;
  revision: ArModelRevision;
  camera: () => Camera | undefined;
  draft: PhysicalMarkerDraft;
  dimension: MarkerInstallationDimension;
}

function useProjectedDimension(props: Projection) {
  const row = useRef<HTMLDivElement>(null);
  const line = useRef<SVGLineElement>(null);
  const witness = useRef<SVGLineElement>(null);
  const label = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const render = () => {
      frame = requestAnimationFrame(render);
      const camera = props.camera();
      const bounds = row.current;
      if (!camera || !bounds || !line.current || !witness.current || !label.current) return;
      const matrix = bimToSceneMatrix(props.model, props.revision);
      const { bimMarker, symbol } = props.draft.spatial;
      const { anchor, endpoint } = measureMarkerDimension(bimMarker, symbol, props.dimension);
      const a = anchor.applyMatrix4(matrix).project(camera);
      const b = endpoint.applyMatrix4(matrix).project(camera);
      const { x: rx, y: ry, z: rz } = props.dimension.reference;
      const reference = new Vector3(rx, ry, rz).applyMatrix4(matrix).project(camera);
      bounds.style.visibility = [a.z, b.z].every((z) => z >= -1 && z <= 1) ? "visible" : "hidden";
      const x = (n: number) => (bounds.clientWidth * (1 + n)) / 2;
      const y = (n: number) => (bounds.clientHeight * (1 - n)) / 2;
      for (const [name, value] of [
        ["x1", x(a.x)],
        ["y1", y(a.y)],
        ["x2", x(b.x)],
        ["y2", y(b.y)],
      ] as const)
        line.current.setAttribute(name, String(value));
      witness.current.setAttribute("x1", String(x(b.x)));
      witness.current.setAttribute("y1", String(y(b.y)));
      witness.current.setAttribute("x2", String(x(reference.x)));
      witness.current.setAttribute("y2", String(y(reference.y)));
      label.current.style.left = `${String(Math.max(4, Math.min(96, 50 + 25 * (a.x + b.x))))}%`;
      label.current.style.top = `${String(Math.max(16, Math.min(88, 50 - 25 * (a.y + b.y))))}%`;
    };
    render();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [props]);
  return { row, line, witness, label };
}

function DimensionLabel({
  unit,
  onEdit,
  onLock,
  enabled,
  ...props
}: Projection & {
  unit: keyof typeof units;
  enabled: boolean;
  onEdit: (meters: number) => void;
  onLock: () => void;
}) {
  const { row, line, witness, label } = useProjectedDimension(props);
  const [input, setInput] = useState<string | null>(null);
  const value = measureMarkerDimension(
    props.draft.spatial.bimMarker,
    props.draft.spatial.symbol,
    props.dimension,
  ).distance;
  const display = Number((value * units[unit]).toPrecision(6));

  return (
    <div ref={row} className="pointer-events-none absolute inset-0">
      <svg className="absolute h-full w-full" aria-hidden="true">
        <line ref={line} stroke="#0284c7" strokeWidth="2" />
        <line ref={witness} stroke="#0284c7" strokeDasharray="3 4" />
      </svg>
      <div
        ref={label}
        className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center rounded bg-card text-xs shadow ${enabled ? "pointer-events-auto" : "pointer-events-none"}`}
      >
        {input === null ? (
          <button
            type="button"
            className="px-2 py-1"
            disabled={!enabled}
            onClick={() => {
              setInput(String(value * units[unit]));
            }}
          >
            {dimensionLabels[props.dimension.kind]} · {display} {unit}
          </button>
        ) : (
          <DimensionInput
            name={dimensionLabels[props.dimension.kind]}
            value={input}
            onChange={setInput}
            onClose={() => {
              setInput(null);
            }}
            onSubmit={(value) => {
              onEdit(value / units[unit]);
            }}
          />
        )}
        {enabled && (
          <button
            type="button"
            className="border-l px-2 py-1"
            onClick={onLock}
            aria-pressed={props.dimension.lockedMeters !== undefined}
            aria-label={`Verrouiller la cote ${dimensionLabels[props.dimension.kind]}`}
          >
            {props.dimension.lockedMeters === undefined ? "🔓" : "🔒"}
          </button>
        )}
      </div>
    </div>
  );
}

function DimensionInput({
  name,
  value,
  onChange,
  onClose,
  onSubmit,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (value: number) => void;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) onSubmit(Number(value.replace(",", ".")));
        onClose();
      }}
    >
      <input
        autoFocus
        aria-label={name}
        inputMode="decimal"
        value={value}
        className="w-24 rounded border bg-card px-2 py-1"
        onBlur={onClose}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </form>
  );
}

export function MarkerDimensionOverlay({
  dimensions,
  enabled,
  onEdit,
  onLock,
  unit,
  ...projection
}: Omit<Projection, "dimension"> & {
  dimensions: readonly MarkerInstallationDimension[];
  enabled: boolean;
  unit: keyof typeof units;
  onEdit: (dimension: MarkerInstallationDimension, meters: number) => void;
  onLock: (dimension: MarkerInstallationDimension) => void;
}) {
  return dimensions.map((dimension, index) => (
    <DimensionLabel
      key={`${dimension.kind}:${String(dimension.expressId)}:${String(index)}`}
      {...projection}
      dimension={dimension}
      unit={unit}
      enabled={enabled}
      onEdit={(meters) => {
        onEdit(dimension, meters);
      }}
      onLock={() => {
        onLock(dimension);
      }}
    />
  ));
}

export function DimensionOriginSelect({
  value,
  onChange,
}: {
  value: MarkerDimensionOrigin;
  onChange: (origin: MarkerDimensionOrigin) => void;
}) {
  return (
    <select
      aria-label="Origine de la cote personnalisée"
      value={value}
      onChange={(event) => {
        onChange(event.target.value as MarkerDimensionOrigin);
      }}
    >
      {markerDimensionOrigins.map((origin, i) => (
        <option key={origin} value={origin}>
          {originLabels[i]}
        </option>
      ))}
    </select>
  );
}
