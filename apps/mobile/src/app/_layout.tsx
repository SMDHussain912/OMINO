import { KeyboardAvoidingView, Platform, View } from "react-native";
import { DefaultTheme, Slot, ThemeProvider } from "expo-router";
import Constants from "expo-constants";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";

import { UpdateCheck } from "@/components/UpdateCheck";
import AdminApp from "@/apps/AdminApp";
import RiderApp from "@/apps/RiderApp";
import MerchantApp from "@/apps/MerchantApp";
import { WebBottomBar } from "@/components/WebBottomBar";
import { OminoProvider } from "@/context/OminoContext";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const variant = Constants.expoConfig?.extra?.ominoAppVariant ?? "client";

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <ThemeProvider value={DefaultTheme}>
      <UpdateCheck />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {variant === "admin" ? (
          <AdminApp />
        ) : variant === "rider" ? (
          <RiderApp />
        ) : variant === "merchant" ? (
          <MerchantApp />
        ) : (
          <OminoProvider>
            <View style={{ flex: 1 }}><Slot /></View>
            <WebBottomBar />
          </OminoProvider>
        )}
      </KeyboardAvoidingView>
    </ThemeProvider>
  );
}
