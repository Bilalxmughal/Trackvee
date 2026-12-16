CREATE TABLE IF NOT EXISTS airline_flight_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  airline_id uuid NOT NULL REFERENCES airlines(id) ON DELETE CASCADE,
  flight_number varchar(20) NOT NULL,
  origin_code varchar(3) NOT NULL,
  destination_code varchar(3) NOT NULL,
  base_code varchar(3) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_airline_flight_route_tenant FOREIGN KEY (airline_id, organization_id)
    REFERENCES airlines (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT uq_airline_flight_route UNIQUE (airline_id, flight_number, origin_code, destination_code),
  CONSTRAINT ck_airline_flight_route_codes CHECK (
    origin_code ~ '^[A-Z0-9]{3}$' AND destination_code ~ '^[A-Z0-9]{3}$' AND
    origin_code <> destination_code AND base_code IN ('LHE', 'ISB', 'KHI')
  )
);

CREATE INDEX IF NOT EXISTS idx_airline_flight_routes_tenant_base
  ON airline_flight_routes (organization_id, airline_id, base_code, is_active, flight_number);
