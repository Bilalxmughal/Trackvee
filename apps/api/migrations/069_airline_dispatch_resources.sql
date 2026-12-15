CREATE TABLE IF NOT EXISTS airline_dispatch_drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL,
  driver_code varchar(64),
  name varchar(120) NOT NULL,
  phone varchar(30),
  minimum_rest_minutes integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_airline_dispatch_driver_tenant FOREIGN KEY (airline_id, organization_id)
    REFERENCES airlines (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT uq_airline_dispatch_driver_scope UNIQUE (id, airline_id, organization_id),
  CONSTRAINT uq_airline_dispatch_driver_code UNIQUE (airline_id, driver_code),
  CONSTRAINT ck_airline_dispatch_driver_rest CHECK (minimum_rest_minutes BETWEEN 0 AND 2880)
);

CREATE INDEX IF NOT EXISTS idx_airline_dispatch_drivers_tenant
  ON airline_dispatch_drivers (organization_id, airline_id, active, name);

CREATE TABLE IF NOT EXISTS airline_dispatch_driver_windows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL,
  driver_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  window_type varchar(16) NOT NULL,
  reason varchar(240),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_airline_dispatch_driver_window_tenant FOREIGN KEY (driver_id, airline_id, organization_id)
    REFERENCES airline_dispatch_drivers (id, airline_id, organization_id) ON DELETE CASCADE,
  CONSTRAINT ck_airline_dispatch_driver_window_time CHECK (ends_at > starts_at),
  CONSTRAINT ck_airline_dispatch_driver_window_type CHECK (window_type IN ('available', 'unavailable')),
  CONSTRAINT ck_airline_dispatch_driver_window_reason CHECK (
    window_type <> 'unavailable' OR (reason IS NOT NULL AND length(trim(reason)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_airline_dispatch_driver_windows_lookup
  ON airline_dispatch_driver_windows (organization_id, airline_id, driver_id, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS airline_dispatch_vehicle_windows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  window_type varchar(16) NOT NULL,
  reason varchar(240),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_airline_dispatch_vehicle_window_tenant FOREIGN KEY (airline_id, organization_id)
    REFERENCES airlines (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT fk_airline_dispatch_vehicle_window_assignment FOREIGN KEY (airline_id, vehicle_id)
    REFERENCES airline_vehicles (airline_id, vehicle_id) ON DELETE CASCADE,
  CONSTRAINT ck_airline_dispatch_vehicle_window_time CHECK (ends_at > starts_at),
  CONSTRAINT ck_airline_dispatch_vehicle_window_type CHECK (window_type IN ('available', 'unavailable')),
  CONSTRAINT ck_airline_dispatch_vehicle_window_reason CHECK (
    window_type <> 'unavailable' OR (reason IS NOT NULL AND length(trim(reason)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_airline_dispatch_vehicle_windows_lookup
  ON airline_dispatch_vehicle_windows (organization_id, airline_id, vehicle_id, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS airline_dispatch_ad_hoc_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL,
  supplier_name varchar(120) NOT NULL,
  vehicle_name varchar(120) NOT NULL,
  registration_number varchar(32) NOT NULL,
  passenger_capacity integer NOT NULL,
  luggage_capacity_pieces integer NOT NULL,
  max_crew_per_ride integer NOT NULL,
  crew_sharing_allowed boolean NOT NULL DEFAULT false,
  driver_name varchar(120) NOT NULL,
  driver_phone varchar(30) NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  request_reason varchar(500) NOT NULL,
  approval_status varchar(16) NOT NULL DEFAULT 'pending',
  decision_reason varchar(500),
  created_by uuid NOT NULL,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_airline_dispatch_ad_hoc_tenant FOREIGN KEY (airline_id, organization_id)
    REFERENCES airlines (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT ck_airline_dispatch_ad_hoc_time CHECK (ends_at > starts_at),
  CONSTRAINT ck_airline_dispatch_ad_hoc_status CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT ck_airline_dispatch_ad_hoc_capacity CHECK (
    passenger_capacity BETWEEN 1 AND 100 AND
    luggage_capacity_pieces BETWEEN 0 AND 200 AND
    max_crew_per_ride BETWEEN 1 AND passenger_capacity
  ),
  CONSTRAINT ck_airline_dispatch_ad_hoc_decision CHECK (
    (approval_status = 'pending' AND decided_by IS NULL AND decided_at IS NULL) OR
    (approval_status IN ('approved', 'rejected') AND decided_by IS NOT NULL AND decided_at IS NOT NULL)
  ),
  CONSTRAINT ck_airline_dispatch_ad_hoc_rejection_reason CHECK (
    approval_status <> 'rejected' OR (decision_reason IS NOT NULL AND length(trim(decision_reason)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_airline_dispatch_ad_hoc_lookup
  ON airline_dispatch_ad_hoc_resources (organization_id, airline_id, approval_status, starts_at);

