ALTER TABLE devices
  ADD COLUMN IF NOT EXISTS ignition_off_at TIMESTAMPTZ;

-- Preserve a useful timer for devices already reporting ignition off when
-- this feature is deployed. Future transitions are timestamped by check-in.
UPDATE devices
SET ignition_off_at = last_seen_at
WHERE last_ignition = FALSE
  AND ignition_off_at IS NULL
  AND last_seen_at IS NOT NULL;
