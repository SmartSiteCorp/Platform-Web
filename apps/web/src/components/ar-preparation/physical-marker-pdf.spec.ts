import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream, PrintScaling } from "pdf-lib";
import { expect, it } from "vitest";
import { markerFixture } from "./marker-test-fixtures";
import { physicalMarkerPdf } from "./physical-marker-pdf";
import { mm, printLayout } from "./physical-marker-pdf-print";
import { installationGeometry } from "./physical-marker-pdf-view";
import { Quaternion, Vector3 } from "three";

it("keeps the original symbol scale and refuses a smaller paper format", () => {
  const { placement } = markerFixture();
  const marker = {
    ...placement,
    spatial: {
      ...placement.spatial,
      symbol: { widthMeters: 0.2, heightMeters: 0.2 },
      pattern: { type: "apriltag" as const, family: "tag36h11" as const, tagId: 42 },
    },
  };
  expect(() => printLayout(marker, "A4")).toThrow("trop grande");
  const layout = printLayout(marker, "A3");
  expect(layout.motif).toBe(200);
  expect(layout.footprint).toBe(250);
  expect(layout.grid.quiet).toBe(1);
  expect(layout.grid.dark).toHaveLength(64);
});

it("preserves printed up and the symbol width on a tilted support with marker roll", () => {
  const { placement, revision, model, mesh } = markerFixture();
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 6);
  mesh.quaternion.copy(tilt);
  const q = tilt
    .clone()
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 4));
  const marker = {
    ...placement,
    spatial: {
      ...placement.spatial,
      bimMarker: {
        ...placement.spatial.bimMarker,
        rotation: { x: q.x, y: q.y, z: q.z, w: q.w },
      },
    },
  };
  const view = installationGeometry(model, revision, marker);
  expect(view.edges).toHaveLength(4);
  expect(view.arrow.b.x).toBeCloseTo(-Math.SQRT1_2 * 0.1);
  expect(view.arrow.b.y).toBeCloseTo(Math.SQRT1_2 * 0.1);
  const [a, b] = view.corners;
  expect(Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0))).toBeCloseTo(0.2);
});

it.each(["A4", "A3"] as const)(
  "exports a scoped two-marker book on %s at actual print scale",
  async (paper) => {
    const { placement, revision, model } = markerFixture();
    const marker = {
      ...placement,
      spatial: { ...placement.spatial, symbol: { widthMeters: 0.1, heightMeters: 0.1 } },
    };
    const input = {
      kind: "book" as const,
      paper,
      markers: [marker, { ...marker, reviewStatus: "needs-review" as const }],
      revision,
      model,
      name: "Mur d’essai",
    };
    const saved = await PDFDocument.load(await physicalMarkerPdf(input));
    expect(saved.getPageCount()).toBe(4);
    expect(saved.getPage(1).getWidth()).toBeCloseTo(mm(paper === "A4" ? 210 : 297));
    expect(saved.getPage(1).getHeight()).toBeCloseTo(mm(paper === "A4" ? 297 : 420));
    expect(saved.catalog.getOrCreateViewerPreferences().getPrintScaling()).toBe(PrintScaling.None);
    const contents = saved.getPage(3).node.Contents();
    if (!(contents instanceof PDFArray)) throw new Error("Missing vector drawing stream");
    const operators = new TextDecoder().decode(
      decodePDFRawStream(contents.lookup(0, PDFRawStream)).decode(),
    );
    const encoded = Array.from("ARCHIVE - NE PAS INSTALLER", (char) =>
      char.charCodeAt(0).toString(16).padStart(2, "0"),
    )
      .join("")
      .toUpperCase();
    expect(operators).toContain(`<${encoded}>`);
    await expect(
      physicalMarkerPdf({ ...input, markers: [{ ...marker, siteId: "other" }] }),
    ).rejects.toThrow("chantier");
  },
);
