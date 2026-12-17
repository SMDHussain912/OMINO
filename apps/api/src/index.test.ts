import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { calculateBill } from "@omino/shared";
import { db, sql } from "./db/client";
import {
  addresses,
  adminAccounts,
  adminSessions,
  cartItems,
  carts,
  customRequests,
  emailChallenges,
  passwordResetTokens,
  inventory,
  inventoryMovements,
  notifications,
  orderItems,
  orders,
  otpChallenges,
  productReviews,
  products,
  riders,
  riderAuthChallenges,
  riderSessions,
  sessions,
  supportClaims,
  users,
} from "./db/schema";
import app from "./index";
import { hashPassword, hashValue } from "./lib/crypto";
import { statusFromAge } from "./lib/status";

after(async () => {
  try {
  const [testUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.phone, "9876543211"))
    .limit(1);
  if (testUser) {
    const userOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.userId, testUser.id));
    for (const o of userOrders) {
      await db.delete(supportClaims).where(eq(supportClaims.orderId, o.id));
      await db.delete(orderItems).where(eq(orderItems.orderId, o.id));
    }
    await db.delete(orders).where(eq(orders.userId, testUser.id));
    await db.delete(productReviews).where(eq(productReviews.userId, testUser.id));
    await db.delete(customRequests).where(eq(customRequests.userId, testUser.id));
    await db.delete(notifications).where(eq(notifications.userId, testUser.id));
    const userCarts = await db
      .select({ id: carts.id })
      .from(carts)
      .where(eq(carts.userId, testUser.id));
    for (const c of userCarts) {
      await db.delete(cartItems).where(eq(cartItems.cartId, c.id));
    }
    await db.delete(carts).where(eq(carts.userId, testUser.id));
    await db.delete(addresses).where(eq(addresses.userId, testUser.id));
    await db.delete(sessions).where(eq(sessions.userId, testUser.id));
    await db.delete(users).where(eq(users.id, testUser.id));
  }
  const [emailTestUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, "customer@example.com"))
    .limit(1);
  if (emailTestUser) {
    const emailOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.userId, emailTestUser.id));
    for (const order of emailOrders) {
      await db.delete(supportClaims).where(eq(supportClaims.orderId, order.id));
      await db.delete(orderItems).where(eq(orderItems.orderId, order.id));
    }
    await db.delete(orders).where(eq(orders.userId, emailTestUser.id));
    const emailCarts = await db.select({ id: carts.id }).from(carts).where(eq(carts.userId, emailTestUser.id));
    for (const cart of emailCarts) await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await db.delete(carts).where(eq(carts.userId, emailTestUser.id));
    await db.delete(customRequests).where(eq(customRequests.userId, emailTestUser.id));
    await db.delete(productReviews).where(eq(productReviews.userId, emailTestUser.id));
    await db.delete(notifications).where(eq(notifications.userId, emailTestUser.id));
    await db.delete(addresses).where(eq(addresses.userId, emailTestUser.id));
    await db.delete(sessions).where(eq(sessions.userId, emailTestUser.id));
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, emailTestUser.id));
    await db.delete(users).where(eq(users.id, emailTestUser.id));
  }
  await db.delete(emailChallenges).where(eq(emailChallenges.email, "legacy-customer@example.com"));
  await db.delete(otpChallenges).where(eq(otpChallenges.phone, "9876509876"));
  const [legacyTestUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, "legacy-customer@example.com")).limit(1);
  if (legacyTestUser) {
    const legacyCarts = await db.select({ id: carts.id }).from(carts).where(eq(carts.userId, legacyTestUser.id));
    for (const cart of legacyCarts) await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await db.delete(carts).where(eq(carts.userId, legacyTestUser.id));
    await db.delete(customRequests).where(eq(customRequests.userId, legacyTestUser.id));
    await db.delete(productReviews).where(eq(productReviews.userId, legacyTestUser.id));
    await db.delete(notifications).where(eq(notifications.userId, legacyTestUser.id));
    await db.delete(addresses).where(eq(addresses.userId, legacyTestUser.id));
    await db.delete(sessions).where(eq(sessions.userId, legacyTestUser.id));
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, legacyTestUser.id));
    await db.delete(users).where(eq(users.id, legacyTestUser.id));
  }
  await db.delete(emailChallenges).where(eq(emailChallenges.email, "customer@example.com"));
  await db.delete(otpChallenges).where(eq(otpChallenges.phone, "9876543211"));
  await db.delete(notifications).where(eq(notifications.title, "Test Broadcast"));
  await db.delete(riders).where(eq(riders.name, "Bulk Rider 1"));
  const bulkProds = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.name, "Bulk Test Apple"));
  for (const p of bulkProds) {
    await db.delete(inventoryMovements).where(eq(inventoryMovements.productId, p.id));
    await db.delete(inventory).where(eq(inventory.productId, p.id));
    await db.delete(products).where(eq(products.id, p.id));
  }
  const riderTestProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.name, "Rider Lifecycle Test Product"));
  for (const p of riderTestProducts) {
    await db.delete(inventoryMovements).where(eq(inventoryMovements.productId, p.id));
    await db.delete(inventory).where(eq(inventory.productId, p.id));
    await db.delete(products).where(eq(products.id, p.id));
  }
  } finally {
    // Never leave postgres-js sockets open when cleanup itself fails.
    await sql.end({ timeout: 5 });
  }
});

describe("pricing & status helpers", () => {
  it("calculates empty, small-cart, standard, and free-delivery bills", () => {
    assert.equal(calculateBill(0).grandTotalPaise, 0);

    const small = calculateBill(5000);
    assert.equal(small.smallCartFeePaise, 2000);
    assert.equal(small.deliveryFeePaise, 2500);
    assert.equal(small.handlingFeePaise, 600);
    assert.equal(small.grandTotalPaise, 10100);

    const mid = calculateBill(15000);
    assert.equal(mid.smallCartFeePaise, 0);
    assert.equal(mid.deliveryFeePaise, 2500);
    assert.equal(mid.grandTotalPaise, 18100);

    const free = calculateBill(20000);
    assert.equal(free.deliveryFeePaise, 0);
    assert.equal(free.grandTotalPaise, 20600);

    const passBill = calculateBill(20000, null, 0, true);
    assert.equal(passBill.deliveryFeePaise, 0);
    assert.equal(passBill.handlingFeePaise, 0);
    assert.equal(passBill.cashbackPaise, 1000);
    assert.equal(passBill.grandTotalPaise, 20000);
  });

  it("does not advance or deliver orders merely because time has elapsed", () => {
    const now = new Date();
    assert.equal(statusFromAge(now, now), "placed");
    assert.equal(statusFromAge(new Date(now.getTime() - 25_000), now), "placed");
    assert.equal(statusFromAge(new Date(now.getTime() - 55_000), now), "placed");
    assert.equal(statusFromAge(new Date(now.getTime() - 95_000), now), "placed");
  });

  it("uses explicit operational status updates and cancellation", () => {
    const createdAt = new Date(Date.now() - 10 * 60_000);
    assert.equal(statusFromAge(createdAt, new Date(), null, "packing"), "packing");
    assert.equal(
      statusFromAge(createdAt, new Date(), null, "out_for_delivery"),
      "out_for_delivery",
    );
    assert.equal(statusFromAge(createdAt, new Date(), null, "delivered"), "delivered");
    assert.equal(statusFromAge(createdAt, new Date(), new Date(), "packing"), "cancelled");
  });
});

