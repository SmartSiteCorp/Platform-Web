import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  assertPhysicalMarkerSpatialContract,
  type PhysicalMarkerSpatialContract,
  type PhysicalMarkerPattern,
} from "@smartsite/shared";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import type {
  CreatePhysicalMarkerDto,
  MarkerWriteDto,
  MarkerSpatialDto,
  UpdatePhysicalMarkerDto,
} from "./ar-physical-markers.dto.js";
import { ArModelRevisionsService } from "./ar-model-revisions.service.js";
import { ArPhysicalMarkersRepository } from "./ar-physical-markers.repository.js";

function markerPattern(p: MarkerSpatialDto["pattern"]): PhysicalMarkerPattern {
  if (p.type === "qr") {
    if (!p.content?.trim() || p.family !== undefined || p.tagId !== undefined)
      throw new BadRequestException("Paramètres QR invalides.");
    return { type: "qr", content: p.content };
  }
  if (p.family !== "tag36h11" || p.tagId === undefined || p.content !== undefined)
    throw new BadRequestException("Paramètres AprilTag invalides.");
  return { type: "apriltag", family: p.family, tagId: p.tagId };
}

function spatialContract(body: MarkerWriteDto): PhysicalMarkerSpatialContract {
  if (!body.name.trim()) throw new BadRequestException("Nom requis.");
  const s = body.spatial;
  const spatial = {
    contract: s.contract,
    schemaVersion: s.schemaVersion,
    modelRevisionId: s.modelRevisionId,
    coordinateSystem: s.coordinateSystem,
    bimMarker: s.bimMarker,
    symbol: s.symbol,
    pattern: markerPattern(s.pattern),
    ...(s.installationDimensions ? { installationDimensions: s.installationDimensions } : {}),
  };
  try {
    assertPhysicalMarkerSpatialContract(spatial);
  } catch (error) {
    throw new BadRequestException(error instanceof Error ? error.message : "Pose invalide.");
  }
  return spatial;
}

@Injectable()
export class ArPhysicalMarkersService {
  public constructor(
    @Inject(ArModelRevisionsService) private readonly revisions: ArModelRevisionsService,
    @Inject(ArPhysicalMarkersRepository) private readonly repository: ArPhysicalMarkersRepository,
  ) {}

  public async list(siteId: string, modelId: string, user: AccessTokenPayload) {
    const revision = await this.revisions.get(siteId, modelId, user);
    return this.repository.list(siteId, revision.id);
  }
  public async get(siteId: string, modelId: string, id: string, user: AccessTokenPayload) {
    const revision = await this.revisions.get(siteId, modelId, user);
    return this.repository.get(siteId, revision.id, id);
  }
  private async validated(
    siteId: string,
    modelId: string,
    user: AccessTokenPayload,
    body: MarkerWriteDto,
  ) {
    const revision = await this.revisions.get(siteId, modelId, user);
    const spatial = spatialContract(body);
    if (spatial.modelRevisionId !== revision.id)
      throw new BadRequestException("Révision différente de la maquette ciblée.");
    const support = revision.metadata.supports.find((s) => s.expressId === body.supportExpressId);
    if (!support) throw new BadRequestException("Support absent de cette révision IFC.");
    const supportIds = new Set(revision.metadata.supports.map((entry) => entry.expressId));
    if (spatial.installationDimensions?.some((entry) => !supportIds.has(entry.expressId)))
      throw new BadRequestException("Référence de cotation absente de cette révision IFC.");
    return { spatial, support };
  }
  public async create(
    siteId: string,
    modelId: string,
    user: AccessTokenPayload,
    body: CreatePhysicalMarkerDto,
  ) {
    const { spatial, support } = await this.validated(siteId, modelId, user, body);
    return this.repository.create(
      siteId,
      user.sub,
      {
        name: body.name,
        spatial,
        supportExpressId: body.supportExpressId,
        installationStatus: body.installationStatus,
        ...(body.existingMarkerId ? { existingMarkerId: body.existingMarkerId } : {}),
      },
      support,
    );
  }
  public async update(
    siteId: string,
    modelId: string,
    id: string,
    user: AccessTokenPayload,
    body: UpdatePhysicalMarkerDto,
  ) {
    const { spatial, support } = await this.validated(siteId, modelId, user, body);
    return this.repository.update(
      siteId,
      id,
      {
        name: body.name,
        spatial,
        supportExpressId: body.supportExpressId,
        installationStatus: body.installationStatus,
        expectedVersion: body.expectedVersion,
      },
      support,
    );
  }
  public async delete(
    siteId: string,
    modelId: string,
    id: string,
    user: AccessTokenPayload,
    version: number,
  ) {
    const revision = await this.revisions.get(siteId, modelId, user);
    if (!Number.isInteger(version) || version < 1)
      throw new BadRequestException("Version positive requise.");
    await this.repository.delete(siteId, revision.id, id, version);
  }
}
