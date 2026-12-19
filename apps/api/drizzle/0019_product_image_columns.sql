-- Product image columns are part of the current Drizzle schema. Older production
-- databases may predate the Google Drive image integration.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS image_data_url text,
  ADD COLUMN IF NOT EXISTS image_drive_file_id text;
