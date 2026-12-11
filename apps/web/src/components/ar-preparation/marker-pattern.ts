import QRCode from "qrcode";
import type { PhysicalMarkerPattern } from "@smartsite/shared";
import family from "@/lib/apriltag/tag36h11.json";

export interface MarkerPatternGrid {
  readonly count: number;
  readonly quiet: number;
  readonly dark: readonly boolean[];
}

/** Top-left row-major. The symbol dimensions exclude the white quiet zone. */
export function markerPatternGrid(pattern: PhysicalMarkerPattern): MarkerPatternGrid {
  if (pattern.type === "qr") {
    if (!pattern.content.trim() || Array.from(pattern.content).length > 512)
      throw new Error("Contenu QR requis, 512 caractères maximum.");
    const code = QRCode.create(pattern.content, { errorCorrectionLevel: "M" });
    return { count: code.modules.size, quiet: 4, dark: Array.from(code.modules.data, Boolean) };
  }
  const hex = family.codes[pattern.tagId];
  if (!Number.isInteger(pattern.tagId) || !hex)
    throw new Error("AprilTag tag36h11 attendu, identifiant entre 0 et 586.");
  const code = BigInt(`0x${hex}`);
  const dark = Array<boolean>(64).fill(true);
  family.x.forEach((column, i) => {
    const row = family.y[i];
    if (row !== undefined) dark[row * 8 + column] = (code & (1n << BigInt(35 - i))) === 0n;
  });
  return { count: 8, quiet: 1, dark };
}

export function printedMarkerSide(symbolSide: number, grid: MarkerPatternGrid): number {
  return (symbolSide * (grid.count + 2 * grid.quiet)) / grid.count;
}

export function markerCanvas(grid: MarkerPatternGrid): HTMLCanvasElement {
  const pixelsPerCell = 8;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = (grid.count + grid.quiet * 2) * pixelsPerCell;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Le motif du marqueur ne peut pas être dessiné.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000000";
  grid.dark.forEach((dark, i) => {
    if (dark)
      context.fillRect(
        ((i % grid.count) + grid.quiet) * pixelsPerCell,
        (Math.floor(i / grid.count) + grid.quiet) * pixelsPerCell,
        pixelsPerCell,
        pixelsPerCell,
      );
  });
  return canvas;
}
