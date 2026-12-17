import { expect, it } from "vitest";
import jsQR from "jsqr";
import { markerPatternGrid, printedMarkerSide } from "./marker-pattern";

it.each(["smartsite:marker:abc123", "Chantier été — porte nord"])(
  "encodes a real independently decodable QR: %s",
  (content) => {
    const grid = markerPatternGrid({ type: "qr", content });
    const pixels = (grid.count + 2 * grid.quiet) * 8;
    const rgba = new Uint8ClampedArray(pixels * pixels * 4).fill(255);
    for (let y = 0; y < pixels; y++)
      for (let x = 0; x < pixels; x++) {
        const column = Math.floor(x / 8) - grid.quiet,
          row = Math.floor(y / 8) - grid.quiet;
        const black =
          column >= 0 &&
          row >= 0 &&
          column < grid.count &&
          row < grid.count &&
          grid.dark[row * grid.count + column];
        if (black) {
          const i = (y * pixels + x) * 4;
          rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
        }
      }
    expect(jsQR(rgba, pixels, pixels)?.data).toBe(content);
    expect((printedMarkerSide(0.2, grid) * grid.count) / (grid.count + 2 * grid.quiet)).toBeCloseTo(
      0.2,
      12,
    );
  },
);

it.each([0, 42, 586])("renders tag36h11 id %s at the configured black-square size", (tagId) => {
  const grid = markerPatternGrid({ type: "apriltag", family: "tag36h11", tagId });
  expect(grid.count).toBe(8);
  expect(grid.quiet).toBe(1);
  expect(printedMarkerSide(0.2, grid)).toBe(0.25);
  for (let i = 0; i < 8; i++) {
    expect(grid.dark[i]).toBe(true);
    expect(grid.dark[56 + i]).toBe(true);
    expect(grid.dark[i * 8]).toBe(true);
    expect(grid.dark[i * 8 + 7]).toBe(true);
  }
});

it("rejects invalid QR payloads and AprilTag identifiers", () => {
  expect(() => markerPatternGrid({ type: "qr", content: " " })).toThrow();
  expect(() => markerPatternGrid({ type: "qr", content: "x".repeat(513) })).toThrow();
  expect(() => markerPatternGrid({ type: "apriltag", family: "tag36h11", tagId: 587 })).toThrow();
});
