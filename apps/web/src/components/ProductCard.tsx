"use client";

import { useState } from "react";
import { discountPercent, formatInr, type Product } from "@omino/shared";
import { API_URL } from "@/lib/api";
import { useOmino } from "./OminoProvider";

type Props = {
  product: Product;
  onSelect?: (product: Product) => void;
  className?: string;
};

export function ProductCard({ product, onSelect, className = "" }: Props) {
  const { getQty, setItemQty, isFavorite, toggleFavorite } = useOmino();
  const [imgFailed, setImgFailed] = useState(false);
  const qty = getQty(product.id);
  const fav = isFavorite(product.id);
  const discount = discountPercent(product.pricePaise, product.mrpPaise);

  return (
    <div
      className={`group relative flex flex-col justify-between rounded-2xl border border-[#EAECEF] bg-white p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0C831F]/35 hover:shadow-[0_10px_28px_rgba(12,131,31,0.08)] ${className}`}
    >
      {discount > 0 && (
        <span className="absolute left-3 top-0 z-10 rounded-b-md bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white shadow-sm">
          {discount}% OFF
        </span>
      )}

      <button
        type="button"
        onClick={() => toggleFavorite(product.id)}
        aria-label={fav ? `Remove ${product.name} from saved` : `Save ${product.name}`}
        className="absolute right-3 top-3 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/85 text-sm shadow-sm backdrop-blur-sm transition hover:scale-110"
      >
        <span className={fav ? "text-rose-500" : "text-zinc-400"}>
          {fav ? "♥" : "♡"}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onSelect?.(product)}
        className="text-left focus:outline-none"
      >
        <div
          className="relative flex h-34 w-full items-center justify-center overflow-hidden rounded-xl border border-black/[0.04]"
          style={{
            background: `radial-gradient(circle at 50% 35%, #ffffffaa 0%, ${product.tint} 75%)`,
          }}
        >
          {product.imageUrl && !imgFailed ? (
            <img
              src={`${API_URL}${product.imageUrl}`}
              alt={product.name}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
            />
          ) : (
            <>
              <span
                role="img"
                aria-label={product.name}
                className="text-5xl drop-shadow-sm transition-transform duration-300 ease-out group-hover:scale-110"
              >
                {product.emoji}
              </span>
              <span className="absolute bottom-1.5 left-1.5 rounded-md bg-white/90 px-1.5 py-0.5 text-[9px] font-bold text-zinc-600 shadow-xs">
                {product.brand}
              </span>
            </>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-1">
          <div className="inline-flex items-center gap-1 rounded-md bg-[#F4F6F9] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#363636]">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#0C831F]" />
            <span>10 MINS</span>
          </div>
          {product.inStock && product.stock <= 5 && (
            <span className="text-[10px] font-bold text-amber-600">
              Only {product.stock} left
            </span>
          )}
        </div>

        <h3 className="mt-1.5 line-clamp-2 min-h-[2.25rem] text-[13px] font-semibold leading-[1.3] text-[#1F1F1F]">
          {product.name}
        </h3>
        <p className="mt-0.5 text-xs text-[#6B7280]">{product.unit}</p>
      </button>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="leading-tight">
          <div className="text-[14px] font-extrabold text-[#1F1F1F]">
            {formatInr(product.pricePaise)}
          </div>
          {product.mrpPaise > product.pricePaise && (
            <div className="text-[11px] text-[#9CA3AF] line-through">
              {formatInr(product.mrpPaise)}
            </div>
          )}
        </div>

        {!product.inStock ? (
          <span className="rounded-lg border border-zinc-200 bg-zinc-100 px-2 py-1.5 text-[10px] font-bold uppercase text-zinc-500">
            Out of stock
          </span>
        ) : qty === 0 ? (
          <button
            type="button"
            onClick={() => setItemQty(product.id, 1)}
            className="rounded-lg border border-[#0C831F] bg-[#F4FBF5] px-4 py-1.5 text-xs font-extrabold text-[#0C831F] transition-all duration-150 hover:bg-[#0C831F] hover:text-white active:scale-95"
          >
            ADD
          </button>
        ) : (
          <div
            key={qty}
            className="omino-pop flex items-center rounded-lg bg-[#0C831F] text-white shadow-sm"
          >
            <button
              type="button"
              onClick={() => setItemQty(product.id, qty - 1)}
              aria-label={`Decrease ${product.name}`}
              className="rounded-l-lg px-2.5 py-1.5 text-xs font-extrabold transition hover:bg-[#096b19] active:scale-90"
            >
              −
            </button>
            <span className="min-w-[1.25rem] text-center text-xs font-extrabold">
              {qty}
            </span>
            <button
              type="button"
              onClick={() => setItemQty(product.id, qty + 1)}
              aria-label={`Increase ${product.name}`}
              className="rounded-r-lg px-2.5 py-1.5 text-xs font-extrabold transition hover:bg-[#096b19] active:scale-90"
            >
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
