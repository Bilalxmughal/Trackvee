CREATE TABLE IF NOT EXISTS push_notification_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  target JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'sending', 'sent', 'partial', 'failed', 'cancelled')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_push_campaigns_due
  ON push_notification_campaigns (scheduled_at)
  WHERE status = 'scheduled';

CREATE TABLE IF NOT EXISTS push_notification_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES push_notification_campaigns(id) ON DELETE CASCADE,
  notification_type VARCHAR(12) NOT NULL DEFAULT 'campaign' CHECK (notification_type IN ('campaign', 'alert')),
  subject VARCHAR(120),
  body TEXT,
  alert_log_id UUID REFERENCES alert_logs(id) ON DELETE SET NULL,
  user_id UUID,
  user_name VARCHAR(200),
  user_email VARCHAR(255),
  organization_id UUID,
  organization_name VARCHAR(200),
  organization_type VARCHAR(10),
  city_id UUID,
  city_name VARCHAR(120),
  status VARCHAR(20) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'partial', 'failed', 'no_device')),
  device_count INTEGER NOT NULL DEFAULT 0,
  accepted_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  sent_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, user_id),
  CHECK ((notification_type = 'campaign' AND campaign_id IS NOT NULL) OR (notification_type = 'alert' AND campaign_id IS NULL))
);

CREATE INDEX IF NOT EXISTS ix_push_recipients_user_inbox
  ON push_notification_recipients (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_push_recipients_campaign_status
  ON push_notification_recipients (campaign_id, status);
