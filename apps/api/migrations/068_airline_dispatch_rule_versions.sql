CREATE TABLE IF NOT EXISTS airline_dispatch_rule_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL REFERENCES airlines(id) ON DELETE CASCADE,
  base_code varchar(3) NOT NULL,
  timezone varchar(64) NOT NULL DEFAULT 'Asia/Karachi',
  reporting_offset_minutes integer NOT NULL DEFAULT 90,
  pickup_offset_minutes integer NOT NULL DEFAULT 45,
  crew_wait_minutes integer NOT NULL DEFAULT 0,
  travel_buffer_minutes integer NOT NULL DEFAULT 0,
  fo_cp_clubbing_enabled boolean NOT NULL DEFAULT false,
  effective_from date NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_airline_dispatch_rules_tenant FOREIGN KEY (airline_id, organization_id)
    REFERENCES airlines (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT uq_airline_dispatch_rules_effective UNIQUE (airline_id, base_code, effective_from),
  CONSTRAINT ck_airline_dispatch_base CHECK (base_code IN ('LHE', 'ISB', 'KHI')),
  CONSTRAINT ck_airline_dispatch_offsets CHECK (
    reporting_offset_minutes BETWEEN 0 AND 720 AND
    pickup_offset_minutes BETWEEN 0 AND 720 AND
    crew_wait_minutes BETWEEN 0 AND 360 AND
    travel_buffer_minutes BETWEEN 0 AND 360
  )
);

CREATE INDEX IF NOT EXISTS idx_airline_dispatch_rules_lookup
  ON airline_dispatch_rule_versions (organization_id, airline_id, base_code, effective_from DESC);

-- Older installations may already have airline_vehicles without the table-level
-- unique constraint from migration 043. Recreate the referenced key before the
-- assignment-scoped foreign key below.
CREATE UNIQUE INDEX IF NOT EXISTS uq_airline_vehicles_airline_vehicle
  ON airline_vehicles (airline_id, vehicle_id);

CREATE TABLE IF NOT EXISTS airline_vehicle_dispatch_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL REFERENCES airlines(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  passenger_capacity integer NOT NULL,
  luggage_capacity_pieces integer NOT NULL,
  max_crew_per_ride integer NOT NULL,
  crew_sharing_allowed boolean NOT NULL DEFAULT true,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_airline_vehicle_profile_tenant FOREIGN KEY (airline_id, organization_id)
    REFERENCES airlines (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT fk_airline_vehicle_profile_assignment FOREIGN KEY (airline_id, vehicle_id)
    REFERENCES airline_vehicles (airline_id, vehicle_id) ON DELETE CASCADE,
  CONSTRAINT uq_airline_vehicle_dispatch_profile UNIQUE (airline_id, vehicle_id),
  CONSTRAINT ck_airline_vehicle_dispatch_capacity CHECK (
    passenger_capacity BETWEEN 1 AND 100 AND
    luggage_capacity_pieces BETWEEN 0 AND 200 AND
    max_crew_per_ride BETWEEN 1 AND passenger_capacity
  )
);

CREATE INDEX IF NOT EXISTS idx_airline_vehicle_dispatch_profiles_tenant
  ON airline_vehicle_dispatch_profiles (organization_id, airline_id);
