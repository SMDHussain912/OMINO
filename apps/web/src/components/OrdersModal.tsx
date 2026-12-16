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
    register,
    verifyEmailOtp,
    login,
  } = useOmino();

  const [selectedId, setSelectedId] = useState<string | null>(
    initialOrderId ?? null,
  );
  const [nameInput, setNameInput] = useState(user?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [otp, setOtp] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register" | "verify">("login");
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

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (authMode === "register") {
        const result = await register(email.trim(), password, fullName.trim() || undefined);
        setOtp(result.devOtp ?? "");
        setAuthMode("verify");
      } else if (authMode === "verify") {
        await verifyEmailOtp(email.trim(), otp.trim());
        setOtp("");
      } else {
        await login(email.trim(), password);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Authentication failed");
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
                Sign in or create an account with your email to view orders and saved addresses.
              </p>
              <form onSubmit={handleAuth} className="space-y-3">
                {authMode === "register" && <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name (optional)" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm" />}
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm" />
                {authMode !== "verify" && <input type="password" required minLength={authMode === "register" ? 10 : 1} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={authMode === "register" ? "Password (minimum 10 characters)" : "Password"} autoComplete={authMode === "register" ? "new-password" : "current-password"} className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm" />}
                {authMode === "verify" && <input inputMode="numeric" maxLength={6} required value={otp} onChange={(e) => setOtp(e.target.value.replace(/\\D/g, ""))} placeholder="6-digit email code" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm" />}
                <button type="submit" disabled={busy || !email.trim() || (authMode === "verify" ? otp.length !== 6 : !password)} className="w-full rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                  {busy ? "Please wait..." : authMode === "verify" ? "Verify email" : authMode === "register" ? "Create account" : "Login"}
                </button>
              </form>
              <div className="flex gap-4 text-xs font-semibold text-emerald-700">
                {authMode === "login" ? <button type="button" onClick={() => setAuthMode("register")}>Create account</button> : authMode === "register" ? <button type="button" onClick={() => setAuthMode("login")}>Already registered? Login</button> : <button type="button" onClick={() => setAuthMode("register")}>Back</button>}
              </div>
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
