import { Inject, Injectable } from "@nestjs/common";
import type { ArConfiguration, ArModel, ArSavedConfiguration } from "@smartsite/shared";
import { DatabaseService } from "../database/database.service.js";

@Injectable()
export class ArPreparationRepository {
  public constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  public async siteAccess(siteId: string, organizationId: string, userId: string) {
    const result = await this.db.query<{ member: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM site_members m JOIN roles r ON r.id = m.role_id
         WHERE m.site_id = s.id AND m.user_id = $3
         AND r.code = ANY($4::varchar[])) AS member
       FROM sites s WHERE s.id = $1 AND s.organization_id = $2`,
      [siteId, organizationId, userId, ["administrateur", "chef_chantier", "architecte"]],
    );
    return result.rows[0];
  }

  public async listModels(siteId: string): Promise<ArModel[]> {
    const result = await this.db.query<ArModel>(
      `SELECT id, name, created_at::text AS "createdAt" FROM ar_preparation_models
       WHERE site_id = $1 ORDER BY created_at DESC, id`,
      [siteId],
    );
    return result.rows;
  }

  public async createModel(
    id: string,
    siteId: string,
    userId: string,
    name: string,
    blobPath: string,
  ): Promise<ArModel> {
    const result = await this.db.query<ArModel>(
      `INSERT INTO ar_preparation_models (id, site_id, created_by, name, blob_path)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, created_at::text AS "createdAt"`,
      [id, siteId, userId, name, blobPath],
    );
    const model = result.rows[0];
    if (!model) throw new Error("Le modèle n’a pas pu être enregistré.");
    return model;
  }

  public async findModel(siteId: string, modelId: string) {
    const result = await this.db.query<{ name: string; blob_path: string }>(
      `SELECT name, blob_path FROM ar_preparation_models WHERE id = $1 AND site_id = $2`,
      [modelId, siteId],
    );
    return result.rows[0];
  }

  public async listConfigurations(modelId: string): Promise<ArSavedConfiguration[]> {
    const result = await this.db.query<ArSavedConfiguration>(
      `SELECT id, name, payload, created_at::text AS "createdAt" FROM ar_preparation_configurations
       WHERE model_id = $1 ORDER BY created_at DESC, id`,
      [modelId],
    );
    return result.rows;
  }

  public async saveConfiguration(
    modelId: string,
    userId: string,
    payload: ArConfiguration,
  ): Promise<ArSavedConfiguration> {
    const result = await this.db.query<ArSavedConfiguration>(
      `INSERT INTO ar_preparation_configurations (model_id, created_by, name, payload)
       VALUES ($1, $2, $3, $4::jsonb) RETURNING id, name, payload, created_at::text AS "createdAt"`,
      [modelId, userId, payload.name, JSON.stringify(payload)],
    );
    const saved = result.rows[0];
    if (!saved) throw new Error("La configuration n’a pas pu être enregistrée.");
    return saved;
  }
}
