ALTER TABLE merchants
  ADD COLUMN IF NOT EXISTS password_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS merchants_email_unique
  ON merchants(email)
  WHERE email <> '';

CREATE TABLE IF NOT EXISTS merchant_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS merchant_order_fulfillments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES merchants(id),
  status text NOT NULL DEFAULT 'pending',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS merchant_order_fulfillments_order_merchant_unique
  ON merchant_order_fulfillments(order_id, merchant_id);

INSERT INTO merchant_order_fulfillments (order_id, merchant_id)
SELECT DISTINCT oi.order_id, p.merchant_id
FROM order_items oi
INNER JOIN products p ON p.id = oi.product_id
ON CONFLICT (order_id, merchant_id) DO NOTHING;
