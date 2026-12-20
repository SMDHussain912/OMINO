"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const TOKEN_KEY = "omino_merchant_token";

function readToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function NativePushRegistration() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let registeredForToken: string | null = null;
    let registrationListener: { remove: () => Promise<void> } | undefined;
    let errorListener: { remove: () => Promise<void> } | undefined;
    let interval: number | undefined;

    const setup = async () => {
      await PushNotifications.createChannel({ id: "omino_updates", name: "OMINO Updates", description: "Order, delivery, and account notifications", importance: 5, sound: "default", vibration: true });
      const permission = await PushNotifications.checkPermissions();
      const granted = permission.receive === "granted"
        ? permission
        : await PushNotifications.requestPermissions();
      if (!active || granted.receive !== "granted") return;

      registrationListener = await PushNotifications.addListener("registration", async ({ value }) => {
        const authToken = readToken();
        if (!active || !authToken || !value) return;
        registeredForToken = authToken;
        try {
          await fetch(`${API_URL}/push/fcm/merchant`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
            body: JSON.stringify({ token: value, platform: Capacitor.getPlatform() }),
          });
        } catch (error) {
          console.error("[OMINO push] Token registration failed", error);
        }
      });
      errorListener = await PushNotifications.addListener("registrationError", error => {
        console.error("[OMINO push] Native registration failed", error);
      });

      const syncLogin = () => {
        const authToken = readToken();
        if (authToken && authToken !== registeredForToken) void PushNotifications.register();
      };
      syncLogin();
      interval = window.setInterval(syncLogin, 3000);
    };

    void setup().catch(error => console.error("[OMINO push] Setup failed", error));
    return () => {
      active = false;
      if (interval !== undefined) window.clearInterval(interval);
      void registrationListener?.remove();
      void errorListener?.remove();
    };
  }, []);

  return null;
}
