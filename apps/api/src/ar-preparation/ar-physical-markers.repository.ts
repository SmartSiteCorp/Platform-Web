import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type {
  ArPhysicalMarkerPlacement,
  CreatePhysicalMarkerPlacement,
  IfcSupportMetadata,
  UpdatePhysicalMarkerPlacement,
} from "@smartsite/shared";
import { DatabaseService } from "../database/database.service.js";
import type { DatabaseExecutor } from "../database/database.types.js";

const columns = `p.id, p.marker_id AS "markerId", p.site_id AS "siteId",
 p.model_revision_id AS "modelRevisionId", p.name, p.spatial, p.support,
 p.installation_status AS "installationStatus", p.version,
 p.created_at::text AS "createdAt", p.updated_at::text AS "updatedAt",
 CASE WHEN r.superseded_by_revision_id IS NULL THEN 'current' ELSE 'needs-review' END AS "reviewStatus",
 CASE WHEN r.superseded_by_revision_id IS NULL THEN NULL ELSE 'model-revision-superseded' END AS "reviewReason"`;
const source = `ar_marker_placements p JOIN ar_model_revisions r ON r.id=p.model_revision_id AND r.site_id=p.site_id`;

async function lockRevision(
  tx: DatabaseExecutor,
  siteId: string,
  revisionId: string,
  allowSuperseded = false,
) {
  const result = await tx.query<{ superseded: string | null }>(
    `SELECT superseded_by_revision_id AS superseded FROM ar_model_revisions WHERE site_id=$1 AND id=$2 FOR UPDATE`,
    [siteId, revisionId],
  );
  const revision = result.rows[0];
  if (!revision) throw new NotFoundException("Révision introuvable.");
  if (!allowSuperseded && revision.superseded)
    throw new ConflictException(
      "Révision remplacée : revalidez le support dans la nouvelle maquette.",
    );
  await tx.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [
    `physical-markers:${siteId}`,
  ]);
}

async function findPlacement(db: DatabaseExecutor, siteId: string, revisionId: string, id: string) {
  const result = await db.query<ArPhysicalMarkerPlacement>(
    `SELECT ${columns} FROM ${source} WHERE p.site_id=$1 AND p.model_revision_id=$2 AND p.id=$3`,
    [siteId, revisionId, id],
  );
  const placement = result.rows[0];
  if (!placement) throw new NotFoundException("Marqueur introuvable.");
  return placement;
}

async function physicalIdentity(
  tx: DatabaseExecutor,
  siteId: string,
  body: CreatePhysicalMarkerPlacement,
) {
  const pattern = JSON.stringify(body.spatial.pattern);
  if (body.existingMarkerId) {
    const result = await tx.query<{ id: string; matches: boolean }>(
      `SELECT id, metadata->'pattern'=$3::jsonb AS matches FROM ar_anchors
       WHERE site_id=$1 AND id=$2 AND anchor_type='physical-marker' FOR UPDATE`,
      [siteId, body.existingMarkerId, pattern],
    );
    const marker = result.rows[0];
    if (!marker) throw new NotFoundException("Identité physique introuvable.");
    if (!marker.matches)
      throw new ConflictException("Le motif d’une identité physique est immuable.");
    return marker.id;
  }
  const duplicate = await tx.query(
    `SELECT id FROM ar_anchors WHERE site_id=$1 AND anchor_type='physical-marker' AND metadata->'pattern'=$2::jsonb`,
    [siteId, pattern],
  );
  if (duplicate.rowCount)
    throw new ConflictException(
      "Ce motif identifie déjà un marqueur. Réutilisez explicitement son identité.",
    );
  const result = await tx.query<{ id: string }>(
    `INSERT INTO ar_anchors(site_id,anchor_type,qr_code,metadata) VALUES ($1,'physical-marker',$2,$3::jsonb) RETURNING id`,
    [
      siteId,
      body.spatial.pattern.type === "qr" ? body.spatial.pattern.content : null,
      JSON.stringify({ pattern: body.spatial.pattern }),
    ],
  );
  const marker = result.rows[0];
  if (!marker) throw new Error("Identité physique non enregistrée.");
  return marker.id;
}

