CREATE TABLE IF NOT EXISTS internal_role_permissions (
  role        VARCHAR(30) PRIMARY KEY,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO internal_role_permissions (role, permissions)
VALUES
  ('super_admin', '{}'::jsonb),
  ('admin', '{}'::jsonb),
  ('ops', '{}'::jsonb),
  ('live_ops', '{}'::jsonb),
  ('agent', '{}'::jsonb),
  ('chat_support', '{}'::jsonb),
  ('viewer', '{}'::jsonb)
ON CONFLICT (role) DO NOTHING;
