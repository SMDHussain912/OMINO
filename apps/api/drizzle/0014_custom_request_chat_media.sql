ALTER TABLE custom_request_messages
  ALTER COLUMN message SET DEFAULT '',
  ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS media_object_key text,
  ADD COLUMN IF NOT EXISTS media_content_type text,
  ADD COLUMN IF NOT EXISTS media_size_bytes integer,
  ADD COLUMN IF NOT EXISTS duration_seconds integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'custom_request_messages_media_type_check'
      AND conrelid = 'custom_request_messages'::regclass
  ) THEN
    ALTER TABLE custom_request_messages
      ADD CONSTRAINT custom_request_messages_media_type_check
      CHECK (media_type IN ('text', 'image', 'audio'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'custom_request_messages_media_metadata_check'
      AND conrelid = 'custom_request_messages'::regclass
  ) THEN
    ALTER TABLE custom_request_messages
      ADD CONSTRAINT custom_request_messages_media_metadata_check
      CHECK (
        (media_type = 'text' AND media_object_key IS NULL AND media_content_type IS NULL AND media_size_bytes IS NULL)
        OR
        (media_type IN ('image', 'audio') AND media_object_key IS NOT NULL AND media_content_type IS NOT NULL AND media_size_bytes > 0)
      );
  END IF;
END $$;
