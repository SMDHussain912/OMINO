-- Older deployments can have the request and catalog tables without image columns.
ALTER TABLE IF EXISTS categories ADD COLUMN IF NOT EXISTS image_data_url text;
ALTER TABLE IF EXISTS banners ADD COLUMN IF NOT EXISTS image_data_url text;
ALTER TABLE IF EXISTS custom_requests ADD COLUMN IF NOT EXISTS image_data_url text;
