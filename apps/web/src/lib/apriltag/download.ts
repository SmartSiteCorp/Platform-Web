import { validateArCalibration, type ArCalibration } from "@smartsite/shared";
import { PDFDocument, PrintScaling, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import family from "./tag36h11.json";

const mm = (value: number) => (value * 72) / 25.4;

function drawTag(page: PDFPage, id: number, side: number, x: number, y: number) {
  const hex = family.codes[id];
  if (!Number.isInteger(id) || !hex) throw new Error("Identifiant AprilTag invalide.");
  const code = BigInt(`0x${hex}`);
  const cell = side / 8;
  page.drawRectangle({ x, y, width: side, height: side, color: rgb(0, 0, 0) });
  family.x.forEach((column, index) => {
    const row = family.y[index];
    if (row !== undefined && (code & (1n << BigInt(35 - index))) !== 0n)
      page.drawRectangle({
        x: x + column * cell,
        y: y + (7 - row) * cell,
        width: cell,
        height: cell,
        color: rgb(1, 1, 1),
      });
  });
}

export async function aprilTagsPdf(calibration: ArCalibration): Promise<Uint8Array<ArrayBuffer>> {
  const invalid = validateArCalibration(calibration);
  if (invalid) throw new Error(invalid);
  const { sizeMeters, ids } = calibration.aprilTags;
  const side = mm(sizeMeters * 1000);
  const quiet = side / 8;
  const width = Math.max(mm(210), side + 2 * quiet + mm(20));
  const height = Math.max(mm(297), side + 2 * quiet + mm(100));
  const pdf = await PDFDocument.create();
  pdf.setTitle("AprilTags A, B et C - preparation AR");
  pdf.setCreator("SmartSite");
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const response = await fetch("/logo.png");
  if (!response.ok) throw new Error("Le logo SmartSite est indisponible.");
  const logo = await pdf.embedPng(new Uint8Array(await response.arrayBuffer()));
  const logoSize = logo.scaleToFit(mm(35), mm(35));
  for (const label of ["A", "B", "C"] as const) {
    const page = pdf.addPage([width, height]);
    page.drawImage(logo, {
      x: width - mm(10) - logoSize.width,
      y: height - mm(3) - logoSize.height,
      ...logoSize,
    });
    const x = (width - side) / 2;
    const y = height - mm(45) - quiet - side;
    page.drawText(`Repère ${label} - AprilTag ${String(ids[label])}`, {
      x: mm(10),
      y: height - mm(18),
      font: bold,
      size: 20,
    });
    page.drawText(`tag36h11 | Carré noir : ${String(sizeMeters * 1000)} mm`, {
      x: mm(10),
      y: height - mm(28),
      font,
      size: 11,
    });
    drawTag(page, ids[label], side, x, y);
    const lines = [
      `Placer le centre du marqueur au point ${label} dans le réel.`,
      "Imprimer à 100 %, taille réelle, sans ajustement à la page.",
      "Vérifier au mètre le côté du carré noir avant la pose.",
      "Utiliser un papier adapté aux dimensions de cette page.",
    ];
    lines.forEach((text, index) => {
      page.drawText(text, { x: mm(10), y: y - quiet - mm(10 + index * 6), font, size: 10 });
    });
  }
  await pdf.attach(
    Uint8Array.from(new TextEncoder().encode(`${family.source}\n\n${family.license}`)),
    "AprilTag-LICENSE.txt",
    { mimeType: "text/plain" },
  );
  return new Uint8Array(await pdf.save());
}

export async function downloadAprilTags(calibration: ArCalibration): Promise<void> {
  const bytes = await aprilTagsPdf(calibration);
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "apriltags-A-B-C.pdf";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
