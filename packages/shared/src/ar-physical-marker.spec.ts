import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  assertPhysicalMarkerSpatialContract,
  defaultMarkerDimensionOrigins,
  markerBimDimensionOrigin,
  markerDimensionOrigins,
  markerLocalDimensionOrigin,
  type PhysicalMarkerSpatialContract,
  type PhysicalMarkerSpatialInput,
} from "./ar-physical-marker.js";
import { identityArPose } from "./ar-spatial.js";
import { validateArPoints, type ArConfiguration } from "./ar-preparation.js";

const size = { widthMeters: 0.2, heightMeters: 0.2 };
function fixture(): PhysicalMarkerSpatialContract {
  return JSON.parse(
    readFileSync(
      new URL("../../../fixtures/ar/physical-marker-spatial-v1.json", import.meta.url),
      "utf8",
    ),
  ) as PhysicalMarkerSpatialContract;
}

describe("physical marker spatial contract", () => {
  it("rejects unsupported version and coordinate conventions", () => {
    const value = fixture();
    const invalid: PhysicalMarkerSpatialInput[] = [
      { ...value, contract: "historical-abc" },
      { ...value, schemaVersion: 2 },
      { ...value, coordinateSystem: { ...value.coordinateSystem, frame: "viewer" } },
      { ...value, coordinateSystem: { ...value.coordinateSystem, unit: "millimeter" } },
      { ...value, coordinateSystem: { ...value.coordinateSystem, upAxis: "Z" } },
      { ...value, coordinateSystem: { ...value.coordinateSystem, handedness: "left" } },
      { ...value, pattern: { type: "apriltag", family: "tag16h5", tagId: 1 } },
    ];
    for (const candidate of invalid)
      expect(() => {
        assertPhysicalMarkerSpatialContract(candidate);
      }).toThrow();
  });
  it("loads an interoperable versioned JSON fixture without requiring A/B/C", () => {
    const value = fixture();
    expect(() => {
      assertPhysicalMarkerSpatialContract(value);
    }).not.toThrow();
    expect(JSON.parse(JSON.stringify(value))).toEqual(value);
    expect(() => {
      assertPhysicalMarkerSpatialContract({
        ...value,
        pattern: { type: "qr", content: "smartsite:marker:example" },
      });
    }).not.toThrow();
  });

  it.each([-1, 587, 1.5, NaN])("rejects invalid tag id %s", (tagId) => {
    expect(() => {
      assertPhysicalMarkerSpatialContract({
        ...fixture(),
        pattern: { type: "apriltag", family: "tag36h11", tagId },
      });
    }).toThrow();
  });

  it("rejects missing revision, empty QR, invalid dimensions and non-unit pose", () => {
    const value = fixture();
    const invalid = [
      { ...value, modelRevisionId: " " },
      { ...value, pattern: { type: "qr" as const, content: " " } },
      { ...value, symbol: { widthMeters: 0, heightMeters: 0 } },
      { ...value, symbol: { widthMeters: NaN, heightMeters: 0.2 } },
      { ...value, symbol: { widthMeters: 0.2, heightMeters: 0.3 } },
      { ...value, bimMarker: { ...identityArPose(), rotation: { x: 0, y: 0, z: 0, w: 2 } } },
    ];
    for (const candidate of invalid)
      expect(() => {
        assertPhysicalMarkerSpatialContract(candidate);
      }).toThrow();
  });
});

describe("historical compatibility", () => {
  it("preserves historical three-point viewer-space semantics", () => {
    const configuration: ArConfiguration = {
      schemaVersion: 1,
      modelId: "historical-model",
      name: "ABC",
      coordinateSystem: {
        unit: "meter",
        upAxis: "Y",
        handedness: "right",
        modelToViewer: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1000, 0, 0, 1],
      },
      points: [
        {
          label: "A",
          position: { x: 0, y: 0, z: 0 },
          description: "",
          expressId: 1,
          vertexIndex: 0,
        },
        {
          label: "B",
          position: { x: 2, y: 0, z: 0 },
          description: "",
          expressId: 1,
          vertexIndex: 1,
        },
        {
          label: "C",
          position: { x: 0, y: 0, z: 3 },
          description: "",
          expressId: 1,
          vertexIndex: 2,
        },
      ],
    };
    const before = JSON.stringify(configuration);
    assertPhysicalMarkerSpatialContract(fixture());
    expect(validateArPoints(configuration.points)).toBeNull();
    expect(JSON.stringify(configuration)).toBe(before);
    expect(configuration.points[0]?.position.x).toBe(0);
  });
});

describe("installation dimension origins", () => {
  it("defaults to left and bottom without moving the mathematical symbol centre", () => {
    expect(defaultMarkerDimensionOrigins).toEqual({ horizontal: "left", vertical: "bottom" });
    expect(markerLocalDimensionOrigin(size, "center")).toEqual({ x: 0, y: 0, z: 0 });
  });

  it.each([
    ["center", 0, 0],
    ["left", -0.1, 0],
    ["right", 0.1, 0],
    ["top", 0, 0.1],
    ["bottom", 0, -0.1],
    ["top-left", -0.1, 0.1],
    ["top-right", 0.1, 0.1],
    ["bottom-left", -0.1, -0.1],
    ["bottom-right", 0.1, -0.1],
  ] as const)("defines %s on the symbol (not its quiet zone)", (origin, x, y) => {
    expect(markerLocalDimensionOrigin(size, origin)).toEqual({ x, y, z: 0 });
  });

  it("transforms all nine origins with the full wall pose, including printed up", () => {
    const pose = { position: { x: 10, y: 2, z: 3 }, rotation: { x: 0, y: 1, z: 0, w: 0 } };
    for (const origin of markerDimensionOrigins) {
      const local = markerLocalDimensionOrigin(size, origin);
      const bim = markerBimDimensionOrigin(pose, size, origin);
      expect(bim.x).toBeCloseTo(10 - local.x);
      expect(bim.y).toBeCloseTo(2 + local.y);
      expect(bim.z).toBeCloseTo(3);
    }
    expect(pose.position).toEqual({ x: 10, y: 2, z: 3 });
  });
});
