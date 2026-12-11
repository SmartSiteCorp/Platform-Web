import { afterAll, beforeAll, expect, it } from "vitest";
import request from "supertest";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as T from "three";
import {
  arPoseToMatrix,
  bimPoseToViewer,
  identityArPose,
  normalizeArQuaternion,
  viewerPoseToBim,
  type ArPhysicalMarkerPlacement,
} from "@smartsite/shared";
import { disposeIfc, loadIfc } from "../../../web/src/components/ar-preparation/ifc-loader.js";
import {
  loadPhysicalIfc,
  physicalMarkerDisplayMatrix,
} from "../../../web/src/components/ar-preparation/physical-model-import.js";
import {
  markerBody,
  markerTestContext,
  physicalUrl,
  responseJson,
  supportFixture,
} from "./physical-marker-test-helpers.js";

let ctx: Awaited<ReturnType<typeof markerTestContext>>;
const wasmPath = `${dirname(fileURLToPath(import.meta.resolve("web-ifc")))}/`;
beforeAll(async () => {
  ctx = await markerTestContext();
}, 30_000);
afterAll(async () => {
  await ctx.cleanup();
});

it.each(["m", "mm"] as const)(
  "persists a complete pose from actual IFC %s and reloads it without rounding",
  async (unit) => {
    const bytes = await supportFixture(unit);
    const model = await ctx.upload(bytes);
    const revision = await ctx.prepare(model.id);
    const loaded = await loadPhysicalIfc(bytes, revision, wasmPath);
    try {
      expect(loaded.metadata?.metersPerSourceUnit).toBe(unit === "m" ? 1 : 0.001);
      expect(loaded.metadata?.supports[0]).toMatchObject({
        expressId: 20,
        globalId: "1YvctVUKr0kugbFTf53O9L",
        ifcClass: "IfcWall",
        name: "Installation wall",
        level: { name: "Level 01", elevationMeters: 3 },
      });
      loaded.group.updateMatrixWorld(true);
      const mesh = loaded.group.children[0];
      if (!(mesh instanceof T.Mesh)) throw new Error("Actual IFC mesh missing.");
      const actualMesh = mesh as T.Mesh;
      const point = new T.Vector3()
        .fromBufferAttribute(actualMesh.geometry.getAttribute("position"), 0)
        .applyMatrix4(mesh.matrixWorld);
      const rotation = actualMesh
        .getWorldQuaternion(new T.Quaternion())
        .multiply(new T.Quaternion(1, 2, 3, 4).normalize());
      const viewerPose = {
        position: { x: point.x, y: point.y, z: point.z },
        rotation: normalizeArQuaternion(rotation),
      };
      const bimPose = viewerPoseToBim(viewerPose, revision.metadata.bimToViewer);
      const body = markerBody(revision, `smartsite:roundtrip:${unit}`);
      const installationDimensions = [
        {
          origin: "bottom",
          kind: "custom",
          expressId: 20,
          reference: bimPose.position,
          axis: { x: 0, y: 1, z: 0 },
        },
      ];
      const target = `${physicalUrl(ctx.siteId, model.id)}/physical-markers`;
      const saved = responseJson<ArPhysicalMarkerPlacement>(
        await request(ctx.app.getHttpServer())
          .post(target)
          .set("Authorization", ctx.auth)
          .send({
            ...body,
            spatial: { ...body.spatial, bimMarker: bimPose, installationDimensions },
          })
          .expect(201),
      );
      const restored = responseJson<ArPhysicalMarkerPlacement>(
        await request(ctx.app.getHttpServer())
          .get(`${target}/${saved.id}`)
          .set("Authorization", ctx.auth)
          .expect(200),
      );
      expect(restored.spatial.bimMarker).toEqual(bimPose); // Exact JSON/PostgreSQL double round-trip.
      expect(restored.spatial.installationDimensions).toEqual(installationDimensions);
      const displayed = bimPoseToViewer(restored.spatial.bimMarker, revision.metadata.bimToViewer);
      const expected = arPoseToMatrix(viewerPose);
      arPoseToMatrix(displayed).forEach((value, i) => {
        expect(value).toBeCloseTo(expected[i] ?? NaN, 10);
      });
      const original = JSON.stringify(restored.spatial.bimMarker);
      const root = {
        ...identityArPose(),
        position: { x: 1000, y: -7, z: 35 },
        rotation: normalizeArQuaternion({ x: 1, y: -2, z: 1, w: 3 }),
      };
      loaded.group.applyMatrix4(new T.Matrix4().fromArray(arPoseToMatrix(root)));
      expect(physicalMarkerDisplayMatrix(restored.spatial.bimMarker, revision, root)).not.toEqual(
        expected,
      );
      expect(JSON.stringify(restored.spatial.bimMarker)).toBe(original);
    } finally {
      disposeIfc(loaded.group);
    }
  },
  30_000,
);

