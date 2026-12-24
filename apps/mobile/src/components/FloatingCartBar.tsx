import { Artwork } from "@/components/Artwork";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { formatInr } from "@omino/shared";
import { useOmino } from "@/context/OminoContext";

export function FloatingCartBar() {
  const { cart } = useOmino();
  const count = cart?.itemCount ?? 0;
  const scale = useRef(new Animated.Value(0.95)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    if (count === 0) return;
    scale.setValue(0.94);
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        friction: 6,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        friction: 7,
        tension: 100,
        useNativeDriver: true,
      }),
    ]).start();
  }, [count, scale, translateY]);

  if (!cart || count === 0) return null;

  const previewItems = cart.items.slice(0, 3);

  return (
    <Animated.View
      style={[
        styles.wrapper,
        { transform: [{ translateY }, { scale }] },
      ]}
    >
      <Pressable onPress={() => router.push("/cart")} style={styles.bar}>
        <View style={styles.leftRow}>
          <View style={styles.artworkStack}>
            {previewItems.map((item, idx) => (
              <View
                key={item.product.id}
                style={[
                  styles.artworkCircle,
                  { marginLeft: idx === 0 ? 0 : -10, zIndex: 3 - idx },
                ]}
              >
                <Artwork item={item.product} size={20} />
              </View>
            ))}
          </View>
          <View>
            <Text style={styles.count}>
              {count} ITEM{count === 1 ? "" : "S"}
            </Text>
            <Text style={styles.total}>
              {formatInr(cart.bill.grandTotalPaise)}
            </Text>
          </View>
        </View>
        <View style={styles.ctaPill}>
          <Text style={styles.cta}>View Cart →</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 66,
  },
  bar: {
    backgroundColor: "#6554D9",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 7,
  },
  leftRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  artworkStack: {
    flexDirection: "row",
    alignItems: "center",
  },
  artworkCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#6554D9",
  },
  count: {
    fontSize: 10,
    fontWeight: "800",
    color: "#E9E5FF",
    letterSpacing: 0.4,
  },
  total: {
    fontSize: 15,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  ctaPill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  cta: {
    fontSize: 13,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
