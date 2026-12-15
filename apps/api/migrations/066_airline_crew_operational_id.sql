ALTER TABLE airline_crews
  ADD COLUMN IF NOT EXISTS airline_crew_id VARCHAR(100);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ck_airline_crews_crew_id_not_blank'
      AND conrelid = 'airline_crews'::regclass
  ) THEN
    ALTER TABLE airline_crews
      ADD CONSTRAINT ck_airline_crews_crew_id_not_blank
      CHECK (airline_crew_id IS NULL OR btrim(airline_crew_id) <> '');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_airline_crews_airline_crew_id
  ON airline_crews (airline_id, airline_crew_id)
  WHERE airline_crew_id IS NOT NULL;
