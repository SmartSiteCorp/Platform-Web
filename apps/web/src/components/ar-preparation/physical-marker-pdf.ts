import { PDFDocument, PrintScaling, StandardFonts, type PDFPage, type PDFFont } from "pdf-lib";
import type { ArModelRevision, ArPhysicalMarkerPlacement } from "@smartsite/shared";
import type { Group } from "three";
import family from "@/lib/apriltag/tag36h11.json";
import { dimensionLabels } from "./marker-dimension-overlay";
import {
  drawPrintPage,
  mm,
  paperSizes,
  physicalPatternName,
  printLayout,
  type MarkerPaper,
} from "./physical-marker-pdf-print";
import { drawInstallationView, installationGeometry } from "./physical-marker-pdf-view";
import { markerRoll } from "./marker-surface";
import {
  hasIndependentInstallationReferences,
  installationOriginLabels,
} from "./physical-marker-pdf-references";

export type MarkerPdfKind = "print" | "sheet" | "book";
interface PdfInput {
  readonly kind: MarkerPdfKind;
  readonly paper: MarkerPaper;
  readonly revision: ArModelRevision;
  readonly name: string;
  readonly model: Group;
  readonly markers: readonly ArPhysicalMarkerPlacement[];
}

function writer(page: PDFPage, font: PDFFont) {
  return (value: string, x: number, y: number, size = 10) => {
    const text = Array.from(value, (character) => {
      try {
        font.encodeText(character);
        return character;
      } catch {
        return "?";
      }
    }).join("");
    const lines: string[] = [];
    let line = "";
    for (const char of text) {
      if (font.widthOfTextAtSize(line + char, size) > page.getWidth() - mm(x + 10)) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
    lines.push(line);
    lines.slice(0, 2).forEach((textLine, i) => {
      page.drawText(textLine, { x: mm(x), y: mm(y - i * 4), size, font });
    });
  };
}

function outdated(marker: ArPhysicalMarkerPlacement, revision: ArModelRevision) {
  return marker.reviewStatus === "needs-review" || Boolean(revision.supersededByRevisionId);
}

function drawSheet(
  page: PDFPage,
  font: PDFFont,
  input: PdfInput,
  marker: ArPhysicalMarkerPlacement,
  date: string,
) {
  const { model, revision, paper } = input;
  const [width, height] = paperSizes[paper];
  const write = writer(page, font);
  const geometry = installationGeometry(model, revision, marker);
  const status = outdated(marker, revision)
    ? "À VÉRIFIER - RÉVISION OBSOLÈTE - NE PAS INSTALLER"
    : marker.installationStatus === "removed"
      ? "MARQUEUR RETIRÉ - NE PAS INSTALLER"
      : "Placement préparé dans le BIM";
  write("Fiche d’installation du marqueur", 10, height - 15, 17);
  write(status, 10, height - 24, 11);
  write(`Chantier : ${revision.siteName ?? revision.siteId}`, 10, height - 34);
  write(`Maquette : ${input.name}`, 10, height - 44);
  write(`Révision ${String(revision.revisionNumber)} | ${revision.id}`, 10, height - 54);
  write(`Marqueur : ${marker.name} | ${physicalPatternName(marker)}`, 10, height - 64);
  write(`Identifiant : ${marker.markerId} | Générée le ${date}`, 10, height - 74);
  write(
    `Support : ${marker.support.name ?? marker.support.ifcClass} (#${String(marker.support.expressId)})`,
    10,
    height - 84,
  );
  write(
    `GlobalId : ${marker.support.globalId ?? "non renseigné"} | Niveau : ${marker.support.level?.name ?? "non renseigné"}`,
    10,
    height - 94,
  );
  const { footprint, motif } = printLayout(marker, paper);
  write(
    `Motif : ${motif.toFixed(3)} mm | Empreinte : ${footprint.toFixed(3)} mm`,
    10,
    height - 104,
  );
  const roll = markerRoll(marker.spatial.bimMarker);
  write(
    `Vue de face (schéma) | Rotation du motif : ${roll.toFixed(2)}° (sens antihoraire positif)`,
    10,
    height - 113,
  );
  const legendHeight = 32 + 7 * geometry.dimensions.length;
  drawInstallationView(page, write, geometry, width, legendHeight, height - 117 - legendHeight);
  geometry.dimensions.forEach(({ dimension, distance }, i) => {
    const element = revision.metadata.supports.find((s) => s.expressId === dimension.expressId);
    const label =
      dimension.kind === "floor"
        ? "Surface IFC (sol fini non confirmé)"
        : dimensionLabels[dimension.kind];
    write(
      `${String(i + 1)}. ${label} #${String(dimension.expressId)} | ${installationOriginLabels[dimension.origin]} | ${(distance * 1000).toFixed(2)} mm | ${element?.name ?? element?.ifcClass ?? ""}`,
      10,
      legendHeight - 4 - 7 * i,
      9,
    );
  });
  if (
    !hasIndependentInstallationReferences(marker) ||
    !geometry.edges.length ||
    geometry.dimensions.some(
      ({ dimension }) =>
        !revision.metadata.supports.some((s) => s.expressId === dimension.expressId),
    )
  )
    write("Références insuffisantes : faire confirmer le placement avant la pose.", 10, 19, 9);
  write(
    "Reporter les cotes depuis les références repérées, puis vérifier le sens HAUT.",
    10,
    11,
    9,
  );
}

export async function physicalMarkerPdf(input: PdfInput): Promise<Uint8Array<ArrayBuffer>> {
  const { kind, markers, paper, revision } = input;
  if (!markers.length) throw new Error("Aucun marqueur enregistré à exporter.");
  for (const marker of markers) {
    if (marker.siteId !== revision.siteId || marker.modelRevisionId !== revision.id)
      throw new Error("Le marqueur ne correspond pas au chantier et à la révision affichés.");
    printLayout(marker, paper);
  }
  const pdf = await PDFDocument.create();
  pdf.setTitle("SmartSite - Marqueurs physiques");
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const date = new Date().toISOString().slice(0, 10);
  const [width, height] = paperSizes[paper];
  for (const marker of markers) {
    if (kind !== "print")
      drawSheet(pdf.addPage([mm(width), mm(height)]), font, input, marker, date);
    const page = pdf.addPage([mm(width), mm(height)]);
    const write = writer(page, font);
    drawPrintPage(page, write, marker, paper);
    if (outdated(marker, revision) || marker.installationStatus === "removed")
      write("ARCHIVE - NE PAS INSTALLER", 119, 18);
  }
  if (markers.some((marker) => marker.spatial.pattern.type === "apriltag"))
    await pdf.attach(
      new TextEncoder().encode(`${family.source}\n\n${family.license}`),
      "AprilTag-LICENSE.txt",
      { mimeType: "text/plain" },
    );
  return new Uint8Array(await pdf.save());
}
