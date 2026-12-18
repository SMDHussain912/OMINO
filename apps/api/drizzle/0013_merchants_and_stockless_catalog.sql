CREATE TABLE IF NOT EXISTS merchants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO merchants (name, phone, email, address, is_active)
SELECT 'OMINO Store', '', '', '', true
WHERE NOT EXISTS (SELECT 1 FROM merchants);

DO $$
BEGIN
  -- Existing installations already have products; fresh installations create
  -- the products table immediately after this migration via drizzle-kit push.
  IF to_regclass('public.products') IS NOT NULL THEN
    ALTER TABLE products ADD COLUMN IF NOT EXISTS merchant_id uuid;

    UPDATE products
    SET merchant_id = (
      SELECT id FROM merchants
      WHERE is_active = true
      ORDER BY created_at ASC
      LIMIT 1
    )
    WHERE merchant_id IS NULL;

    ALTER TABLE products ALTER COLUMN merchant_id SET NOT NULL;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'products_merchant_id_merchants_id_fk'
        AND conrelid = 'public.products'::regclass
    ) THEN
      ALTER TABLE products
        ADD CONSTRAINT products_merchant_id_merchants_id_fk
        FOREIGN KEY (merchant_id) REFERENCES merchants(id);
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS products_merchant_id_idx ON products(merchant_id)';
  END IF;
END $$;
