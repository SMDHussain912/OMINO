import { createHash, createSign } from "node:crypto";

const bucket = process.env.GCS_CHAT_MEDIA_BUCKET?.trim();
const clientEmail = process.env.GCS_CLIENT_EMAIL?.trim();
const privateKey = process.env.GCS_PRIVATE_KEY?.replace(/\\n/g, "\n");

export function isChatMediaConfigured() {
  return Boolean(bucket && clientEmail && privateKey);
}

function encodeRfc3986(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function createSignedUrl(method: "PUT" | "GET", objectKey: string, contentType?: string) {
  if (!bucket || !clientEmail || !privateKey) {
    throw new Error("Google Cloud Storage chat media is not configured");
  }
  const now = new Date();
  const date = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = date.slice(0, 8);
  const scope = `${day}/auto/storage/goog4_request`;
  const credential = `${clientEmail}/${scope}`;
  const canonicalUri = `/${encodeRfc3986(bucket)}/${objectKey.split("/").map(encodeRfc3986).join("/")}`;
  const params: Record<string, string> = {
    "X-Goog-Algorithm": "GOOG4-RSA-SHA256",
    "X-Goog-Credential": credential,
    "X-Goog-Date": date,
    "X-Goog-Expires": "900",
    "X-Goog-SignedHeaders": "host",
  };
  const canonicalQuery = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeRfc3986(key)}=${encodeRfc3986(value)}`)
    .join("&");
  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    "host:storage.googleapis.com",
    "",
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const stringToSign = [
    "GOOG4-RSA-SHA256",
    date,
    scope,
    sha256(canonicalRequest),
  ].join("\n");
  const signer = createSign("RSA-SHA256");
  signer.update(stringToSign);
  signer.end();
  const signature = signer.sign(privateKey, "hex");
  return `https://storage.googleapis.com${canonicalUri}?${canonicalQuery}&X-Goog-Signature=${signature}`;
}

export async function uploadChatMedia(objectKey: string, contentType: string, bytes: Uint8Array) {
  const url = createSignedUrl("PUT", objectKey, contentType);
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: bytes,
  });
  if (!response.ok) {
    throw new Error(`Google Cloud Storage upload failed (${response.status})`);
  }
}

export function getChatMediaReadUrl(objectKey: string) {
  return createSignedUrl("GET", objectKey);
}
