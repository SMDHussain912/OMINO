import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { API_URL } from "@/lib/api";

type Overview = {
  stats: { revenuePaise: number; totalOrders: number; activeOrders: number; totalProducts: number; outOfStockCount: number; serviceAreasCount: number };
  orders: Array<{ id: string; status: string; paymentMethod: string; bill: { grandTotalPaise: number }; createdAt: string }>;
};

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export default function AdminApp() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async (auth: string) => {
    const response = await fetch(`${API_URL}/admin/overview`, { headers: { Authorization: `Bearer ${auth}` } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Unable to load admin dashboard");
    setOverview(data as Overview);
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
    try { await loadOverview(token); }
    catch (e) { setError(e instanceof Error ? e.message : "Refresh failed"); }
    finally { setBusy(false); }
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
            <View style={styles.toolbar}><Text style={styles.heading}>Business overview</Text><Pressable onPress={refresh}><Text style={styles.link}>Refresh</Text></Pressable></View>
            {overview ? (
              <View style={styles.grid}>
                <Metric label="Revenue" value={money(overview.stats.revenuePaise)} />
                <Metric label="Total orders" value={String(overview.stats.totalOrders)} />
                <Metric label="Active orders" value={String(overview.stats.activeOrders)} />
                <Metric label="Products" value={String(overview.stats.totalProducts)} />
                <Metric label="Out of stock" value={String(overview.stats.outOfStockCount)} />
                <Metric label="Service areas" value={String(overview.stats.serviceAreasCount)} />
              </View>
            ) : <ActivityIndicator color="#b6f36b" />}
            <Text style={styles.heading}>Recent orders</Text>
            {(overview?.orders ?? []).slice(0, 20).map(order => (
              <View key={order.id} style={styles.order}>
                <View style={{ flex: 1 }}><Text style={styles.orderTitle}>Order #{order.id.slice(0, 8)}</Text><Text style={styles.muted}>{order.status.replaceAll("_", " ")} · {order.paymentMethod.toUpperCase()}</Text></View>
                <Text style={styles.amount}>{money(order.bill.grandTotalPaise)}</Text>
              </View>
            ))}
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
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 }, metric: { width: "48%", flexGrow: 1, backgroundColor: "#171f2b", borderRadius: 14, padding: 15, gap: 8 },
  metricValue: { color: "#fff", fontSize: 21, fontWeight: "900" }, muted: { color: "#9aa5b4", fontSize: 12 },
  order: { backgroundColor: "#171f2b", borderRadius: 12, padding: 14, flexDirection: "row", alignItems: "center", gap: 10 },
  orderTitle: { color: "#fff", fontWeight: "800" }, amount: { color: "#b6f36b", fontWeight: "900" },
  secondary: { borderWidth: 1, borderColor: "#465365", padding: 14, borderRadius: 12, alignItems: "center" }, secondaryText: { color: "#fff", fontWeight: "800" },
  error: { color: "#ff8c8c", backgroundColor: "#381d25", padding: 12, borderRadius: 10 }, footer: { color: "#657184", textAlign: "center", marginTop: 22, fontSize: 11 },
});
