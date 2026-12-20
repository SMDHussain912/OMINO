import { createApiClient } from "@omino/shared";

// Android static builds call the API service directly. The API exposes routes
// at its origin (for example /health and /home), not under an additional /api prefix.
// Web builds continue using the same-origin Next.js proxy.
function normalizeAndroidApiUrl(value: string | undefined): string {
  const configured = value?.trim();
  if (!configured) return "/api";
  try {
    const url = new URL(configured);
    url.pathname = url.pathname.replace(/\\/+$/, "").replace(/\\/api$/i, "");
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\\/$/, "");
  } catch {
    return "/api";
  }
}

export const API_URL =
  process.env.NEXT_PUBLIC_ANDROID_BUILD === "true"
    ? normalizeAndroidApiUrl(process.env.NEXT_PUBLIC_API_URL)
    : "/api";

const TOKEN_KEY = "omino_token";
const CART_ID_KEY = "omino_cart_id";
const PINCODE_KEY = "omino_pincode";

function safeGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage errors
  }
}

export const storage = {
  getToken: () => safeGet(TOKEN_KEY),
  setToken: (token: string | null) => safeSet(TOKEN_KEY, token),
  getCartId: () => safeGet(CART_ID_KEY),
  setCartId: (cartId: string | null) => safeSet(CART_ID_KEY, cartId),
  getPincode: () => safeGet(PINCODE_KEY) ?? "533001",
  setPincode: (pincode: string) => safeSet(PINCODE_KEY, pincode.trim()),
};

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => storage.getToken(),
  getCartId: () => storage.getCartId(),
});
