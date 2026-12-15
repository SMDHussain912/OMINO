import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import Constants from "expo-constants";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { useColorScheme } from "react-native";

import AppTabs from "@/components/app-tabs";
import AdminApp from "@/apps/AdminApp";
import RiderApp from "@/apps/RiderApp";
import { OminoProvider } from "@/context/OminoContext";

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const variant = Constants.expoConfig?.extra?.ominoAppVariant ?? "client";

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <OminoProvider>
      <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
        {variant === "admin" ? <AdminApp /> : variant === "rider" ? <RiderApp /> : <AppTabs />}
      </ThemeProvider>
    </OminoProvider>
  );
}