@Injectable()
export class ArPhysicalMarkersRepository {
  public constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  public async list(siteId: string, revisionId: string) {
    return (
      await this.db.query<ArPhysicalMarkerPlacement>(
        `SELECT ${columns} FROM ${source} WHERE p.site_id=$1 AND p.model_revision_id=$2 ORDER BY p.created_at,p.id`,
        [siteId, revisionId],
      )
    ).rows;
  }

  public get(siteId: string, revisionId: string, id: string) {
    return findPlacement(this.db, siteId, revisionId, id);
  }

  public async create(
    siteId: string,
    userId: string,
    body: CreatePhysicalMarkerPlacement,
    support: IfcSupportMetadata,
  ) {
    return this.db.withTransaction(async (tx) => {
      const revisionId = body.spatial.modelRevisionId;
      await lockRevision(tx, siteId, revisionId);
      const markerId = await physicalIdentity(tx, siteId, body);
      const duplicate = await tx.query(
        `SELECT id FROM ar_marker_placements WHERE marker_id=$1 AND model_revision_id=$2`,
        [markerId, revisionId],
      );
      if (duplicate.rowCount)
        throw new ConflictException("Ce marqueur possède déjà un placement sur cette révision.");
      const result = await tx.query<{ id: string }>(
        `INSERT INTO ar_marker_placements(marker_id,site_id,model_revision_id,name,spatial,support,installation_status,created_by)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8) RETURNING id`,
        [
          markerId,
          siteId,
          revisionId,
          body.name.trim(),
          JSON.stringify(body.spatial),
          JSON.stringify(support),
          body.installationStatus,
          userId,
        ],
      );
      const saved = result.rows[0];
      if (!saved) throw new Error("Placement non enregistré.");
      return findPlacement(tx, siteId, revisionId, saved.id);
    });
  }

  public async update(
    siteId: string,
    id: string,
    body: UpdatePhysicalMarkerPlacement,
    support: IfcSupportMetadata,
  ) {
    return this.db.withTransaction(async (tx) => {
      const revisionId = body.spatial.modelRevisionId;
      await lockRevision(tx, siteId, revisionId);
      const previous = await findPlacement(tx, siteId, revisionId, id);
      await physicalIdentity(tx, siteId, { ...body, existingMarkerId: previous.markerId });
      const result = await tx.query(
        `UPDATE ar_marker_placements SET name=$4,spatial=$5::jsonb,support=$6::jsonb,installation_status=$7,
          version=version+1,updated_at=clock_timestamp()
         WHERE site_id=$1 AND model_revision_id=$2 AND id=$3 AND version=$8`,
        [
          siteId,
          revisionId,
          id,
          body.name.trim(),
          JSON.stringify(body.spatial),
          JSON.stringify(support),
          body.installationStatus,
          body.expectedVersion,
        ],
      );
      if (!result.rowCount) throw new ConflictException("Placement modifié depuis son ouverture.");
      return findPlacement(tx, siteId, revisionId, id);
    });
  }

  public async delete(siteId: string, revisionId: string, id: string, expectedVersion: number) {
    await this.db.withTransaction(async (tx) => {
      await lockRevision(tx, siteId, revisionId, true);
      const previous = await findPlacement(tx, siteId, revisionId, id);
      const result = await tx.query(
        `DELETE FROM ar_marker_placements WHERE site_id=$1 AND model_revision_id=$2 AND id=$3 AND version=$4`,
        [siteId, revisionId, id, expectedVersion],
      );
      if (!result.rowCount) throw new ConflictException("Placement modifié depuis son ouverture.");
      await tx.query(
        `DELETE FROM ar_anchors a WHERE a.site_id=$1 AND a.id=$2 AND a.anchor_type='physical-marker'
        AND NOT EXISTS(SELECT 1 FROM ar_marker_placements p WHERE p.marker_id=a.id)`,
        [siteId, previous.markerId],
      );
    });
  }
}
