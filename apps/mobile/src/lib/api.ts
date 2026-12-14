import { Platform } from "react-native";
import { createApiClient } from "@omino/shared";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "http://127.0.0.1:4000";

const memoryStore = new Map<string, string>();

function readValue(key: string): string | null {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memoryStore.get(key) ?? null;
    }
  }
  return memoryStore.get(key) ?? null;
}

function writeValue(key: string, value: string | null) {
  if (value === null) {
    memoryStore.delete(key);
  } else {
    memoryStore.set(key, value);
  }
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      if (value === null) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // ignore
    }
  }
}

export const mobileStorage = {
  getToken: () => readValue("omino_token"),
  setToken: (token: string | null) => writeValue("omino_token", token),
  getCartId: () => readValue("omino_cart_id"),
  setCartId: (cartId: string | null) => writeValue("omino_cart_id", cartId),
  getPincode: () => readValue("omino_pincode") ?? "560034",
  setPincode: (pincode: string) => writeValue("omino_pincode", pincode),
};

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => mobileStorage.getToken(),
  getCartId: () => mobileStorage.getCartId(),
});
