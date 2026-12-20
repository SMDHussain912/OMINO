import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatInr, type OrderStatus } from "@omino/shared";
import { useOmino } from "@/context/OminoContext";
import { api } from "@/lib/api";

const STEPS: { id: OrderStatus; label: string }[] = [
  { id: "placed", label: "Placed" },
  { id: "packing", label: "Packing" },
  { id: "out_for_delivery", label: "On the way" },
  { id: "delivered", label: "Delivered" },
];

export default function OrdersScreen() {
  const {
    user,
    orders,
    logout,
    updateProfile,
    subscribePass,
    cancelOrder,
    reorder,
    refreshOrders,
    register,
    verifyEmailOtp,
    login,
    forgotPassword,
    requestLegacyEmailMigration,
    verifyLegacyEmailMigration,
  } = useOmino();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showMigrationPassword, setShowMigrationPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [otp, setOtp] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register" | "verify" | "forgot">("login");
  const [migrationEmail, setMigrationEmail] = useState("");
  const [migrationPassword, setMigrationPassword] = useState("");
  const [migrationCode, setMigrationCode] = useState("");
  const [migrationSent, setMigrationSent] = useState(false);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const [migrationDevOtp, setMigrationDevOtp] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(user?.name ?? "");
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [submittedReviews, setSubmittedReviews] = useState<Record<string, boolean>>({});
  const [reviewBusy, setReviewBusy] = useState<Record<string, boolean>>({});
  const [reviewErrors, setReviewErrors] = useState<Record<string, string>>({});
  const [orderActionBusy, setOrderActionBusy] = useState<Record<string, "cancel" | "reorder" | undefined>>({});
  const [orderActionErrors, setOrderActionErrors] = useState<Record<string, string>>({});
  const [passBusy, setPassBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [accountActionError, setAccountActionError] = useState<string | null>(null);
  const [ordersRefreshError, setOrdersRefreshError] = useState<string | null>(null);
  const hasTrackableOrders = orders.some((order) => order.status !== "delivered" && order.status !== "cancelled");

  useEffect(() => {
    setNameInput(user?.name ?? "");
  }, [user?.name]);

  useEffect(() => {
    if (!user) {
      setOrdersRefreshError(null);
      return;
    }
    let active = true;
    const refresh = async () => {
      try {
        await refreshOrders();
        if (active) setOrdersRefreshError(null);
      } catch (error) {
        if (active) setOrdersRefreshError(error instanceof Error ? error.message : "Could not refresh orders. Check your connection.");
      }
    };
    void refresh();
    if (!hasTrackableOrders) return () => { active = false; };
    const timer = setInterval(() => { void refresh(); }, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, refreshOrders, hasTrackableOrders]);

  async function handleSubscribePass() {
    if (passBusy) return;
    setPassBusy(true);
    setAccountActionError(null);
    try {
      await subscribePass();
    } catch (error) {
      setAccountActionError(error instanceof Error ? error.message : "Could not activate OMINO Pass. Try again.");
    } finally {
      setPassBusy(false);
    }
  }

  async function handleSaveProfile() {
    const name = nameInput.trim();
    if (!name || profileBusy) return;
    setProfileBusy(true);
    setAccountActionError(null);
    try {
      await updateProfile(name);
    } catch (error) {
      setAccountActionError(error instanceof Error ? error.message : "Could not save your profile. Try again.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleCancelOrder(orderId: string) {
    if (orderActionBusy[orderId]) return;
    setOrderActionErrors((prev) => ({ ...prev, [orderId]: "" }));
    setOrderActionBusy((prev) => ({ ...prev, [orderId]: "cancel" }));
    try {
      await cancelOrder(orderId);
    } catch (error) {
      setOrderActionErrors((prev) => ({
        ...prev,
        [orderId]: error instanceof Error ? error.message : "Could not cancel this order. Try again.",
      }));
    } finally {
      setOrderActionBusy((prev) => ({ ...prev, [orderId]: undefined }));
    }
  }

  async function handleReorder(order: (typeof orders)[number]) {
    if (orderActionBusy[order.id]) return;
    setOrderActionErrors((prev) => ({ ...prev, [order.id]: "" }));
    setOrderActionBusy((prev) => ({ ...prev, [order.id]: "reorder" }));
    try {
      await reorder(order);
      router.push("/cart");
    } catch (error) {
      setOrderActionErrors((prev) => ({
        ...prev,
        [order.id]: error instanceof Error ? error.message : "Could not reorder these items. Try again.",
      }));
    } finally {
      setOrderActionBusy((prev) => ({ ...prev, [order.id]: undefined }));
    }
  }

  async function handleAuth() {
    setErr(null);
    try {
      if (authMode === "register") {
        const result = await register(email.trim(), password, fullName.trim() || undefined);
        setOtp(result.devOtp ?? "");
        setAuthMode("verify");
      } else if (authMode === "forgot") {
        await forgotPassword(email.trim());
        setErr("If that account exists, password reset instructions will be sent.");
      } else if (authMode === "verify") {
        await verifyEmailOtp(email.trim(), otp.trim());
        setOtp("");
      } else {
        await login(email.trim(), password);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Authentication failed");
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Orders & Account</Text>
            {user && (
              <Text style={styles.subtitle}>Signed in as {user.email ?? user.phone}</Text>
            )}
          </View>
          {user && (
            <Pressable onPress={logout} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>Logout</Text>
            </Pressable>
          )}
        </View>

        {user && !user.email && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Secure your existing account</Text>
            <Text style={styles.subtitle}>Verify an email and set a password. Your orders, wallet and addresses remain on this same account.</Text>
            <TextInput value={migrationEmail} onChangeText={setMigrationEmail} autoCapitalize="none" keyboardType="email-address" placeholder="New email address" style={styles.input} />
            {migrationSent && <>
              <TextInput value={migrationCode} onChangeText={(v) => setMigrationCode(v.replace(/\D/g, ""))} maxLength={6} keyboardType="number-pad" placeholder="6-digit email code" style={styles.input} />
              <View style={styles.passwordRow}><TextInput value={migrationPassword} onChangeText={setMigrationPassword} secureTextEntry={!showMigrationPassword} autoCapitalize="none" autoCorrect={false} placeholder="New password (10+ characters)" style={[styles.input, styles.passwordInput]} /><Pressable accessibilityRole="button" onPress={() => setShowMigrationPassword(v => !v)} style={styles.visibilityButton}><Text style={styles.visibilityText}>{showMigrationPassword ? "Hide" : "Show"}</Text></Pressable></View>
              {!!migrationDevOtp && <Text style={styles.err}>Development OTP: {migrationDevOtp}</Text>}
            </>}
            <Pressable disabled={migrationBusy || !migrationEmail.trim() || (migrationSent && (migrationCode.length !== 6 || migrationPassword.length < 10))} style={styles.btn} onPress={async () => {
              setMigrationBusy(true); setErr(null);
              try {
                if (!migrationSent) {
                  const result = await requestLegacyEmailMigration(migrationEmail.trim());
                  setMigrationDevOtp(result.devOtp ?? ""); setMigrationSent(true);
                } else {
                  await verifyLegacyEmailMigration(migrationEmail.trim(), migrationCode.trim(), migrationPassword);
                  setMigrationSent(false);
                }
              } catch (error) { setErr(error instanceof Error ? error.message : "Account migration failed"); }
              finally { setMigrationBusy(false); }
            }}>
              <Text style={styles.btnText}>{migrationBusy ? "Please wait..." : migrationSent ? "Verify and migrate account" : "Send verification code"}</Text>
            </Pressable>
          </View>
        )}
        {!user ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{authMode === "register" ? "Create your OMINO account" : authMode === "verify" ? "Verify your email" : authMode === "forgot" ? "Reset your password" : "Login to OMINO"}</Text>
            {authMode === "register" && (
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Full name</Text>
                <TextInput value={fullName} onChangeText={setFullName} placeholder="Your name (optional)" style={styles.input} />
              </View>
            )}
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>Email address</Text>
              <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="Enter your email address" style={styles.input} />
            </View>
            {authMode !== "verify" && authMode !== "forgot" ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Password</Text>
                <View style={styles.passwordRow}><TextInput value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete={authMode === "register" ? "new-password" : "current-password"} autoCapitalize="none" autoCorrect={false} placeholder={authMode === "register" ? "At least 10 characters" : "Enter your password"} style={[styles.input, styles.passwordInput]} /><Pressable accessibilityRole="button" onPress={() => setShowPassword(v => !v)} style={styles.visibilityButton}><Text style={styles.visibilityText}>{showPassword ? "Hide" : "Show"}</Text></Pressable></View>
              </View>
            ) : authMode === "verify" ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>Email verification code</Text>
                <TextInput value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, ""))} maxLength={6} keyboardType="number-pad" placeholder="Enter 6-digit code" style={styles.input} />
              </View>
            ) : null}
            <Pressable onPress={handleAuth} style={styles.btn}>
              <Text style={styles.btnText}>{authMode === "verify" ? "Verify email" : authMode === "register" ? "Create account" : authMode === "forgot" ? "Send reset link" : "Login"}</Text>
            </Pressable>
            <View style={{ flexDirection: "row", gap: 16 }}>
              {authMode === "login" ? (
                <>
                  <Pressable onPress={() => setAuthMode("register")}><Text style={styles.linkText}>Create an account</Text></Pressable>
                  <Pressable onPress={() => setAuthMode("forgot")}><Text style={styles.linkText}>Forgot password?</Text></Pressable>
                </>
              ) : (
                <Pressable onPress={() => setAuthMode("login")}><Text style={styles.linkText}>Back to login</Text></Pressable>
              )}
            </View>
            {err && <Text style={styles.err}>{err}</Text>}
          </View>
        ) : orders.length === 0 ? (
          <View style={styles.emptyCard}>
            {!!ordersRefreshError && <Text style={styles.err}>{ordersRefreshError}</Text>}
            <Text style={{ fontSize: 40 }}>📦</Text>
            <Text style={styles.emptyTitle}>No orders yet</Text>
            <Text style={styles.emptySub}>
              Place an order from your cart to track live delivery here.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.walletCard}>
              <View>
                <Text style={styles.etaBadge}>
                  {user.hasOminoPass ? "OMINO WALLET · ✨ PASS" : "OMINO WALLET"}
                </Text>
                <Text style={styles.walletBalance}>
                  {formatInr(user.walletBalancePaise)}
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {!user.hasOminoPass && (
                  <Pressable
                    onPress={handleSubscribePass}
                    disabled={passBusy}
                    style={[styles.btn, { backgroundColor: "#F8CB46", opacity: passBusy ? 0.55 : 1 }]}
                  >
                    <Text style={[styles.btnText, { color: "#14181F" }]}>
                      {passBusy ? "Activating…" : "Pass ₹99"}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
            <View style={styles.card}>
              <View style={styles.row}>
                <TextInput
                  value={nameInput}
                  onChangeText={setNameInput}
                  placeholder="Your name"
                  style={styles.input}
                />
                <Pressable
                  onPress={handleSaveProfile}
                  disabled={!nameInput.trim() || profileBusy}
                  style={[styles.btn, { opacity: !nameInput.trim() || profileBusy ? 0.55 : 1 }]}
                >
                  <Text style={styles.btnText}>{profileBusy ? "Saving…" : "Save"}</Text>
                </Pressable>
              </View>
            </View>
            {!!accountActionError && <Text style={styles.err}>{accountActionError}</Text>}
            {!!ordersRefreshError && <Text style={styles.err}>{ordersRefreshError}</Text>}
            {orders.map((order) => {
            const activeIdx = STEPS.findIndex((s) => s.id === order.status);
            const progress = order.tracking?.progressPercent ?? (activeIdx + 1) * 25;
            const rider = order.tracking?.rider;
            return (
              <View key={order.id} style={styles.card}>
                <View style={styles.headerRow}>
                  <View>
                    <Text style={styles.etaBadge}>
                      {order.status === "delivered"
                        ? "DELIVERED"
                        : `ARRIVING IN ${order.etaMinutes} MINS`}
                    </Text>
                    <Text style={styles.orderId}>
                      {order.tracking?.headline ?? `Order #${order.id.slice(0, 8)}`}
                    </Text>
                    {order.tracking?.subtext && (
                      <Text style={styles.subtext}>{order.tracking.subtext}</Text>
                    )}
                  </View>
                  <Text style={styles.orderTotal}>
                    {formatInr(order.bill.grandTotalPaise)}
                  </Text>
                </View>

                <View style={styles.mapBox}>
                  <View style={styles.mapLabels}>
                    <Text style={styles.mapPoint}>🏪 Store</Text>
                    {order.tracking?.riderLocationLive && order.tracking.riderCoords && (
                      <Pressable
                        onPress={() => {
                          const c = order.tracking?.riderCoords;
                          if (!c) return;
                          Linking.openURL(
                            `https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=16/${c.lat}/${c.lng}`,
                          ).catch(() => undefined);
                        }}
                      >
                        <Text style={styles.openMapLink}>🗺️ Open Map →</Text>
                      </Pressable>
                    )}
                    <Text style={styles.mapPoint}>
                      📍 {order.address.label}
                    </Text>
                  </View>
                  <Text style={styles.locationStatus}>
                    {order.status === "out_for_delivery"
                      ? order.tracking?.riderLocationLive
                        ? "● Live rider GPS · refreshes automatically"
                        : "Waiting for the rider's first GPS update…"
                      : order.status === "delivered"
                        ? "Delivery completed"
                        : "Live rider tracking starts when the order is out for delivery."}
                  </Text>
                  <View style={styles.routeTrack}>
                    <View
                      style={[styles.routeFill, { width: `${progress}%` }]}
                    />
                    <View
                      style={[
                        styles.riderPin,
                        { left: `${Math.min(92, Math.max(4, progress))}%` },
                      ]}
                    >
                      <Text style={{ fontSize: 16 }}>
                        {order.status === "delivered" ? "📦" : "🛵"}
                      </Text>
                    </View>
                  </View>
                </View>

                {rider && (
                  <View style={styles.riderCard}>
                    <View>
                      <Text style={styles.riderName}>
                        {rider.name} · {rider.rating}
                      </Text>
                      <Text style={styles.riderVehicle}>{rider.vehicle}</Text>
                    </View>
                    <Text style={styles.riderPhone}>📞 {rider.phone}</Text>
                  </View>
                )}

                <View style={styles.stepsRow}>
                  {STEPS.map((step, idx) => (
                    <View key={step.id} style={styles.stepItem}>
                      <View
                        style={[
                          styles.stepBar,
                          idx <= activeIdx && styles.stepBarDone,
                        ]}
                      />
                      <Text
                        style={[
                          styles.stepLabel,
                          idx <= activeIdx && styles.stepLabelDone,
                        ]}
                      >
                        {step.label}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.itemsList}>
                  {order.items.map((item) => (
                    <Text key={item.productId} style={styles.itemLine}>
                      {item.emoji} {item.name} × {item.quantity} —{" "}
                      {formatInr(item.pricePaise * item.quantity)}
                    </Text>
                  ))}
                </View>

                {order.status === "delivered" && (
                  <View style={styles.feedbackCard}>
                    <Text style={styles.feedbackTitle}>Delivery completed 🎉</Text>
                    <Text style={styles.feedbackHint}>How were the products in this order? Your ratings help improve OMINO.</Text>
                    {order.items.map((item) => (
                      <View key={item.productId} style={styles.feedbackItem}>
                        <Text style={styles.feedbackName}>{item.emoji} {item.name}</Text>
                        {submittedReviews[item.productId] ? (
                          <Text style={styles.feedbackDone}>✓ Feedback submitted</Text>
                        ) : (
                          <>
                            <View style={styles.ratingRow}>
                              {[1, 2, 3, 4, 5].map((rating) => (
                                <Pressable key={rating} onPress={() => setRatings((prev) => ({ ...prev, [item.productId]: rating }))} style={[styles.ratingButton, ratings[item.productId] === rating && styles.ratingButtonActive]}>
                                  <Text style={[styles.ratingText, ratings[item.productId] === rating && styles.ratingTextActive]}>{rating} ★</Text>
                                </Pressable>
                              ))}
                            </View>
                            <TextInput value={reviewComments[item.productId] ?? ""} onChangeText={(value) => setReviewComments((prev) => ({ ...prev, [item.productId]: value.slice(0, 280) }))} placeholder="Optional product feedback" maxLength={280} style={styles.reviewInput} />
                            <Pressable disabled={!ratings[item.productId] || reviewBusy[item.productId]} onPress={async () => {
                              setReviewBusy((prev) => ({ ...prev, [item.productId]: true }));
                              setReviewErrors((prev) => ({ ...prev, [item.productId]: "" }));
                              try {
                                await api.submitReview(item.productId, ratings[item.productId], reviewComments[item.productId] ?? "");
                                setSubmittedReviews((prev) => ({ ...prev, [item.productId]: true }));
                              } catch (error) {
                                setReviewErrors((prev) => ({ ...prev, [item.productId]: error instanceof Error ? error.message : "Could not submit feedback" }));
                              } finally {
                                setReviewBusy((prev) => ({ ...prev, [item.productId]: false }));
                              }
                            }} style={[styles.feedbackSubmit, (!ratings[item.productId] || reviewBusy[item.productId]) && styles.feedbackSubmitDisabled]}>
                              <Text style={styles.feedbackSubmitText}>{reviewBusy[item.productId] ? "Submitting…" : "Submit rating"}</Text>
                            </Pressable>
                            {!!reviewErrors[item.productId] && <Text style={styles.err}>{reviewErrors[item.productId]}</Text>}
                          </>
                        )}
                      </View>
                    ))}
                  </View>
                )}

                {!!orderActionErrors[order.id] && <Text style={styles.err}>{orderActionErrors[order.id]}</Text>}
                <View style={styles.actionRow}>
                  {order.status === "placed" && (
                    <Pressable
                      onPress={() => handleCancelOrder(order.id)}
                      disabled={!!orderActionBusy[order.id]}
                      style={[styles.cancelBtn, !!orderActionBusy[order.id] && { opacity: 0.5 }]}
                    >
                      <Text style={styles.cancelText}>{orderActionBusy[order.id] === "cancel" ? "Cancelling…" : "Cancel Order"}</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => handleReorder(order)}
                    disabled={!!orderActionBusy[order.id]}
                    style={[styles.reorderBtn, !!orderActionBusy[order.id] && { opacity: 0.5 }]}
                  >
                    <Text style={styles.reorderText}>{orderActionBusy[order.id] === "reorder" ? "Adding items…" : "Reorder items"}</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { color: "#6554D9", fontSize: 12, fontWeight: "800", letterSpacing: 0.3 },
  safeArea: { flex: 1, backgroundColor: "#fafafa" },
  content: { flexGrow: 1, padding: 20, paddingBottom: 110, gap: 14, justifyContent: "center", alignItems: "center" },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: "#18181b" },
  subtitle: { fontSize: 12, color: "#71717a", marginTop: 2 },
  logoutBtn: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  logoutText: { fontSize: 12, fontWeight: "700", color: "#3f3f46" },
  card: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: "#18181b" },
  linkText: { color: "#0C831F", fontSize: 13, fontWeight: "800" },
  row: { flexDirection: "row", gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 10,
    width: "100%",
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
  },
  passwordRow: { flexDirection: "row", alignItems: "center", gap: 8 }, passwordInput: { flex: 1, color: "#18181b", fontFamily: "sans-serif" }, visibilityButton: { borderWidth: 1, borderColor: "#d4d4d8", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, minHeight: 48, justifyContent: "center" }, visibilityText: { color: "#0C831F", fontWeight: "800", fontSize: 12 },
  btn: {
    width: "100%",
    minHeight: 48,
    backgroundColor: "#0C831F",
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  devOtp: {
    backgroundColor: "#fef3c7",
    color: "#92400e",
    padding: 8,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "700",
  },
  err: { color: "#dc2626", fontSize: 12, fontWeight: "600" },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e4e4e7",
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: "700",
    color: "#18181b",
  },
  emptySub: { marginTop: 4, fontSize: 13, color: "#71717a", textAlign: "center" },
  etaBadge: { fontSize: 11, fontWeight: "800", color: "#047857" },
  orderId: { fontSize: 15, fontWeight: "800", color: "#18181b" },
  subtext: { fontSize: 11, color: "#71717a", marginTop: 1 },
  orderTotal: { fontSize: 15, fontWeight: "800", color: "#18181b" },
  feedbackCard: { backgroundColor: "#F0FDF4", borderColor: "#BBF7D0", borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  feedbackTitle: { fontSize: 14, fontWeight: "800", color: "#166534" },
  feedbackHint: { fontSize: 12, color: "#4B5563" },
  feedbackItem: { borderTopWidth: 1, borderTopColor: "#D1FAE5", paddingTop: 10, gap: 8 },
  feedbackName: { fontSize: 13, fontWeight: "700", color: "#18181B" },
  ratingRow: { flexDirection: "row", gap: 6 },
  ratingButton: { flex: 1, paddingVertical: 8, borderWidth: 1, borderColor: "#D4D4D8", borderRadius: 8, alignItems: "center" },
  ratingButtonActive: { backgroundColor: "#166534", borderColor: "#166534" },
  ratingText: { color: "#374151", fontSize: 12, fontWeight: "700" },
  ratingTextActive: { color: "#FFFFFF" },
  reviewInput: { borderWidth: 1, borderColor: "#D4D4D8", borderRadius: 8, padding: 10, fontSize: 12, backgroundColor: "#FFFFFF" },
  feedbackSubmit: { backgroundColor: "#166534", borderRadius: 8, padding: 10, alignItems: "center" },
  feedbackSubmitDisabled: { opacity: 0.45 },
  feedbackSubmitText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  feedbackDone: { color: "#166534", fontSize: 12, fontWeight: "700" },
  locationStatus: { fontSize: 11, color: "#0C831F", fontWeight: "700", marginTop: 6 },
  mapBox: {
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    padding: 12,
    gap: 14,
  },
  mapLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  mapPoint: {
    fontSize: 11,
    fontWeight: "700",
    color: "#18181b",
  },
  openMapLink: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0C831F",
  },
  walletCard: {
    backgroundColor: "#ECFDF3",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#BCEAD0",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  walletBalance: {
    fontSize: 22,
    fontWeight: "900",
    color: "#14181F",
  },
  routeTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#e2e8f0",
    justifyContent: "center",
  },
  routeFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: "#0C831F",
  },
  riderPin: {
    position: "absolute",
    top: -12,
    marginLeft: -14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: "#0C831F",
    alignItems: "center",
    justifyContent: "center",
  },
  riderCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  riderName: { fontSize: 12, fontWeight: "800", color: "#18181b" },
  riderVehicle: { fontSize: 11, color: "#64748b", marginTop: 1 },
  riderPhone: { fontSize: 11, fontWeight: "700", color: "#0C831F" },
  stepsRow: { flexDirection: "row", gap: 6 },
  stepItem: { flex: 1, gap: 4 },
  stepBar: { height: 5, borderRadius: 4, backgroundColor: "#e4e4e7" },
  stepBarDone: { backgroundColor: "#047857" },
  stepLabel: { fontSize: 10, color: "#a1a1aa", fontWeight: "600" },
  stepLabelDone: { color: "#065f46" },
  itemsList: {
    borderTopWidth: 1,
    borderTopColor: "#f4f4f5",
    paddingTop: 8,
    gap: 4,
  },
  itemLine: { fontSize: 12, color: "#3f3f46" },
  actionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  cancelBtn: {
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelText: {
    color: "#dc2626",
    fontSize: 12,
    fontWeight: "800",
  },
  reorderBtn: {
    alignSelf: "flex-end",
    backgroundColor: "#0C831F",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  reorderText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
  },
});
