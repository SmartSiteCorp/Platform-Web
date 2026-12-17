import { defaultArCalibration } from "@smartsite/shared";
import { PDFDocument, PrintScaling } from "pdf-lib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { aprilTagsPdf } from "./download";

beforeEach(async () => {
  const logo = await readFile("public/logo.png");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(Uint8Array.from(logo).buffer),
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("génère trois pages PDF sans mise à l’échelle et préserve la taille configurée", async () => {
  const calibration = defaultArCalibration();
  calibration.aprilTags = { family: "tag36h11", sizeMeters: 0.15, ids: { A: 10, B: 123, C: 586 } };
  const bytes = await aprilTagsPdf(calibration);
  expect(new TextDecoder().decode(bytes.slice(0, 8))).toBe("%PDF-1.7");
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(3);
  expect(pdf.catalog.getOrCreateViewerPreferences().getPrintScaling()).toBe(PrintScaling.None);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo((210 * 72) / 25.4);
  const largePdf = await PDFDocument.load(await aprilTagsPdf(defaultArCalibration()));
  expect(largePdf.getPage(0).getWidth()).toBeCloseTo((270 * 72) / 25.4);
});

it("refuse les configurations invalides avant de générer un fichier", async () => {
  const calibration = defaultArCalibration();
  calibration.aprilTags.ids.C = 0;
  await expect(aprilTagsPdf(calibration)).rejects.toThrow();
});
