import {
  fill,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingRgbColor,
  type PDFPage,
} from "pdf-lib";
import { markerPatternGrid, printedMarkerSide } from "./marker-pattern";
import type { ArPhysicalMarkerPlacement } from "@smartsite/shared";

export const mm = (value: number) => (value * 72) / 25.4;
export const paperSizes = { A4: [210, 297], A3: [297, 420] } as const;
export type MarkerPaper = keyof typeof paperSizes;
export type WritePdfText = (text: string, x: number, y: number, size?: number) => void;

export function printLayout(marker: ArPhysicalMarkerPlacement, paper: MarkerPaper) {
  const [width, height] = paperSizes[paper];
  const grid = markerPatternGrid(marker.spatial.pattern);
  const motif = marker.spatial.symbol.widthMeters * 1000;
  const footprint = printedMarkerSide(motif, grid);
  if (footprint > Math.min(width - 20, height - 79))
    throw new Error(
      `${marker.name} : empreinte de ${footprint.toFixed(2)} mm trop grande pour ${paper} à 100 %.`,
    );
  return { grid, motif, footprint, left: (width - footprint) / 2, bottom: height - 46 - footprint };
}

export function physicalPatternName(marker: ArPhysicalMarkerPlacement) {
  const pattern = marker.spatial.pattern;
  return pattern.type === "qr" ? "QR Code" : `AprilTag tag36h11 n° ${String(pattern.tagId)}`;
}

export function drawPrintPage(
  page: PDFPage,
  write: WritePdfText,
  marker: ArPhysicalMarkerPlacement,
  paper: MarkerPaper,
) {
  const { grid, motif, footprint, left, bottom } = printLayout(marker, paper);
  const [, height] = paperSizes[paper];
  write(`Motif à imprimer - ${physicalPatternName(marker)}`, 10, height - 15, 17);
  write(
    `Motif : ${motif.toFixed(3)} mm | Empreinte avec marge : ${footprint.toFixed(3)} mm`,
    10,
    height - 24,
  );
  write(`ID : ${marker.markerId}`, 10, height - 31);
  write("HAUT DU MOTIF", left, bottom + footprint + 3);
  const cell = motif / grid.count;
  page.drawRectangle({
    x: mm(left),
    y: mm(bottom),
    width: mm(footprint),
    height: mm(footprint),
    color: rgb(1, 1, 1),
  });
  const modules = grid.dark.flatMap((dark, i) =>
    dark
      ? [
          rectangle(
            mm(left + (grid.quiet + (i % grid.count)) * cell),
            mm(bottom + (grid.quiet + grid.count - 1 - Math.floor(i / grid.count)) * cell),
            mm(cell),
            mm(cell),
          ),
        ]
      : [],
  );
  // Fill the compound path once to avoid white antialias seams between modules.
  page.pushOperators(
    pushGraphicsState(),
    setFillingRgbColor(0, 0, 0),
    ...modules,
    fill(),
    popGraphicsState(),
  );
  write("Imprimer à 100 %, taille réelle, sans ajustement automatique.", 10, 25);
  write("Contrôle : mesurer 100 mm entre les traits extrêmes.", 10, 19);
  page.drawLine({
    start: { x: mm(10), y: mm(12) },
    end: { x: mm(110), y: mm(12) },
    thickness: 0.6,
  });
  for (let i = 0; i <= 10; i++) {
    const x = mm(10 + i * 10);
    page.drawLine({
      start: { x, y: mm(12) },
      end: { x, y: mm(i % 5 === 0 ? 16 : 14) },
      thickness: 0.6,
    });
  }
}
