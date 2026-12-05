import { afterAll, beforeAll, expect, it } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import type { ArModel, ArModelRevision, ArPhysicalMarkerPlacement } from "@smartsite/shared";
import { createOrganizationUser } from "../organizations/organization-user-management-test-helpers.js";
import {
  markerBody,
  markerTestContext,
  physicalUrl,
  responseJson,
  supportFixture,
} from "./physical-marker-test-helpers.js";

let ctx: Awaited<ReturnType<typeof markerTestContext>>;
let model: ArModel;
let revision: ArModelRevision;
const url = () => `${physicalUrl(ctx.siteId, model.id)}/physical-markers`;
beforeAll(async () => {
  ctx = await markerTestContext();
  model = await ctx.upload(await supportFixture("mm"));
  revision = await ctx.prepare(model.id);
}, 30_000);
afterAll(async () => {
  await ctx.cleanup();
});

it("creates, lists, reads, updates and deletes a QR marker with optimistic concurrency", async () => {
  const body = markerBody(revision, "smartsite:crud");
  const saved = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .post(url())
      .set("Authorization", ctx.auth)
      .send(body)
      .expect(201),
  );
  expect(saved.support).toEqual(revision.metadata.supports[0]);
  expect(saved.reviewStatus).toBe("current");
  expect(
    responseJson<ArPhysicalMarkerPlacement[]>(
      await request(ctx.app.getHttpServer()).get(url()).set("Authorization", ctx.auth).expect(200),
    ),
  ).toContainEqual(saved);
  const update = {
    ...body,
    name: "Installed",
    installationStatus: "installed",
    expectedVersion: saved.version,
  };
  const changed = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .put(`${url()}/${saved.id}`)
      .set("Authorization", ctx.auth)
      .send(update)
      .expect(200),
  );
  expect(changed.version).toBe(2);
  expect(changed.installationStatus).toBe("installed");
  await request(ctx.app.getHttpServer())
    .put(`${url()}/${saved.id}`)
    .set("Authorization", ctx.auth)
    .send(update)
    .expect(409);
  await request(ctx.app.getHttpServer())
    .delete(`${url()}/${saved.id}?expectedVersion=1`)
    .set("Authorization", ctx.auth)
    .expect(409);
  await request(ctx.app.getHttpServer())
    .delete(`${url()}/${saved.id}?expectedVersion=2`)
    .set("Authorization", ctx.auth)
    .expect(204);
  await request(ctx.app.getHttpServer())
    .get(`${url()}/${saved.id}`)
    .set("Authorization", ctx.auth)
    .expect(404);
});

it("persists AprilTag parameters and prevents duplicate physical identities", async () => {
  const base = markerBody(revision);
  const body = {
    ...base,
    spatial: { ...base.spatial, pattern: { type: "apriltag", family: "tag36h11", tagId: 42 } },
  };
  const result = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .post(url())
      .set("Authorization", ctx.auth)
      .send(body)
      .expect(201),
  );
  expect(result.spatial.pattern).toEqual(body.spatial.pattern);
  await request(ctx.app.getHttpServer())
    .post(url())
    .set("Authorization", ctx.auth)
    .send(body)
    .expect(409);
  await request(ctx.app.getHttpServer())
    .post(url())
    .set("Authorization", ctx.auth)
    .send({ ...body, existingMarkerId: result.markerId })
    .expect(409);
});

it("rejects malformed spatial contracts, unsupported supports and forged metadata", async () => {
  const body = markerBody(revision);
  const invalid = [
    { ...body, supportExpressId: 9999 },
    { ...body, name: " " },
    { ...body, spatial: { ...body.spatial, pattern: { type: "qr", content: "é".repeat(513) } } },
    { ...body, support: revision.metadata.supports[0] },
    { ...body, spatial: null },
    { ...body, spatial: [] },
    { ...body, spatial: { ...body.spatial, pattern: [] } },
    {
      ...body,
      spatial: {
        ...body.spatial,
        bimMarker: { position: [], rotation: { x: 0, y: 0, z: 0, w: 1 } },
      },
    },
    { ...body, spatial: { ...body.spatial, modelRevisionId: randomUUID() } },
    {
      ...body,
      spatial: {
        ...body.spatial,
        bimMarker: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 2 } },
      },
    },
    { ...body, spatial: { ...body.spatial, symbol: { widthMeters: 0.2, heightMeters: 0.3 } } },
    {
      ...body,
      spatial: { ...body.spatial, pattern: { type: "apriltag", family: "tag36h11", tagId: 587 } },
    },
    { ...body, spatial: { ...body.spatial, pattern: { type: "qr", content: "x", tagId: 42 } } },
  ];
  for (const payload of invalid)
    await request(ctx.app.getHttpServer())
      .post(url())
      .set("Authorization", ctx.auth)
      .send(payload)
      .expect(400);
});

it("isolates reads and all writes between sites and organizations", async () => {
  const saved = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .post(url())
      .set("Authorization", ctx.auth)
      .send(markerBody(revision, "smartsite:isolation"))
      .expect(201),
  );
  await request(ctx.app.getHttpServer()).get(url()).expect(401);
  for (const [site, auth] of [
    [ctx.secondSiteId, ctx.auth],
    [ctx.siteId, ctx.otherAuth],
  ]) {
    const target = `${physicalUrl(site ?? "", model.id)}/physical-markers`;
    for (const suffix of ["", `/${saved.id}`])
      await request(ctx.app.getHttpServer())
        .get(target + suffix)
        .set("Authorization", auth ?? "")
        .expect(404);
    await request(ctx.app.getHttpServer())
      .post(target)
      .set("Authorization", auth ?? "")
      .send(markerBody(revision))
      .expect(404);
    await request(ctx.app.getHttpServer())
      .put(`${target}/${saved.id}`)
      .set("Authorization", auth ?? "")
      .send({ ...markerBody(revision), expectedVersion: 1 })
      .expect(404);
    await request(ctx.app.getHttpServer())
      .delete(`${target}/${saved.id}?expectedVersion=1`)
      .set("Authorization", auth ?? "")
      .expect(404);
  }
});

it("rejects a same-organization administrator who is not a site member", async () => {
  const user = await createOrganizationUser(ctx.db, ctx.owner.response.organization.id, [
    "administrateur",
  ]);
  const token = ctx.app.get(JwtService).sign({
    sub: user.id,
    organizationId: ctx.owner.response.organization.id,
    roles: ["administrateur"],
    email: "physical-nonmember@smartsite.test",
  });
  await request(ctx.app.getHttpServer())
    .get(url())
    .set("Authorization", `Bearer ${token}`)
    .expect(403);
});

it("enforces site identity at the SQL foreign-key boundary too", async () => {
  const saved = responseJson<ArPhysicalMarkerPlacement>(
    await request(ctx.app.getHttpServer())
      .post(url())
      .set("Authorization", ctx.auth)
      .send(markerBody(revision, "smartsite:sql-isolation"))
      .expect(201),
  );
  await expect(
    ctx.db.query(`UPDATE ar_marker_placements SET site_id=$1 WHERE id=$2`, [
      ctx.secondSiteId,
      saved.id,
    ]),
  ).rejects.toMatchObject({ code: "23503" });
});
