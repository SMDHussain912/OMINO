import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { API_URL } from "@/lib/api";

export type PushActor = "merchant" | "rider";
const tokenKey = (actor: PushActor) => `omino_${actor}_fcm_token`;

export async function registerNativePush(actor: PushActor, authToken: string): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("omino_updates", {
        name: "Orders and delivery updates",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        sound: "default",
        enableVibrate: true,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted;
    if (!granted) granted = (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;

    const deviceToken = await Notifications.getDevicePushTokenAsync();
    if (typeof deviceToken.data !== "string" || !deviceToken.data) return;
    const response = await fetch(`${API_URL}/push/fcm/${actor}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ token: deviceToken.data, platform: Platform.OS }),
    });
    if (!response.ok) throw new Error(`Push registration failed (${response.status})`);
    await SecureStore.setItemAsync(tokenKey(actor), deviceToken.data);
  } catch (error) {
    // Push setup is best-effort: it must never block sign-in or order work.
    console.warn("[push] Native notification registration failed:", error);
  }
}

export async function unregisterNativePush(actor: PushActor, authToken: string | null): Promise<void> {
  if (!authToken || Platform.OS !== "android") return;
  try {
    const savedToken = await SecureStore.getItemAsync(tokenKey(actor));
    if (savedToken) {
      await fetch(`${API_URL}/push/fcm/${actor}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ token: savedToken }),
      });
    }
  } catch (error) {
    console.warn("[push] Could not unregister device token:", error);
  } finally {
    await SecureStore.deleteItemAsync(tokenKey(actor)).catch(() => undefined);
  }
}
