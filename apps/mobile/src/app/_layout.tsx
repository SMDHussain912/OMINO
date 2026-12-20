import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import Constants from "expo-constants";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { useColorScheme } from "react-native";

import AppTabs from "@/components/app-tabs";
import AdminApp from "@/apps/AdminApp";
import RiderApp from "@/apps/RiderApp";
import MerchantApp from "@/apps/MerchantApp";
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

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const variant = Constants.expoConfig?.extra?.ominoAppVariant ?? "client";

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      {variant === "admin" ? <AdminApp /> : variant === "rider" ? <RiderApp /> : variant === "merchant" ? <MerchantApp /> : <OminoProvider><AppTabs /></OminoProvider>}
    </ThemeProvider>
  );
}
