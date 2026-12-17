import { describe, expect, it } from "vitest";
import {
  enforceMarkerDimensions,
  measureMarkerDimension,
  positionForMarkerDimension,
} from "./marker-dimension";

const pose = { position: { x: 2, y: 1, z: 3 }, rotation: { x: 0, y: 0, z: 0, w: 1 } };
const size = { widthMeters: 0.2, heightMeters: 0.2 };
const floor = {
  origin: "bottom",
  reference: { x: 0, y: 0, z: 0 },
  axis: { x: 0, y: 1, z: 0 },
} as const;

describe("marker dimensions", () => {
  it("measures from the lower edge and moves within the support plane", () => {
    expect(measureMarkerDimension(pose, size, floor).distance).toBeCloseTo(0.9);
    const updated = positionForMarkerDimension(pose, size, floor, 1.4);
    expect(measureMarkerDimension(updated, size, floor).distance).toBeCloseTo(1.4);
    expect(updated.position.z).toBe(pose.position.z);
    expect(updated.rotation).toEqual(pose.rotation);
  });

  it("rejects displacement constrained to the support normal", () => {
    expect(() =>
      positionForMarkerDimension(pose, size, { ...floor, axis: { x: 0, y: 0, z: 1 } }, 1),
    ).toThrow("incompatible");
  });

  it("measures a rotated marker from its selected physical edge", () => {
    const rotated = { ...pose, rotation: { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 } };
    expect(measureMarkerDimension(rotated, size, floor).distance).toBeCloseTo(1);
    expect(
      measureMarkerDimension(rotated, size, { ...floor, origin: "left" }).distance,
    ).toBeCloseTo(0.9);
  });

  it("moves an inclined marker without leaving its support", () => {
    const tilted = {
      ...pose,
      rotation: { x: Math.sin(Math.PI / 8), y: 0, z: 0, w: Math.cos(Math.PI / 8) },
    };
    const moved = positionForMarkerDimension(tilted, size, floor, 2);
    expect(measureMarkerDimension(moved, size, floor).distance).toBeCloseTo(2);
    expect(moved.position.y - pose.position.y).toBeCloseTo(moved.position.z - pose.position.z);
  });

  it("maintains two independent locks and rejects contradictory distances", () => {
    const height = { ...floor, lockedMeters: 1.5 };
    const width = { ...floor, axis: { x: 1, y: 0, z: 0 }, lockedMeters: 2.5 };
    const moved = enforceMarkerDimensions(pose, size, [height, width]);
    expect(moved.position).toEqual({ x: 2.5, y: 1.6, z: 3 });
    expect(() =>
      enforceMarkerDimensions(pose, size, [height, { ...height, lockedMeters: 2 }]),
    ).toThrow("incompatibles");
  });
});