it.each(["m", "mm"] as const)(
  "recovers stable IFC world coordinates for %s with zero, shifted and large origins",
  async (unit) => {
    const original = await supportFixture(unit);
    const source = unit === "m" ? "((10.,20.,3.))" : "((10000.,20000.,3000.))";
    const large =
      unit === "m" ? "((1000000.,2000000.,3000.))" : "((1000000000.,2000000000.,3000000.))";
    const cases = [
      { input: "((0.,0.,0.))", center: [0, 1.25, 0] },
      { input: source, center: [10, 4.25, -20] },
      { input: large, center: [1000000, 3001.25, -2000000] },
    ];
    for (const sample of cases) {
      const text = original.toString().replace(source, sample.input);
      const loaded = await loadIfc(Buffer.from(text), wasmPath);
      try {
        if (!loaded.metadata) throw new Error(loaded.metadataError ?? "Metadata missing.");
        loaded.group.updateMatrixWorld(true);
        const bounds = new T.Box3();
        for (const object of loaded.group.children) {
          if (!(object instanceof T.Mesh)) continue;
          const mesh = object as T.Mesh;
          const positions = mesh.geometry.getAttribute("position");
          for (let i = 0; i < positions.count; i++) {
            const v = new T.Vector3()
              .fromBufferAttribute(positions, i)
              .applyMatrix4(mesh.matrixWorld);
            const bim = viewerPoseToBim(
              { ...identityArPose(), position: v },
              loaded.metadata.bimToViewer,
            ).position;
            bounds.expandByPoint(new T.Vector3(bim.x, bim.y, bim.z));
          }
        }
        bounds
          .getSize(new T.Vector3())
          .toArray()
          .forEach((value, i) => {
            expect(value).toBeCloseTo([4, 2.5, 3][i] ?? NaN, 10);
          });
        bounds
          .getCenter(new T.Vector3())
          .toArray()
          .forEach((value, i) => {
            expect(value).toBeCloseTo(sample.center[i] ?? NaN, 8);
          });
      } finally {
        disposeIfc(loaded.group);
      }
    }
  },
  30_000,
);

it("keeps A/B/C geometry loadable if physical unit metadata cannot be validated", async () => {
  const bytes = (await supportFixture("m"))
    .toString()
    .replace("#9=IFCUNITASSIGNMENT((#6,#7,#8));", "#9=IFCUNITASSIGNMENT((#7,#8));");
  const loaded = await loadIfc(Buffer.from(bytes), wasmPath);
  try {
    expect(loaded.group.children.length).toBeGreaterThan(0);
    expect(loaded.metadata).toBeNull();
    expect(loaded.metadataError).toContain("longueur");
  } finally {
    disposeIfc(loaded.group);
  }
});

it("rejects original bytes that differ from the stored revision before loading", async () => {
  const bytes = await supportFixture("m");
  const model = await ctx.upload(bytes);
  const revision = await ctx.prepare(model.id);
  await expect(
    loadPhysicalIfc(
      Buffer.from(bytes.toString().replace("Installation wall", "Another wall")),
      revision,
      wasmPath,
    ),
  ).rejects.toThrow("diffère");
  await expect(
    loadPhysicalIfc(
      bytes,
      { ...revision, metadata: { ...revision.metadata, metersPerSourceUnit: 0.001 } },
      wasmPath,
    ),
  ).rejects.toThrow("Normalisation");
});
