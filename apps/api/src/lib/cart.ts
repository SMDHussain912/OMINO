import { and, eq } from "drizzle-orm";
import { calculateBill, type Cart } from "@omino/shared";
import { db } from "../db/client";
import { cartItems, carts } from "../db/schema";
import { getProduct } from "./catalog";

export async function ensureCart(cartId?: string | null, userId?: string | null) {
  if (cartId) {
    const [existing] = await db.select().from(carts).where(eq(carts.id, cartId)).limit(1);
    if (existing) {
      if (userId && !existing.userId) {
        await db.update(carts).set({ userId }).where(eq(carts.id, existing.id));
      }
      return existing.id;
    }
  }

  if (userId) {
    const [userCart] = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (userCart) return userCart.id;
  }

  const [created] = await db.insert(carts).values({ userId: userId ?? null }).returning();
  return created.id;
}

export async function readCart(cartId: string): Promise<Cart> {
  const rows = await db.select().from(cartItems).where(eq(cartItems.cartId, cartId));
  const items = [];
  for (const row of rows) {
    const product = await getProduct(row.productId);
    if (!product) continue;
    items.push({
      product,
      quantity: row.quantity,
      lineTotalPaise: product.pricePaise * row.quantity,
    });
  }
  const itemTotalPaise = items.reduce((sum, item) => sum + item.lineTotalPaise, 0);
  return {
    id: cartId,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    bill: calculateBill(itemTotalPaise),
  };
}

export async function setCartItem(cartId: string, productId: string, quantity: number) {
  const product = await getProduct(productId);
  if (!product) {
    throw Object.assign(new Error("Product not found"), { status: 404 });
  }
  if (quantity > 0 && !product.inStock) {
    throw Object.assign(new Error("This item is out of stock"), { status: 409 });
  }
  if (quantity > product.stock) {
    throw Object.assign(new Error("Not enough stock"), { status: 409 });
  }

  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)))
    .limit(1);

  if (quantity <= 0) {
    if (existing) {
      await db.delete(cartItems).where(eq(cartItems.id, existing.id));
    }
  } else if (existing) {
    await db.update(cartItems).set({ quantity }).where(eq(cartItems.id, existing.id));
  } else {
    await db.insert(cartItems).values({ cartId, productId, quantity });
  }

  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
  return readCart(cartId);
}

export async function mergeCarts(fromCartId: string, toCartId: string) {
  if (fromCartId === toCartId) return readCart(toCartId);
  const source = await db.select().from(cartItems).where(eq(cartItems.cartId, fromCartId));
  for (const item of source) {
    const product = await getProduct(item.productId);
    if (!product || !product.inStock) continue;

    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, toCartId), eq(cartItems.productId, item.productId)))
      .limit(1);
    const mergedQuantity = Math.min(
      20,
      product.stock,
      (existing?.quantity ?? 0) + item.quantity,
    );
    if (mergedQuantity <= 0) continue;

    if (existing) {
      await db
        .update(cartItems)
        .set({ quantity: mergedQuantity })
        .where(eq(cartItems.id, existing.id));
    } else {
      await db.insert(cartItems).values({
        cartId: toCartId,
        productId: item.productId,
        quantity: mergedQuantity,
      });
    }
  }
  await db.delete(cartItems).where(eq(cartItems.cartId, fromCartId));
  await db.delete(carts).where(eq(carts.id, fromCartId));
  return readCart(toCartId);
}

export async function clearCart(cartId: string) {
  await db.delete(cartItems).where(eq(cartItems.cartId, cartId));
  return readCart(cartId);
}
