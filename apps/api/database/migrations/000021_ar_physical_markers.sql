-- Additive: immutable IFC imports, isolated from historical A/B/C payloads.
ALTER TABLE ar_preparation_models ADD CONSTRAINT ar_preparation_models_id_site_unique UNIQUE (id, site_id);
ALTER TABLE ar_anchors ADD CONSTRAINT ar_anchors_id_site_unique UNIQUE (id, site_id);

CREATE TABLE ar_model_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  model_id uuid NOT NULL UNIQUE,
  lineage_id uuid NOT NULL,
  revision_number integer NOT NULL CHECK (revision_number > 0),
  previous_revision_id uuid,
  superseded_by_revision_id uuid,
  file_sha256 varchar(64) NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata) = 'object'),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, site_id),
  UNIQUE (lineage_id, revision_number),
  FOREIGN KEY (model_id, site_id) REFERENCES ar_preparation_models(id, site_id) ON DELETE CASCADE,
  FOREIGN KEY (previous_revision_id, site_id) REFERENCES ar_model_revisions(id, site_id),
  FOREIGN KEY (superseded_by_revision_id, site_id) REFERENCES ar_model_revisions(id, site_id)
);

CREATE TABLE ar_marker_placements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marker_id uuid NOT NULL,
  site_id uuid NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  model_revision_id uuid NOT NULL,
  name varchar(150) NOT NULL CHECK (length(trim(name)) > 0),
  spatial jsonb NOT NULL CHECK (jsonb_typeof(spatial) = 'object'),
  support jsonb NOT NULL CHECK (jsonb_typeof(support) = 'object'),
  installation_status varchar(20) NOT NULL DEFAULT 'planned'
    CHECK (installation_status IN ('planned', 'installed', 'removed')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (marker_id, model_revision_id),
  CHECK (spatial->>'modelRevisionId' = model_revision_id::text),
  FOREIGN KEY (marker_id, site_id) REFERENCES ar_anchors(id, site_id) ON DELETE CASCADE,
  FOREIGN KEY (model_revision_id, site_id) REFERENCES ar_model_revisions(id, site_id) ON DELETE CASCADE
);

CREATE INDEX ar_model_revisions_site_idx ON ar_model_revisions(site_id, lineage_id);
CREATE INDEX ar_marker_placements_revision_idx ON ar_marker_placements(site_id, model_revision_id);
CREATE UNIQUE INDEX ar_physical_marker_qr_unique ON ar_anchors(site_id, qr_code)
  WHERE anchor_type = 'physical-marker' AND qr_code IS NOT NULL;
CREATE UNIQUE INDEX ar_physical_marker_tag_unique ON ar_anchors
  (site_id, (metadata->'pattern'->>'family'), (metadata->'pattern'->>'tagId'))
  WHERE anchor_type = 'physical-marker' AND metadata->'pattern'->>'type' = 'apriltag';
