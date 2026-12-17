import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import type { ArConfiguration, ArModel, ArSavedConfiguration } from "@smartsite/shared";
import { defaultArCalibration } from "@smartsite/shared";
import { readFile, unlink } from "node:fs/promises";
import type { Server } from "node:http";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { AppModule } from "../app.module.js";
import { configureHttpApp } from "../app-http.js";
import { DatabaseService } from "../database/database.service.js";
import {
  createRegisteredAccountForInvitationTests,
  deleteCreatedOrganizations,
} from "../organizations/organization-invitations-test-helpers.js";
import { createOrganizationUser } from "../organizations/organization-user-management-test-helpers.js";
import type { RegisteredTestAccount } from "../organizations/organizations-test-helpers.js";
import { setUserRoles } from "../sites/sites-test-helpers.js";

const organizations = new Set<string>();
let app: INestApplication<Server>;
let db: DatabaseService;
let account: RegisteredTestAccount;
let outsider: RegisteredTestAccount;
let siteId: string;
let secondSiteId: string;
let model: ArModel;
let ifc: Buffer;

beforeAll(async () => {
  process.env.AUTH_REGISTER_RATE_LIMIT_LIMIT = "100";
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<INestApplication<Server>>();
  configureHttpApp(app);
  await app.init();
  db = app.get(DatabaseService);
  account = await createAccount();
  outsider = await createAccount();
  siteId = await createSite();
  secondSiteId = await createSite();
  ifc = await readFile(new URL("../../../../fixtures/ar/reference-mm.ifc", import.meta.url));
  const response = await request(app.getHttpServer())
    .post(url())
    .set("Authorization", auth())
    .attach("file", ifc, "reference-mm.ifc")
    .expect(201);
  model = JSON.parse(response.text) as ArModel;
});

afterAll(async () => {
  const files = await db.query<{ blob_path: string }>(
    `SELECT m.blob_path FROM ar_preparation_models m JOIN sites s ON s.id=m.site_id
     WHERE s.organization_id = ANY($1::uuid[])`,
    [[...organizations]],
  );
  for (const file of files.rows)
    await unlink(join(process.env.UPLOADS_PATH ?? "./uploads", file.blob_path));
  await deleteCreatedOrganizations(db, organizations);
  await app.close();
});

function url(suffix = "", site = siteId) {
  return `/api/sites/${site}/ar-preparation/models${suffix}`;
}
function auth(user = account) {
  return `Bearer ${user.response.accessToken}`;
}

async function createAccount() {
  const registered = await createRegisteredAccountForInvitationTests(
    app.getHttpServer(),
    organizations,
  );
  await setUserRoles(db, registered.response.user.id, ["chef_chantier"]);
  return registered;
}

async function createSite() {
  const response = await request(app.getHttpServer())
    .post("/api/sites")
    .set("Authorization", auth())
    .send({ name: "Test préparation AR" })
    .expect(201);
  return (JSON.parse(response.text) as { id: string }).id;
}

function payload(): ArConfiguration {
  return {
    schemaVersion: 1,
    modelId: model.id,
    name: "Recalage entrée",
    coordinateSystem: {
      unit: "meter",
      upAxis: "Y",
      handedness: "right",
      modelToViewer: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    },
    points: [
      {
        label: "A",
        description: "Angle porte",
        position: { x: 0, y: 0, z: 0 },
        expressId: 1,
        vertexIndex: 0,
      },
      {
        label: "B",
        description: "Angle mur",
        position: { x: 2, y: 0, z: 0 },
        expressId: 1,
        vertexIndex: 1,
      },
      {
        label: "C",
        description: "Angle sol",
        position: { x: 0, y: 0, z: 2 },
        expressId: 1,
        vertexIndex: -1,
        snapKind: "intersection",
        otherExpressId: 2,
      },
    ],
  };
}

it("importe, liste et restitue le fichier IFC original du chantier", async () => {
  const response = await request(app.getHttpServer())
    .get(url())
    .set("Authorization", auth())
    .expect(200);
  expect(JSON.parse(response.text)).toEqual([model]);
  const file = await request(app.getHttpServer())
    .get(url(`/${model.id}/file`))
    .set("Authorization", auth())
    .expect(200);
  expect(file.headers["cache-control"]).toBe("no-store");
  expect(file.body).toEqual(ifc);
});

