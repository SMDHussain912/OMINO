import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { palette, PartnerButton, PartnerLogin, PartnerNav } from "@/components/PartnerUI";
import { useCallback, useEffect, useMemo, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { API_URL } from "@/lib/api";
import { registerNativePush, unregisterNativePush } from "@/lib/native-push";

type Merchant = { id: string; name: string; email: string; phone: string; address: string };
type MerchantOrder = {
  id: string; status: "pending" | "completed"; createdAt: string; completedAt: string | null;
  paymentMethod: string; orderTotalPaise: number; merchantSubtotalPaise: number;
  customerName: string | null; customerPhone: string;
  address: { label: string; line1: string; line2: string; landmark: string; pincode: string; city: string } | null;
  items: Array<{ productId: string; name: string; unit: string; emoji: string; quantity: number; pricePaise: number }>;
};
type Tab = "orders" | "account";
type Filter = "pending" | "completed";
const TOKEN_KEY = "omino_merchant_session";
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
const shortId = (id: string) => id.slice(0, 8).toUpperCase();

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data as T;
}

export default function MerchantApp() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [tab, setTab] = useState<Tab>("orders");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("pending");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadOrders = useCallback(async (auth: string) => {
    const data = await request<{ merchant: Merchant; orders: MerchantOrder[] }>("/merchant/orders", auth);
    setMerchant(data.merchant);
    setOrders(data.orders ?? []);
    setLastUpdated(new Date());
    setError("");
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const saved = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!saved) return;
        try {
          const data = await request<{ merchant: Merchant; orders: MerchantOrder[] }>("/merchant/orders", saved);
          if (active) { setToken(saved); setMerchant(data.merchant); setOrders(data.orders ?? []); setLastUpdated(new Date()); void registerNativePush("merchant", saved); }
        } catch (e) {
          if (e instanceof Error && /401|session expired|login required/i.test(e.message)) await SecureStore.deleteItemAsync(TOKEN_KEY);
          else if (active) setError(e instanceof Error ? e.message : "Unable to restore merchant session");
        }
      } catch (e) { if (active) setError(e instanceof Error ? e.message : "Secure storage is unavailable"); }
      finally { if (active) setAuthReady(true); }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => { void loadOrders(token).catch(e => setError(e instanceof Error ? e.message : "Refresh failed")); }, 10000);
    return () => clearInterval(timer);
  }, [token, loadOrders]);

  async function signIn() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const data = await request<{ token: string; merchant: Merchant }>("/merchant/auth/login", undefined, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      await SecureStore.setItemAsync(TOKEN_KEY, data.token);
      setToken(data.token); setMerchant(data.merchant); setPassword("");
      void registerNativePush("merchant", data.token);
      await loadOrders(data.token);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to sign in"); }
    finally { setBusy(false); }
  }

  async function refresh() {
    if (!token || refreshing) return;
    setRefreshing(true);
    try { await loadOrders(token); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to refresh orders"); }
    finally { setRefreshing(false); }
  }

  async function completeOrder(order: MerchantOrder) {
    if (!token || completingId || order.status !== "pending") return;
    Alert.alert("Mark order portion ready?", `Confirm that your items for order #${shortId(order.id)} are packed and ready for rider pickup.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Mark ready", onPress: () => { void (async () => {
        setCompletingId(order.id); setError("");
        try {
          const result = await request<{ readyForPickup?: boolean }> (`/merchant/orders/${order.id}/complete`, token, { method: "PATCH" });
          await loadOrders(token);
          Alert.alert("Updated", result.readyForPickup ? "All stores are ready. The order can be picked up by a rider." : "Your portion is ready. Waiting for other stores.");
        } catch (e) { setError(e instanceof Error ? e.message : "Could not update order"); }
        finally { setCompletingId(null); }
      })(); } },
    ]);
  }

  async function signOut() {
    const active = token;
    setBusy(true);
    try { if (active) { await unregisterNativePush("merchant", active); await request("/merchant/auth/logout", active, { method: "POST" }); } }
    catch { /* local session must still be cleared */ }
    finally {
      await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
      setToken(null); setMerchant(null); setOrders([]); setSearch(""); setTab("orders"); setFilter("pending"); setExpandedId(null); setBusy(false);
    }
  }

  const pending = useMemo(() => orders.filter(o => o.status === "pending"), [orders]);
  const completed = useMemo(() => orders.filter(o => o.status === "completed"), [orders]);
  const query = search.trim().toLowerCase().replace(/^#/, "");
  const visible = (filter === "pending" ? pending : completed).filter(order =>
    !query || [order.id, order.customerName, order.customerPhone, ...order.items.map(item => item.name)]
      .some(value => value?.toLowerCase().includes(query))
  );

  if (!authReady || !token) return (
    <PartnerLogin role="merchant" ready={authReady} busy={busy} error={error}
      email={email} setEmail={setEmail} password={password} setPassword={setPassword} signIn={signIn} />
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={{ flex: 1 }}><Text style={styles.eyebrow}>OMINO MERCHANT</Text><Text numberOfLines={2} style={styles.headerTitle}>{tab === "orders" ? merchant?.name || "Your orders" : "Account"}</Text></View>
        <View style={styles.avatar}><Text style={styles.avatarText}>{(merchant?.name ?? "M").slice(0, 1).toUpperCase()}</Text></View>
      </View>
      {tab === "orders" ? (
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.iris} />}>
          <View style={styles.summaryRow}>
            {(["pending", "completed"] as const).map(value => (
              <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: filter === value }}
                onPress={() => { setFilter(value); setExpandedId(null); }}
                style={[styles.summaryCard, filter === value && styles.filterActive]}>
                <Text style={styles.summaryLabel}>{value === "pending" ? "Pending" : "Completed"}</Text>
                <Text style={styles.summaryNumber}>{value === "pending" ? pending.length : completed.length}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.searchRow}>
            <TextInput accessibilityLabel="Search orders" placeholder="Order, name, phone or item" placeholderTextColor={palette.muted}
              autoCorrect={false} value={search} onChangeText={setSearch} style={styles.input} />
            {!!search && <PartnerButton secondary label="Clear" onPress={() => setSearch("")} />}
          </View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {visible.length === 0 && query ? <Text style={styles.emptyTitle}>No matching orders</Text> :
          visible.length === 0 ? <View style={styles.empty}><Text style={styles.emptyIcon}>{filter === "pending" ? "✓" : "📦"}</Text><Text style={styles.emptyTitle}>{filter === "pending" ? "All caught up!" : "No completed orders yet"}</Text><Text style={styles.muted}>{filter === "pending" ? "New orders will appear here automatically." : "Completed orders will show here."}</Text></View> :
            visible.map(order => {
              const expanded = expandedId === order.id;
              return <View key={order.id} style={styles.orderCard}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpandedId(expanded ? null : order.id)} style={styles.orderTop}>
                  <View style={{ flex: 1 }}><Text style={styles.orderId}>ORDER #{shortId(order.id)}</Text><Text style={styles.customer}>{order.customerName || "OMINO customer"}</Text><Text style={styles.mutedSmall}>{new Date(order.createdAt).toLocaleString()}</Text></View>
                  <View style={styles.orderRight}><Text style={[styles.status, filter === "pending" ? styles.statusPending : styles.statusDone]}>{filter.toUpperCase()}</Text><Text style={styles.orderAmount}>{money(order.merchantSubtotalPaise)}</Text><Text style={styles.disclosure}>{expanded ? "Less ▲" : "Details ▼"}</Text></View>
                </Pressable>
                {expanded && <View style={styles.details}>
                  <Text style={styles.sectionLabel}>ITEMS TO PREPARE</Text>
                  {order.items.map(item => <View key={item.productId} style={styles.itemRow}><Text style={styles.itemEmoji}>{item.emoji || "•"}</Text><View style={{ flex: 1 }}><Text style={styles.itemName}>{item.name}</Text><Text style={styles.mutedSmall}>{item.unit} · Qty {item.quantity}</Text></View><Text style={styles.itemPrice}>{money(item.pricePaise * item.quantity)}</Text></View>)}
                  <View style={styles.line} />
                  <Text style={styles.sectionLabel}>CUSTOMER DETAILS</Text>
                  <Text style={styles.detailText}>{order.customerName || "Customer"}</Text>
                  <Text style={styles.detailText}>{order.customerPhone || "Phone unavailable"}</Text>
                  {order.address && <Text style={styles.detailText}>{[order.address.label, order.address.line1, order.address.line2, order.address.landmark, order.address.city, order.address.pincode].filter(Boolean).join(", ")}</Text>}
                  <Text style={styles.detailText}>Payment: {order.paymentMethod.toUpperCase()}</Text>
                  {filter === "completed" && <Text style={styles.completedNote}>✓ Your portion was marked ready{order.completedAt ? ` on ${new Date(order.completedAt).toLocaleString()}` : ""}.</Text>}
                </View>}
                {filter === "pending" && (
                  <View style={styles.ready}>
                    <PartnerButton label={completingId === order.id ? "Updating…" : "Mark my items ready"}
                      disabled={completingId !== null} onPress={() => completeOrder(order)} />
                  </View>
                )}
              </View>;
            })}
          <Text style={styles.updated}>Last updated: {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"} · Pull down to refresh</Text>
        </ScrollView>
      ) : <ScrollView contentContainerStyle={styles.accountContent}>
        <View style={styles.profileCard}><View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>{(merchant?.name ?? "M").slice(0, 1).toUpperCase()}</Text></View><Text style={styles.profileName}>{merchant?.name ?? "Merchant"}</Text><Text style={styles.muted}>{merchant?.email}</Text></View>
        <View style={styles.panel}><Text style={styles.sectionLabel}>STORE INFORMATION</Text><Text style={styles.detailText}>Phone: {merchant?.phone || "Not provided"}</Text><Text style={styles.detailText}>Address: {merchant?.address || "Not provided"}</Text></View>
        <View style={styles.panel}><Text style={styles.sectionLabel}>APP</Text><Text style={styles.detailText}>OMINO Merchant</Text><Text style={styles.mutedSmall}>Orders refresh automatically every 10 seconds.</Text></View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={signOut} style={styles.logout}><Text style={styles.logoutText}>{busy ? "Signing out…" : "Sign out"}</Text></Pressable>
        {!!error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>}
      <PartnerNav current={tab} onSelect={setTab} items={[
        { id: "orders", label: "Orders" }, { id: "account", label: "Account" },
      ]} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  ready: { paddingHorizontal: 16, paddingBottom: 16 },
  disclosure: { color: palette.iris, fontWeight: "800", fontSize: 13 },
  searchRow: { flexDirection: "row", gap: 8 },
  safe: { flex: 1, backgroundColor: palette.canvas },
  eyebrow: { color: palette.iris, fontSize: 12, fontWeight: "900", letterSpacing: 1.5 },
  muted: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  panel: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 18, gap: 12, marginTop: 8, borderWidth: 1, borderColor: palette.divider },
  input: { flex: 1, minWidth: 0, minHeight: 48, backgroundColor: "#FFFFFF", borderColor: palette.field, borderWidth: 1, borderRadius: 12, padding: 14, color: palette.ink, fontSize: 15 },
  error: { color: "#B42318", backgroundColor: "#FEECEB", padding: 12, borderRadius: 10, overflow: "hidden", margin: 16 },
  header: { backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: palette.divider, paddingHorizontal: 18, paddingVertical: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerTitle: { color: palette.ink, fontSize: 24, fontWeight: "900", marginTop: 4 },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.lavender, alignItems: "center", justifyContent: "center" },
  avatarText: { color: palette.iris, fontSize: 17, fontWeight: "900" },
  summaryRow: { flexDirection: "row", gap: 10 },
  summaryCard: { flex: 1, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: palette.divider, borderRadius: 14, padding: 13 },
  summaryNumber: { color: palette.ink, fontSize: 22, fontWeight: "900" },
  summaryLabel: { color: palette.muted, fontSize: 12, fontWeight: "900", letterSpacing: 1, marginTop: 3 },
  filterActive: { borderColor: palette.iris, backgroundColor: palette.lavender },
  list: { padding: 16, paddingTop: 14, paddingBottom: 28, gap: 12 },
  empty: { alignItems: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: palette.divider, padding: 28, borderRadius: 16, gap: 8, marginTop: 12 },
  emptyIcon: { color: palette.iris, fontSize: 30 },
  emptyTitle: { color: palette.ink, fontSize: 18, fontWeight: "900" },
  orderCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: palette.divider, borderRadius: 16, overflow: "hidden" },
  orderTop: { padding: 16, flexDirection: "row", alignItems: "center", gap: 10 },
  orderId: { color: palette.iris, fontSize: 12, fontWeight: "900", letterSpacing: 1 },
  customer: { color: palette.ink, fontSize: 16, fontWeight: "800", marginTop: 5 },
  mutedSmall: { color: palette.muted, fontSize: 12, marginTop: 4 },
  orderRight: { maxWidth: "48%", alignItems: "flex-end", gap: 4 },
  status: { fontSize: 12, fontWeight: "900", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, overflow: "hidden" },
  statusPending: { color: "#92400E", backgroundColor: "#FEF3C7" },
  statusDone: { color: palette.iris, backgroundColor: palette.lavender },
  orderAmount: { color: palette.ink, fontSize: 16, fontWeight: "900" },
  details: { borderTopWidth: 1, borderTopColor: "#F4F4F5", padding: 16, gap: 10 },
  sectionLabel: { color: palette.iris, fontSize: 12, fontWeight: "900", letterSpacing: 1 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 },
  itemEmoji: { fontSize: 20, width: 28 },
  itemName: { color: palette.ink, fontWeight: "800", fontSize: 13 },
  itemPrice: { color: palette.ink, fontWeight: "800" },
  line: { height: 1, backgroundColor: "#F4F4F5", marginVertical: 4 },
  detailText: { color: "#52525B", fontSize: 13, lineHeight: 20 },
  completedNote: { color: palette.iris, fontSize: 12, fontWeight: "700", marginTop: 8 },
  updated: { color: palette.muted, textAlign: "center", fontSize: 12, marginTop: 8 },
  accountContent: { padding: 18, gap: 14 },
  profileCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: palette.divider, borderRadius: 18, padding: 24, alignItems: "center", gap: 8 },
  profileAvatar: { width: 62, height: 62, borderRadius: 20, backgroundColor: palette.lavender, alignItems: "center", justifyContent: "center" },
  profileAvatarText: { color: palette.iris, fontSize: 25, fontWeight: "900" },
  profileName: { color: palette.ink, fontSize: 20, fontWeight: "900" },
  logout: { borderColor: "#FECACA", backgroundColor: "#FEF2F2", borderWidth: 1, borderRadius: 12, padding: 14, alignItems: "center", marginTop: 8 },
  logoutText: { color: "#B42318", fontWeight: "900" },
});
