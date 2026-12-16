import type { ExpoConfig, ConfigContext } from "expo/config";

const variants = {
  client: { name: "OMINO", slug: "omino-client", scheme: "ominoclient", package: "com.arcorganization.omino.client" },
  admin: { name: "OMINO Admin", slug: "omino-admin", scheme: "ominoadmin", package: "com.arcorganization.omino.admin" },
  rider: { name: "OMINO Rider", slug: "omino-rider", scheme: "ominorider", package: "com.arcorganization.omino.rider" },
} as const;

export default ({ config }: ConfigContext): ExpoConfig => {
  const requested = process.env.OMINO_APP_VARIANT ?? "client";
  if (!(requested in variants)) throw new Error(`Unsupported OMINO_APP_VARIANT: ${requested}`);
  const variant = variants[requested as keyof typeof variants];
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (process.env.CI && !apiUrl) throw new Error("EXPO_PUBLIC_API_URL must be configured for release builds.");

  return {
    ...config,
    name: variant.name,
    slug: variant.slug,
    scheme: variant.scheme,
    plugins: [...(config.plugins ?? []), ["expo-secure-store", { configureAndroidBackup: true }]],
    version: process.env.OMINO_APP_VERSION ?? config.version ?? "1.0.0",
    android: {
      ...config.android,
      package: variant.package,
      versionCode: Number(process.env.OMINO_ANDROID_VERSION_CODE ?? 1),
    },
    extra: {
      ...config.extra,
      ominoAppVariant: requested,
      publisher: "ArcOrganization",
      apiUrl,
    },
  };
};
