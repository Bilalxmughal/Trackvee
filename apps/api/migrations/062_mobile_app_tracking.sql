CREATE TABLE IF NOT EXISTS mobile_app_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  installation_id UUID NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  platform VARCHAR(10) NOT NULL CHECK (platform IN ('ios', 'android')),
  manufacturer VARCHAR(100),
  model VARCHAR(160),
  os_name VARCHAR(40),
  os_version VARCHAR(80),
  app_version VARCHAR(40),
  build_version VARCHAR(40),
  consent_version VARCHAR(20) NOT NULL DEFAULT 'v1',
  consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  consent_revoked_at TIMESTAMPTZ,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_mobile_app_installs_org_last_seen
  ON mobile_app_installs (organization_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS ix_mobile_app_installs_user
  ON mobile_app_installs (user_id);

ALTER TABLE mobile_push_tokens
  ADD COLUMN IF NOT EXISTS installation_id UUID
  REFERENCES mobile_app_installs(installation_id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_mobile_push_tokens_installation
  ON mobile_push_tokens (installation_id);

CREATE TABLE IF NOT EXISTS mobile_app_usage_events (
  event_id UUID PRIMARY KEY,
  installation_id UUID NOT NULL REFERENCES mobile_app_installs(installation_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_type VARCHAR(32) NOT NULL DEFAULT 'screen_view'
    CHECK (event_type IN ('screen_view', 'sponsor_impression', 'sponsor_click')),
  screen_key VARCHAR(80),
  placement_key VARCHAR(80),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds BETWEEN 0 AND 21600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ended_at >= started_at),
  CHECK (
    (event_type = 'screen_view' AND screen_key IS NOT NULL AND placement_key IS NULL)
    OR (event_type IN ('sponsor_impression', 'sponsor_click') AND placement_key IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS ix_mobile_app_usage_org_time
  ON mobile_app_usage_events (organization_id, started_at DESC);
CREATE INDEX IF NOT EXISTS ix_mobile_app_usage_screen_time
  ON mobile_app_usage_events (screen_key, started_at DESC)
  WHERE event_type = 'screen_view';
CREATE INDEX IF NOT EXISTS ix_mobile_app_usage_user_time
  ON mobile_app_usage_events (user_id, started_at DESC);
