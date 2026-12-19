"use client";

import { useEffect, useMemo, useState } from "react";
import { discountPercent, type Category, type Product } from "@omino/shared";
import { CartDrawer } from "@/components/CartDrawer";
import { MobileBottomBar } from "@/components/MobileBottomBar";
import { useOmino } from "@/components/OminoProvider";
import { OrdersModal } from "@/components/OrdersModal";
import { PincodeModal } from "@/components/PincodeModal";
import { ProductCard } from "@/components/ProductCard";
import { ProductModal } from "@/components/ProductModal";
import { WebHeader } from "@/components/WebHeader";
import { api } from "@/lib/api";

type SortMode = "relevance" | "price_asc" | "price_desc" | "discount";

export default function CategoriesPage() {
  const { home, loading } = useOmino();
  const [selectedParent, setSelectedParent] = useState<Category | null>(null);
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("relevance");

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [pincodeOpen, setPincodeOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedCatId && home?.categories.length) {
      setSelectedParent(home.categories[0]);
      setSelectedCatId(home.categories[0].id);
    }
  }, [home, selectedCatId]);

  useEffect(() => {
    if (!selectedCatId) return;
    let active = true;
    setBusy(true);
    api
      .categoryProducts(selectedCatId)
      .then((res) => {
        if (active) setProducts(res.products);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCatId]);

  const sortedProducts = useMemo(() => {
    const list = [...products];
    if (sortMode === "price_asc") {
      list.sort((a, b) => a.pricePaise - b.pricePaise);
    } else if (sortMode === "price_desc") {
      list.sort((a, b) => b.pricePaise - a.pricePaise);
    } else if (sortMode === "discount") {
      list.sort(
        (a, b) =>
          discountPercent(b.pricePaise, b.mrpPaise) -
          discountPercent(a.pricePaise, a.mrpPaise),
      );
    }
    return list;
  }, [products, sortMode]);

  return (
    <div className="min-h-screen bg-white pb-28 md:pb-10">
      <WebHeader
        onOpenPincode={() => setPincodeOpen(true)}
        onOpenCart={() => setCartOpen(true)}
        onOpenOrders={() => setOrdersOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-2 py-3 sm:px-4 sm:py-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-1 pb-3">
          <h1 className="text-base font-extrabold text-[#1F1F1F] sm:text-xl">
            {selectedParent?.emoji} {selectedParent?.name ?? "Categories"}
          </h1>
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 focus:border-[#0C831F] focus:outline-none"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="discount">Discount: High to Low</option>
          </select>
        </div>

        <div className="grid grid-cols-[76px_1fr] gap-2.5 sm:grid-cols-[200px_1fr] sm:gap-4">
          <aside className="max-h-[calc(100vh-180px)] overflow-y-auto rounded-xl border border-[#E8E8E8] bg-[#FAFAFA] p-1 sm:p-2">
            {loading ? (
              <div className="space-y-2 p-1">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 animate-pulse rounded-lg bg-zinc-200/70"
                  />
                ))}
              </div>
            ) : (
              home?.categories.map((cat) => {
                const active = selectedParent?.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedParent(cat);
                      setSelectedCatId(cat.id);
                    }}
                    className={`flex w-full flex-col items-center gap-1 rounded-xl px-1.5 py-2.5 text-center transition sm:flex-row sm:gap-2.5 sm:px-3 sm:text-left ${
                      active
                        ? "border-l-4 border-[#0C831F] bg-[#EBF8EE] text-[#0C831F]"
                        : "text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xl"
                      style={{ backgroundColor: cat.tint }}
                    >
                      {cat.emoji?.trim() || (cat.name.toLowerCase().includes("dairy") ? "🥛" : cat.name.toLowerCase().includes("fruit") ? "🍎" : cat.name.toLowerCase().includes("vegetable") ? "🥬" : cat.name.toLowerCase().includes("medicine") ? "💊" : cat.name.toLowerCase().includes("food") ? "🍽️" : "🛒")}
                    </span>
                    <span className="line-clamp-2 text-[10px] font-bold leading-tight sm:text-xs">
                      {cat.name}
                    </span>
                  </button>
                );
              })
            )}
          </aside>

          <section className="min-w-0">
            {selectedParent?.children && selectedParent.children.length > 0 && (
              <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCatId(selectedParent.id)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition ${
                    selectedCatId === selectedParent.id
                      ? "border-[#0C831F] bg-[#F1FBF3] text-[#0C831F]"
                      : "border-zinc-200 bg-white text-zinc-700"
                  }`}
                >
                  All
                </button>
                {selectedParent.children.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedCatId(sub.id)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition ${
                      selectedCatId === sub.id
                        ? "border-[#0C831F] bg-[#F1FBF3] text-[#0C831F]"
                        : "border-zinc-200 bg-white text-zinc-700"
                    }`}
                  >
                    {sub.name}
                  </button>
                ))}
              </div>
            )}

            {busy ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-52 animate-pulse rounded-2xl bg-zinc-100"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {sortedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={setSelectedProduct}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <MobileBottomBar onOpenCart={() => setCartOpen(true)} />
      <PincodeModal open={pincodeOpen} onClose={() => setPincodeOpen(false)} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onOrderPlaced={(id) => {
          setTrackedOrderId(id);
          setOrdersOpen(true);
        }}
      />
      <OrdersModal
        open={ordersOpen}
        onClose={() => setOrdersOpen(false)}
        initialOrderId={trackedOrderId}
        onReorder={() => {
          setOrdersOpen(false);
          setCartOpen(true);
        }}
      />
      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onSelectProduct={setSelectedProduct}
      />
    </div>
  );
}
