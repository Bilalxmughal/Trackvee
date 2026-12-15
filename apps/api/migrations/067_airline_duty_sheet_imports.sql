CREATE UNIQUE INDEX IF NOT EXISTS uq_airlines_id_organization
  ON airlines (id, organization_id);

CREATE TABLE IF NOT EXISTS airline_duty_sheet_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL REFERENCES airlines(id) ON DELETE CASCADE,
  source_sha256 char(64) NOT NULL,
  source_file_path text NOT NULL,
  original_file_name varchar(255) NOT NULL,
  parser_version varchar(40) NOT NULL,
  operational_date date,
  status varchar(24) NOT NULL DEFAULT 'queued',
  row_count integer NOT NULL DEFAULT 0,
  failure_reason text,
  uploaded_by uuid NOT NULL,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_airline_duty_sheet_hash UNIQUE (airline_id, source_sha256),
  CONSTRAINT uq_airline_duty_import_tenant UNIQUE (id, organization_id, airline_id),
  CONSTRAINT fk_airline_duty_import_tenant FOREIGN KEY (airline_id, organization_id)
    REFERENCES airlines (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT ck_airline_duty_sheet_status CHECK (status IN ('queued', 'processing', 'draft', 'failed', 'approved'))
);

CREATE INDEX IF NOT EXISTS idx_airline_duty_sheet_imports_tenant_date
  ON airline_duty_sheet_imports (organization_id, airline_id, operational_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS airline_duty_sheet_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL REFERENCES airlines(id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES airline_duty_sheet_imports(id) ON DELETE CASCADE,
  row_index integer NOT NULL,
  row_type varchar(32) NOT NULL,
  source_page integer NOT NULL,
  source_y numeric(8,2),
  sequence_no varchar(30),
  normalized_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  validation_issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  status varchar(24) NOT NULL DEFAULT 'needs_review',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_airline_duty_sheet_row UNIQUE (import_id, row_index),
  CONSTRAINT fk_airline_duty_row_tenant FOREIGN KEY (import_id, organization_id, airline_id)
    REFERENCES airline_duty_sheet_imports (id, organization_id, airline_id) ON DELETE CASCADE,
  CONSTRAINT ck_airline_duty_sheet_row_type CHECK (row_type IN ('flight-sector', 'crew-assignment', 'standby', 'deadhead', 'deadhead-transport', 'unclassified')),
  CONSTRAINT ck_airline_duty_sheet_row_status CHECK (status IN ('needs_review', 'valid', 'invalid'))
);

CREATE INDEX IF NOT EXISTS idx_airline_duty_sheet_rows_tenant_import
  ON airline_duty_sheet_rows (organization_id, airline_id, import_id, row_index);
