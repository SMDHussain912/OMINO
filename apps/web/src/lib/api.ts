import { createApiClient } from "@omino/shared";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4000";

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
  getPincode: () => safeGet(PINCODE_KEY) ?? "560034",
  setPincode: (pincode: string) => safeSet(PINCODE_KEY, pincode),
};

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => storage.getToken(),
  getCartId: () => storage.getCartId(),
});
