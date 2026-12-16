import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { API_URL } from "@/lib/api";

type AdminOrder = {
  id: string;
  status: string;
  paymentMethod: string;
  paymentStatus?: string;
  bill: { grandTotalPaise: number };
  createdAt: string;
  address?: { city?: string; pincode?: string; label?: string };
  items?: Array<{ name: string; quantity: number; unit?: string }>;
};
type AdminProduct = {
  id: string; name: string; brand: string; unit: string; pricePaise: number; mrpPaise: number;
  stock: number; inStock: boolean; emoji?: string; categoryName?: string; isBestseller?: boolean; isDeal?: boolean;
};
type InventoryMovement = {
  id: string; productName: string; movementType: string; quantityDelta: number;
  quantityBefore: number; quantityAfter: number; reason: string; createdAt: string;
};
type Overview = {
  stats: { revenuePaise: number; totalOrders: number; activeOrders: number; totalProducts: number; outOfStockCount: number; serviceAreasCount: number };
  orders: AdminOrder[];
  products: AdminProduct[];
  inventoryMovements: InventoryMovement[];
};
type AdminTab = "overview" | "orders" | "products";
const ORDER_STATUSES = ["placed", "packing", "out_for_delivery", "delivered", "cancelled"] as const;

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export default function AdminApp() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [adminOrders, setAdminOrders] = useState<AdminOrder[]>([]);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [statusFilter, setStatusFilter] = useState("all");
  const [productSearch, setProductSearch] = useState("");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingProduct, setSavingProduct] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async (auth: string) => {
    const response = await fetch(`${API_URL}/admin/overview`, { headers: { Authorization: `Bearer ${auth}` } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Unable to load admin dashboard");
    setOverview(data as Overview);
  }, []);

  const loadOrders = useCallback(async (auth: string) => {
    const response = await fetch(`${API_URL}/admin/orders?limit=50&offset=0`, {
      headers: { Authorization: `Bearer ${auth}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Unable to load orders");
    setAdminOrders((data.orders ?? []) as AdminOrder[]);
  }, []);

  async function signIn() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API_URL}/admin/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Admin sign-in failed");
      setToken(data.token);
      await loadOverview(data.token);
    } catch (e) { setError(e instanceof Error ? e.message : "Connection failed"); }
    finally { setBusy(false); }
  }

  async function refresh() {
    if (!token) return;
    setBusy(true); setError("");
    try {
      if (activeTab === "orders") await loadOrders(token);
      else await loadOverview(token);
    }
    catch (e) { setError(e instanceof Error ? e.message : "Refresh failed"); }
    finally { setBusy(false); }
  }

  async function openTab(tab: AdminTab) {
    setActiveTab(tab);
    if (!token) return;
    setBusy(true); setError("");
    try {
      if (tab === "orders") await loadOrders(token);
      else await loadOverview(token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load section");
    } finally { setBusy(false); }
  }

  async function saveProduct(product: AdminProduct) {
    if (!token) return;
    const stockText = stockDrafts[product.id] ?? String(product.stock);
    const priceText = priceDrafts[product.id] ?? String(Math.round(product.pricePaise / 100));
    const stock = Number(stockText);
    const priceRupees = Number(priceText);
    if (!Number.isInteger(stock) || stock < 0 || stock > 10000) {
      setError("Stock must be a whole number between 0 and 10,000.");
      return;
    }
    if (!Number.isFinite(priceRupees) || priceRupees < 1 || priceRupees > 100000) {
      setError("Enter a valid product price in rupees.");
      return;
    }
    setSavingProduct(product.id); setError("");
    try {
      const response = await fetch(`${API_URL}/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ stock, pricePaise: Math.round(priceRupees * 100) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Unable to update product");
      await loadOverview(token);
      setStockDrafts(current => { const next = { ...current }; delete next[product.id]; return next; });
      setPriceDrafts(current => { const next = { ...current }; delete next[product.id]; return next; });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Product update failed");
    } finally { setSavingProduct(null); }
  }

  async function changeOrderStatus(order: AdminOrder, status: typeof ORDER_STATUSES[number]) {
    if (!token) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API_URL}/admin/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Unable to update order status");
      await Promise.all([loadOrders(token), loadOverview(token)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Order update failed");
    } finally { setBusy(false); }
  }

  async function signOut() {
    if (token) await fetch(`${API_URL}/admin/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
    setToken(null); setOverview(null); setPassword("");
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>OMINO <Text style={styles.accent}>ADMIN</Text></Text>
        <Text style={styles.sub}>ArcOrganization · Operations console</Text>
        {!token ? (
          <View style={styles.panel}>
            <Text style={styles.heading}>Administrator sign in</Text>
            <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Admin email" placeholderTextColor="#8b95a5" style={styles.input} />
            <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" placeholderTextColor="#8b95a5" style={styles.input} />
            <Pressable disabled={busy || !email || !password} onPress={signIn} style={styles.primary}>{busy ? <ActivityIndicator color="#101820" /> : <Text style={styles.primaryText}>Sign in securely</Text>}</Pressable>
          </View>
        ) : (
          <>
            <View style={styles.toolbar}>
              <Text style={styles.heading}>Operations</Text>
              <Pressable onPress={refresh} disabled={busy}><Text style={styles.link}>Refresh</Text></Pressable>
            </View>
            <View style={styles.tabs}>
              <Pressable onPress={() => openTab("overview")} style={[styles.tab, activeTab === "overview" && styles.tabActive]}><Text style={[styles.tabText, activeTab === "overview" && styles.tabTextActive]}>Overview</Text></Pressable>
              <Pressable onPress={() => openTab("orders")} style={[styles.tab, activeTab === "orders" && styles.tabActive]}><Text style={[styles.tabText, activeTab === "orders" && styles.tabTextActive]}>Orders</Text></Pressable>
              <Pressable onPress={() => openTab("products")} style={[styles.tab, activeTab === "products" && styles.tabActive]}><Text style={[styles.tabText, activeTab === "products" && styles.tabTextActive]}>Products</Text></Pressable>
            </View>
            {busy && <ActivityIndicator color="#b6f36b" />}
            {activeTab === "overview" ? (
              <>
                {overview ? (
                  <View style={styles.grid}>
                    <Metric label="Revenue" value={money(overview.stats.revenuePaise)} />
                    <Metric label="Total orders" value={String(overview.stats.totalOrders)} />
                    <Metric label="Active orders" value={String(overview.stats.activeOrders)} />
                    <Metric label="Products" value={String(overview.stats.totalProducts)} />
                    <Metric label="Out of stock" value={String(overview.stats.outOfStockCount)} />
                    <Metric label="Service areas" value={String(overview.stats.serviceAreasCount)} />
                  </View>
                ) : <Text style={styles.muted}>Dashboard data is not loaded yet.</Text>}
                <Text style={styles.heading}>Recent orders</Text>
                {(overview?.orders ?? []).slice(0, 10).map(order => (
                  <View key={order.id} style={styles.order}>
                    <View style={{ flex: 1 }}><Text style={styles.orderTitle}>Order #{order.id.slice(0, 8)}</Text><Text style={styles.muted}>{order.status.replaceAll("_", " ")} · {order.paymentMethod.toUpperCase()}</Text></View>
                    <Text style={styles.amount}>{money(order.bill.grandTotalPaise)}</Text>
                  </View>
                ))}
                <Pressable onPress={() => openTab("orders")} style={styles.secondary}><Text style={styles.secondaryText}>Manage all orders</Text></Pressable>
              </>
            ) : activeTab === "orders" ? (
              <>
                <Text style={styles.sectionHint}>Review orders and update their fulfilment status.</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
                  {["all", ...ORDER_STATUSES].map(status => (
                    <Pressable key={status} onPress={() => setStatusFilter(status)} style={[styles.filter, statusFilter === status && styles.filterActive]}>
                      <Text style={[styles.filterText, statusFilter === status && styles.filterTextActive]}>{status === "all" ? "All" : status.replaceAll("_", " ")}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                {adminOrders.filter(order => statusFilter === "all" || order.status === statusFilter).map(order => (
                  <View key={order.id} style={styles.orderCard}>
                    <View style={styles.orderTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.orderTitle}>Order #{order.id.slice(0, 8)}</Text>
                        <Text style={styles.muted}>{new Date(order.createdAt).toLocaleString()} · {order.paymentMethod.toUpperCase()}</Text>
                      </View>
                      <Text style={styles.amount}>{money(order.bill.grandTotalPaise)}</Text>
                    </View>
                    {!!order.address && <Text style={styles.muted}>{order.address.city ?? "Delivery"} · {order.address.pincode ?? ""}</Text>}
                    {!!order.items?.length && <Text style={styles.itemSummary}>{order.items.map(item => `${item.quantity}× ${item.name}`).join("  ·  ")}</Text>}
                    <View style={styles.statusRow}>
                      <Text style={styles.statusLabel}>{order.status.replaceAll("_", " ")}</Text>
                      <Text style={styles.muted}>{order.paymentStatus ?? order.paymentMethod.toUpperCase()}</Text>
                    </View>
                    {order.status !== "delivered" && order.status !== "cancelled" && (
                      <View style={styles.actionRow}>
                        {order.status === "placed" && <Pressable disabled={busy} onPress={() => changeOrderStatus(order, "packing")} style={styles.action}><Text style={styles.actionText}>Start packing</Text></Pressable>}
                        {order.status === "packing" && <Pressable disabled={busy} onPress={() => changeOrderStatus(order, "out_for_delivery")} style={styles.action}><Text style={styles.actionText}>Dispatch</Text></Pressable>}
                        {order.status === "out_for_delivery" && <Pressable disabled={busy} onPress={() => changeOrderStatus(order, "delivered")} style={styles.action}><Text style={styles.actionText}>Mark delivered</Text></Pressable>}
                        {order.status === "placed" && <Pressable disabled={busy} onPress={() => Alert.alert("Cancel this order?", "This will cancel the order, restore its inventory, and process any eligible payment return to the customer's wallet.", [{ text: "Keep order", style: "cancel" }, { text: "Confirm cancellation", style: "destructive", onPress: () => { void changeOrderStatus(order, "cancelled"); } }])} style={styles.cancelAction}><Text style={styles.cancelText}>Cancel</Text></Pressable>}
                      </View>
                    )}
                  </View>
                ))}
                {!adminOrders.length && !busy && <Text style={styles.muted}>No orders found.</Text>}
              </>
            ) : (
              <>
                <Text style={styles.sectionHint}>Manage selling prices and on-hand stock. Changes are recorded in inventory history.</Text>
                <TextInput value={productSearch} onChangeText={setProductSearch} placeholder="Search products or brands" placeholderTextColor="#8b95a5" style={styles.input} />
                <View style={styles.grid}>
                  <Metric label="Products" value={String(overview?.stats.totalProducts ?? 0)} />
                  <Metric label="Out of stock" value={String(overview?.stats.outOfStockCount ?? 0)} />
                </View>
                {(overview?.products ?? []).filter(product => `${product.name} ${product.brand}`.toLowerCase().includes(productSearch.trim().toLowerCase())).map(product => (
                  <View key={product.id} style={styles.productCard}>
                    <View style={styles.orderTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.orderTitle}>{product.emoji ?? "📦"} {product.name}</Text>
                        <Text style={styles.muted}>{product.brand} · {product.unit}</Text>
                      </View>
                      <Text style={[styles.stockBadge, product.stock === 0 ? styles.stockEmpty : product.stock <= 5 ? styles.stockLow : styles.stockGood]}>{product.stock} in stock</Text>
                    </View>
                    <View style={styles.productFields}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>Selling price (₹)</Text>
                        <TextInput value={priceDrafts[product.id] ?? String(Math.round(product.pricePaise / 100))} onChangeText={value => setPriceDrafts(current => ({ ...current, [product.id]: value.replace(/[^0-9.]/g, "") }))} keyboardType="decimal-pad" style={styles.smallInput} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>Available stock</Text>
                        <TextInput value={stockDrafts[product.id] ?? String(product.stock)} onChangeText={value => setStockDrafts(current => ({ ...current, [product.id]: value.replace(/\D/g, "") }))} keyboardType="number-pad" style={styles.smallInput} />
                      </View>
                    </View>
                    <Pressable disabled={savingProduct === product.id} onPress={() => saveProduct(product)} style={styles.action}>
                      <Text style={styles.actionText}>{savingProduct === product.id ? "Saving..." : "Save changes"}</Text>
                    </Pressable>
                  </View>
                ))}
                {!overview?.products?.length && !busy && <Text style={styles.muted}>No products returned by the API.</Text>}
                <Text style={styles.heading}>Recent inventory activity</Text>
                {(overview?.inventoryMovements ?? []).slice(0, 15).map(movement => (
                  <View key={movement.id} style={styles.movementRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.orderTitle}>{movement.productName}</Text>
                      <Text style={styles.muted}>{movement.movementType.replaceAll("_", " ")} · {movement.reason}</Text>
                      <Text style={styles.muted}>{new Date(movement.createdAt).toLocaleString()}</Text>
                    </View>
                    <Text style={[styles.amount, movement.quantityDelta < 0 && { color: "#ff9da5" }]}>{movement.quantityDelta > 0 ? "+" : ""}{movement.quantityDelta}</Text>
                  </View>
                ))}
                {!overview?.inventoryMovements?.length && <Text style={styles.muted}>No inventory movements recorded yet.</Text>}
              </>
            )}
            <Pressable onPress={signOut} style={styles.secondary}><Text style={styles.secondaryText}>Sign out</Text></Pressable>
          </>
        )}
        {!!error && <Text style={styles.error}>{error}</Text>}
        <Text style={styles.footer}>Production app · OMINO · ArcOrganization</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Text style={styles.muted}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0c1118" }, content: { padding: 22, paddingBottom: 48, gap: 16 },
  brand: { color: "#f5f7fa", fontSize: 30, fontWeight: "900", letterSpacing: 1 }, accent: { color: "#b6f36b" },
  sub: { color: "#9aa5b4", marginTop: -12 }, panel: { backgroundColor: "#171f2b", borderRadius: 18, padding: 18, gap: 14, marginTop: 24 },
  heading: { color: "#f5f7fa", fontSize: 19, fontWeight: "800" }, input: { backgroundColor: "#0c1118", borderWidth: 1, borderColor: "#303b4b", borderRadius: 12, padding: 14, color: "#fff" },
  primary: { backgroundColor: "#b6f36b", borderRadius: 12, padding: 15, alignItems: "center" }, primaryText: { color: "#111820", fontWeight: "900" },
  toolbar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, link: { color: "#b6f36b", fontWeight: "800" },
  tabs: { flexDirection: "row", gap: 8, backgroundColor: "#171f2b", padding: 5, borderRadius: 13 }, tab: { flex: 1, padding: 11, borderRadius: 9, alignItems: "center" }, tabActive: { backgroundColor: "#b6f36b" }, tabText: { color: "#9aa5b4", fontWeight: "800" }, tabTextActive: { color: "#111820" },
  sectionHint: { color: "#9aa5b4", fontSize: 12 }, filters: { gap: 8, paddingVertical: 2 }, filter: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, backgroundColor: "#171f2b", borderWidth: 1, borderColor: "#303b4b" }, filterActive: { backgroundColor: "#263b2a", borderColor: "#b6f36b" }, filterText: { color: "#9aa5b4", fontSize: 11, fontWeight: "700", textTransform: "capitalize" }, filterTextActive: { color: "#b6f36b" },
  orderCard: { backgroundColor: "#171f2b", borderRadius: 14, padding: 14, gap: 10, borderWidth: 1, borderColor: "#283443" },
  productCard: { backgroundColor: "#171f2b", borderRadius: 14, padding: 14, gap: 12, borderWidth: 1, borderColor: "#283443" }, productFields: { flexDirection: "row", gap: 10 }, fieldLabel: { color: "#9aa5b4", fontSize: 11, marginBottom: 6 }, smallInput: { backgroundColor: "#0c1118", borderWidth: 1, borderColor: "#303b4b", borderRadius: 9, padding: 10, color: "#fff" }, stockBadge: { overflow: "hidden", paddingVertical: 5, paddingHorizontal: 8, borderRadius: 8, fontSize: 11, fontWeight: "800" }, stockEmpty: { color: "#ff9da5", backgroundColor: "#381d25" }, stockLow: { color: "#f6ce75", backgroundColor: "#3a3020" }, stockGood: { color: "#b6f36b", backgroundColor: "#263b2a" }, movementRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: "#171f2b", borderRadius: 11 }, orderTop: { flexDirection: "row", alignItems: "center", gap: 8 }, itemSummary: { color: "#d2d9e1", fontSize: 12, lineHeight: 18 }, statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#303b4b", paddingTop: 9 }, statusLabel: { color: "#b6f36b", fontWeight: "900", textTransform: "capitalize" }, actionRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" }, action: { backgroundColor: "#b6f36b", borderRadius: 9, paddingVertical: 10, paddingHorizontal: 13 }, actionText: { color: "#111820", fontSize: 12, fontWeight: "900" }, cancelAction: { borderColor: "#85434a", borderWidth: 1, borderRadius: 9, paddingVertical: 10, paddingHorizontal: 13 }, cancelText: { color: "#ff9da5", fontSize: 12, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 }, metric: { width: "48%", flexGrow: 1, backgroundColor: "#171f2b", borderRadius: 14, padding: 15, gap: 8 },
  metricValue: { color: "#fff", fontSize: 21, fontWeight: "900" }, muted: { color: "#9aa5b4", fontSize: 12 },
  order: { backgroundColor: "#171f2b", borderRadius: 12, padding: 14, flexDirection: "row", alignItems: "center", gap: 10 },
  orderTitle: { color: "#fff", fontWeight: "800" }, amount: { color: "#b6f36b", fontWeight: "900" },
  secondary: { borderWidth: 1, borderColor: "#465365", padding: 14, borderRadius: 12, alignItems: "center" }, secondaryText: { color: "#fff", fontWeight: "800" },
  error: { color: "#ff8c8c", backgroundColor: "#381d25", padding: 12, borderRadius: 10 }, footer: { color: "#657184", textAlign: "center", marginTop: 22, fontSize: 11 },
});
