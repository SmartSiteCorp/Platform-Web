import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { readFile, unlink } from "node:fs/promises";
import type { Server } from "node:http";
import { join } from "node:path";
import request from "supertest";
import type { ArModel, ArModelRevision, CreatePhysicalMarkerPlacement } from "@smartsite/shared";
import { identityArPose } from "@smartsite/shared";
import { AppModule } from "../app.module.js";
import { configureHttpApp } from "../app-http.js";
import { DatabaseService } from "../database/database.service.js";
import {
  createRegisteredAccountForInvitationTests,
  deleteCreatedOrganizations,
} from "../organizations/organization-invitations-test-helpers.js";
import { setUserRoles } from "../sites/sites-test-helpers.js";

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- Endpoint response contract is supplied by each integration test.
export function responseJson<T>(response: { text: string }): T {
  return JSON.parse(response.text) as T;
}
export function physicalUrl(siteId: string, modelId: string) {
  return `/api/sites/${siteId}/ar-preparation/models/${modelId}`;
}
export async function markerTestContext() {
  process.env.AUTH_REGISTER_RATE_LIMIT_LIMIT = "100";
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  configureHttpApp(app);
  await app.init();
  const db = app.get(DatabaseService);
  const organizations = new Set<string>();
  const owner = await createRegisteredAccountForInvitationTests(app.getHttpServer(), organizations);
  const outsider = await createRegisteredAccountForInvitationTests(
    app.getHttpServer(),
    organizations,
  );
  await setUserRoles(db, owner.response.user.id, ["chef_chantier"]);
  await setUserRoles(db, outsider.response.user.id, ["chef_chantier"]);
  const auth = `Bearer ${owner.response.accessToken}`;
  const otherAuth = `Bearer ${outsider.response.accessToken}`;
  const site = async () =>
    responseJson<{ id: string }>(
      await request(app.getHttpServer())
        .post("/api/sites")
        .set("Authorization", auth)
        .send({ name: "Physical marker integration" })
        .expect(201),
    ).id;
  const siteId = await site(),
    secondSiteId = await site();
  const upload = async (bytes: Buffer, target = siteId) =>
    responseJson<ArModel>(
      await request(app.getHttpServer())
        .post(`/api/sites/${target}/ar-preparation/models`)
        .set("Authorization", auth)
        .attach("file", bytes, "support.ifc")
        .expect(201),
    );
  const prepare = async (modelId: string, previousRevisionId?: string, target = siteId) =>
    responseJson<ArModelRevision>(
      await request(app.getHttpServer())
        .post(`${physicalUrl(target, modelId)}/physical-revision`)
        .set("Authorization", auth)
        .send(previousRevisionId ? { previousRevisionId } : {})
        .expect(201),
    );
  const cleanup = async () => {
    const files = await db.query<{ blob_path: string }>(
      `SELECT m.blob_path FROM ar_preparation_models m
      JOIN sites s ON s.id=m.site_id WHERE s.organization_id=ANY($1::uuid[])`,
      [[...organizations]],
    );
    for (const file of files.rows)
      await unlink(join(process.env.UPLOADS_PATH ?? "./uploads", file.blob_path));
    await deleteCreatedOrganizations(db, organizations);
    await app.close();
  };
  return { app, db, owner, auth, otherAuth, siteId, secondSiteId, upload, prepare, cleanup };
}
export function markerBody(
  revision: ArModelRevision,
  qr = "smartsite:test:marker",
): CreatePhysicalMarkerPlacement {
  return {
    name: "Installation marker",
    supportExpressId: 20,
    installationStatus: "planned",
    spatial: {
      contract: "smartsite.physical-marker-placement",
      schemaVersion: 1,
      modelRevisionId: revision.id,
      coordinateSystem: {
        frame: "ifc-world-y-up-v1",
        unit: "meter",
        upAxis: "Y",
        handedness: "right",
      },
      bimMarker: identityArPose(),
      symbol: { widthMeters: 0.2, heightMeters: 0.2 },
      pattern: { type: "qr", content: qr },
    },
  };
}
export function supportFixture(unit: "m" | "mm") {
  return readFile(new URL(`../../../../fixtures/ar/support-${unit}.ifc`, import.meta.url));
}
