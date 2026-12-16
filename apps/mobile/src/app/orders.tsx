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
    legacyRequestPhoneOtp,
    legacyVerifyPhoneOtp,
    forgotPassword,
    requestLegacyEmailMigration,
    verifyLegacyEmailMigration,
  } = useOmino();

  const [legacyPhone, setLegacyPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [otp, setOtp] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register" | "verify" | "forgot" | "legacy-phone" | "legacy-verify">("login");
  const [migrationEmail, setMigrationEmail] = useState("");
  const [migrationPassword, setMigrationPassword] = useState("");
  const [migrationCode, setMigrationCode] = useState("");
  const [migrationSent, setMigrationSent] = useState(false);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const [migrationDevOtp, setMigrationDevOtp] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(user?.name ?? "");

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

  async function handleAuth() {
    setErr(null);
    try {
      if (authMode === "register") {
        const result = await register(email.trim(), password, fullName.trim() || undefined);
        setOtp(result.devOtp ?? "");
        setAuthMode("verify");
      } else if (authMode === "legacy-phone") {
        const result = await legacyRequestPhoneOtp(legacyPhone.trim());
        setOtp(result.devOtp ?? "");
        setAuthMode("legacy-verify");
      } else if (authMode === "legacy-verify") {
        await legacyVerifyPhoneOtp(legacyPhone.trim(), otp.trim());
        setOtp("");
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
              <TextInput value={migrationCode} onChangeText={(v) => setMigrationCode(v.replace(/\\D/g, ""))} maxLength={6} keyboardType="number-pad" placeholder="6-digit email code" style={styles.input} />
              <TextInput value={migrationPassword} onChangeText={setMigrationPassword} secureTextEntry placeholder="New password (10+ characters)" style={styles.input} />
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
            <Text style={styles.cardTitle}>{authMode === "register" ? "Create your OMINO account" : authMode === "verify" ? "Verify your email" : authMode === "forgot" ? "Reset your password" : authMode.startsWith("legacy-") ? "Existing customer sign in" : "Login to OMINO"}</Text>
            {authMode === "register" && (
              <TextInput value={fullName} onChangeText={setFullName} placeholder="Your name (optional)" style={styles.input} />
            )}
            {authMode.startsWith("legacy-") ? (
              <TextInput value={legacyPhone} onChangeText={(v) => setLegacyPhone(v.replace(/\\D/g, ""))} maxLength={10} keyboardType="phone-pad" placeholder="Existing 10-digit mobile number" style={styles.input} />
            ) : (
              <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="Email address" style={styles.input} />
            )}
            {authMode !== "verify" && authMode !== "forgot" && !authMode.startsWith("legacy-") ? (
              <TextInput value={password} onChangeText={setPassword} secureTextEntry autoComplete={authMode === "register" ? "new-password" : "current-password"} placeholder={authMode === "register" ? "Password (minimum 10 characters)" : "Password"} style={styles.input} />
            ) : (authMode === "verify" || authMode === "legacy-verify") ? (
              <TextInput value={otp} onChangeText={(v) => setOtp(v.replace(/\\D/g, ""))} maxLength={6} keyboardType="number-pad" placeholder="6-digit verification code" style={styles.input} />
            ) : null}
            <Pressable onPress={handleAuth} style={styles.btn}>
              <Text style={styles.btnText}>{authMode === "legacy-phone" ? "Send SMS / WhatsApp OTP" : authMode === "legacy-verify" ? "Verify existing account" : authMode === "verify" ? "Verify email" : authMode === "register" ? "Create account" : authMode === "forgot" ? "Send reset link" : "Login"}</Text>
            </Pressable>
            <View style={{ flexDirection: "row", gap: 16 }}>
              {authMode === "login" ? (
                <>
                  <Pressable onPress={() => setAuthMode("register")}><Text style={styles.linkText}>Create an account</Text></Pressable>
                  <Pressable onPress={() => setAuthMode("forgot")}><Text style={styles.linkText}>Forgot password?</Text></Pressable>
                  <Pressable onPress={() => setAuthMode("legacy-phone")}><Text style={styles.linkText}>Existing customer? Phone OTP</Text></Pressable>
                </>
              ) : (
                <Pressable onPress={() => setAuthMode("login")}><Text style={styles.linkText}>Back to login</Text></Pressable>
              )}
            </View>
            {err && <Text style={styles.err}>{err}</Text>}
          </View>
        ) : orders.length === 0 ? (
          <View style={styles.emptyCard}>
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
                    onPress={() => subscribePass().catch(() => undefined)}
                    style={[styles.btn, { backgroundColor: "#F8CB46" }]}
                  >
                    <Text style={[styles.btnText, { color: "#14181F" }]}>
                      Pass ₹99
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
                  onPress={() => {
                    if (nameInput.trim()) {
                      updateProfile(nameInput.trim()).catch(() => undefined);
                    }
                  }}
                  style={styles.btn}
                >
                  <Text style={styles.btnText}>Save</Text>
                </Pressable>
              </View>
            </View>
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
                    {order.tracking?.riderCoords && (
                      <Pressable
                        onPress={() => {
                          const c = order.tracking!.riderCoords;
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

                <View style={styles.actionRow}>
                  {order.status === "placed" && (
                    <Pressable
                      onPress={() => cancelOrder(order.id).catch(() => undefined)}
                      style={styles.cancelBtn}
                    >
                      <Text style={styles.cancelText}>Cancel Order</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={async () => {
                      await reorder(order);
                      router.push("/cart");
                    }}
                    style={styles.reorderBtn}
                  >
                    <Text style={styles.reorderText}>Reorder items</Text>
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
  safeArea: { flex: 1, backgroundColor: "#fafafa" },
  content: { padding: 16, paddingBottom: 110, gap: 14 },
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
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: "#18181b" },
  linkText: { color: "#047857", fontSize: 12, fontWeight: "700" },
  row: { flexDirection: "row", gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  btn: {
    backgroundColor: "#047857",
    borderRadius: 10,
    paddingHorizontal: 16,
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
