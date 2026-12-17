import { Quaternion, Vector3, type Group } from "three";
import { rgb, type PDFPage } from "pdf-lib";
import {
  markerBimDimensionOrigin,
  type ArModelRevision,
  type ArPhysicalMarkerPlacement,
} from "@smartsite/shared";
import { measureMarkerDimension } from "./marker-dimension";
import { faceEdges } from "./marker-dimension-references";
import { surfaceQuaternion } from "./marker-surface";
import { placementDraft } from "./physical-marker-state";
import { mm, type WritePdfText } from "./physical-marker-pdf-print";

const origins = ["bottom-left", "bottom-right", "top-right", "top-left"] as const;
const vector = ({ x, y, z }: { x: number; y: number; z: number }) => new Vector3(x, y, z);
type Point = { x: number; y: number };
type Segment = { a: Point; b: Point };

export function installationGeometry(
  model: Group,
  revision: ArModelRevision,
  marker: ArPhysicalMarkerPlacement,
) {
  const { bimMarker, symbol, installationDimensions = [] } = marker.spatial;
  const { x, y, z, w } = bimMarker.rotation;
  const q = new Quaternion(x, y, z, w);
  const inverse = surfaceQuaternion(new Vector3(0, 0, 1).applyQuaternion(q)).invert();
  const center = vector(bimMarker.position);
  const project = (point: Vector3): Point => point.clone().sub(center).applyQuaternion(inverse);
  const edges = faceEdges(model, revision, placementDraft(marker)).map(({ a, b }) => ({
    a: project(a),
    b: project(b),
  }));
  const corners = origins.map((origin) =>
    project(vector(markerBimDimensionOrigin(bimMarker, symbol, origin))),
  );
  const top = vector(markerBimDimensionOrigin(bimMarker, symbol, "top"));
  const arrow = { a: project(center), b: project(top) };
  const dimensions = installationDimensions.map((dimension) => {
    const { anchor, endpoint, distance } = measureMarkerDimension(bimMarker, symbol, dimension);
    return {
      dimension,
      distance,
      a: project(anchor),
      b: project(endpoint),
      witness: project(vector(dimension.reference)),
    };
  });
  return { edges, corners, arrow, dimensions };
}

export function drawInstallationView(
  page: PDFPage,
  write: WritePdfText,
  geometry: ReturnType<typeof installationGeometry>,
  width: number,
  bottom: number,
  height: number,
) {
  const { edges, corners, arrow, dimensions } = geometry;
  const points = [
    ...edges.flatMap(({ a, b }) => [a, b]),
    ...corners,
    ...dimensions.flatMap(({ a, b, witness }) => [a, b, witness]),
  ];
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const dx = Math.max(...xs) - x,
    dy = Math.max(...ys) - y;
  const scale = Math.min((width - 30) / Math.max(dx, 0.001), (height - 12) / Math.max(dy, 0.001));
  const pos = (p: Point) => ({
    x: (width - dx * scale) / 2 + (p.x - x) * scale,
    y: bottom + 6 + (p.y - y) * scale,
  });
  const line = ({ a, b }: Segment, color = rgb(0.18, 0.23, 0.28), dashed = false) => {
    const start = pos(a),
      end = pos(b);
    page.drawLine({
      start: { x: mm(start.x), y: mm(start.y) },
      end: { x: mm(end.x), y: mm(end.y) },
      color,
      thickness: 0.8,
      ...(dashed ? { dashArray: [2, 2] } : {}),
    });
  };
  edges.forEach((edge) => {
    line(edge);
  });
  const accent = rgb(0.05, 0.38, 0.62);
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    if (b) line({ a, b }, accent);
  });
  line(arrow, accent);
  const head = pos(arrow.b);
  write("HAUT", head.x + 1, head.y + 1, 8);
  dimensions.forEach(({ a, b, witness }, i) => {
    line({ a, b }, accent);
    line({ a: b, b: witness }, accent, true);
    const p = pos({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    write(String(i + 1), p.x + 1, p.y + 1, 9);
  });
}
