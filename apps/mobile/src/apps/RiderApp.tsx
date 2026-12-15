import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { API_URL } from "@/lib/api";

type RiderOrder = { id: string; status: string; paymentMethod: string; bill: { grandTotalPaise: number }; address: { line1: string; city: string; pincode: string }; customerPhone?: string; customerName?: string | null };

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export default function RiderApp() {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [riderName, setRiderName] = useState("");
  const [orders, setOrders] = useState<RiderOrder[]>([]);
  const [otpRequested, setOtpRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refreshOrders = useCallback(async (auth: string) => {
    const response = await fetch(`${API_URL}/rider/orders`, { headers: { Authorization: `Bearer ${auth}` } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Unable to load assigned orders");
    setOrders(data.orders ?? []);
  }, []);

  useEffect(() => { if (token) refreshOrders(token).catch(e => setError(e instanceof Error ? e.message : "Unable to refresh orders")); }, [token, refreshOrders]);

  async function requestOtp() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API_URL}/rider/auth/request-otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to send OTP");
      setOtpRequested(true);
      if (data.devOtp) setOtp(String(data.devOtp));
    } catch (e) { setError(e instanceof Error ? e.message : "OTP request failed"); }
    finally { setBusy(false); }
  }

  async function verifyOtp() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API_URL}/rider/auth/verify-otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, code: otp }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "OTP verification failed");
      setToken(data.token); setRiderName(data.rider?.name ?? "Rider");
    } catch (e) { setError(e instanceof Error ? e.message : "Sign in failed"); }
    finally { setBusy(false); }
  }

  async function updateStatus(order: RiderOrder, status: "out_for_delivery" | "delivered") {
    const perform = async () => {
      setBusy(true); setError("");
      try {
        const response = await fetch(`${API_URL}/rider/orders/${order.id}/status`, {
          method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ status, ...(status === "delivered" && order.paymentMethod === "cod" ? { cashCollected: true } : {}) }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to update order");
        await refreshOrders(token!);
      } catch (e) { setError(e instanceof Error ? e.message : "Order update failed"); }
      finally { setBusy(false); }
    };
    if (status === "delivered" && order.paymentMethod === "cod") {
      Alert.alert("Confirm cash collection", `Confirm you collected the full ${money(order.bill.grandTotalPaise)} from the customer.`, [{ text: "Cancel", style: "cancel" }, { text: "Cash received", onPress: () => { void perform(); } }]);
    } else await perform();
  }

  async function signOut() {
    if (token) await fetch(`${API_URL}/rider/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
    setToken(null); setOrders([]); setOtp(""); setOtpRequested(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>OMINO <Text style={styles.accent}>RIDER</Text></Text>
        <Text style={styles.sub}>ArcOrganization · Delivery partner</Text>
        {!token ? (
          <View style={styles.panel}>
            <Text style={styles.heading}>Rider sign in</Text>
            <TextInput value={phone} onChangeText={v => setPhone(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" placeholder="10-digit mobile number" placeholderTextColor="#8b95a5" style={styles.input} />
            {otpRequested && <TextInput value={otp} onChangeText={v => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="6-digit OTP" placeholderTextColor="#8b95a5" style={styles.input} />}
            <Pressable disabled={busy || phone.length !== 10 || (otpRequested && otp.length !== 6)} onPress={otpRequested ? verifyOtp : requestOtp} style={styles.primary}>
              {busy ? <ActivityIndicator color="#101820" /> : <Text style={styles.primaryText}>{otpRequested ? "Verify OTP" : "Send WhatsApp OTP"}</Text>}
            </Pressable>
            {otpRequested && <Pressable onPress={() => { setOtpRequested(false); setOtp(""); }}><Text style={styles.link}>Change phone number</Text></Pressable>}
          </View>
        ) : (
          <>
            <View style={styles.toolbar}><View><Text style={styles.heading}>Hello, {riderName}</Text><Text style={styles.muted}>Your assigned deliveries</Text></View><Pressable onPress={() => refreshOrders(token).catch(e => setError(e.message))}><Text style={styles.link}>Refresh</Text></Pressable></View>
            {orders.length === 0 ? <Text style={styles.empty}>No assigned orders right now.</Text> : orders.map(order => (
              <View key={order.id} style={styles.order}>
                <Text style={styles.orderTitle}>Order #{order.id.slice(0, 8)}</Text>
                <Text style={styles.muted}>{order.status.replaceAll("_", " ").toUpperCase()} · {order.paymentMethod.toUpperCase()}</Text>
                <Text style={styles.address}>{order.address.line1}, {order.address.city} - {order.address.pincode}</Text>
                <Text style={styles.amount}>{money(order.bill.grandTotalPaise)}</Text>
                {order.status === "packing" && <Pressable disabled={busy} onPress={() => updateStatus(order, "out_for_delivery")} style={styles.primary}><Text style={styles.primaryText}>Start delivery</Text></Pressable>}
                {order.status === "out_for_delivery" && <Pressable disabled={busy} onPress={() => updateStatus(order, "delivered")} style={styles.primary}><Text style={styles.primaryText}>{order.paymentMethod === "cod" ? "Collect cash & deliver" : "Confirm delivery"}</Text></Pressable>}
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

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0c1118" }, content: { padding: 22, paddingBottom: 48, gap: 16 },
  brand: { color: "#f5f7fa", fontSize: 30, fontWeight: "900", letterSpacing: 1 }, accent: { color: "#b6f36b" },
  sub: { color: "#9aa5b4", marginTop: -12 }, panel: { backgroundColor: "#171f2b", borderRadius: 18, padding: 18, gap: 14, marginTop: 24 },
  heading: { color: "#f5f7fa", fontSize: 19, fontWeight: "800" }, input: { backgroundColor: "#0c1118", borderWidth: 1, borderColor: "#303b4b", borderRadius: 12, padding: 14, color: "#fff" },
  primary: { backgroundColor: "#b6f36b", borderRadius: 12, padding: 14, alignItems: "center", marginTop: 8 }, primaryText: { color: "#111820", fontWeight: "900" },
  toolbar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, link: { color: "#b6f36b", fontWeight: "800" },
  muted: { color: "#9aa5b4", fontSize: 12, marginTop: 5 }, order: { backgroundColor: "#171f2b", borderRadius: 14, padding: 16, gap: 8 },
  orderTitle: { color: "#fff", fontSize: 17, fontWeight: "900" }, address: { color: "#dce3ec", lineHeight: 20 }, amount: { color: "#b6f36b", fontSize: 20, fontWeight: "900" },
  empty: { color: "#dce3ec", backgroundColor: "#171f2b", padding: 20, borderRadius: 14, textAlign: "center" },
  secondary: { borderWidth: 1, borderColor: "#465365", padding: 14, borderRadius: 12, alignItems: "center" }, secondaryText: { color: "#fff", fontWeight: "800" },
  error: { color: "#ff8c8c", backgroundColor: "#381d25", padding: 12, borderRadius: 10 }, footer: { color: "#657184", textAlign: "center", marginTop: 22, fontSize: 11 },
});
