-- Reconcile the two independently added 055 migrations when the initial
-- migration ledger bootstrap recorded the production baseline without them.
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

CREATE TABLE IF NOT EXISTS user_city_access (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  city_id UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, city_id)
);

CREATE INDEX IF NOT EXISTS idx_user_city_access_user_id ON user_city_access(user_id);
CREATE INDEX IF NOT EXISTS idx_user_city_access_city_id ON user_city_access(city_id);
