import { readFile } from "node:fs/promises";
import request from "supertest";
import { expect, it } from "vitest";
import type { ArModelRevision, ArPhysicalMarkerPlacement } from "@smartsite/shared";
import { markerTestContext, physicalUrl, responseJson } from "./physical-marker-test-helpers.js";

const fixture = new URL("../../../../fixtures/ar/phase-1-reference/", import.meta.url);

it("keeps both physical patterns and references across repeated API saves and fresh reads", async () => {
  const ctx = await markerTestContext();
  try {
    const bytes = await readFile(new URL("reference.ifc", fixture));
    const expected = JSON.parse(await readFile(new URL("reference.json", fixture), "utf8")) as {
      revision: ArModelRevision;
      markers: ArPhysicalMarkerPlacement[];
    };
    const model = await ctx.upload(bytes);
    const revision = await ctx.prepare(model.id);
    expect(revision.fileSha256).toBe(expected.revision.fileSha256);
    expect(revision.metadata).toEqual(expected.revision.metadata);
    const root = `${physicalUrl(ctx.siteId, model.id)}/physical-markers`;
    const freshList = async () =>
      responseJson<ArPhysicalMarkerPlacement[]>(
        await request(ctx.app.getHttpServer()).get(root).set("Authorization", ctx.auth).expect(200),
      );
    for (const marker of expected.markers) {
      const spatial = { ...marker.spatial, modelRevisionId: revision.id };
      const body = {
        name: marker.name,
        supportExpressId: marker.support.expressId,
        spatial,
        installationStatus: "planned",
      };
      const created = responseJson<ArPhysicalMarkerPlacement>(
        await request(ctx.app.getHttpServer())
          .post(root)
          .set("Authorization", ctx.auth)
          .send(body)
          .expect(201),
      );
      for (let cycle = 0; cycle < 5; cycle++) {
        const fresh = (await freshList()).find((p) => p.id === created.id);
        if (!fresh) throw new Error("Placement absent après relecture.");
        expect(fresh.spatial).toEqual(spatial);
        expect(fresh.support).toEqual(marker.support);
        await request(ctx.app.getHttpServer())
          .put(`${root}/${fresh.id}`)
          .set("Authorization", ctx.auth)
          .send({ ...body, spatial: fresh.spatial, expectedVersion: fresh.version })
          .expect(200);
      }
    }
    const restored = await freshList();
    expect(restored.map((p) => p.support.expressId).sort()).toEqual([20, 35]);
    expect(restored.map((p) => p.spatial.pattern.type).sort()).toEqual(["apriltag", "qr"]);
    await request(ctx.app.getHttpServer())
      .get(root)
      .set("Authorization", ctx.otherAuth)
      .expect(404);
  } finally {
    await ctx.cleanup();
  }
}, 60_000);
