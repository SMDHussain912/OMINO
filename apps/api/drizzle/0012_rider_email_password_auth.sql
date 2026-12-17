ALTER TABLE riders ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE riders ADD COLUMN IF NOT EXISTS password_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS riders_email_unique ON riders (email) WHERE email IS NOT NULL;
