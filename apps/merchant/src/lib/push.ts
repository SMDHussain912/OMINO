import { API_URL } from "@/lib/api";

function decodeApplicationServerKey(value: string): Uint8Array {
  const padded = value.padEnd(value.length + ((4 - value.length % 4) % 4), "=");
  const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export async function enableWebPush(token: string, role: "rider" | "merchant"): Promise<void> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("This browser does not support push notifications.");
  }
  if (!window.isSecureContext) {
    throw new Error("Push notifications require HTTPS (localhost is allowed for development).");
  }
  const permission = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Allow notifications in your browser settings to continue.");
  const keyResponse = await fetch(`${API_URL}/push/vapid-public-key`, { cache: "no-store" });
  const keyData = await keyResponse.json().catch(() => ({}));
  if (!keyResponse.ok || typeof keyData.publicKey !== "string" || !keyData.publicKey) {
    throw new Error("Push notifications are not configured on the OMINO server yet.");
  }

  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeApplicationServerKey(keyData.publicKey) as BufferSource,
    });
  }
  const response = await fetch(`${API_URL}/${role}/push-subscriptions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(subscription.toJSON()),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "Could not enable push notifications.");
}

export async function disableWebPush(token: string, role: "rider" | "merchant"): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const response = await fetch(`${API_URL}/${role}/push-subscriptions`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  if (!response.ok) throw new Error("Could not disable push notifications.");
  await subscription.unsubscribe();
}
