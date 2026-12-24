import { SymbolView } from "expo-symbols";
import { Image } from "react-native";
import { useState } from "react";
import { API_URL } from "@/lib/api";

const symbols = {
  Pill: { ios: "pills", android: "medication", web: "medication" },
  Milk: { ios: "drop", android: "water_drop", web: "water_drop" },
  Apple: { ios: "leaf", android: "nutrition", web: "nutrition" },
  Carrot: { ios: "leaf.fill", android: "eco", web: "eco" },
  Utensils: { ios: "fork.knife", android: "restaurant", web: "restaurant" },
  Croissant: { ios: "birthday.cake", android: "bakery_dining", web: "bakery_dining" },
  Coffee: { ios: "cup.and.saucer", android: "local_cafe", web: "local_cafe" },
  Cookie: { ios: "popcorn", android: "cookie", web: "cookie" },
  Flower2: { ios: "sparkles", android: "spa", web: "spa" },
  House: { ios: "house", android: "home", web: "home" },
  ShoppingBasket: { ios: "basket", android: "shopping_basket", web: "shopping_basket" },
  Tag: { ios: "tag", android: "sell", web: "sell" },
  Package: { ios: "shippingbox", android: "inventory_2", web: "inventory_2" },
  Heart: { ios: "heart", android: "favorite_border", web: "favorite_border" },
  Saved: { ios: "heart.fill", android: "favorite", web: "favorite" },
  Bell: { ios: "bell", android: "notifications", web: "notifications" },
  Search: { ios: "magnifyingglass", android: "search", web: "search" },
  Bike: { ios: "bicycle", android: "pedal_bike", web: "pedal_bike" },
  Zap: { ios: "bolt.fill", android: "bolt", web: "bolt" },
  Phone: { ios: "phone.fill", android: "call", web: "call" },
  Sparkles: { ios: "sparkles", android: "auto_awesome", web: "auto_awesome" },
  Gift: { ios: "gift", android: "redeem", web: "redeem" },
  Snowflake: { ios: "snowflake", android: "ac_unit", web: "ac_unit" },
  Check: { ios: "checkmark.seal", android: "verified", web: "verified" },
  Cart: { ios: "cart", android: "shopping_cart", web: "shopping_cart" },
  Timer: { ios: "timer", android: "timer", web: "timer" },
  Store: { ios: "storefront", android: "storefront", web: "storefront" },
  Map: { ios: "map", android: "map", web: "map" },
  Pin: { ios: "mappin.circle", android: "location_on", web: "location_on" },
  Star: { ios: "star.fill", android: "star", web: "star" },
  Camera: { ios: "camera", android: "photo_camera", web: "photo_camera" },
  Mic: { ios: "mic", android: "mic", web: "mic" },
  Stop: { ios: "stop.fill", android: "stop", web: "stop" },
  Play: { ios: "play.fill", android: "play_arrow", web: "play_arrow" },
  Pause: { ios: "pause.fill", android: "pause", web: "pause" },
} as const;

export function Icon({ name, size = 14, color = "#5141C5" }: {
  name: keyof typeof symbols;
  size?: number;
  color?: string;
}) {
  return <SymbolView name={symbols[name]} size={size} tintColor={color} />;
}

export function imageSource(path?: string | null) {
  const value = path?.trim();
  if (!value || /^https?:\/\//i.test(value)) return value;
  return `${API_URL.replace(/\/+$/, "")}/${value.replace(/^\/+/, "")}`;
}

type ArtworkItem = {
  name?: string;
  title?: string;
  categoryName?: string;
  imageUrl?: string | null;
};

const categories = [
  [/medicin|pharma|health|tablet/i, "Pill"],
  [/milk|dairy|cheese|curd/i, "Milk"],
  [/fruit|apple|banana/i, "Apple"],
  [/veg|produce|greens/i, "Carrot"],
  [/food|meal|restaurant|biryani/i, "Utensils"],
  [/bread|bakery|cake/i, "Croissant"],
  [/coffee|tea\b|drink|beverage/i, "Coffee"],
  [/snack|biscuit|cookie/i, "Cookie"],
  [/beauty|personal care|skin/i, "Flower2"],
  [/clean|household|home needs/i, "House"],
  [/grocery|groceries|staple|rice/i, "ShoppingBasket"],
] as const;

export function Artwork({ item, size, banner = false, fallbackOnly = false }: {
  item: ArtworkItem;
  size: number;
  banner?: boolean;
  fallbackOnly?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  const src = fallbackOnly ? undefined : imageSource(item.imageUrl);
  if (src && src !== failed) {
    return <Image source={{ uri: src }} resizeMode="contain" style={{ width: size, height: size, borderRadius: 6 }} onError={() => setFailed(src)} />;
  }
  const label = [item.name, item.title, item.categoryName].join(" ");
  const icon = categories.find(([pattern]) => pattern.test(label))?.[1];
  return <Icon name={icon ?? (banner ? "Tag" : "Package")} size={Math.round(size * 0.8)} color={banner ? "#fff" : "#5141C5"} />;
}
