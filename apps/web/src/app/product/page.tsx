"use client";

import { BadgeCheck, Heart, Snowflake, Star, Timer, Zap } from "lucide-react";
import { Artwork, imageSource } from "@/components/Artwork";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  discountPercent,
  formatInr,
  type Product,
  type ProductReview,
} from "@omino/shared";
import { CartDrawer } from "@/components/CartDrawer";
import { MobileBottomBar } from "@/components/MobileBottomBar";
import { useOmino } from "@/components/OminoProvider";
import { OrdersModal } from "@/components/OrdersModal";
import { PincodeModal } from "@/components/PincodeModal";
import { ProductCard } from "@/components/ProductCard";
import { WebHeader } from "@/components/WebHeader";
import { api } from "@/lib/api";

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white p-6">
          <div className="mx-auto h-80 max-w-6xl animate-pulse rounded-2xl bg-zinc-100" />
        </div>
      }
    >
      <ProductDetailContent />
    </Suspense>
  );
}

function ProductDetailContent() {
  const searchParams = useSearchParams();
  const productId = searchParams.get("id");
  const { getQty, setItemQty, isFavorite, toggleFavorite } = useOmino();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [imgFailed, setImgFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pincodeOpen, setPincodeOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewAvg, setReviewAvg] = useState(4.8);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    if (!productId) {
      setLoading(false);
      setProduct(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .productReviews(productId)
      .then((res) => {
        if (!active) return;
        setReviews(res.reviews);
        setReviewAvg(res.averageRating);
      })
      .catch(() => undefined);
    api
      .product(productId)
      .then(async (res) => {
        if (!active) return;
        setProduct(res.product);
        const catRes = await api
          .categoryProducts(res.product.categoryId)
          .catch(() => null);
        if (active && catRes) {
          setRelated(
            catRes.products
              .filter((p) => p.id !== res.product.id)
              .slice(0, 6),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  const qty = product ? getQty(product.id) : 0;
  const fav = product ? isFavorite(product.id) : false;
  const discount = product
    ? discountPercent(product.pricePaise, product.mrpPaise)
    : 0;

  return (
    <div className="min-h-screen bg-white pb-28 md:pb-12">
      <WebHeader
        onOpenPincode={() => setPincodeOpen(true)}
        onOpenCart={() => setCartOpen(true)}
        onOpenOrders={() => setOrdersOpen(true)}
      />

      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-4 text-xs text-zinc-500">
          <Link href="/" className="font-bold text-[#0C831F] hover:underline">
            Home
          </Link>{" "}
          /{" "}
          <Link
            href="/categories"
            className="font-semibold hover:text-[#0C831F]"
          >
            Categories
          </Link>{" "}
          / <span>{product?.name ?? "Product"}</span>
        </div>

        {loading ? (
          <div className="h-80 animate-pulse rounded-2xl bg-zinc-100" />
        ) : !product ? (
          <div className="rounded-2xl border border-zinc-200 p-10 text-center">
            <p className="text-sm font-bold text-zinc-800">Product not found</p>
            <Link
              href="/"
              className="mt-3 inline-block rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-extrabold text-white"
            >
              Back to Home
            </Link>
          </div>
        ) : (
          <div className="space-y-10">
            <div className="grid gap-6 md:grid-cols-2 md:items-center">
              <div
                className="relative flex h-72 items-center justify-center rounded-3xl border border-black/[0.04] text-8xl sm:h-96"
                style={{
                  background: `radial-gradient(circle at 50% 40%, #ffffffcc 0%, ${product.tint} 80%)`,
                }}
              >
                {discount > 0 && (
                  <span className="absolute left-4 top-4 rounded-md bg-[#2563EB] px-2.5 py-1 text-xs font-extrabold text-white">
                    {discount}% OFF
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => toggleFavorite(product.id)}
                  className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-base shadow-sm"
                >
                  <span className={fav ? "text-rose-500" : "text-zinc-400"}>
                    <Heart size={18} fill={fav ? "currentColor" : "none"} />
                  </span>
                </button>
                {product.imageUrl && !imgFailed ? (
                  <img
                    src={imageSource(product.imageUrl)}
                    alt={product.name}
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-contain p-6"
                  />
                ) : (
                  <span role="img" aria-label={product.name}>
                    <Artwork item={product} size={96} fallbackOnly />
                  </span>
                )}
              </div>

              <div className="space-y-4">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F1FBF3] px-3 py-1 text-xs font-extrabold text-[#0C831F]">
                  <span><Timer aria-hidden className="inline-block align-middle" size="1.1em" /></span>
                  <span>Delivery in 10 mins</span>
                </div>
                <h1 className="text-2xl font-black text-[#1F1F1F] sm:text-3xl">
                  {product.name}
                </h1>
                <p className="text-sm font-semibold text-zinc-500">
                  {product.brand} · {product.unit} · {product.categoryName}
                </p>
                <p className="text-sm leading-relaxed text-zinc-600">
                  {product.description}
                </p>

                {product.variants && product.variants.length > 1 && (
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
                      Select pack / option
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {product.variants.map((v) => {
                        const active = v.id === product.id;
                        return (
                          <Link
                            key={v.id}
                            href={`/product?id=${encodeURIComponent(v.id)}`}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                              active
                                ? "border-[#0C831F] bg-[#ECFDF3] text-[#0C831F]"
                                : "border-zinc-200 bg-white text-zinc-700 hover:border-[#0C831F]/40"
                            }`}
                          >
                            {v.unit} · {formatInr(v.pricePaise)}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold text-[#14181F]">
                  <div className="rounded-xl border border-[#E7ECF0] bg-[#F8FAFC] px-2 py-2.5">
                    <Snowflake aria-hidden className="inline-block align-middle" size="1.1em" /> Cold-Chain
                  </div>
                  <div className="rounded-xl border border-[#E7ECF0] bg-[#F8FAFC] px-2 py-2.5">
                    <Zap aria-hidden className="inline-block align-middle" size="1.1em" /> 10-Min Dispatch
                  </div>
                  <div className="rounded-xl border border-[#E7ECF0] bg-[#F8FAFC] px-2 py-2.5">
                    <BadgeCheck aria-hidden className="inline-block align-middle" size="1.1em" /> Quality Checked
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-100 pt-4">
                  <div>
                    <div className="text-2xl font-black text-[#1F1F1F]">
                      {formatInr(product.pricePaise)}
                    </div>
                    {product.mrpPaise > product.pricePaise && (
                      <div className="text-xs text-zinc-400 line-through">
                        MRP {formatInr(product.mrpPaise)}
                      </div>
                    )}
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => setItemQty(product.id, 1)}
                      className="rounded-xl bg-[#0C831F] px-7 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#096b19]"
                    >
                      Add to Cart
                    </button>
                  ) : (
                    <div className="flex items-center rounded-xl bg-[#0C831F] text-white">
                      <button
                        type="button"
                        onClick={() => setItemQty(product.id, qty - 1)}
                        className="rounded-l-xl px-4 py-2.5 text-base font-extrabold"
                      >
                        −
                      </button>
                      <span className="min-w-[2.25rem] text-center text-sm font-extrabold">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setItemQty(product.id, qty + 1)}
                        className="rounded-r-xl px-4 py-2.5 text-base font-extrabold"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <section className="space-y-3 rounded-2xl border border-[#E7ECF0] bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-[#1F1F1F]">
                  Customer Reviews ({reviews.length})
                </h2>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-700">
                  <Star aria-hidden className="inline-block align-middle" size="1.1em" fill="currentColor" /> {reviewAvg}
                </span>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setReviewBusy(true);
                  setReviewError(null);
                  try {
                    const res = await api.submitReview(
                      product.id,
                      ratingInput,
                      commentInput.trim(),
                    );
                    setReviews((prev) => [res.review, ...prev]);
                    setCommentInput("");
                  } catch (err) {
                    setReviewError(
                      err instanceof Error
                        ? err.message
                        : "Sign in to post a review",
                    );
                  } finally {
                    setReviewBusy(false);
                  }
                }}
                className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-700">
                    Rate this product:
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s} aria-label={`Rate ${s} out of 5`}
                        type="button"
                        onClick={() => setRatingInput(s)}
                        className={`text-lg ${
                          s <= ratingInput ? "text-amber-400" : "text-zinc-300"
                        }`}
                      >
                        <Star aria-hidden className="inline-block align-middle" size="1.1em" fill="currentColor" />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Write a review..."
                    className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={reviewBusy}
                    className="rounded-lg bg-[#0C831F] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                  >
                    Post Review
                  </button>
                </div>
                {reviewError && (
                  <p className="text-xs font-semibold text-red-600">
                    {reviewError}
                  </p>
                )}
              </form>

              {reviews.length > 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {reviews.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-zinc-100 bg-[#F8FAFC] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-zinc-900">
                          {r.author}
                        </span>
                        <span className="font-bold text-amber-500">
                          {Array.from({ length: r.rating }, (_, i) => <Star key={i} size={12} className="inline" fill="currentColor" />)}
                        </span>
                      </div>
                      {r.comment && (
                        <p className="mt-1 text-zinc-600">{r.comment}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {related.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-lg font-extrabold text-[#1F1F1F]">
                  Similar products
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
                  {related.map((item) => (
                    <ProductCard key={item.id} product={item} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <MobileBottomBar onOpenCart={() => setCartOpen(true)} />
      <PincodeModal open={pincodeOpen} onClose={() => setPincodeOpen(false)} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onOrderPlaced={() => setOrdersOpen(true)}
      />
      <OrdersModal
        open={ordersOpen}
        onClose={() => setOrdersOpen(false)}
        onReorder={() => {
          setOrdersOpen(false);
          setCartOpen(true);
        }}
      />
    </div>
  );
}
