"use client";

import { BadgeCheck, Heart, Snowflake, Star, Zap } from "lucide-react";
import { Artwork, imageSource } from "@/components/Artwork";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  discountPercent,
  formatInr,
  type Product,
  type ProductReview,
} from "@omino/shared";
import { api } from "@/lib/api";
import { useOmino } from "./OminoProvider";

export function ProductModal({
  product,
  onClose,
  onSelectProduct,
}: {
  product: Product | null;
  onClose: () => void;
  onSelectProduct?: (product: Product) => void;
}) {
  const { getQty, setItemQty, isFavorite, toggleFavorite } = useOmino();
  const [related, setRelated] = useState<Product[]>([]);
  const [variants, setVariants] = useState<Product["variants"]>(undefined);
  const [imgFailed, setImgFailed] = useState(false);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewAvg, setReviewAvg] = useState(4.8);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setReviewError(null);
    if (!product) {
      setRelated([]);
      setVariants(undefined);
      setReviews([]);
      return;
    }
    let active = true;
    api
      .product(product.id)
      .then((res) => {
        if (active) setVariants(res.product.variants);
      })
      .catch(() => undefined);
    api
      .productReviews(product.id)
      .then((res) => {
        if (!active) return;
        setReviews(res.reviews);
        setReviewAvg(res.averageRating);
      })
      .catch(() => undefined);
    api
      .categoryProducts(product.categoryId)
      .then((res) => {
        if (!active) return;
        setRelated(
          res.products
            .filter((p) => p.id !== product.id)
            .slice(0, 4),
        );
      })
      .catch(() => {
        if (active) setRelated([]);
      });
    return () => {
      active = false;
    };
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [product, onClose]);

  if (!product) return null;

  const qty = getQty(product.id);
  const fav = isFavorite(product.id);
  const discount = discountPercent(product.pricePaise, product.mrpPaise);

  return (
    <div className="omino-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div className="omino-modal-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div
          className="relative flex h-56 items-center justify-center text-7xl"
          style={{
            background: `radial-gradient(circle at 50% 40%, #ffffffcc 0%, ${product.tint} 80%)`,
          }}
        >
          {discount > 0 && (
            <span className="absolute left-4 top-4 rounded-md bg-[#2563EB] px-2 py-0.5 text-xs font-extrabold text-white">
              {discount}% OFF
            </span>
          )}
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleFavorite(product.id)}
              className="rounded-full bg-white/90 px-2.5 py-1 text-sm shadow-sm hover:bg-white"
            >
              <span className={fav ? "text-rose-500" : "text-zinc-500"}>
                <Heart size={18} fill={fav ? "currentColor" : "none"} />
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/90 px-2.5 py-1 text-sm font-bold text-zinc-700 shadow-sm hover:bg-white"
            >
              ✕
            </button>
          </div>
          {product.imageUrl && !imgFailed ? (
            <img
              src={imageSource(product.imageUrl)}
              alt={product.name}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-contain p-4"
            />
          ) : (
            <span role="img" aria-label={product.name} className="drop-shadow-md">
              <Artwork item={product} size={96} fallbackOnly />
            </span>
          )}
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#0C831F]">
              {product.categoryName} · 10 mins
            </div>
            <Link
              href={`/product?id=${encodeURIComponent(product.id)}`}
              onClick={onClose}
              className="text-xs font-bold text-[#0C831F] hover:underline"
            >
              Full details →
            </Link>
          </div>
          <h2 className="mt-1 text-xl font-extrabold text-[#1F1F1F]">
            {product.name}
          </h2>
          <p className="text-sm text-zinc-500">
            {product.brand} · {product.unit}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">
            {product.description}
          </p>

          {variants && variants.length > 1 && (
            <div className="mt-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
                Select pack / option
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {variants.map((v) => {
                  const active = v.id === product.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        if (active) return;
                        api
                          .product(v.id)
                          .then((res) => onSelectProduct?.(res.product))
                          .catch(() => undefined);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? "border-[#0C831F] bg-[#ECFDF3] text-[#0C831F]"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-[#0C831F]/40"
                      }`}
                    >
                      {v.unit} · {formatInr(v.pricePaise)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] font-bold text-[#14181F]">
            <div className="rounded-xl border border-[#E7ECF0] bg-[#F8FAFC] px-2 py-2">
              <Snowflake aria-hidden className="inline-block align-middle" size="1.1em" /> Cold-Chain
            </div>
            <div className="rounded-xl border border-[#E7ECF0] bg-[#F8FAFC] px-2 py-2">
              <Zap aria-hidden className="inline-block align-middle" size="1.1em" /> 10-Min Dispatch
            </div>
            <div className="rounded-xl border border-[#E7ECF0] bg-[#F8FAFC] px-2 py-2">
              <BadgeCheck aria-hidden className="inline-block align-middle" size="1.1em" /> Quality Checked
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
            <div>
              <div className="text-lg font-extrabold text-[#1F1F1F]">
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
                className="rounded-xl bg-[#0C831F] px-6 py-2.5 text-sm font-extrabold text-white hover:bg-[#096b19]"
              >
                Add to Cart
              </button>
            ) : (
              <div className="flex items-center rounded-xl bg-[#0C831F] text-white">
                <button
                  type="button"
                  onClick={() => setItemQty(product.id, qty - 1)}
                  className="rounded-l-xl px-4 py-2 text-sm font-extrabold hover:bg-[#096b19]"
                >
                  −
                </button>
                <span className="min-w-[2rem] text-center text-sm font-extrabold">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setItemQty(product.id, qty + 1)}
                  className="rounded-r-xl px-4 py-2 text-sm font-extrabold hover:bg-[#096b19]"
                >
                  +
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 border-t border-zinc-100 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                Customer Reviews ({reviews.length})
              </h3>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-700">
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
              className="mt-2.5 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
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
                      className={`text-base ${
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
                  placeholder="Share freshness or quality feedback..."
                  className="flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={reviewBusy}
                  className="rounded-lg bg-[#0C831F] px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
                >
                  Post
                </button>
              </div>
              {reviewError && (
                <p className="text-[11px] font-semibold text-red-600">
                  {reviewError}
                </p>
              )}
            </form>

            {reviews.length > 0 && (
              <div className="mt-2.5 max-h-36 space-y-2 overflow-y-auto">
                {reviews.slice(0, 5).map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-zinc-100 bg-white px-3 py-2 text-xs"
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
                      <p className="mt-0.5 text-zinc-600">{r.comment}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {related.length > 0 && (
            <div className="mt-6 border-t border-zinc-100 pt-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                Similar products
              </h3>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {related.map((item) => {
                  const relQty = getQty(item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 p-2 transition hover:border-[#0C831F]/40 hover:bg-zinc-50"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProduct?.(item)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl"
                          style={{ backgroundColor: item.tint }}
                        >
                          <Artwork item={item} size={32} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-zinc-900">
                            {item.name}
                          </div>
                          <div className="text-[11px] font-bold text-[#0C831F]">
                            {formatInr(item.pricePaise)}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemQty(item.id, relQty + 1)}
                        className="shrink-0 rounded-lg border border-[#0C831F] bg-[#ECFDF3] px-2 py-1 text-[11px] font-extrabold text-[#0C831F] hover:bg-[#0C831F] hover:text-white"
                      >
                        {relQty > 0 ? `+ (${relQty})` : "+"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
