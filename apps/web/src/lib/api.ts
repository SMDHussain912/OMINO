import { createApiClient } from "@omino/shared";

// TEMPORARY LAN BACKEND FOR ANDROID TESTING.
// Switch back to the deployed HTTPS API before publishing a public release.
export const API_URL =
  process.env.NEXT_PUBLIC_ANDROID_BUILD === "true"
    ? "http://10.119.79.91:5000"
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
