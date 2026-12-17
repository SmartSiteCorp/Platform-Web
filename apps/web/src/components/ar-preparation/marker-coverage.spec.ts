import { expect, it } from "vitest";
import { rectangleCoverage } from "./marker-coverage";

it("covers a rectangle with arbitrary triangle winding and repeated faces", () => {
  const coverage = rectangleCoverage(2, 2);
  const first = [
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: 1, y: 1 },
  ];
  for (let i = 0; i < 10; i++) coverage.add(first);
  expect(coverage.covered()).toBe(false); // Duplicate triangles cannot hide an uncovered half.
  coverage.add([
    { x: -1, y: -1 },
    { x: -1, y: 1 },
    { x: 1, y: 1 },
  ]);
  expect(coverage.covered()).toBe(true);
});

it("rejects an internal opening even when every marker corner lies on the support", () => {
  const coverage = rectangleCoverage(2, 2);
  const addRectangle = (x0: number, y0: number, x1: number, y1: number) => {
    coverage.add([
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
    ]);
    coverage.add([
      { x: x0, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ]);
  };
  addRectangle(-1, -1, 1, -0.2);
  addRectangle(-1, 0.2, 1, 1);
  addRectangle(-1, -0.2, -0.2, 0.2);
  addRectangle(0.2, -0.2, 1, 0.2);
  expect(coverage.covered()).toBe(false);
  addRectangle(-0.2, -0.2, 0.2, 0.2);
  expect(coverage.covered()).toBe(true);
});

it.each([0, -1, Infinity, NaN])("rejects invalid rectangle dimension %s", (width) => {
  expect(() => rectangleCoverage(width, 1)).toThrow();
});
