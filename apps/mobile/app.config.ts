import type { ExpoConfig, ConfigContext } from "expo/config";

const variants = {
  client: { name: "OMINO", slug: "omino-client", scheme: "ominoclient", package: "com.omino.client" },
  admin: { name: "OMINO Admin", slug: "omino-admin", scheme: "ominoadmin", package: "com.omino.admin" },
  rider: { name: "OMINO Rider", slug: "omino-rider", scheme: "ominorider", package: "com.omino.rider" },
  merchant: { name: "OMINO Merchant", slug: "omino-merchant", scheme: "ominomerchant", package: "com.omino.merchant" },
} as const;

export default ({ config }: ConfigContext): ExpoConfig => {
  const requested = process.env.OMINO_APP_VARIANT ?? "client";
  if (!(requested in variants)) throw new Error(`Unsupported OMINO_APP_VARIANT: ${requested}`);
  const variant = variants[requested as keyof typeof variants];
  let apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "https://omino-api-prod.onrender.com";
  while (apiUrl.endsWith("/")) apiUrl = apiUrl.slice(0, -1);
  if (!apiUrl.startsWith("https://")) {
    throw new Error("OMINO release builds must use the deployed HTTPS API.");
  }

  return {
    ...config,
    owner: "arc912",
    name: variant.name,
    slug: variant.slug,
    scheme: variant.scheme,
    plugins: [...(config.plugins ?? []), ["expo-secure-store", { configureAndroidBackup: true }], ["expo-notifications", { defaultChannel: "omino_updates", color: "#B7F36B" }]],
    version: process.env.OMINO_APP_VERSION ?? config.version ?? "1.0.0",
    android: {
      ...config.android,
      package: variant.package,
      googleServicesFile: "./google-services.json",
      versionCode: Number(process.env.OMINO_ANDROID_VERSION_CODE ?? 1),
    },
    extra: {
      ...config.extra,
      ominoAppVariant: requested,
      publisher: "ArcOrganization",
      apiUrl,
      eas: {
        ...config.extra?.eas,
        projectId: "a846f771-9386-42ed-820b-551e32b49e7f",
      },
    },
  };
};
