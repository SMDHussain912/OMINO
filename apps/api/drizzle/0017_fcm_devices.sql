CREATE TABLE IF NOT EXISTS fcm_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type text NOT NULL CHECK (actor_type IN ('client', 'admin', 'rider', 'merchant')),
  actor_id uuid NOT NULL,
  token text NOT NULL UNIQUE,
  platform text NOT NULL DEFAULT 'android',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fcm_devices_actor_idx ON fcm_devices (actor_type, actor_id);
