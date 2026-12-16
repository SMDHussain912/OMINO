import { router } from "expo-router";
import { useMemo, useState } from "react";
import * as Location from "expo-location";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { discountPercent, formatInr } from "@omino/shared";
import { FloatingCartBar } from "@/components/FloatingCartBar";
import { ProductCard } from "@/components/ProductCard";
import { OminoTheme } from "@/constants/theme";
import { useOmino } from "@/context/OminoContext";

const QUICK_PINCODES = ["560034", "560038", "560095", "560102", "110001"];
type QuickFilter = "all" | "under_99" | "high_discount";

export default function HomeScreen() {
  const {
    home,
    orders,
    pincode,
    serviceability,
    loading,
    error,
    notifications,
    unreadCount,
    latestToast,
    dismissToast,
    markNotificationRead,
    markAllNotificationsRead,
    checkPincode,
    addComboCrate,
  } = useOmino();
  const [notifOpen, setNotifOpen] = useState(false);
  const activeOrder =
    orders.find(
      (o) => o.status !== "delivered" && o.status !== "cancelled",
    ) ?? null;
  const [pinInput, setPinInput] = useState(pincode);
  const [showPinEditor, setShowPinEditor] = useState(false);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");

  const filteredShelves = useMemo(() => {
    const shelves = home?.shelves ?? [];
    if (quickFilter === "all") return shelves;
    return shelves
      .map((shelf) => ({
        ...shelf,
        products: shelf.products.filter((p) =>
          quickFilter === "under_99"
            ? p.pricePaise <= 9900
            : discountPercent(p.pricePaise, p.mrpPaise) >= 15,
        ),
      }))
      .filter((shelf) => shelf.products.length > 0);
  }, [home, quickFilter]);

  async function useCurrentLocation() {
    setLocating(true);
    setLocationMessage("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationMessage("Location permission denied. Enter your pincode manually.");
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const [place] = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      const detectedPin = place?.postalCode?.replace(/\\D/g, "").slice(0, 6) ?? "";
      if (detectedPin.length !== 6) {
        setLocationMessage("Couldn't detect a 6-digit pincode. Please enter it manually.");
        return;
      }

      setPinInput(detectedPin);
      const result = await checkPincode(detectedPin);
      if (!result.serviceable) {
        setLocationMessage(result.message || `OMINO is not serving ${detectedPin} yet.`);
        return;
      }
      setLocationMessage(`Location detected: ${place?.city || place?.district || "Nearby area"} · ${detectedPin}`);
      setShowPinEditor(false);
    } catch (e) {
      setLocationMessage(e instanceof Error ? e.message : "Unable to detect your location.");
    } finally {
      setLocating(false);
    }
  }

  async function applyPincode(nextPin: string) {
    setPinInput(nextPin);
    try {
      await checkPincode(nextPin);
      setShowPinEditor(false);
    } catch {
      // handled by serviceability state
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.brandHeader}>
          <View style={styles.header}>
            <View>
              <Text style={styles.brandSub}>OMINO in</Text>
              <Text style={styles.brandEta}>
                {serviceability?.serviceable
                  ? `${serviceability.etaMinutes} minutes`
                  : "10 minutes"}
              </Text>
              <Pressable onPress={() => setShowPinEditor((v) => !v)}>
                <Text style={styles.locationText}>
                  {pincode}
                  {serviceability?.city ? `, ${serviceability.city}` : ""} ·{" "}
                  {home?.storeName ?? "OMINO Hub"} ▾
                </Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setNotifOpen(true)}
                style={styles.avatarBtn}
              >
                <Text style={styles.avatarText}>🔔</Text>
                {unreadCount > 0 && (
                  <View style={styles.notifBadge}>
                    <Text style={styles.notifBadgeText}>{unreadCount}</Text>
                  </View>
                )}
              </Pressable>
              <Pressable
                onPress={() => router.push("/orders")}
                style={styles.avatarBtn}
              >
                <Text style={styles.avatarText}>👤</Text>
              </Pressable>
            </View>
          </View>

          {latestToast && (
            <Pressable
              onPress={() => {
                markNotificationRead(latestToast.id).catch(() => undefined);
                dismissToast();
                if (latestToast.orderId) router.push("/orders");
              }}
              style={styles.toastBanner}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.toastTitle}>{latestToast.title}</Text>
                <Text style={styles.toastBody}>{latestToast.body}</Text>
              </View>
              <Text style={styles.toastClose}>✕</Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => router.push("/explore")}
            style={styles.searchTrigger}
          >
            <Text style={styles.searchIcon}>🔍</Text>
            <Text style={styles.searchPlaceholder}>
              Search &ldquo;milk&rdquo;, &ldquo;paneer&rdquo;, &ldquo;atta&rdquo;...
            </Text>
          </Pressable>
        </View>

        <View style={styles.body}>
          {activeOrder && (
            <Pressable
              onPress={() => router.push("/orders")}
              style={styles.liveOrderBanner}
            >
              <Text style={styles.liveOrderTitle}>
                🛵 Order #{activeOrder.id.slice(0, 8)} ·{" "}
                {activeOrder.status.replaceAll("_", " ")}
              </Text>
              <Text style={styles.liveOrderCta}>
                {activeOrder.etaMinutes}m →
              </Text>
            </Pressable>
          )}

          {showPinEditor && (
            <View style={styles.pinBox}>
              <Pressable
                onPress={useCurrentLocation}
                disabled={locating}
                style={styles.currentLocationBtn}
              >
                <Text style={styles.currentLocationText}>
                  {locating ? "Detecting your location…" : "◎ Use my current location"}
                </Text>
              </Pressable>
              {!!locationMessage && (
                <Text style={styles.locationMessage}>{locationMessage}</Text>
              )}
              <View style={styles.pinRow}>
                <TextInput
                  value={pinInput}
                  onChangeText={(t) => setPinInput(t.replace(/\D/g, ""))}
                  maxLength={6}
                  keyboardType="number-pad"
                  placeholder="6-digit pincode"
                  style={styles.pinInput}
                />
                <Pressable
                  onPress={() => applyPincode(pinInput)}
                  style={styles.pinBtn}
                >
                  <Text style={styles.pinBtnText}>Apply</Text>
                </Pressable>
              </View>
              <View style={styles.pinChips}>
                {QUICK_PINCODES.map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => applyPincode(p)}
                    style={[
                      styles.pinChip,
                      p === pincode && styles.pinChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pinChipText,
                        p === pincode && styles.pinChipTextActive,
                      ]}
                    >
                      {p}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {serviceability && !serviceability.serviceable && (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>{serviceability.message}</Text>
            </View>
          )}

          {loading ? (
            <ActivityIndicator
              size="large"
              color={OminoTheme.primary}
              style={{ marginTop: 40 }}
            />
          ) : error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorTitle}>{error}</Text>
              <Text style={styles.errorSub}>
                Ensure OMINO API is running on port 4000.
              </Text>
            </View>
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.bannerList}
              >
                {home?.banners.map((banner, idx) => {
                  const targetSlugs = ["fruits-veg", "dairy", "instant"];
                  const targetCat = home.categories.find(
                    (c) => c.slug === targetSlugs[idx],
                  );
                  return (
                    <Pressable
                      key={banner.id}
                      onPress={() =>
                        targetCat &&
                        router.push({
                          pathname: "/explore",
                          params: { categoryId: targetCat.id },
                        })
                      }
                      style={[
                        styles.bannerCard,
                        { backgroundColor: banner.tint },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.bannerTitle}>{banner.title}</Text>
                        <Text style={styles.bannerSub}>{banner.subtitle}</Text>
                      </View>
                      <Text style={styles.bannerEmoji}>{banner.emoji}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Shop by category</Text>
                <View style={styles.categoryGrid}>
                  {home?.categories.map((cat) => (
                    <Pressable
                      key={cat.id}
                      onPress={() =>
                        router.push({
                          pathname: "/explore",
                          params: { categoryId: cat.id },
                        })
                      }
                      style={styles.categoryItem}
                    >
                      <View
                        style={[
                          styles.categoryIcon,
                          { backgroundColor: cat.tint },
                        ]}
                      >
                        <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                      </View>
                      <Text numberOfLines={2} style={styles.categoryName}>
                        {cat.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {(home?.combos?.length ?? 0) > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Curated Combo Crates</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.shelfRow}
                  >
                    {home!.combos!.map((crate) => (
                      <View
                        key={crate.id}
                        style={[
                          styles.comboCard,
                          { backgroundColor: crate.tint },
                        ]}
                      >
                        <Text style={{ fontSize: 28 }}>{crate.emoji}</Text>
                        <Text style={styles.comboTitle}>{crate.title}</Text>
                        <Text style={styles.comboSub}>{crate.subtitle}</Text>
                        <View style={styles.comboFooter}>
                          <Text style={styles.comboPrice}>
                            {formatInr(crate.bundlePricePaise)}
                          </Text>
                          <Pressable
                            onPress={() =>
                              addComboCrate(crate).catch(() => undefined)
                            }
                            style={styles.comboBtn}
                          >
                            <Text style={styles.comboBtnText}>+ Add</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterChipsRow}
              >
                {(
                  [
                    { id: "all", label: "All Shelves" },
                    { id: "under_99", label: "Under ₹99" },
                    { id: "high_discount", label: "15%+ Off" },
                  ] as const
                ).map((chip) => {
                  const active = quickFilter === chip.id;
                  return (
                    <Pressable
                      key={chip.id}
                      onPress={() => setQuickFilter(chip.id)}
                      style={[
                        styles.filterChip,
                        active && styles.filterChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          active && styles.filterChipTextActive,
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {filteredShelves.map((shelf) => (
                <View key={shelf.id} style={styles.section}>
                  <View style={styles.shelfHeader}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={styles.sectionTitle}>{shelf.title}</Text>
                      {shelf.id === "deals" && (
                        <Text style={styles.flashBadge}>⚡ FLASH</Text>
                      )}
                    </View>
                    {shelf.categoryId && (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/explore",
                            params: { categoryId: shelf.categoryId },
                          })
                        }
                      >
                        <Text style={styles.seeAll}>see all</Text>
                      </Pressable>
                    )}
                  </View>
                  {(home?.combos?.length ?? 0) > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Curated Combo Crates</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.shelfRow}
                  >
                    {home!.combos!.map((crate) => (
                      <View
                        key={crate.id}
                        style={[
                          styles.comboCard,
                          { backgroundColor: crate.tint },
                        ]}
                      >
                        <Text style={{ fontSize: 28 }}>{crate.emoji}</Text>
                        <Text style={styles.comboTitle}>{crate.title}</Text>
                        <Text style={styles.comboSub}>{crate.subtitle}</Text>
                        <View style={styles.comboFooter}>
                          <Text style={styles.comboPrice}>
                            {formatInr(crate.bundlePricePaise)}
                          </Text>
                          <Pressable
                            onPress={() =>
                              addComboCrate(crate).catch(() => undefined)
                            }
                            style={styles.comboBtn}
                          >
                            <Text style={styles.comboBtnText}>+ Add</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.shelfRow}
                  >
                    {shelf.products.map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </ScrollView>
                </View>
              ))}
            </>
          )}
        </View>
      </ScrollView>

      <FloatingCartBar />

      <Modal
        visible={notifOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNotifOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.header}>
              <Text style={styles.sectionTitle}>Notifications</Text>
              <View style={{ flexDirection: "row", gap: 12 }}>
                {unreadCount > 0 && (
                  <Pressable
                    onPress={() =>
                      markAllNotificationsRead().catch(() => undefined)
                    }
                  >
                    <Text style={styles.seeAll}>Mark all read</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => setNotifOpen(false)}>
                  <Text style={styles.sectionTitle}>✕</Text>
                </Pressable>
              </View>
            </View>
            <ScrollView style={{ maxHeight: 380, marginTop: 10 }}>
              {notifications.length === 0 ? (
                <Text style={{ color: "#666", paddingVertical: 24, textAlign: "center" }}>
                  No notifications yet. Place an order to get live alerts!
                </Text>
              ) : (
                notifications.map((n) => (
                  <Pressable
                    key={n.id}
                    onPress={() => {
                      markNotificationRead(n.id).catch(() => undefined);
                      if (n.orderId) {
                        setNotifOpen(false);
                        router.push("/orders");
                      }
                    }}
                    style={[
                      styles.notifRow,
                      !n.isRead && styles.notifRowUnread,
                    ]}
                  >
                    <Text style={styles.notifTitle}>{n.title}</Text>
                    <Text style={styles.notifBody}>{n.body}</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: OminoTheme.midnight,
  },
  scrollContent: {
    paddingBottom: 140,
    backgroundColor: OminoTheme.canvas,
  },
  brandHeader: {
    backgroundColor: OminoTheme.midnight,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 12,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandSub: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  brandEta: {
    fontSize: 22,
    fontWeight: "900",
    color: "#FFFFFF",
    lineHeight: 26,
  },
  locationText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#E4E0FF",
    marginTop: 1,
  },
  avatarBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 18,
  },
  searchTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  searchIcon: {
    fontSize: 14,
  },
  searchPlaceholder: {
    fontSize: 14,
    color: "#71717A",
  },
  body: {
    padding: 16,
    gap: 18,
  },
  liveOrderBanner: {
    backgroundColor: "#EFEDFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D7D1FF",
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  liveOrderTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: OminoTheme.primary,
  },
  liveOrderCta: {
    fontSize: 12,
    fontWeight: "800",
    color: "#6554D9",
  },
  pinBox: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    padding: 12,
    gap: 10,
  },
  currentLocationBtn: {
    backgroundColor: "#EFEDFF",
    borderRadius: 10,
    padding: 12,
    alignItems: "center",
  },
  currentLocationText: { color: "#6554D9", fontWeight: "800" },
  locationMessage: { color: "#444", fontSize: 12 },
  pinRow: {
    flexDirection: "row",
    gap: 8,
  },
  pinInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
  pinBtn: {
    backgroundColor: "#6554D9",
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  pinBtnText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 13,
  },
  pinChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  pinChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#f4f4f5",
  },
  pinChipActive: {
    borderColor: "#6554D9",
    backgroundColor: "#EFEDFF",
  },
  pinChipText: {
    fontSize: 12,
    color: "#3f3f46",
    fontWeight: "600",
  },
  pinChipTextActive: {
    color: "#6554D9",
  },
  warningBox: {
    backgroundColor: "#fef3c7",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#fcd34d",
  },
  warningText: {
    color: "#92400e",
    fontSize: 13,
    fontWeight: "600",
  },
  errorBox: {
    backgroundColor: "#fef2f2",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  errorTitle: {
    color: "#991b1b",
    fontSize: 14,
    fontWeight: "700",
  },
  errorSub: {
    color: "#dc2626",
    fontSize: 12,
    marginTop: 4,
  },
  bannerList: {
    gap: 12,
  },
  bannerCard: {
    width: 260,
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
  },
  bannerSub: {
    color: "#f4f4f5",
    fontSize: 12,
    marginTop: 4,
  },
  bannerEmoji: {
    fontSize: 36,
  },
  section: {
    gap: 10,
  },
  shelfHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1F1F1F",
  },
  seeAll: {
    fontSize: 13,
    fontWeight: "700",
    color: "#6554D9",
  },
  flashBadge: {
    fontSize: 10,
    fontWeight: "800",
    color: "#92400E",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: "hidden",
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  categoryItem: {
    width: "22.5%",
    alignItems: "center",
    gap: 6,
  },
  categoryIcon: {
    width: 64,
    height: 64,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryEmoji: {
    fontSize: 28,
  },
  categoryName: {
    fontSize: 11,
    fontWeight: "600",
    color: "#1F1F1F",
    textAlign: "center",
  },
  shelfRow: {
    gap: 10,
  },
  comboCard: {
    width: 200,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: OminoTheme.border,
    gap: 4,
  },
  comboTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: OminoTheme.ink,
    marginTop: 4,
  },
  comboSub: {
    fontSize: 11,
    color: OminoTheme.muted,
  },
  comboFooter: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  comboPrice: {
    fontSize: 14,
    fontWeight: "900",
    color: OminoTheme.ink,
  },
  comboBtn: {
    backgroundColor: OminoTheme.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  comboBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  filterChipsRow: {
    gap: 8,
  },
  filterChip: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: OminoTheme.border,
    backgroundColor: OminoTheme.surface,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterChipActive: {
    borderColor: OminoTheme.primary,
    backgroundColor: OminoTheme.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: OminoTheme.muted,
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  notifBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    backgroundColor: "#DC2626",
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  notifBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  toastBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#17152B",
    borderRadius: 12,
    padding: 12,
  },
  toastTitle: { color: "#B7ADFF", fontSize: 12, fontWeight: "800" },
  toastBody: { color: "#FFFFFF", fontSize: 11, marginTop: 1 },
  toastClose: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
  },
  notifRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E7ECF0",
    marginBottom: 8,
  },
  notifRowUnread: {
    backgroundColor: "#EFEDFF",
    borderColor: "#BCEAD0",
  },
  notifTitle: { fontSize: 13, fontWeight: "800", color: "#14181F" },
  notifBody: { fontSize: 12, color: "#525C6A", marginTop: 2 },
});
