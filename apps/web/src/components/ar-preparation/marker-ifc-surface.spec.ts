// @vitest-environment node
import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { loadIfc, disposeIfc } from "./ifc-loader";
import { markerSupportError } from "./marker-surface";
import { markerFixture } from "./marker-test-fixtures";
import { automaticDimensions, faceEdges } from "./marker-dimension-references";
import { measureMarkerDimension, positionForMarkerDimension } from "./marker-dimension";
import { newPhysicalDraft } from "./physical-marker-state";

it("loads a larger IFC with hundreds of distinct mesh placements and preserves the opening", async () => {
  const file = new URL(
    "../../../../../fixtures/ar/phase-1-reference/reference.ifc",
    import.meta.url,
  );
  const source = (await readFile(file, "utf8")).replaceAll("\r\n", "\n");
  const walls = Array.from({ length: 256 }, (_, i) => {
    const id = 100 + 4 * i;
    return [
      `#${String(id)}=IFCCARTESIANPOINT((${String(30 + i * 5)}.,20.,3.));`,
      `#${String(id + 1)}=IFCAXIS2PLACEMENT3D(#${String(id)},#2,#3);`,
      `#${String(id + 2)}=IFCLOCALPLACEMENT($,#${String(id + 1)});`,
      `#${String(id + 3)}=IFCWALL('3YvctVUKr0kugbFTf${String(i).padStart(6, "0")}',$,'Mur supplémentaire',$,$,#${String(id + 2)},#19,$,.NOTDEFINED.);`,
    ].join("\n");
  });
  const bytes = Buffer.from(
    source.replace("\nENDSEC;\nEND-ISO", `\n${walls.join("\n")}\nENDSEC;\nEND-ISO`),
  );
  const loaded = await loadIfc(bytes, `${dirname(fileURLToPath(import.meta.resolve("web-ifc")))}/`);
  try {
    if (!loaded.metadata) throw new Error(loaded.metadataError ?? "Metadata missing.");
    expect(loaded.metadata.supports).toHaveLength(258);
    const { revision, spatial } = markerFixture();
    const pose = { ...spatial.bimMarker, position: { x: 10, y: 4.5, z: -19.9 } };
    expect(
      markerSupportError(
        loaded.group,
        { ...revision, metadata: loaded.metadata },
        { ...spatial, bimMarker: pose },
        20,
        0.25,
      ),
    ).toMatch(/ouverture/);
  } finally {
    disposeIfc(loaded.group);
  }
});

it("rejects opening overlap and white-margin overhang on the actual IFC wall mesh", async () => {
  const bytes = await readFile(
    new URL("../../../../../fixtures/ar/installation-wall-m.ifc", import.meta.url),
  );
  const loaded = await loadIfc(bytes, `${dirname(fileURLToPath(import.meta.resolve("web-ifc")))}/`);
  try {
    if (!loaded.metadata) throw new Error(loaded.metadataError ?? "Metadata missing");
    const f = markerFixture(),
      revision = { ...f.revision, metadata: loaded.metadata };
    const spatial = {
      ...f.spatial,
      pattern: { type: "apriltag" as const, family: "tag36h11" as const, tagId: 42 },
    };
    const at = (x: number, y: number) => ({
      ...spatial,
      bimMarker: { ...spatial.bimMarker, position: { x, y, z: -19.9 } },
    });
    expect(markerSupportError(loaded.group, revision, at(9, 4.5), 20, 0.25)).toBeNull();
    expect(markerSupportError(loaded.group, revision, at(10, 4.5), 20, 0.25)).not.toBeNull();
    expect(markerSupportError(loaded.group, revision, at(9.45, 4.5), 20, 0.25)).not.toBeNull();
    expect(markerSupportError(loaded.group, revision, at(8.11, 4.5), 20, 0.25)).not.toBeNull();
    const support = loaded.metadata.supports.find((entry) => entry.expressId === 20);
    if (!support) throw new Error("Missing wall");
    const draft = {
      ...newPhysicalDraft(revision, "apriltag", 42),
      support,
      positioned: true,
      spatial: at(9, 4.5),
    };
    const dimensions = automaticDimensions(faceEdges(loaded.group, revision, draft), draft);
    const opening = dimensions.find((dimension) => dimension.kind === "opening");
    if (!opening) throw new Error("Missing window reference");
    const { bimMarker, symbol } = draft.spatial;
    expect(measureMarkerDimension(bimMarker, symbol, opening).distance).toBeCloseTo(0.4);
    const moved = positionForMarkerDimension(bimMarker, symbol, opening, 0.01);
    expect(
      markerSupportError(loaded.group, revision, { ...draft.spatial, bimMarker: moved }, 20, 0.25),
    ).not.toBeNull();
  } finally {
    disposeIfc(loaded.group);
  }
});
