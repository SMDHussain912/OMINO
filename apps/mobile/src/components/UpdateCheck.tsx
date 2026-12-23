import { useEffect } from "react";
import { Alert, AppState, Linking, Platform } from "react-native";
import { applicationId, nativeBuildVersion } from "expo-application";
import * as SecureStore from "expo-secure-store";
import { androidPackages, findAndroidUpdate } from "@omino/shared";

export function UpdateCheck() {
  useEffect(() => {
    const id = applicationId;
    const installed = Number(nativeBuildVersion);
    if (Platform.OS !== "android" || !id || installed < 1 || !Number.isSafeInteger(installed) ||
        !Object.values(androidPackages).some(value => value === id)) return;

    let disposed = false;
    let nextCheck = 0;
    let controller: AbortController | undefined;
    const reminderKey = `omino.update.${id}`;

    async function check() {
      if (!id || disposed || Date.now() < nextCheck || AppState.currentState !== "active") return;
      nextCheck = Date.now() + 6 * 60 * 60 * 1000;
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 10000);
      try {
        const available = await findAndroidUpdate(id, installed, controller.signal);
        if (!available) return;
        const reminder = await SecureStore.getItemAsync(reminderKey).catch(() => null);
        const [code, until] = (reminder ?? "").split(":").map(Number);
        if (disposed || AppState.currentState !== "active" ||
            (code === available.code && until > Date.now())) return;
        Alert.alert("OMINO update available",
          `Build ${available.code} is ready. You’re using build ${installed}. Download the APK from GitHub and open it to confirm installation in Android.`,
          [
            { text: "Remind me tomorrow", style: "cancel", onPress: () => {
              void SecureStore.setItemAsync(reminderKey, `${available.code}:${Date.now() + 86400000}`).catch(() => undefined);
            } },
            { text: "Download update", onPress: () => {
              void Linking.openURL(available.url).catch(() => Alert.alert("Unable to open the download", "Check your connection and browser settings."));
            } },
          ]);
      } finally {
        clearTimeout(timeout);
      }
    }
    const timer = setTimeout(check, 2500);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void check();
    });
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller?.abort();
      subscription.remove();
    };
  }, []);
  return null;
}
