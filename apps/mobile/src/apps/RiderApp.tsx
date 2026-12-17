import { useCallback, useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { API_URL, mobileStorage } from "@/lib/api";

type RiderOrder = {
  id: string; status: string; paymentMethod: string; paymentStatus?: string;
  etaMinutes?: number; bill: { grandTotalPaise: number };
  address: { label?: string; line1: string; city: string; pincode: string };
  customerPhone?: string; customerName?: string | null;
  items?: Array<{ productId: string; name: string; emoji?: string; unit?: string; quantity: number }>;
};
type RiderRequest = {
  id: string; status: string; pincode: string; description: string;
  imageDataUrl?: string | null; addressLine?: string | null;
  customerPhone?: string | null; createdAt: string;
};
type RiderChatMessage = {
  id: string;
  message: string;
  senderRole: "customer" | "rider" | "admin";
  readAt?: string | null;
  createdAt: string;
};

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export default function RiderApp() {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [showOtp, setShowOtp] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [riderName, setRiderName] = useState("");
  const [orders, setOrders] = useState<RiderOrder[]>([]);
  const [requests, setRequests] = useState<RiderRequest[]>([]);
  const [activeTab, setActiveTab] = useState<"orders" | "requests">("orders");
  const [online, setOnline] = useState(true);
  const [otpRequested, setOtpRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [error, setError] = useState("");
  const [gpsStatus, setGpsStatus] = useState("Waiting for an active delivery");
  const [lastLocationAt, setLastLocationAt] = useState<string | null>(null);
  const [chatRequestId, setChatRequestId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<RiderChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const chatPollInFlightRef = useRef<string | null>(null);
  const activeTokenRef = useRef<string | null>(null);
  const refreshesRef = useRef(new Map<string, Promise<void>>());

  const refreshWorkspace = useCallback((auth: string): Promise<void> => {
    const inFlight = refreshesRef.current.get(auth);
    if (inFlight) return inFlight;

    const refresh = (async () => {
      const [orderResponse, requestResponse] = await Promise.all([
        fetch(`${API_URL}/rider/orders`, { headers: { Authorization: `Bearer ${auth}` } }),
        fetch(`${API_URL}/rider/requests`, { headers: { Authorization: `Bearer ${auth}` } }),
      ]);
      const [orderData, requestData] = await Promise.all([
        orderResponse.json().catch(() => ({})),
        requestResponse.json().catch(() => ({})),
      ]);
      if (!orderResponse.ok) throw new Error(orderData.error ?? "Unable to load assigned orders");
      if (!requestResponse.ok) throw new Error(requestData.error ?? "Unable to load custom requests");
      // Ignore responses from a session that has since signed out or changed.
      if (activeTokenRef.current !== auth) return;
      setOrders(orderData.orders ?? []);
      setRequests(requestData.requests ?? []);
    })();

    refreshesRef.current.set(auth, refresh);
    void refresh.finally(() => {
      if (refreshesRef.current.get(auth) === refresh) refreshesRef.current.delete(auth);
    }).catch(() => undefined);
    return refresh;
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await mobileStorage.initialize();
        const saved = mobileStorage.getToken();
        if (saved) {
          activeTokenRef.current = saved;
          try { await refreshWorkspace(saved); if (active) { setToken(saved); setRiderName(mobileStorage.getRiderName() ?? "Rider"); } }
          catch { await mobileStorage.setToken(null); await mobileStorage.setRiderName(null); }
        }
      } catch (e) { if (active) setError(e instanceof Error ? e.message : "Unable to restore secure session"); }
      finally { if (active) setAuthReady(true); }
    })();
    return () => { active = false; };
  }, [refreshWorkspace]);


  useEffect(() => {
    activeTokenRef.current = token;
    if (token) refreshWorkspace(token).catch(e => setError(e instanceof Error ? e.message : "Unable to refresh workspace"));
  }, [token, refreshWorkspace]);

  useEffect(() => {
    if (!token || !online) return;
    const timer = setInterval(() => refreshWorkspace(token).catch(e => setError(e instanceof Error ? e.message : "Refresh failed")), 5000);
    return () => clearInterval(timer);
  }, [token, online, refreshWorkspace]);

  const chatRequestIsActive = requests.some(item => item.id === chatRequestId && item.status === "accepted");
  useEffect(() => {
    if (!token || !chatRequestId) {
      setChatMessages([]);
      setChatDraft("");
      return;
    }
    if (!chatRequestIsActive) {
      setChatRequestId(null);
      setChatMessages([]);
      return;
    }
    let cancelled = false;
    const loadMessages = async () => {
      if (chatPollInFlightRef.current === chatRequestId) return;
      chatPollInFlightRef.current = chatRequestId;
      try {
        const response = await fetch(`${API_URL}/rider/requests/${chatRequestId}/messages`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? "Unable to load request chat");
        if (cancelled || activeTokenRef.current !== token) return;
        const messages = (data.messages ?? []) as RiderChatMessage[];
        const readResponse = await fetch(`${API_URL}/rider/requests/${chatRequestId}/messages/read`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!readResponse.ok) {
          const readData = await readResponse.json().catch(() => ({}));
          throw new Error(readData.error ?? "Unable to mark messages as read");
        }
        if (!cancelled && activeTokenRef.current === token) setChatMessages(messages);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Unable to refresh request chat");
      } finally {
        if (chatPollInFlightRef.current === chatRequestId) chatPollInFlightRef.current = null;
      }
    };
    void loadMessages();
    const timer = setInterval(() => void loadMessages(), 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      if (chatPollInFlightRef.current === chatRequestId) chatPollInFlightRef.current = null;
    };
  }, [token, chatRequestId, chatRequestIsActive]);

  async function sendChatMessage() {
    const message = chatDraft.trim();
    if (!token || !chatRequestId || !message || chatSending) return;
    setChatSending(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/rider/requests/${chatRequestId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Unable to send message");
      if (activeTokenRef.current === token) {
        setChatDraft("");
        setChatMessages((current) => [...current, data.message as RiderChatMessage]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to send message");
    } finally {
      setChatSending(false);
    }
  }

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
      activeTokenRef.current = data.token;
      await refreshWorkspace(data.token);
      await mobileStorage.setToken(data.token);
      await mobileStorage.setRiderName(data.rider?.name ?? "Rider");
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
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? "Unable to update order");
        await refreshWorkspace(token!);
      } catch (e) { setError(e instanceof Error ? e.message : "Order update failed"); }
      finally { setBusy(false); }
    };
    if (status === "delivered" && order.paymentMethod === "cod") {
      Alert.alert("Confirm cash collection", `Confirm you collected the full ${money(order.bill.grandTotalPaise)} from the customer.`, [{ text: "Cancel", style: "cancel" }, { text: "Cash received", onPress: () => { void perform(); } }]);
    } else await perform();
  }

  async function updateRequest(request: RiderRequest, action: "accept" | "complete") {
    if (!token) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API_URL}/rider/requests/${request.id}/${action}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        ...(action === "accept" ? { body: JSON.stringify({}) } : {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? `Unable to ${action} request`);
      await refreshWorkspace(token);
    } catch (e) { setError(e instanceof Error ? e.message : "Request update failed"); }
    finally { setBusy(false); }
  }

  async function signOut() {
    activeTokenRef.current = null;
    if (token) await fetch(`${API_URL}/rider/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
    await mobileStorage.setToken(null);
    await mobileStorage.setRiderName(null);
    setToken(null); setOrders([]); setRequests([]); setOtp(""); setOtpRequested(false); setRiderName("");
    setChatRequestId(null); setChatMessages([]); setChatDraft("");
  }

  const activeOrders = orders.filter(order => order.status !== "delivered" && order.status !== "cancelled");
  const activeDeliveryIds = activeOrders
    .filter(order => order.status === "out_for_delivery")
    .map(order => order.id)
    .join(",");

  useEffect(() => {
    if (!token) {
      setGpsStatus("Sign in to enable delivery location sharing");
      return;
    }
    if (!online) {
      setGpsStatus("Location sharing paused while offline");
      return;
    }
    if (!activeDeliveryIds) {
      setGpsStatus("Waiting for an active delivery");
      return;
    }
    if (Platform.OS === "web") {
      setGpsStatus("Live GPS tracking is available in the Android and iOS app");
      return;
    }

    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;

    async function startLocationSharing() {
      setGpsStatus("Requesting location permission…");
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setGpsStatus("Location permission denied — enable it in device settings");
        return;
      }
      if (cancelled) return;

      subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 10000,
          distanceInterval: 25,
        },
        async position => {
          if (cancelled) return;
          setLastLocationAt(new Date(position.timestamp).toLocaleTimeString());
          const coordinates = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          try {
            const deliveryIds = activeDeliveryIds.split(",");
            const responses = await Promise.all(deliveryIds.map(orderId =>
              fetch(`${API_URL}/rider/orders/${orderId}/location`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(coordinates),
              }),
            ));
            const failed = responses.find(response => !response.ok);
            if (failed) {
              const data = await failed.json().catch(() => ({}));
              throw new Error(data.error ?? "Unable to share rider location");
            }
            if (!cancelled) setGpsStatus("Sharing live location with the customer");
          } catch (e) {
            if (!cancelled) {
              setGpsStatus(e instanceof Error ? e.message : "Location update failed");
            }
          }
        },
      );
      if (cancelled) subscription.remove();
      else setGpsStatus("GPS active — waiting for first location fix");
    }

    void startLocationSharing().catch(e => {
      if (!cancelled) setGpsStatus(e instanceof Error ? e.message : "Unable to start GPS tracking");
    });

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [token, online, activeDeliveryIds]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>OMINO <Text style={styles.accent}>RIDER</Text></Text>
        <Text style={styles.sub}>ArcOrganization · Delivery partner</Text>
        {!authReady ? (<View style={styles.panel}><ActivityIndicator color="#b6f36b" /><Text style={styles.muted}>Restoring secure session…</Text></View>) : !token ? (
          <View style={styles.panel}>
            <Text style={styles.heading}>Rider sign in</Text>
            <TextInput value={phone} onChangeText={v => setPhone(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" placeholder="10-digit mobile number" placeholderTextColor="#8b95a5" style={styles.input} />
            {otpRequested && <View style={styles.passwordRow}><TextInput value={otp} onChangeText={v => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" placeholder="6-digit OTP" placeholderTextColor="#8b95a5" style={[styles.input, styles.passwordInput]} secureTextEntry={!showOtp} /><Pressable accessibilityRole="button" onPress={() => setShowOtp(v => !v)} style={styles.visibilityButton}><Text style={styles.visibilityText}>{showOtp ? "Hide" : "Show"}</Text></Pressable></View>}
            <Pressable disabled={busy || phone.length !== 10 || (otpRequested && otp.length !== 6)} onPress={otpRequested ? verifyOtp : requestOtp} style={styles.primary}>
              {busy ? <ActivityIndicator color="#101820" /> : <Text style={styles.primaryText}>{otpRequested ? "Verify OTP" : "Send OTP"}</Text>}
            </Pressable>
            {otpRequested && <Pressable onPress={() => { setOtpRequested(false); setOtp(""); }}><Text style={styles.link}>Change phone number</Text></Pressable>}
          </View>
        ) : (
          <>
            <View style={styles.toolbar}>
              <View><Text style={styles.heading}>Hello, {riderName}</Text><Text style={styles.muted}>Your delivery workspace</Text></View>
              <View style={styles.toolbarActions}>
                <Pressable onPress={() => setOnline(v => !v)}><Text style={[styles.link, { color: online ? "#b6f36b" : "#9aa5b4" }]}>{online ? "● Online" : "○ Offline"}</Text></Pressable>
                <Pressable onPress={() => refreshWorkspace(token).catch(e => setError(e.message))}><Text style={styles.link}>Refresh</Text></Pressable>
              </View>
            </View>
            <View style={styles.gpsPanel}>
              <Text style={styles.gpsText}>📍 {gpsStatus}</Text>
              {!!lastLocationAt && <Text style={styles.gpsTime}>Last location update: {lastLocationAt}</Text>}
            </View>
            <View style={styles.tabs}>
              <Pressable onPress={() => setActiveTab("orders")} style={[styles.tab, activeTab === "orders" && styles.tabActive]}><Text style={[styles.tabText, activeTab === "orders" && styles.tabTextActive]}>📦 Deliveries ({activeOrders.length})</Text></Pressable>
              <Pressable onPress={() => setActiveTab("requests")} style={[styles.tab, activeTab === "requests" && styles.tabActive]}><Text style={[styles.tabText, activeTab === "requests" && styles.tabTextActive]}>⚡ Requests ({requests.filter(r => r.status !== "completed").length})</Text></Pressable>
            </View>
            {activeTab === "requests" ? (
              requests.length === 0 ? <Text style={styles.empty}>No custom requests right now.</Text> :
              requests.map(request => (
                <View key={request.id} style={styles.order}>
                  <Text style={styles.requestBadge}>⚡ {request.status.toUpperCase()} · PIN {request.pincode}</Text>
                  <Text style={styles.address}>{request.description}</Text>
                  {request.imageDataUrl ? <Image source={{ uri: request.imageDataUrl }} style={styles.requestImage} resizeMode="contain" /> : null}
                  {!!request.addressLine && <Text style={styles.muted}>📍 {request.addressLine}</Text>}
                  {!!request.customerPhone && <Pressable onPress={() => Linking.openURL(`tel:${request.customerPhone}`)}><Text style={styles.link}>📞 {request.customerPhone}</Text></Pressable>}
                  <Text style={styles.muted}>{new Date(request.createdAt).toLocaleString()}</Text>
                  <View style={styles.requestActions}>
                    {request.status === "dispatched" && <Pressable disabled={busy} onPress={() => updateRequest(request, "accept")} style={styles.requestAccept}><Text style={styles.primaryText}>Accept request</Text></Pressable>}
                    {request.status === "accepted" && <Pressable onPress={() => setChatRequestId(current => current === request.id ? null : request.id)} style={styles.secondary}><Text style={styles.secondaryText}>{chatRequestId === request.id ? "Close chat" : "Chat with customer"}</Text></Pressable>}
                    {request.status !== "completed" && <Pressable disabled={busy} onPress={() => updateRequest(request, "complete")} style={styles.primary}><Text style={styles.primaryText}>Mark completed</Text></Pressable>}
                  </View>
                  {chatRequestId === request.id && request.status === "accepted" && (
                    <View style={styles.chatPanel}>
                      <Text style={styles.chatHeading}>Customer chat</Text>
                      <ScrollView style={styles.chatMessages} nestedScrollEnabled>
                        {chatMessages.length === 0 ? <Text style={styles.muted}>No messages yet. Send an update to the customer.</Text> : chatMessages.map(item => (
                          <View key={item.id} style={[styles.chatBubble, item.senderRole === "rider" ? styles.chatBubbleOwn : styles.chatBubbleOther]}>
                            <Text style={styles.chatSender}>{item.senderRole === "rider" ? "You" : item.senderRole === "admin" ? "OMINO support" : "Customer"}</Text>
                            <Text style={styles.chatMessage}>{item.message}</Text>
                            <Text style={styles.chatTime}>{new Date(item.createdAt).toLocaleTimeString()}</Text>
                          </View>
                        ))}
                      </ScrollView>
                      <View style={styles.chatComposer}>
                        <TextInput value={chatDraft} onChangeText={setChatDraft} placeholder="Message the customer…" placeholderTextColor="#8b95a5" style={[styles.input, styles.chatInput]} multiline maxLength={1000} />
                        <Pressable disabled={chatSending || !chatDraft.trim()} onPress={sendChatMessage} style={[styles.chatSend, (chatSending || !chatDraft.trim()) && { opacity: 0.5 }]}>
                          <Text style={styles.primaryText}>{chatSending ? "…" : "Send"}</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              ))
            ) : activeOrders.length === 0 ? <Text style={styles.empty}>No active deliveries right now.</Text> :
              activeOrders.map(order => (
                <View key={order.id} style={styles.order}>
                  <Text style={styles.orderTitle}>Order #{order.id.slice(0, 8)} · {order.customerName ?? "OMINO customer"}</Text>
                  <Text style={styles.muted}>{order.status.replaceAll("_", " ").toUpperCase()} · {order.paymentMethod.toUpperCase()} · {order.paymentStatus ?? "payment status unavailable"}</Text>
                  <Text style={styles.address}>{order.address.label ? `${order.address.label}: ` : ""}{order.address.line1}, {order.address.city} - {order.address.pincode}</Text>
                  {(order.items ?? []).map(item => <Text key={item.productId} style={styles.muted}>{item.emoji ?? "•"} {item.name} ({item.unit ?? "unit"}) × {item.quantity}</Text>)}
                  {!!order.customerPhone && <Pressable onPress={() => Linking.openURL(`tel:${order.customerPhone}`)}><Text style={styles.link}>📞 Call customer · {order.customerPhone}</Text></Pressable>}
                  <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${order.address.line1}, ${order.address.city}, ${order.address.pincode}`)}`)}><Text style={styles.link}>🗺️ Navigate to customer</Text></Pressable>
                  <Text style={styles.amount}>{money(order.bill.grandTotalPaise)}</Text>
                  {order.status === "packing" && <Pressable disabled={busy} onPress={() => updateStatus(order, "out_for_delivery")} style={styles.primary}><Text style={styles.primaryText}>📦 Pick up crate / Start delivery</Text></Pressable>}
                  {order.status === "out_for_delivery" && <Pressable disabled={busy} onPress={() => updateStatus(order, "delivered")} style={styles.primary}><Text style={styles.primaryText}>{order.paymentMethod === "cod" ? `Collect ${money(order.bill.grandTotalPaise)} & deliver` : "Confirm delivery"}</Text></Pressable>}
                </View>
              ))
            }
            <Pressable onPress={signOut} style={styles.secondary}><Text style={styles.secondaryText}>Sign out</Text></Pressable>
          </>
        )}
        {!!error && <Text style={styles.error}>{error}</Text>}
        <Text style={styles.footer}>OMINO · ArcOrganization</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0c1118" }, content: { flexGrow: 1, padding: 22, paddingBottom: 48, gap: 16 },
  brand: { color: "#f5f7fa", fontSize: 30, fontWeight: "900", letterSpacing: 1 }, accent: { color: "#b6f36b" },
  sub: { color: "#9aa5b4", marginTop: -12 }, panel: { backgroundColor: "#171f2b", borderRadius: 18, padding: 18, gap: 14, marginTop: 24 },
  heading: { color: "#f5f7fa", fontSize: 19, fontWeight: "800" }, input: { backgroundColor: "#0c1118", borderWidth: 1, borderColor: "#303b4b", borderRadius: 12, padding: 14, color: "#fff" }, passwordRow: { flexDirection: "row", alignItems: "center", gap: 8 }, passwordInput: { flex: 1 }, visibilityButton: { borderWidth: 1, borderColor: "#465365", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13 }, visibilityText: { color: "#b6f36b", fontWeight: "900" },
  primary: { backgroundColor: "#b6f36b", borderRadius: 12, padding: 14, alignItems: "center", marginTop: 8 }, primaryText: { color: "#111820", fontWeight: "900" },
  toolbar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }, toolbarActions: { flexDirection: "row", gap: 12 },
  gpsPanel: { backgroundColor: "#14231b", borderColor: "#355a3d", borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 }, gpsText: { color: "#b6f36b", fontSize: 12, fontWeight: "800" }, gpsTime: { color: "#9aa5b4", fontSize: 11 }, link: { color: "#b6f36b", fontWeight: "800", fontSize: 12 },
  muted: { color: "#9aa5b4", fontSize: 12, marginTop: 5 }, order: { backgroundColor: "#171f2b", borderRadius: 14, padding: 16, gap: 8 },
  orderTitle: { color: "#fff", fontSize: 17, fontWeight: "900" }, address: { color: "#dce3ec", lineHeight: 20 }, amount: { color: "#b6f36b", fontSize: 20, fontWeight: "900" },
  empty: { color: "#dce3ec", backgroundColor: "#171f2b", padding: 20, borderRadius: 14, textAlign: "center" },
  tabs: { flexDirection: "row", gap: 8 }, tab: { flex: 1, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "#465365", alignItems: "center" }, tabActive: { backgroundColor: "#b6f36b", borderColor: "#b6f36b" }, tabText: { color: "#dce3ec", fontSize: 12, fontWeight: "800" }, tabTextActive: { color: "#111820" },
  requestBadge: { color: "#b6f36b", fontWeight: "900", fontSize: 11 }, requestImage: { width: "100%", height: 180, borderRadius: 12, backgroundColor: "#0c1118" }, requestActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, requestAccept: { backgroundColor: "#17152B", borderRadius: 12, padding: 14, alignItems: "center" },
  chatPanel: { backgroundColor: "#0c1118", borderRadius: 12, padding: 12, gap: 10, borderWidth: 1, borderColor: "#303b4b" },
  chatHeading: { color: "#f5f7fa", fontWeight: "900", fontSize: 14 },
  chatMessages: { maxHeight: 240 },
  chatBubble: { borderRadius: 10, padding: 10, marginBottom: 8, maxWidth: "92%" },
  chatBubbleOwn: { backgroundColor: "#24351f", alignSelf: "flex-end" },
  chatBubbleOther: { backgroundColor: "#202a38", alignSelf: "flex-start" },
  chatSender: { color: "#b6f36b", fontSize: 10, fontWeight: "900", marginBottom: 3 },
  chatMessage: { color: "#f5f7fa", fontSize: 13, lineHeight: 18 },
  chatTime: { color: "#9aa5b4", fontSize: 9, marginTop: 4, textAlign: "right" },
  chatComposer: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  chatInput: { flex: 1, minHeight: 42, maxHeight: 100, textAlignVertical: "top" },
  chatSend: { backgroundColor: "#b6f36b", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 13, alignItems: "center" },
  secondary: { borderWidth: 1, borderColor: "#465365", padding: 14, borderRadius: 12, alignItems: "center" }, secondaryText: { color: "#fff", fontWeight: "800" },
  error: { color: "#ff8c8c", backgroundColor: "#381d25", padding: 12, borderRadius: 10 }, footer: { color: "#657184", textAlign: "center", marginTop: 22, fontSize: 11 },
});
