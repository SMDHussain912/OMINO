CREATE TABLE IF NOT EXISTS partner_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL CONSTRAINT partner_role CHECK (role IN ('merchant', 'rider')),
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  password_hash text NOT NULL,
  address text,
  vehicle text,
  pincode text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS partner_pending_email ON partner_applications(role, email);
