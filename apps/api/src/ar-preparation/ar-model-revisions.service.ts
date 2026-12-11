import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import { ArPreparationService } from "./ar-preparation.service.js";
import { ArModelRevisionsRepository } from "./ar-model-revisions.repository.js";
import { inspectIfcInWorker } from "./ifc-inspection.js";

@Injectable()
export class ArModelRevisionsService {
  public constructor(
    @Inject(ArPreparationService) private readonly preparation: ArPreparationService,
    @Inject(ArModelRevisionsRepository) private readonly repository: ArModelRevisionsRepository,
  ) {}

  public async get(siteId: string, modelId: string, user: AccessTokenPayload) {
    await this.preparation.assertAccess(siteId, user);
    const revision = await this.repository.find(siteId, modelId);
    if (!revision)
      throw new NotFoundException("Révision physique non préparée pour cette maquette.");
    return revision;
  }

  public async register(
    siteId: string,
    modelId: string,
    user: AccessTokenPayload,
    previousRevisionId?: string,
  ) {
    const file = await this.preparation.file(siteId, modelId, user);
    const hash = createHash("sha256").update(file.buffer).digest("hex");
    const existing = await this.repository.find(siteId, modelId);
    // Re-read and hash original bytes even for idempotent calls: never trust a replaced file.
    let metadata = existing?.metadata;
    if (!metadata) {
      try {
        metadata = await inspectIfcInWorker(file.buffer);
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : "Analyse IFC impossible.",
        );
      }
    }
    return this.repository.register({
      siteId,
      modelId,
      userId: user.sub,
      hash,
      metadata,
      ...(previousRevisionId ? { previousRevisionId } : {}),
    });
  }
}
