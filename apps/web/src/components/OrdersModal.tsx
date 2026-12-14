"use client";

import { useEffect, useState } from "react";
import { formatInr } from "@omino/shared";
import { LiveOrderTracker } from "./LiveOrderTracker";
import { useOmino } from "./OminoProvider";

export function OrdersModal({
  open,
  onClose,
  initialOrderId,
  onReorder,
}: {
  open: boolean;
  onClose: () => void;
  initialOrderId?: string | null;
  onReorder?: () => void;
}) {
  const {
    user,
    orders,
    logout,
    updateProfile,
    cancelOrder,
    reorder,
    refreshOrders,
    refreshOrder,
    requestOtp,
    verifyOtp,
  } = useOmino();

  const [selectedId, setSelectedId] = useState<string | null>(
    initialOrderId ?? null,
  );
  const [nameInput, setNameInput] = useState(user?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (initialOrderId) setSelectedId(initialOrderId);
  }, [initialOrderId]);

  useEffect(() => {
    setNameInput(user?.name ?? "");
  }, [user?.name]);

  useEffect(() => {
    if (!open || !user) return;
    refreshOrders().catch(() => undefined);
  }, [open, user, refreshOrders]);

  const activeOrder =
    orders.find((o) => o.id === selectedId) ?? orders[0] ?? null;

  useEffect(() => {
    if (!open || !activeOrder || activeOrder.status === "delivered") return;
    const timer = setInterval(() => {
      refreshOrder(activeOrder.id).catch(() => undefined);
    }, 5000);
    return () => clearInterval(timer);
  }, [open, activeOrder, refreshOrder]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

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
    <div className="omino-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div className="omino-modal-in flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-zinc-900">
              {user ? "Account & Orders" : "Login to OMINO"}
            </h2>
            {user && (
              <p className="text-xs text-zinc-500">Signed in as +91 {user.phone}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Logout
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2.5 py-1 text-sm font-bold text-zinc-500 hover:bg-zinc-100"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {!user ? (
            <div className="space-y-4">
              <p className="text-sm text-zinc-600">
                Sign in with your 10-digit Indian mobile number to view your
                orders and saved addresses.
              </p>
              {!otpSent ? (
                <form onSubmit={handleSendOtp} className="flex gap-2">
                  <input
                    type="tel"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="9876543210"
                    className="flex-1 rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || phone.length !== 10}
                    className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {busy ? "Sending..." : "Send OTP"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="Enter 6-digit OTP"
                      className="flex-1 rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || otp.length !== 6}
                      className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {busy ? "Verifying..." : "Verify"}
                    </button>
                  </div>
                </form>
              )}
              {err && <p className="text-xs font-medium text-red-600">{err}</p>}
            </div>
          ) : orders.length === 0 ? (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!nameInput.trim()) return;
                  setSavingName(true);
                  try {
                    await updateProfile(nameInput.trim());
                  } finally {
                    setSavingName(false);
                  }
                }}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
              >
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Your name (optional)"
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs focus:border-[#0C831F] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingName || !nameInput.trim()}
                  className="rounded-lg bg-[#0C831F] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  {savingName ? "Saving..." : "Save name"}
                </button>
              </form>
              <div className="py-8 text-center">
                <div className="text-4xl">📦</div>
                <p className="mt-2 text-sm font-semibold text-zinc-900">
                  No orders yet
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Your placed orders and live delivery tracking will appear here.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!nameInput.trim()) return;
                  setSavingName(true);
                  try {
                    await updateProfile(nameInput.trim());
                  } finally {
                    setSavingName(false);
                  }
                }}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
              >
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Your name"
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs focus:border-[#0C831F] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingName || !nameInput.trim()}
                  className="rounded-lg bg-[#0C831F] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  {savingName ? "Saving..." : "Save name"}
                </button>
              </form>
              {activeOrder && (
                <LiveOrderTracker
                  order={activeOrder}
                  reordering={reordering}
                  cancelling={cancelling}
                  onCancel={async () => {
                    setCancelling(true);
                    try {
                      await cancelOrder(activeOrder.id);
                    } finally {
                      setCancelling(false);
                    }
                  }}
                  onReorder={async () => {
                    setReordering(true);
                    try {
                      await reorder(activeOrder);
                      onReorder?.();
                    } finally {
                      setReordering(false);
                    }
                  }}
                />
              )}

              {orders.length > 1 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Past orders
                  </h4>
                  <div className="mt-2 space-y-2">
                    {orders.map((ord) => (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => setSelectedId(ord.id)}
                        className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                          activeOrder?.id === ord.id
                            ? "border-emerald-600 bg-emerald-50/40"
                            : "border-zinc-200 hover:bg-zinc-50"
                        }`}
                      >
                        <div>
                          <div className="font-bold text-zinc-900">
                            #{ord.id.slice(0, 8)} ·{" "}
                            {ord.status.replaceAll("_", " ")}
                          </div>
                          <div className="text-zinc-500">
                            {ord.items.length} item
                            {ord.items.length === 1 ? "" : "s"} ·{" "}
                            {ord.address.label} ({ord.address.pincode})
                          </div>
                        </div>
                        <span className="font-bold text-zinc-900">
                          {formatInr(ord.bill.grandTotalPaise)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
