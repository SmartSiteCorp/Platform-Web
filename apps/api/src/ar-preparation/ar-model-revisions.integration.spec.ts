import { afterAll, beforeAll, expect, it } from "vitest";
import request from "supertest";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import type { ArModelRevision, ArPhysicalMarkerPlacement } from "@smartsite/shared";
import {
  markerBody,
  markerTestContext,
  physicalUrl,
  responseJson,
  supportFixture,
} from "./physical-marker-test-helpers.js";

let ctx: Awaited<ReturnType<typeof markerTestContext>>;
beforeAll(async () => {
  ctx = await markerTestContext();
}, 30_000);
afterAll(async () => {
  await ctx.cleanup();
});

it("registers server-derived immutable revisions idempotently and reads their metadata", async () => {
  const bytes = await supportFixture("mm");
  const model = await ctx.upload(bytes);
  const first = await ctx.prepare(model.id);
  const second = await ctx.prepare(model.id);
  expect(second).toEqual(first);
  expect(first.fileSha256).toMatch(/^[a-f0-9]{64}$/);
  expect(first.metadata.supports[0]?.level?.elevationMeters).toBe(3);
  expect(
    responseJson<ArModelRevision>(
      await request(ctx.app.getHttpServer())
        .get(`${physicalUrl(ctx.siteId, model.id)}/physical-revision`)
        .set("Authorization", ctx.auth)
        .expect(200),
    ),
  ).toEqual(first);
});

it("marks old placements for review and requires explicit rebinding on an updated model", async () => {
  const bytes = await supportFixture("m");
  const oldModel = await ctx.upload(bytes),
    old = await ctx.prepare(oldModel.id);
  const oldTarget = `${physicalUrl(ctx.siteId, oldModel.id)}/physical-markers`;
  const placed = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .post(oldTarget)
      .set("Authorization", ctx.auth)
      .send(markerBody(old, "smartsite:revision-marker"))
      .expect(201),
  );
  const updatedBytes = Buffer.from(bytes.toString().replace("Installation wall", "Updated wall"));
  const newModel = await ctx.upload(updatedBytes),
    next = await ctx.prepare(newModel.id, old.id);
  expect(next.previousRevisionId).toBe(old.id);
  expect(next.lineageId).toBe(old.lineageId);
  expect(next.revisionNumber).toBe(2);
  expect(next.fileSha256).not.toBe(old.fileSha256);
  const oldPlacement = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .get(`${oldTarget}/${placed.id}`)
      .set("Authorization", ctx.auth)
      .expect(200),
  );
  expect(oldPlacement.reviewStatus).toBe("needs-review");
  expect(oldPlacement.reviewReason).toBe("model-revision-superseded");
  expect(oldPlacement.spatial).toEqual(placed.spatial);
  await request(ctx.app.getHttpServer())
    .put(`${oldTarget}/${placed.id}`)
    .set("Authorization", ctx.auth)
    .send({ ...markerBody(old), expectedVersion: placed.version })
    .expect(409);
  const newTarget = `${physicalUrl(ctx.siteId, newModel.id)}/physical-markers`;
  expect(
    responseJson<ArPhysicalMarkerPlacement[]>(
      await request(ctx.app.getHttpServer())
        .get(newTarget)
        .set("Authorization", ctx.auth)
        .expect(200),
    ),
  ).toEqual([]);
  const rebound = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .post(newTarget)
      .set("Authorization", ctx.auth)
      .send({ ...markerBody(next, "smartsite:revision-marker"), existingMarkerId: placed.markerId })
      .expect(201),
  );
  expect(rebound.markerId).toBe(placed.markerId);
  expect(rebound.reviewStatus).toBe("current");
  expect(rebound.support.name).toBe("Updated wall");
});

it("rejects revision lineage and marker identity references from another site", async () => {
  const bytes = await supportFixture("m");
  const modelA = await ctx.upload(bytes),
    revA = await ctx.prepare(modelA.id);
  const marker = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .post(`${physicalUrl(ctx.siteId, modelA.id)}/physical-markers`)
      .set("Authorization", ctx.auth)
      .send(markerBody(revA, "smartsite:cross-site"))
      .expect(201),
  );
  const modelB = await ctx.upload(bytes, ctx.secondSiteId);
  const baseB = physicalUrl(ctx.secondSiteId, modelB.id);
  await request(ctx.app.getHttpServer())
    .post(`${baseB}/physical-revision`)
    .set("Authorization", ctx.auth)
    .send({ previousRevisionId: revA.id })
    .expect(404);
  const revB = await ctx.prepare(modelB.id, undefined, ctx.secondSiteId);
  await request(ctx.app.getHttpServer())
    .post(`${baseB}/physical-markers`)
    .set("Authorization", ctx.auth)
    .send({ ...markerBody(revB), existingMarkerId: marker.markerId })
    .expect(404);
  // Same decoded pattern is permitted in another explicitly selected site.
  await request(ctx.app.getHttpServer())
    .post(`${baseB}/physical-markers`)
    .set("Authorization", ctx.auth)
    .send(markerBody(revB, "smartsite:cross-site"))
    .expect(201);
});

it("does not silently replace bytes or accept a second successor of the same revision", async () => {
  const bytes = await supportFixture("m");
  const model = await ctx.upload(bytes),
    revision = await ctx.prepare(model.id);
  const next = await ctx.upload(bytes);
  await ctx.prepare(next.id, revision.id);
  const branch = await ctx.upload(bytes);
  await request(ctx.app.getHttpServer())
    .post(`${physicalUrl(ctx.siteId, branch.id)}/physical-revision`)
    .set("Authorization", ctx.auth)
    .send({ previousRevisionId: revision.id })
    .expect(409);
  const file = await ctx.db.query<{ blob_path: string }>(
    `SELECT blob_path FROM ar_preparation_models WHERE id=$1`,
    [model.id],
  );
  const path = file.rows[0]?.blob_path;
  if (!path) throw new Error("Test upload missing.");
  await writeFile(
    join(process.env.UPLOADS_PATH ?? "./uploads", path),
    Buffer.from(bytes.toString().replace("Installation wall", "Changed bytes")),
  );
  await request(ctx.app.getHttpServer())
    .post(`${physicalUrl(ctx.siteId, model.id)}/physical-revision`)
    .set("Authorization", ctx.auth)
    .send({})
    .expect(409);
});
