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

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS merchant_id uuid REFERENCES merchants(id);

UPDATE order_items oi
SET merchant_id = p.merchant_id
FROM products p
WHERE p.id = oi.product_id
  AND oi.merchant_id IS NULL;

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

INSERT INTO merchant_order_fulfillments (order_id, merchant_id, status, completed_at)
SELECT DISTINCT
  oi.order_id,
  oi.merchant_id,
  CASE WHEN o.status_override IN ('out_for_delivery', 'delivered') THEN 'completed' ELSE 'pending' END,
  CASE WHEN o.status_override IN ('out_for_delivery', 'delivered') THEN o.created_at ELSE NULL END
FROM order_items oi
INNER JOIN orders o ON o.id = oi.order_id
WHERE oi.merchant_id IS NOT NULL
  AND o.cancelled_at IS NULL
ON CONFLICT (order_id, merchant_id) DO UPDATE
SET status = EXCLUDED.status, completed_at = EXCLUDED.completed_at
WHERE merchant_order_fulfillments.status = 'pending'
  AND EXCLUDED.status = 'completed';
