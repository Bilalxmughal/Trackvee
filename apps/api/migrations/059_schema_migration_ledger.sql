CREATE TABLE IF NOT EXISTS yotrack_schema_migrations (
  name        TEXT PRIMARY KEY,
  checksum    CHAR(64) NOT NULL,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
