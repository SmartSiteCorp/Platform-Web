import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { ArModelRevision, IfcImportMetadata } from "@smartsite/shared";
import { DatabaseService } from "../database/database.service.js";
import type { DatabaseExecutor } from "../database/database.types.js";

interface RegisterRevisionInput {
  siteId: string;
  modelId: string;
  userId: string;
  hash: string;
  metadata: IfcImportMetadata;
  previousRevisionId?: string;
}

export const revisionColumns = `id, site_id AS "siteId", model_id AS "modelId",
  lineage_id AS "lineageId", revision_number AS "revisionNumber",
  previous_revision_id AS "previousRevisionId", superseded_by_revision_id AS "supersededByRevisionId",
  file_sha256 AS "fileSha256", metadata, created_at::text AS "createdAt",
  (SELECT name FROM sites WHERE id=ar_model_revisions.site_id) AS "siteName"`;

async function findExisting(tx: DatabaseExecutor, input: RegisterRevisionInput) {
  const result = await tx.query<ArModelRevision>(
    `SELECT ${revisionColumns} FROM ar_model_revisions WHERE site_id=$1 AND model_id=$2`,
    [input.siteId, input.modelId],
  );
  const found = result.rows[0];
  if (
    found &&
    (found.fileSha256 !== input.hash ||
      (input.previousRevisionId && found.previousRevisionId !== input.previousRevisionId))
  )
    throw new ConflictException("Le fichier ou la filiation de cette révision a changé.");
  return found;
}

async function lockPrevious(tx: DatabaseExecutor, siteId: string, previousId?: string) {
  if (!previousId) return null;
  const result = await tx.query<ArModelRevision>(
    `SELECT ${revisionColumns} FROM ar_model_revisions WHERE site_id=$1 AND id=$2 FOR UPDATE`,
    [siteId, previousId],
  );
  const previous = result.rows[0];
  if (!previous) throw new NotFoundException("Révision précédente introuvable.");
  if (previous.supersededByRevisionId)
    throw new ConflictException("Cette révision est déjà remplacée.");
  return previous;
}

async function insertRevision(
  tx: DatabaseExecutor,
  input: RegisterRevisionInput,
  previous: ArModelRevision | null,
) {
  const id = randomUUID();
  const inserted = await tx.query<ArModelRevision>(
    `INSERT INTO ar_model_revisions
      (id,site_id,model_id,lineage_id,revision_number,previous_revision_id,file_sha256,metadata,created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) RETURNING ${revisionColumns}`,
    [
      id,
      input.siteId,
      input.modelId,
      previous?.lineageId ?? id,
      (previous?.revisionNumber ?? 0) + 1,
      previous?.id ?? null,
      input.hash,
      JSON.stringify(input.metadata),
      input.userId,
    ],
  );
  if (previous)
    await tx.query(
      `UPDATE ar_model_revisions SET superseded_by_revision_id=$1 WHERE id=$2 AND site_id=$3`,
      [id, previous.id, input.siteId],
    );
  const revision = inserted.rows[0];
  if (!revision) throw new Error("Révision non enregistrée.");
  return revision;
}

@Injectable()
export class ArModelRevisionsRepository {
  public constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  public async find(siteId: string, modelId: string): Promise<ArModelRevision | null> {
    const result = await this.db.query<ArModelRevision>(
      `SELECT ${revisionColumns} FROM ar_model_revisions WHERE site_id=$1 AND model_id=$2`,
      [siteId, modelId],
    );
    return result.rows[0] ?? null;
  }

  public async register(input: RegisterRevisionInput): Promise<ArModelRevision> {
    return this.db.withTransaction(async (tx) => {
      const model = await tx.query(
        `SELECT id FROM ar_preparation_models WHERE site_id=$1 AND id=$2 FOR UPDATE`,
        [input.siteId, input.modelId],
      );
      if (!model.rowCount) throw new NotFoundException("Maquette introuvable.");
      const found = await findExisting(tx, input);
      if (found) return found;
      const previous = await lockPrevious(tx, input.siteId, input.previousRevisionId);
      return insertRevision(tx, input, previous);
    });
  }
}
