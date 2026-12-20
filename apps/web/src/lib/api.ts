import { createApiClient } from "@omino/shared";

// Android static builds call the deployed API directly. Browser builds continue
// using the same-origin Next.js proxy.
function normalizeAndroidApiUrl(value: string | undefined): string {
  const configured = value?.trim();
  if (!configured) {
    throw new Error("NEXT_PUBLIC_API_URL is required for Android OMINO builds.");
  }

  const url = new URL(configured);
  if (url.protocol !== "https:" || /^(localhost|127\.0\.0\.1)$/i.test(url.hostname)) {
    throw new Error("Android OMINO builds must use the deployed HTTPS API, never localhost.");
  }
  url.pathname = url.pathname.replace(/\/+$/, "").replace(/\/api$/i, "");
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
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
