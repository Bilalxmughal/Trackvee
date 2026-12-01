ALTER TABLE push_notification_campaigns
  ADD COLUMN IF NOT EXISTS display_id INTEGER;

UPDATE push_notification_campaigns
SET display_id = nextval('global_display_id_seq')
WHERE display_id IS NULL;

ALTER TABLE push_notification_campaigns
  ALTER COLUMN display_id SET DEFAULT nextval('global_display_id_seq'),
  ALTER COLUMN display_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_push_campaigns_display_id
  ON push_notification_campaigns (display_id);
