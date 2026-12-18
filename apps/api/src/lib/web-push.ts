import { createECDH, createPrivateKey, sign } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db/client";
import { pushSubscriptions } from "../db/schema";

type PushActor = "rider" | "merchant";

function base64Url(value: Buffer | string): string {
  return Buffer.from(value).toString("base64url");
}

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

function createVapidToken(endpoint: string): string | null {
  const publicKey = getVapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;

  const url = new URL(endpoint);
  const header = base64Url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = base64Url(JSON.stringify({
    aud: url.origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: process.env.VAPID_SUBJECT?.trim() || "mailto:support@omino.app",
  }));
  const unsigned = `${header}.${claims}`;

  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
  const publicPoint = ecdh.getPublicKey(undefined, "uncompressed");
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: base64Url(publicPoint.subarray(1, 33)),
    y: base64Url(publicPoint.subarray(33, 65)),
    d: privateKey,
  };
  const key = createPrivateKey({ key: jwk, format: "jwk" });
  const signature = sign("sha256", Buffer.from(unsigned), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${base64Url(signature)}`;
}

export async function sendPushToActor(
  actorType: PushActor,
  actorId: string,
): Promise<void> {
  const publicKey = getVapidPublicKey();
  if (!publicKey || !process.env.VAPID_PRIVATE_KEY) return;

  const subscriptions = await db.select({
    id: pushSubscriptions.id,
    endpoint: pushSubscriptions.endpoint,
  }).from(pushSubscriptions).where(and(
    eq(pushSubscriptions.actorType, actorType),
    eq(pushSubscriptions.actorId, actorId),
  ));

  await Promise.allSettled(subscriptions.map(async (subscription) => {
    const token = createVapidToken(subscription.endpoint);
    if (!token) return;
    try {
      const response = await fetch(subscription.endpoint, {
        method: "POST",
        headers: {
          Authorization: `vapid t=${token}, k=${publicKey}`,
          TTL: "60",
          Urgency: "high",
        },
        signal: AbortSignal.timeout(7000),
      });
      if (response.status === 404 || response.status === 410) {
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, subscription.id));
      } else if (!response.ok) {
        console.warn("[web-push] provider rejected notification", response.status);
      }
    } catch (error) {
      console.warn("[web-push] delivery failed", error);
    }
  }));
}

export async function savePushSubscription(input: {
  actorType: PushActor;
  actorId: string;
  endpoint: string;
  p256dh?: string;
  auth?: string;
}): Promise<void> {
  await db.insert(pushSubscriptions).values({
    actorType: input.actorType,
    actorId: input.actorId,
    endpoint: input.endpoint,
    p256dh: input.p256dh ?? null,
    auth: input.auth ?? null,
  }).onConflictDoUpdate({
    target: pushSubscriptions.endpoint,
    set: {
      actorType: input.actorType,
      actorId: input.actorId,
      p256dh: input.p256dh ?? null,
      auth: input.auth ?? null,
      updatedAt: new Date(),
    },
  });
}

export async function removePushSubscription(
  actorType: PushActor,
  actorId: string,
  endpoint: string,
): Promise<void> {
  await db.delete(pushSubscriptions).where(and(
    eq(pushSubscriptions.actorType, actorType),
    eq(pushSubscriptions.actorId, actorId),
    eq(pushSubscriptions.endpoint, endpoint),
  ));
}

export function isAllowedPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".push.apple.com") ||
      host.endsWith(".notify.windows.com");
  } catch {
    return false;
  }
}