it("sauvegarde deux versions et recharge les points, descriptions et coordonnées sans arrondi", async () => {
  const body = payload();
  const point = body.points[0];
  if (point) point.position.x = 0.123456789;
  const first = await request(app.getHttpServer())
    .post(url(`/${model.id}/configurations`))
    .set("Authorization", auth())
    .send(body)
    .expect(201);
  const second = await request(app.getHttpServer())
    .post(url(`/${model.id}/configurations`))
    .set("Authorization", auth())
    .send(body)
    .expect(201);
  const a = JSON.parse(first.text) as ArSavedConfiguration;
  const b = JSON.parse(second.text) as ArSavedConfiguration;
  expect(a.id).not.toBe(b.id);
  expect(a.payload).toEqual(body);
  const list = await request(app.getHttpServer())
    .get(url(`/${model.id}/configurations`))
    .set("Authorization", auth())
    .expect(200);
  expect(JSON.parse(list.text)).toEqual([b, a]);
});

it("conserve les points lors du changement de méthode et restitue les marqueurs", async () => {
  for (const mode of ["on-device", "apriltag", "lidar-assisted"] as const) {
    const body = { ...payload(), calibration: { ...defaultArCalibration(), mode } };
    const response = await request(app.getHttpServer())
      .post(url(`/${model.id}/configurations`))
      .set("Authorization", auth())
      .send(body)
      .expect(201);
    expect((JSON.parse(response.text) as ArSavedConfiguration).payload).toEqual(body);
  }
});

it("refuse les paramètres de calibration invalides", async () => {
  const calibration = defaultArCalibration();
  for (const invalid of [
    { ...calibration, mode: "unknown" },
    { ...calibration, aprilTags: {} },
    { ...calibration, aprilTags: { ...calibration.aprilTags, sizeMeters: 0 } },
    { ...calibration, aprilTags: { ...calibration.aprilTags, ids: { A: 1, B: 1, C: 2 } } },
  ]) {
    await request(app.getHttpServer())
      .post(url(`/${model.id}/configurations`))
      .set("Authorization", auth())
      .send({ ...payload(), calibration: invalid })
      .expect(400);
  }
});

it("refuse les repères alignés, les champs imbriqués manquants et les matrices invalides", async () => {
  const body = payload();
  body.points = body.points.map((point, index) => ({
    ...point,
    position: { x: index, y: 0, z: 0 },
  }));
  for (const invalid of [
    body,
    { ...payload(), coordinateSystem: null },
    { ...payload(), points: [{ ...payload().points[0], position: null }] },
    { ...payload(), coordinateSystem: { ...payload().coordinateSystem, modelToViewer: [1] } },
    { ...payload(), name: "   " },
  ]) {
    await request(app.getHttpServer())
      .post(url(`/${model.id}/configurations`))
      .set("Authorization", auth())
      .send(invalid)
      .expect(400);
  }
});

it("refuse un fichier non IFC et une extension IFC contenant un autre format", async () => {
  for (const name of ["plan.pdf", "faux.ifc"]) {
    await request(app.getHttpServer())
      .post(url())
      .set("Authorization", auth())
      .attach("file", Buffer.from("pas un IFC"), name)
      .expect(400);
  }
});

it("refuse les requêtes sans session et masque les chantiers d’une autre organisation", async () => {
  await request(app.getHttpServer()).get(url()).expect(401);
  for (const suffix of ["", `/${model.id}/file`, `/${model.id}/configurations`]) {
    await request(app.getHttpServer())
      .get(url(suffix))
      .set("Authorization", auth(outsider))
      .expect(404);
  }
  await request(app.getHttpServer())
    .post(url(`/${model.id}/configurations`))
    .set("Authorization", auth(outsider))
    .send(payload())
    .expect(404);
});

it("interdit l’accès à un administrateur sans appartenance au chantier", async () => {
  const user = await createOrganizationUser(db, account.response.organization.id, [
    "administrateur",
  ]);
  const token = app.get(JwtService).sign({
    sub: user.id,
    organizationId: account.response.organization.id,
    roles: ["administrateur"],
    email: "ar-test@smartsite.test",
  });
  await request(app.getHttpServer()).get(url()).set("Authorization", `Bearer ${token}`).expect(403);
});

it("empêche d’ouvrir ou de sauvegarder un modèle depuis un autre chantier", async () => {
  for (const suffix of [`/${model.id}/file`, `/${model.id}/configurations`]) {
    await request(app.getHttpServer())
      .get(url(suffix, secondSiteId))
      .set("Authorization", auth())
      .expect(404);
  }
  await request(app.getHttpServer())
    .post(url(`/${model.id}/configurations`, secondSiteId))
    .set("Authorization", auth())
    .send(payload())
    .expect(404);
});
