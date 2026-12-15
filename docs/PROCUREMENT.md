# OMINO supplier and purchase-order operations

## What procurement manages

The Admin **Suppliers & Purchase Orders** tab maintains supplier contact records and purchase orders for catalog products.

- Suppliers can be created with a name, contact person, phone, email, and address.
- A purchase order contains one or more unique product lines, ordered quantities, and unit costs.
- The purchase-order total is stored in paise.
- Creating a purchase order does **not** change inventory.
- Receiving goods is the only procurement action that increases stock. Each received quantity creates a `restock` inventory movement with before/after quantities and a purchase-order reference.

## Receiving deliveries

Deliveries may arrive in multiple consignments. For each purchase-order line, enter the quantity physically received in the current delivery, then select **Record received quantities**.

The API validates that each submitted line belongs to the selected purchase order, quantities are positive whole numbers, no line receives more than its outstanding ordered quantity, and the purchase order is not already fully received or cancelled.

The stock update, received quantity update, inventory movement, and purchase-order status update run in one database transaction. A failed validation rolls back the entire receiving batch. The status is `ordered`, `partially_received`, or `received` based on the quantities recorded.

## Cancelling purchase orders

An admin can cancel an `ordered` or `partially_received` purchase order. Cancellation is transactional and preserves all quantities already received in inventory. The API reports the received and outstanding unit totals; outstanding units are cancelled and cannot later be received. Fully received and already cancelled orders cannot be cancelled again. Cancellation does not create an inventory movement because it does not change physical stock.

## API endpoints

All endpoints require an authenticated admin session:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/admin/procurement` | Supplier and purchase-order overview |
| POST | `/admin/suppliers` | Create a supplier |
| POST | `/admin/purchase-orders` | Create a purchase order |
| POST | `/admin/purchase-orders/:id/receive` | Record received line quantities |
| POST | `/admin/purchase-orders/:id/cancel` | Cancel outstanding quantities; retain received stock |

The receive endpoint accepts JSON in this shape:

```json
{
  "items": [
    { "itemId": "purchase-order-line-id", "quantity": 4 },
    { "itemId": "another-line-id", "quantity": 2 }
  ]
}
```

## Database deployment

The supplier, purchase-order, and purchase-order-item tables are part of the Drizzle schema in `apps/api/src/db/schema.ts`.

Before using procurement on a deployed API, take a fresh encrypted database backup and run the schema sync against the **production API service's** `DATABASE_URL`:

```bash
pnpm --filter @omino/api db:push
```

Run this from the repository root in a trusted environment. Do not put the production database URL in the customer web/mobile build or commit it to the repository. GitHub Actions uses its own isolated PostgreSQL service for CI; that does not migrate the production database.

After syncing, deploy the API and admin app from the same commit. Verify supplier creation and a small test purchase order before using it for live stock receipts.
