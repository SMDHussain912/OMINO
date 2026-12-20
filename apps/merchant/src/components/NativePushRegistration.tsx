"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications, type PushNotificationSchema } from "@capacitor/push-notifications";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const TOKEN_KEY = "omino_merchant_token";
const REGISTRATION_ENDPOINT = `${API_URL}/push/fcm/merchant`;

function readToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function notificationPath(data: Record<string, unknown> | undefined): string {
  const candidate = typeof data?.url === "string"
    ? data.url
    : typeof data?.route === "string"
      ? data.route
      : "/";
  return candidate.startsWith("/") && !candidate.startsWith("//") ? candidate : "/";
}

function openNotification(data: Record<string, unknown> | undefined) {
  if (!Capacitor.isNativePlatform()) return;
  const target = notificationPath(data);
  if (window.location.pathname + window.location.search !== target) {
    window.location.assign(target);
  }
}

function notificationId(notification: PushNotificationSchema): number {
  const source = String(notification.id ?? notification.data?.orderId ?? notification.title ?? Date.now());
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) | 0;
  }
  return Math.abs(hash % 2147483647) || 1;
}

export function NativePushRegistration() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let fcmToken: string | null = null;
    let registeredKey: string | null = null;
    let registrationInFlight = false;
    let interval: number | undefined;

    const listeners: Array<{ remove: () => Promise<void> }> = [];

    const syncDevice = async () => {
      const authToken = readToken();
      if (!active || !authToken || !fcmToken || registrationInFlight) return;
      const key = `${authToken}:${fcmToken}`;
      if (registeredKey === key) return;
      registrationInFlight = true;
      try {
        const response = await fetch(REGISTRATION_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ token: fcmToken, platform: Capacitor.getPlatform() }),
        });
        if (response.ok) {
          registeredKey = key;
        } else {
          console.warn("[OMINO push] Device registration rejected", response.status);
        }
      } catch (error) {
        console.error("[OMINO push] Device registration failed", error);
      } finally {
        registrationInFlight = false;
      }
    };

    const setup = async () => {
      await PushNotifications.createChannel({
        id: "omino_updates",
        name: "OMINO Updates",
        description: "Order, delivery, chat, and account notifications",
        importance: 5,
        sound: "default",
        vibration: true,
      });
      await LocalNotifications.createChannel({
        id: "omino_updates",
        name: "OMINO Updates",
        description: "Order, delivery, chat, and account notifications",
        importance: 5,
        sound: "default",
        vibration: true,
      });

      const permission = await PushNotifications.checkPermissions();
      const granted = permission.receive === "granted"
        ? permission
        : await PushNotifications.requestPermissions();
      if (!active || granted.receive !== "granted") return;

      listeners.push(await PushNotifications.addListener("registration", ({ value }) => {
        if (!active || !value) return;
        fcmToken = value;
        void syncDevice();
      }));
      listeners.push(await PushNotifications.addListener("registrationError", error => {
        console.error("[OMINO push] FCM registration failed", error);
      }));
      listeners.push(await PushNotifications.addListener("pushNotificationReceived", async notification => {
        if (!active || !notification.title && !notification.body) return;
        try {
          await LocalNotifications.schedule({
            notifications: [{
              id: notificationId(notification),
              title: notification.title ?? "OMINO",
              body: notification.body ?? "",
              channelId: "omino_updates",
              schedule: { at: new Date(Date.now() + 250) },
              extra: notification.data ?? {},
            }],
          });
        } catch (error) {
          console.error("[OMINO push] Foreground notification display failed", error);
        }
      }));
      listeners.push(await PushNotifications.addListener("pushNotificationActionPerformed", action => {
        openNotification(action.notification.data);
      }));
      listeners.push(await LocalNotifications.addListener("localNotificationActionPerformed", action => {
        openNotification(action.notification.extra as Record<string, unknown> | undefined);
      }));

      interval = window.setInterval(() => void syncDevice(), 3000);
      await PushNotifications.register();
    };

    void setup().catch(error => console.error("[OMINO push] Native setup failed", error));

    return () => {
      active = false;
      if (interval !== undefined) window.clearInterval(interval);
      for (const listener of listeners) void listener.remove();
    };
  }, []);

  return null;
}
