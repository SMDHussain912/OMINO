import { and, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { Category, ComboCrate, Product } from "@omino/shared";
import { db } from "../db/client";
import { categories, inventory, merchants, products } from "../db/schema";

export function toProduct(row: {
  id: string;
  slug: string;
  name: string;
  brand: string;
  unit: string;
  description: string;
  emoji: string;
  tint: string;
  imageDataUrl?: string | null;
  imageDriveFileId?: string | null;
  pricePaise: number;
  mrpPaise: number;
  categoryId: string;
  categoryName: string;
  merchantId: string;
  merchantName: string;
  stock: number | null;
}): Product {
  const stock = row.stock ?? 0;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    unit: row.unit,
    description: row.description,
    emoji: row.emoji,
    tint: row.tint,
    imageUrl: row.imageDriveFileId || row.imageDataUrl ? `/products/${row.id}/image` : `/art/${row.slug}.svg`,
    pricePaise: row.pricePaise,
    mrpPaise: row.mrpPaise,
    stock,
    inStock: stock > 0,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    merchantId: row.merchantId,
    merchantName: row.merchantName,
  };
}

const productSelect = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  brand: products.brand,
  unit: products.unit,
  description: products.description,
  emoji: products.emoji,
  tint: products.tint,
  imageDataUrl: products.imageDataUrl,
  imageDriveFileId: products.imageDriveFileId,
  pricePaise: products.pricePaise,
  mrpPaise: products.mrpPaise,
  categoryId: products.categoryId,
  categoryName: categories.name,
  merchantId: products.merchantId,
  merchantName: merchants.name,
  stock: inventory.quantity,
};

export async function listProducts(where?: ReturnType<typeof eq> | ReturnType<typeof and>) {
  const rows = await db
    .select(productSelect)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .leftJoin(inventory, eq(inventory.productId, products.id))
    .where(where);
  return rows.map(toProduct);
}

export async function getProduct(id: string) {
  const [row] = await db
    .select(productSelect)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .leftJoin(inventory, eq(inventory.productId, products.id))
    .where(eq(products.id, id))
    .limit(1);
  if (!row) return null;

  const product = toProduct(row);
  const siblings = await listProducts(eq(products.categoryId, row.categoryId));
  if (siblings.length > 1) {
    product.variants = siblings.slice(0, 4).map((s) => ({
      id: s.id,
      unit: `${s.name.split(" ")[0]} · ${s.unit}`,
      pricePaise: s.pricePaise,
      mrpPaise: s.mrpPaise,
      inStock: s.inStock,
    }));
  }
  return product;
}

export async function comboCrates(): Promise<ComboCrate[]> {
  const all = await listProducts();
  const findByName = (name: string) =>
    all.find((p) => p.name.toLowerCase().includes(name.toLowerCase()) && p.inStock);

  const defs = [
    {
      id: "breakfast-crate",
      title: "Morning Breakfast Crate",
      subtitle: "Milk, Bread, Eggs & Butter",
      emoji: "🥐",
      tint: "#ECFDF3",
      names: ["Toned Milk", "Whole Wheat Bread", "Farm Eggs", "Salted Butter"],
    },
    {
      id: "movie-crate",
      title: "Movie Night Munchies",
      subtitle: "Chips, Bhujia, Coke & Chocolate",
      emoji: "🍿",
      tint: "#FEF3C7",
      names: ["Classic Salted Chips", "Aloo Bhujia", "Coca-Cola", "Dairy Milk"],
    },
    {
      id: "quick-meal-crate",
      title: "Midnight Maggi Crate",
      subtitle: "Noodles, Soup & Frozen Peas",
      emoji: "🍜",
      tint: "#FFE4E6",
      names: ["Masala Noodles", "Tomato Soup", "Frozen Peas"],
    },
  ];

  const crates: ComboCrate[] = [];
  for (const def of defs) {
    const matched = def.names
      .map(findByName)
      .filter((p): p is Product => Boolean(p));
    if (matched.length < 2) continue;
    const mrpPaise = matched.reduce((sum, p) => sum + p.mrpPaise, 0);
    const bundlePricePaise = Math.round(mrpPaise * 0.85);
    crates.push({
      id: def.id,
      title: def.title,
      subtitle: def.subtitle,
      emoji: def.emoji,
      tint: def.tint,
      items: matched.map((p) => ({
        productId: p.id,
        name: p.name,
        unit: p.unit,
        emoji: p.emoji,
        pricePaise: p.pricePaise,
      })),
      bundlePricePaise,
      mrpPaise,
    });
  }
  return crates;
}

export async function searchProducts(query: string) {
  const like = `%${query}%`;
  return listProducts(
    or(
      ilike(products.name, like),
      ilike(products.brand, like),
      ilike(categories.name, like),
    ),
  );
}

export async function productsForCategory(categoryId: string) {
  const [category] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!category) return null;

  const children = await db
    .select()
    .from(categories)
    .where(eq(categories.parentId, category.id));

  const ids = children.length ? children.map((child) => child.id) : [category.id];
  const items = await listProducts(inArray(products.categoryId, ids));
  return {
    category: {
      id: category.id,
      slug: category.slug,
      name: category.name,
      emoji: category.emoji,
      tint: category.tint,
      parentId: category.parentId,
      children: children.map(
        (child): Category => ({
          id: child.id,
          slug: child.slug,
          name: child.name,
          emoji: child.emoji,
          tint: child.tint,
          parentId: child.parentId,
        }),
      ),
    } satisfies Category,
    products: items,
  };
}

export async function categoryTree() {
  const rows = await db.select().from(categories).orderBy(categories.sortOrder);
  const parents = rows.filter((row) => !row.parentId);
  return parents.map(
    (parent): Category => ({
      id: parent.id,
      slug: parent.slug,
      name: parent.name,
      emoji: parent.emoji,
      tint: parent.tint,
      parentId: null,
      children: rows
        .filter((row) => row.parentId === parent.id)
        .map((child) => ({
          id: child.id,
          slug: child.slug,
          name: child.name,
          emoji: child.emoji,
          tint: child.tint,
          parentId: child.parentId,
        })),
    }),
  );
}

export async function bestsellers() {
  return listProducts(eq(products.isBestseller, true));
}

export async function deals() {
  return listProducts(eq(products.isDeal, true));
}

export { sql };
