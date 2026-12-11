CREATE TABLE IF NOT EXISTS server_monitor_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  memory_threshold_percent SMALLINT NOT NULL DEFAULT 85 CHECK (memory_threshold_percent BETWEEN 50 AND 99),
  disk_threshold_percent SMALLINT NOT NULL DEFAULT 85 CHECK (disk_threshold_percent BETWEEN 50 AND 99),
  load_threshold_percent SMALLINT NOT NULL DEFAULT 100 CHECK (load_threshold_percent BETWEEN 50 AND 300),
  api_error_threshold_percent SMALLINT NOT NULL DEFAULT 5 CHECK (api_error_threshold_percent BETWEEN 1 AND 50),
  api_p95_threshold_ms INTEGER NOT NULL DEFAULT 2000 CHECK (api_p95_threshold_ms BETWEEN 100 AND 60000),
  gateway_lag_threshold_seconds INTEGER NOT NULL DEFAULT 120 CHECK (gateway_lag_threshold_seconds BETWEEN 10 AND 3600),
  backup_max_age_hours SMALLINT NOT NULL DEFAULT 36 CHECK (backup_max_age_hours BETWEEN 1 AND 720),
  db_connection_threshold_percent SMALLINT NOT NULL DEFAULT 80 CHECK (db_connection_threshold_percent BETWEEN 50 AND 99),
  db_slow_query_threshold_seconds INTEGER NOT NULL DEFAULT 10 CHECK (db_slow_query_threshold_seconds BETWEEN 1 AND 3600),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO server_monitor_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS server_metric_samples (
  sampled_at TIMESTAMPTZ PRIMARY KEY,
  cpu_cores SMALLINT NOT NULL,
  load_1m DOUBLE PRECISION NOT NULL,
  load_5m DOUBLE PRECISION NOT NULL,
  load_15m DOUBLE PRECISION NOT NULL,
  memory_used_percent SMALLINT,
  disk_used_percent SMALLINT,
  api_request_count INTEGER NOT NULL DEFAULT 0,
  api_5xx_count INTEGER NOT NULL DEFAULT 0,
  api_p95_ms INTEGER,
  gateway_ingest_count INTEGER NOT NULL DEFAULT 0,
  gateway_ingest_failures INTEGER NOT NULL DEFAULT 0,
  gateway_max_packet_lag_seconds INTEGER,
  api_status TEXT NOT NULL DEFAULT 'unknown',
  gateway_status TEXT NOT NULL DEFAULT 'unknown',
  backup_status TEXT NOT NULL DEFAULT 'not_configured',
  backup_last_file_at TIMESTAMPTZ,
  backup_size_bytes BIGINT,
  db_active_connections INTEGER,
  db_max_connections INTEGER,
  db_longest_active_query_seconds INTEGER,
  active_tracker_count INTEGER
);

CREATE INDEX IF NOT EXISTS idx_server_metric_samples_sampled_at
  ON server_metric_samples (sampled_at DESC);

CREATE TABLE IF NOT EXISTS server_monitor_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_key TEXT NOT NULL UNIQUE,
  severity TEXT NOT NULL CHECK (severity IN ('warning', 'critical')),
  message TEXT NOT NULL,
  current_value DOUBLE PRECISION,
  threshold_value DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_server_monitor_alerts_status_last_seen
  ON server_monitor_alerts (status, last_seen_at DESC);