describe("OMINO API endpoints", () => {
  it("serves health, serviceability, and home catalog", async () => {
    const healthRes = await app.request("/health");
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { ok: true });

    const okSvc = await (
      await app.request("/serviceability?pincode=533001")
    ).json();
    assert.equal(okSvc.serviceable, true);

    const badSvc = await (
      await app.request("/serviceability?pincode=110001")
    ).json();
    assert.equal(badSvc.serviceable, false);

    const home = await (await app.request("/home?pincode=533001")).json();
    assert.ok(home.categories.length >= 8);
    assert.ok(Array.isArray(home.shelves));
    assert.ok(Array.isArray(home.combos));
    const breakfastCrate = home.combos.find((crate: { id: string }) => crate.id === "breakfast-crate");
    if (breakfastCrate) {
      const itemSellingTotal = breakfastCrate.items.reduce(
        (sum: number, item: { pricePaise: number }) => sum + item.pricePaise,
        0,
      );
      assert.ok(breakfastCrate.mrpPaise > itemSellingTotal);
      assert.ok(breakfastCrate.bundlePricePaise < breakfastCrate.mrpPaise);
    }
    assert.ok(home.storeName);

    const firstProd = home.shelves[0]?.products?.[0];
    if (firstProd) {
      const artRes = await app.request(firstProd.imageUrl);
      assert.equal(artRes.status, 200);
    }
  });

  it("supports email auth, profile update, address CRUD, and order lifecycle", async () => {
    const registerRes = await app.request("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "customer@example.com", password: "StrongPass123!", name: "Customer" }),
    });
    assert.equal(registerRes.status, 201);
    const { devOtp } = (await registerRes.json()) as { devOtp: string };
    assert.match(devOtp, /^\d{6}$/);

    const verifyRes = await app.request("/auth/email/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "customer@example.com", code: devOtp }),
    });
    assert.equal(verifyRes.status, 200);
    const session = (await verifyRes.json()) as {
      token: string;
      cart: { id: string };
    };

    const loginRes = await app.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "customer@example.com", password: "StrongPass123!" }),
    });
    assert.equal(loginRes.status, 200);
    const loginSession = await loginRes.json() as { token: string; user: { email: string } };
    assert.equal(loginSession.user.email, "customer@example.com");

    const wrongPasswordRes = await app.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "customer@example.com", password: "WrongPassword123!" }),
    });
    assert.equal(wrongPasswordRes.status, 401);

    const legacyOtpRequest = await app.request("/auth/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876509876" }),
    });
    assert.equal(legacyOtpRequest.status, 200);
    const legacyOtp = (await legacyOtpRequest.json()) as { devOtp: string };
    const legacyLogin = await app.request("/auth/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876509876", code: legacyOtp.devOtp }),
    });
    assert.equal(legacyLogin.status, 200);
    const legacySession = (await legacyLogin.json()) as { token: string; user: { id: string; phone: string } };
    const migrationRequest = await app.request("/auth/migrate/email/request", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${legacySession.token}` },
      body: JSON.stringify({ email: "legacy-customer@example.com" }),
    });
    assert.equal(migrationRequest.status, 200);
    const migrationOtp = (await migrationRequest.json()) as { devOtp: string };
    const migrationVerify = await app.request("/auth/migrate/email/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${legacySession.token}` },
      body: JSON.stringify({ email: "legacy-customer@example.com", code: migrationOtp.devOtp, password: "LegacyPass123!" }),
    });
    assert.equal(migrationVerify.status, 200);
    const migrated = (await migrationVerify.json()) as { user: { id: string; phone: string; email: string } };
    assert.equal(migrated.user.id, legacySession.user.id);
    assert.equal(migrated.user.phone, "9876509876");
    assert.equal(migrated.user.email, "legacy-customer@example.com");
    const migratedLogin = await app.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "legacy-customer@example.com", password: "LegacyPass123!" }),
    });
    assert.equal(migratedLogin.status, 200);

    const replayedOtp = await app.request("/auth/email/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "customer@example.com", code: devOtp }),
    });
    assert.equal(replayedOtp.status, 401);

    const paymentConfig = await (await app.request("/payments/config")).json() as {
      availableMethods: string[];
      onlinePaymentsEnabled: boolean;
    };
    assert.deepEqual(paymentConfig.availableMethods, ["cod"]);
    assert.equal(paymentConfig.onlinePaymentsEnabled, false);

    const disabledGatewayOrder = await app.request("/payments/create-order", {
      method: "POST",
      headers: { Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ amountPaise: 5000 }),
    });
    assert.equal(disabledGatewayOrder.status, 410);

    const disabledGatewayVerify = await app.request("/payments/verify", {
      method: "POST",
      headers: { Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(disabledGatewayVerify.status, 410);

    const queryTokenRes = await app.request(`/me?token=${encodeURIComponent(session.token)}`);
    assert.equal(queryTokenRes.status, 401);



    const mePatch = await app.request("/me", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ name: "Aarav" }),
    });
    assert.equal(mePatch.status, 200);
    const meData = (await mePatch.json()) as { user: { name: string } };
    assert.equal(meData.user.name, "Aarav");

    const addrCreate = await app.request("/addresses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        label: "Home",
        line1: "123 4th Cross",
        pincode: "533001",
      }),
    });
    assert.equal(addrCreate.status, 200);
    const { address } = (await addrCreate.json()) as {
      address: { id: string };
    };

    const addrPatch = await app.request(`/addresses/${address.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        label: "Work",
        line1: "456 8th Main",
        pincode: "533001",
      }),
    });
    assert.equal(addrPatch.status, 200);
    const updatedAddr = (await addrPatch.json()) as {
      address: { label: string; pincode: string };
    };
    assert.equal(updatedAddr.address.label, "Work");
    assert.equal(updatedAddr.address.pincode, "533001");

    const unusedAddrRes = await app.request("/addresses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        label: "Temp",
        line1: "99 1st Cross",
        pincode: "533001",
      }),
    });
    assert.equal(unusedAddrRes.status, 200);
    const { address: tempAddr } = (await unusedAddrRes.json()) as {
      address: { id: string };
    };
    const delAddrRes = await app.request(`/addresses/${tempAddr.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(delAddrRes.status, 200);

    const home = await (await app.request("/home")).json();
    let product = home.shelves[0]?.products?.[0];
    if (!product) {
      const catId = home.categories[0]?.children?.[0]?.id ?? home.categories[0]?.id;
      const createProdRes = await app.request("/admin/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": "omino-admin-2026",
        },
        body: JSON.stringify({
          name: "Bulk Test Apple",
          brand: "OMINO",
          unit: "500 g",
          emoji: "A",
          tint: "#ECFDF3",
          pricePaise: 9900,
          mrpPaise: 12000,
          stock: 20,
          categoryId: catId,
        }),
      });
      assert.equal(createProdRes.status, 200);
      product = ((await createProdRes.json()) as { product: { id: string } }).product;
    }
    // Give the race test a small, deterministic stock level.
    const raceStockSetup = await app.request(`/admin/products/${product.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({ stock: 4 }),
    });
    assert.equal(raceStockSetup.status, 200);

    const initialProductRes = await app.request(`/products/${product.id}`);
    assert.equal(initialProductRes.status, 200);
    const initialProductData = (await initialProductRes.json()) as { product: { stock: number } };
    const initialProductStock = initialProductData.product.stock;

    const cartRes = await app.request("/cart", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
        "X-Cart-Id": session.cart.id,
      },
      body: JSON.stringify({ productId: product.id, quantity: 2 }),
    });
    assert.equal(cartRes.status, 200);

    const topupRes = await app.request("/wallet/topup", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
      body: JSON.stringify({ amountPaise: 25000 }),
    });
    assert.equal(topupRes.status, 410);

    const checkoutHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.token}`,
      "X-Cart-Id": session.cart.id,
    };
    // Two simultaneous checkout submissions for the same full-stock cart
    // must never create two orders or drive inventory below zero.
    const checkoutResponses = await Promise.all([
      app.request("/orders", {
        method: "POST",
        headers: checkoutHeaders,
        body: JSON.stringify({ addressId: address.id, paymentMethod: "cod" }),
      }),
      app.request("/orders", {
        method: "POST",
        headers: checkoutHeaders,
        body: JSON.stringify({ addressId: address.id, paymentMethod: "cod" }),
      }),
    ]);
    const successfulCheckouts = checkoutResponses.filter((response) => response.status === 200);
    assert.equal(successfulCheckouts.length, 1);
    assert.ok(checkoutResponses.every((response) => [200, 400, 409].includes(response.status)));
    const { order } = (await successfulCheckouts[0]!.json()) as {
      order: {
        id: string;
        paymentStatus: string;
        tracking?: {
          progressPercent: number;
          rider: { name: string };
          riderCoords: { lat: number; lng: number };
        };
      };
    };
    const soldOutProduct = await app.request(`/products/${product.id}`);
    assert.equal(soldOutProduct.status, 200);
    const soldOutData = await soldOutProduct.json() as { product: { stock: number } };
    assert.equal(soldOutData.product.stock, 2);
    assert.ok(order.id);
    assert.equal(order.paymentStatus, "pending");
    assert.ok(order.tracking);
    assert.ok(order.tracking.progressPercent >= 14);
    assert.ok(order.tracking.rider.name.length > 0);
    assert.ok(typeof order.tracking.riderCoords.lat === "number");

    const gpsRes = await app.request(`/rider/orders/${order.id}/location`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Rider-Key": "legacy-shared-key" },
      body: JSON.stringify({ lat: 12.9501, lng: 77.6402 }),
    });
    assert.equal(gpsRes.status, 401);

    // Concurrent cancellation attempts must restore inventory exactly once.
    const cancelResponses = await Promise.all([
      app.request(`/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.token}` },
      }),
      app.request(`/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.token}` },
      }),
    ]);
    assert.equal(cancelResponses.filter((response) => response.status === 200).length, 1);
    assert.equal(cancelResponses.filter((response) => response.status === 409).length, 1);
    const cancelRes = cancelResponses.find((response) => response.status === 200)!;
    const cancelled = (await cancelRes.json()) as {
      order: { status: string; paymentStatus: string };
    };
    assert.equal(cancelled.order.status, "cancelled");
    assert.equal(cancelled.order.paymentStatus, "pending");

    const restoredProduct = await app.request(`/products/${product.id}`);
    assert.equal(restoredProduct.status, 200);
    const restoredProductData = (await restoredProduct.json()) as {
      product: { stock: number };
    };
    assert.equal(restoredProductData.product.stock, initialProductStock);

    const cancellationMovementResponse = await app.request("/admin/overview", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(cancellationMovementResponse.status, 200);
    const cancellationMovementPayload = await cancellationMovementResponse.json() as {
      inventoryMovements: {
        productId: string;
        movementType: string;
        quantityDelta: number;
        reason: string;
      }[];
    };
    assert.ok(cancellationMovementPayload.inventoryMovements.some((movement) =>
      movement.productId === product.id &&
      movement.movementType === "return" &&
      movement.quantityDelta === 2 &&
      movement.reason.includes(order.id)
    ));

    const adminUnauth = await app.request("/admin/overview");
    assert.equal(adminUnauth.status, 401);

    const adminOk = await app.request("/admin/overview", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(adminOk.status, 200);
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const sharedKeyDenied = await app.request("/admin/overview", {
        headers: { "X-Admin-Key": "omino-admin-2026" },
      });
      assert.equal(sharedKeyDenied.status, 401);
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
    const overview = (await adminOk.json()) as {
      stats: { totalProducts: number; totalOrders: number };
    };
    assert.ok(overview.stats.totalProducts >= 1);

    const firstOrderPage = await app.request("/admin/orders?limit=1&offset=0", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(firstOrderPage.status, 200);
    const firstPagePayload = await firstOrderPage.json() as {
      orders: { id: string }[];
      total: number;
      limit: number;
      offset: number;
    };
    assert.equal(firstPagePayload.limit, 1);
    assert.equal(firstPagePayload.offset, 0);
    assert.equal(firstPagePayload.total, overview.stats.totalOrders);
    assert.ok(firstPagePayload.orders.length <= 1);

    const secondOrderPage = await app.request("/admin/orders?limit=1&offset=1", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(secondOrderPage.status, 200);
    const secondPagePayload = await secondOrderPage.json() as {
      orders: { id: string }[];
      total: number;
      limit: number;
      offset: number;
    };
    assert.equal(secondPagePayload.offset, 1);
    assert.equal(secondPagePayload.total, firstPagePayload.total);
    if (firstPagePayload.total > 1) {
      assert.equal(secondPagePayload.orders.length, 1);
      assert.notEqual(secondPagePayload.orders[0]?.id, firstPagePayload.orders[0]?.id);
    }

    const cappedOrderPage = await app.request("/admin/orders?limit=500&offset=-5", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(cappedOrderPage.status, 200);
    const cappedPagePayload = await cappedOrderPage.json() as { limit: number; offset: number };
    assert.equal(cappedPagePayload.limit, 100);
    assert.equal(cappedPagePayload.offset, 0);

    const targetStock = initialProductStock + 5;
    const stockPatch = await app.request(`/admin/products/${product.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({ stock: targetStock }),
    });
    assert.equal(stockPatch.status, 200);
    const patchedProd = (await stockPatch.json()) as {
      product: { stock: number };
    };
    assert.equal(patchedProd.product.stock, targetStock);

    const movementOverview = await app.request("/admin/overview", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(movementOverview.status, 200);
    const movementPayload = await movementOverview.json() as {
      inventoryMovements: {
        productId: string;
        movementType: string;
        quantityDelta: number;
        quantityBefore: number;
        quantityAfter: number;
      }[];
    };
    assert.ok(movementPayload.inventoryMovements.some((movement) =>
      movement.productId === product.id &&
      movement.movementType === "restock" &&
      movement.quantityDelta === targetStock - initialProductStock &&
      movement.quantityBefore === initialProductStock &&
      movement.quantityAfter === targetStock
    ));

    const historyResponse = await app.request("/admin/inventory/movements?limit=1&offset=0", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(historyResponse.status, 200);
    const historyPayload = await historyResponse.json() as {
      movements: { id: string }[];
      total: number;
      limit: number;
      offset: number;
    };
    assert.equal(historyPayload.movements.length, 1);
    assert.ok(historyPayload.total >= 2);
    assert.equal(historyPayload.limit, 1);
    assert.equal(historyPayload.offset, 0);

    const analyticsResponse = await app.request("/admin/inventory/analytics", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(analyticsResponse.status, 200);
    const analyticsPayload = await analyticsResponse.json() as {
      movementCount: number;
      sold: number;
      restocked: number;
      returned: number;
      adjustmentCount: number;
      topSelling: { name: string; quantity: number }[];
    };
    assert.ok(analyticsPayload.movementCount >= 3);
    assert.ok(analyticsPayload.sold >= 1);
    assert.ok(analyticsPayload.restocked >= targetStock - initialProductStock);
    assert.ok(analyticsPayload.returned >= 1);
    assert.ok(analyticsPayload.topSelling.some((item) => item.name === product.name));

    const invalidAnalyticsRange = await app.request("/admin/inventory/analytics?from=not-a-date", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(invalidAnalyticsRange.status, 400);
    const forecastResponse = await app.request("/admin/inventory/forecast", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(forecastResponse.status, 200);
    const forecastPayload = await forecastResponse.json() as {
      lookbackDays: number;
      targetCoverDays: number;
      products: {
        productId: string;
        name: string;
        stock: number;
        soldLast30Days: number;
        averageDailySales: number;
        recommendedReorder: number;
      }[];
      summary: { recommendedUnits: number };
    };
    assert.equal(forecastPayload.lookbackDays, 30);
    assert.equal(forecastPayload.targetCoverDays, 14);
    const forecastProduct = forecastPayload.products.find((item) => item.productId === product.id);
    assert.ok(forecastProduct);
    assert.equal(forecastProduct.stock, targetStock);
    assert.ok(forecastProduct.soldLast30Days >= 1);
    assert.ok(forecastProduct.averageDailySales > 0);
    assert.ok(forecastProduct.recommendedReorder >= 0);
    assert.ok(forecastPayload.summary.recommendedUnits >= forecastProduct.recommendedReorder);
    const supplierResponse = await app.request("/admin/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
      body: JSON.stringify({ name: "Integration Test Supplier", phone: "9876501234" }),
    });
    assert.equal(supplierResponse.status, 201);
    const supplierPayload = await supplierResponse.json() as { supplier: { id: string; name: string } };
    assert.equal(supplierPayload.supplier.name, "Integration Test Supplier");

    const purchaseOrderResponse = await app.request("/admin/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
      body: JSON.stringify({
        supplierId: supplierPayload.supplier.id,
        reference: "PO-TEST-001",
        items: [{ productId: product.id, quantity: 8, unitCostPaise: 2500 }],
      }),
    });
    assert.equal(purchaseOrderResponse.status, 201);
    const purchaseOrderPayload = await purchaseOrderResponse.json() as {
      purchaseOrder: { id: string; status: string };
      items: { id: string; quantityOrdered: number; quantityReceived: number }[];
    };
    assert.equal(purchaseOrderPayload.purchaseOrder.status, "ordered");
    assert.equal(purchaseOrderPayload.items[0]?.quantityReceived, 0);

    const stockBeforeReceiving = (await db.select({ quantity: inventory.quantity })
      .from(inventory).where(eq(inventory.productId, product.id)).limit(1))[0]!.quantity;
    const partialReceive = await app.request(
      `/admin/purchase-orders/${purchaseOrderPayload.purchaseOrder.id}/receive`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
        body: JSON.stringify({ items: [{ itemId: purchaseOrderPayload.items[0]!.id, quantity: 3 }] }),
      },
    );
    assert.equal(partialReceive.status, 200);
    const partialPayload = await partialReceive.json() as { purchaseOrder: { status: string } };
    assert.equal(partialPayload.purchaseOrder.status, "partially_received");
    const stockAfterPartial = (await db.select({ quantity: inventory.quantity })
      .from(inventory).where(eq(inventory.productId, product.id)).limit(1))[0]!.quantity;
    assert.equal(stockAfterPartial, stockBeforeReceiving + 3);

    const overReceive = await app.request(
      `/admin/purchase-orders/${purchaseOrderPayload.purchaseOrder.id}/receive`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
        body: JSON.stringify({ items: [{ itemId: purchaseOrderPayload.items[0]!.id, quantity: 6 }] }),
      },
    );
    assert.equal(overReceive.status, 400);

    const finalReceive = await app.request(
      `/admin/purchase-orders/${purchaseOrderPayload.purchaseOrder.id}/receive`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
        body: JSON.stringify({ items: [{ itemId: purchaseOrderPayload.items[0]!.id, quantity: 5 }] }),
      },
    );
    assert.equal(finalReceive.status, 200);
    const finalPayload = await finalReceive.json() as { purchaseOrder: { status: string } };
    assert.equal(finalPayload.purchaseOrder.status, "received");
    const stockAfterFinal = (await db.select({ quantity: inventory.quantity })
      .from(inventory).where(eq(inventory.productId, product.id)).limit(1))[0]!.quantity;
    assert.equal(stockAfterFinal, stockBeforeReceiving + 8);

    const cancellableOrderResponse = await app.request("/admin/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
      body: JSON.stringify({
        supplierId: supplierPayload.supplier.id,
        reference: "CANCEL-TEST",
        items: [{ productId: product.id, quantity: 10, unitCostPaise: 2500 }],
      }),
    });
    assert.equal(cancellableOrderResponse.status, 201);
    const cancellableOrder = await cancellableOrderResponse.json() as {
      purchaseOrder: { id: string };
      items: { id: string }[];
    };
    const stockBeforeCancelledReceipt = (await db.select({ quantity: inventory.quantity })
      .from(inventory).where(eq(inventory.productId, product.id)).limit(1))[0]!.quantity;
    const partialCancellableReceive = await app.request(
      `/admin/purchase-orders/${cancellableOrder.purchaseOrder.id}/receive`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
        body: JSON.stringify({ items: [{ itemId: cancellableOrder.items[0]!.id, quantity: 2 }] }),
      },
    );
    assert.equal(partialCancellableReceive.status, 200);
    const cancelResponse = await app.request(
      `/admin/purchase-orders/${cancellableOrder.purchaseOrder.id}/cancel`,
      { method: "POST", headers: { "X-Admin-Key": "omino-admin-2026" } },
    );
    assert.equal(cancelResponse.status, 200);
    const cancelPayload = await cancelResponse.json() as {
      purchaseOrder: { status: string };
      outstandingUnits: number;
      receivedUnits: number;
    };
    assert.equal(cancelPayload.purchaseOrder.status, "cancelled");
    assert.equal(cancelPayload.outstandingUnits, 8);
    assert.equal(cancelPayload.receivedUnits, 2);
    const stockAfterCancel = (await db.select({ quantity: inventory.quantity })
      .from(inventory).where(eq(inventory.productId, product.id)).limit(1))[0]!.quantity;
    assert.equal(stockAfterCancel, stockBeforeCancelledReceipt + 2);
    const receiveAfterCancel = await app.request(
      `/admin/purchase-orders/${cancellableOrder.purchaseOrder.id}/receive`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
        body: JSON.stringify({ items: [{ itemId: cancellableOrder.items[0]!.id, quantity: 1 }] }),
      },
    );
    assert.equal(receiveAfterCancel.status, 409);

    const procurementResponse = await app.request("/admin/procurement", {
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(procurementResponse.status, 200);
    const procurementPayload = await procurementResponse.json() as {
      suppliers: { id: string }[];
      purchaseOrders: { id: string; status: string; items: { quantityReceived: number }[] }[];
    };
    assert.ok(procurementPayload.suppliers.some((item) => item.id === supplierPayload.supplier.id));
    const listedOrder = procurementPayload.purchaseOrders.find((item) => item.id === purchaseOrderPayload.purchaseOrder.id);
    assert.equal(listedOrder?.status, "received");
    assert.equal(listedOrder?.items[0]?.quantityReceived, 8);

    const supplierUpdateResponse = await app.request(`/admin/suppliers/${supplierPayload.supplier.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
      body: JSON.stringify({ name: "Updated Integration Supplier", contactName: "Warehouse Desk" }),
    });
    assert.equal(supplierUpdateResponse.status, 200);
    const supplierUpdatePayload = await supplierUpdateResponse.json() as {
      supplier: { name: string; contactName: string; isActive: boolean };
    };
    assert.equal(supplierUpdatePayload.supplier.name, "Updated Integration Supplier");
    assert.equal(supplierUpdatePayload.supplier.contactName, "Warehouse Desk");
    assert.equal(supplierUpdatePayload.supplier.isActive, true);

    const supplierDeactivateResponse = await app.request(`/admin/suppliers/${supplierPayload.supplier.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Admin-Key": "omino-admin-2026" },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(supplierDeactivateResponse.status, 200);
    const supplierDeactivatePayload = await supplierDeactivateResponse.json() as {
      supplier: { isActive: boolean };
    };
    assert.equal(supplierDeactivatePayload.supplier.isActive, false);



    await assert.rejects(
      db.update(inventory)
        .set({ quantity: -1 })
        .where(eq(inventory.productId, product.id)),
      (error: unknown) => {
        const containsConstraintViolation = (value: unknown): boolean => {
          if (value === null || typeof value !== "object") return false;
          const details = value as {
            message?: unknown;
            code?: unknown;
            constraint?: unknown;
            cause?: unknown;
          };
          return (
            details.code === "23514" ||
            details.constraint === "inventory_quantity_nonnegative" ||
            (typeof details.message === "string" &&
              /inventory_quantity_nonnegative|check constraint/i.test(details.message)) ||
            containsConstraintViolation(details.cause)
          );
        };
        return containsConstraintViolation(error);
      },
    );

    const riderUnauth = await app.request("/rider/orders");
    assert.equal(riderUnauth.status, 401);

    const legacyRiderKey = await app.request("/rider/orders", {
      headers: { "X-Rider-Key": "omino-rider-2026" },
    });
    assert.equal(legacyRiderKey.status, 401);

    const broadcastRes = await app.request("/admin/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({
        title: "Test Broadcast",
        body: "Save ₹50 today",
      }),
    });
    assert.equal(broadcastRes.status, 200);

    const notifRes = await app.request("/notifications", {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(notifRes.status, 200);
    const notifs = (await notifRes.json()) as {
      notifications: { id: string; title: string; isRead: boolean }[];
      unreadCount: number;
    };
    assert.ok(notifs.notifications.length >= 1);
    const broadcastNotification = notifs.notifications.find((item) => item.title === "Test Broadcast");
    assert.ok(broadcastNotification);
    assert.equal(broadcastNotification.isRead, false);
    const unauthenticatedRead = await app.request(`/notifications/${broadcastNotification.id}/read`, { method: "POST" });
    assert.equal(unauthenticatedRead.status, 401);
    const markBroadcastRead = await app.request(`/notifications/${broadcastNotification.id}/read`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(markBroadcastRead.status, 200);
    const refreshedNotifications = await app.request("/notifications", {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    const refreshedPayload = await refreshedNotifications.json() as {
      notifications: { id: string; isRead: boolean }[];
    };
    assert.equal(refreshedPayload.notifications.find((item) => item.id === broadcastNotification.id)?.isRead, true);

    const dynCode = `TEST${Date.now().toString().slice(-5)}`;
    const createCouponRes = await app.request("/admin/coupons", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({
        code: dynCode,
        label: "Test ₹30 OFF",
        description: "Test dynamic coupon",
        discountType: "flat",
        discountValue: 3000,
        maxDiscountPaise: 3000,
        minOrderPaise: 0,
      }),
    });
    assert.equal(createCouponRes.status, 200);
    const createdCoupon = (await createCouponRes.json()) as {
      coupon: { id: string; code: string };
    };
    assert.equal(createdCoupon.coupon.code, dynCode);

    const publicCouponsRes = await app.request("/coupons");
    assert.equal(publicCouponsRes.status, 200);
    const publicCoupons = (await publicCouponsRes.json()) as {
      coupons: { code: string }[];
    };
    assert.ok(publicCoupons.coupons.some((c) => c.code === dynCode));

    const delCouponRes = await app.request(
      `/admin/coupons/${createdCoupon.coupon.id}`,
      {
        method: "DELETE",
        headers: { "X-Admin-Key": "omino-admin-2026" },
      },
    );
    assert.equal(delCouponRes.status, 200);

    const claimRes = await app.request(`/orders/${order.id}/claim`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ reason: "Missing item", amountPaise: 1000 }),
    });
    assert.equal(claimRes.status, 200);
    const { claim } = (await claimRes.json()) as {
      claim: { id: string; status: string };
    };
    assert.equal(claim.status, "open");

    const resolveClaimRes = await app.request(
      `/admin/claims/${claim.id}/resolve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": "omino-admin-2026",
        },
        body: JSON.stringify({ status: "approved" }),
      },
    );
    assert.equal(resolveClaimRes.status, 200);
    const resolvedClaim = (await resolveClaimRes.json()) as {
      claim: { status: string };
    };
    assert.equal(resolvedClaim.claim.status, "approved");

    const postReviewRes = await app.request(`/products/${product.id}/reviews`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ rating: 5, comment: "Super fresh!" }),
    });
    assert.equal(postReviewRes.status, 200);

    const getReviewsRes = await app.request(`/products/${product.id}/reviews`);
    assert.equal(getReviewsRes.status, 200);
    const reviewsBody = (await getReviewsRes.json()) as {
      reviews: { comment: string; rating: number }[];
      averageRating: number;
    };
    assert.ok(reviewsBody.reviews.length >= 1);
    assert.ok(reviewsBody.averageRating >= 1);
    assert.ok(
      reviewsBody.reviews.some(
        (r) => r.rating === 5 && r.comment === "Super fresh!",
      ),
    );

    const customReqRes = await app.request("/requests", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        description: "Need Dolo 650 and 1L milk from nearby shop",
        imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
        pincode: "533001",
        addressLine: "12th Main Indiranagar",
        contactPhone: "+91 98765 43210",
      }),
    });
    assert.equal(customReqRes.status, 200);
    const customReqBody = (await customReqRes.json()) as {
      request: { id: string; status: string; nearbyRidersCount: number };
      nearbyRiders: { name: string; distanceKm: number }[];
    };
    assert.equal(customReqBody.request.status, "dispatched");
    assert.ok(customReqBody.nearbyRiders.length >= 3);

    const anonymousCustomRequests = await app.request("/requests");
    assert.equal(anonymousCustomRequests.status, 200);
    assert.deepEqual(
      (await anonymousCustomRequests.json() as { requests: unknown[] }).requests,
      [],
    );

    const ownCustomRequests = await app.request("/requests", {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(ownCustomRequests.status, 200);
    const ownCustomRequestRows = (await ownCustomRequests.json() as {
      requests: { id: string; customerPhone: string | null; addressLine: string | null }[];
    }).requests;
    assert.ok(ownCustomRequestRows.some((row) => row.id === customReqBody.request.id));

    const legacyRequestAccess = await app.request("/rider/requests", {
      headers: { "X-Rider-Key": "omino-rider-2026" },
    });
    assert.equal(legacyRequestAccess.status, 401);

    const addRiderRes = await app.request("/admin/riders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({
        name: "Suresh P.",
        phone: "+91 98111 22334",
        vehicle: "EV Scooter · KA-02-EV-5555",
        pincode: "533001",
      }),
    });
    assert.equal(addRiderRes.status, 200);
    const { rider: createdRider } = (await addRiderRes.json()) as {
      rider: { id: string; name: string; isActive: boolean };
    };
    assert.equal(createdRider.name, "Suresh P.");
    assert.equal(createdRider.isActive, true);

    const riderOtpReq = await app.request("/rider/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9811122334" }),
    });
    assert.equal(riderOtpReq.status, 200);
    const riderOtpBody = (await riderOtpReq.json()) as { devOtp: string };
    assert.equal(/^\d{6}$/.test(riderOtpBody.devOtp), true);

    const riderOtpVerify = await app.request("/rider/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "+91 98111 22334", code: riderOtpBody.devOtp }),
    });
    assert.equal(riderOtpVerify.status, 200);
    const riderSession = (await riderOtpVerify.json()) as { token: string; rider: { id: string } };
    assert.equal(riderSession.rider.id, createdRider.id);

    const dispatchedRequests = await app.request("/rider/requests", {
      headers: { Authorization: `Bearer ${riderSession.token}` },
    });
    assert.equal(dispatchedRequests.status, 200);
    const dispatchedRequestRows = (await dispatchedRequests.json() as {
      requests: { id: string; addressLine: string | null; customerPhone: string | null; imageDataUrl: string | null }[];
    }).requests;
    const dispatchedRequest = dispatchedRequestRows.find(
      (row) => row.id === customReqBody.request.id,
    );
    assert.ok(dispatchedRequest);
    assert.equal(dispatchedRequest.addressLine, null);
    assert.equal(dispatchedRequest.customerPhone, null);
    assert.equal(dispatchedRequest.imageDataUrl, null);

    const prematureCompletion = await app.request(
      `/rider/requests/${customReqBody.request.id}/complete`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${riderSession.token}` },
      },
    );
    assert.equal(prematureCompletion.status, 404);

    const acceptCustomRequest = await app.request(
      `/rider/requests/${customReqBody.request.id}/accept`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${riderSession.token}` },
      },
    );
    assert.equal(acceptCustomRequest.status, 200);
    const duplicateAccept = await app.request(
      `/rider/requests/${customReqBody.request.id}/accept`,
      { method: "PATCH", headers: { Authorization: `Bearer ${riderSession.token}` } },
    );
    assert.equal(duplicateAccept.status, 409);

    const acceptedRequests = await app.request("/rider/requests", {
      headers: { Authorization: `Bearer ${riderSession.token}` },
    });
    const acceptedRequestRows = (await acceptedRequests.json() as {
      requests: { id: string; addressLine: string | null; customerPhone: string | null; imageDataUrl: string | null }[];
    }).requests;
    const acceptedRequest = acceptedRequestRows.find(
      (row) => row.id === customReqBody.request.id,
    );
    assert.ok(acceptedRequest);
    assert.equal(acceptedRequest.addressLine, "12th Main Indiranagar");
    assert.ok(acceptedRequest.customerPhone);
    assert.ok(acceptedRequest.imageDataUrl);

    const customerChatSend = await app.request(
      `/requests/${customReqBody.request.id}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ message: "Please call me when you arrive." }),
      },
    );
    assert.equal(customerChatSend.status, 201);

    const riderChatRead = await app.request(
      `/rider/requests/${customReqBody.request.id}/messages`,
      { headers: { Authorization: `Bearer ${riderSession.token}` } },
    );
    assert.equal(riderChatRead.status, 200);
    const riderChatBody = await riderChatRead.json() as {
      messages: { message: string; senderRole: string }[];
    };
    assert.ok(riderChatBody.messages.some(
      (message) => message.message === "Please call me when you arrive." &&
        message.senderRole === "customer",
    ));

    const riderMarkRead = await app.request(
      `/rider/requests/${customReqBody.request.id}/messages/read`,
      { method: "POST", headers: { Authorization: `Bearer ${riderSession.token}` } },
    );
    assert.equal(riderMarkRead.status, 200);

    const customerReadReceipt = await app.request(
      `/requests/${customReqBody.request.id}/messages`,
      { headers: { Authorization: `Bearer ${session.token}` } },
    );
    const customerReadReceiptBody = await customerReadReceipt.json() as {
      messages: { message: string; readAt: string | null }[];
    };
    assert.ok(customerReadReceiptBody.messages.some(
      (message) => message.message === "Please call me when you arrive." && message.readAt,
    ));

    const riderChatSend = await app.request(
      `/rider/requests/${customReqBody.request.id}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${riderSession.token}`,
        },
        body: JSON.stringify({ message: "I am at the pickup point." }),
      },
    );
    assert.equal(riderChatSend.status, 201);

    const customerChatRead = await app.request(
      `/requests/${customReqBody.request.id}/messages`,
      { headers: { Authorization: `Bearer ${session.token}` } },
    );
    assert.equal(customerChatRead.status, 200);
    const customerChatBody = await customerChatRead.json() as {
      messages: { message: string; senderRole: string }[];
    };
    assert.ok(customerChatBody.messages.some(
      (message) => message.message === "I am at the pickup point." &&
        message.senderRole === "rider",
    ));

    const customerMarkRead = await app.request(
      `/requests/${customReqBody.request.id}/messages/read`,
      { method: "POST", headers: { Authorization: `Bearer ${session.token}` } },
    );
    assert.equal(customerMarkRead.status, 200);

    const riderReadReceipt = await app.request(
      `/rider/requests/${customReqBody.request.id}/messages`,
      { headers: { Authorization: `Bearer ${riderSession.token}` } },
    );
    const riderReadReceiptBody = await riderReadReceipt.json() as {
      messages: { message: string; readAt: string | null }[];
    };
    assert.ok(riderReadReceiptBody.messages.some(
      (message) => message.message === "I am at the pickup point." && message.readAt,
    ));

    const completeCustomRequest = await app.request(
      `/rider/requests/${customReqBody.request.id}/complete`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${riderSession.token}` },
      },
    );
    assert.equal(completeCustomRequest.status, 200);
    const duplicateComplete = await app.request(
      `/rider/requests/${customReqBody.request.id}/complete`,
      { method: "PATCH", headers: { Authorization: `Bearer ${riderSession.token}` } },
    );
    assert.equal(duplicateComplete.status, 409);

    const completedCustomerChatRead = await app.request(
      `/requests/${customReqBody.request.id}/messages`,
      { headers: { Authorization: `Bearer ${session.token}` } },
    );
    assert.equal(completedCustomerChatRead.status, 409);

    const completedRiderChatRead = await app.request(
      `/rider/requests/${customReqBody.request.id}/messages`,
      { headers: { Authorization: `Bearer ${riderSession.token}` } },
    );
    assert.equal(completedRiderChatRead.status, 409);

    const completedRiderChatSend = await app.request(
      `/rider/requests/${customReqBody.request.id}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${riderSession.token}`,
        },
        body: JSON.stringify({ message: "This should be blocked after completion." }),
      },
    );
    assert.equal(completedRiderChatSend.status, 409);

    const riderOrdersAuthed = await app.request("/rider/orders", {
      headers: { Authorization: `Bearer ${riderSession.token}` },
    });
    assert.equal(riderOrdersAuthed.status, 200);
    const riderOrdersBody = (await riderOrdersAuthed.json()) as { orders: { id: string }[] };
    assert.equal(riderOrdersBody.orders.some((entry) => entry.id === order.id), false);

    const replayOtp = await app.request("/rider/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9811122334", code: riderOtpBody.devOtp }),
    });
    assert.equal(replayOtp.status, 401);

    const riderHome = await (await app.request("/home?pincode=533001")).json() as {
      categories: { id: string; children?: { id: string }[] }[];
    };
    const riderCategoryId = riderHome.categories[0]?.children?.[0]?.id ?? riderHome.categories[0]?.id;
    assert.ok(riderCategoryId, "rider lifecycle test needs a catalog category");
    const riderProductResponse = await app.request("/admin/products", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({
        name: "Rider Lifecycle Test Product",
        brand: "OMINO",
        unit: "1 pack",
        emoji: "R",
        tint: "#ECFDF3",
        pricePaise: 9900,
        mrpPaise: 12000,
        stock: 4,
        categoryId: riderCategoryId,
      }),
    });
    assert.equal(riderProductResponse.status, 200);
    const riderProduct = (await riderProductResponse.json() as { product: { id: string } }).product;
    const riderCartItem = await app.request("/cart", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
        "X-Cart-Id": session.cart.id,
      },
      body: JSON.stringify({ productId: riderProduct.id, quantity: 2 }),
    });
    assert.equal(riderCartItem.status, 200);
    const riderCheckout = await app.request("/orders", {
      method: "POST",
      headers: checkoutHeaders,
      body: JSON.stringify({ addressId: address.id, paymentMethod: "cod" }),
    });
    assert.equal(riderCheckout.status, 200);
    const { order: riderOrder } = await riderCheckout.json() as { order: { id: string; bill: { grandTotalPaise: number } } };

    const wrongAreaRider = await app.request("/admin/riders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({
        name: "Wrong Area Rider",
        phone: "+91 98111 22335",
        vehicle: "EV Scooter",
        pincode: "533002",
      }),
    });
    assert.equal(wrongAreaRider.status, 200);
    const wrongAreaRiderBody = await wrongAreaRider.json() as { rider: { id: string } };
    const wrongAreaAssignment = await app.request(
      `/admin/orders/${riderOrder.id}/assign-rider`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": "omino-admin-2026",
        },
        body: JSON.stringify({ riderId: wrongAreaRiderBody.rider.id }),
      },
    );
    assert.equal(wrongAreaAssignment.status, 409);
    await app.request(`/admin/riders/${wrongAreaRiderBody.rider.id}`, {
      method: "DELETE",
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });

    const assignRes = await app.request(
      `/admin/orders/${riderOrder.id}/assign-rider`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": "omino-admin-2026",
        },
        body: JSON.stringify({ riderId: createdRider.id }),
      },
    );
    assert.equal(assignRes.status, 200);
    const assignedOrder = (await assignRes.json()) as {
      order: { tracking?: { rider: { name: string } } };
    };
    assert.equal(assignedOrder.order.tracking?.rider.name, "Suresh P.");

    const assignedRiderOrders = await app.request("/rider/orders", {
      headers: { Authorization: `Bearer ${riderSession.token}` },
    });
    assert.equal(assignedRiderOrders.status, 200);
    const assignedRiderOrdersBody = (await assignedRiderOrders.json()) as { orders: { id: string }[] };
    assert.ok(assignedRiderOrdersBody.orders.some((entry) => entry.id === riderOrder.id));

    const backwardsAdminStatus = await app.request(
      `/admin/orders/${riderOrder.id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": "omino-admin-2026",
        },
        body: JSON.stringify({ status: "placed" }),
      },
    );
    assert.equal(backwardsAdminStatus.status, 409);

    const riderPickup = await app.request(
      `/rider/orders/${riderOrder.id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${riderSession.token}`,
        },
        body: JSON.stringify({ status: "out_for_delivery" }),
      },
    );
    assert.equal(riderPickup.status, 200);

    const reassignDuringDelivery = await app.request(
      `/admin/orders/${riderOrder.id}/assign-rider`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": "omino-admin-2026",
        },
        body: JSON.stringify({ riderId: createdRider.id }),
      },
    );
    assert.equal(reassignDuringDelivery.status, 409);

    const riderDelivered = await app.request(
      `/rider/orders/${riderOrder.id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${riderSession.token}`,
        },
        body: JSON.stringify({ status: "delivered", cashCollected: true }),
      },
    );
    assert.equal(riderDelivered.status, 200);
    const riderDeliveredBody = (await riderDelivered.json()) as {
      order: { status: string; paymentStatus: string; codCollectedAt: string | null; codCollectedAmountPaise: number | null };
    };
    assert.equal(riderDeliveredBody.order.status, "delivered");
    assert.equal(riderDeliveredBody.order.paymentStatus, "paid");
    assert.ok(riderDeliveredBody.order.codCollectedAt);
    assert.equal(riderDeliveredBody.order.codCollectedAmountPaise, riderOrder.bill.grandTotalPaise);

    const duplicateRiderDelivery = await app.request(
      `/rider/orders/${riderOrder.id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${riderSession.token}`,
        },
        body: JSON.stringify({ status: "delivered", cashCollected: true }),
      },
    );
    assert.equal(duplicateRiderDelivery.status, 409);

    const reopenDeliveredOrder = await app.request(
      `/admin/orders/${riderOrder.id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": "omino-admin-2026",
        },
        body: JSON.stringify({ status: "packing" }),
      },
    );
    assert.equal(reopenDeliveredOrder.status, 409);

    await db.update(riderSessions)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(riderSessions.riderId, createdRider.id));

    const expiredRiderOrders = await app.request("/rider/orders", {
      headers: { Authorization: `Bearer ${riderSession.token}` },
    });
    assert.equal(expiredRiderOrders.status, 401);

    const renewedRiderOtp = await app.request("/rider/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9811122334" }),
    });
    assert.equal(renewedRiderOtp.status, 200);
    const renewedRiderOtpBody = await renewedRiderOtp.json() as { devOtp: string };
    const renewedRiderVerify = await app.request("/rider/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9811122334", code: renewedRiderOtpBody.devOtp }),
    });
    assert.equal(renewedRiderVerify.status, 200);
    const renewedRiderSession = await renewedRiderVerify.json() as { token: string };

    const riderLogout = await app.request("/rider/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${renewedRiderSession.token}` },
    });
    assert.equal(riderLogout.status, 200);

    const revokedRiderOrders = await app.request("/rider/orders", {
      headers: { Authorization: `Bearer ${renewedRiderSession.token}` },
    });
    assert.equal(revokedRiderOrders.status, 401);

    await db.delete(riderSessions).where(eq(riderSessions.riderId, createdRider.id));
    await db.delete(riderAuthChallenges).where(eq(riderAuthChallenges.riderId, createdRider.id));

    const delRiderRes = await app.request(`/admin/riders/${createdRider.id}`, {
      method: "DELETE",
      headers: { "X-Admin-Key": "omino-admin-2026" },
    });
    assert.equal(delRiderRes.status, 200);

    const bulkProdRes = await app.request("/admin/products/bulk", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({
        items: [
          {
            name: "Bulk Test Apple",
            brand: "Farmcart",
            unit: "500 g",
            emoji: "🍎",
            tint: "#ECFDF3",
            pricePaise: 9900,
            mrpPaise: 12000,
            stock: 25,
            categoryHint: "fruits",
          },
        ],
      }),
    });
    assert.equal(bulkProdRes.status, 200);
    const bulkProdBody = (await bulkProdRes.json()) as { createdCount: number };
    assert.equal(bulkProdBody.createdCount, 1);

    const bulkRiderRes = await app.request("/admin/riders/bulk", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Key": "omino-admin-2026",
      },
      body: JSON.stringify({
        riders: [
          {
            name: "Bulk Rider 1",
            phone: "+91 98000 11223",
            vehicle: "EV Bike · KA-01-EV-9999",
            pincode: "533001",
          },
        ],
      }),
    });
    assert.equal(bulkRiderRes.status, 200);
    const bulkRiderBody = (await bulkRiderRes.json()) as { createdCount: number };
    assert.equal(bulkRiderBody.createdCount, 1);

    const adminEmail = `testadmin-${Date.now()}@omino.app`;
    const [createdAdmin] = await db
      .insert(adminAccounts)
      .values({
        email: adminEmail,
        name: "Test Admin",
        passwordHash: hashPassword("Secret123!"),
        role: "superadmin",
        isActive: true,
      })
      .returning();

    const adminLoginRes = await app.request("/admin/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: "Secret123!" }),
    });
    assert.equal(adminLoginRes.status, 200);
    const loginBody = (await adminLoginRes.json()) as {
      token: string;
      admin: { email: string };
    };
    assert.equal(loginBody.admin.email, adminEmail);

    const bearerOverview = await app.request("/admin/overview", {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(bearerOverview.status, 200);

    await db.update(adminSessions)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(adminSessions.adminId, createdAdmin.id));

    const expiredAdminOverview = await app.request("/admin/overview", {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(expiredAdminOverview.status, 401);

    const renewedAdminLogin = await app.request("/admin/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: "Secret123!" }),
    });
    assert.equal(renewedAdminLogin.status, 200);
    const renewedAdminBody = await renewedAdminLogin.json() as { token: string };

    const adminLogout = await app.request("/admin/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${renewedAdminBody.token}` },
    });
    assert.equal(adminLogout.status, 200);

    const revokedAdminOverview = await app.request("/admin/overview", {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(revokedAdminOverview.status, 401);

    await db.delete(adminSessions).where(eq(adminSessions.adminId, createdAdmin.id));
    await db.delete(adminAccounts).where(eq(adminAccounts.id, createdAdmin.id));
    await db.update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(sessions.tokenHash, hashValue(session.token)));

    const expiredCustomerProfile = await app.request("/me", {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(expiredCustomerProfile.status, 401);

    const renewedCustomerOtp = await app.request("/auth/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876543211" }),
    });
    assert.equal(renewedCustomerOtp.status, 200);
    const renewedCustomerOtpBody = await renewedCustomerOtp.json() as { devOtp: string };
    const renewedCustomerVerify = await app.request("/auth/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876543211", code: renewedCustomerOtpBody.devOtp }),
    });
    assert.equal(renewedCustomerVerify.status, 200);
    const renewedCustomerSession = await renewedCustomerVerify.json() as { token: string };

    const logoutResponse = await app.request("/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${renewedCustomerSession.token}` },
    });
    assert.equal(logoutResponse.status, 200);
    const revokedResponse = await app.request("/me", {
      headers: { Authorization: `Bearer ${renewedCustomerSession.token}` },
    });
    assert.equal(revokedResponse.status, 401);

  });
});
