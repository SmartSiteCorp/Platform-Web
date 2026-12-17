import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { validateArPoints, validateArCalibration } from "@smartsite/shared";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { ArPreparationRepository } from "./ar-preparation.repository.js";
import type { CreateArConfigurationDto } from "./ar-preparation.dto.js";

const roles = ["administrateur", "chef_chantier", "architecte"] as const;

@Injectable()
export class ArPreparationService {
  private readonly root = process.env.UPLOADS_PATH ?? "./uploads";
  public constructor(
    @Inject(ArPreparationRepository) private readonly repository: ArPreparationRepository,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
  ) {}

  public async assertAccess(siteId: string, user: AccessTokenPayload) {
    await this.organizations.assertUserHasAnyRole(user.organizationId, user, roles);
    const access = await this.repository.siteAccess(siteId, user.organizationId, user.sub);
    if (!access) throw new NotFoundException(["Le chantier est introuvable."]);
    if (!access.member) throw new ForbiddenException(["Vous n’avez pas accès à ce chantier."]);
  }

  public async list(siteId: string, user: AccessTokenPayload) {
    await this.assertAccess(siteId, user);
    return this.repository.listModels(siteId);
  }

  public async upload(siteId: string, user: AccessTokenPayload, file?: Express.Multer.File) {
    await this.assertAccess(siteId, user);
    if (
      !file ||
      !/\.ifc$/i.test(file.originalname) ||
      !file.buffer.subarray(0, 4096).toString().includes("ISO-10303-21")
    ) {
      throw new BadRequestException(["Un fichier IFC STEP valide est requis (100 Mo maximum)."]);
    }
    const id = randomUUID();
    const directory = join(this.root, "sites", siteId, "ar");
    const blobPath = join("sites", siteId, "ar", `${id}.ifc`);
    await mkdir(directory, { recursive: true });
    await writeFile(join(this.root, blobPath), file.buffer);
    try {
      return await this.repository.createModel(
        id,
        siteId,
        user.sub,
        file.originalname.slice(0, 255),
        blobPath,
      );
    } catch (error) {
      await unlink(join(this.root, blobPath)).catch(() => undefined);
      throw error;
    }
  }

  public async file(siteId: string, modelId: string, user: AccessTokenPayload) {
    await this.assertAccess(siteId, user);
    const model = await this.requireModel(siteId, modelId);
    try {
      return { buffer: await readFile(join(this.root, model.blob_path)), name: model.name };
    } catch {
      throw new NotFoundException(["Le fichier IFC est indisponible."]);
    }
  }

  public async configurations(siteId: string, modelId: string, user: AccessTokenPayload) {
    await this.assertAccess(siteId, user);
    await this.requireModel(siteId, modelId);
    return this.repository.listConfigurations(modelId);
  }

  public async save(
    siteId: string,
    modelId: string,
    user: AccessTokenPayload,
    body: CreateArConfigurationDto,
  ) {
    await this.assertAccess(siteId, user);
    await this.requireModel(siteId, modelId);
    const invalid =
      validateArPoints(body.points) ??
      (body.calibration ? validateArCalibration(body.calibration) : null);
    const invalidSnap = body.points.some((point) =>
      point.snapKind === "intersection"
        ? point.vertexIndex !== -1 || !point.otherExpressId
        : point.vertexIndex < 0,
    );
    if (invalid || invalidSnap || body.modelId !== modelId || !body.name.trim()) {
      throw new BadRequestException([invalid ?? "La configuration AR est invalide."]);
    }
    return this.repository.saveConfiguration(modelId, user.sub, {
      schemaVersion: body.schemaVersion,
      modelId: body.modelId,
      coordinateSystem: body.coordinateSystem,
      points: body.points,
      ...(body.calibration ? { calibration: body.calibration } : {}),
      name: body.name.trim(),
    });
  }

  private async requireModel(siteId: string, modelId: string) {
    const model = await this.repository.findModel(siteId, modelId);
    if (!model) throw new NotFoundException(["Le modèle IFC est introuvable pour ce chantier."]);
    return model;
  }
}
