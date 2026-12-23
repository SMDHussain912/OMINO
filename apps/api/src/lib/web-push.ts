import {
  createCipheriv,
  createECDH,
  createHmac,
  createPrivateKey,
  randomBytes,
  sign,
} from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db/client";
import { fcmDevices, pushSubscriptions } from "../db/schema";
import { sendFirebasePush } from "./firebase-messaging";

type PushActor = "rider" | "merchant";
type PushPayload = { title: string; body: string; url?: string; tag?: string };

function base64Url(value: Buffer | string): string {
  return Buffer.from(value).toString("base64url");
}

function fromBase64Url(value: string): Buffer {
  return Buffer.from(value, "base64url");
}

function hmac(key: Buffer, value: Buffer): Buffer {
  return createHmac("sha256", key).update(value).digest();
}

function hkdfExpand(prk: Buffer, info: Buffer, length: number): Buffer {
  const blocks: Buffer[] = [];
  let previous: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  for (let counter = 1; Buffer.concat(blocks).length < length; counter += 1) {
    previous = hmac(prk, Buffer.concat([previous, info, Buffer.from([counter])]));
    blocks.push(previous);
  }
  return Buffer.concat(blocks).subarray(0, length);
}

function encryptPushPayload(
  payload: PushPayload,
  userPublicKey: Buffer,
  authSecret: Buffer,
): Buffer {
  const ephemeral = createECDH("prime256v1");
  ephemeral.generateKeys();
  const serverPublicKey = ephemeral.getPublicKey(undefined, "uncompressed");
  const sharedSecret = ephemeral.computeSecret(userPublicKey);

  const authPrk = hmac(authSecret, sharedSecret);
  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    userPublicKey,
    serverPublicKey,
  ]);
  const inputKeyMaterial = hkdfExpand(authPrk, keyInfo, 32);

  const salt = randomBytes(16);
  const contentPrk = hmac(salt, inputKeyMaterial);
  const contentKey = hkdfExpand(contentPrk, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdfExpand(contentPrk, Buffer.from("Content-Encoding: nonce\0"), 12);

  const plaintext = Buffer.concat([
    Buffer.from(JSON.stringify(payload), "utf8"),
    Buffer.from([2]),
  ]);
  if (plaintext.length + 16 > 4096) {
    throw new Error("Push notification payload is too large");
  }
  const cipher = createCipheriv("aes-128-gcm", contentKey, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096);
  return Buffer.concat([
    salt,
    recordSize,
    Buffer.from([serverPublicKey.length]),
    serverPublicKey,
    encrypted,
  ]);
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
  ecdh.setPrivateKey(fromBase64Url(privateKey));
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
  payload: PushPayload = {
    title: "OMINO update",
    body: "You have a new update. Open OMINO to view it.",
  },
): Promise<void> {
  const devices = await db.select({ token: fcmDevices.token }).from(fcmDevices).where(and(
    eq(fcmDevices.actorType, actorType),
    eq(fcmDevices.actorId, actorId),
  ));
  await Promise.allSettled(devices.map(async ({ token }) => {
    try {
      const sent = await sendFirebasePush({ token, title: payload.title, body: payload.body, data: { ...(payload.url ? { url: payload.url } : {}), ...(payload.tag ? { tag: payload.tag } : {}) } });
      if (!sent) await db.delete(fcmDevices).where(eq(fcmDevices.token, token));
    } catch (error) { console.warn("[fcm] delivery failed", error); }
  }));

  const publicKey = getVapidPublicKey();
  if (!publicKey || !process.env.VAPID_PRIVATE_KEY) return;

  const subscriptions = await db.select({
    id: pushSubscriptions.id,
    endpoint: pushSubscriptions.endpoint,
    p256dh: pushSubscriptions.p256dh,
    auth: pushSubscriptions.auth,
  }).from(pushSubscriptions).where(and(
    eq(pushSubscriptions.actorType, actorType),
    eq(pushSubscriptions.actorId, actorId),
  ));

  await Promise.allSettled(subscriptions.map(async (subscription) => {
    if (!subscription.p256dh || !subscription.auth) return;
    const token = createVapidToken(subscription.endpoint);
    if (!token) return;
    try {
      const body = encryptPushPayload(
        payload,
        fromBase64Url(subscription.p256dh),
        fromBase64Url(subscription.auth),
      );
      const response = await fetch(subscription.endpoint, {
        method: "POST",
        headers: {
          Authorization: `vapid t=${token}, k=${publicKey}`,
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: "60",
          Urgency: "high",
        },
        body: new Uint8Array(body),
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
