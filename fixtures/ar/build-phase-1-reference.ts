import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ArModelRevision, ArPhysicalMarkerPlacement } from "@smartsite/shared";
import { loadIfc, disposeIfc } from "../../apps/web/src/components/ar-preparation/ifc-loader";
import { newPhysicalDraft } from "../../apps/web/src/components/ar-preparation/physical-marker-state";
import {
  automaticDimensions,
  faceEdges,
} from "../../apps/web/src/components/ar-preparation/marker-dimension-references";
import { positionForMarkerDimension } from "../../apps/web/src/components/ar-preparation/marker-dimension";
import { physicalDraftError } from "../../apps/web/src/components/ar-preparation/physical-marker-validation";
import { physicalMarkerPdf } from "../../apps/web/src/components/ar-preparation/physical-marker-pdf";
import { rotateMarkerOnSupport } from "../../apps/web/src/components/ar-preparation/marker-surface";

const output = new URL("./phase-1-reference/", import.meta.url);
const original = await readFile(new URL("./installation-wall-m.ifc", import.meta.url), "utf8");
const source = original
  .replaceAll("\r\n", "\n")
  .replace("installation-wall-m.ifc", "reference.ifc")
  .replace("4YvctVUKr0kugbFTf53O9L", "0ZvctVUKr0kugbFTf53O9L")
  .replace("5YvctVUKr0kugbFTf53O9L", "1ZvctVUKr0kugbFTf53O9L")
  .replace("(#20),#21", "(#20,#35),#21")
  .replace(
    "\nENDSEC;\nEND-ISO",
    `
#32=IFCCARTESIANPOINT((17.,20.,3.));
#33=IFCAXIS2PLACEMENT3D(#32,#2,#3);
#34=IFCLOCALPLACEMENT($,#33);
#35=IFCWALL('2ZvctVUKr0kugbFTf53O9L',$,'Second mur de pose',$,$,#34,#19,$,.NOTDEFINED.);
ENDSEC;
END-ISO`,
  );
const bytes = Buffer.from(source);
const loaded = await loadIfc(bytes, `${dirname(fileURLToPath(import.meta.resolve("web-ifc")))}/`);

function referencePlacement(revision: ArModelRevision, index: number): ArPhysicalMarkerPlacement {
  const support = revision.metadata.supports.find((s) => s.expressId === (index === 0 ? 20 : 35));
  if (!support) throw new Error("Support IFC de référence absent.");
  const draft = newPhysicalDraft(revision, index === 0 ? "qr" : "apriltag", 42);
  const side = index === 0 ? 0.1 : 0.12;
  const spatial = {
    ...draft.spatial,
    pattern:
      index === 0
        ? { type: "qr" as const, content: "smartsite:phase1-reference:qr" }
        : draft.spatial.pattern,
    symbol: { widthMeters: side, heightMeters: side },
    bimMarker: rotateMarkerOnSupport(
      {
        position: { x: index === 0 ? 9 : 17, y: 4.5, z: -19.9 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
      },
      index === 0 ? 15 : -23,
    ),
  };
  const initial = { ...draft, spatial, support, positioned: true };
  const dimensions = automaticDimensions(faceEdges(loaded.group, revision, initial), initial);
  const height = dimensions.find((d) => d.kind === "bottom-edge");
  if (!height) throw new Error("Référence basse IFC absente.");
  const bimMarker = positionForMarkerDimension(spatial.bimMarker, spatial.symbol, height, 1.4);
  const finalSpatial = { ...spatial, bimMarker, installationDimensions: dimensions };
  const problem = physicalDraftError(loaded.group, revision, { ...initial, spatial: finalSpatial });
  if (problem) throw new Error(problem);
  return {
    id: `10000000-0000-4000-8000-00000000000${String(index + 1)}`,
    markerId: `20000000-0000-4000-8000-00000000000${String(index + 1)}`,
    modelRevisionId: revision.id,
    siteId: revision.siteId,
    name: index === 0 ? "QR - mur avec ouverture" : "AprilTag 42 - second mur",
    spatial: finalSpatial,
    support,
    installationStatus: "planned",
    reviewStatus: "current",
    reviewReason: null,
    version: 1,
    createdAt: revision.createdAt,
    updatedAt: revision.createdAt,
  };
}

try {
  if (!loaded.metadata) throw new Error(loaded.metadataError ?? "Métadonnées IFC absentes.");
  const revision: ArModelRevision = {
    id: "30000000-0000-4000-8000-000000000001",
    siteId: "30000000-0000-4000-8000-000000000002",
    modelId: "30000000-0000-4000-8000-000000000003",
    lineageId: "30000000-0000-4000-8000-000000000004",
    siteName: "Chantier de référence SmartSite",
    fileSha256: createHash("sha256").update(bytes).digest("hex"),
    metadata: loaded.metadata,
    createdAt: "2026-12-05T00:00:00Z",
    revisionNumber: 1,
    previousRevisionId: null,
    supersededByRevisionId: null,
  };
  const markers = [referencePlacement(revision, 0), referencePlacement(revision, 1)];
  const controlPoints = [
    { name: "Angle inférieur gauche mur 1", position: { x: 8, y: 3, z: -19.9 } },
    { name: "Angle supérieur droit mur 1", position: { x: 12, y: 6, z: -19.9 } },
    { name: "Angle inférieur droit mur 2", position: { x: 19, y: 3, z: -19.9 } },
    { name: "Angle arrière supérieur gauche mur 2", position: { x: 15, y: 6, z: -20.1 } },
  ];
  await mkdir(output, { recursive: true });
  await writeFile(new URL("reference.ifc", output), bytes);
  await writeFile(
    new URL("reference.json", output),
    JSON.stringify({ fixtureVersion: 1, revision, markers, controlPoints }, null, 2) + "\n",
  );
  const input = { paper: "A4", revision, model: loaded.group, name: "reference.ifc" } as const;
  await writeFile(
    new URL("installation.pdf", output),
    await physicalMarkerPdf({ ...input, markers, kind: "book" }),
  );
  for (const [i, marker] of markers.entries()) {
    await writeFile(
      new URL(i === 0 ? "qr.pdf" : "apriltag.pdf", output),
      await physicalMarkerPdf({ ...input, markers: [marker], kind: "sheet" }),
    );
  }
} finally {
  disposeIfc(loaded.group);
}
