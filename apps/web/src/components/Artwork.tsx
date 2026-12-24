"use client";

import { Package, Tag, Pill, Milk, Apple, Carrot, Utensils, Croissant, Coffee, Cookie, Flower2, House, ShoppingBasket } from "lucide-react";
import { useState } from "react";
import { API_URL } from "@/lib/api";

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
  [/medicin|pharma|health|tablet/i, Pill],
  [/milk|dairy|cheese|curd/i, Milk],
  [/fruit|apple|banana/i, Apple],
  [/veg|produce|greens/i, Carrot],
  [/food|meal|restaurant|biryani/i, Utensils],
  [/bread|bakery|cake/i, Croissant],
  [/coffee|tea\b|drink|beverage/i, Coffee],
  [/snack|biscuit|cookie/i, Cookie],
  [/beauty|personal care|skin/i, Flower2],
  [/clean|household|home needs/i, House],
  [/grocery|groceries|staple|rice/i, ShoppingBasket],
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
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className="inline-block shrink-0 rounded-md object-contain align-middle" style={{ width: size, height: size }} onError={() => setFailed(src)} />;
  }
  const label = [item.name, item.title, item.categoryName].join(" ");
  const icon = categories.find(([pattern]) => pattern.test(label))?.[1];
  const Glyph = icon ?? (banner ? Tag : Package);
  return <Glyph aria-hidden size={Math.round(size * 0.8)} strokeWidth={1.8} className="inline-block align-middle" color={banner ? "white" : "#5141C5"} />;
}
