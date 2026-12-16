ALTER TABLE "custom_request_messages"
  ADD COLUMN IF NOT EXISTS "read_at" timestamptz;
