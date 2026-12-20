"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const TOKEN_KEY = "omino_merchant_token";
const STORAGE = "localStorage";

function readToken(): string | null {
  try { return window[STORAGE].getItem(TOKEN_KEY); } catch { return null; }
}

export function NativePushRegistration() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let registrationListener: { remove: () => Promise<void> } | undefined;
    let errorListener: { remove: () => Promise<void> } | undefined;

    const setup = async () => {
      const permission = await PushNotifications.checkPermissions();
      const granted = permission.receive === "granted"
        ? permission
        : await PushNotifications.requestPermissions();
      if (!active || granted.receive !== "granted") return;

      registrationListener = await PushNotifications.addListener("registration", async ({ value }) => {
        const token = readToken();
        if (!active || !token || !value) return;
        try {
          await fetch(`${API_URL}/push/fcm/merchant`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ token: value, platform: Capacitor.getPlatform() }),
          });
        } catch (error) {
          console.error("[OMINO push] Token registration failed", error);
        }
      });
      errorListener = await PushNotifications.addListener("registrationError", error => {
        console.error("[OMINO push] Native registration failed", error);
      });
      await PushNotifications.register();
    };

    void setup().catch(error => console.error("[OMINO push] Setup failed", error));
    return () => {
      active = false;
      void registrationListener?.remove();
      void errorListener?.remove();
    };
  }, []);

  return null;
}
