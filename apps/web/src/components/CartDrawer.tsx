"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AVAILABLE_COUPONS,
  calculateBill,
  DELIVERY_FEE_PAISE,
  FREE_DELIVERY_THRESHOLD_PAISE,
  formatInr,
  type DynamicCoupon,
  type PaymentMethod,
} from "@omino/shared";
import { api } from "@/lib/api";
import { useOmino } from "./OminoProvider";

export function CartDrawer({
  open,
  onClose,
  onOrderPlaced,
}: {
  open: boolean;
  onClose: () => void;
  onOrderPlaced: (orderId: string) => void;
}) {
  const {
    home,
    cart,
    user,
    addresses,
    pincode,
    serviceability,
    couponCode,
    setCouponCode,
    tipPaise,
    setTipPaise,
    topupWallet,
    subscribePass,
    setItemQty,
    clearCart,
    requestOtp,
    verifyOtp,
    saveAddress,
    editAddress,
    placeOrder,
  } = useOmino();

  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpChannel, setOtpChannel] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [addingAddress, setAddingAddress] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrLine1, setAddrLine1] = useState("");
  const [addrLine2, setAddrLine2] = useState("");
  const [addrLandmark, setAddrLandmark] = useState("");
  const [addrPincode, setAddrPincode] = useState(pincode);
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const [deliverySlot, setDeliverySlot] = useState<string>("express");
  const [upiId, setUpiId] = useState("omino@upi");
  const [cardLast4, setCardLast4] = useState("4242");
  const [topupBusy, setTopupBusy] = useState(false);
  const [couponInput, setCouponInput] = useState(couponCode ?? "");
  const [dynamicCoupons, setDynamicCoupons] = useState<DynamicCoupon[]>([]);
  const [instructions, setInstructions] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    setAddrPincode(pincode);
  }, [pincode]);

  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      setSelectedAddressId(addresses[0].id);
    }
  }, [addresses, selectedAddressId]);

  useEffect(() => {
    if (!open) return;
    api
      .coupons()
      .then((res) => setDynamicCoupons(res.coupons))
      .catch(() => undefined);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const allCoupons = useMemo(() => {
    const seen = new Set(AVAILABLE_COUPONS.map((c) => c.code));
    const merged = [
      ...AVAILABLE_COUPONS.map((c) => ({
        code: c.code,
        label: c.label,
        description: c.description,
        minOrderPaise: c.minOrderPaise,
      })),
    ];
    for (const d of dynamicCoupons) {
      if (!seen.has(d.code)) {
        seen.add(d.code);
        merged.push({
          code: d.code,
          label: d.label,
          description: d.description,
          minOrderPaise: d.minOrderPaise,
        });
      }
    }
    return merged;
  }, [dynamicCoupons]);

  const items = cart?.items ?? [];
  const rawItemTotal = cart?.bill.itemTotalPaise ?? 0;
  const bill = useMemo(() => {
    if (items.length === 0) return null;
    const base = calculateBill(
      rawItemTotal,
      couponCode,
      tipPaise,
      Boolean(user?.hasOminoPass),
    );
    if (couponCode && base.discountPaise === 0) {
      const normalized = couponCode.trim().toUpperCase();
      const dyn = dynamicCoupons.find((d) => d.code === normalized);
      if (dyn && rawItemTotal >= dyn.minOrderPaise) {
        let extraDiscount = 0;
        let deliveryFee = base.deliveryFeePaise;
        if (dyn.discountType === "flat") {
          extraDiscount = Math.min(dyn.discountValue, dyn.maxDiscountPaise);
        } else if (dyn.discountType === "percent") {
          extraDiscount = Math.min(
            Math.round((rawItemTotal * dyn.discountValue) / 100),
            dyn.maxDiscountPaise,
          );
        } else if (dyn.discountType === "free_delivery") {
          deliveryFee = 0;
        }
        const grandTotalPaise = Math.max(
          0,
          base.itemTotalPaise +
            deliveryFee +
            base.handlingFeePaise +
            base.smallCartFeePaise +
            base.tipPaise -
            extraDiscount,
        );
        return {
          ...base,
          deliveryFeePaise: deliveryFee,
          discountPaise: extraDiscount,
          couponCode: dyn.code,
          grandTotalPaise,
        };
      }
    }
    return base;
  }, [
    items.length,
    rawItemTotal,
    couponCode,
    tipPaise,
    user?.hasOminoPass,
    dynamicCoupons,
  ]);
  const remainingForFree = Math.max(
    0,
    FREE_DELIVERY_THRESHOLD_PAISE - rawItemTotal,
  );
  const mrpSavingsPaise = items.reduce(
    (sum, i) =>
      sum + Math.max(0, i.product.mrpPaise - i.product.pricePaise) * i.quantity,
    0,
  );
  const totalSavingsPaise = mrpSavingsPaise + (bill?.discountPaise ?? 0);

  const quickAddons = useMemo(() => {
    const inCartIds = new Set(items.map((i) => i.product.id));
    const bestsellers = home?.shelves[0]?.products ?? [];
    return bestsellers
      .filter((p) => p.inStock && !inCartIds.has(p.id))
      .slice(0, 6);
  }, [home, items]);

  if (!open) return null;

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await requestOtp(phone.trim());
      setOtpChannel(res.channel ?? null);
      setOtpSent(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      await verifyOtp(phone.trim(), otp.trim());
      setOtpSent(false);
      setOtp("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Invalid OTP");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    setAddrBusy(true);
    setAddrError(null);
    const payload = {
      label: addrLabel.trim() || "Home",
      line1: addrLine1.trim(),
      line2: addrLine2.trim(),
      landmark: addrLandmark.trim(),
      pincode: addrPincode.trim(),
      city: serviceability?.city ?? "Bengaluru",
    };
    try {
      const saved = editingAddressId
        ? await editAddress(editingAddressId, payload)
        : await saveAddress(payload);
      setSelectedAddressId(saved.id);
      setAddingAddress(false);
      setEditingAddressId(null);
      setAddrLine1("");
      setAddrLine2("");
      setAddrLandmark("");
    } catch (err) {
      setAddrError(
        err instanceof Error ? err.message : "Could not save address",
      );
    } finally {
      setAddrBusy(false);
    }
  }

  async function loadRazorpayScript(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return true;
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }

  async function handlePlaceOrder() {
    if (!selectedAddressId) {
      setCheckoutError("Please select or add a delivery address");
      return;
    }
    setCheckoutBusy(true);
    setCheckoutError(null);
    try {
      if (paymentMethod === "razorpay" && bill) {
        const gwOrder = await api.createPaymentOrder(bill.grandTotalPaise);
        const loaded = await loadRazorpayScript();
        const Rzp = (
          window as unknown as {
            Razorpay?: new (opts: Record<string, unknown>) => {
              open: () => void;
            };
          }
        ).Razorpay;
        if (!loaded || !Rzp) {
          throw new Error("Could not load Razorpay Checkout");
        }
        await new Promise<void>((resolve, reject) => {
          const instance = new Rzp({
            key: gwOrder.keyId,
            amount: gwOrder.amount,
            currency: gwOrder.currency,
            name: "OMINO",
            description: "10-Minute Express Order",
            order_id: gwOrder.id,
            prefill: {
              contact: user?.phone ? `+91${user.phone}` : undefined,
              name: user?.name ?? undefined,
            },
            theme: { color: "#0C831F" },
            handler: async (resp: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              try {
                const order = await placeOrder({
                  addressId: selectedAddressId,
                  paymentMethod: "razorpay",
                  couponCode: bill.couponCode ?? undefined,
                  tipPaise,
                  gatewayOrderId: resp.razorpay_order_id,
                  gatewayPaymentId: resp.razorpay_payment_id,
                  gatewaySignature: resp.razorpay_signature,
                });
                setCouponCode(null);
                setTipPaise(0);
                onClose();
                onOrderPlaced(order.id);
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () =>
                reject(new Error("Payment was cancelled before completion")),
            },
          });
          instance.open();
        });
        return;
      }

      const order = await placeOrder({
        addressId: selectedAddressId,
        paymentMethod,
        couponCode: bill?.couponCode ?? undefined,
        tipPaise,
      });
      setCouponCode(null);
      setTipPaise(0);
      onClose();
      onOrderPlaced(order.id);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Could not place order",
      );
    } finally {
      setCheckoutBusy(false);
    }
  }

  return (
    <div className="omino-backdrop-in fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]">
      <div className="omino-slide-right flex h-full w-full max-w-[420px] flex-col bg-[#F5F7FD] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-[#1F1F1F]">My Cart</h2>
            {user && (
              <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-extrabold text-[#0C831F]">
                {user.hasOminoPass ? "✨ PASS · " : ""}
                {formatInr(user.walletBalancePaise)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 hover:text-red-600"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2 py-1 text-sm font-bold text-zinc-600 hover:bg-zinc-100"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
          {items.length === 0 ? (
            <div className="space-y-3">
              <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-8 text-center shadow-sm">
                <div className="text-5xl">🛒</div>
                <h3 className="mt-3 text-base font-bold text-zinc-900">
                  You don&apos;t have any items in your cart
                </h3>
                <p className="mt-1 text-xs text-zinc-500">
                  Your favourite items are just a click away.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-4 rounded-xl bg-[#0C831F] px-5 py-2.5 text-xs font-extrabold text-white"
                >
                  Start Shopping
                </button>
              </div>

              {quickAddons.length > 0 && (
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                    Popular right now
                  </h4>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {quickAddons.slice(0, 4).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setItemQty(p.id, 1)}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 p-2 text-left transition hover:border-[#0C831F]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="text-xl">{p.emoji}</span>
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-bold text-zinc-900">
                              {p.name}
                            </div>
                            <div className="text-[10px] text-zinc-500">
                              {formatInr(p.pricePaise)}
                            </div>
                          </div>
                        </div>
                        <span className="rounded border border-[#0C831F] bg-[#F7FFF9] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0C831F]">
                          +
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF8EE] text-lg">
                  ⏱️
                </div>
                <div className="flex-1">
                  <div className="text-sm font-extrabold text-[#1F1F1F]">
                    {serviceability?.serviceable
                      ? `Delivery in ${serviceability.etaMinutes} minutes`
                      : "Delivery in 10 minutes"}
                  </div>
                  <div className="text-xs text-[#666666]">
                    Shipment of {cart?.itemCount ?? 0} item
                    {cart?.itemCount === 1 ? "" : "s"} ·{" "}
                    {home?.storeName ?? "OMINO Hub"}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#C6E9CE] bg-[#F1FBF3] px-4 py-3 text-xs font-medium text-[#0C831F]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    {remainingForFree > 0 ? (
                      <>
                        Add items worth{" "}
                        <span className="font-extrabold">
                          {formatInr(remainingForFree)}
                        </span>{" "}
                        more for{" "}
                        <span className="font-extrabold">FREE delivery</span>
                      </>
                    ) : (
                      <>🎉 Yay! You get FREE delivery on this order</>
                    )}
                  </div>
                  {totalSavingsPaise > 0 && (
                    <span className="shrink-0 rounded-full bg-[#0C831F] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      Saving {formatInr(totalSavingsPaise)}
                    </span>
                  )}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D1FAE5]">
                  <div
                    className="h-full rounded-full bg-[#0C831F] transition-all duration-500 ease-out"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((bill?.itemTotalPaise ?? 0) /
                            FREE_DELIVERY_THRESHOLD_PAISE) *
                            100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="divide-y divide-zinc-100 rounded-2xl bg-white shadow-sm">
                {items.map(({ product, quantity, lineTotalPaise }) => (
                  <div
                    key={product.id}
                    className="flex items-center gap-3 p-3.5"
                  >
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-zinc-100 text-2xl"
                      style={{ backgroundColor: product.tint }}
                    >
                      {product.emoji}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[#1F1F1F]">
                        {product.name}
                      </p>
                      <p className="text-xs text-[#666666]">{product.unit}</p>
                      <p className="mt-0.5 text-xs font-bold text-[#1F1F1F]">
                        {formatInr(lineTotalPaise)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="flex items-center rounded-lg bg-[#0C831F] text-white">
                        <button
                          type="button"
                          onClick={() => setItemQty(product.id, quantity - 1)}
                          className="rounded-l-lg px-2.5 py-1.5 text-xs font-extrabold hover:bg-[#096b19]"
                        >
                          −
                        </button>
                        <span className="min-w-[1.25rem] text-center text-xs font-extrabold">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setItemQty(product.id, quantity + 1)}
                          className="rounded-r-md px-2.5 py-1.5 text-xs font-extrabold hover:bg-[#096b19]"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setItemQty(product.id, 0)}
                        aria-label={`Remove ${product.name}`}
                        className="rounded-lg px-1.5 py-1 text-xs text-zinc-400 hover:bg-red-50 hover:text-red-500"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {quickAddons.length > 0 && (
                <div className="rounded-2xl bg-white p-3.5 shadow-sm">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                    Before you checkout
                  </h3>
                  <div className="mt-2.5 flex gap-2.5 overflow-x-auto pb-1">
                    {quickAddons.map((p) => (
                      <div
                        key={p.id}
                        className="flex w-28 shrink-0 flex-col justify-between rounded-xl border border-zinc-200 p-2"
                      >
                        <div>
                          <div
                            className="flex h-14 items-center justify-center rounded-lg text-2xl"
                            style={{ backgroundColor: p.tint }}
                          >
                            {p.emoji}
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11px] font-semibold text-zinc-900">
                            {p.name}
                          </p>
                          <p className="text-[10px] text-zinc-500">{p.unit}</p>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-xs font-bold text-zinc-900">
                            {formatInr(p.pricePaise)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setItemQty(p.id, 1)}
                            className="rounded border border-[#0C831F] bg-[#F7FFF9] px-2 py-0.5 text-[10px] font-extrabold text-[#0C831F]"
                          >
                            ADD
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {bill && (
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                      Coupons &amp; Offers
                    </h3>
                    {bill.couponCode && (
                      <button
                        type="button"
                        onClick={() => {
                          setCouponCode(null);
                          setCouponInput("");
                        }}
                        className="text-[11px] font-bold text-red-600 hover:underline"
                      >
                        Remove {bill.couponCode}
                      </button>
                    )}
                  </div>

                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) =>
                        setCouponInput(e.target.value.toUpperCase())
                      }
                      placeholder="Enter code (e.g. OMINO50)"
                      className="flex-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold uppercase focus:border-[#0C831F] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setCouponCode(couponInput.trim() || null)}
                      className="rounded-xl bg-[#0C831F] px-3.5 py-1.5 text-xs font-extrabold text-white"
                    >
                      Apply
                    </button>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {allCoupons.map((c) => {
                      const eligible = rawItemTotal >= c.minOrderPaise;
                      const applied = bill.couponCode === c.code;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          disabled={!eligible}
                          onClick={() => {
                            setCouponCode(applied ? null : c.code);
                            setCouponInput(applied ? "" : c.code);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                            applied
                              ? "border-[#0C831F] bg-[#F1FBF3]"
                              : eligible
                                ? "border-zinc-200 hover:border-[#0C831F]/40"
                                : "border-zinc-100 bg-zinc-50 opacity-55"
                          }`}
                        >
                          <div>
                            <div className="font-extrabold text-zinc-900">
                              {c.code} · {c.label}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {c.description}
                            </div>
                          </div>
                          <span className="text-[11px] font-extrabold text-[#0C831F]">
                            {applied ? "APPLIED" : eligible ? "APPLY" : "LOCKED"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                  Tip your delivery partner
                </h3>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  100% of your tip goes directly to your OMINO rider.
                </p>
                <div className="mt-2.5 flex gap-2">
                  {[1000, 2000, 3000, 5000].map((amt) => {
                    const active = tipPaise === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTipPaise(active ? 0 : amt)}
                        className={`flex-1 rounded-xl border py-1.5 text-xs font-bold transition ${
                          active
                            ? "border-[#0C831F] bg-[#F1FBF3] text-[#0C831F]"
                            : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                        }`}
                      >
                        {formatInr(amt)}
                      </button>
                    );
                  })}
                </div>

                <h4 className="mt-3.5 text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                  Delivery slot
                </h4>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {[
                    { id: "express", label: "⚡ 10 mins" },
                    { id: "evening", label: "🕒 6–7 PM" },
                    { id: "morning", label: "🌅 Tom. 8 AM" },
                  ].map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setDeliverySlot(slot.id)}
                      className={`rounded-xl border py-1.5 text-[11px] font-bold transition ${
                        deliverySlot === slot.id
                          ? "border-[#0C831F] bg-[#F1FBF3] text-[#0C831F]"
                          : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>

                <h4 className="mt-3.5 text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                  Delivery instructions
                </h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    "Leave at door",
                    "Don't ring bell",
                    "Call on arrival",
                  ].map((note) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() =>
                        setInstructions(instructions === note ? "" : note)
                      }
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                        instructions === note
                          ? "border-[#0C831F] bg-[#F1FBF3] text-[#0C831F]"
                          : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                      }`}
                    >
                      {note}
                    </button>
                  ))}
                </div>
              </div>

              {bill && (
                <div className="rounded-2xl bg-white p-4 text-xs shadow-sm">
                  <h3 className="text-sm font-extrabold text-[#1F1F1F]">
                    Bill details
                  </h3>
                  <div className="mt-2.5 space-y-2 text-[#444444]">
                    <div className="flex justify-between">
                      <span>Items total</span>
                      <span className="font-semibold text-[#1F1F1F]">
                        {formatInr(bill.itemTotalPaise)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery charge</span>
                      <span className="font-semibold text-[#1F1F1F]">
                        {bill.deliveryFeePaise === 0 ? (
                          <span>
                            <span className="mr-1.5 text-zinc-400 line-through">
                              {formatInr(DELIVERY_FEE_PAISE)}
                            </span>
                            <span className="font-extrabold text-[#2563EB]">
                              FREE
                            </span>
                          </span>
                        ) : (
                          formatInr(bill.deliveryFeePaise)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Handling charge</span>
                      <span className="font-semibold text-[#1F1F1F]">
                        {formatInr(bill.handlingFeePaise)}
                      </span>
                    </div>
                    {bill.smallCartFeePaise > 0 && (
                      <div className="flex justify-between">
                        <span>Small cart charge</span>
                        <span className="font-semibold text-[#1F1F1F]">
                          {formatInr(bill.smallCartFeePaise)}
                        </span>
                      </div>
                    )}
                    {bill.tipPaise > 0 && (
                      <div className="flex justify-between">
                        <span>Rider tip</span>
                        <span className="font-semibold text-[#1F1F1F]">
                          {formatInr(bill.tipPaise)}
                        </span>
                      </div>
                    )}
                    {bill.discountPaise > 0 && (
                      <div className="flex justify-between text-[#0C831F]">
                        <span>Coupon ({bill.couponCode})</span>
                        <span className="font-extrabold">
                          −{formatInr(bill.discountPaise)}
                        </span>
                      </div>
                    )}
                    {bill.cashbackPaise > 0 && (
                      <div className="flex justify-between text-[#0C831F]">
                        <span>OMINO Pass 5% cashback</span>
                        <span className="font-extrabold">
                          +{formatInr(bill.cashbackPaise)} to Wallet
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-zinc-100 pt-2.5 text-sm font-extrabold text-[#1F1F1F]">
                      <span>Grand total</span>
                      <span>{formatInr(bill.grandTotalPaise)}</span>
                    </div>
                  </div>
                </div>
              )}

              {user && !user.hasOminoPass && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs">
                  <div>
                    <div className="font-extrabold text-amber-950">
                      ✨ OMINO Pass · ₹99
                    </div>
                    <div className="text-[11px] text-amber-800">
                      ₹0 delivery &amp; handling + 5% Wallet cashback
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => subscribePass().catch(() => undefined)}
                    className="shrink-0 rounded-xl bg-amber-900 px-3 py-1.5 text-[11px] font-extrabold text-white"
                  >
                    Activate
                  </button>
                </div>
              )}

              {!user ? (
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-extrabold text-[#1F1F1F]">
                    Login to proceed
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Enter your 10-digit Indian mobile number to verify via OTP.
                  </p>

                  {!otpSent ? (
                    <form onSubmit={handleSendOtp} className="mt-3 flex gap-2">
                      <input
                        type="tel"
                        maxLength={10}
                        value={phone}
                        onChange={(e) =>
                          setPhone(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="9876543210"
                        className="flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:border-[#0C831F] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={authBusy || phone.length !== 10}
                        className="rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#096b19] disabled:opacity-50"
                      >
                        {authBusy ? "Sending..." : "Continue"}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="mt-3 space-y-2">
                      {otpChannel && otpChannel !== "unconfigured" && (
                        <p className="text-[11px] font-semibold text-[#0C831F]">
                          Verification code sent via{" "}
                          {otpChannel === "whatsapp" ? "WhatsApp" : "SMS"}.
                        </p>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={6}
                          value={otp}
                          onChange={(e) =>
                            setOtp(e.target.value.replace(/\D/g, ""))
                          }
                          placeholder="6-digit OTP"
                          className="flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:border-[#0C831F] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={authBusy || otp.length !== 6}
                          className="rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#096b19] disabled:opacity-50"
                        >
                          {authBusy ? "Verifying..." : "Verify"}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOtpSent(false)}
                        className="text-xs font-medium text-zinc-500 hover:underline"
                      >
                        Change number
                      </button>
                    </form>
                  )}
                  {authError && (
                    <p className="mt-2 text-xs font-medium text-red-600">
                      {authError}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#1F1F1F]">
                      Delivering to
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingAddress((v) => !v);
                        setEditingAddressId(null);
                        setAddrLabel("Home");
                        setAddrLine1("");
                        setAddrLine2("");
                        setAddrLandmark("");
                        setAddrPincode(pincode);
                      }}
                      className="text-xs font-extrabold text-[#0C831F] hover:underline"
                    >
                      {addingAddress ? "Cancel" : "+ Add new"}
                    </button>
                  </div>

                  {addingAddress || addresses.length === 0 ? (
                    <form onSubmit={handleSaveAddress} className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={addrLabel}
                          onChange={(e) => setAddrLabel(e.target.value)}
                          placeholder="Label (Home/Work)"
                          className="rounded-xl border border-zinc-300 px-3 py-2 text-xs focus:border-[#0C831F] focus:outline-none"
                        />
                        <input
                          type="text"
                          maxLength={6}
                          value={addrPincode}
                          onChange={(e) =>
                            setAddrPincode(e.target.value.replace(/\D/g, ""))
                          }
                          placeholder="Pincode (560034)"
                          className="rounded-xl border border-zinc-300 px-3 py-2 text-xs focus:border-[#0C831F] focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        value={addrLine1}
                        onChange={(e) => setAddrLine1(e.target.value)}
                        placeholder="Flat / House no. / Building"
                        className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs focus:border-[#0C831F] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={addrLine2}
                        onChange={(e) => setAddrLine2(e.target.value)}
                        placeholder="Street / Area (optional)"
                        className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs focus:border-[#0C831F] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={addrLandmark}
                        onChange={(e) => setAddrLandmark(e.target.value)}
                        placeholder="Landmark (optional)"
                        className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs focus:border-[#0C831F] focus:outline-none"
                      />
                      {addrError && (
                        <p className="text-xs font-medium text-red-600">
                          {addrError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={addrBusy}
                        className="w-full rounded-xl bg-zinc-900 py-2 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
                      >
                        {addrBusy ? "Saving..." : "Save address"}
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-2">
                      {addresses.map((addr) => (
                        <div
                          key={addr.id}
                          className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                            selectedAddressId === addr.id
                              ? "border-[#0C831F] bg-[#F7FFF9]"
                              : "border-zinc-200 hover:bg-zinc-50"
                          }`}
                        >
                          <label className="flex flex-1 cursor-pointer items-start gap-2.5">
                            <input
                              type="radio"
                              name="address"
                              checked={selectedAddressId === addr.id}
                              onChange={() => setSelectedAddressId(addr.id)}
                              className="mt-0.5 accent-[#0C831F]"
                            />
                            <div>
                              <div className="font-bold text-zinc-900">
                                {addr.label} · {addr.pincode}
                              </div>
                              <div className="text-zinc-600">
                                {addr.line1}
                                {addr.line2 ? `, ${addr.line2}` : ""}
                                {addr.landmark ? ` (${addr.landmark})` : ""}
                              </div>
                            </div>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAddressId(addr.id);
                              setAddingAddress(true);
                              setAddrLabel(addr.label);
                              setAddrLine1(addr.line1);
                              setAddrLine2(addr.line2);
                              setAddrLandmark(addr.landmark);
                              setAddrPincode(addr.pincode);
                            }}
                            className="shrink-0 font-bold text-[#0C831F] hover:underline"
                          >
                            Edit
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2">
                    <h4 className="text-xs font-extrabold text-[#1F1F1F]">
                      Select Payment Method
                    </h4>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "razorpay", label: "Online Pay (Razorpay)" },
                          { id: "upi", label: "UPI Instant / QR" },
                          {
                            id: "wallet",
                            label: `Wallet (${formatInr(user.walletBalancePaise)})`,
                          },
                          { id: "card", label: "Card" },
                          { id: "cod", label: "Cash on Delivery" },
                        ] as const
                      ).map((method) => (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setPaymentMethod(method.id)}
                          className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            paymentMethod === method.id
                              ? "border-[#0C831F] bg-[#F7FFF9] text-[#0C831F]"
                              : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >
                          {method.label}
                        </button>
                      ))}
                    </div>

                    {paymentMethod === "upi" && bill && (
                      <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-zinc-200 bg-[#F8FAFC] p-3 text-xs">
                        <UpiQrMatrix
                          seed={`omino:${bill.grandTotalPaise}:${upiId}`}
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="font-extrabold text-zinc-900">
                            Scan or pay via UPI
                          </div>
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="yourname@upi"
                            className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold focus:border-[#0C831F] focus:outline-none"
                          />
                          <div className="text-[10px] text-zinc-500">
                            Instant zero-fee settlement to OMINO
                          </div>
                        </div>
                      </div>
                    )}

                    {paymentMethod === "wallet" && bill && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-[#F8FAFC] p-3 text-xs">
                        <div>
                          <div className="font-extrabold text-zinc-900">
                            Balance: {formatInr(user.walletBalancePaise)}
                          </div>
                          {user.walletBalancePaise < bill.grandTotalPaise ? (
                            <div className="text-[11px] font-semibold text-amber-700">
                              Need{" "}
                              {formatInr(
                                bill.grandTotalPaise - user.walletBalancePaise,
                              )}{" "}
                              more
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#0C831F]">
                              Ready to pay instantly
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={topupBusy}
                          onClick={async () => {
                            setTopupBusy(true);
                            setCheckoutError(null);
                            try {
                              const gwOrder = await api.createPaymentOrder(50000, undefined, "wallet");
                              const loaded = await loadRazorpayScript();
                              const Rzp = (window as unknown as {
                                Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
                              }).Razorpay;
                              if (!loaded || !Rzp) throw new Error("Could not load Razorpay Checkout");
                              await new Promise<void>((resolve, reject) => {
                                const instance = new Rzp({
                                  key: gwOrder.keyId, amount: gwOrder.amount, currency: gwOrder.currency,
                                  name: "OMINO", description: "OMINO Wallet Top-up", order_id: gwOrder.id,
                                  prefill: { contact: user?.phone ? `+91${user.phone}` : undefined, name: user?.name ?? undefined },
                                  theme: { color: "#0C831F" },
                                  handler: async (payment: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
                                    try { await topupWallet(payment); resolve(); } catch (error) { reject(error); }
                                  },
                                  modal: { ondismiss: () => reject(new Error("Payment was cancelled")) },
                                });
                                instance.open();
                              });
                            } catch (error) {
                              setCheckoutError(error instanceof Error ? error.message : "Wallet top-up failed");
                            } finally {
                              setTopupBusy(false);
                            }
                          }}
                          className="rounded-lg bg-[#0C831F] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
                        >
                          {topupBusy ? "Adding..." : "+ ₹500"}
                        </button>
                      </div>
                    )}

                    {paymentMethod === "card" && (
                      <div className="mt-2.5 space-y-2 rounded-xl border border-zinc-200 bg-[#F8FAFC] p-3 text-xs">
                        <div className="font-extrabold text-zinc-900">
                          Saved / Test Card
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            maxLength={4}
                            value={cardLast4}
                            onChange={(e) =>
                              setCardLast4(e.target.value.replace(/\D/g, ""))
                            }
                            placeholder="Last 4"
                            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            defaultValue="12/29"
                            placeholder="MM/YY"
                            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                          />
                          <input
                            type="password"
                            defaultValue="123"
                            maxLength={3}
                            placeholder="CVV"
                            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {checkoutError && (
                    <p className="text-xs font-medium text-red-600">
                      {checkoutError}
                    </p>
                  )}
                </div>
              )}

              <div className="rounded-2xl bg-white p-3.5 text-[11px] leading-relaxed text-zinc-500 shadow-sm">
                <span className="font-bold text-zinc-700">
                  Cancellation Policy:
                </span>{" "}
                Orders cannot be cancelled once packed for delivery. In case of
                unexpected delays, a refund will be provided.
              </div>
            </>
          )}
        </div>

        {items.length > 0 && user && bill && (
          <div className="border-t border-zinc-200 bg-white p-3.5">
            <button
              type="button"
              disabled={checkoutBusy || !selectedAddressId}
              onClick={handlePlaceOrder}
              className="flex w-full items-center justify-between rounded-xl bg-[#0C831F] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#096b19] disabled:opacity-50"
            >
              <div className="text-left">
                <div>{formatInr(bill.grandTotalPaise)}</div>
                <div className="text-[10px] font-semibold text-white/80">
                  {totalSavingsPaise > 0
                    ? `TOTAL · SAVING ${formatInr(totalSavingsPaise)}`
                    : "TOTAL"}
                </div>
              </div>
              <span>{checkoutBusy ? "Placing Order..." : "Place Order →"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function UpiQrMatrix({ seed }: { seed: string }) {
  const size = 9;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: boolean[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const isCorner =
        (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
      if (isCorner) {
        cells.push(
          r === 0 ||
            c === 0 ||
            r === size - 1 ||
            c === size - 1 ||
            r === 2 ||
            c === 2 ||
            r === size - 3 ||
            c === size - 3,
        );
      } else {
        cells.push(((hash >> ((r * size + c) % 24)) & 1) === 1);
      }
    }
  }
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="h-14 w-14 shrink-0 rounded-lg border border-zinc-200 bg-white p-1"
      aria-label="UPI QR Code"
    >
      {cells.map((on, idx) =>
        on ? (
          <rect
            key={idx}
            x={idx % size}
            y={Math.floor(idx / size)}
            width={1}
            height={1}
            fill="#14181F"
          />
        ) : null,
      )}
    </svg>
  );
}
