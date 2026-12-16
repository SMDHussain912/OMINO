CREATE TABLE IF NOT EXISTS "custom_request_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "request_id" uuid NOT NULL REFERENCES "custom_requests"("id") ON DELETE CASCADE,
  "sender_role" text NOT NULL CHECK ("sender_role" IN ('customer', 'rider')),
  "sender_id" uuid NOT NULL,
  "message" text NOT NULL CHECK (char_length("message") BETWEEN 1 AND 2000),
  "created_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "custom_request_messages_request_created_idx"
  ON "custom_request_messages" ("request_id", "created_at");
