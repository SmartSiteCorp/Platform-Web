import { describe, expect, it } from "vitest";
import {
  alignArBimFromMarker,
  assertArPose,
  bimPointToIfcWorld,
  bimPoseToViewer,
  composeArPoses,
  identityArPose,
  ifcWorldPointToBim,
  inverseArPose,
  normalizeArQuaternion,
  reflectArPoseZ,
  transformArPoint,
  viewerPoseToBim,
  type ArQuaternion,
  type ArRigidPose,
  type ArVector3,
} from "./ar-spatial.js";
import { arMatrixToPose, arPoseToMatrix } from "./ar-spatial-matrix.js";

function vector(actual: ArVector3, expected: ArVector3, digits = 10) {
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
  expect(actual.z).toBeCloseTo(expected.z, digits);
}

const half = Math.SQRT1_2;
const z90: ArQuaternion = { x: 0, y: 0, z: half, w: half };
const wall: ArRigidPose = { position: { x: 10, y: 2, z: -3 }, rotation: z90 };

describe("rigid spatial contract", () => {
  it("composes rotations and translations in column-vector order", () => {
    const child = { ...identityArPose(), position: { x: 2, y: 0, z: 0 } };
    const combined = composeArPoses(wall, child);
    vector(combined.position, { x: 10, y: 4, z: -3 });
    const probe = { x: 1, y: -3, z: 5 };
    vector(
      transformArPoint(combined, probe),
      transformArPoint(wall, transformArPoint(child, probe)),
    );
    vector(transformArPoint(inverseArPose(wall), transformArPoint(wall, probe)), probe);
  });

  it("preserves BIM pose across two unrelated viewer origins", () => {
    for (const offset of [100, -500_000]) {
      const coordination = { ...identityArPose(), position: { x: offset, y: -8, z: 20 } };
      const displayed = bimPoseToViewer(wall, coordination);
      const restored = viewerPoseToBim(displayed, coordination);
      vector(restored.position, wall.position);
      vector(transformArPoint(restored, { x: 1, y: 0, z: 0 }), { x: 10, y: 3, z: -3 });
      expect(wall.position.x).toBe(10);
    }
  });

  it("solves AR/BIM from a known complete marker pose at scale 1", () => {
    const expected = {
      position: { x: -7, y: 4, z: 10 },
      rotation: { x: half, y: 0, z: 0, w: half },
    };
    const observed = composeArPoses(expected, wall);
    const solved = alignArBimFromMarker(observed, wall);
    // Independent points, not only the marker origin.
    for (const p of [
      { x: 0, y: 0, z: 0 },
      { x: 3, y: -2, z: 7 },
      { x: -6, y: 1, z: 2 },
    ])
      vector(transformArPoint(solved, p), transformArPoint(expected, p));
    const p0 = transformArPoint(solved, { x: 0, y: 0, z: 0 });
    const p1 = transformArPoint(solved, { x: 3, y: 4, z: 0 });
    expect(Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z)).toBeCloseTo(5);
  });

  it("reflects both coordinate bases, including rotation, and is involutive", () => {
    const pose = {
      position: wall.position,
      rotation: normalizeArQuaternion({ x: 1, y: 2, z: 3, w: 4 }),
    };
    const reflected = reflectArPoseZ(pose);
    const p = { x: 2, y: 3, z: 4 };
    const target = transformArPoint(pose, p);
    vector(transformArPoint(reflected, { ...p, z: -p.z }), { ...target, z: -target.z });
    expect(reflectArPoseZ(reflected)).toEqual(pose);
  });

  it.each([1, 0.001])("converts resolved IFC world units %s without recentering", (unit) => {
    const source = { x: 10 / unit, y: 20 / unit, z: 3 / unit };
    const bim = ifcWorldPointToBim(source, unit);
    expect(bim).toEqual({ x: 10, y: 3, z: -20 });
    vector(bimPointToIfcWorld(bim, unit), source);
  });

  it.each([0, -1, NaN, Infinity])("rejects invalid source unit %s", (unit) => {
    expect(() => ifcWorldPointToBim(wall.position, unit)).toThrow();
    expect(() => bimPointToIfcWorld(wall.position, unit)).toThrow();
  });

  it("rejects non-finite coordinates and non-unit or zero rotations", () => {
    for (const x of [NaN, Infinity, -Infinity])
      expect(() => {
        assertArPose({ ...wall, position: { ...wall.position, x } });
      }).toThrow();
    for (const w of [0, 2, NaN, Infinity])
      expect(() => {
        assertArPose({ ...wall, rotation: { x: 0, y: 0, z: 0, w } });
      }).toThrow();
    expect(() => normalizeArQuaternion({ x: 0, y: 0, z: 0, w: 0 })).toThrow();
    expect(normalizeArQuaternion({ x: 0, y: 0, z: 0, w: -4 }).w).toBe(1);
  });
});

describe("column-major matrix boundary", () => {
  it.each([
    { x: 0, y: 0, z: 0, w: 1 },
    z90,
    { x: 1, y: 0, z: 0, w: 0 },
    { x: 0, y: 1, z: 0, w: 0 },
    { x: 0, y: 0, z: 1, w: 0 },
    normalizeArQuaternion({ x: -1, y: 2, z: 3, w: -4 }),
  ])("round trips rotation %j including 180 degrees", (rotation) => {
    const pose = { position: wall.position, rotation };
    const m = arPoseToMatrix(pose);
    expect(m.slice(12)).toEqual([10, 2, -3, 1]);
    const restored = arMatrixToPose(m);
    for (const p of [
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 },
    ])
      vector(transformArPoint(restored, p), transformArPoint(pose, p));
  });

  it.each([
    [0, 2],
    [4, 0.2],
    [0, -1],
    [3, 0.1],
    [15, 2],
    [12, NaN],
    [8, Infinity],
  ])("rejects scale/shear/reflection/projective/nonfinite coefficient %s=%s", (index, value) => {
    const m = [...arPoseToMatrix(identityArPose())];
    m[index] = value;
    expect(() => arMatrixToPose(m)).toThrow();
  });

  it("rejects incomplete matrices and exports the known quarter turn", () => {
    expect(() => arMatrixToPose([1, 0])).toThrow();
    const sparse = [...arPoseToMatrix(identityArPose())];
    Reflect.deleteProperty(sparse, "12");
    expect(() => arMatrixToPose(sparse)).toThrow();
    const m = arPoseToMatrix(wall);
    vector({ x: m[0], y: m[1], z: m[2] }, { x: 0, y: 1, z: 0 });
    vector({ x: m[4], y: m[5], z: m[6] }, { x: -1, y: 0, z: 0 });
  });
});
