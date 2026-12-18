ALTER TABLE riders
  ADD COLUMN IF NOT EXISTS is_online boolean NOT NULL DEFAULT false;

ALTER TABLE riders
  ALTER COLUMN is_online SET DEFAULT false;
