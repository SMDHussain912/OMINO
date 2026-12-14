"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatInr, type OrderStatus } from "@omino/shared";
import { CartDrawer } from "@/components/CartDrawer";
import { LiveOrderTracker } from "@/components/LiveOrderTracker";
import { MobileBottomBar } from "@/components/MobileBottomBar";
import { useOmino } from "@/components/OminoProvider";
import { PincodeModal } from "@/components/PincodeModal";
import { WebHeader } from "@/components/WebHeader";

const STATUS_STEPS: { id: OrderStatus; label: string }[] = [
  { id: "placed", label: "Order placed" },
  { id: "packing", label: "Packing crate" },
  { id: "out_for_delivery", label: "Out for delivery" },
  { id: "delivered", label: "Delivered" },
];

export default function OrdersPage() {
  const {
    user,
    orders,
    addresses,
    logout,
    updateProfile,
    topupWallet,
    subscribePass,
    saveAddress,
    removeAddress,
    cancelOrder,
    reorder,
    refreshOrders,
    requestOtp,
    verifyOtp,
  } = useOmino();

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(user?.name ?? "");
  const [addingAddr, setAddingAddr] = useState(false);
  const [addrLine1, setAddrLine1] = useState("");
  const [addrPin, setAddrPin] = useState("560034");
  const [addrErr, setAddrErr] = useState<string | null>(null);

  const [pincodeOpen, setPincodeOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    setNameInput(user?.name ?? "");
  }, [user?.name]);

  useEffect(() => {
    if (!user) return;
    refreshOrders().catch(() => undefined);
    const timer = setInterval(() => {
      refreshOrders().catch(() => undefined);
    }, 5000);
    return () => clearInterval(timer);
  }, [user, refreshOrders]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await requestOtp(phone.trim());
      setOtpSent(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to send OTP");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await verifyOtp(phone.trim(), otp.trim());
      setOtpSent(false);
      setOtp("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Invalid OTP");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F7FD] pb-28 md:pb-12">
      <WebHeader
        onOpenPincode={() => setPincodeOpen(true)}
        onOpenCart={() => setCartOpen(true)}
        onOpenOrders={() => undefined}
      />

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-[#1F1F1F] sm:text-2xl">
              My Orders &amp; Account
            </h1>
            {user && (
              <p className="text-xs text-zinc-500">
                Signed in as +91 {user.phone}
              </p>
            )}
          </div>
          {user && (
            <button
              type="button"
              onClick={logout}
              className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
            >
              Logout
            </button>
          )}
        </div>

        {!user ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-extrabold text-[#1F1F1F]">
              Login with mobile OTP
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              View past orders, reorder in one tap, and track live deliveries.
            </p>
            {!otpSent ? (
              <form
                onSubmit={handleSendOtp}
                className="mt-4 flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  placeholder="10-digit mobile number"
                  className="flex-1 rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-[#0C831F] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || phone.length !== 10}
                  className="rounded-xl bg-[#0C831F] px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
                >
                  {busy ? "Sending..." : "Send OTP"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit OTP"
                    className="flex-1 rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-[#0C831F] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || otp.length !== 6}
                    className="rounded-xl bg-[#0C831F] px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
                  >
                    {busy ? "Verifying..." : "Verify"}
                  </button>
                </div>
              </form>
            )}
            {err && (
              <p className="mt-2 text-xs font-semibold text-red-600">{err}</p>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BCEAD0] bg-[#ECFDF3] p-4 shadow-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0C831F]">
                    OMINO Wallet
                  </span>
                  {user.hasOminoPass && (
                    <span className="rounded-full bg-[#F8CB46] px-2 py-0.5 text-[10px] font-black text-[#14181F]">
                      ✨ PASS ACTIVE
                    </span>
                  )}
                </div>
                <div className="tabular-nums text-2xl font-black text-[#14181F]">
                  {formatInr(user.walletBalancePaise)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {!user.hasOminoPass && (
                  <button
                    type="button"
                    onClick={() => subscribePass().catch(() => undefined)}
                    className="rounded-xl bg-[#F8CB46] px-3 py-1.5 text-xs font-black text-[#14181F] hover:brightness-95"
                  >
                    ✨ Get Pass (₹99)
                  </button>
                )}
                {[20000, 50000, 100000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => topupWallet(amt)}
                    className="rounded-xl bg-[#0C831F] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#096B19]"
                  >
                    + {formatInr(amt)}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (nameInput.trim()) await updateProfile(nameInput.trim());
              }}
              className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
            >
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Your display name"
                className="flex-1 rounded-xl border border-zinc-300 px-3.5 py-2 text-sm focus:border-[#0C831F] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!nameInput.trim()}
                className="rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
              >
                Save profile
              </button>
            </form>

            <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#14181F]">
                  Saved Addresses ({addresses.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setAddingAddr((v) => !v)}
                  className="text-xs font-extrabold text-[#0C831F] hover:underline"
                >
                  {addingAddr ? "Cancel" : "+ Add address"}
                </button>
              </div>
              {addingAddr && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAddrErr(null);
                    try {
                      await saveAddress({
                        label: "Home",
                        line1: addrLine1.trim(),
                        line2: "",
                        landmark: "",
                        pincode: addrPin.trim(),
                        city: "Bengaluru",
                      });
                      setAddrLine1("");
                      setAddingAddr(false);
                    } catch (err) {
                      setAddrErr(
                        err instanceof Error ? err.message : "Invalid address",
                      );
                    }
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    required
                    value={addrLine1}
                    onChange={(e) => setAddrLine1(e.target.value)}
                    placeholder="Flat / House / Street"
                    className="flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    maxLength={6}
                    value={addrPin}
                    onChange={(e) =>
                      setAddrPin(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="Pincode"
                    className="w-28 rounded-xl border border-zinc-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-extrabold text-white"
                  >
                    Save
                  </button>
                </form>
              )}
              {addrErr && (
                <p className="text-xs font-semibold text-red-600">{addrErr}</p>
              )}
              {addresses.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {addresses.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs"
                    >
                      <div>
                        <div className="font-bold text-zinc-900">
                          {a.label} · {a.pincode}
                        </div>
                        <div className="text-zinc-600">{a.line1}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setAddrErr(null);
                          try {
                            await removeAddress(a.id);
                          } catch (err) {
                            setAddrErr(
                              err instanceof Error
                                ? err.message
                                : "Cannot delete address",
                            );
                          }
                        }}
                        className="text-[11px] font-bold text-red-500 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center shadow-sm">
                <div className="text-4xl">📦</div>
                <p className="mt-2 text-sm font-bold text-zinc-900">
                  No orders placed yet
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Your live deliveries and receipts will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders[0] && (
                  <LiveOrderTracker
                    order={orders[0]}
                    onCancel={() => {
                      cancelOrder(orders[0].id).catch(() => undefined);
                    }}
                    onReorder={async () => {
                      await reorder(orders[0]);
                      setCartOpen(true);
                    }}
                  />
                )}
                {orders.slice(1).map((order) => {
                  const activeIdx = STATUS_STEPS.findIndex(
                    (s) => s.id === order.status,
                  );
                  return (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold uppercase tracking-wider text-[#0C831F]">
                            {order.status === "delivered"
                              ? "Delivered"
                              : `Arriving in ${order.etaMinutes} mins`}
                          </div>
                          <h2 className="text-base font-extrabold text-zinc-900">
                            Order #{order.id.slice(0, 8)}
                          </h2>
                        </div>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/track/${order.id}`}
                            className="text-xs font-bold text-[#0C831F] hover:underline"
                          >
                            Track →
                          </Link>
                          <span className="rounded-full bg-[#F1FBF3] px-3 py-1 text-xs font-extrabold text-[#0C831F]">
                            {formatInr(order.bill.grandTotalPaise)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-4 gap-2">
                        {STATUS_STEPS.map((step, idx) => {
                          const done = idx <= activeIdx;
                          return (
                            <div key={step.id} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  done ? "bg-[#0C831F]" : "bg-zinc-200"
                                }`}
                              />
                              <p
                                className={`text-[10px] font-semibold sm:text-[11px] ${
                                  done ? "text-[#0C831F]" : "text-zinc-400"
                                }`}
                              >
                                {step.label}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 space-y-1.5 border-t border-zinc-100 pt-3 text-xs text-zinc-700">
                        {order.items.map((item) => (
                          <div
                            key={item.productId}
                            className="flex justify-between"
                          >
                            <span>
                              {item.emoji} {item.name} × {item.quantity}
                            </span>
                            <span className="font-semibold">
                              {formatInr(item.pricePaise * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
                        <span>
                          {order.address.label} · {order.address.pincode}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await reorder(order);
                            setCartOpen(true);
                          }}
                          className="rounded-xl bg-[#0C831F] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#096b19]"
                        >
                          Reorder items
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      <MobileBottomBar onOpenCart={() => setCartOpen(true)} />
      <PincodeModal open={pincodeOpen} onClose={() => setPincodeOpen(false)} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onOrderPlaced={() => refreshOrders()}
      />
    </div>
  );
}
