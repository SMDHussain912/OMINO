-- Restore the merchant relationship expected by the current catalog query.
-- Existing products are preserved and assigned to a system merchant only when
-- they do not already have a merchant_id.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS merchant_id uuid;

DO $$
DECLARE
  fallback_merchant_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM products WHERE merchant_id IS NULL) THEN
    SELECT id
      INTO fallback_merchant_id
      FROM merchants
      WHERE email = 'system@omino.local'
      LIMIT 1;

    IF fallback_merchant_id IS NULL THEN
      INSERT INTO merchants (name, email, address, is_active)
      VALUES ('OMINO Hub', 'system@omino.local', '', true)
      RETURNING id INTO fallback_merchant_id;
    END IF;

    UPDATE products
      SET merchant_id = fallback_merchant_id
      WHERE merchant_id IS NULL;
  END IF;
END $$;

ALTER TABLE products
  ALTER COLUMN merchant_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'products'::regclass
      AND confrelid = 'merchants'::regclass
      AND contype = 'f'
      AND conkey = ARRAY[
        (SELECT attnum
         FROM pg_attribute
         WHERE attrelid = 'products'::regclass
           AND attname = 'merchant_id'
           AND NOT attisdropped)
      ]::smallint[]
  ) THEN
    ALTER TABLE products
      ADD CONSTRAINT products_merchant_id_merchants_id_fk
      FOREIGN KEY (merchant_id) REFERENCES merchants(id);
  END IF;
END $$;
